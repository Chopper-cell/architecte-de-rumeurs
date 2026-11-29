# SPDX-License-Identifier: GPL-3.0-or-later
"""Stylisation cartoon de Kaito (option A de la bible graphique), sur une COPIE du fichier.

    python3 blender/exemples/styliser_kaito.py Kaito_v001.blend Kaito_v002.blend [facteur_tete=1.30]
    (ou : blender -b Kaito_v001.blend --python blender/exemples/styliser_kaito.py -- Kaito_v001.blend Kaito_v002.blend)

Le fichier d'entrée n'est jamais modifié : le résultat est enregistré sous un autre nom.

1. Tête agrandie (facteur 1,30 par défaut) : maillages, 175 formes (shape keys), os du visage, yeux, dents,
   langue, cuir chevelu. Le raccord au cou suit les poids de peau (aucune cassure).
1 bis. Visage cartoon « naturel » : yeux agrandis (globes, paupières, cils, os des yeux, clignements compris),
   petit nez, mâchoire raccourcie et menton adouci (visage plus rond), joues rebondies ; peau et lèvres chaleureuses.
   Mains ×1,2 et pieds ×1,15 (bible graphique), poignets et chevilles fixes.
2. Cheveux cartoon : une mèche effilée en maillage par courbe guide (les courbes de cheveux ne passent pas en glTF).
3. Aplats de couleur repris des nœuds du fichier (les textures d'origine ne sont pas dans le fichier), iris et pupilles.
4. Au plus 4 os par sommet (poids normalisés).
5. Voix d'homme (propriété studio_genre de l'armature).
"""
import math
import re
import sys

import bpy
import numpy as np
from mathutils import Vector

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
ENTREE, SORTIE = ARGS[0], ARGS[1]
FACTEUR = float(ARGS[2]) if len(ARGS) > 2 else 1.30
assert bpy.path.abspath(ENTREE) != bpy.path.abspath(SORTIE), "la sortie doit être un autre fichier"

bpy.ops.wm.open_mainfile(filepath=ENTREE)
rig = bpy.data.objects["KAITO_Rig"]
os_ = rig.data.bones
TETE = "DEF-spine.006"
COU = re.compile(r"spine\.00[0-5]|neck|chest|torso|hips|shoulder|breast|clavicle")

# ---------- Os de la tête (même règle que la mesure du menton de l'extension) ----------
z_tete = os_[TETE].head_local.z
os_tete = {b.name for b in os_ if b.head_local.z >= z_tete - 0.12 and abs(b.head_local.x) < 0.12 and not COU.search(b.name)}
os_tete |= {b.name for b in os_ if "spine.006" in b.name}
deformants_tete = {n for n in os_tete if os_[n].use_deform}

# Centre de l'agrandissement : sous le menton, au milieu de la tête en profondeur.
CENTRE = Vector((0.0, -0.03, z_tete - 0.10))


def agrandir(p, w):
    """p : tableau (n, 3) en coordonnées monde ; w : poids de tête (n,) entre 0 et 1."""
    k = 1.0 + (FACTEUR - 1.0) * w
    c = np.array(CENTRE)
    return c + (p - c) * k[:, None]


def poids_tete(o):
    """Part des poids de peau qui va aux os de la tête, pour chaque sommet."""
    noms = {g.index: g.name for g in o.vertex_groups}
    w = np.zeros(len(o.data.vertices))
    for v in o.data.vertices:
        total = tete = 0.0
        for g in v.groups:
            n = noms.get(g.group)
            if n in os_ and os_[n].use_deform:
                total += g.weight
                if n in deformants_tete:
                    tete += g.weight
        w[v.index] = tete / total if total > 0 else 0.0
    return w


def transformer_maillage(o, w):
    m = np.array(o.matrix_world)
    inv = np.linalg.inv(m)

    def monde(local):
        h = np.c_[local, np.ones(len(local))]
        return (h @ m.T)[:, :3]

    def localement(p):
        h = np.c_[p, np.ones(len(p))]
        return (h @ inv.T)[:, :3]

    n = len(o.data.vertices)
    if o.data.shape_keys:
        for bloc in o.data.shape_keys.key_blocks:
            co = np.empty(n * 3, dtype=np.float32)
            bloc.data.foreach_get("co", co)
            bloc.data.foreach_set("co", localement(agrandir(monde(co.reshape(-1, 3)), w)).astype(np.float32).ravel())
    co = np.empty(n * 3, dtype=np.float32)
    o.data.vertices.foreach_get("co", co)
    o.data.vertices.foreach_set("co", localement(agrandir(monde(co.reshape(-1, 3)), w)).astype(np.float32).ravel())
    o.data.update()


journal = []

# Sourcils collés par « Surface Deform » : on les fige sur la peau d'origine AVANT toute modification
# (sinon ils explosent quand le visage change), puis ils suivent le squelette par leurs groupes de sommets.
for o in [x for x in bpy.data.objects if x.type == "MESH" and any(m.type == "SURFACE_DEFORM" for m in x.modifiers)]:
    for m in [m for m in o.modifiers if m.type == "SURFACE_DEFORM"]:
        with bpy.context.temp_override(object=o, active_object=o, selected_objects=[o], selected_editable_objects=[o]):
            bpy.ops.object.modifier_apply(modifier=m.name)
    if not any(m.type == "ARMATURE" for m in o.modifiers):
        o.modifiers.new("Armature", "ARMATURE").object = rig
    journal.append(f"{o.name} : figé sur la peau, suit le squelette")

# Objets attachés à un os : on mémorise leur place, qui changerait avec les os.
attaches = {o: o.matrix_world.copy() for o in bpy.data.objects if o.parent == rig and o.parent_type == "BONE"}

# 1a. Maillages déformés par le squelette.
for o in bpy.data.objects:
    if o.type != "MESH" or o.parent != rig or o.parent_type == "BONE":
        continue
    w = poids_tete(o)
    if w.max() > 0:
        transformer_maillage(o, w)
        journal.append(f"{o.name} : {int((w > 0.01).sum())} sommets agrandis")

# 1b. Os de la tête.
bpy.context.view_layer.objects.active = rig
for o in bpy.context.view_layer.objects:
    o.select_set(o == rig)
bpy.ops.object.mode_set(mode="EDIT")
# Positions lues AVANT toute écriture : déplacer la queue d'un os déplace aussi la tête de ses enfants connectés.
origines = {eb.name: (eb.head.copy(), eb.tail.copy()) for eb in rig.data.edit_bones}
for eb in rig.data.edit_bones:
    if eb.name in os_tete:
        tete, queue = agrandir(np.array([origines[eb.name][0][:], origines[eb.name][1][:]]), np.ones(2))
        eb.head, eb.tail = Vector(tete), Vector(queue)
bpy.ops.object.mode_set(mode="OBJECT")
journal.append(f"{len(os_tete)} os de la tête déplacés")

# 1c. Objets attachés : remis en place ; ceux de la tête (cuir chevelu, guides des cheveux) agrandis.
for o, mw in attaches.items():
    o.matrix_world = mw
bpy.context.view_layer.update()
for o in attaches:
    if o.parent_bone not in os_tete:
        continue
    if o.type == "MESH":
        transformer_maillage(o, np.ones(len(o.data.vertices)))
    elif o.type == "CURVES":
        m = np.array(o.matrix_world)
        pos = np.array([p.position[:] for p in o.data.points])
        p = (np.c_[pos, np.ones(len(pos))] @ m.T)[:, :3]
        p = agrandir(p, np.ones(len(p)))
        loc = (np.c_[p, np.ones(len(p))] @ np.linalg.inv(m).T)[:, :3]
        for i, pt in enumerate(o.data.points):
            pt.position = loc[i]
    journal.append(f"{o.name} : agrandi avec la tête")

# ---------- 1 bis. Visage cartoon ----------
# Déformations locales à décroissance douce : facteur plein jusqu'à r_in, nul au-delà de r_out.
# Les distances sont mesurées sur la forme RÉELLE (mélange des formes morphologiques MakeHuman actives),
# puis la même mise à l'échelle est appliquée à chaque shape key : le mélange et les expressions restent cohérents.
YEUX, NEZ = 1.40, 0.70
MACHOIRE = (1.08, 0.86, 0.84)   # largeur, avancée, hauteur du bas du visage
JOUES = 0.007                    # mètres
MAINS, PIEDS = 1.20, 1.15


def positions_reelles(o):
    n = len(o.data.vertices)
    m = np.array(o.matrix_world)

    def lire(bloc):
        a = np.empty(n * 3, dtype=np.float32)
        bloc.data.foreach_get("co", a)
        return a.reshape(-1, 3).astype(np.float64)

    if o.data.shape_keys:
        blocs = o.data.shape_keys.key_blocks
        co = lire(blocs[0])
        for b in blocs[1:]:
            if b.value and not b.mute:
                co += b.value * (lire(b) - lire(b.relative_key))
    else:
        co = np.array([v.co[:] for v in o.data.vertices])
    return (np.c_[co, np.ones(n)] @ m.T)[:, :3]


def zone(p, centre, r_in, r_out):
    d = np.linalg.norm(p - np.array(centre), axis=-1)
    x = np.clip((r_out - d) / (r_out - r_in), 0.0, 1.0)
    return x * x * (3 - 2 * x)


def _deformer(poids_maillage, poids_os, centre, echelle, decalage, nom):
    """Champ de déformation p → p + w·(c + S·(p − c) + t − p), avec w entre 0 et 1.
    poids_maillage(o) donne w par sommet (mesuré sur la forme réelle) ; poids_os(nom, points) donne w aux extrémités
    d'un os. Le même champ s'applique à toutes les shape keys et aux os : expressions et rig restent cohérents."""
    c = np.array(centre, dtype=float)
    S = np.array(echelle if np.ndim(echelle) else [echelle] * 3, dtype=float)
    T = np.array(decalage, dtype=float)

    def deplacer(p, w):
        return p + w[:, None] * ((c + (p - c) * S + T) - p)

    total = 0
    for o in bpy.data.objects:
        if o.type != "MESH" or o.parent != rig or o.parent_type == "BONE" or o.name == "KAITO_Hair_Cartoon":
            continue
        w = poids_maillage(o)
        if w.max() <= 0:
            continue
        mw = np.array(o.matrix_world)
        inv = np.linalg.inv(mw)
        n = len(o.data.vertices)

        def appliquer(local):
            p = (np.c_[local, np.ones(n)] @ mw.T)[:, :3]
            return (np.c_[deplacer(p, w), np.ones(n)] @ inv.T)[:, :3].astype(np.float32).ravel()

        for bloc in (list(o.data.shape_keys.key_blocks) if o.data.shape_keys else []):
            a = np.empty(n * 3, dtype=np.float32)
            bloc.data.foreach_get("co", a)
            bloc.data.foreach_set("co", appliquer(a.reshape(-1, 3)))
        a = np.empty(n * 3, dtype=np.float32)
        o.data.vertices.foreach_get("co", a)
        o.data.vertices.foreach_set("co", appliquer(a.reshape(-1, 3)))
        o.data.update()
        total += int((w > 0.01).sum())
    bpy.ops.object.mode_set(mode="EDIT")
    # Positions lues avant toute écriture (les enfants connectés suivent la queue de leur parent).
    origines = {eb.name: (eb.head.copy(), eb.tail.copy()) for eb in rig.data.edit_bones}
    nb_os = 0
    for eb in rig.data.edit_bones:
        points = np.array([origines[eb.name][0][:], origines[eb.name][1][:]])
        w = poids_os(eb.name, points)
        if w.max() > 0:
            tete, queue = deplacer(points, w)
            eb.head, eb.tail = Vector(tete), Vector(queue)
            nb_os += 1
    bpy.ops.object.mode_set(mode="OBJECT")
    journal.append(f"{nom} — {total} sommets, {nb_os} os")


def deformer_zone(centre, r_in, r_out, echelle, nom, decalage=(0.0, 0.0, 0.0)):
    """Zone sphérique à décroissance douce autour de `centre`."""
    _deformer(lambda o: zone(positions_reelles(o), centre, r_in, r_out),
              lambda n, pts: zone(pts, centre, r_in, r_out), centre, echelle, decalage, nom)


def deformer_membre(motif, cote, centre, echelle, nom):
    """Membre repéré par ses os (main, pied) : sommets pondérés par leur part de poids sur ces os."""
    # Côté : « .L », y compris les doublons numérotés de Rigify (« f_index.01.L.001 », bouts des doigts).
    ensemble = {b.name for b in os_ if re.search(motif, b.name) and re.search(r"\." + cote + r"(\.\d+)?$", b.name)}
    deformants = {n for n in ensemble if os_[n].use_deform}

    def poids_maillage(o):
        noms = {g.index: g.name for g in o.vertex_groups}
        w = np.zeros(len(o.data.vertices))
        if not deformants & set(noms.values()):
            return w
        for v in o.data.vertices:
            total = part = 0.0
            for g in v.groups:
                n = noms.get(g.group)
                if n in os_ and os_[n].use_deform:
                    total += g.weight
                    part += g.weight if n in deformants else 0.0
            w[v.index] = part / total if total > 0 else 0.0
        return w

    _deformer(poids_maillage, lambda n, pts: np.ones(2) if n in ensemble else np.zeros(2), centre, echelle, (0, 0, 0), nom)


bpy.context.view_layer.objects.active = rig
yeux_co = positions_reelles(bpy.data.objects["KAITO_Eyes"])
for cote in (1, -1):
    oeil = yeux_co[(yeux_co[:, 0] > 0) == (cote > 0)]
    centre_oeil = oeil.mean(axis=0)
    rayon_oeil = (oeil[:, 0].max() - oeil[:, 0].min()) / 2
    deformer_zone(centre_oeil, rayon_oeil * 1.2, rayon_oeil * 2.5, YEUX, f"visage : œil {'gauche' if cote > 0 else 'droit'} ×{YEUX}")

# Repères sur l'axe du visage (forme réelle) : pointe du nez, menton.
corps = positions_reelles(bpy.data.objects["KAITO_Body"])
z_yeux = float(yeux_co[:, 2].mean())
axe = corps[(np.abs(corps[:, 0]) < 0.004) & (corps[:, 1] < -0.1)]
nez_zone = axe[(axe[:, 2] < z_yeux - 0.02) & (axe[:, 2] > z_yeux - 0.09)]
pointe = nez_zone[nez_zone[:, 1].argmin()]
menton_zone = axe[(axe[:, 2] < z_yeux - 0.11) & (axe[:, 2] > z_yeux - 0.17)]
menton = menton_zone[menton_zone[:, 1].argmin()]
deformer_zone((0.0, pointe[1] + 0.03, pointe[2]), 0.012, 0.045, NEZ, f"visage : nez ×{NEZ}")
# Mâchoire plus courte et menton adouci : visage plus rond.
deformer_zone((0.0, menton[1] + 0.06, menton[2] + 0.01), 0.03, 0.085, MACHOIRE, f"visage : mâchoire {MACHOIRE}")
# Joues rebondies.
for cote in (1, -1):
    deformer_zone((cote * 0.055, pointe[1] + 0.05, pointe[2] - 0.005), 0.008, 0.035, 1.0,
                  f"visage : joue {'gauche' if cote > 0 else 'droite'}", decalage=(cote * JOUES, -JOUES, 0.002))

# Mains et pieds plus grands (bible : mains ×1,15 à 1,45, pieds ≥ ×1,1) ; poignets et chevilles fixes, semelles au sol.
for cote in ("L", "R"):
    poignet = rig.data.bones[f"DEF-hand.{cote}"].head_local
    deformer_membre(r"hand|thumb|f_index|f_middle|f_ring|f_pinky|palm", cote, poignet, MAINS, f"main {cote} ×{MAINS}")
    cheville = rig.data.bones[f"DEF-foot.{cote}"].head_local
    deformer_membre(r"foot|toe|heel", cote, cheville, (PIEDS, PIEDS, 1.0), f"pied {cote} ×{PIEDS}")

# Sourcils plus fins : sans leur texture transparente, la carte entière se voit ; on l'amincit autour de sa ligne médiane.
sourcils = bpy.data.objects.get("KAITO_Eyebrows")
if sourcils is not None:
    mw = np.array(sourcils.matrix_world)
    co = np.array([v.co[:] for v in sourcils.data.vertices])
    p = (np.c_[co, np.ones(len(co))] @ mw.T)[:, :3]
    for cote in (p[:, 0] >= 0, p[:, 0] < 0):
        q = p[cote]
        milieu = np.polyval(np.polyfit(q[:, 0], q[:, 2], 2), q[:, 0])
        q[:, 2] = milieu + (q[:, 2] - milieu) * 0.6
        p[cote] = q
    loc = (np.c_[p, np.ones(len(p))] @ np.linalg.inv(mw).T)[:, :3]
    sourcils.data.vertices.foreach_set("co", loc.astype(np.float32).ravel())
    sourcils.data.update()
    journal.append("sourcils amincis")

# ---------- 2. Cheveux cartoon : une mèche effilée par courbe guide ----------
guides = bpy.data.objects["KAITO_Hair_Guides"]
m = guides.matrix_world
COTES, ANNEAUX, RAYON = 4, 6, 0.0115
sommets, faces = [], []
for courbe in guides.data.curves:
    pts = np.array([(m @ Vector(guides.data.points[i].position))[:] for i in range(courbe.first_point_index, courbe.first_point_index + courbe.points_length)])
    longueurs = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
    if longueurs[-1] < 0.01:
        continue
    t = np.linspace(0, longueurs[-1], ANNEAUX)
    ech = np.stack([np.interp(t, longueurs, pts[:, k]) for k in range(3)], axis=1)
    tangentes = np.gradient(ech, axis=0)
    tangentes /= np.linalg.norm(tangentes, axis=1)[:, None]
    normale = np.cross(tangentes[0], [0.0, 0.0, 1.0] if abs(tangentes[0][2]) < 0.9 else [1.0, 0.0, 0.0])
    normale /= np.linalg.norm(normale)
    base = len(sommets)
    for i in range(ANNEAUX):
        # Transport parallèle du repère le long de la mèche (pas de torsion).
        normale = normale - tangentes[i] * normale.dot(tangentes[i])
        normale /= np.linalg.norm(normale)
        binormale = np.cross(tangentes[i], normale)
        r = RAYON * (1.0 - 0.92 * (i / (ANNEAUX - 1)) ** 1.3)
        for k in range(COTES):
            a = 2 * math.pi * k / COTES
            sommets.append(ech[i] + r * (math.cos(a) * normale + math.sin(a) * binormale))
    for i in range(ANNEAUX - 1):
        for k in range(COTES):
            a, b = base + i * COTES + k, base + i * COTES + (k + 1) % COTES
            faces.append((a, b, b + COTES, a + COTES))
    pointe = len(sommets)
    sommets.append(ech[-1] + tangentes[-1] * 0.004)
    dernier = base + (ANNEAUX - 1) * COTES
    for k in range(COTES):
        faces.append((dernier + k, dernier + (k + 1) % COTES, pointe))

maillage = bpy.data.meshes.new("KAITO_Hair_Cartoon")
maillage.from_pydata([tuple(v) for v in sommets], [], faces)
maillage.validate()
for p in maillage.polygons:
    p.use_smooth = True
cheveux = bpy.data.objects.new("KAITO_Hair_Cartoon", maillage)
guides.users_collection[0].objects.link(cheveux)
cheveux.parent = rig
groupe = cheveux.vertex_groups.new(name=TETE)
groupe.add(list(range(len(sommets))), 1.0, "REPLACE")
mod = cheveux.modifiers.new("Armature", "ARMATURE")
mod.object = rig
guides.hide_render = True
guides.hide_viewport = True
journal.append(f"cheveux cartoon : {len(guides.data.curves)} mèches, {len(faces)} faces")

# ---------- 3. Aplats de couleur (repris des nœuds du fichier ; textures absentes) ----------


def aplat(nom, couleur, rugosite=0.65):
    mat = bpy.data.materials.get(nom)
    if mat is None:
        mat = bpy.data.materials.new(nom)
    if mat.node_tree is None:
        mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    sortie = nt.nodes.new("ShaderNodeOutputMaterial")
    p = nt.nodes.new("ShaderNodeBsdfPrincipled")
    p.inputs["Base Color"].default_value = (*couleur, 1.0)
    p.inputs["Roughness"].default_value = rugosite
    nt.links.new(p.outputs["BSDF"], sortie.inputs["Surface"])
    mat.diffuse_color = (*couleur, 1.0)
    return mat


# Peau naturelle chaleureuse (la couleur d'affichage d'origine, 0.72/0.57/0.43, ressortait presque blanche en cartoon).
PEAU = (0.60, 0.36, 0.24)
LEVRES = (0.45, 0.19, 0.15)
COULEURS = {
    # Peau MPFB (groupe de nœuds illisible en glTF) : couleur d'affichage du fichier.
    **{n: PEAU for n in ["KAITO_MAT_Skin", "KAITO_Body.body", "KAITO_Body.ears",
                         "KAITO_Body.fingernails", "KAITO_Body.toenails", "KAITO_Body.nipple"]},
    "KAITO_Body.lips": LEVRES,
    # Rampes de couleur des matériaux procéduraux du fichier (valeur médiane).
    "KAITO_MAT_HairStrands": (0.16, 0.10, 0.04),
    "KAITO_MAT_ScalpTint": (0.13, 0.08, 0.03),
    "KAITO_MAT_Leather": (0.025, 0.018, 0.009),
    "KAITO_MAT_Outfit": (0.04, 0.04, 0.037),
    "KAITO_MAT_Shoes": (0.09, 0.09, 0.09),
    # Sourcils et cils : couleur des cheveux, assombrie (leur couleur d'affichage d'origine, rouge brique, ressortait en rouge).
    "KAITO_MAT_Eyebrows.001": (0.06, 0.035, 0.015),
    "KAITO_Body.eyelashes02": (0.04, 0.025, 0.01),
    # Textures absentes : couleurs d'affichage du fichier.
    "KAITO_Body.teeth_base": (0.95, 0.95, 0.95),
    "KAITO_Body.tongue01": tuple(bpy.data.materials["KAITO_Body.tongue01"].diffuse_color[:3]),
    "KAITO_MAT_Eyes": (0.95, 0.95, 0.95),
}
for nom, c in COULEURS.items():
    aplat(nom, c)
cheveux.data.materials.append(bpy.data.materials["KAITO_MAT_HairStrands"])
journal.append(f"{len(COULEURS)} matériaux en aplats")

# Iris (bleu : la texture d'origine s'appelait « blue_eye.png ») et pupilles, par direction depuis le centre de chaque œil.
yeux = bpy.data.objects["KAITO_Eyes"]
iris = aplat("KAITO_MAT_Iris", (0.06, 0.22, 0.55), 0.3)
pupille = aplat("KAITO_MAT_Pupille", (0.01, 0.01, 0.012), 0.2)
yeux.data.materials.append(iris)
yeux.data.materials.append(pupille)
i_iris, i_pupille = len(yeux.data.materials) - 2, len(yeux.data.materials) - 1
co = np.array([(yeux.matrix_world @ v.co)[:] for v in yeux.data.vertices])
centres = {c: co[(co[:, 0] > 0) == (c == "L")].mean(axis=0) for c in ("L", "R")}
for p in yeux.data.polygons:
    centre_face = np.array((yeux.matrix_world @ p.center)[:])
    c = centres["L" if centre_face[0] > 0 else "R"]
    d = centre_face - c
    d /= np.linalg.norm(d)
    angle = math.degrees(math.acos(max(-1.0, min(1.0, -d[1]))))
    if angle < 17:
        p.material_index = i_pupille
    elif angle < 40:
        p.material_index = i_iris

# ---------- 4. Au plus 4 os par sommet ----------
corriges = 0
for o in bpy.data.objects:
    if o.type != "MESH" or not any(m.type == "ARMATURE" for m in o.modifiers):
        continue
    noms = {g.index: g.name for g in o.vertex_groups}
    for v in o.data.vertices:
        poids = [(g.weight, g.group) for g in v.groups if noms.get(g.group) in os_ and os_[noms[g.group]].use_deform and g.weight > 0]
        if len(poids) <= 4:
            continue
        poids.sort(reverse=True)
        garde = poids[:4]
        total = sum(w for w, _ in garde)
        for w, gi in poids[4:]:
            o.vertex_groups[gi].remove([v.index])
        for w, gi in garde:
            o.vertex_groups[gi].add([v.index], w / total, "REPLACE")
        corriges += 1
journal.append(f"{corriges} sommets ramenés à 4 os")

# ---------- Contraintes Rigify : longueurs de repos recalculées ----------
# « Stretch To » et « Limit Distance » mémorisent une longueur de repos : après le déplacement des os,
# on la remet à zéro, ce qui demande à Blender de la recalculer (comme les boutons « Reset » de l'interface).
remises = 0
for pb in rig.pose.bones:
    for k in pb.constraints:
        if k.type == "STRETCH_TO":
            k.rest_length = 0.0
            remises += 1
        elif k.type == "LIMIT_DISTANCE":
            k.distance = 0.0
            remises += 1
bpy.context.view_layer.update()
journal.append(f"{remises} contraintes Rigify recalculées")

# ---------- 5. Voix ----------
rig["studio_genre"] = "homme"
journal.append("voix : homme")

bpy.ops.wm.save_as_mainfile(filepath=SORTIE, copy=True, compress=True)
print("\n".join(journal))
print("Enregistré :", SORTIE)
