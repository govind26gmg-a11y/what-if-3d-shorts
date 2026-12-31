"""rigged blend -> scene/public/chars/<name>.glb (mesh + skeleton, textures <=2048 jpg, only useful face shapes). blender -b -P export_char.py -- rig.blend name"""
import bpy,sys,os,json
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from user_rig import load_rig
from mathutils import Matrix
f,n=sys.argv[-2:]; D=os.path.dirname(os.path.abspath(__file__)); O=D+"/../../public/chars/"; os.makedirs(O,exist_ok=True)
load_rig(f)
arm=next(o for o in bpy.data.objects if o.type=='ARMATURE'); arm.name=n+"_rig"
if arm.animation_data: arm.animation_data_clear()
for pb in arm.pose.bones: pb.matrix_basis=Matrix()
KEEP=('eyeBlink','jawOpen','mouthFunnel','mouthCornerPull','browRaise','browDown','eyeLook','eyeWiden','mouthLowerLipDepress','mouthUpperLipRaise','noseWrinkle','mouthStretch','blink','Basis')
for o in [o for o in bpy.data.objects if o.type=='MESH']:
    sk=o.data.shape_keys
    if sk:
        if sk.animation_data: sk.animation_data_clear()
        for k in [k.name for k in sk.key_blocks]:
            if not k.startswith(KEEP): o.shape_key_remove(sk.key_blocks[k])
        for k in sk.key_blocks: k.value=0
for im in bpy.data.images:
    if im.size[0]>2048 and im.has_data: im.scale(2048,int(2048*im.size[1]/im.size[0]))
for o in bpy.data.objects: o.select_set(o==arm or (o.type=='MESH' and any(m.type=='ARMATURE' for m in o.modifiers)))
print("OBJ",[(o.name,len(o.data.vertices)) for o in bpy.context.selected_objects if o.type=='MESH'],"ARMW",[round(x,4) for r in arm.matrix_world for x in r])
bpy.ops.export_scene.gltf(filepath=O+n+".glb",use_selection=True,export_animations=False,export_image_format='AUTO',export_morph_normal=False,export_all_influences=False,export_def_bones=False)
print("SIZE",n,round(os.path.getsize(O+n+".glb")/1e6,1),"MB")
# numeric check: glTF bone locals == Blender parent-relative rest matrices?
import struct
b=open(O+n+".glb",'rb').read(); L=struct.unpack('<I',b[12:16])[0]; g=json.loads(b[20:20+L]); par={c:i for i,x in enumerate(g['nodes']) for c in x.get('children',[])}; ix={x['name']:i for i,x in enumerate(g['nodes'])}
from mathutils import Quaternion,Vector
worst=0; R={x.name:x for x in arm.data.bones}
for x in arm.data.bones:
    if not x.parent or x.name not in ix: continue
    m=x.parent.matrix_local.inverted()@x.matrix_local; q=g['nodes'][ix[x.name]].get('rotation',[0,0,0,1]); a=m.to_quaternion().rotation_difference(Quaternion((q[3],q[0],q[1],q[2]))).angle; a=min(a,6.28318-a); t=g['nodes'][ix[x.name]].get('translation',[0,0,0]); worst=max(worst,a,(m.translation-Vector(t)).length)
roots=[x.name for x in arm.data.bones if not x.parent]; print("LOCAL match worst",round(worst,5),"roots",roots,"pelvis parent",R['pelvis'].parent.name if R['pelvis'].parent else None,"rootnode",{k:g['nodes'][ix[roots[0]]].get(k) for k in('rotation','translation','scale')},"armnode",{k:g['nodes'][ix[arm.name]].get(k) for k in('rotation','translation','scale')})
