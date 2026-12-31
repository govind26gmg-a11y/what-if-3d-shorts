"""text -> human motion with Kimodo. usage: gen.py jobs.json   jobs: [{"name","prompts":[..],"secs":[..],"seed"}]"""
import os, sys, json, time
os.environ.setdefault("PYTORCH_ENABLE_MPS_FALLBACK","1"); os.environ["HF_HUB_OFFLINE"]="1"
K=os.path.expanduser(os.environ.get("KIMODO_HOME","~/.local/kimodo")).rstrip("/")+"/"; os.environ["CHECKPOINT_DIR"]=K+"models"
import torch, numpy as np
if not hasattr(torch.jit,'script'): torch.jit.script=lambda f=None,*a,**k:(f if f is not None else (lambda g:g))
sys.path.insert(0,K+"kimodo-qwen-adapter")
from kimodo.model.load_model import load_model
from kimodo_qwen_encoder import QwenKimodoEncoder
from kimodo.exports.bvh import motion_to_bvh
from kimodo.skeleton import global_rots_to_local_rots
dev=os.environ.get("KDEV","mps"); t0=time.time()
enc=QwenKimodoEncoder.from_pretrained(K+"models/qwen-adapter",device=dev,dtype="float32")
model=load_model("Kimodo-SOMA-RP-v1.2",device="cpu",text_encoder=enc)
if dev!="cpu":
    for m in model.modules():
        for k,b in list(m._buffers.items()):
            if b is not None and b.dtype==torch.float64: m._buffers[k]=b.float()
    for m in model.modules():
        for k,v in list(vars(m).items()):
            if isinstance(v,torch.Tensor): setattr(m,k,(v.float() if v.dtype==torch.float64 else v).to(dev))
    torch.set_default_dtype(torch.float32); model.to(dev); model.device=dev;
print("LOADED",dev,round(time.time()-t0,1),"s",flush=True)
S=model.skeleton.somaskel77.cpu(); out=os.path.join(os.path.dirname(os.path.abspath(__file__)),"raw/"); os.makedirs(out,exist_ok=True)
import poses
from kimodo.constraints import FullBodyConstraintSet
PS=poses.Poser(model.skeleton)
for j in json.load(open(sys.argv[1])):
    t=time.time(); torch.manual_seed(j.get("seed",42)); np.random.seed(j.get("seed",42))
    nf=[int(s*30) for s in j["secs"]]
    cl=[]
    if j.get("keys"):
        q=[PS.pose(poses.LIB[k["p"]],**{a:b for a,b in k.items() if a not in("p","f")}) for k in j["keys"]]
        fi=torch.tensor([k["f"] for k in j["keys"]]); T=lambda i:torch.tensor(np.stack([x[i] for x in q]),dtype=torch.float32,device=dev)
        cl=[FullBodyConstraintSet(model.skeleton,fi.to(dev),T(0),T(1))]
    r=model(j["prompts"],nf,constraint_lst=cl,num_denoising_steps=j.get("steps",60),num_samples=1,multi_prompt=True,num_transition_frames=5,cfg_type="separated",cfg_weight=[j.get("cfg",2.0),2.0],post_processing=False,return_numpy=True)
    r={k:(v[0] if hasattr(v,"shape") and v.ndim>0 and v.shape[0]==1 else v) for k,v in r.items()}
    J=np.asarray(r["posed_joints"],np.float32); R=np.asarray(r["global_rot_mats"],np.float32)
    np.savez(out+j["name"]+".npz",joints=J,rots=R,names=[n for n,_ in S.bone_order_names_with_parents],parents=[p or "" for _,p in S.bone_order_names_with_parents],contacts=np.asarray(r.get("foot_contacts",[])))
    L=global_rots_to_local_rots(torch.from_numpy(R),S); open(out+j["name"]+".bvh","w").write(motion_to_bvh(L,torch.from_numpy(J)[:,S.root_idx,:],skeleton=S,fps=30))
    print("DONE",j["name"],J.shape,"nan",bool(np.isnan(J).any()),round(time.time()-t,1),"s",flush=True)
