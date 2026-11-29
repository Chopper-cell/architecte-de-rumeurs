# SPDX-License-Identifier: GPL-3.0-or-later
"""Export d'un personnage vers la bibliothèque du studio : .glb + manifeste .studio.json (nécessite Blender)."""

import json
import os
import re
import unicodedata
from datetime import datetime, timezone

import bpy

from . import squelette as S
from .verification import maillages_de, verifier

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

    # Sélection : l'armature et ses maillages uniquement.
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    objets = [armature] + maillages_de(armature)
    for o in objets:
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
