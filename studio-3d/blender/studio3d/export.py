# SPDX-License-Identifier: GPL-3.0-or-later
"""Export d'un personnage vers la bibliothèque du studio : .glb + manifeste .studio.json (nécessite Blender)."""

import json
import os
import re
import unicodedata
from datetime import datetime, timezone

import bpy
import bmesh  # noqa: E402  (à importer après bpy)
import numpy as np

from . import squelette as S
from .verification import image_disponible, objets_exportes, principled_direct, sommets_gardes, verifier

FORMAT_MANIFESTE = "studio-personnage/1"


def identifiant(nom):
    """« Démo Alice » → « demo_alice » (accents retirés, comme l'identifiant des personnages du studio)."""
    sans_accents = unicodedata.normalize("NFD", nom).encode("ascii", "ignore").decode("ascii")
    n = re.sub(r"[^a-z0-9]+", "_", sans_accents.lower()).strip("_")
    return n or "personnage"


def exporter(armature, dossier_bibliotheque, ident=None, nom=None, forcer=False):
    """Vérifie puis exporte. Renvoie (rapport, chemin du dossier du personnage ou None).

    Le dossier produit : <bibliothèque>/<id>/<id>.glb et <id>.studio.json
    """
    rapport = verifier(armature)
    if not rapport.conforme and not forcer:
        return rapport, None

    nom = nom or armature.get("studio_nom") or armature.name
    ident = ident or identifiant(nom)
    dossier = os.path.join(bpy.path.abspath(dossier_bibliotheque), ident)
    os.makedirs(dossier, exist_ok=True)
    chemin_glb = os.path.join(dossier, ident + ".glb")

    # L'export travaille sur des copies temporaires : le fichier de l'utilisateur n'est jamais modifié.
    preparation = _Preparation(armature, set(rapport.infos.get("formes_exportees", [])))
    try:
        preparation.preparer()
        _exporter_selection(armature, preparation.copies, chemin_glb)
    finally:
        preparation.nettoyer()
    rapport.infos["preparation"] = preparation.journal

    infos = rapport.infos
    manifeste = {
        "format": FORMAT_MANIFESTE,
        "id": ident,
        "nom": nom,
        "fichier": ident + ".glb",
        "source": {
            "blender": bpy.app.version_string,
            "fichier": os.path.basename(bpy.data.filepath) or None,
            "exporte_le": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        },
        "squelette": S.FORMAT_SQUELETTE,
        "os": infos.get("os", {}),
        "pose_repos": infos.get("pose_repos"),
        "hauteur_m": infos.get("hauteur_m"),
        "proportion_tete": infos.get("proportion_tete"),
        "triangles": infos.get("triangles"),
        "formes": infos.get("formes", {}),
        "clips": infos.get("clips", []),
        # Propriétés personnalisées facultatives sur l'armature : studio_genre, studio_voix, studio_licence.
        "voix": {"genre": armature.get("studio_genre"), "timbre": armature.get("studio_voix")},
        "licence": armature.get("studio_licence", "création personnelle"),
        "validation": rapport.en_dict(),
    }
    with open(os.path.join(dossier, ident + ".studio.json"), "w", encoding="utf-8") as f:
        json.dump(manifeste, f, ensure_ascii=False, indent=2)
    return rapport, dossier


def _exporter_selection(armature, copies, chemin_glb):
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    for o in [armature] + copies:
        o.select_set(True)
    bpy.context.view_layer.objects.active = armature
    bpy.ops.export_scene.gltf(
        filepath=chemin_glb,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=False,
        export_skins=True,
        export_influence_nb=4,
        export_all_influences=False,
        export_def_bones=True,
        export_morph=True,
        export_morph_normal=True,
        export_animations=True,
        export_animation_mode="ACTIONS",
        export_rest_position_armature=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
        export_extras=False,
    )


class _Preparation:
    """Copies prêtes pour glTF : parties masquées supprimées, formes morphologiques intégrées au maillage
    (seules les formes du visage utiles au studio restent des shape keys), modificateurs appliqués,
    maillages collés par « Surface Deform » rattachés au squelette, matériaux non lisibles remplacés
    par leur couleur d'affichage, textures introuvables retirées."""

    def __init__(self, armature, formes_gardees):
        self.armature = armature
        self.formes_gardees = formes_gardees
        self.copies = []
        self.donnees = []
        self.materiaux = []
        self.collection = None
        self.journal = []

    def preparer(self):
        self.collection = bpy.data.collections.new("_studio3d_export")
        bpy.context.scene.collection.children.link(self.collection)
        originaux = objets_exportes(self.armature)
        copie_de = {}
        for o in originaux:
            c = o.copy()
            if o.data is not None:
                c.data = o.data.copy()
                self.donnees.append(c.data)
            self.collection.objects.link(c)
            copie_de[o] = c
            self.copies.append(c)
        for o, c in copie_de.items():
            if o.parent in copie_de:
                c.parent = copie_de[o.parent]
        bpy.context.view_layer.update()
        for c in self.copies:
            if c.type == "MESH":
                self._preparer_maillage(c)

    def _preparer_maillage(self, c):
        nom = c.name.rsplit(".", 1)[0]
        self._formes(c, nom)
        self._masques(c, nom)
        self._modificateurs(c, nom)
        self._materiaux(c)

    def _formes(self, c, nom):
        cles = c.data.shape_keys
        if not cles:
            return
        blocs = cles.key_blocks
        n = len(c.data.vertices)

        def lire(bloc):
            tableau = np.empty(n * 3, dtype=np.float32)
            bloc.data.foreach_get("co", tableau)
            return tableau

        melange = lire(blocs[0])
        gardes = []
        for b in blocs[1:]:
            if b.name in self.formes_gardees:
                gardes.append((b.name, lire(b) - lire(b.relative_key)))
            elif b.value and not b.mute:
                melange += b.value * (lire(b) - lire(b.relative_key))
        integrees = len(blocs) - 1 - len(gardes)
        c.shape_key_clear()
        c.data.vertices.foreach_set("co", melange)
        if gardes:
            c.shape_key_add(name="Basis", from_mix=False)
            for nom_forme, delta in gardes:
                k = c.shape_key_add(name=nom_forme, from_mix=False)
                k.data.foreach_set("co", melange + delta)
                k.value = 0.0
        c.data.update()
        if integrees:
            self.journal.append(f"{nom} : {integrees} forme(s) morphologique(s) intégrée(s) au maillage, "
                                f"{len(gardes)} forme(s) du visage gardée(s).")

    def _masques(self, c, nom):
        gardes = sommets_gardes(c)
        masques = [m for m in c.modifiers if m.type == "MASK"]
        if gardes is not None:
            bm = bmesh.new()
            bm.from_mesh(c.data)
            a_supprimer = [v for v in bm.verts if v.index not in gardes]
            bmesh.ops.delete(bm, geom=a_supprimer, context="VERTS")
            bm.to_mesh(c.data)
            bm.free()
            self.journal.append(f"{nom} : {len(a_supprimer)} sommets masqués supprimés.")
        for m in masques:
            c.modifiers.remove(m)

    def _modificateurs(self, c, nom):
        for m in list(c.modifiers):
            if m.type == "ARMATURE":
                continue
            if not m.show_render:
                c.modifiers.remove(m)
                continue
            if c.data.shape_keys:
                self.journal.append(f"{nom} : modificateur « {m.name} » ignoré (impossible à appliquer avec des shape keys).")
                c.modifiers.remove(m)
                continue
            nom_mod = m.name
            with bpy.context.temp_override(object=c, active_object=c, selected_objects=[c], selected_editable_objects=[c]):
                bpy.ops.object.modifier_apply(modifier=nom_mod)
            self.journal.append(f"{nom} : modificateur « {nom_mod} » appliqué.")
        # Géométrie nettoyée après application (sommets ou arêtes dégénérés signalés par l'exporteur glTF).
        c.data.validate(clean_customdata=False)
        # Un maillage peint sur les os mais sans modificateur Armature (ex. collé par Surface Deform) suit le squelette.
        os_deformants = {b.name for b in self.armature.data.bones if b.use_deform}
        if not any(m.type == "ARMATURE" for m in c.modifiers) and any(g.name in os_deformants for g in c.vertex_groups):
            if c.parent_type != "BONE":
                mod = c.modifiers.new("Armature", "ARMATURE")
                mod.object = self.armature
                self.journal.append(f"{nom} : rattaché au squelette par ses groupes de sommets.")

    def _materiaux(self, c):
        for i, mat in enumerate(c.data.materials):
            if mat is None:
                continue
            if principled_direct(mat) is None:
                remplacant = bpy.data.materials.new(mat.name + "_studio")
                if remplacant.node_tree is None:
                    remplacant.use_nodes = True
                p = principled_direct(remplacant)
                p.inputs["Base Color"].default_value = mat.diffuse_color
                p.inputs["Roughness"].default_value = 0.7
                self.materiaux.append(remplacant)
                c.data.materials[i] = remplacant
                continue
            manquantes = [n for n in mat.node_tree.nodes if n.type == "TEX_IMAGE" and n.image and not image_disponible(n.image)]
            if manquantes:
                copie = mat.copy()
                for n in [x for x in copie.node_tree.nodes if x.type == "TEX_IMAGE" and x.image and not image_disponible(x.image)]:
                    copie.node_tree.nodes.remove(n)
                p = principled_direct(copie)
                if p is not None and not p.inputs["Base Color"].is_linked:
                    p.inputs["Base Color"].default_value = mat.diffuse_color
                self.materiaux.append(copie)
                c.data.materials[i] = copie

    def nettoyer(self):
        for c in self.copies:
            bpy.data.objects.remove(c, do_unlink=True)
        for d in self.donnees:
            if d.users == 0:
                if isinstance(d, bpy.types.Mesh):
                    bpy.data.meshes.remove(d)
        for m in self.materiaux:
            if m.users == 0:
                bpy.data.materials.remove(m)
        if self.collection is not None:
            bpy.data.collections.remove(self.collection)
