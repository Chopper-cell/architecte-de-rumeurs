# SPDX-License-Identifier: GPL-3.0-or-later
"""Crée blender/studio3d_export.zip, à installer dans Blender (Préférences → Extensions → Installer depuis le disque).

    python3 blender/empaqueter.py
"""
import os
import zipfile

ICI = os.path.dirname(os.path.abspath(__file__))
SOURCE = os.path.join(ICI, "studio3d")
SORTIE = os.path.join(ICI, "studio3d_export.zip")

with zipfile.ZipFile(SORTIE, "w", zipfile.ZIP_DEFLATED) as z:
    for nom in sorted(os.listdir(SOURCE)):
        if nom.endswith((".py", ".toml")):
            # Fichiers à la racine de l'archive, comme l'exige le format des extensions Blender.
            info = zipfile.ZipInfo(nom, date_time=(2026, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            with open(os.path.join(SOURCE, nom), "rb") as f:
                z.writestr(info, f.read())
print("Extension créée :", SORTIE)
