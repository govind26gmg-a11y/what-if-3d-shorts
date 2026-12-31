"""open a rigged character .blend and return its armature. The bones must use the names listed in public/skeletons/speed.json"""
import bpy


def load_rig(path):
    bpy.ops.wm.open_mainfile(filepath=path)
    return next(o for o in bpy.data.objects if o.type == "ARMATURE")
