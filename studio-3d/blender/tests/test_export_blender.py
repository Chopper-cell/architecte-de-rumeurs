# SPDX-License-Identifier: GPL-3.0-or-later
"""Tests de l'add-on dans Blender (module Python bpy, version 5.2) :

    pip install bpy==5.2.3      # une fois, ~400 Mo
    python3 -m unittest discover -s blender/tests

Sans bpy, ces tests sont ignorés.
"""
import json
import os
import sys
import tempfile
import unittest

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(ICI, ".."))
sys.path.insert(0, os.path.join(ICI, "..", "exemples"))

try:
    import bpy
except ImportError:  # pragma: no cover
    bpy = None


@unittest.skipIf(bpy is None, "module bpy (Blender) absent")
class TestExportBlender(unittest.TestCase):
    def setUp(self):
        import creer_personnage_demo as demo
        from studio3d import export, verification
        self.demo, self.E, self.V = demo, export, verification
        self.arm = demo.creer()
        self.dossier = tempfile.mkdtemp(prefix="bibliotheque-")

    def test_personnage_demo_conforme(self):
        r = self.V.verifier(self.arm)
        self.assertEqual(r.erreurs, [])
        self.assertEqual(r.infos["pose_repos"], "T")
        self.assertTrue(1.6 < r.infos["hauteur_m"] < 1.8, r.infos["hauteur_m"])
        self.assertEqual(r.avertissements, [], "le personnage de démonstration ne doit déclencher aucun avertissement")
        self.assertGreater(r.infos["proportion_tete"], 0.16, "tête cartoon")
        self.assertEqual(r.infos["formes"]["visemes"]["ouvert"], "bouche_ouvert")
        self.assertEqual(r.infos["clips"], ["salut"])

    def test_export_puis_reimport_conserve_tout(self):
        r, dossier = self.E.exporter(self.arm, self.dossier)
        self.assertIsNotNone(dossier, r.erreurs)
        self.assertTrue(dossier.endswith("demo"), "identifiant sans accent")
        with open(os.path.join(dossier, "demo.studio.json"), encoding="utf-8") as f:
            m = json.load(f)
        self.assertEqual(m["format"], "studio-personnage/1")
        self.assertEqual(m["squelette"], "studio-humanoide/1")
        self.assertEqual(m["voix"], {"genre": "femme", "timbre": "aigue"})
        self.assertEqual(len(m["os"]), 17)

        # Réimport dans une scène vide : géométrie, squelette, poids, formes, clip et texture.
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=os.path.join(dossier, "demo.glb"))
        armatures = [o for o in bpy.data.objects if o.type == "ARMATURE"]
        maillages = [o for o in bpy.data.objects if o.type == "MESH"]
        self.assertEqual(len(armatures), 1)
        noms_os = {b.name for b in armatures[0].data.bones}
        self.assertTrue(set(m["os"].values()) <= noms_os, noms_os)
        corps = maillages[0]
        self.assertEqual(len(corps.data.polygons) > 500, True)
        groupes = {g.name for g in corps.vertex_groups}
        self.assertIn("bras.L", groupes)
        ponderes = sum(1 for v in corps.data.vertices if any(g.weight > 0.5 for g in v.groups))
        self.assertEqual(ponderes, len(corps.data.vertices), "chaque sommet garde son poids d'os")
        formes = [k.name for k in corps.data.shape_keys.key_blocks]
        for nom in ("bouche_ouvert", "expr_joie", "clignement"):
            self.assertIn(nom, formes)
        self.assertIn("salut", [a.name for a in bpy.data.actions])
        images = [i for i in bpy.data.images if i.size[0] == 64]
        self.assertTrue(images, "la texture est exportée et réimportée")

    def test_echelle_non_appliquee_refusee(self):
        self.arm.scale = (2, 2, 2)
        r, dossier = self.E.exporter(self.arm, self.dossier)
        self.assertIsNone(dossier)
        self.assertTrue(any("échelle non appliquée" in e for e in r.erreurs))

    def test_os_indispensable_manquant(self):
        self.arm.data.bones["cou"].use_deform = False
        r = self.V.verifier(self.arm)
        self.assertTrue(any("cou" in e for e in r.erreurs))

    def test_trop_d_influences_et_pieds_en_l_air(self):
        corps = next(o for o in bpy.data.objects if o.type == "MESH")
        v = corps.data.vertices[0]
        for nom in ("bassin", "colonne", "poitrine", "cou", "tete"):
            corps.vertex_groups[nom].add([v.index], 0.2, "REPLACE")
        self.arm.location.z = 0.3
        r = self.V.verifier(self.arm)
        self.assertTrue(any("plus de 4 influences" in a for a in r.avertissements))
        self.assertTrue(any("pas posés au sol" in a for a in r.avertissements))

    def test_personnage_facon_mpfb_exporte_sans_toucher_l_original(self):
        """Masque de cubes d'aide, forme morphologique active, accessoire attaché à un os,
        matériau en groupe de nœuds, texture introuvable : les cas réels d'un personnage MPFB."""
        import bmesh
        corps = next(o for o in bpy.data.objects if o.type == "MESH")
        nb_sommets = len(corps.data.vertices)
        # Cube d'aide sans poids, caché par un masque (comme les « JointCubes » de MakeHuman).
        bm = bmesh.new(); bm.from_mesh(corps.data)
        bmesh.ops.create_cube(bm, size=0.05)
        bm.to_mesh(corps.data); bm.free()
        aide = corps.vertex_groups.new(name="aide")
        aide.add(list(range(nb_sommets, len(corps.data.vertices))), 1.0, "REPLACE")
        masque = corps.modifiers.new("Cacher l'aide", "MASK")
        masque.vertex_group = "aide"; masque.invert_vertex_group = True
        # Forme morphologique active (non faciale) : elle doit être intégrée au maillage.
        k = corps.shape_key_add(name="morpho_ventre", from_mix=False)
        for i, v in enumerate(corps.data.vertices):
            if 1.0 < v.co.z < 1.15 and v.co.y < 0:
                k.data[i].co.y -= 0.05
        k.value = 1.0
        # Épée attachée à l'os de la main droite, matériau en groupe de nœuds (couleur d'affichage rouge).
        me = bpy.data.meshes.new("Epee")
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=0.1); bm.to_mesh(me); bm.free()
        epee = bpy.data.objects.new("Epee", me)
        bpy.context.scene.collection.objects.link(epee)
        epee.parent = self.arm; epee.parent_type = "BONE"; epee.parent_bone = "main.R"
        groupe = bpy.data.materials.new("Acier_groupe")
        if groupe.node_tree is None:
            groupe.use_nodes = True
        for n in [n for n in groupe.node_tree.nodes if n.type == "BSDF_PRINCIPLED"]:
            groupe.node_tree.nodes.remove(n)
        groupe.diffuse_color = (0.9, 0.1, 0.1, 1)
        me.materials.append(groupe)
        # Texture introuvable dans le matériau du corps.
        mat = corps.data.materials[0]
        image = bpy.data.images.new("absente", 4, 4)
        image.source = "FILE"; image.filepath = "/chemin/qui/n/existe/pas.png"
        noeud = mat.node_tree.nodes.new("ShaderNodeTexImage"); noeud.image = image

        r = self.V.verifier(self.arm)
        self.assertEqual(r.erreurs, [], "les sommets d'aide masqués ne comptent pas")
        self.assertIn("Epee", r.infos["accessoires"])
        self.assertTrue(any("introuvable" in a for a in r.avertissements))
        self.assertTrue(any("Acier_groupe" in a and "couleur d'affichage" in a for a in r.avertissements))
        r, dossier = self.E.exporter(self.arm, self.dossier)
        self.assertIsNotNone(dossier, r.erreurs)
        journal = " | ".join(r.infos["preparation"])
        self.assertIn("8 sommets masqués supprimés", journal)
        self.assertIn("forme(s) morphologique(s) intégrée(s)", journal)

        # L'original est intact.
        self.assertIn("morpho_ventre", [k.name for k in corps.data.shape_keys.key_blocks])
        self.assertEqual(len(corps.data.vertices), nb_sommets + 8)
        self.assertTrue(any(m.type == "MASK" for m in corps.modifiers))
        self.assertIs(epee.data.materials[0], groupe)
        self.assertFalse([o for o in bpy.data.objects if o.name.startswith(("Corps.", "Epee."))], "copies supprimées")
        self.assertNotIn("_studio3d_export", bpy.data.collections)

        # Le fichier exporté : sans le cube d'aide, avec le ventre intégré, l'épée rouge, seulement les formes du visage.
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=os.path.join(dossier, "demo.glb"))
        maillages = {o.name.split(".")[0]: o for o in bpy.data.objects if o.type == "MESH"}
        corps2 = maillages["Corps"]
        self.assertEqual(len(corps2.data.vertices) > 500, True)
        self.assertFalse(any(abs(v.co.x) < 0.026 and abs(v.co.y) < 0.026 and abs(v.co.z) < 0.026 for v in corps2.data.vertices),
                         "le cube d'aide (autour de l'origine) a disparu")
        formes = [k.name for k in corps2.data.shape_keys.key_blocks[1:]]
        self.assertNotIn("morpho_ventre", formes)
        self.assertIn("bouche_ouvert", formes)
        self.assertIn("Epee", maillages)
        couleur = maillages["Epee"].data.materials[0].node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value
        self.assertGreater(couleur[0], 0.8); self.assertLess(couleur[1], 0.2)

    def test_sommet_sans_poids(self):
        corps = next(o for o in bpy.data.objects if o.type == "MESH")
        for g in corps.vertex_groups:
            g.remove([0])
        r = self.V.verifier(self.arm)
        self.assertTrue(any("aucun poids" in e for e in r.erreurs))


if __name__ == "__main__":
    unittest.main()
