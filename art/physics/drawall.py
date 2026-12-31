"""whole-body picture, front, back and both sides, from a body.py result: python drawall.py res.npz set.npz out.png [which pose]. Bones are bent to match."""
import sys,numpy as np,colorsys
from PIL import Image
d=np.load(sys.argv[1]);z=np.load(sys.argv[2]);rng=np.random.default_rng(0);P=[];N=[];K=[]
import torch
from body import Body,split,turn_axis,marks,NJ
j=int(sys.argv[4]) if len(sys.argv)>4 else 0;s=Body.__new__(Body);D=torch.float64;s.dev='cpu';s.t=lambda a:torch.as_tensor(np.array(a),dtype=D);s.I=torch.eye(3,dtype=D);q=d['now'][j];q=np.r_[q,np.zeros(NJ)][:1+NJ];s.B=1;s.back=bool(q[[6,7,13,14,15,16]].any());s.palm=bool(q[10]);G=np.array([split(str(b),s.back,s.palm) for b in z['bones']]);s.joints(z,G);s.J={k:s.t(v) for k,v in s.J.items()};s.ELB=s.t(marks(z));s.Ax=s.t(turn_axis());s.Lx=s.t([[0,0,0],[0,0,-1],[0,1,0.]])
f=s.frames(s.t([q[0]]),s.t([q[1:]]));f={k:(a[0].numpy(),b[0].numpy()) for k,(a,b) in f.items()};home=lambda v:(v-f[4][1])@f[4][0]   # seen from the chest
MV=[home(d[f'x{i}'][j].astype(float)) for i in range(len(d['names']))];BV=[home(z[f'bv{i}'].astype(float)@f[g][0].T+f[g][1]) for i,g in enumerate(G)];bb=np.concatenate(MV+BV);lo,hi=bb.min(0),bb.max(0);S=2300/(hi[1]-lo[1]);H=2400
def add(v,f,c):
    a,b,q=v[f[:,0]],v[f[:,1]],v[f[:,2]];n=np.cross(b-a,q-a);A=np.linalg.norm(n,axis=1);n/=A[:,None]+1e-15;k=np.maximum(1,np.ceil(A/2*S*S*2.5).astype(int));t=np.repeat(np.arange(len(f)),k);u=rng.random((len(t),2));u=np.where(u.sum(1,keepdims=True)>1,1-u,u)
    P.append((a[t]+u[:,:1]*(b-a)[t]+u[:,1:]*(q-a)[t]).astype(np.float32));N.append(n[t].astype(np.float32));K.append(np.tile(np.float32(c),(len(t),1)))
for i,v in enumerate(MV): add(v,d[f'SF{i}'],colorsys.hsv_to_rgb((i*.618)%1,.6,.9))
for i,v in enumerate(BV): add(v,z[f'bf{i}'],(.93,.9,.82))
P,N,K=(np.concatenate(q) for q in (P,N,K));out=[]
for a,sg in ((0,1),(2,-1),(0,-1),(2,1)):   # front, left side, back, right side
    o_=2-a;W=int((hi[a]-lo[a])*S)+100;x=((P[:,a]-lo[a])*S+50).astype(int);x=x if sg>0 else W-1-x;depth=P[:,o_]*(sg if a==0 else -sg);y=((hi[1]-P[:,1])*S+50).astype(int);l=np.zeros(3);l[a]=.2;l[1]=.55;l[o_]=.8*(sg if a==0 else -sg);sh=np.abs(N@l)*.65+.35;ok=(x>=0)&(x<W)&(y>=0)&(y<H);o=np.argsort(depth[ok]);im=np.ones((H,W,3),np.float32);im[y[ok][o],x[ok][o]]=np.clip(K*sh[:,None],0,1)[ok][o];out.append(im)
Image.fromarray((np.concatenate(out,1)*255).astype(np.uint8)).save(sys.argv[3])
