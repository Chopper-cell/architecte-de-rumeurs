# SPDX-License-Identifier: GPL-3.0-or-later
"""Export sans interface (lot de personnages) :

    blender -b mon_personnage.blend --python exporter_personnage.py -- --sortie DOSSIER [--armature NOM] [--id ID]

Code de sortie : 0 si exporté, 1 si le personnage n'est pas conforme (rapport affiché en JSON).
"""
import argparse
import json
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from studio3d import export as E  # noqa: E402


def main():
    args = argparse.ArgumentParser()
    args.add_argument("--sortie", required=True)
    args.add_argument("--armature")
    args.add_argument("--id")
    a = args.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    armatures = [o for o in bpy.data.objects if o.type == "ARMATURE" and (not a.armature or o.name == a.armature)]
    if len(armatures) != 1:
        print(json.dumps({"erreur": f"{len(armatures)} armature(s) trouvée(s) : précise --armature"}, ensure_ascii=False))
        sys.exit(1)
    rapport, dossier = E.exporter(armatures[0], a.sortie, ident=a.id)
    print(json.dumps({"dossier": dossier, **rapport.en_dict()}, ensure_ascii=False, indent=2))
    sys.exit(0 if dossier else 1)


if __name__ == "__main__":
    main()
