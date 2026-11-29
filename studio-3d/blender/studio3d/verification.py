# SPDX-License-Identifier: GPL-3.0-or-later
"""Vérifications d'un personnage avant export vers le studio (nécessite Blender)."""

import bpy
from mathutils import Vector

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
    maillages = maillages_de(armature)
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
    rapport.infos["os_non_reconnus"] = inconnus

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

    # Dimensions (boîte englobante des maillages, en mètres).
    if maillages:
        coins = [m.matrix_world @ Vector(c) for m in maillages for c in m.bound_box]
        zmin, zmax = min(c.z for c in coins), max(c.z for c in coins)
        hauteur = zmax - zmin
        rapport.infos["hauteur_m"] = round(hauteur, 3)
        if abs(zmin) > 0.02:
            rapport.avertissements.append(f"Les pieds ne sont pas posés au sol (z minimum = {zmin:.3f} m) : place-les à z = 0.")
        if not 0.4 <= hauteur <= 3.0:
            rapport.avertissements.append(f"Hauteur inhabituelle : {hauteur:.2f} m. Vérifie les unités.")
        if "tete" in carte and hauteur > 0:
            tete = bones[carte["tete"]]
            haut_tete = zmax - (mat @ tete.head_local).z
            ratio = haut_tete / hauteur
            rapport.infos["proportion_tete"] = round(ratio, 3)
            # Humain réaliste : environ 1/7,5 de la hauteur (≈ 0,13). Bible cartoon : tête agrandie d'au moins 25 %.
            if ratio < 0.13 * 1.25:
                rapport.avertissements.append(f"Tête proportionnellement petite ({ratio:.0%} de la hauteur) : "
                                              "la bible du studio demande une tête cartoon agrandie (au moins 16 %).")

    # Poids de déformation, polygones, formes du visage, matériaux.
    groupes_os = set(os_deformants)
    triangles = 0
    formes = []
    for m in maillages:
        me = m.data
        triangles += sum(len(p.vertices) - 2 for p in me.polygons)
        noms_groupes = {g.index: g.name for g in m.vertex_groups}
        trop, sans = 0, 0
        for v in me.vertices:
            poids = [g.weight for g in v.groups if noms_groupes.get(g.group) in groupes_os and g.weight > 1e-4]
            if len(poids) > MAX_INFLUENCES:
                trop += 1
            if not poids:
                sans += 1
        if trop:
            rapport.avertissements.append(f"« {m.name} » : {trop} sommets ont plus de {MAX_INFLUENCES} influences d'os "
                                          "(l'export garde les 4 plus fortes). Utilise Poids → Limiter le total.")
        if sans:
            rapport.erreurs.append(f"« {m.name} » : {sans} sommets n'ont aucun poids d'os (ils ne suivront pas l'animation).")
        if me.shape_keys:
            formes += [k.name for k in me.shape_keys.key_blocks[1:]]
        for slot in m.material_slots:
            _verifier_materiau(slot.material, rapport)
    rapport.infos["triangles"] = triangles
    if triangles > MAX_TRIANGLES:
        rapport.avertissements.append(f"{triangles} triangles : au-delà de {MAX_TRIANGLES}, l'aperçu risque de ralentir.")
    visage = S.formes_visage(formes)
    rapport.infos["formes"] = visage
    if "ouvert" not in visage["visemes"]:
        rapport.avertissements.append("Pas de shape key de bouche ouverte (« bouche_ouvert » ou « bouche_A ») : "
                                      "la bouche ne bougera pas pendant les dialogues.")
    if not visage["expressions"]:
        rapport.avertissements.append("Aucune shape key d'expression (expr_joie, expr_colere, expr_triste, expr_surprise, expr_peur).")

    actions = [a.name for a in bpy.data.actions if _action_de(a, armature)]
    rapport.infos["clips"] = actions
    return rapport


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


def _verifier_materiau(materiau, rapport):
    if materiau is None:
        return
    arbre = materiau.node_tree if getattr(materiau, "node_tree", None) else None
    if arbre is None or not any(n.type == "BSDF_PRINCIPLED" for n in arbre.nodes):
        rapport.avertissements.append(f"Matériau « {materiau.name} » : utilise un Principled BSDF "
                                      "(les autres nœuds ne sont pas exportés en glTF).")
        return
    for n in materiau.node_tree.nodes:
        if n.type == "TEX_IMAGE" and n.image and max(n.image.size) > MAX_TEXTURE:
            rapport.avertissements.append(f"Texture « {n.image.name} » de {n.image.size[0]} × {n.image.size[1]} : "
                                          f"au-delà de {MAX_TEXTURE} px, elle alourdit le studio inutilement.")
