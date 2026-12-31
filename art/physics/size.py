"""Gives a packed set another person's bones: python size.py set.npz out.npz bodies.json male|female    or    python size.py set.npz out.npz height=1.62 uarm=.28 ribs=.9 ...
Every bone is stretched along its own length and across it, joints stay joined, and muscles are bent along: near a bone they do as it does, in between they share. Run before build.py, which then thickens the muscles.
Sizes in metres between joint middles: uarm, fore, thigh, shin, trunk (hip to shoulder, straight up), shoulder and hip (from the middle line), hand and foot and head (as shares of ours), height (sets whatever isn't given, in our proportions).
Shares of ours: ribs and depth (chest across and front to back), frame (thickness of the limb bones)."""
import sys,json,numpy as np,scipy.sparse as sp
from scipy.sparse.linalg import spsolve
from scipy.spatial import cKDTree
import shoulder
from body import Body,ELB,group,grads,marks
OUR=1.751   # the skeleton's own height, sole to crown
def bones(z):
    marks(z)
    BN=[str(b) for b in z['bones']];G=np.array([group(b) for b in BN]);s=Body.__new__(Body);s.joints(z,G);return BN,G,s.J
def plain(z):
    J=bones(z)[2];d=lambda a,b:float(np.linalg.norm(a-b));return dict(uarm=d(shoulder.GH,ELB),fore=d(ELB,J['wrist']),thigh=d(J['hip'],J['knee']),shin=d(J['knee'],J['ankle']),trunk=float(shoulder.GH[1]-J['hip'][1]),shoulder=float(shoulder.GH[0]),hip=float(J['hip'][0]))
def person(bodies,who):
    """Joint distances of one of the app's figures. John is drawn with his hip joints 11 cm from the middle, which put the hip bones outside his skin, and his shoulders 22 cm; past 20.5 the serratus, held to ribs and shoulder blade, folds."""
    D=json.load(open(bodies));J=dict(zip(D['bones'],np.array(D['bodies'][who]['J']).reshape(-1,3)));P=np.array(D['bodies'][who]['P']).reshape(-1,3);d=lambda a,b:float(np.linalg.norm(J[a]-J[b]))
    w=dict(uarm=d('uarmL','foreL'),fore=d('foreL','handL'),thigh=d('thighL','shinL'),shin=d('shinL','footL'),trunk=float(J['uarmL'][1]-J['thighL'][1]),shoulder=float(J['uarmL'][0]),hip=float(J['thighL'][0]),height=float(np.ptp(P[:,1]))-.012)
    return {**w,**(dict(ribs=1.15,depth=.9,shoulder=.205,hip=.098) if who=='male' else dict(ribs=.85,depth=.8,frame=.88))}
def size(z,w):
    z={k:z[k] for k in z.files} if hasattr(z,'files') else dict(z);BN,G,J=bones(z);o=plain(z);w=dict(w);h=w.get('height',OUR)/OUR;L={k:w.get(k,o[k]*h)/o[k] for k in o};fr=w.get('frame',1.)*h;rib=w.get('ribs',h);dep=w.get('depth',h);hand,foot,head=(w.get(k,1.)*h for k in ('hand','foot','head'))
    y0,yh=J['hip'][1],shoulder.GH[1];ss=lambda t:np.clip(t,0,1)**2*(3-2*np.clip(t,0,1))
    def trunk(X):   # hips, waist, ribs and head run smoothly into each other
        t=ss((X[:,1]-y0-.05)/.2);u=ss((X[:,1]-J['nape'][0][1]+.02)/.06);a=(L['hip']*(1-t)+rib*t)*(1-u)+head*u;b=(h*(1-t)+dep*t)*(1-u)+head*u;n=J['nape'][0][1]
        y=np.where(X[:,1]<n,y0+(X[:,1]-y0)*L['trunk'],y0+(n-y0)*L['trunk']+(X[:,1]-n)*head);y=np.where(X[:,1]<y0,y0+(X[:,1]-y0)*h,y);return np.c_[X[:,0]*a,y,X[:,2]*b]
    one=lambda f,p:f(np.asarray(p)[None])[0]
    def along(p,q,to,l,r): ax=(q-p)/np.linalg.norm(q-p);return lambda X:to+r*(X-p)+(l-r)*((X-p)@ax)[:,None]*ax
    GH,AC,SC=shoulder.GH,shoulder.AC,shoulder.SC;sc=one(trunk,SC);gh=one(trunk,GH);gh[0]=GH[0]*L['shoulder'];ac=gh+fr*(AC-GH)
    k,m=AC-SC,ac-sc;l=np.linalg.norm(m)/np.linalg.norm(k);a,b=k/np.linalg.norm(k),m/np.linalg.norm(m);R=np.eye(3)+(lambda C:C+C@C/(1+a@b))((lambda q:np.array([[0,-q[2],q[1]],[q[2],0,-q[0]],[-q[1],q[0],0]]))(np.cross(a,b)))
    el=along(GH,ELB,gh,L['uarm'],fr);hp=np.r_[J['hip'][0]*L['hip'],one(trunk,J['hip'])[1:]];th=along(J['hip'],J['knee'],hp,L['thigh'],fr);e_=one(el,ELB);fa=along(ELB,J['wrist'],e_,L['fore'],fr);kn=one(th,J['knee']);sh=along(J['knee'],J['ankle'],kn,L['shin'],fr);wr=one(fa,J['wrist']);an=one(sh,J['ankle'])
    cl=along(SC,AC,np.zeros(3),l,fr);M={4:trunk,3:lambda X:cl(X)@R.T+sc,2:lambda X:gh+fr*(X-GH),0:el,1:fa,8:lambda X:wr+hand*(X-J['wrist']),5:th,6:sh,7:lambda X:an+foot*(X-J['ankle'])}
    bv=[z[f'bv{i}'].astype(float) for i in range(len(BN))];tree={g:cKDTree(np.concatenate([v for v,q in zip(bv,G) if q==g])) for g in M};chain=([4,3,2,0,1,8],[4,5,6,7]);bad=[]
    for i,v in enumerate(bv): z[f'bv{i}']=M[G[i]](v).astype(np.float32)
    for i,n in enumerate(z['names']):
        X=z[f'X{i}'].astype(float);T=z[f'T{i}'];e,on=z[f'end{i}'],z[f'on{i}'];q=e>0;mine=set(G[on[q&(on>=0)]].tolist())|({4} if (q&(on==-1)).any() else set());use=set()
        for c in chain:
            k_=[c.index(g) for g in mine if g in c and not (g==4 and mine&set(chain[0]+chain[1])-{4} and not mine&set(c)-{4})]
            if k_: use|=set(c[min(k_):max(k_)+1])
        if 'gastrocnemius' in str(n) or 'Soleus' in str(n) or 'Calcaneal' in str(n): use|={6,7}
        use=sorted(use or {4});d=np.stack([tree[g].query(X)[0] for g in use])+1e-3;W=d**-4.;W=(W/W.sum(0)).T;g_,V=grads(X,T);N=len(X);I,J_=np.repeat(T,4,1).ravel(),np.tile(T,(1,4)).ravel()
        K=sp.csr_matrix((np.einsum('eia,eja,e->eij',g_,g_,V).ravel(),(I,J_)),(N,N));mass=np.bincount(T.ravel(),np.repeat(V/4,4),N);f=~q;own=np.where(on>=0,G[np.maximum(on,0)],4)
        for k,g in enumerate(use):   # what is held goes with its own bone exactly
            m=q&(on!=-2);W[m,k]=(own==g)[m]
        E=np.stack([X[T[:,k]]-X[T[:,0]] for k in (1,2,3)],2);best=None
        for far in (0,.01,.02,.04,.08,.2):   # the changeover from one bone to the next is spread over the muscle, further where it would fold
            Q=W.copy()
            if far: A=(sp.diags(mass)+far**2*K).tocsc();h_=q&(on!=-2);u=~h_;Q[u]=spsolve(A[u][:,u],(mass[:,None]*W)[u]-A[u][:,h_]@W[h_]).reshape(u.sum(),-1);Q=np.clip(Q,0,1);Q/=Q.sum(1,keepdims=True)
            Y=sum(Q[:,[k]]*M[g](X) for k,g in enumerate(use));F=np.stack([Y[T[:,k]]-Y[T[:,0]] for k in (1,2,3)],2)@np.linalg.inv(E);D=np.linalg.det(F);r=D.min()/np.median(D)
            if best is None or r>best[0]: best=(r,Y,F,D,far)
            if r>.35: break
        r,Y,F,D,far=best;a=np.einsum('eab,eb->ea',F,z[f'fib{i}'])
        if D.min()<.3*np.median(D): bad.append((str(n),round(float(D.min()/np.median(D)),2),far))
        z[f'fib{i}']=(a/np.linalg.norm(a,axis=1,keepdims=True)).astype(np.float32);z[f'X{i}']=Y.astype(np.float32)
    z['marks_GH'],z['marks_AC'],z['marks_SC'],z['marks_ELB']=gh,ac,sc,e_;return z,bad
if __name__=='__main__':
    src,out=sys.argv[1:3];z=np.load(src);w=person(*sys.argv[3:5]) if '=' not in sys.argv[3] else {k:float(v) for k,v in (q.split('=') for q in sys.argv[3:])}
    print('ours',{k:round(v,3) for k,v in plain(z).items()});print('asked',{k:round(v,3) for k,v in w.items()});o,bad=size(z,w);print('badly bent pieces',bad)
    v=np.concatenate([o[f'bv{i}'] for i in range(len(o['bones']))]);print('now',round(float(np.ptp(v[:,1])),3),'m tall');np.savez_compressed(out,**o)
