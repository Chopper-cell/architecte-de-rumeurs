# SPDX-License-Identifier: GPL-3.0-or-later
"""Add-on Blender « Studio 3D » : vérifie un personnage et l'exporte vers la bibliothèque du studio.

Panneau : Vue 3D → barre latérale (touche N) → onglet « Studio 3D ».
"""

bl_info = {
    "name": "Studio 3D — export de personnages",
    "author": "Studio 3D",
    "version": (0, 1, 0),
    "blender": (4, 2, 0),
    "location": "Vue 3D > Barre latérale > Studio 3D",
    "description": "Vérifie un personnage (squelette, poids, formes du visage) et l'exporte vers le studio (.glb + manifeste).",
    "category": "Import-Export",
}

import json

import bpy

from . import export as E
from . import verification as V


def _armature_active(context):
    obj = context.active_object
    if obj is None:
        return None
    if obj.type == "ARMATURE":
        return obj
    mod = next((m for m in obj.modifiers if m.type == "ARMATURE" and m.object), None) if obj.type == "MESH" else None
    return mod.object if mod else None


class STUDIO3D_OT_verifier(bpy.types.Operator):
    bl_idname = "studio3d.verifier"
    bl_label = "Vérifier le personnage"
    bl_description = "Contrôle le squelette, les poids, les formes du visage et les matériaux"

    def execute(self, context):
        rapport = V.verifier(_armature_active(context))
        context.scene.studio3d_rapport = json.dumps(rapport.en_dict(), ensure_ascii=False)
        if rapport.erreurs:
            self.report({"ERROR"}, f"{len(rapport.erreurs)} erreur(s) : voir le panneau Studio 3D")
        else:
            self.report({"INFO"}, f"Personnage conforme ({len(rapport.avertissements)} avertissement(s))")
        return {"FINISHED"}


class STUDIO3D_OT_exporter(bpy.types.Operator):
    bl_idname = "studio3d.exporter"
    bl_label = "Exporter vers le studio"
    bl_description = "Vérifie puis exporte le personnage (.glb + manifeste) dans le dossier de la bibliothèque"

    def execute(self, context):
        scene = context.scene
        if not scene.studio3d_dossier:
            self.report({"ERROR"}, "Choisis d'abord le dossier de la bibliothèque du studio.")
            return {"CANCELLED"}
        armature = _armature_active(context)
        rapport, dossier = E.exporter(armature, scene.studio3d_dossier, ident=scene.studio3d_id or None)
        scene.studio3d_rapport = json.dumps(rapport.en_dict(), ensure_ascii=False)
        if dossier is None:
            self.report({"ERROR"}, "Export refusé : corrige les erreurs listées dans le panneau Studio 3D.")
            return {"CANCELLED"}
        self.report({"INFO"}, f"Exporté dans {dossier}")
        return {"FINISHED"}


class STUDIO3D_PT_panneau(bpy.types.Panel):
    bl_label = "Studio 3D"
    bl_idname = "STUDIO3D_PT_panneau"
    bl_space_type = "VIEW_3D"
    bl_region_type = "UI"
    bl_category = "Studio 3D"

    def draw(self, context):
        scene = context.scene
        col = self.layout.column()
        col.prop(scene, "studio3d_dossier", text="Bibliothèque")
        col.prop(scene, "studio3d_id", text="Identifiant")
        armature = _armature_active(context)
        col.label(text=f"Armature : {armature.name}" if armature else "Sélectionne l'armature du personnage", icon="ARMATURE_DATA")
        col.operator("studio3d.verifier", icon="CHECKMARK")
        col.operator("studio3d.exporter", icon="EXPORT")
        if scene.studio3d_rapport:
            r = json.loads(scene.studio3d_rapport)
            boite = self.layout.box()
            boite.label(text="Conforme" if r["conforme"] else "Non conforme", icon="CHECKMARK" if r["conforme"] else "ERROR")
            for e in r["erreurs"]:
                boite.label(text=e, icon="ERROR")
            for a in r["avertissements"]:
                boite.label(text=a, icon="INFO")
            infos = r["infos"]
            if "hauteur_m" in infos:
                boite.label(text=f"Hauteur : {infos['hauteur_m']} m · pose de repos : {infos.get('pose_repos', '?')}")
            if "triangles" in infos:
                boite.label(text=f"Triangles : {infos['triangles']} · clips : {', '.join(infos.get('clips', [])) or 'aucun'}")


CLASSES = (STUDIO3D_OT_verifier, STUDIO3D_OT_exporter, STUDIO3D_PT_panneau)


def register():
    for c in CLASSES:
        bpy.utils.register_class(c)
    bpy.types.Scene.studio3d_dossier = bpy.props.StringProperty(name="Bibliothèque", subtype="DIR_PATH",
                                                                description="Dossier de la bibliothèque du studio")
    bpy.types.Scene.studio3d_id = bpy.props.StringProperty(name="Identifiant",
                                                           description="Identifiant du personnage (vide : déduit du nom)")
    bpy.types.Scene.studio3d_rapport = bpy.props.StringProperty(options={"HIDDEN", "SKIP_SAVE"})


def unregister():
    for c in reversed(CLASSES):
        bpy.utils.unregister_class(c)
    del bpy.types.Scene.studio3d_dossier
    del bpy.types.Scene.studio3d_id
    del bpy.types.Scene.studio3d_rapport
