# SPDX-License-Identifier: GPL-3.0-or-later
"""Tests du squelette de référence (Python ordinaire, sans Blender) : python3 -m unittest discover blender/tests"""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "studio3d"))
import squelette as S  # noqa: E402

RIGIFY = ["DEF-spine", "DEF-spine.001", "DEF-spine.002", "DEF-spine.003", "DEF-spine.004", "DEF-spine.005", "DEF-spine.006",
          "DEF-shoulder.L", "DEF-upper_arm.L", "DEF-upper_arm.L.001", "DEF-forearm.L", "DEF-forearm.L.001", "DEF-hand.L",
          "DEF-shoulder.R", "DEF-upper_arm.R", "DEF-upper_arm.R.001", "DEF-forearm.R", "DEF-forearm.R.001", "DEF-hand.R",
          "DEF-thigh.L", "DEF-thigh.L.001", "DEF-shin.L", "DEF-shin.L.001", "DEF-foot.L", "DEF-toe.L",
          "DEF-thigh.R", "DEF-thigh.R.001", "DEF-shin.R", "DEF-shin.R.001", "DEF-foot.R", "DEF-toe.R"]
MIXAMO = ["mixamorig:Hips", "mixamorig:Spine", "mixamorig:Spine1", "mixamorig:Spine2", "mixamorig:Neck", "mixamorig:Head",
          "mixamorig:LeftShoulder", "mixamorig:LeftArm", "mixamorig:LeftForeArm", "mixamorig:LeftHand",
          "mixamorig:RightShoulder", "mixamorig:RightArm", "mixamorig:RightForeArm", "mixamorig:RightHand",
          "mixamorig:LeftUpLeg", "mixamorig:LeftLeg", "mixamorig:LeftFoot", "mixamorig:LeftToeBase",
          "mixamorig:RightUpLeg", "mixamorig:RightLeg", "mixamorig:RightFoot", "mixamorig:RightToeBase"]


class TestSquelette(unittest.TestCase):
    def test_noms_du_studio(self):
        carte, inconnus = S.correspondance(list(S.OS_REFERENCE))
        self.assertEqual(carte, {n: n for n in S.OS_REFERENCE})
        self.assertEqual(inconnus, [])

    def test_rigify(self):
        carte, _ = S.correspondance(RIGIFY)
        self.assertEqual(S.manquants(carte), [])
        self.assertEqual(carte["bassin"], "DEF-spine")
        self.assertEqual(carte["colonne"], "DEF-spine.001")
        self.assertEqual(carte["tete"], "DEF-spine.006")
        self.assertEqual(carte["bras.L"], "DEF-upper_arm.L", "l'os de torsion .001 ne remplace pas l'os principal")
        self.assertEqual(carte["jambe.R"], "DEF-shin.R")

    def test_mixamo(self):
        carte, _ = S.correspondance(MIXAMO)
        self.assertEqual(S.manquants(carte), [])
        self.assertEqual(carte["bassin"], "mixamorig:Hips")
        self.assertEqual(carte["colonne"], "mixamorig:Spine")
        self.assertEqual(carte["poitrine"], "mixamorig:Spine2")
        self.assertEqual(carte["epaule.L"], "mixamorig:LeftShoulder", "« Left » = gauche du personnage")
        self.assertEqual(carte["cuisse.R"], "mixamorig:RightUpLeg")

    def test_noms_anglais_et_suffixes(self):
        carte, _ = S.correspondance(["hips", "spine", "chest", "neck", "head", "upperarm_l", "lowerarm_l", "hand_l",
                                     "upperarm_r", "lowerarm_r", "hand_r", "thigh_l", "calf_l", "foot_l", "thigh_r", "calf_r", "foot_r"])
        self.assertEqual(S.manquants(carte), [])
        self.assertEqual(S.normaliser("Shoulder"), ("shoulder", None), "pas de faux côté sur un nom finissant par r")

    def test_os_manquants(self):
        carte, _ = S.correspondance(["hips", "spine", "head"])
        self.assertIn("cou", S.manquants(carte))
        self.assertIn("main.L", S.manquants(carte))

    def test_formes_arkit_et_paires(self):
        f = S.formes_visage(["Basis", "jawOpen", "viseme_O", "eyeBlinkLeft", "eyeBlinkRight", "EXPR_Sourire", "mouthSmileLeft", "mouthSmileRight",
                             "EXPR_Colere", "EXPR_Peur", "$md-$ca-$ma-$yn"])
        self.assertEqual(f["visemes"]["ouvert"], "jawOpen")
        self.assertEqual(f["yeux"]["clignement"], ["eyeBlinkLeft", "eyeBlinkRight"], "paire gauche/droite")
        self.assertEqual(f["expressions"]["joie"], "EXPR_Sourire", "la forme dédiée passe avant la paire ARKit")
        self.assertEqual(S.noms_formes_utilisees(f), sorted(["jawOpen", "viseme_O", "eyeBlinkLeft", "eyeBlinkRight", "EXPR_Sourire", "EXPR_Colere", "EXPR_Peur"]))
        g = S.formes_visage(["mouthSmileLeft", "mouthSmileRight"])
        self.assertEqual(g["expressions"]["joie"], ["mouthSmileLeft", "mouthSmileRight"])

    def test_formes_du_visage(self):
        f = S.formes_visage(["Basis", "bouche_A", "bouche_O", "expr_joie", "Smile_extra", "Blink", "expr_colere"])
        self.assertEqual(f["visemes"]["ouvert"], "bouche_A")
        self.assertEqual(f["visemes"]["O"], "bouche_O")
        self.assertEqual(f["expressions"]["joie"], "expr_joie")
        self.assertEqual(f["expressions"]["colere"], "expr_colere")
        self.assertEqual(f["yeux"]["clignement"], "Blink")
        self.assertNotIn("tristesse", f["expressions"])


if __name__ == "__main__":
    unittest.main()
