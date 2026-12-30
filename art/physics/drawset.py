"""Draws a fitted anatomy set from the front, side and back: python drawset.py fit.npz out.png"""
import sys,numpy as np,colorsys
from PIL import Image
d=np.load(sys.argv[1]);rng=np.random.default_rng(1);S=1100;H=1990;W=760
def pts(v,f):
    a,b,c=v[f[:,0]],v[f[:,1]],v[f[:,2]];n=np.cross(b-a,c-a);A=np.linalg.norm(n,axis=1);n/=A[:,None]+1e-15;k=np.maximum(1,np.ceil(A/2*S*S*2.2).astype(int));t=np.repeat(np.arange(len(f)),k);u=rng.random((len(t),2));u=np.where(u.sum(1,keepdims=True)>1,1-u,u)
    return a[t]+u[:,:1]*(b-a)[t]+u[:,1:]*(c-a)[t],n[t]
P=[];N=[];C=[]
for i,k in enumerate(d['names']):
    p,n=pts(d[f'v{i}'],d[f'f{i}']);h=(i*.618)%1;P.append(p);N.append(n);C.append(np.tile(colorsys.hsv_to_rgb(h,.55,.9),(len(p),1)))
for i in range(len(d['bones'])): p,n=pts(d[f'bv{i}'],d[f'bf{i}']);P.append(p);N.append(n);C.append(np.tile([.93,.9,.82],(len(p),1)))
P,N,C=map(np.concatenate,(P,N,C));out=[]
for r,vw in (((1,0,0),(0,0,1)),((0,0,-1),(1,0,0)),((-1,0,0),(0,0,-1))):
    r,vw=np.array(r,float),np.array(vw,float);x=((P@r)*S+(W*.3 if vw[2]>0 else W*.7 if vw[2]<0 else W*.5)).astype(int);y=((.88-P[:,1])*S).astype(int);z=P@vw;s=np.abs(N@vw)*.65+.35;ok=(x>=0)&(x<W)&(y>=0)&(y<H);o=np.argsort(z[ok]);im=np.ones((H,W,3));im[y[ok][o],x[ok][o]]=(C*s[:,None])[ok][o];out.append(im)
Image.fromarray((np.concatenate(out,1)*255).astype(np.uint8)).save(sys.argv[2])
