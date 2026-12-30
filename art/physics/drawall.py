"""whole-body picture, front and back, from a body.py result: python drawall.py res.npz set.npz out.png"""
import sys,numpy as np,colorsys
from PIL import Image
d=np.load(sys.argv[1]);z=np.load(sys.argv[2]);rng=np.random.default_rng(0);P=[];N=[];K=[]
bb=np.concatenate([d[f'X{i}'] for i in range(len(d['names']))]+[z[f'bv{i}'] for i in range(len(z['group']))]);lo,hi=bb.min(0),bb.max(0);S=2300/(hi[1]-lo[1]);H=2400;W=int((hi[0]-lo[0])*S)+100
def add(v,f,c):
    a,b,q=v[f[:,0]],v[f[:,1]],v[f[:,2]];n=np.cross(b-a,q-a);A=np.linalg.norm(n,axis=1);n/=A[:,None]+1e-15;k=np.maximum(1,np.ceil(A/2*S*S*2.5).astype(int));t=np.repeat(np.arange(len(f)),k);u=rng.random((len(t),2));u=np.where(u.sum(1,keepdims=True)>1,1-u,u)
    P.append((a[t]+u[:,:1]*(b-a)[t]+u[:,1:]*(q-a)[t]).astype(np.float32));N.append(n[t].astype(np.float32));K.append(np.tile(np.float32(c),(len(t),1)))
j=int(sys.argv[4]) if len(sys.argv)>4 else 0
for i in range(len(d['names'])): add(d[f'x{i}'][j].astype(float),d[f'SF{i}'],colorsys.hsv_to_rgb((i*.618)%1,.6,.9))
for i in range(len(z['group'])): add(z[f'bv{i}'].astype(float),z[f'bf{i}'],(.93,.9,.82))
P,N,K=(np.concatenate(q) for q in (P,N,K));out=[]
for s in (1,-1):
    x=((P[:,0]-lo[0])*S+50).astype(int);x=x if s>0 else W-1-x;y=((hi[1]-P[:,1])*S+50).astype(int);sh=np.abs(N@np.array([.2*s,.55,.8*s]))*.65+.35;ok=(x>=0)&(x<W)&(y>=0)&(y<H);o=np.argsort(P[ok,2]*s);im=np.ones((H,W,3),np.float32);im[y[ok][o],x[ok][o]]=np.clip(K*sh[:,None],0,1)[ok][o];out.append(im)
Image.fromarray((np.concatenate(out,1)*255).astype(np.uint8)).save(sys.argv[3])
