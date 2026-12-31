"""Draws the app icon: a bar loaded with one plate a side for each overall rank, Iron to Diamond, in every look and in each rank's own metal.

    pip install numpy scipy pillow && python3 art/icon/make.py

It writes connectors/android/icons/full and /pill (the same art, higher up, with room for the Dev or Beta pill under it), and connectors/web/icon.webp. build.py puts them in the apps.
mono_ is for Android's themed icons.
The colouring is the GLSL of LOOKS in ui/looks.js and of the rank materials there, moved to numpy: if a look changes, change it here too."""
import os, pathlib
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt as edt, gaussian_filter as gf, map_coordinates, zoom
from scipy.spatial import cKDTree
W = 648   # the part of an icon a phone shows, 72 of its 108 units
OUT = pathlib.Path(__file__).resolve().parents[2] / 'connectors/android/icons'
RANKS = ['Iron', 'Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond']
yy, xx = np.mgrid[0:W, 0:W] / W * 2 - 1; yy = -yy

# ---------- small helpers, named as in GLSL where they match ----------
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
nrm=lambda a:a/np.linalg.norm(a,axis=-1,keepdims=True)
V=lambda *a:np.array(a,float)
X=lambda a:a[...,None]
rng=np.random.default_rng(4)
def noise(f,fy=None):
    fy=fy or f; g=rng.random((int(fy)+3,int(f)+3)); z=zoom(g,(W/fy,W/f),order=1)[:W,:W]; return z
def fb(f): return .5*noise(f)+.3*noise(f*2)+.2*noise(f*4)
def smin(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1); return b+(a-b)*h-k*h*(1-h)
def smax(a,b,k): return -smin(-a,-b,k)
def room(r,s): 
    d=lambda *a:(r*nrm(V(*a))).sum(-1)
    return .16+.62*ss(-.2-s,.65+s,r[...,1])+1.1*ss(.86-s*.5,.93,d(-.55,.65,.55))+.55*ss(.84-s*.5,.94,d(.85,.1,.5))+.25*(1-ss(-.95,-.5,r[...,1]))
mix=lambda a,b,t:a+(b-a)*(t[...,None] if np.ndim(t)else t)
def reflect(n): return 2*n[...,2:3]*n-V(0,0,1)
def nz(f,seed=1):
    g=np.random.default_rng(seed).random((90,90)); mc=map_coordinates
    return mc(g,[(yy*.5+1)*f%88,(xx*.5+1)*f%88],order=1)
fbm=lambda f,s=1:nz(f,s)*.54+nz(f*2.1,s+1)*.29+nz(f*4.3,s+2)*.17

# ---------- what a rank is made of, and each look ----------
def paint(rank,n):
    e1=lambda s,k=None:room(reflect(n if k is None else nrm(n+k)),s); X=lambda a:a[...,None]
    w=.5+.5*n[...,1]*.6+.2*n[...,2]; nh=np.clip((n*nrm(V(-.4,.8,1.3))).sum(-1),0,1); f=(1-n[...,2])**2
    if rank==0:
        r=fb(60);ru=ss(.55,.68,fb(9)); c=mix(V(.27,.27,.285),V(.42,.20,.10),ru*.7); return c*X(.35+1.25*w)*X(.62+.7*r)*1.3+X(nh**14*(1-ru)*.22)+X(f*.1)
    if rank==1:
        e=e1(.35); c=mix(V(.20,.10,.05),V(.70,.40,.21),ss(.1,1.2,e)); pt=ss(.45,.8,1-n[...,2])*ss(.35,.6,fb(14))*.6
        return mix(c*X(.45+.95*e),V(.13,.36,.30)*X(.5+w),pt)+V(1,.72,.42)*X(np.maximum(e-.95,0)**1.4*.55)
    if rank==2:
        br=noise(12,900)-.5; k=np.zeros(n.shape);k[...,1]=br*.12; e=e1(.28,k); return mix(V(.23,.25,.29),V(.86,.89,.94),ss(.08,1.15,e))*X(.5+.62*e)+X(br*.04)
    if rank==3:
        e=e1(.08); return mix(V(.42,.20,.03),V(1,.74,.24),ss(.05,.95,e))*X(.45+.85*e)+V(1,.88,.55)*X(np.maximum(e-.92,0)**1.4*.75)+V(.1,.05,0)
    if rank==4:
        r=reflect(n);e=room(r,0);z=ss(-.10,-.02,r[...,1])*(1-ss(0,.42,r[...,1]));e=mix(e[...,None],.05,z*.9)[...,0]
        return mix(V(.035,.045,.07),V(.90,.97,1),ss(.12,.95,e))*X(.5+.65*e)+V(.75,.9,1)*X(np.maximum(e-.85,0)**1.2*.8)+X(f)*V(.35,.5,.65)
    p=rng.random((230,2))*W; yy,xx=np.mgrid[0:W,0:W]; dd,ii=cKDTree(p).query(np.stack([xx,yy],-1).reshape(-1,2),k=2); k=rng.random((230,3))[ii[:,0]].reshape(W,W,3); gap=((dd[:,1]-dd[:,0])/W*30).reshape(W,W)
    nf=nrm(n*.72+(k-.5)*1.15); e=room(reflect(nf),.05); fa=nf[...,2]; tw=np.clip((nf*nrm(V(-.4,.8,1.8))).sum(-1),0,1)**22
    fire=.5+.5*np.cos(6.2832*(X(fa*2.2+k[...,0]*.6)+V(0,.33,.67)))
    return mix(V(.10,.24,.38),V(.8,.94,1),ss(.15,1.1,e))*X(.5+.6*e)+fire*V(.42,.40,.52)*X(.18+.5*(1-fa*fa)**2)+X(tw*.8)+X(1-ss(0,.10,gap))*V(.25,.35,.42)
def look(id,N,h):
    nv=N[...,2]; f=(1-nv)**2.2; w=np.clip((N*nrm(V(-.45,.75,.75))).sum(-1),0,1); nh=np.clip((N*nrm(V(-.4,.75,1.5))).sum(-1),0,1); shine=nh**60
    body=np.clip(h*1.5,0,1); rad=np.hypot(xx,yy); lv=np.clip(1.08-rad*1.15,.05,1)
    if id=='classic':
        c=mix(V(.42,.46,.54),V(.13,.50,.98),ss(.05,.55,lv)); return c*X(.30+.95*w)+X(shine*.75)+X(f)*V(.10,.28,.55)
    if id=='pop':
        cell=17; u=.7071*(xx+yy)*W/2/cell; v=.7071*(xx-yy)*W/2/cell; dt=np.hypot(u%1-.5,v%1-.5); k=np.clip(w*1.0+.02,0,1)
        pa=mix(V(1,.62,.70),V(1,.16,.30),lv); dk=mix(V(.70,.12,.42),V(.50,0,.30),lv); rr=.72*(1-ss(.15,.9,k)); q=mix(pa,dk,1-ss(-.06,.06,dt-rr)); return mix(q,V(1,1,1),ss(.975,.985,nh))
    if id=='lava':
        r=fbm(20); rk=V(.10,.095,.10)*X((.4+.9*r)*(.5+1.4*w))+X(shine*.2)+X(f)*V(.35,.16,.08); cr=np.abs(fbm(9,7)-.48); heat=np.clip(lv*.85+.22-cr*4.2*(1.15-lv*.75),0,1)
        m=mix(V(.25,.02,0),V(1,.22,.02),ss(.05,.45,heat)); m=mix(m,V(1,.72,.15),ss(.45,.8,heat)); m=mix(m,V(1,.97,.75),ss(.8,1,heat)); return mix(rk,m*X(.75+.35*nv),ss(.02,.22,heat))+X(f)*V(.5,.17,.02)
    if id=='thermal':
        t=.10+.20*nv*body+.08*w; m=ss(0,.3,lv); t=t*(1-m)+m*(.22+.70*lv*(.35+.65*nv)*(.6+.4*body)+.10*body); a=mix(V(.03,.02,.16),V(.32,.04,.55),ss(.05,.30,t)); a=mix(a,V(.88,.12,.42),ss(.30,.50,t)); a=mix(a,V(1,.52,.08),ss(.50,.68,t)); a=mix(a,V(1,.92,.30),ss(.68,.86,t)); a=mix(a,V(1,1,1),ss(.88,1,t)); return a*1.08+X(f)*V(.18,.10,.55)+X(shine*.25)
    y=(yy+h*.42)*15; g=ss(.45,.95,np.abs(y%1-.5)*2); fr=(1-nv)**2; q=V(.02,.17,.26)*X(.25+1.1*body*w)+V(.15,.8,1)*X(fr*1.15+g*.3*(.3+body)); hot=mix(V(.72,.20,.04),V(1,.52,.08),lv); ho=hot*X(.12+.95*body*(.35+.65*nv))+hot*X(g*.3)+V(1,.85,.5)*X(nv**3*body*lv*.38+fr*.35); return mix(q,ho,ss(.35,.75,lv))
HALO={'classic':(.04,.14,.34),'pop':(0,0,0),'lava':(.34,.09,.01),'thermal':(.20,.05,.44),'holo':(.04,.36,.48)}

# ---------- the bar, as a solid shape ----------
def cyl(p,ax,rad,half,rd=.012,c=(0,0,0)):
    q=[p[i]-c[i] for i in range(3)]; o=[i for i in range(3) if i!=ax]; a=np.hypot(q[o[0]],q[o[1]])-rad+rd; b=np.abs(q[ax])-half+rd
    return np.minimum(np.maximum(a,b),0)+np.hypot(np.maximum(a,0),np.maximum(b,0))-rd
def disc(p,x,rad,half,grips=0,hub=0):
    """A weight plate facing along x: a raised rim and hub, and a dish between them."""
    d=cyl(p,0,rad,half,.022,(x,0,0)); r=np.hypot(p[1],p[2]); ring=np.maximum(np.abs(r-rad*.56)-rad*.24,half*.55-np.abs(p[0]-x)); d=smax(d,-ring,.012)
    if grips:
        a=np.arctan2(p[2],p[1]); s=2*np.pi/grips; a=(a+s/2)%s-s/2; u,v=r*np.cos(a),r*np.sin(a); ha=.42; t=np.clip(a,-ha,ha); d=smax(d,-(np.hypot(u-rad*.57*np.cos(t),v-rad*.57*np.sin(t))-rad*.115),.02)
    if hub: d=smax(d,-(r-hub),.015)
    return d
def rot(yaw,pitch,roll):
    a,b,c=np.radians([yaw,pitch,roll]); Y=np.array([[np.cos(a),0,np.sin(a)],[0,1,0],[-np.sin(a),0,np.cos(a)]]); P=np.array([[1,0,0],[0,np.cos(b),-np.sin(b)],[0,np.sin(b),np.cos(b)]]); Z=np.array([[np.cos(c),-np.sin(c),0],[np.sin(c),np.cos(c),0],[0,0,1]]); return Z@P@Y
def march(f,M,n,sc,off):
    y,x=np.mgrid[0:n,0:n]/n*2-1; x=((x+1/n)/sc+off[0]).ravel().astype('f4'); y=((-y-1/n)/sc+off[1]).ravel().astype('f4'); z=np.full(x.shape,1.8,'f4'); R=M.T.astype('f4'); live=np.arange(x.size); hit=np.zeros(x.size,bool)
    F=lambda i,zz:f([R[k,0]*x[i]+R[k,1]*y[i]+R[k,2]*zz for k in range(3)])
    for _ in range(90):
        d=F(live,z[live]); z[live]-=d*.9; h=d<.0012; hit[live[h]]=True; live=live[~h&(z[live]>-1.8)]
        if not live.size: break
    return x,y,z,hit,R
def solid(f,M,fit=.92,most=1.25):
    x,y,z,hit,_=march(f,M,110,.6,(0,0)); X0,Y0=x[hit],y[hit]; cx,cy=(X0.min()+X0.max())/2,(Y0.min()+Y0.max())/2; sc=min(most,fit/np.hypot(X0-cx,Y0-cy).max())
    solid.sc=sc; x,y,z,hit,R=march(f,M,W,sc,(cx,cy)); i=np.where(hit)[0]; e=.0025; G=[]
    at=lambda dx,dy,dz:f([R[k,0]*(x[i]+dx)+R[k,1]*(y[i]+dy)+R[k,2]*(z[i]+dz) for k in range(3)])
    N=np.stack([at(e,0,0)-at(-e,0,0),at(0,e,0)-at(0,-e,0),at(0,0,e)-at(0,0,-e)],-1); N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-9
    ao=1.
    for t in(.04,.10,.2): ao=ao-(.55*np.maximum(t-at(*(N.T*t)),0)/t)/1.6
    L=nrm(V(-.4,.8,.6)); sh=np.ones(len(i))
    for t in(.08,.16,.28,.42): sh=np.minimum(sh,np.clip(at(*(N.T*.02+L[:,None]*t))/t*5,0,1))
    a=np.zeros(W*W); a[i]=1; NN=np.zeros((W*W,3)); NN[:,2]=1; NN[i]=N; H=np.zeros(W*W); H[i]=(z[i]-z[i].min())/(np.ptp(z[i])+1e-6); S_=np.ones(W*W); S_[i]=np.clip(ao,.2,1)*(.55+.45*sh)
    a=a.reshape(W,W); return gf(a,.6),gf(NN.reshape(W,W,3),(.5,.5,0)),.35+.65*H.reshape(W,W),edt(a<.5)/W*2,S_.reshape(W,W)
# Each plate's radius and half its thickness.
PLATES = {25: (.493, .055), 20: (.458, .048), 10: (.326, .037)}
RACK = [[10], [20, 10], [25, 20, 10], [25, 25, 20, 10], [25, 25, 25, 20, 10], [25, 25, 25, 25, 20, 10]]
THIN = [1.25, 1.1, 1, .92, .84, .76]
def bar(rank):
    ps = []; x = .27
    for p in RACK[rank]: r, h = PLATES[p]; h *= THIN[rank]; ps.append((x + h, r, h)); x += 2 * h + .010
    end = x + .13
    def f(p):
        q = [np.abs(p[0]), p[1], p[2]]; d = np.minimum(cyl(q, 0, .062, end), cyl(q, 0, .12, .026, .012, (.235, 0, 0))); d = np.minimum(d, cyl(q, 0, .11, .028, .012, (x + .034, 0, 0)))
        for at, r, h in ps: d = np.minimum(d, disc(q, at, r, h))
        return d
    return solid(f, rot(-27, 12, 30))

def draw(what, g):
    """The art, and the plain colour behind it."""
    a, N, h, d, sh = g; plain = V(0, 0, 0)
    if what in HALO:
        c = look(what, N, h); bg = np.array(HALO[what]) * X(np.exp(-np.maximum(d, 0) * 9) * .75)
        if what == 'pop': plain = V(1, .95, .84); bg = mix(np.zeros((W, W, 3)) + plain, V(.05, .05, .14), np.clip((.02 - d) * W / 2 + .5, 0, 1)); sh = np.where(sh < .7, .12, 1)
    else: c = paint(RANKS.index(what), nrm(N + X(xx) * V(.35, 0, 0) + X(yy) * V(0, .25, 0))); bg = V(.10, .12, .16) * X(np.exp(-np.maximum(d, 0) * 9) * .6)
    return np.clip(mix(bg, np.clip(c * X(sh), 0, 1), a), 0, 1), plain

def place(art, plain, size, up):
    """The whole 108 units: the art at this size and this far up (in units), with its glow fading out where a phone may crop."""
    n = W * 3 // 2; w = round(W * size); e = np.minimum(np.minimum(np.arange(W), np.arange(W)[::-1])[:, None], np.minimum(np.arange(W), np.arange(W)[::-1])[None]) / W
    art = plain + (art - plain) * X(ss(0, .06, e)); im = Image.fromarray((art * 255).round().astype('uint8')).resize((w, w), Image.LANCZOS)
    all_ = Image.new('RGB', (n, n), tuple(int(v * 255 + .5) for v in plain)); all_.paste(im, ((n - w) // 2, (n - w) // 2 - round(up / 108 * n))); return all_.resize((432, 432), Image.LANCZOS)

def mono(art, plain, a, size, up):
    """For Android's themed icons, which are one colour: how see-through each part is carries the shading, so the plates stay apart."""
    light = art @ np.array([.3, .59, .11]); lo, hi = np.percentile(light[a > .9], (5, 92)); al = (a if a.ndim == 2 else a[..., 0]) * (.22 + .78 * np.clip((light - lo) / (hi - lo), 0, 1))
    n = W * 3 // 2; w = round(W * size); all_ = Image.new('L', (n, n)); all_.paste(Image.fromarray((al * 255).round().astype('uint8')).resize((w, w), Image.LANCZOS), ((n - w) // 2, (n - w) // 2 - round(up / 108 * n)))
    all_ = all_.resize((432, 432), Image.LANCZOS); im = Image.new('RGBA', all_.size, 'white'); im.putalpha(all_); return im

def one(rank):
    g = bar(rank); names = {**{k: f'bar_{k}_{rank}' for k in HALO}, RANKS[rank]: f'bar_rank_{rank}'}
    for what, name in names.items():
        art, plain = draw(what, g)
        if what == 'classic' and rank == 3: Image.fromarray((np.clip(art, 0, 1) * 255).round().astype('uint8')).save(OUT.parent.parent / 'web/icon.webp', quality=94, method=6)
        for kind, size, up in (('full', 1, 0), ('pill', .72, 14)): place(art, plain, size, up).save(OUT / kind / f'{name}.webp', quality=88, method=6)
    art, plain = draw('Silver', g)
    for kind, size, up in (('full', 1, 0), ('pill', .72, 14)): mono(art, plain, g[0], size, up).save(OUT / kind / f'mono_{rank}.webp', quality=88, method=6)

if __name__ == '__main__':
    for k in ('full', 'pill'): (OUT / k).mkdir(parents=True, exist_ok=True)
    with ProcessPoolExecutor(3) as e: list(e.map(one, range(6)))
