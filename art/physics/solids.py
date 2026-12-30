"""Turns every muscle of a fitted set (lineup.py) into a solid mesh with no overlaps: python solids.py fitted.npz folder [part of a name, or several with |]
Elements are as fine as each muscle is thin. Where two muscles share a spot, it goes to the one it is nearer the middle of; bones win over both."""
import sys,os,time,json,numpy as np,trimesh,tetgen,pymeshlab as pm
from scipy.ndimage import gaussian_filter,distance_transform_edt,label,maximum_filter,binary_opening
from skimage.measure import marching_cubes
from fill import fill
def quality(X,T):
    p=X[T];D=np.stack([p[:,i]-p[:,0] for i in (1,2,3)],2);V=np.abs(np.linalg.det(D))/6;e=((p[:,[0,0,0,1,1,2]]-p[:,[1,2,3,2,3,3]])**2).sum(2).mean(1);return 6*np.sqrt(2)*V/e**1.5,V
def mend(v,f):   # where a surface crosses itself: repair each separate piece
    import pymeshfix;V=[];F=[];n=0
    for q in trimesh.Trimesh(v,f,process=False).split(only_watertight=False):
        x=pymeshfix.MeshFix(np.asarray(q.vertices),np.asarray(q.faces,np.int32));x.repair();p=np.asarray(x.points);t=np.asarray(x.faces)
        if len(t)>=20: V.append(p);F.append(t+n);n+=len(p)
    return np.concatenate(V),np.concatenate(F).astype(np.int32)
def one(k):
    d=D;name=str(d['names'][k]);t0=time.time();v,f=d[f'v{k}'].astype(float),d[f'f{k}'];m=trimesh.Trimesh(v,f,process=False);thin=2*abs(m.volume)/m.area;vol=abs(m.volume)*1e6
    r=float(np.clip(thin/4,.0004,.001));h=float(np.clip(thin*1.6,.0025,.009));r=max(r,(np.prod(np.ptp(v,0)+.02)/3e7)**(1/3));pad=int(np.ceil(.008/r));lo=v.min(0)-pad*r;n=np.ceil((np.ptp(v,0))/r).astype(int)+2*pad;hi=lo+n*r
    w=fill(v,f,lo,n,r);sg=1 if (w>0).sum()>=(w<0).sum() else -1;occ=w*sg>0;was=occ.sum();deep=lambda o:(lambda q:q/(maximum_filter(q,max(3,int(.012/r)|1))+1))(distance_transform_edt(o));mine=deep(occ);shared=0
    if not occ.any(): return dict(name=name,why='empty')
    for q,b in enumerate(d['bones']):
        bv=d[f'bv{q}'].astype(float)
        if (bv.max(0)<lo).any() or (bv.min(0)>hi).any(): continue
        occ&=fill(bv,d[f'bf{q}'],lo,n,r)==0
    bone=1-occ.sum()/was
    for q in range(len(d['names'])):
        if q==k or (occ.sum()<1): continue
        u=d[f'v{q}'].astype(float)
        if (u.max(0)<lo+pad*r).any() or (u.min(0)>hi-pad*r).any(): continue
        o=fill(u,d[f'f{q}'],lo,n,r)!=0;s=o&occ
        if not s.any(): continue
        w=np.where(s);m=int(.012/r)+2;C=tuple(slice(max(i.min()-m,0),i.max()+m+1) for i in w);e=deep(o[C]);mi=mine[C];lose=s[C]&((e>mi)|((e==mi)&(q<k)));shared=max(shared,s.sum()/was);occ[C]&=~lose
    lb,c=label(occ)
    if not c: return dict(name=name,why='all of it lies inside bone or other muscles')
    z=np.bincount(lb.ravel());z[0]=0;occ=(z>=max(.02*z.sum(),30))[lb];best=(0,)
    for soft in [q for q in (1.2,2.2,3.5) if q>=float(os.environ.get('SOFT',1.2))]:   # rounder each time, until no element is a sliver
        if best[0]>.02: break
        why='';g=gaussian_filter(np.pad(occ,1).astype(np.float32),soft);vv,ff,_,_=marching_cubes(g,float(np.clip(np.partition(g.ravel(),-int(occ.sum()))[-int(occ.sum())],.12,.6)),spacing=(r,)*3);s=trimesh.Trimesh(vv+lo-r,ff);trimesh.smoothing.filter_taubin(s,iterations=10)
        for q in (1,.9,1.1,.8,.7,1.2,.6):
            try:
                w=pm.MeshSet();w.add_mesh(pm.Mesh(np.asarray(s.vertices)*1e3,np.asarray(s.faces)));w.meshing_isotropic_explicit_remeshing(iterations=12,targetlen=pm.PureValue(h*q*1e3*.7),featuredeg=60);w.meshing_repair_non_manifold_edges();w.meshing_remove_connected_component_by_face_number(mincomponentsize=20);c=w.current_mesh();c=(c.vertex_matrix()/1e3,c.face_matrix().astype(np.int32))
                if why: c=mend(*c)
                X,T=tetgen.TetGen(*c).tetrahedralize(order=1,mindihedral=12,minratio=1.4,maxvolume=(h*q)**3/8)[:2];X,T=np.asarray(X),np.asarray(T);g,V=quality(X,T)
            except Exception as e: why=str(e)[:60] or type(e).__name__;continue
            if g.min()>best[0]: best=(g.min(),X,T,V.sum()*1e6)
            if g.min()>.05 or (len(T)>40000 and g.min()>.01) or (q==.8 and best[0]>.02): break
    if len(best)==1: return dict(name=name,why='no mesh: '+why)
    _,X,T,V=best;np.savez_compressed(os.path.join(OUT,f'{k:03d}.npz'),X=X.astype(np.float32),T=T.astype(np.int32),name=name)
    return dict(name=name,was=round(vol,2),now=round(V,2),bone=round(float(bone),3),shared=round(float(shared),3),points=len(X),tets=len(T),worst=round(float(best[0]),3),h=round(h*1e3,1),s=round(time.time()-t0))
def safe(k):
    try: return one(k)
    except Exception as e: return dict(name=str(D['names'][k]),why=type(e).__name__+': '+str(e)[:80])
def start(a,b): global D,OUT;z=np.load(a);D={k:z[k] for k in z.files};OUT=b
def child(a):   # every muscle in a process of its own: the meshing libraries can crash outright on a bad surface, and one crash must not stop the rest
    import subprocess
    k,fit,out,name=a;why=''
    for soft in ('1.2','2.2','3.5'):
        try: r=subprocess.run([sys.executable,__file__,fit,out,'--one',str(k)],capture_output=True,text=True,timeout=900,env={**os.environ,'SOFT':soft})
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
