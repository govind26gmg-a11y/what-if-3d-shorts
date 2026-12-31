"""all clips for one character -> scene/public/motion/<char>.bin + .json (bone-local quaternions, glTF axes, 30 fps) + quality numbers.
blender -b -P build_motion.py -- rig.blend char"""
import bpy,sys,os,json,math
D=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,D)
import numpy as np
from mathutils import Matrix,Vector,Quaternion
import soma,retarget as RT
from user_rig import load_rig
rig,ch=sys.argv[-2:]; O=D+"/../../public/motion/"; os.makedirs(O,exist_ok=True)
arm=load_rig(rig)
clips=json.load(open(D+"/../motion/clips.json"))[ch]; S=soma.Soma(arm)
YUP=Matrix(((1,0,0,0),(0,0,1,0),(0,-1,0,0),(0,0,0,1)))
B=[b.name for b in S.order if b.name in S.cmap]; par={b.name:(b.parent.name if b.parent else None) for b in S.bones}
def local(M,n):
    p=par[n]; return (M[p].inverted()@M[n]) if p else YUP@M[n]
fing=[f'{f}_0{i}_{s}' for s in 'lr' for f in('thumb','index','middle','ring','pinky') for i in(1,2,3) if f'{f}_0{i}_{s}' in S.bones]
G={}
for g in(0,1):
    S.set_grip('l',g); S.set_grip('r',g)
    for n in fing: q=(S.L[n]@S.static[n]).to_quaternion(); G.setdefault(n,[]).append([round(x,5) for x in(q.x,q.y,q.z,q.w)])
S.set_grip('l',.3); S.set_grip('r',.3)
buf=[]; idx={}; off=0
y=lambda v:[round(v.x,4),round(v.z,4),round(-v.y,4)]
def kang(M,a,b,c): u=(M[a].translation-M[b].translation).normalized(); w=(M[c].translation-M[b].translation).normalized(); return math.degrees(u.angle(w))
for name,raw in clips.items():
    p=D+f"/../motion/raw/{raw}.npz"
    if not os.path.exists(p): print("MISSING",name,raw); continue
    Ms=S.frames(p); T=len(Ms); A=np.zeros((T,3+4*len(B)),np.float32); prev={}
    for f,M in enumerate(Ms):
        for i,n in enumerate(B):
            m=local(M,n); q=m.to_quaternion()
            if n in prev and prev[n].dot(q)<0: q.negate()
            prev[n]=q; A[f,3+4*i:7+4*i]=(q.x,q.y,q.z,q.w)
            if n=='pelvis': A[f,:3]=m.translation
    before=0
    for i,n in enumerate(B):  # one-frame pops (limb twist flips): local quaternion smoothing only around the spike, never on planted legs
        if n=='pelvis' or n.startswith(('thigh','calf','foot','ball')): continue
        q=A[:,3+4*i:7+4*i]
        for it in range(12):
            j=np.abs(np.diff(q,n=2,axis=0)).max(1); before=max(before,j.max()) if it==0 else before; k=int(j.argmax())
            if j[k]<.16: break
            a,b=max(1,k-3),min(T-1,k+6); w=q.copy()
            for t in range(a,b): v=.25*q[t-1]+.5*q[t]+.25*q[min(T-1,t+1)]; w[t]=v/np.linalg.norm(v)
            q[:]=w
    foot=[[y(M[f'foot_{s}'].translation) for s in 'lr'] for M in Ms]; F=np.array(foot)
    planted=F[...,1]<S.ankle+.02; v=np.linalg.norm(np.diff(F[...,[0,2]],axis=0),axis=-1)*30; pl=planted[1:]&planted[:-1]
    H=np.array([y(M['pelvis'].translation) for M in Ms]); acc=np.abs(np.diff(A[:,3:],n=2,axis=0)).max(1)
    kn=[min(kang(M,f'thigh_{s}',f'calf_{s}',f'foot_{s}') for M in Ms) for s in 'lr']; el=[min(kang(M,f'upperarm_{s}',f'lowerarm_{s}',f'hand_{s}') for M in Ms) for s in 'lr']
    lowz=min(M[n].translation.z for M in Ms for n in('hand_l','hand_r','head','pelvis','foot_l','foot_r'))
    print(f"CLIP {ch:8s}{name:10s} T{T:4d} slide {np.median(v[pl]) if pl.any() else 0:.3f} p95 {np.percentile(v[pl],95) if pl.any() else 0:.3f} m/s knee {min(kn):.0f} elbow {min(el):.0f} jolt {before:.3f}->{acc.max():.3f}@{int(acc.argmax())} {B[int(np.abs(np.diff(A[:,3:],n=2,axis=0))[int(acc.argmax())].argmax())//4]} low {lowz:.2f} hips {H[0].round(2)}->{H[-1].round(2)}")
    idx[name]={"off":off,"T":T,"hips":[[round(float(c),3) for c in h] for h in H],"plant":[[int(a),int(b)] for a,b in planted]}
    buf.append(A.tobytes()); off+=A.size
open(O+ch+".bin","wb").write(b"".join(buf))
hd=S.bones['head']; json.dump({"bones":B,"fingers":G,"ankle":round(S.ankle,4),"hipz":round(S.hipz,4),"clips":idx},open(O+ch+".json","w")); print("WROTE",ch,len(idx),round(off*4/1e6,2),"MB")
