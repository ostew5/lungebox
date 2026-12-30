"""whole-shoulder picture from a body.py result: python drawbody.py res.npz set.npz out.png"""
import sys,numpy as np,colorsys

from shoulder import pose
from PIL import Image,ImageDraw,ImageFont
d=np.load(sys.argv[1]);z=np.load(sys.argv[2]);S=1500;W,H=900,1050;rng=np.random.default_rng(0);AX=np.cross([.097,-.282,0],[0,0,1.]);AX/=np.linalg.norm(AX);ELB=np.array([.255,.243,-.025])
def rot(k,t):
    C=np.array([[0,-k[2],k[1]],[k[2],0,-k[0]],[-k[1],k[0],0]]);return np.eye(3)+np.sin(t)*C+(1-np.cos(t))*C@C
if (rot(AX,.5)@np.array([0,-.2,0]))[2]<0: AX=-AX
def pts(v,f):
    a,b,c=v[f[:,0]],v[f[:,1]],v[f[:,2]];n=np.cross(b-a,c-a);A=np.linalg.norm(n,axis=1);n/=A[:,None]+1e-15;k=np.maximum(1,np.ceil(A/2*S*S*2.5).astype(int));t=np.repeat(np.arange(len(f)),k);u=rng.random((len(t),2));u=np.where(u.sum(1,keepdims=True)>1,1-u,u);return a[t]+u[:,:1]*(b-a)[t]+u[:,1:]*(c-a)[t],n[t]
def smooth(v,f):
    n=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]);return n
rows=[]
for j in range(len(d['poses'])):
    e=float(d['now'][j][0]);th=float(d['now'][j][1]);C=pose(e)[0];R,t=C[0];L=[]
    for i in range(len(d['names'])): v=d[f'x{i}'][j].astype(float)@R.T+t;p,n=pts(v,d[f'SF{i}']);L.append((p,n,np.array(colorsys.hsv_to_rgb((i*.618)%1,.6,.9))))
    E=rot(AX,np.radians(th))
    for i,g in enumerate(z['group']):
        v=z[f'bv{i}'].astype(float)
        if g==0: v=v@R.T+t
        elif g==1: v=((v-ELB)@E.T+ELB)@R.T+t
        elif g in (2,3): v=v@C[g][0].T+C[g][1]
        p,n=pts(v,z[f'bf{i}']);L.append((p,n,np.array([.93,.9,.82])))
    P=np.concatenate([q[0] for q in L]);N=np.concatenate([q[1] for q in L]);K=np.concatenate([np.tile(q[2],(len(q[0]),1)) for q in L]);out=[]
    for r,vw in (((1,0,0),(0,0,1)),((-1,0,0),(0,0,-1))):
        r,vw=np.array(r,float),np.array(vw,float);x=((P@r)*S+(W*.2 if vw[2]>0 else W*.8)).astype(int);y=((.8-P[:,1])*S).astype(int);dp=P@vw;s=np.abs(N@(vw*.8+np.array([.2*vw[2],.55,0])))*.65+.35;ok=(x>=0)&(x<W)&(y>=0)&(y<H);o=np.argsort(dp[ok]);im=np.ones((H,W,3));im[y[ok][o],x[ok][o]]=np.clip(K*s[:,None],0,1)[ok][o];out.append(im)
    im=Image.fromarray((np.concatenate(out,1)*255).astype(np.uint8));ImageDraw.Draw(im).text((20,16),f'arm {e:.0f} degrees, '+('tensed' if d["poses"][j][1]>0 else 'relaxed'),fill=(40,40,40),font=ImageFont.load_default(34));rows.append(np.array(im))
Image.fromarray(np.concatenate(rows,0)).save(sys.argv[3])
