"""Kimodo motion (npz) -> any character that has Speed's skeleton. World-rotation retarget + foot locking + joint limits."""
import bpy, math, json, os, sys
import numpy as np
from mathutils import Matrix, Vector, Quaternion
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import retarget as RT
C=Matrix(((1,0,0),(0,0,-1),(0,1,0)))      # y-up,+z forward -> z-up,-y forward
MAP={'pelvis':'Hips','spine_01':'Spine1','spine_02':'Spine1','spine_03':'Spine2','spine_04':'Spine2','spine_05':'Chest','neck_01':'Neck1','neck_02':'Neck2','head':'Head'}
CH={}
for s,S in (('l','Left'),('r','Right')):
    MAP.update({f'clavicle_{s}':f'{S}Shoulder',f'upperarm_{s}':f'{S}Arm',f'lowerarm_{s}':f'{S}ForeArm',f'hand_{s}':f'{S}Hand',f'thigh_{s}':f'{S}Leg',f'calf_{s}':f'{S}Shin',f'foot_{s}':f'{S}Foot',f'ball_{s}':f'{S}ToeBase'})
    CH.update({f'{S}Shoulder':f'{S}Arm',f'{S}Arm':f'{S}ForeArm',f'{S}ForeArm':f'{S}Hand',f'{S}Leg':f'{S}Shin',f'{S}Shin':f'{S}Foot',f'{S}Foot':f'{S}ToeBase'})
REST={'Hips':(0,0,0),'LeftShoulder':(.016,.429,.042),'LeftArm':(.165,.429,-.013),'LeftForeArm':(.453,.429,-.013),'LeftHand':(.724,.429,-.013),'LeftLeg':(.1,-.084,.026),'LeftShin':(.1,-.517,.018),'LeftFoot':(.1,-.938,-.017),'LeftToeBase':(.1,-.989,.115)}
for k in list(REST):
    if k.startswith('Left'): x,y,z=REST[k]; REST['Right'+k[4:]]=(-x,y,z)
REST={k:C@Vector(v) for k,v in REST.items()}
class Soma(RT.Retargeter):
    def __init__(self,man):
        self.man=man; self.bones=man.data.bones; self.cmap={k:v for k,v in MAP.items() if k in self.bones}; self.order=RT.bone_order(man)
        self.REST={b.name:b.matrix_local.copy() for b in self.bones}
        self.L={b.name:(self.REST[b.parent.name].inverted()@self.REST[b.name]) if b.parent else self.REST[b.name] for b in self.bones}
        self.static={b.name:Matrix.Identity(4) for b in self.bones}; self.set_grip('l',.35); self.set_grip('r',.35)
        th={b.name:b.head_local for b in self.bones}; self.C={}; self.S0={}
        for tb,sb in self.cmap.items():
            self.S0[sb]=Matrix.Identity(3)
            if tb in RT.T_CHILD: self.C[tb]=(th[RT.T_CHILD[tb]]-th[tb]).normalized().rotation_difference((REST[CH[sb]]-REST[sb]).normalized()).to_matrix()
        for tb,fb in RT.C_FROM.items():
            if fb in self.C: self.C[tb]=self.C[fb]
        for s in 'lr':
            self.C.pop(f'clavicle_{s}',None)
            self.C[f'foot_{s}']=Matrix.Identity(3); self.C[f'ball_{s}']=Matrix.Identity(3)   # both rigs stand flat: keep the shoe's own angle
        self.k=((th['calf_l']-th['thigh_l']).length+(th['foot_l']-th['calf_l']).length)/(.433+.423)
        self.ankle=min(th['foot_l'].z,th['foot_r'].z); self.hipz=th['pelvis'].z
    def load(self,path):
        z=np.load(path); N=[str(n) for n in z['names']]; ix={n:i for i,n in enumerate(N)}; J=z['joints']; R=z['rots']; T=len(J)
        use=set(MAP.values()); rots=[{n:C@Matrix(R[f,ix[n]].tolist())@C.transposed() for n in use} for f in range(T)]
        P={n:[C@Vector(J[f,ix[n]].tolist()) for f in range(T)] for n in use}
        floor=min(min(p.z for p in P[n]) for n in('LeftToeBase','RightToeBase')); return rots,P,floor,T
    def frames(self,path,lock=True):
        rots,P,floor,T=self.load(path); k=self.k; x0,y0=P['Hips'][0].x,P['Hips'][0].y; Ms=[]
        for f in range(T):
            h=P['Hips'][f]; hp=Vector(((h.x-x0)*k,(h.y-y0)*k,(h.z-floor)*k)); Ms.append(self.pose(rots[f],hp))
        # put the soles on the floor: compare planted ankles with the rest ankle height
        low=sorted(min(M['foot_l'].translation.z,M['foot_r'].translation.z) for M in Ms if True)
        st=[min(M['foot_l'].translation.z,M['foot_r'].translation.z) for f,M in enumerate(Ms) if min(P['LeftToeBase'][f].z,P['RightToeBase'][f].z)-floor<.035 and P['Hips'][f].z-floor>.7]
        dz=self.ankle-(float(np.median(st)) if st else low[0])
        for M in Ms:
            for n in M: M[n]=Matrix.Translation((0,0,dz))@M[n]
        if lock: self.lock(Ms,P,floor)
        return Ms
    def lock(self,Ms,P,floor):
        T=len(Ms)
        for s,S in (('l','Left'),('r','Right')):
            toe=P[f'{S}ToeBase']; an=[M[f'foot_{s}'].translation.copy() for M in Ms]
            v=[(toe[min(T-1,f+1)]-toe[max(0,f-1)]).length*15 for f in range(T)]
            pl=[toe[f].z-floor<.045 and v[f]<.45 for f in range(T)]
            f=0; tgt={}; w=[0.0]*T
            while f<T:
                if not pl[f]: f+=1; continue
                g=f
                while g+1<T and pl[g+1]: g+=1
                if g-f>=3:
                    m=Vector((float(np.median([an[i].x for i in range(f,g+1)])),float(np.median([an[i].y for i in range(f,g+1)])),0))
                    for i in range(max(0,f-3),min(T,g+4)):
                        u=1.0 if f<=i<=g else 1-(f-i if i<f else i-g)/4
                        if u>w[i]: w[i]=u; tgt[i]=m
                f=g+1
            for i in range(T):
                if w[i]>0:
                    a=an[i]; t=Vector((tgt[i].x,tgt[i].y,max(a.z,self.ankle-.004)))
                    self.ik(Ms[i],f'thigh_{s}',f'calf_{s}',f'foot_{s}',t,w=w[i])
        for M in Ms:
            for s in 'lr':
                z=M[f'foot_{s}'].translation.z
                if z<self.ankle-.012 and M['pelvis'].translation.z>.55*self.hipz: self.ik(M,f'thigh_{s}',f'calf_{s}',f'foot_{s}',M[f'foot_{s}'].translation+Vector((0,0,self.ankle-z)))
            self.rebuild(M)
    def key(self,Ms,name,f0=0):
        """write one action (30 fps)"""
        act=bpy.data.actions.new(name); self.man.animation_data_create(); self.man.animation_data.action=act; prev={}
        for f,M in enumerate(Ms):
            B=self.basis(M)
            for n,m in B.items():
                pb=self.man.pose.bones[n]; pb.rotation_mode='QUATERNION'; l,q,_=m.decompose()
                if n in prev and prev[n].dot(q)<0: q.negate()
                prev[n]=q.copy(); pb.rotation_quaternion=q; pb.keyframe_insert('rotation_quaternion',frame=f0+f,group=n)
                if n=='pelvis': pb.location=l; pb.keyframe_insert('location',frame=f0+f,group=n)
            if f==0:
                for n,st in self.static.items():
                    if n[:-5] in('thumb','index','middle','ring','pinky'):
                        pb=self.man.pose.bones[n]; pb.rotation_mode='QUATERNION'; pb.rotation_quaternion=st.to_quaternion(); pb.keyframe_insert('rotation_quaternion',frame=f0,group=n)
        return act
