"""One muscle on its bones: finite elements solved to balance with Newton's method.
NAME picks it: biceps, brachialis, triceps (its three heads as one body) or deltoid."""
from scipy.special import erf
import pypardiso,sys,time,json,numpy as np,trimesh,tetgen,scipy.sparse as sp,scipy.sparse.linalg as sl
from scipy.ndimage import gaussian_filter,distance_transform_edt,map_coordinates
from skimage.measure import marching_cubes
from load import parts
get=parts();hum=get(339);NAME=globals().get('NAME','biceps');PART={'biceps':[139],'brachialis':[141],'triceps':[145,146,147],'deltoid':[131]};HEADS=[get(q) for q in PART[NAME]];NEAR=globals().get('NEAR',() if NAME=='deltoid' else ('biceps','brachialis','triceps'));NB=[get(q) for n in NEAR if n!=NAME for q in PART[n]];ulna=get(238);scap=get(335);BONES=[hum]
if NAME=='deltoid': clav=get(337);BONES=[hum,scap,clav]
HAX=np.array([.097,-.282,0]);HAX/=np.linalg.norm(HAX);SHO=np.array([.165,.525,-.03])
ELB=np.array([.255,.243,-.025]);AX=np.cross(HAX,[0,0,1.]);AX/=np.linalg.norm(AX)
DN=2.5;SIG=3e5;KAP=2e6;MU_M=1.5e4;MU_T=1e6;ET=2e8;S0=1.15;PEN=.18;VERB='-v' in sys.argv
SL=1.   # fibres go slack below this stretch
if NAME=='triceps': S0,SL,MU_M=.8,1.25,5e3   # drawn with a straight elbow, where it is at its shortest: 2 cm leverage and 10 cm fibres put 120 degrees about 40% longer
def grid(meshes,r,pad=8):
    P=np.concatenate([m[0] for m in meshes]);lo=P.min(0)-pad*r;n=np.ceil((P.max(0)+pad*r-lo)/r).astype(int);occ=np.zeros(n,bool)
    for vv,ff in meshes:   # winding along x, per solid, so overlapping surfaces count as filled
        m=trimesh.Trimesh(vv,ff);yz=np.stack(np.meshgrid(np.arange(n[1]),np.arange(n[2]),indexing='ij'),-1).reshape(-1,2)
        o=np.c_[np.full(len(yz),lo[0]-r),lo[1]+yz[:,0]*r+1e-7,lo[2]+yz[:,1]*r+1.3e-7]
        loc,ri,ti=m.ray.intersects_location(o,np.tile([1.,0,0],(len(o),1)),multiple_hits=True)
        w=np.zeros(np.r_[n[0]+1,n[1],n[2]],int);ix=np.clip(np.ceil((loc[:,0]-lo[0])/r).astype(int),0,n[0])
        np.add.at(w,(ix,yz[ri,0],yz[ri,1]),-np.sign(m.face_normals[ti,0]).astype(int));occ|=np.cumsum(w,0)[:-1]>0
    return occ,lo
def grid_sdf(ms,R=.001):
    occ,lo=grid(ms,R,14);return gaussian_filter((distance_transform_edt(~occ)-distance_transform_edt(occ))*R,1.),lo
def hollow(occ,lo,r):   # the model's shoulder muscle runs straight through the ball of the joint: empty that, leaving 6 mm for the small muscles that wrap the ball
    i=np.argwhere(occ);q=lo+i*r;hs,hl=grid_sdf([hum]);bs,bl=grid_sdf([scap,get(337)]);at=lambda d,l:map_coordinates(d,((q-l)/.001).T,order=1,mode='nearest');cut=(at(hs,hl)<np.where(q[:,1]>.495,.006,.0015))|(at(bs,bl)<0);occ[tuple(i[cut].T)]=False
def mesh(h,r=.001):
    occ,lo=grid(HEADS,r)
    if NAME=='deltoid': hollow(occ,lo,r)
    if SPLIT:   # neighbours overlap by up to 17 mm in the model: each shared spot goes to the muscle it is nearer the middle of, measured against how thick that muscle is there, so thin tendons survive
        from scipy.ndimage import binary_opening,label,maximum_filter
        bs,bl=grid_sdf([hum,scap,get(337)]);i=np.argwhere(occ);q=lo+i*r;occ[tuple(i[(map_coordinates(bs,((q-bl)/.001).T,order=1,mode='nearest')<0)&(q[:,1]>.265)&(q[:,1]<.5)].T)]=False   # and nothing runs through the shaft of the bone. Near the joints the model's thin tendons do, and cutting there would sever them
        deep=lambda o:(lambda d:d/(maximum_filter(d,21)+1))(distance_transform_edt(o));mine=deep(occ);was=occ.copy()
        for n in PART:
            if n==NAME: continue
            o,ol=grid([get(q) for q in PART[n]],r)
            if n=='deltoid': hollow(o,ol,r)
            d=deep(o);i=np.argwhere(occ);q=map_coordinates(d,((lo+i*r-ol)/r).T,order=1);mine_=mine[tuple(i.T)];occ[tuple(i[q>mine_].T)]=False
        occ=binary_opening(occ,iterations=2)|(occ&(distance_transform_edt(occ|~was)>4));lb,k=label(occ);occ=lb==1+np.argmax(np.bincount(lb.ravel())[1:])
    vv,ff,_,_=marching_cubes(gaussian_filter(occ.astype(float),1.8 if SPLIT or NAME in ('triceps','deltoid') else .8),.4,spacing=(r,)*3)
    m=trimesh.Trimesh(vv+lo,ff);m=max(m.split(only_watertight=False),key=lambda q:len(q.vertices));trimesh.smoothing.filter_taubin(m,iterations=10)
    raw=m;best=(0,)   # even triangles: grooves otherwise leave slivers that stop the solver. Now and then a size gives a surface that crosses itself, so try the next
    even=SPLIT or NAME in ('triceps','deltoid')
    for more,k in [(j,k) for j in (1,8) for k in (500,460,540,420,600)] if even else [(1,0)]:
        m=raw.simplify_quadric_decimation(face_count=int(raw.area/(.433*h*h))*more)
        v,f=np.asarray(m.vertices),np.asarray(m.faces)
        if even:
            import pymeshlab as pm;q=pm.MeshSet();q.add_mesh(pm.Mesh(v*1e3,f));q.meshing_isotropic_explicit_remeshing(iterations=12,targetlen=pm.PureValue(h*k),featuredeg=60);q.meshing_repair_non_manifold_edges();w=q.current_mesh();v,f=w.vertex_matrix()/1e3,w.face_matrix();c=max(trimesh.Trimesh(v,f).split(only_watertight=False),key=lambda q:len(q.vertices));v,f=np.asarray(c.vertices),np.asarray(c.faces)
        t=tetgen.TetGen(v,f.astype(np.int32))
        try: r=t.tetrahedralize(order=1,mindihedral=12,minratio=1.4,maxvolume=h**3/6*(.5 if even else 1));
        except RuntimeError as e: continue
        X,T=np.asarray(r[0]),np.asarray(r[1]);p=X[T];e=((p[:,[0,0,0,1,1,2]]-p[:,[1,2,3,2,3,3]])**2).sum(2).mean(1);w=(6*np.sqrt(2)*np.abs(grads(X,T)[1])/e**1.5).min()
        if w>best[0]: best=(w,X,T)
        if w>.03 or not even: break
    return best[1:]
def grads(X,T):
    D=np.stack([X[T[:,i]]-X[T[:,0]] for i in(1,2,3)],2);V=np.linalg.det(D)/6;G=np.linalg.inv(D);return np.concatenate([-G.sum(1,keepdims=True),G],1),V
H=globals().get('H',.009);SPLIT=globals().get('SPLIT')
import os;mf=f'data/split_{NAME}.npz' if SPLIT else next((q for q in (f'mesh_{NAME}.npz',f'data/mesh_{NAME}.npz') if os.path.exists(q)),'')   # a saved mesh, so every computer works on the same points
if os.path.exists(mf): X,T=[np.load(mf)[k] for k in 'XT']
else: X,T=mesh(H)
g,vol=grads(X,T);b=vol<0;T[b]=T[b][:,[0,2,1,3]];g,vol=grads(X,T);N,M=len(X),len(T)
if NAME=='biceps': top=X[:,1]>.533;bot=X[:,1]<.2
elif NAME=='triceps':   # long head from the shoulder blade, the other two off the back of the upper arm bone; all end on the point of the elbow
    dist=lambda q,ms:(lambda sd,l:map_coordinates(sd,((q-l)/.001).T,order=1,mode='nearest'))(*grid_sdf(ms))
    hd,ud=dist(X,[hum]),dist(X,[ulna]);long_=X[:,1]>.49;top=long_|((hd<.003)&(X[:,1]>.37));bot=(ud<.006)&(X[:,1]<.262)
elif NAME=='deltoid':   # from the collarbone and the shelf of the shoulder blade, over the joint, to the outside of the upper arm
    dist=lambda q,ms:(lambda sd,l:map_coordinates(sd,((q-l)/.001).T,order=1,mode='nearest'))(*grid_sdf(ms));ds_,dc_=dist(X,[scap]),dist(X,[clav]);top=np.minimum(ds_,dc_)<.005;bot=X[:,1]<.425
else:   # grows off the front of the lower half of the upper arm bone, ends on the forearm just past the elbow
    hs,hl=grid_sdf([hum]);hd=map_coordinates(hs,((X-hl)/.001).T,order=1,mode='nearest');top=(hd<.003)&(X[:,1]>.31);bot=X[:,1]<.23
fix=top|bot;bone=np.where(bot,0 if NAME=='deltoid' else 1,np.where(top,2 if NAME=='biceps' else 0,0))   # which bone each fixed point rides on: 0 upper arm, 1 forearm, 2 shoulder blade, 3 collarbone
if NAME=='triceps': bone[top&long_]=2
if NAME=='deltoid': bone[top]=np.where(ds_<dc_,2,3)[top]
print('attached',top.sum(),bot.sum());assert bot.sum()>3 and top.sum()>5,(X[:,1].min(),X[:,1].max())
c=X[T].mean(1);back=np.zeros(M);ss=lambda t:np.clip(t,0,1)**2*(3-2*np.clip(t,0,1))
if NAME=='triceps':   # its tendon spreads up the back of the muscle as a flat sheet, and the fibres run slantwise from the bone to it
    own,ol=grid_sdf(HEADS);at=lambda q:map_coordinates(own,((q-ol)/.001).T,order=1,mode='nearest');nz=lambda q:(at(q+[0,0,.002])-at(q-[0,0,.002]))/.004
    back=ss((.006+at(c))/.003)*ss((-nz(c)-.35)/.3)*ss((.40-c[:,1])/.08)*ss((__import__('scipy.spatial',fromlist=['x']).cKDTree(X[top]).query(c)[0]-.012)/.01);back[back<.1]=0   # clear of where the fibres start, or it ties the elbow to the bone
I=np.repeat(T,4,1).ravel();J_=np.tile(T,(1,4)).ravel()
L=sp.csr_matrix((np.einsum('eia,eja,e->eij',g,g,vol).ravel(),(I,J_)),(N,N));phi=np.where(bot,1.,0);phi[~fix]=sl.spsolve(L[~fix][:,~fix],-L[~fix][:,fix]@phi[fix])   # phi: how far along from start to end, used to guess the next shape
way=lambda q:(lambda d:(lambda n_:(np.where(n_>1e-3,d/np.maximum(n_,1e-3),HAX),n_))(np.linalg.norm(d,axis=1,keepdims=True)))(np.einsum('eia,ei->ea',g,q[T]));a,nn_=way(phi)
if NAME=='triceps':   # straight for the elbow, leaning about 10 degrees back to the sheet as scans show. Following the flow instead leaves the bone at a right angle, which ties the sheet to it
    to=X[bot].mean(0)-c;far=np.linalg.norm(to,axis=1,keepdims=True);a=to/far+PEN*np.array([0,0,-1.])*ss((far-.03)/.05);a=np.where(far>.03,a,HAX)
a=a*(1-back[:,None])+HAX*back[:,None];a/=np.linalg.norm(a,axis=1,keepdims=True)
dens=nn_[:,0];ref=np.median(dens[(c[:,1]>.3)&(c[:,1]<.43)]);ends=np.maximum(ss((c[:,1]-.44)/.03) if NAME=='biceps' else 0,ss((.30-c[:,1])/.03));ten=np.where(dens<=1e-3,1,ends*ss((dens/ref-DN)/DN));mus=ten<.05  # tendon is where the muscle narrows and the pull is concentrated

# the lower tendon carries on up inside the belly as a thin upright sheet that the deep fibres pull on
SW,ST,SF_=[float(q) for q in __import__('os').environ.get('SHEET','.012,.36,.6').split(',')]
sd=np.cross(HAX,[0,0,1.]);tc=X[(X[:,1]>.215)&(X[:,1]<.245)];lat=(c-SHO)@sd;lat0=np.median((tc-SHO)@sd)
sheet=SF_*np.exp(-((lat-lat0)/SW)**2)*ss((ST-c[:,1])/.06);ten=np.maximum(ten,sheet) if NAME=='biceps' else np.where(bot[T].any(1),1,.6*back*(~top[T].any(1))) if NAME=='triceps' else np.maximum(np.where(np.isin(np.arange(M),np.where(bot[T].any(1))[0]),1,ends*ss((dens/ref-DN)/DN)*(dens>1e-3)),.3*(top[T].sum(1)>=1));mus=ten<.05
if NAME=='deltoid': ten=ss((.022-__import__('scipy.spatial',fromlist=['x']).cKDTree(X[bot]).query(c)[0])/.012);mus=ten<.05
mu=(1-ten)*MU_M+ten*MU_T*(np.where(bot[T].any(1),1,.05) if NAME=='triceps' else 1);Vn=np.bincount(T.ravel(),np.repeat(vol,4),N)
print(f'{N} points, {M} tets, volume {vol.sum()*1e6:.0f} cm3, ends {top.sum()}/{bot.sum()}',flush=True)
R=.001
def set_obs(*nb):
    global sdf,dg,lo
    sdf,lo=grid_sdf([*BONES,*nb],R);dg=np.stack(np.gradient(sdf,R),0)
set_obs(*NB)
ob=lambda x:map_coordinates(sdf,((x-lo)/R).T,order=1,mode='nearest');obg=lambda x:np.stack([map_coordinates(d,((x-lo)/R).T,order=1,mode='nearest') for d in dg],1)
off=np.minimum(ob(X),0);surf=np.zeros(N,bool);s4=np.concatenate([T[:,[0,2,1]],T[:,[0,1,3]],T[:,[0,3,2]],T[:,[1,2,3]]])
_,i,n=np.unique(np.sort(s4,1),axis=0,return_index=True,return_counts=True);SF=s4[i[n==1]];surf[SF]=True
ka=np.zeros(N);np.add.at(ka,SF,trimesh.Trimesh(X,SF,process=False).area_faces[:,None]/3);kc=ka*5e8*(~fix)  # 2e8 Pa per metre
E3=np.zeros((3,3,3));E3[0,1,2]=E3[1,2,0]=E3[2,0,1]=1;E3[0,2,1]=E3[2,1,0]=E3[1,0,2]=-1
DC=np.einsum('ikm,jln->ijkln m'.replace(' ',''),E3,E3)   # d cof_ij / dF_kl = eps_ikm eps_jln F_mn
dof=(T[:,:,None]*3+np.arange(3)).reshape(M,12);RI=np.repeat(dof,12,1).ravel();CI=np.tile(dof,(1,12)).ravel()
free=np.repeat(~fix,3)
def pieces(x,act,hess):
    F=np.einsum('eia,eib->eab',x[T],g);J=np.linalg.det(F)
    if J.min()<=.02: return (np.inf,)*3
    vn=np.bincount(T.ravel(),np.repeat(J*vol,4),N)/Vn;p=KAP*(vn-1);Ic=(F*F).sum((1,2));fa=np.einsum('eab,eb->ea',F,a);l=np.linalg.norm(fa,axis=1);d=np.maximum(l-1,0);dm=np.maximum(l-SL,0);ke=.03*KAP
    ex=np.exp(np.minimum(5*dm,8));u=(l*S0-1)/.45;lo_=u<0;fa_=np.where(lo_,np.exp(-u*u),1.);Fa=np.where(lo_,.45*np.sqrt(np.pi)/2*erf(u)/S0,l-1/S0);psi=(1-ten)*(act*SIG*Fa+3e4*((ex-1)/5-dm))+ten*ET*d*d/2;s=(1-ten)*(act*SIG*fa_+3e4*(ex-1))+ten*ET*d
    gap=np.minimum(ob(x)-off,0)
    En=(vol*(mu/2*(J**(-2/3)*Ic-3)+ke/2*np.log(J)**2+psi)).sum()+(KAP/8*Vn*(vn-1)**2).sum()*1+(kc*gap**2/2).sum()
    C=np.linalg.inv(F).transpose(0,2,1)*J[:,None,None];k=mu*J**(-2/3);lj=np.log(J);pe=p[T].sum(1)/4+ke*lj/J
    P=k[:,None,None]*(F-(Ic/3/J)[:,None,None]*C)+pe[:,None,None]*C+(s/l)[:,None,None]*np.einsum('ea,eb->eab',fa,a)
    G=np.zeros((N,3));np.add.at(G,T,np.einsum('eab,eib,e->eia',P,g,vol));nn=obg(x);G+=(kc*gap)[:,None]*nn
    if not hess: return En,G,None
    c9=C.reshape(M,9);f9=F.reshape(M,9);dC=np.einsum('ijklnm,emn->eijkl',DC,F).reshape(M,9,9);O=lambda p,q:p[:,:,None]*q[:,None,:]
    h=k[:,None,None]*(np.eye(9)-2/3*(O(f9,c9)+O(c9,f9))/J[:,None,None]+(5/9*Ic/J**2)[:,None,None]*O(c9,c9))+(pe-k*Ic/3/J)[:,None,None]*dC+(ke*(1-lj)/J**2)[:,None,None]*O(c9,c9)
    nh=fa/l[:,None];ds=(1-ten)*(3e4*5*ex*(dm>0)+act*SIG*np.where(lo_,-2*u*fa_*S0/.45,0))+ten*ET*(d>0);q=ds[:,None,None]*O(nh,nh)+(s/l)[:,None,None]*(np.eye(3)-O(nh,nh))
    h+=np.einsum('eac,eb,ed->eabcd',q,a,a).reshape(M,9,9);w,Q=np.linalg.eigh(h);h=np.einsum('eij,ej,ekj->eik',Q,np.maximum(w,1.),Q).reshape(M,3,3,3,3)
    Ke=np.einsum('eabcd,eib,ejd,e->eiajc',h,g,g,vol).reshape(M,12,12);K=sp.csr_matrix((Ke.ravel(),(RI,CI)),(3*N,3*N))
    B=np.einsum('eab,eib,e->eia',C,g,vol);B=sp.csr_matrix((np.tile(B.reshape(M,1,12),(1,4,1)).ravel(),(np.repeat(T,12,1).ravel(),np.tile(dof,(1,4)).ravel())),(N,3*N))
    K=K+B.T@sp.diags(KAP/4/Vn)@B
    ci=np.where(gap<0)[0];K=K+sp.csr_matrix(((kc[ci,None,None]*nn[ci][:,:,None]*nn[ci][:,None,:]).ravel(),((ci[:,None,None]*3+np.arange(3)[None,:,None]+0*np.arange(3)).ravel(),(ci[:,None,None]*3+np.arange(3)[None,None,:]+0*np.arange(3)[:,None]).ravel())),(3*N,3*N))
    return En,G,K
def rot(th):
    k=AX;C=np.array([[0,-k[2],k[1]],[k[2],0,-k[0]],[-k[1],k[0],0]]);return np.eye(3)+np.sin(th)*C+(1-np.cos(th))*C@C
if (rot(.5)@np.array([0,-.2,0]))[2]<0: AX=-AX
flen=lambda x:np.average(np.linalg.norm(np.einsum('eia,eib,eb->ea',x[T],g,a),axis=1)[mus],weights=vol[mus])
def newton(x,act,tol=3e-4,maxit=60):
    best=[]
    for it in range(maxit):
        E0,G,K=pieces(x,act,True);r=np.linalg.norm(G[~fix],axis=1).sum()/max(np.linalg.norm(G[fix],axis=1).sum(),1)
        if VERB: print('   ',it,f'{r:.5f}',flush=True)
        best.append(E0)
        if r<tol or (len(best)>6 and best[-6]-E0<1e-7*abs(E0)): break
        dx=np.zeros(3*N);dx[free]=pypardiso.spsolve(K[free][:,free].tocsr(),-G.ravel()[free]);dx=dx.reshape(N,3);t=min(1,.01/np.abs(dx).max());sl_=(G*dx).sum()
        while pieces(x+t*dx,act,False)[0]>E0+1e-4*t*sl_+1e-12*abs(E0) and t>1e-6: t/=2
        if t<=1e-6: break
        x=x+t*dx
    return x,G,r,it
def section(x,q):
    cut=trimesh.Trimesh(x,SF,process=False).section(HAX,SHO+HAX*.3*q)
    if cut is None: return 0,0,0,-1
    side=np.cross(HAX,[0,0,1.]);A=0;P=np.concatenate(cut.discrete)
    for d in cut.discrete: u,w=(d-SHO)@side,d[:,2];A+=abs(np.sum(u*np.roll(w,-1)-w*np.roll(u,-1)))/2
    return A*1e4,np.ptp(P[:,2])*1e3,np.ptp((P-SHO)@side)*1e3,P[:,2].max()*1e3
QS=np.arange(.2,.85,.05)
def report(tag,x,G=None,r=0,th=0):
    S=[section(x,q) for q in QS];_,V=grads(x,T);i=int(np.argmax([s[0] for s in S]));d=dict(area=S[i][0],peak=QS[i],thick=max(s[1] for s in S),width=max(s[2] for s in S),front=max(s[3] for s in S),vol=V.sum()*1e6,fibre=flen(x),resid=r)
    if G is not None:
        F=G[bot].sum(0);n=np.linalg.norm(F);d.update(force=n,arm=100*np.cross(x[bot]-ELB,G[bot]).sum(0)@AX/max(n,1e-9))
    print(tag,json.dumps({k:round(float(q),3) for k,q in d.items()}),flush=True);return d

def go(x,th,act,**k):
    x=x.copy();x[bot]=(X[bot]-ELB)@rot(np.radians(th)).T+ELB;return newton(x,act,**k)
fl=lambda x:np.exp(-(max(flen(x)*S0-1,0)/.45)**2)   # over-stretched fibres: average, short ones: each on its own
def advance(x,th,new):
    while th<new-1e-9:
        stp=new-th
        while True:
            y=(x-ELB)@rot(np.radians(stp)).T+ELB;tr=np.where(bot[:,None],y,x+phi[:,None]**8*(y-x))
            if stp<.05 or pieces(tr,.01,False)[0]<np.inf: break
            stp/=2
        x,G,r,it=go(tr,th+stp,.03*fl(x));th+=stp
    return x,G,r
