# Run from the repo root: SFX=<your sound folder> python3 audio/mix.py  (needs public/voice.wav; file list in docs/ASSETS.md)
# sound mix: approved voice + real recordings on their contact frames + one quiet music bed. -15 LUFS
import subprocess,numpy as np,os,sys
FF=os.environ.get('FFMPEG','ffmpeg'); SR=48000; N=int(49*SR); S=os.environ.get('SFX','sfx').rstrip('/')+'/'; K=S+'Stone Test 10s/impact/Audio/'; R=S+'Stone Test 10s/rpg/Audio/'; G=S+'Gimli Glider/Freesound/'; B=S+'Gimli Glider/BigSoundBank/'
cache={}
def load(p):
    if p not in cache:
        assert os.path.exists(p),p
        cache[p]=np.frombuffer(subprocess.run([FF,'-v','error','-i',p,'-f','f32le','-ac','2','-ar',str(SR),'-'],capture_output=True,check=True).stdout,np.float32).reshape(-1,2).astype(float)
    return cache[p]
sfx=np.zeros((N,2)); log=[]
def put(frame,p,db,dur=None,start=0,pan=0,fin=.004,fout=.06,rate=1.0,onset=True):
    """db = peak-RMS (50 ms) level in dBFS"""
    a=load(p)[int(start*SR):]
    if onset and start==0:
        e=np.abs(a).max(1); i=int(np.argmax(e>.12*e.max())); a=a[max(0,i-int(.004*SR)):]
    if dur: a=a[:int(dur*SR)]
    if rate!=1: x=np.arange(0,len(a)-1,rate); a=np.stack([np.interp(x,np.arange(len(a)),a[:,c]) for c in (0,1)],1)
    a=a.copy(); w=int(.05*SR); r=np.sqrt(np.convolve((a**2).mean(1),np.ones(w)/w,'same').max()+1e-12); a*=10**(db/20)/r
    n=len(a); fi=min(n//2,int(fin*SR)); fo=min(n//2,int(fout*SR)); a[:fi]*=np.linspace(0,1,fi)[:,None]; a[n-fo:]*=np.linspace(1,0,fo)[:,None]
    a[:,0]*=min(1,1-pan); a[:,1]*=min(1,1+pan); s=int(frame/30*SR); m=min(n,N-s)
    if m>0: sfx[s:s+m]+=a[:m]; log.append((frame,os.path.basename(p)))
def bed(f0,f1,p,db,start=0,fade=.12):
    a=load(p); n=int((f1-f0)/30*SR); a=a[int(start*SR):]; a=np.tile(a,(int(np.ceil(n/len(a))),1))[:n].copy(); a*=10**(db/20)/(np.sqrt((a**2).mean())+1e-9); f=int(fade*SR); a[:f]*=np.linspace(0,1,f)[:,None]; a[-f:]*=np.linspace(1,0,f)[:,None]; s=int(f0/30*SR); sfx[s:s+n]+=a[:N-s]
# places: quiet room inside, birds and fountain-side air outside
room=G+'454167__kyles__room-tone-office-hallway-small-bassy-wider.flac'; birds=S+'anime-hillside/birds.mp3'; wind=S+'anime-hillside/wind-bed.mp3'
for a,b in [(0,256),(331,515),(847,1340)]: bed(a,b,room,-50)
for a,b in [(256,331),(515,694),(694,847),(1340,1470)]: bed(a,b,birds,-43,a/30%20); bed(a,b,wind,-48)
C=lambda i:f'{K}footstep_carpet_00{i%5}.ogg'; GR=lambda i:f'{K}footstep_grass_00{i%5}.ogg'; CO=lambda i:f'{K}footstep_concrete_00{i%5}.ogg'
# 1-4 the desk
put(2,R+'creak1.ogg',-33,1.0); put(42,R+'dropLeather.ogg',-27); put(44,K+'impactWood_medium_001.ogg',-30)
put(80,R+'handleCoins2.ogg',-34,.5); put(97,R+'handleCoins.ogg',-25,.7,pan=-.1)
put(178,R+'cloth2.ogg',-33); put(198,K+'impactWood_heavy_002.ogg',-19); put(198,K+'impactSoft_heavy_001.ogg',-20)
for i,f in enumerate((206,209,213)): put(f,K+f'impactWood_light_00{i}.ogg',-33,pan=.25)
put(214,K+'impactWood_light_003.ogg',-32)
# 5-6 the lawn
put(258,R+'cloth1.ogg',-36); put(289,R+'cloth3.ogg',-33); put(295,GR(0),-30)
put(305,K+'footstep_grass_002.ogg',-23); put(305,K+'impactSoft_heavy_003.ogg',-22)
for i,p in enumerate((-.4,.4,-.6,.6,-.2,.25)): put(317+(i*3)%7,GR(i+1),-30,pan=p)
# 7-9 the vault
put(332,R+'metalLatch.ogg',-25); put(334,R+'creak2.ogg',-29,1.1,rate=.6); put(362,K+'impactMetal_heavy_001.ogg',-28,rate=.75)
for i,f in enumerate((411,417,424,441,447)): put(f,R+f'bookFlip{i%3+1}.ogg',-30,pan=(-.3,.3)[i%2])
bed(410,454,G+'416453__kalhanraina__confetti-rustle.wav',-38); bed(396,454,G+'653920__ienba__small-crowd-walla.wav',-37)
put(470,R+'bookFlip2.ogg',-38,.5); put(482,R+'cloth4.ogg',-34); put(505,R+'bookFlip1.ogg',-40,.3)
# 10-12 Elon and the rocket
put(517,R+'cloth1.ogg',-34); put(520,K+'impactSoft_medium_001.ogg',-32)
bed(579,619,G+'534856__m_cel__jet-engine.ogg',-25,2,.3); put(579,G+'648468__tbaucom__jet-landing-flyover.wav',-27,2.0,start=4,fin=.5,fout=.8)
put(617,K+'impactMetal_heavy_003.ogg',-20,rate=.55); put(617,K+'impactSoft_heavy_004.ogg',-18,rate=.6); put(621,G+'442873__euanmj__puffofsmoke.wav',-27,1.4,fout=.6)
for f in (642,657): put(f,K+'impactMetal_light_002.ogg',-28,pan=-.2,rate=.8)
# 13-15 Ronaldo
put(700,G+'339133__indigoray__beep-touch.wav',-36,.3); bed(728,754,wind,-32,3)
put(764,K+'impactSoft_heavy_000.ogg',-17,rate=.85); put(764,K+'footstep_grass_004.ogg',-22); put(764,K+'impactPunch_heavy_002.ogg',-23,rate=.8)
put(822,K+'impactPunch_medium_001.ogg',-23,pan=.05); put(822,R+'bookPlace2.ogg',-28)
for i,f in enumerate((838,843)): put(f,GR(i),-31)
# 16-18 Messi
put(838,R+'metalLatch.ogg',-31) if 0 else put(847,R+'doorOpen_1.ogg',-26,pan=.2)
for i,f in enumerate((860,867,872,877)): put(f,C(i),-29,pan=.2)
put(884,R+'cloth2.ogg',-35); put(911,G+'635110__radiocounseling__crowd-gasp.wav',-25,1.1,fout=.3)
# 19-22 the button
for i,f in enumerate((947,952,957,961)): put(f,C(i),-25,pan=-.3+.12*i)
put(969,R+'cloth4.ogg',-28); put(973,S+'Gimli Glider/Freesound/416453__kalhanraina__confetti-rustle.wav',-27,1.1,fout=.5); put(976,R+'bookFlip3.ogg',-26); put(984,K+'impactSoft_heavy_002.ogg',-21,pan=.2); put(986,K+'impactWood_medium_003.ogg',-27,pan=.2)
put(1024,K+'impactPlank_medium_002.ogg',-20); put(1024,R+'metalClick.ogg',-23)
for i,(f,p) in enumerate(((1058,-.4),(1061,-.1),(1064,.15),(1066,.4))): put(f,K+f'impactSoft_heavy_00{i}.ogg',-22,pan=p); put(f-6,R+f'cloth{i%4+1}.ogg',-32,pan=p)
put(1094,R+'cloth3.ogg',-35)
# 23-26 butler, can, Trump
for i,f in enumerate((1120+10,1120+13+11,1120+27,1120+41,1120+55)): put(f,C(i),-27,pan=.1); put(f,K+f'impactMetal_light_00{i%5}.ogg',-37,rate=.8)
put(1160,K+'impactGlass_light_001.ogg',-40); put(1232,K+'impactTin_medium_002.ogg',-29)
for i,f in enumerate((1265,1285)): put(f,C(i+1),-26,pan=.3)
put(1301,R+'handleCoins2.ogg',-26,.7); put(1321,K+'impactTin_medium_004.ogg',-36); put(1336,R+'cloth1.ogg',-35)
# 27-28 the lawn again
for i,f in enumerate((1343,1360,1372)): put(f,GR(i),-30)
for i in range(4): put(1399+i,GR(i),-25,pan=(-.4,.4,-.2,.3)[i]); 
put(1400,K+'impactSoft_heavy_003.ogg',-18); put(1402,K+'impactSoft_heavy_001.ogg',-22)
bed(1404,1470,G+'221567__alaskarobotics__cheering-and-clapping-crowd-2.wav',-36,2,.5)
# music: one quiet bed, ~15 dB under the voice, rests for the silence after the button
vo=load('public/voice.wav'); v=np.zeros((N,2)); v[:min(N,len(vo))]=vo[:N]
rms=lambda x:20*np.log10(np.sqrt((x**2).mean())+1e-9); act=np.convolve((v**2).mean(1),np.ones(9600)/9600,'same')>1e-4; vl=rms(v[act])
mu=load(S+'Speed Shoes/music/universfield-dark-tension-atmosphere-516336.mp3')[:N].copy()
if len(mu)<N: mu=np.tile(mu,(int(np.ceil(N/len(mu))),1))[:N]
mu*=10**((vl-16-rms(mu))/20); f=int(.6*SR); mu[:f]*=np.linspace(0,1,f)[:,None]; o=int(1.4*SR); mu[-o:]*=np.linspace(1,0,o)[:,None]
t=np.arange(N)/SR*30; mu*=np.interp(t,[0,1041,1078,1120,1140,1470],[1,1,.12,.12,1,1])[:,None]
duck=np.interp(np.arange(N),np.arange(0,N,480),np.convolve(act[::480].astype(float),np.ones(20)/20,'same')[:len(range(0,N,480))]); g=10**(vl/20)/10**(-19/20); mix=v+sfx*g*(1-.35*duck)[:,None]+mu
def write(p,x): subprocess.run([FF,'-v','error','-y','-f','f32le','-ar',str(SR),'-ac','2','-i','-','-c:a','pcm_s24le',p],input=x.astype(np.float32).tobytes(),check=True)
write('audio/_raw.wav',mix)
def lufs(p):
    o=subprocess.run([FF,'-i',p,'-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True).stderr.split('Summary')[-1]; import re; return float(re.search(r'I:\s*(-?[\d.]+)',o)[1]),float(re.search(r'Peak:\s*(-?[\d.]+)',o)[1])
gain=-15-lufs('audio/_raw.wav')[0]
for _ in range(3):
    subprocess.run([FF,'-v','error','-y','-i','audio/_raw.wav','-af',f'volume={gain}dB,aresample=192000,alimiter=limit=0.79:attack=3:release=60:level=0,aresample=48000','-c:a','pcm_s24le','audio/mix_v1.wav'],check=True); L=lufs('audio/mix_v1.wav'); gain+=-15-L[0]
print('events',len(log),'LUFS/peak',L,'voice',round(vl,1),'music under voice',round(vl-rms(mu[act]),1),'sfx under voice (speech)',round(vl-rms((sfx*g*(1-.35*duck)[:,None])[act]),1))
