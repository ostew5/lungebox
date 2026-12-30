import sys;sys.argv=['x','.009']
import numpy as np,matplotlib;matplotlib.use('Agg');import matplotlib.pyplot as p
from matplotlib.collections import PolyCollection
import trimesh
from load import parts
import glob;d=np.load('out.npz')  # from fem.py, only for shared names;SF=d['SF'];X=d['X'];T=d['T'];get=parts()
HAX=np.array([.097,-.282,0]);HAX/=np.linalg.norm(HAX);SHO=np.array([.165,.525,-.03]);ELB=np.array([.255,.243,-.025]);AX=np.cross(HAX,[0,0,1.]);AX/=np.linalg.norm(AX)
def rot(th):
    k=AX;C=np.array([[0,-k[2],k[1]],[k[2],0,-k[0]],[-k[1],k[0],0]]);return np.eye(3)+np.sin(th)*C+(1-np.cos(th))*C@C
if (rot(.5)@np.array([0,-.2,0]))[2]<0: AX=-AX
tn=np.zeros(len(X));cn=np.zeros(len(X));np.add.at(tn,T,d['ten'][:,None]);np.add.at(cn,T,1);tn/=cn
side=np.cross(HAX,[0,0,1.]);degs=[0,30,60,90,120]
fig,ax=p.subplots(2,3,figsize=(12,11),facecolor='white')
def draw(a,items):
    P=[];C=[];Z=[]
    for v,f,col in items:
        q=np.c_[(v-SHO)[:,2],-(v-SHO)@HAX]*100;n=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]);n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-12
        vw=side;s=n@vw;keep=s>0;sh=.35+.65*np.clip(n@(.75*vw+.5*np.array([0,0,1])+.4*np.array([0,1,0])),0,1)
        P.append(q[f][keep]);C.append((col[f].mean(1) if col.ndim==2 else np.tile(col,(len(f),1)))[keep]*sh[keep,None]);Z.append(((v@vw)[f].mean(1))[keep])
    P,C,Z=map(np.concatenate,(P,C,Z));o=np.argsort(Z);a.add_collection(PolyCollection(P[o],facecolors=np.clip(C[o],0,1),edgecolors=np.clip(C[o],0,1),lw=.3))
bone=np.array([.93,.9,.82]);red=np.array([.85,.25,.22]);wh=np.array([.95,.93,.9]);col=red+(wh-red)*tn[:,None]

br=np.array([.93,.55,.25])
def shade(D,i,c):
    X_,T_=D[f'X{i}'],D[f'T{i}'];tn=np.zeros(len(X_));cn=np.zeros(len(X_));np.add.at(tn,T_,D[f'ten{i}'][:,None]);np.add.at(cn,T_,1);return c+(wh-c)*(tn/cn)[:,None]
for j,g in enumerate([0,45,90]):
    R=rot(np.radians(g))
    for i,k in enumerate(('relaxed','flexed')):
        a=ax[i,j];a.axis('off');f=glob.glob(f'pair_{g}_{k}.npz')
        if not f: continue
        D=np.load(f[0]);draw(a,[(*get(339),bone)]+[((v-ELB)@R.T+ELB,q,bone) for v,q in (get(238),get(239))]+[(D['x0'],D['SF0'],shade(D,0,red)),(D['x1'],D['SF1'],shade(D,1,br))])
        a.set_xlim(-10,24);a.set_ylim(-50,4);a.set_aspect('equal');a.set_title(f'{g}° {k}',fontsize=16)
p.tight_layout();p.savefig('pair.png',dpi=100)
