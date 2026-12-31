"""key poses for Kimodo: rotate limbs of the neutral skeleton (degrees, world axes at heading 0: x=side, y=up, z=forward), FK -> joint positions"""
import numpy as np, torch
def Rm(ax,d):
    a=np.radians(d); c,s=np.cos(a),np.sin(a)
    return np.array({'x':[[1,0,0],[0,c,-s],[0,s,c]],'y':[[c,0,s],[0,1,0],[-s,0,c]],'z':[[c,-s,0],[s,c,0],[0,0,1]]}[ax])
class Poser:
    def __init__(s,skel):
        s.sk=skel; s.N=[n for n,_ in skel.bone_order_names_with_parents]; s.P=[p for _,p in skel.bone_order_names_with_parents]; s.ix={n:i for i,n in enumerate(s.N)}
        s.rest=np.asarray(skel.neutral_joints.cpu(),float)
        s.leg=s.rest[0,1]-min(s.rest[s.ix['LeftToeBase'],1],s.rest[s.ix['LeftFoot'],1])
    def pose(s,rot,yaw=0,x=0,z=0,air=0.0,hip=None,pitch=0):
        """rot: {joint:[(axis,deg)..]} applied about parent-frame axes. lowest joint sits on the floor + air unless hip height given"""
        G=[None]*len(s.N); J=np.zeros((len(s.N),3)); B=Rm('y',yaw)@Rm('x',pitch)
        for i,n in enumerate(s.N):
            R=np.eye(3)
            for a,d in rot.get(n,[]): R=R@Rm(a,d)
            if s.P[i] is None: G[i]=B@R; J[i]=0
            else: p=s.ix[s.P[i]]; G[i]=G[p]@R; J[i]=J[p]+G[p]@(s.rest[i]-s.rest[p])
        J[:,0]+=x; J[:,2]+=z
        J[:,1]+= hip if hip is not None else (-J[:,1].min()+0.02+air)
        return J,np.stack(G)
def sym(l,r=None):
    """mirror a left-side dict to the right"""
    o={}
    for k,v in l.items():
        o[k]=v
        if k.startswith('Left'): o['Right'+k[4:]]=[(a,d if a=='x' else -d) for a,d in v]
    if r: o.update(r)
    return o
DOWN=sym({'LeftArm':[('z',-78)],'LeftForeArm':[('y',-12)]})
SUI_DIP=sym({'LeftLeg':[('x',-48)],'LeftShin':[('x',82)],'LeftFoot':[('x',-34)],'LeftArm':[('y',28),('z',-62)],'LeftForeArm':[('y',-20)],'Spine2':[('x',14)],'Chest':[('x',12)],'Neck2':[('x',-18)]})
SUI_AIR=sym({'LeftLeg':[('z',8),('x',-22)],'LeftShin':[('x',46)],'LeftFoot':[('x',25)],'LeftArm':[('y',-40),('z',18)],'LeftForeArm':[('y',-35)],'Chest':[('x',-8)]})
SUI_OPEN=sym({'LeftLeg':[('z',20),('x',-8)],'LeftShin':[('x',14)],'LeftFoot':[('x',22)],'LeftArm':[('y',-5),('z',-5)],'LeftForeArm':[('y',-10)],'Chest':[('x',-8)]})
SUI_LAND=sym({'LeftLeg':[('z',25),('y',18),('x',-26)],'LeftShin':[('x',42)],'LeftFoot':[('x',-17),('z',-20)],'LeftArm':[('y',24),('z',-52)],'LeftForeArm':[('y',-6)],'Spine2':[('x',4)],'Chest':[('x',-10)],'Neck2':[('x',4)]})
SUI_HOLD=sym({'LeftLeg':[('z',25),('y',18),('x',-12)],'LeftShin':[('x',18)],'LeftFoot':[('x',-7),('z',-22)],'LeftArm':[('y',22),('z',-54)],'LeftForeArm':[('y',-4)],'Spine2':[('x',-4)],'Chest':[('x',-12)],'Neck2':[('x',6)]})
DIVE_FLY=sym({'LeftLeg':[('x',8)],'LeftShin':[('x',16)],'LeftFoot':[('x',40)],'LeftArm':[('z',74)],'LeftForeArm':[('y',-14)],'Neck2':[('x',-32)],'Chest':[('x',-8)]},{'RightLeg':[('x',-4)],'RightShin':[('x',34)]})
LIB={k:v for k,v in globals().items() if k.isupper() and isinstance(v,dict)}
SIT=sym({'LeftLeg':[('z',6),('x',-86)],'LeftShin':[('x',80)],'LeftFoot':[('x',0)],'LeftArm':[('y',22),('z',-62)],'LeftForeArm':[('y',-55)],'Spine1':[('x',-6)],'Chest':[('x',2)]})
SITBACK=sym({'LeftLeg':[('z',5),('x',-104)],'LeftShin':[('x',34)],'LeftFoot':[('x',10)],'LeftArm':[('y',30),('z',-58)],'LeftForeArm':[('y',-60)],'Spine1':[('x',-14)],'Neck2':[('x',14)]})
STAMP_UP=sym({'LeftArm':[('y',-30),('z',-55)],'LeftForeArm':[('y',-30)],'Spine2':[('x',4)]},{'RightArm':[('y',30),('z',-62)],'RightForeArm':[('y',95)],'Chest':[('x',-8)]})
PRONE=sym({'LeftArm':[('z',52),('y',-10)],'LeftForeArm':[('y',-118)],'LeftLeg':[('z',8)],'LeftShin':[('x',6)],'LeftFoot':[('x',48)],'Neck2':[('x',10)]})
LIB={k:v for k,v in globals().items() if k.isupper() and isinstance(v,dict)}
