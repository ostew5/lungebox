"""Fits an anatomy set (its bones and muscles) onto our own skeleton: each bone is matched to ours, then everything between is carried along smoothly.
usage: REF=folder python lineup.py muscles.npz skeleton.npz out.npz [marks.npz]     The sets are metres, right side at -x, front at -y, up +z; ours is front +z, up +y, one side at +x."""
import sys,numpy as np
from scipy.spatial import cKDTree
from scipy.interpolate import RBFInterpolator
from load import parts
V6=['first','second','third','fourth','fifth','sixth','seventh','eighth','ninth','tenth','eleventh','twelfth']
OURS={'right humerus':339,'right scapula':335,'right clavicle':337,'right femur':387,'right tibia':388,'right fibula':389,'hips':328,'sacrum':329,'sternum':333,'mandible':341,'skull':340,'right ulna':238,'right radius':239,
 'right calcaneus':429,'right talus':430,'right patella':391,'axis':320,**{f'{V6[i]} cervical vertebra':c for i,c in ((2,306),(3,321),(4,322),(5,323),(6,307))},
 **{f'{V6[i]} thoracic vertebra':c for i,c in enumerate((308,309,324,304,310,311,312,313,314,315,316,317))},**{f'{V6[i]} lumbar vertebra':c for i,c in enumerate((325,318,326,327,319))},
 **{f'right {V6[i]} rib':c for i,c in ((0,332),(1,369),(2,370),(3,371),(4,372),(10,373),(11,374))},
 **{f'right {V6[i]} metacarpal bone':c for i,c in enumerate((267,264,278,280,283))},**{f'right {V6[i]} metatarsal bone':c for i,c in enumerate((422,418,434,435,439))},
 'proximal phalanx of right index finger':263,'proximal phalanx of right middle finger':277,'proximal phalanx of right ring finger':293,'proximal phalanx of right little finger':282,'proximal phalanx of right thumb':266,'proximal phalanx of right big toe':423}
JOIN={'hips':['left hip bone','right hip bone'],'sternum':['manubrium','body of organ','xiphoid process'],'skull':['frontal bone','occipital bone','left parietal bone','right parietal bone','left temporal bone','right temporal bone','sphenoid bone','left zygomatic bone','right zygomatic bone','left maxilla','right maxilla']}
def plain(n):   # Z-Anatomy's bone names in BodyParts3D's words
    side={'r':'right ','l':'left '}.get(n[-1],'') if n[-2:-1]=='.' else '';b=(n[:-2] if side else n);F=dict(first='thumb',second='index finger',third='middle finger',fourth='ring finger',fifth='little finger')
    if b.startswith('Vertebra '): return V6[int(b[10:])-1]+{'C':' cervical',"T":' thoracic','L':' lumbar'}[b[9]]+' vertebra'
    if ' phalanx of ' in b: a,c=b.lower().split(' phalanx of ');o,p=c.split(' finger of ');return a+' phalanx of '+side+(F[o] if p=='hand' else 'big toe' if o=='first' else 'little toe' if o=='fifth' else o+' toe')
    return {'Axis (C2)':'axis','Atlas (C1)':'atlas','Manubrium of sternum':'manubrium','Body of sternum':'body of organ','Xiphoid process':'xiphoid process'}.get(b,side+(b[0].lower()+b[1:]))
EAR=('Malleus','Incus','Stapes')   # may come from a model that bars commercial use
turn=lambda v:np.c_[-v[:,0],v[:,2],-v[:,1]].astype(float)
def pick(v,n,seed=0):
    r=np.random.default_rng(seed);p=[int(r.integers(len(v)))];d=((v-v[p[0]])**2).sum(1)
    for _ in range(min(n,len(v))-1): p.append(int(d.argmax()));d=np.minimum(d,((v-v[p[-1]])**2).sum(1))
    return np.array(p)
def surface(v,f,n):   # even points over a surface
    a=np.linalg.norm(np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]),axis=1);r=np.random.default_rng(0);t=r.choice(len(f),n,p=a/a.sum());u=r.random((n,2));u=np.where(u.sum(1,keepdims=True)>1,1-u,u)
    return v[f[t,0]]+u[:,:1]*(v[f[t,1]]-v[f[t,0]])+u[:,1:]*(v[f[t,2]]-v[f[t,0]])
def similar(a,b,scale=True):
    ca,cb=a.mean(0),b.mean(0);U,s,W=np.linalg.svd((a-ca).T@(b-cb));D=np.diag([1,1,np.sign(np.linalg.det(U@W))]);k=(s*np.diag(D)).sum()/((a-ca)**2).sum() if scale else 1.;M=k*U@D@W;return M,cb-ca@M
def match(a,b,M,t):
    """Closest points both ways: first turn, move and scale, then also stretch, held back towards the plain scale."""
    tb=cKDTree(b);e=1e9
    for k in range(120):
        x=a@M+t;d,i=tb.query(x);_,j=cKDTree(x).query(b);p=np.r_[a,a[j]];q=np.r_[b[i],b];r=np.linalg.norm(p@M+t-q,axis=1);w=r<=max(np.quantile(r,.95),1e-4);p,q=p[w],q[w];S,ts=similar(p,q)
        if k<60: M,t=S,ts
        else: c=p.mean(0);P=p-c;G=P.T@P;lam=.05*np.trace(G)/3;R=q-(p@S+ts);M=S+np.linalg.solve(G+lam*np.eye(3),P.T@(R-R.mean(0)));t=q.mean(0)-p.mean(0)@M
        n=r[w].mean()
    return M,t,n
def fit(bones):
    get=parts();theirs={plain(str(q)) if '.' in ''.join(map(str,bones['names'])) else str(q):(turn(bones[f'v{i}']),bones[f'f{i}'][:,::-1]) for i,q in enumerate(bones['names']) if not str(q).startswith(EAR)}
    for k,l in JOIN.items():
        v=[];f=[];n=0
        for q in l: v.append(theirs[q][0]);f.append(theirs[q][1]+n);n+=len(v[-1])
        theirs[k]=(np.concatenate(v),np.concatenate(f))
    A={};B={}
    for k,c in OURS.items(): A[k]=surface(*theirs[k],2500);B[k]=surface(*get(c),2500)
    G=similar(np.array([A[k].mean(0) for k in OURS]),np.array([B[k].mean(0) for k in OURS]));fits={}
    for k in OURS:
        a,b=A[k],B[k];best=None;ca,cb=a.mean(0),b.mean(0);R=G[0]
        la,lb=[np.linalg.eigh(np.cov((q-q.mean(0)).T)) for q in (a@R,b)];starts=[R]
        if la[0][2]>6*la[0][1]:   # long bones: swing to the same direction first, then try a few twists
            u,v=la[1][:,2],lb[1][:,2];v=v*np.sign(u@v);c=u@v;x=np.cross(u,v);K=np.array([[0,-x[2],x[1]],[x[2],0,-x[0]],[-x[1],x[0],0]]);S=(np.eye(3)+K+K@K/(1+c)).T
            for g in np.radians((-60,-30,0,30,60)): K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]);starts.append(R@S@(np.eye(3)+np.sin(g)*K+(1-np.cos(g))*K@K).T)
        for s in starts:
            m=match(a[:1200],b[:1200],s,cb-ca@s)
            if best is None or m[2]<best[2]: best=m
        fits[k]=best
    return theirs,A,B,G,fits
def carry(A,B,fits,n=60):
    """The smooth map: exact on the bones (their fitted places), and as gentle as it can be in between."""
    P=[];Q=[]
    for k,(M,t,_) in fits.items(): i=pick(A[k],n if len(A[k]) else 0);P.append(A[k][i]);Q.append(A[k][i]@M+t)
    P=np.concatenate(P);Q=np.concatenate(Q);r=RBFInterpolator(P,Q-P,kernel='linear',degree=1,smoothing=1e-4);return lambda x:x+r(x)
if __name__=='__main__':
    mus,bones=[np.load(q) for q in sys.argv[1:3]];theirs,A,B,G,fits=fit(bones);s=lambda M:np.cbrt(abs(np.linalg.det(M)))
    print('overall scale %.3f'%s(G[0]))
    for k,(M,t,e) in fits.items(): print(f'{k:42s} off {e*1e3:5.1f} mm  scale {s(M):.2f}')
    go=carry(A,B,fits);out={'names':mus['names']}
    for i in range(len(mus['names'])): out[f'v{i}']=go(turn(mus[f'v{i}'])).astype(np.float32);out[f'f{i}']=mus[f'f{i}'][:,::-1]
    b=[k for k in theirs if 'left ' not in k and k not in JOIN and not any(q in k for q in ('incisor','canine','molar'))];out['bones']=np.array(b)
    for i,k in enumerate(b): out[f'bv{i}']=go(theirs[k][0]).astype(np.float32);out[f'bf{i}']=theirs[k][1]
    if len(sys.argv)>4:   # where muscles meet bone
        t=np.load(sys.argv[4]);j=[i for i in range(len(t['names'])) if str(t['side'][i])[0].lower()!='l'];out['marks']=t['names'][j];out['on']=np.array([plain(str(q)) for q in t['bone'][j]])
        for n,i in enumerate(j): out[f'mv{n}']=go(turn(t[f'v{i}'])).astype(np.float32);out[f'mf{n}']=t[f'f{i}'][:,::-1]
    np.savez_compressed(sys.argv[3],**out)
