# SPDX-License-Identifier: GPL-3.0-or-later
"""Fabrique un personnage cartoon de démonstration conforme au studio, puis l'enregistre en .blend.

    blender -b --python creer_personnage_demo.py -- --sortie demo.blend

Il sert d'exemple des conventions du studio (noms d'os, shape keys, matériaux, clip) et de
personnage de test pour les vérifications automatiques. Fonctionne aussi avec le module Python `bpy`.
"""
import math
import os
import sys

import bpy  # doit précéder bmesh quand Blender est utilisé comme module Python
import bmesh  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402

# Squelette en pose T (Blender : Z en haut, le personnage regarde vers -Y). Hauteur ≈ 1,7 m, tête cartoon.
OS = {
    # nom: (tête, queue, parent)
    "bassin":       ((0, 0, 0.90), (0, 0, 1.00), None),
    "colonne":      ((0, 0, 1.00), (0, 0, 1.15), "bassin"),
    "poitrine":     ((0, 0, 1.15), (0, 0, 1.28), "colonne"),
    "cou":          ((0, 0, 1.28), (0, 0, 1.34), "poitrine"),
    "tete":         ((0, 0, 1.34), (0, 0, 1.70), "cou"),
    "bras.L":       ((0.17, 0, 1.25), (0.40, 0, 1.25), "poitrine"),
    "avant_bras.L": ((0.40, 0, 1.25), (0.60, 0, 1.25), "bras.L"),
    "main.L":       ((0.60, 0, 1.25), (0.70, 0, 1.25), "avant_bras.L"),
    "bras.R":       ((-0.17, 0, 1.25), (-0.40, 0, 1.25), "poitrine"),
    "avant_bras.R": ((-0.40, 0, 1.25), (-0.60, 0, 1.25), "bras.R"),
    "main.R":       ((-0.60, 0, 1.25), (-0.70, 0, 1.25), "avant_bras.R"),
    "cuisse.L":     ((0.10, 0, 0.90), (0.10, 0, 0.48), "bassin"),
    "jambe.L":      ((0.10, 0, 0.48), (0.10, 0, 0.10), "cuisse.L"),
    "pied.L":       ((0.10, 0, 0.10), (0.10, -0.16, 0.06), "jambe.L"),
    "cuisse.R":     ((-0.10, 0, 0.90), (-0.10, 0, 0.48), "bassin"),
    "jambe.R":      ((-0.10, 0, 0.48), (-0.10, 0, 0.10), "cuisse.R"),
    "pied.R":       ((-0.10, 0, 0.10), (-0.10, -0.16, 0.06), "jambe.R"),
}

# Volumes (os, rayon) : capsules simples le long des os, tête sphérique agrandie.
VOLUMES = {"bassin": 0.15, "colonne": 0.16, "poitrine": 0.17, "cou": 0.05,
           "bras.L": 0.055, "avant_bras.L": 0.045, "main.L": 0.06, "bras.R": 0.055, "avant_bras.R": 0.045, "main.R": 0.06,
           "cuisse.L": 0.075, "jambe.L": 0.06, "pied.L": 0.05, "cuisse.R": 0.075, "jambe.R": 0.06, "pied.R": 0.05}


def vider_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def creer_armature():
    donnees = bpy.data.armatures.new("Squelette")
    arm = bpy.data.objects.new("Demo", donnees)
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    arm.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    for nom, (tete, queue, parent) in OS.items():
        b = donnees.edit_bones.new(nom)
        b.head, b.tail = Vector(tete), Vector(queue)
        b.roll = 0
    for nom, (_, _, parent) in OS.items():
        if parent:
            donnees.edit_bones[nom].parent = donnees.edit_bones[parent]
            donnees.edit_bones[nom].use_connect = False
    bpy.ops.object.mode_set(mode="OBJECT")
    arm["studio_genre"] = "femme"
    arm["studio_voix"] = "aigue"
    arm["studio_nom"] = "Démo"
    return arm


def ajouter_volume(bm, groupes, nom_os, rayon, couche):
    tete, queue, _ = OS[nom_os]
    a, b = Vector(tete), Vector(queue)
    axe = b - a
    longueur = axe.length
    rot = axe.to_track_quat("Z", "Y").to_matrix().to_4x4()
    centre = (a + b) / 2
    avant = set(bm.verts)
    if nom_os == "tete":
        bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=16, radius=0.19,
                                  matrix=Matrix.Translation((0, 0, 1.50)) @ Matrix.Diagonal((1.05, 1, 1.1, 1)))
    else:
        bmesh.ops.create_cone(bm, cap_ends=True, segments=12, radius1=rayon, radius2=rayon * 0.9, depth=longueur,
                              matrix=Matrix.Translation(centre) @ rot)
    for v in set(bm.verts) - avant:
        v[couche][groupes[nom_os]] = 1.0


# Visage : deux yeux et une bouche (matériaux 1 et 2), pondérés sur la tête.
YEUX = [(-0.07, -0.175, 1.56), (0.07, -0.175, 1.56)]
BOUCHE = (0, -0.19, 1.43)


def ajouter_visage(bm, groupes, couche):
    elements = [(c, (0.035, 0.02, 0.04), 1) for c in YEUX] + [(BOUCHE, (0.06, 0.02, 0.018), 2)]
    for centre, taille, materiau in elements:
        avant_v, avant_f = set(bm.verts), set(bm.faces)
        bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=1,
                                  matrix=Matrix.Translation(centre) @ Matrix.Diagonal((*taille, 1)))
        for v in set(bm.verts) - avant_v:
            v[couche][groupes["tete"]] = 1.0
        for f in set(bm.faces) - avant_f:
            f.material_index = materiau


def creer_maillage(arm):
    me = bpy.data.meshes.new("Corps")
    obj = bpy.data.objects.new("Corps", me)
    bpy.context.scene.collection.objects.link(obj)
    groupes = {}
    for nom in list(VOLUMES) + ["tete"]:
        groupes[nom] = obj.vertex_groups.new(name=nom).index
    bm = bmesh.new()
    couche = bm.verts.layers.deform.verify()
    for nom, rayon in VOLUMES.items():
        ajouter_volume(bm, groupes, nom, rayon, couche)
    ajouter_volume(bm, groupes, "tete", 0, couche)
    ajouter_visage(bm, groupes, couche)
    bm.to_mesh(me)
    bm.free()
    obj.parent = arm
    mod = obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    return obj


def creer_formes(obj):
    """Shape keys : bouche ouverte, expression de joie, clignement (déplacements sur la face avant de la tête)."""
    obj.shape_key_add(name="Basis")
    def forme(nom, deplacement):
        k = obj.shape_key_add(name=nom, from_mix=False)
        for i, v in enumerate(obj.data.vertices):
            d = deplacement(v.co)
            if d:
                k.data[i].co = v.co + Vector(d)
    # Les formes ne déplacent que la bouche et les yeux (repérés par leur position).
    bouche = lambda c: abs(c.x) <= 0.061 and c.y < -0.165 and abs(c.z - BOUCHE[2]) <= 0.019
    oeil = lambda c: c.y < -0.15 and abs(c.z - 1.56) <= 0.041 and 0.03 < abs(c.x) < 0.11
    forme("bouche_ouvert", lambda c: (0, 0, (c.z - BOUCHE[2]) * 2.5) if bouche(c) else None)
    forme("expr_joie", lambda c: (0, 0, 0.025 * (c.x / 0.06) ** 2 - 0.004) if bouche(c) else None)
    forme("expr_triste", lambda c: (0, 0, -0.02 * (c.x / 0.06) ** 2 + 0.004) if bouche(c) else None)
    forme("expr_surprise", lambda c: (c.x * -0.35, 0, (c.z - BOUCHE[2]) * 2.0) if bouche(c) else None)
    forme("clignement", lambda c: (0, 0, -(c.z - 1.56) * 0.85) if oeil(c) else None)


def creer_materiau(obj):
    mat = bpy.data.materials.new("Peau_et_tenue")
    if mat.node_tree is None:  # Blender < 5 : les nœuds sont à activer (option supprimée en Blender 6)
        mat.use_nodes = True
    arbre = mat.node_tree
    bsdf = next(n for n in arbre.nodes if n.type == "BSDF_PRINCIPLED")
    image = bpy.data.images.new("motif", 64, 64)
    pixels = []
    for y in range(64):
        for x in range(64):
            bande = (y // 8) % 2
            pixels += [0.85, 0.45 + 0.3 * bande, 0.3, 1.0]
    image.pixels = pixels
    image.pack()
    tex = arbre.nodes.new("ShaderNodeTexImage")
    tex.image = image
    arbre.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    obj.data.materials.append(mat)
    for nom, couleur in (("Yeux", (0.03, 0.02, 0.05, 1)), ("Bouche", (0.35, 0.03, 0.06, 1))):
        m = bpy.data.materials.new(nom)
        if m.node_tree is None:
            m.use_nodes = True
        next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Base Color"].default_value = couleur
        obj.data.materials.append(m)


def creer_clip(arm):
    """Clip « salut » : le bras droit se lève et la main s'agite."""
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    pb = arm.pose.bones["bras.R"]
    pb.rotation_mode = "QUATERNION"
    for frame, angle in ((1, 0.0), (15, 1.2), (30, 1.0), (45, 1.2), (60, 0.0)):
        pb.rotation_quaternion = Matrix.Rotation(angle, 4, "Y").to_quaternion()
        pb.keyframe_insert("rotation_quaternion", frame=frame)
    bpy.ops.object.mode_set(mode="OBJECT")
    arm.animation_data.action.name = "salut"
    arm.pose.bones["bras.R"].rotation_quaternion = (1, 0, 0, 0)


def creer(chemin=None):
    vider_scene()
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    arm = creer_armature()
    corps = creer_maillage(arm)
    creer_formes(corps)
    creer_materiau(corps)
    creer_clip(arm)
    if chemin:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(chemin))
    return arm


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    sortie = argv[argv.index("--sortie") + 1] if "--sortie" in argv else "personnage_demo.blend"
    creer(sortie)
    print("Personnage de démonstration enregistré :", os.path.abspath(sortie))
