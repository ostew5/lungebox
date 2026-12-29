"""Turns two recordings from the CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu, free to use; funded by NSF EIA-0196217) into ui/routine.js.
   79_94 'flexing' for John, the start of 54_16 'superhero' for Jane. BVH conversion by B. Hahne. Run: python3 make.py <folder with the .bvh files> [out.js]"""
import sys,os,base64,numpy as np
here=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,here)
from bvh import load,fk
from scipy.ndimage import gaussian_filter1d as gf
un=lambda v:v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-9); FPS=15
off=lambda a,n:a-n*(a*n).sum(-1,keepdims=True)
def go(f,a,b,speed,feet=True):
    J,M,dt=load(f); N={j['n']:i for i,j in enumerate(J)}; M=M[a:b]; P=np.array([fk(J,m)[0] for m in M]); P=gf(P,4,axis=0,mode='nearest'); g=lambda k:P[:,N[k]]
    hx=un(g('LeftUpLeg')-g('RightUpLeg')); lowUp=un(off(g('Spine')-(g('LeftUpLeg')+g('RightUpLeg'))/2,hx)); low=np.cross(hx,lowUp)
    sx=un(g('LeftArm')-g('RightArm')); up=un(off(g('Neck')-g('Spine'),sx)); front=np.cross(sx,up)
    s=lambda x,y:un(g(y)-g(x)); head=s('Neck1','Head_end'); look=un(off(front,head))
    A=np.concatenate([lowUp,low,up,front,s('LeftArm','LeftForeArm'),s('LeftForeArm','LeftHand'),s('RightArm','RightForeArm'),s('RightForeArm','RightHand'),s('LeftUpLeg','LeftLeg'),s('LeftLeg','LeftFoot'),s('RightUpLeg','RightLeg'),s('RightLeg','RightFoot'),s('LeftFoot','LeftToeBase'),s('RightFoot','RightToeBase'),look],1)
    y=np.arctan2(front[:8,0].mean(),front[:8,2].mean()); c,q=np.cos(-y),np.sin(-y); turn=lambda V:np.stack([V[...,0]*c+V[...,2]*q,V[...,1],-V[...,0]*q+V[...,2]*c],-1); V=turn(A.reshape(len(A),-1,3))
    # their skeleton's zero isn't ours: take the pitch out that pelvis, chest, head and feet have while simply standing at the start
    def pitch(u,f,want): # rotate the pair about its own sideways axis
        U,Fr=V[:,u].copy(),V[:,f].copy(); have=np.arctan2(U[:10,2].mean(),U[:10,1].mean()); d=want-have; V[:,u]=U*np.cos(d)+Fr*np.sin(d); V[:,f]=Fr*np.cos(d)-U*np.sin(d)
    pitch(0,1,.04); pitch(2,3,-.03)
    for k in(12,13,14):
        want=np.arcsin(-.245) if k<14 else .02; T=V[:,k]; have=np.arcsin(np.clip(T[:10,1].mean(),-1,1)); a=np.arcsin(np.clip(T[:,1],-1,1))+want-have; h=un(T*[1,0,1]); V[:,k]=h*np.cos(a)[:,None]+np.array([0,1,0])*np.sin(a)[:,None]
    V[:,14]=un(V[:,14]*[1,.45,1])
    if not feet: # this one's foot markers are bad (toes in and up): stand flat, turned a little out
        w=un(gf(V[:,1]*[1,0,1],12,axis=0,mode='nearest')); sd=np.stack([w[:,2],0*w[:,0],-w[:,0]],-1)
        for k,x in((12,1),(13,-1)): V[:,k]=un(un(w+sd*x*.36)*np.sqrt(1-.245**2)+np.array([0,-.245,0]))
    ph=(g('LeftUpLeg')+g('RightUpLeg'))/2; k=.44/np.linalg.norm(g('LeftUpLeg')-g('LeftLeg'),axis=1).mean(); root=turn((ph-ph[:1])*k)
    t=np.arange(0,len(V)-1,speed/dt/FPS); i=np.arange(len(V)); V=un(np.stack([[np.interp(t,i,V[:,x,z]) for z in range(3)] for x in range(V.shape[1])]).transpose(2,0,1)); R=np.stack([np.interp(t,i,root[:,x]) for x in(0,2)],-1)
    print(os.path.basename(f),V.shape,round(len(t)/FPS,1),'s; first frame: chest',V[0,2].round(2),'pelvis',V[0,0].round(2),'toes',V[0,12].round(2),'drift',abs(R).max().round(2)); return V,R
src=sys.argv[1]; D={'male':go(src+'/79_94.bvh',150,936,1.0),'female':go(src+'/54_16.bvh',1,1190,1.15,False)}
def pack(V,R): return "{n: %d, dirs: '%s', root: '%s'}"%(len(V),base64.b64encode(np.round(V.reshape(len(V),-1)*127).astype('i1').tobytes()).decode(),base64.b64encode(np.clip(np.round(R*200),-127,127).astype('i1').tobytes()).decode())
out=sys.argv[2] if len(sys.argv)>2 else here+'/../../ui/routine.js'
s=open(here+'/routine.tpl.js').read().replace('__DATA__',"{fps: %d,\n  male: %s,\n  female: %s}"%(FPS,pack(*D['male']),pack(*D['female']))); open(out,'w').write(s); print(len(s))
