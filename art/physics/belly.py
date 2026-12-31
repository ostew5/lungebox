"""Fills the belly: python belly.py set.npz out.npz. Adds one part, 'Belly contents', to a set that has the diaphragm and the belly's wall.
It is everything between them, the spine and the pelvis as one soft lump that keeps its volume: no organs of their own, no pull, free to slide along what it touches, held only where it sits in the pelvis. Right half, like the muscles; it slides along the middle."""
import sys,numpy as np
from scipy.ndimage import binary_dilation,distance_transform_edt,gaussian_filter,label
from scipy.spatial import Delaunay
from fill import fill
from stuff import stuff
from body import group,WALL,FILLING
R=.0025;LOW=.025   # metres: grid, and how far down into the pelvis it goes
def skin(T):
    s=np.concatenate([T[:,[0,2,1]],T[:,[0,1,3]],T[:,[0,3,2]],T[:,[1,2,3]]]);_,j,n=np.unique(np.sort(s,1),axis=0,return_index=True,return_counts=True);return s[j[n==1]]
def belly(z,a=.011):
    z={k:z[k] for k in z.files} if hasattr(z,'files') else dict(z);N=[str(q) for q in z['names']];BN=[str(b) for b in z['bones']];V=[(z[f'X{i}'].astype(float),skin(z[f'T{i}'])) for i in range(len(N))];B=[(z[f'bv{i}'].astype(float),z[f'bf{i}']) for i,b in enumerate(BN) if group(b)==4 and not any(q in b for q in ('kull','andible'))]
    wall=[v for (v,_),n in zip(V,N) if any(q in n for q in WALL)];dia=V[N.index('Diaphragm')][0];W=np.concatenate(wall);lo=np.array([-.03,LOW-.03,W[:,2].min()-.09]);hi=np.array([W[:,0].max()+.03,dia[:,1].max()+.03,W[:,2].max()+.03]);n=np.ceil((hi-lo)/R).astype(int);solid=np.zeros(n,bool)
    for v,f in V+B:
        if (v.max(0)<lo).any() or (v.min(0)>hi).any(): continue
        solid|=fill(v,f,lo,n,R)!=0
    x,y,q=(lo[k]+np.arange(n[k])*R for k in range(3));room=np.zeros(n,bool);all_=np.concatenate([W,dia]+[v for v,_ in B]);all_=np.concatenate([all_,all_*[-1,1,1]])
    for j in range(n[1]):   # nothing outside the ring that the wall, spine and pelvis make at this height
        if y[j]<LOW: continue
        p=all_[abs(all_[:,1]-y[j])<.006][:,[0,2]]
        if len(p)>9: room[:,j]=(Delaunay(p).find_simplex(np.stack(np.meshgrid(x,q,indexing='ij'),-1).reshape(-1,2))>=0).reshape(n[0],n[2])
    room[x<0]=False;d=distance_transform_edt(~solid)*R;at=tuple(((np.array([.03,.17,W[W[:,1]<.2][:,2].max()-.055])-lo)/R).astype(int))
    for gap in (.006,.008,.010,.013):   # leaks between muscles are closed by staying this far off, then growing back
        l,_=label(room&(d>gap));c=l==l[at]
        if l[at] and not c[:,-8:].any() and c.sum()*R**3<.006: break
    else: raise SystemExit('the belly leaks, or its middle is not hollow')
    occ=(distance_transform_edt(~c)*R<=gap)&room&(d>.0015);l,_=label(occ);occ=l==l[at];s=(distance_transform_edt(~occ)-distance_transform_edt(occ))*R;s=gaussian_filter(s,1.2);xx=np.broadcast_to(-x[:,None,None],s.shape);yy=np.broadcast_to((LOW-y)[None,:,None],s.shape);s=np.maximum(np.maximum(s,xx),yy)
    X,T=stuff(s,lo,R,a);F=np.stack([X[T[:,k]]-X[T[:,0]] for k in (1,2,3)],2);v=np.linalg.det(F)/6;print('gap closed',gap,'litres on this side',round(v.sum()*1e3,2),'points',len(X),'tets',len(T),'worst',round(float(v.min()/np.median(v)),4),'from',X.min(0).round(3),'to',X.max(0).round(3))
    i=len(N);low=X[:,1]<LOW+.003;z['names']=np.array(N+[FILLING]);z.update({f'X{i}':X.astype(np.float32),f'T{i}':T.astype(np.int32),f'end{i}':np.where(low,1,0),f'on{i}':np.where(low,BN.index('right hip bone'),-1),f'fib{i}':np.tile(np.float32([0,1,0]),(len(T),1)),f'flow{i}':np.ones(len(T),np.float32)});return z
if __name__=='__main__': np.savez_compressed(sys.argv[2],**belly(np.load(sys.argv[1])))
