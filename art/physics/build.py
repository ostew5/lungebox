"""Gives the muscles of a packed set the build of a given person: python build.py set.npz bodies.json male|female out.npz [millimetres of fat, default by sex]
bodies.json is what art/bodies/src/s11_dump.js writes. The solid meshes are bent smoothly, not remeshed, so any number of builds come from one set.
Limbs only so far: along each limb and all the way round it, muscle is thickened or thinned about its bone until muscle, fat and skin reach the person's surface.
The trunk's muscles stay as they are; bones and limb lengths come from size.py, run first."""
import sys,os,json,numpy as np
from scipy.ndimage import gaussian_filter,gaussian_filter1d
from body import Body,marks,group
SEG={'uarm':('uarmL','foreL',.30,1.),'fore':('foreL','handL',0.,1.),'thigh':('thighL','shinL',.25,1.),'shin':('shinL','footL',0.,1.)}   # the person's joints, and the stretch of the limb whose girth can be read clear of the trunk
FAT={'male':dict(uarm=4.,fore=3.,thigh=6.,shin=4.),'female':dict(uarm=8.,fore=4.5,thigh=12.,shin=7.)}   # skin and fat in mm for a trained person: rough figures, to be replaced by measured ones
NT,NA=25,48
def rays(P,F,A,C,front,far):
    """How far out a surface lies from the line A to C, by share of the way along and angle round it."""
    ax=(C-A)/np.linalg.norm(C-A);e1=front-ax*(front@ax);e1/=np.linalg.norm(e1);e2=np.cross(ax,e1);t=np.linspace(0,1,NT);w=np.linspace(0,2*np.pi,NA,endpoint=False);import trimesh
    o=np.repeat(A+t[:,None]*(C-A),NA,0);d=np.tile(np.cos(w)[:,None]*e1+np.sin(w)[:,None]*e2,(NT,1));m=trimesh.Trimesh(P,F,process=False);R=np.full(NT*NA,np.nan)
    loc,i,_=m.ray.intersects_location(o,d,multiple_hits=True);r=np.linalg.norm(loc-o[i],axis=1);ok=(r<far)&(r>.004);np.fmin.at(R,i[ok],r[ok]);return R.reshape(NT,NA)
def shell(X,A,C,front,far,wrap=True):
    """The same for a cloud of points: at each height, the tight wrapping round them (as skin and fascia lie), or just the furthest point in each patch."""
    from scipy.spatial import ConvexHull
    t,w,r=polar(X,A,C,front)[:3];R=np.full((NT,NA),np.nan);k=(t>-.05)&(t<1.05)&(r<far);t,w,r=t[k],w[k],r[k]
    if not wrap: np.fmax.at(R,(np.clip(np.rint(t*(NT-1)).astype(int),0,NT-1),np.rint(w/2/np.pi*NA).astype(int)%NA),r);return R
    for n in range(NT):
        m=np.abs(t*(NT-1)-n)<.3;q=np.c_[r[m]*np.cos(w[m]),r[m]*np.sin(w[m])]
        if len(q)<20: continue
        e=ConvexHull(q).equations;d=np.stack([np.cos(np.linspace(0,2*np.pi,NA,endpoint=False)),np.sin(np.linspace(0,2*np.pi,NA,endpoint=False))]);c=e[:,:2]@d;R[n]=np.where(c>1e-9,-e[:,2:]/np.maximum(c,1e-9),np.inf).min(0) if (e[:,2]<0).all() else np.nan
    return R
def polar(X,A,C,front):
    L=np.linalg.norm(C-A);ax=(C-A)/L;e1=front-ax*(front@ax);e1/=np.linalg.norm(e1);e2=np.cross(ax,e1);q=X-A;a,b=q@e1,q@e2;return q@ax/L,np.arctan2(b,a)%(2*np.pi),np.hypot(a,b),(ax,e1,e2)
def patch(R,lo,hi):   # fill what couldn't be read from its neighbours, and smooth
    t=np.linspace(0,1,NT);R=R.copy();R[(t<lo)|(t>hi)]=np.nan;W=np.isfinite(R).astype(float);V=np.where(W>0,R,0);g=lambda q:gaussian_filter(q,(1.6,1.6),mode=('nearest','wrap'));a,b=g(V),g(W);k=2
    while (b<.05).any() and k<40: a2,b2=(gaussian_filter(q,(k,k/2),mode=('nearest','wrap')) for q in (V,W));m=b<.05;a[m],b[m]=a2[m],b2[m];k*=2
    return a/np.maximum(b,1e-9)
def main(src,bodies,who,out,fat=None):
    z=np.load(src);D=json.load(open(bodies));bi={b:i for i,b in enumerate(D['bones'])};P=np.array(D['bodies'][who]['P']).reshape(-1,3);J=np.array(D['bodies'][who]['J']).reshape(-1,3);F=np.array(D['index']).reshape(-1,3)
    BN=[str(b) for b in z['bones']];G=np.array([group(b) for b in BN]);bv=[z[f'bv{i}'].astype(float) for i in range(len(BN))];B=Body.__new__(Body);B.joints(z,G);j=B.J;ELB=marks(z);h=bv[BN.index('right humerus')];sh=h[h[:,1]>h[:,1].max()-.04].mean(0)
    ours={'uarm':(sh,ELB),'fore':(ELB,j['wrist']),'thigh':(j['hip'],j['knee']),'shin':(j['knee'],j['ankle'])};on={'uarm':{0,1,2},'fore':{0,1,8},'thigh':{4,5,6},'shin':{5,6,7,9}};own={'uarm':{0},'fore':{1},'thigh':{5},'shin':{6}}
    tall=np.ptp(np.concatenate(bv)[:,1])/(np.ptp(P[:,1])-.012);N=len(z['names']);X=[z[f'X{i}'].astype(float) for i in range(N)];new=[x.copy() for x in X];move=[np.zeros_like(x) for x in X];print('our skeleton against the person',round(tall,3))
    holds=[set(G[z[f'on{i}'][(z[f'end{i}']>0)&(z[f'on{i}']>=0)]].tolist()) for i in range(N)];fz=np.array([0,0,1.]);trunk=lambda s,i:s=='uarm' and (4 in holds[i] or any(k in str(z['names'][i]) for k in ('Teres','spinatus','Subscap')))   # muscles of the chest, back and shoulder blade only reach the arm with their tendons
    X0=[x.copy() for x in X]
    for go in range(3):   # a few rounds, since thickening one muscle changes the wrapping round all
        for s,(a,b,lo,hi) in SEG.items():
            A,C=J[bi[a]],J[bi[b]];U,V=ours[s];front=fz if s!='fore' else np.cross(V-U,[1.,0,0]);f2=fz if s!='fore' else np.cross(C-A,[1.,0,0])
            mine=[i for i in range(N) if holds[i]&own[s] and holds[i]<=on[s] and not trunk(s,i)];cloud=np.concatenate([X[i] for i in mine]+[bv[q] for q in range(len(BN)) if G[q] in own[s]]);skin=patch(rays(P,F,A,C,f2,.17),lo,hi)*tall
            bone=patch(shell(np.concatenate([bv[q] for q in range(len(BN)) if G[q] in own[s]]),U,V,front,.08,False),0,1);flesh=patch(shell(cloud,U,V,front,.13),lo,hi);f=(FAT[who][s] if fat is None else float(fat))/1e3
            a_=np.linspace(0,2*np.pi,NA,endpoint=False);girth=lambda R:(lambda q:np.linalg.norm(q-np.roll(q,-1,1),axis=2).sum(1)*100)(np.stack([R*np.cos(a_),R*np.sin(a_)],2))
            S=np.clip((girth(skin)-2*np.pi*f*100-girth(bone))/np.maximum(girth(flesh)-girth(bone),1),.85,2.1);S=np.tile(gaussian_filter1d(S,2.,mode='nearest')[:,None],(1,NA))   # nearly the same all the way round: following the surface side by side starved some muscles to feed others
            if s=='thigh': side=patch(np.clip((skin-f-bone)/np.maximum(flesh-bone,.008),.5,2.5),lo,hi);S=S*np.clip((side/side.mean(1,keepdims=True))**.35,.85,1.12)   # but the thigh leans on it, or its outer side swells well past the person's
            k=slice(2,NT,4);go or print(s,len(mine),'muscles; girth at',(np.linspace(0,1,NT)[k]*100).round().astype(int).tolist(),'% person',girth(skin)[k].round(1).tolist(),'muscle was',girth(flesh)[k].round(1).tolist(),'scale',S.mean(1)[k].round(2).tolist())
            for i in range(N):
                if not (holds[i]&own[s]) or trunk(s,i): continue
                t,w,r,(ax,e1,e2)=polar(X[i],U,V,front);u,y=np.clip(t,0,1)*(NT-1),w/2/np.pi*NA;i0,j0=np.minimum(u.astype(int),NT-2),y.astype(int);p,q=u-i0,y-j0;at=lambda M:(M[i0,j0%NA]*(1-q)+M[i0,(j0+1)%NA]*q)*(1-p)+(M[i0+1,j0%NA]*(1-q)+M[i0+1,(j0+1)%NA]*q)*p
                fade=np.clip((t+(.05 if s in ('thigh','uarm') else .25))/.35,0,1)*np.clip(((1.05 if s=='shin' else 1.15)-t)/.3,0,1);fade=fade*fade*(3-2*fade);rb=at(bone);dr=np.maximum(r-rb,0)*(at(S)-1)*fade;dr=np.where(r>.13,dr*np.clip((.17-r)/.04,0,1),dr);d=np.cos(w)[:,None]*e1+np.sin(w)[:,None]*e2;move[i]+=dr[:,None]*d
        X=[x+q for x,q in zip(X,move)];move=[np.zeros_like(x) for x in X]
    o={k:z[k] for k in z.files};bad=[]
    for i in range(N):
        T=z[f'T{i}'];v=lambda x:np.linalg.det(np.stack([x[T[:,k]]-x[T[:,0]] for k in (1,2,3)],2));m=1.;v0=v(X0[i])
        J_=v(X[i])/v0
        if J_.min()<.25: bad.append((str(z['names'][i]),round(float(J_.min()),2)))
        x=X[i];E=np.stack([X0[i][T[:,k]]-X0[i][T[:,0]] for k in (1,2,3)],2);E2=np.stack([x[T[:,k]]-x[T[:,0]] for k in (1,2,3)],2);a=np.einsum('eab,eb->ea',E2@np.linalg.inv(E),z[f'fib{i}']);o[f'fib{i}']=(a/np.linalg.norm(a,axis=1,keepdims=True)).astype(z[f'fib{i}'].dtype);o[f'X{i}']=x.astype(z[f'X{i}'].dtype)
        if np.abs(x-X0[i]).max()>1e-4: new[i]=(v(x).sum()/v0.sum())
        else: new[i]=1.
    ch=sorted(((round(float(q),2),str(z['names'][i])) for i,q in enumerate(new)));print('volume against before, least',ch[:5],'most',ch[-6:]);print('badly bent pieces',bad);np.savez_compressed(out,**o)
    for s,(a,b,lo,hi) in SEG.items():
        U,V=ours[s];front=fz if s!='fore' else np.cross(V-U,[1.,0,0]);mine=[i for i in range(N) if holds[i]&own[s] and holds[i]<=on[s] and not trunk(s,i)];R=patch(shell(np.concatenate([o[f'X{i}'].astype(float) for i in mine]+[bv[q] for q in range(len(BN)) if G[q] in own[s]]),U,V,front,.13),lo,hi);print(s,'muscle now',girth(R)[k].round(1).tolist())
def bulk(z,much):
    """A made-up person's muscles: much = how many times as thick, by part (uarm, fore, thigh, shin, trunk). Changes the set in place and returns the pieces it bent badly."""
    BN=[str(b) for b in z['bones']];G=np.array([group(b) for b in BN]);bv=[z[f'bv{i}'].astype(float) for i in range(len(BN))];B=Body.__new__(Body);B.joints(z,G);j=B.J;E=marks(z);import shoulder;N=len(z['names']);fz=np.array([0,0,1.]);lo,hi=j['back'][5],j['nape'][0]
    line=dict(uarm=(shoulder.GH,E),fore=(E,j['wrist']),thigh=(j['hip'],j['knee']),shin=(j['knee'],j['ankle']),trunk=(np.r_[0,lo[1:]],np.r_[0,hi[1:]]));own=dict(uarm={0},fore={1},thigh={5},shin={6},trunk={4});bad=[]
    holds=[set(G[z[f'on{i}'][(z[f'end{i}']>0)&(z[f'on{i}']>=0)]].tolist()) for i in range(N)];chest=[bool(4 in h or 2 in h and not h&{1} and not 'deltoid' in str(z['names'][i])) and not h&{5,6,7} for i,h in enumerate(holds)]
    for i in range(N):
        X=z[f'X{i}'].astype(float);move=np.zeros_like(X)
        for s,k in much.items():
            if chest[i]!=(s=='trunk') or s!='trunk' and not holds[i]&own[s]: continue
            U,V=line[s];front=fz if s!='fore' else np.cross(V-U,[1.,0,0]);far=.2 if s=='trunk' else .13;bone=patch(shell(np.concatenate([bv[q] for q in range(len(BN)) if G[q] in own[s]]),U,V,front,.2 if s=='trunk' else .08,False),0,1)
            t,w,r,(ax,e1,e2)=polar(X,U,V,front);u,y=np.clip(t,0,1)*(NT-1),w/2/np.pi*NA;a,b=np.minimum(u.astype(int),NT-2),y.astype(int);p,q=u-a,y-b;rb=(bone[a,b%NA]*(1-q)+bone[a,(b+1)%NA]*q)*(1-p)+(bone[a+1,b%NA]*(1-q)+bone[a+1,(b+1)%NA]*q)*p
            f=np.clip((t+.25)/.35,0,1)*np.clip((1.15-t)/.3,0,1);f=f*f*(3-2*f)*np.clip((far+.04-r)/.04,0,1);move+=(np.maximum(r-rb,0)*(k-1)*f)[:,None]*(np.cos(w)[:,None]*e1+np.sin(w)[:,None]*e2)
        Y=X+move;T=z[f'T{i}'];E1,E2=(np.stack([x[T[:,c]]-x[T[:,0]] for c in (1,2,3)],2) for x in (X,Y));F=E2@np.linalg.inv(E1);D=np.linalg.det(F);a=np.einsum('eab,eb->ea',F,z[f'fib{i}']);z[f'fib{i}']=(a/np.linalg.norm(a,axis=1,keepdims=True)).astype(np.float32);z[f'X{i}']=Y.astype(np.float32)
        if D.min()<.25: bad.append((str(z['names'][i]),round(float(D.min()),2)))
    return bad
if __name__=='__main__': main(*sys.argv[1:6])
