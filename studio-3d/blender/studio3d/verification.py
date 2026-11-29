# SPDX-License-Identifier: GPL-3.0-or-later
"""Vérifications d'un personnage avant export vers le studio (nécessite Blender)."""

import os

import bpy

from . import squelette as S

MAX_INFLUENCES = 4
MAX_TRIANGLES = 60000
MAX_TEXTURE = 2048


class Rapport:
    def __init__(self):
        self.erreurs = []
        self.avertissements = []
        self.infos = {}

    @property
    def conforme(self):
        return not self.erreurs

    def en_dict(self):
        return {"conforme": self.conforme, "erreurs": self.erreurs, "avertissements": self.avertissements, "infos": self.infos}


def maillages_de(armature):
    """Maillages déformés par cette armature (modificateur Armature)."""
    return [o for o in bpy.data.objects
            if o.type == "MESH" and any(m.type == "ARMATURE" and m.object == armature for m in o.modifiers)]


def _descendants(obj):
    for enfant in obj.children:
        yield enfant
        yield from _descendants(enfant)


def objets_exportes(armature):
    """Tout ce qui part dans le .glb : maillages déformés, et objets attachés au squelette
    (accessoires parentés à un os, comme une épée), s'ils sont visibles au rendu."""
    objets = {o for o in maillages_de(armature) if not o.hide_render}
    for o in _descendants(armature):
        if not o.hide_render and o.type in ("MESH", "EMPTY"):
            objets.add(o)
    return sorted(objets, key=lambda o: o.name)


def sommets_gardes(obj):
    """Indices des sommets réellement visibles : les modificateurs Masque actifs au rendu en cachent
    (par exemple la peau sous les vêtements, ou les cubes d'aide de MakeHuman / MPFB). None : aucun masque."""
    masques = [m for m in obj.modifiers if m.type == "MASK" and m.show_render and m.vertex_group and m.mode == "VERTEX_GROUP"]
    if not masques:
        return None
    gid = {g.name: g.index for g in obj.vertex_groups}
    gardes = set()
    for v in obj.data.vertices:
        groupes = {g.group for g in v.groups if g.weight > 0}
        if all((gid.get(m.vertex_group) in groupes) != m.invert_vertex_group for m in masques):
            gardes.add(v.index)
    return gardes


def _transformation_appliquee(obj, rapport):
    s, r = obj.scale, obj.rotation_euler
    if any(abs(v - 1) > 1e-4 for v in s):
        rapport.erreurs.append(f"« {obj.name} » : échelle non appliquée ({s.x:.3g}, {s.y:.3g}, {s.z:.3g}). "
                               "Sélectionne-le puis Ctrl + A → Échelle.")
    if obj.rotation_mode != "QUATERNION" and any(abs(v) > 1e-4 for v in r):
        rapport.erreurs.append(f"« {obj.name} » : rotation non appliquée. Ctrl + A → Rotation.")


def verifier(armature):
    rapport = Rapport()
    if armature is None or armature.type != "ARMATURE":
        rapport.erreurs.append("Sélectionne l'armature (le squelette) du personnage.")
        return rapport

    # Transformations à jour : après un déplacement par script, Blender ne recalcule pas
    # immédiatement la position des objets enfants (le maillage suit l'armature).
    bpy.context.view_layer.update()
    scene = bpy.context.scene
    if scene.unit_settings.system != "METRIC" or abs(scene.unit_settings.scale_length - 1) > 1e-6:
        rapport.avertissements.append("Unités de la scène : utilise le système métrique avec une échelle de 1 (1 unité = 1 m).")

    _transformation_appliquee(armature, rapport)
    maillages = [m for m in maillages_de(armature) if not m.hide_render]
    if not maillages:
        rapport.erreurs.append("Aucun maillage n'est relié à l'armature (modificateur Armature manquant). "
                               "Sélectionne le maillage puis l'armature, Ctrl + P → Avec poids automatiques.")
    for m in maillages:
        _transformation_appliquee(m, rapport)

    # Squelette de référence.
    os_deformants = [b.name for b in armature.data.bones if b.use_deform]
    if not os_deformants:
        rapport.erreurs.append("Aucun os déformant (option « Deform » décochée partout).")
    carte, inconnus = S.correspondance(os_deformants)
    absents = S.manquants(carte)
    if absents:
        rapport.erreurs.append("Os indispensables introuvables : " + ", ".join(absents) +
                               ". Utilise les noms du studio (bassin, colonne, cou, tete, bras.L…), de Rigify ou de Mixamo.")
    rapport.infos["os"] = carte
    rapport.infos["os_non_reconnus"] = len(inconnus)

    mat = armature.matrix_world
    bones = armature.data.bones

    def direction(nom):
        b = bones.get(carte.get(nom, ""))
        if not b:
            return None
        return (mat @ b.tail_local - mat @ b.head_local).normalized()

    # Orientation : vue de face, le personnage regarde vers -Y (exporté en +Z dans le studio).
    pied = direction("pied.L") or direction("pied.R")
    if pied is not None and pied.y > -0.2:
        rapport.avertissements.append("Le personnage ne semble pas regarder vers -Y (vue de face Blender) : "
                                      "fais-le pivoter puis applique la rotation.")
    # Pose de repos des bras : T, A ou le long du corps (les trois sont acceptées).
    bras = direction("bras.L")
    if bras is not None:
        descente = -bras.z
        rapport.infos["pose_repos"] = "T" if descente < 0.35 else ("A" if descente < 0.85 else "bras_le_long_du_corps")

    # Sommets visibles de chaque maillage (masques pris en compte).
    gardes = {m.name: sommets_gardes(m) for m in maillages}

    # Dimensions (sommets visibles des maillages déformés, en mètres).
    if maillages:
        zs = []
        for m in maillages:
            g = gardes[m.name]
            zs += [(m.matrix_world @ v.co).z for v in m.data.vertices if g is None or v.index in g]
        zmin, zmax = min(zs), max(zs)
        hauteur = zmax - zmin
        rapport.infos["hauteur_m"] = round(hauteur, 3)
        if abs(zmin) > 0.02:
            rapport.avertissements.append(f"Les pieds ne sont pas posés au sol (z minimum = {zmin:.3f} m) : place-les à z = 0.")
        if not 0.4 <= hauteur <= 3.0:
            rapport.avertissements.append(f"Hauteur inhabituelle : {hauteur:.2f} m. Vérifie les unités.")
        if "tete" in carte and hauteur > 0:
            menton = _menton(armature, carte, maillages, gardes)
            ratio = (zmax - menton) / hauteur
            rapport.infos["proportion_tete"] = round(ratio, 3)
            # Humain réaliste : environ 1/7,5 de la hauteur (≈ 0,13). Bible cartoon : tête agrandie d'au moins 25 %.
            if ratio < 0.13 * 1.25:
                rapport.avertissements.append(f"Tête proportionnellement petite ({ratio:.0%} de la hauteur, du menton au sommet) : "
                                              "la bible du studio demande une tête cartoon agrandie (au moins 16 %).")

    # Poids de déformation, polygones, formes du visage.
    groupes_os = set(os_deformants)
    triangles = 0
    formes = []
    for m in maillages:
        me = m.data
        g = gardes[m.name]
        visible = (lambda i: True) if g is None else (lambda i, g=g: i in g)
        triangles += sum(len(p.vertices) - 2 for p in me.polygons if all(visible(i) for i in p.vertices))
        noms_groupes = {gr.index: gr.name for gr in m.vertex_groups}
        trop, sans = 0, 0
        for v in me.vertices:
            if not visible(v.index):
                continue
            poids = [gr.weight for gr in v.groups if noms_groupes.get(gr.group) in groupes_os and gr.weight > 1e-4]
            if len(poids) > MAX_INFLUENCES:
                trop += 1
            if not poids:
                sans += 1
        if trop:
            rapport.avertissements.append(f"« {m.name} » : {trop} sommets ont plus de {MAX_INFLUENCES} influences d'os "
                                          "(l'export garde les 4 plus fortes). Utilise Poids → Limiter le total.")
        if sans:
            rapport.erreurs.append(f"« {m.name} » : {sans} sommets visibles n'ont aucun poids d'os (ils ne suivront pas l'animation).")
        if me.shape_keys:
            formes += [k.name for k in me.shape_keys.key_blocks[1:]]
    rapport.infos["triangles"] = triangles
    if triangles > MAX_TRIANGLES:
        rapport.avertissements.append(f"{triangles} triangles : au-delà de {MAX_TRIANGLES}, l'aperçu risque de ralentir.")
    visage = S.formes_visage(formes)
    rapport.infos["formes"] = visage
    rapport.infos["formes_exportees"] = S.noms_formes_utilisees(visage)
    if "ouvert" not in visage["visemes"]:
        rapport.avertissements.append("Pas de shape key de bouche ouverte (« bouche_ouvert », « bouche_A » ou « jawOpen ») : "
                                      "la bouche ne bougera pas pendant les dialogues.")
    if not visage["expressions"]:
        rapport.avertissements.append("Aucune shape key d'expression (expr_joie, expr_colere, expr_triste, expr_surprise, expr_peur).")

    # Accessoires attachés, cheveux en courbes, matériaux et textures de tout ce qui est exporté.
    exportes = objets_exportes(armature)
    rapport.infos["accessoires"] = [o.name for o in exportes if o.type == "MESH" and o not in maillages]
    for o in _descendants(armature):
        if o.type in ("CURVES", "CURVE") and not o.hide_render:
            rapport.avertissements.append(f"« {o.name} » est fait de courbes (cheveux) : le format glTF ne les exporte pas. "
                                          "Pour qu'ils apparaissent dans le studio, convertis-les en maillage (cartes de cheveux ou volume).")
    vus = set()
    for o in exportes:
        if o.type != "MESH":
            continue
        for slot in o.material_slots:
            if slot.material and slot.material.name not in vus:
                vus.add(slot.material.name)
                _verifier_materiau(slot.material, rapport)

    actions = [a.name for a in bpy.data.actions if _action_de(a, armature)]
    rapport.infos["clips"] = actions
    return rapport


def _menton(armature, carte, maillages, gardes):
    """Hauteur du menton : point le plus bas des sommets qui suivent surtout la tête ou un os du visage
    (os situés dans la tête, hors chaîne du cou). Mesure géométrique, indépendante des conventions de rig."""
    bones = armature.data.bones
    mat = armature.matrix_world
    tete = bones[carte["tete"]]
    z_tete = (mat @ tete.head_local).z
    ancetres = set()
    b = tete.parent
    while b is not None:
        ancetres.add(b.name)
        b = b.parent
    corps = set(carte.values()) - {tete.name}
    visage = {tete.name}
    for b in bones:
        if not b.use_deform or b.name in corps or b.name in ancetres:
            continue
        h = mat @ b.head_local
        if h.z >= z_tete - 0.12 and abs(h.x) < 0.12:
            visage.add(b.name)
    bas = None
    for m in maillages:
        g = gardes[m.name]
        noms = {gr.index: gr.name for gr in m.vertex_groups}
        for v in m.data.vertices:
            if g is not None and v.index not in g:
                continue
            poids = [(gr.weight, noms.get(gr.group)) for gr in v.groups if noms.get(gr.group) in bones and bones[noms.get(gr.group)].use_deform]
            if poids and max(poids)[1] in visage:
                z = (m.matrix_world @ v.co).z
                bas = z if bas is None else min(bas, z)
    return bas if bas is not None else z_tete


def _action_de(action, armature):
    """Vrai si l'action anime des os de cette armature."""
    noms = {b.name for b in armature.data.bones}
    for courbe in _courbes(action):
        chemin = courbe.data_path
        if chemin.startswith('pose.bones["'):
            if chemin.split('"')[1] in noms:
                return True
    return False


def _courbes(action):
    # Blender 4.4+ : les courbes sont rangées par calques et canaux (actions à « slots »).
    if hasattr(action, "layers") and len(action.layers):
        for calque in action.layers:
            for bande in calque.strips:
                for sac in getattr(bande, "channelbags", []):
                    yield from sac.fcurves
    elif hasattr(action, "fcurves"):
        yield from action.fcurves


def image_disponible(image):
    """Vrai si les pixels de l'image peuvent être lus (empaquetée ou fichier présent sur ce disque)."""
    if image.packed_file or image.source in ("GENERATED", "VIEWER"):
        return True
    return bool(image.filepath) and os.path.exists(bpy.path.abspath(image.filepath, library=image.library))


def principled_direct(materiau):
    """Le nœud Principled BSDF au premier niveau de l'arbre (le seul que l'exporteur glTF sait lire)."""
    arbre = materiau.node_tree if getattr(materiau, "node_tree", None) else None
    if arbre is None:
        return None
    return next((n for n in arbre.nodes if n.type == "BSDF_PRINCIPLED"), None)


def _verifier_materiau(materiau, rapport):
    if principled_direct(materiau) is None:
        c = materiau.diffuse_color
        rapport.avertissements.append(f"Matériau « {materiau.name} » : pas de Principled BSDF au premier niveau (groupe de nœuds ?). "
                                      f"glTF ne peut pas le lire : l'export utilise sa couleur d'affichage "
                                      f"({c[0]:.2f}, {c[1]:.2f}, {c[2]:.2f}).")
    for n in materiau.node_tree.nodes if materiau.node_tree else []:
        if n.type == "TEX_IMAGE" and n.image:
            if not image_disponible(n.image):
                rapport.avertissements.append(f"Texture « {n.image.name} » introuvable sur ce disque (non empaquetée) : "
                                              "Fichier → Données externes → Empaqueter les ressources, puis enregistre.")
            elif max(n.image.size) > MAX_TEXTURE:
                rapport.avertissements.append(f"Texture « {n.image.name} » de {n.image.size[0]} × {n.image.size[1]} : "
                                              f"au-delà de {MAX_TEXTURE} px, elle alourdit le studio inutilement.")
