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

    def test_sommet_sans_poids(self):
        corps = next(o for o in bpy.data.objects if o.type == "MESH")
        for g in corps.vertex_groups:
            g.remove([0])
        r = self.V.verifier(self.arm)
        self.assertTrue(any("aucun poids" in e for e in r.erreurs))


if __name__ == "__main__":
    unittest.main()
