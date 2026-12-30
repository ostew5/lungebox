"""Turns every muscle of a fitted set (lineup.py) into a solid mesh with no overlaps: python solids.py fitted.npz folder [part of a name, or several with |]
Elements are as fine as each muscle is thin (stuff.py). Where two muscles share a spot, it goes to the much thinner one (a tendon must not be cut), else to the one it is nearer the middle of; bones win over both."""
import sys,os,time,json,numpy as np,trimesh
from scipy.ndimage import gaussian_filter,distance_transform_edt,label,maximum_filter
from fill import fill
from stuff import stuff
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
def quality(X,T):
    p=X[T];D=np.stack([p[:,i]-p[:,0] for i in (1,2,3)],2);V=np.abs(np.linalg.det(D))/6;e=((p[:,[0,0,0,1,1,2]]-p[:,[1,2,3,2,3,3]])**2).sum(2).mean(1);return 6*np.sqrt(2)*V/e**1.5,V
def middle(o,r):
    """How near the middle each spot is (0 to 1), and how thick the muscle is just there."""
    q=distance_transform_edt(o);t=np.minimum(q*r,.001)
    for R in (.0015,.002,.003,.004,.006,.009,.013):
        c=q*r>=R
        if not c.any(): break
        t[o&(distance_transform_edt(~c)*r<R+r/2)]=R
    return q/(maximum_filter(q,max(3,int(.012/r)|1))+1),t
def thicken(occ,others,need,r):
    """Gives parts too thin for the lattice (tendons, sheets) a half thickness of `need`, only into empty space."""
    d=distance_transform_edt(occ)*r;core=d>=need;near=distance_transform_edt(~core)*r<=need+r if core.any() else np.zeros_like(occ);ridge=occ&~near&(d>=maximum_filter(d,3)-.6*r)
    return occ if not ridge.any() else occ|((distance_transform_edt(~ridge)*r<=need)&~others)
def one(k):
    d=D;name=str(d['names'][k]);t0=time.time();v,f=d[f'v{k}'].astype(float),d[f'f{k}'];m=trimesh.Trimesh(v,f,process=False);thin=2*abs(m.volume)/m.area;vol=abs(m.volume)*1e6
    r=float(np.clip(thin/4,.0004,.001));r=max(r,(np.prod(np.ptp(v,0)+.02)/3e7)**(1/3));pad=int(np.ceil(.008/r));lo=v.min(0)-pad*r;n=np.ceil((np.ptp(v,0))/r).astype(int)+2*pad;hi=lo+n*r
    w=fill(v,f,lo,n,r);sg=1 if (w>0).sum()>=(w<0).sum() else -1;occ=w*sg>0;was=occ.sum();deep=lambda o:middle(o,r);mine=deep(occ);shared=0;others=np.zeros_like(occ)
    if not occ.any(): return dict(name=name,why='empty')
    for q,b in enumerate(d['bones']):
        bv=d[f'bv{q}'].astype(float)
        if (bv.max(0)<lo).any() or (bv.min(0)>hi).any(): continue
        o=fill(bv,d[f'bf{q}'],lo,n,r)!=0;others|=o;occ&=~o
    bone=1-occ.sum()/was
    for q in range(len(d['names'])):
        if q==k or (occ.sum()<1): continue
        u=d[f'v{q}'].astype(float)
        if (u.max(0)<lo+pad*r).any() or (u.min(0)>hi-pad*r).any(): continue
        o=fill(u,d[f'f{q}'],lo,n,r)!=0;others|=o;s=o&occ
        if not s.any(): continue
        w=np.where(s);m=int(.012/r)+2;C=tuple(slice(max(i.min()-m,0),i.max()+m+1) for i in w);e,et=deep(o[C]);mi,mt=mine[0][C],mine[1][C];lose=s[C]&np.where(mt>=2*et,True,np.where(et>=2*mt,False,(e>mi)|((e==mi)&(q<k))));shared=max(shared,s.sum()/was);occ[C]&=~lose
    lb,c=label(occ)
    if not c: return dict(name=name,why='all of it lies inside bone or other muscles')
    z=np.bincount(lb.ravel());z[0]=0;occ=(z>=max(.02*z.sum(),30))[lb];a0=float(np.clip(thin*1.4,.0016,.009));cap=float(os.environ.get('CAP',30000));a0=max(a0,(12*occ.sum()*r**3/cap)**(1/3));occ=np.pad(occ,2);others=np.pad(others,2);base=occ;full=np.argwhere(base)*r+lo-2*r;best=None
    if len(full)>40000: full=full[np.random.default_rng(0).choice(len(full),40000,replace=False)]
    tight=distance_transform_edt(others)*r>.0018   # squeezed tendons that would snap may press this far into their neighbours
    lb,c=label(base);whole=int((np.bincount(lb.ravel())[1:]>.02*base.sum()).sum())
    for q,edge in [(q,others) for q in (1.,.85,.72,.6,.5,.42)]+[(q,tight) for q in (.42,.5,.6,.72,.85,1.)]+[(q,None) for q in (.6,.72,.85)]:   # finer until the lattice holds the thin sheets and tendons too, not only the bulk
        a=a0*q
        if edge is not others and best[0]<.009: break
        if edge is None:   # still snapped: let the tendon through at the breaks only, whatever is there
            _,_,X,T,_,_=best;e=np.concatenate([T[:,[0,k_]] for k_ in (1,2,3)]);n_,l=connected_components(coo_matrix((np.ones(len(e)),e.T),(len(X),)*2),directed=False);edge=tight.copy();big=np.bincount(l).argmax()
            for i in range(n_):
                if i==big: continue
                q_,j=cKDTree(X[l==big]).query(X[l==i]);m=(X[l==i][q_.argmin()]+X[l==big][j[q_.argmin()]])/2;R=q_.min()/2+.008;at=((m-lo+2*r)/r).astype(int);w=int(R/r)+1;C=tuple(slice(max(p-w,0),p+w+1) for p in at);edge[C]=False
        if best is not None and 12*base.sum()*r**3/a**3>cap: continue
        occ=thicken(base,edge,.5*a,r);sd=(distance_transform_edt(~occ)-distance_transform_edt(occ)).astype(np.float32)*r
        g=gaussian_filter(sd,min(1.5,.25*a/r));c=int(occ.sum());lev=float(np.clip(np.partition(g.ravel(),c)[c],-.3*r,1.2*r));want=c*r**3;skin=np.count_nonzero(np.abs(g-lev)<r)*r*r/2
        for _ in range(3):   # flat faces cut corners, so swell the shape a touch until it holds what it should
            X,T=stuff(g-lev,lo-2*r,r,a);miss=want-quality(X,T)[1].sum()
            if abs(miss)<.01*want: break
            lev=min(lev+.8*miss/skin,.2*a+r)
        e=np.concatenate([T[:,[0,k_]] for k_ in (1,2,3)]);_,l=connected_components(coo_matrix((np.ones(len(e)),e.T),(len(X),)*2),directed=False);g_,V=quality(X,T);w=np.bincount(l[T[:,0]],V);T=T[(w>.02*w.sum())[l[T[:,0]]]];u,i=np.unique(T,return_inverse=True);X,T=X[u],i.reshape(-1,4);g_,V=quality(X,T)
        far=np.maximum(cKDTree(X).query(full)[0]-.6*a,0);miss=float(np.percentile(far,99.9))
        e=np.concatenate([T[:,[0,k_]] for k_ in (1,2,3)]);miss+=.02*max(0,connected_components(coo_matrix((np.ones(len(e)),e.T),(len(X),)*2),directed=False)[0]-whole)   # a snapped tendon counts as badly lost
        if best is None or miss<best[0]-.001: best=(miss,g_,X,T,V,a)
        if miss<max(.004,.6*a): break
    miss,g_,X,T,V,h=best
    best=(g_.min(),X,T);V=V.sum()*1e6;np.savez_compressed(os.path.join(OUT,f'{k:03d}.npz'),X=X.astype(np.float32),T=T.astype(np.int32),name=name)
    return dict(name=name,was=round(vol,2),now=round(V,2),bone=round(float(bone),3),shared=round(float(shared),3),points=len(X),tets=len(T),worst=round(float(best[0]),3),h=round(h*1e3,1),lost=round(miss*1e3,1),s=round(time.time()-t0))
def safe(k):
    try: return one(k)
    except Exception as e: return dict(name=str(D['names'][k]),why=type(e).__name__+': '+str(e)[:80])
def start(a,b): global D,OUT;z=np.load(a);D={k:z[k] for k in z.files};OUT=b
def child(a):   # every muscle in a process of its own, so one failure or slow one can't stop the rest
    import subprocess
    k,fit,out,name=a;why=''
    for go in (1,):
        try: r=subprocess.run([sys.executable,__file__,fit,out,'--one',str(k)],capture_output=True,text=True,timeout=900)
        except subprocess.TimeoutExpired: why='took over 15 minutes';continue
        l=[q for q in r.stdout.splitlines() if q.startswith('{')]
        if l and 'why' not in json.loads(l[-1]): return json.loads(l[-1])
        why=json.loads(l[-1])['why'] if l else f'crashed ({r.returncode})'
    return dict(name=name,why=why)
if __name__=='__main__':
    from multiprocessing.pool import ThreadPool
    a,b=sys.argv[1:3];os.makedirs(b,exist_ok=True)
    if sys.argv[3:4]==['--one']: start(a,b);print(json.dumps(safe(int(sys.argv[4]))),flush=True);sys.exit()
    N=[str(q) for q in np.load(a)['names']];ks=[i for i,n in enumerate(N) if not os.path.exists(os.path.join(b,f'{i:03d}.npz')) and (len(sys.argv)<4 or any(q in n for q in sys.argv[3].split('|')))];R=[]
    with ThreadPool(int(os.environ.get('JOBS',4))) as p:
        for r in p.imap_unordered(child,[(k,a,b,N[k]) for k in ks]): R.append(r);print(json.dumps(r),flush=True)
    p=os.path.join(b,'report.json');old={r['name']:r for r in json.load(open(p))} if os.path.exists(p) else {};old.update({r['name']:r for r in R});json.dump(sorted(old.values(),key=lambda r:r['name']),open(p,'w'),indent=0)
