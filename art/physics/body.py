"""Any muscles of the fitted whole-body set, all in one system: python body.py set.npz 10 0,1 19,60,120 (elbow, effort, arm raise; as whole.py)
ONLY names the muscles by parts of their names (| between), WORK the ones that tense, OUT the file to save, BEND the hip, knee, ankle and wrist angles (as 90,90,0,0). FROM an earlier result (same set) to start from. set.npz comes from pack() below:
    python body.py pack fitted.npz folder set.npz"""
import os,sys,time,types,json,glob,numpy as np,torch
if __name__=='__main__' and sys.argv[1]!='pack': sys.argv[1]=os.path.abspath(sys.argv[1]);os.environ.update({k:os.path.abspath(os.environ.get(k,"body.npz")) for k in ("OUT","EACH","FROM") if k=="OUT" or k in os.environ});os.chdir(os.path.dirname(os.path.abspath(__file__)))
from gpu import Batch,D,S
import whole
from whole import Whole,HOLD
import shoulder
from shoulder import pose,REST
SHOULDER='deltoid|biceps brachii|triceps brachii|Brachialis|Coracobrachialis|upraspinatus|nfraspinatus|Teres|ubscapularis|ectoralis|Latissimus|Serratus anterior|trapezius|Rhomboid|Levator scapulae|Subclavius'
MU_M,MU_T,KAP,SIG,ET,DN=float(os.environ.get('SLACK',3500)),1e6,2e6,3e5,2e8,2.5   # slack muscle: 2.99 to 4.50 kPa in nine muscles of the arm, leg and hand (Lacourpaille 2012, PubMed 22370174). It was 15, and bellies buckled and bent instead of shortening
SHORT={'triceps brachii':1.25} if not os.environ.get('NOSHORT') else {}   # drawn in a pose where they are at their shortest: they go slack, and pull hardest, at this many times that length (muscle.py)
ELB=np.array([.255,.243,-.025]);HAX=np.array([.097,-.282,0]);HAX/=np.linalg.norm(HAX)
WALL=('abdominal oblique','Transversus abdominis','Rectus abdominis','Pyramidalis');FILLING='Belly contents'   # belly.py
LOOSE=float(os.environ.get('LOOSE',3000))   # Pa: how firmly the belly's own wall keeps its shape when slack: shear waves cross it at 1.45 to 1.82 m/s (PMC8241952). At the 15 kPa of the others it buckled instead of shortening
STAND=float(os.environ.get('STAND',.08))   # the belly's wall is never quite slack in someone upright. A guess
PRESS=float(os.environ.get('PRESS',15000))   # Pa: how hard the belly's contents would press outwards if they couldn't grow. The wall gives a little and most of it is gone. A guess
YIELD=float(os.environ.get('YIELD',300000))   # Pa: how much harder they press as they are squeezed smaller. A guess: gas gives way, and so do the pelvic floor and the chest
SOFT=float(os.environ.get('SOFT',5000))   # Pa: how firmly the belly's contents keep their shape. Their volume they keep as well as muscle does. A guess
APART=float(os.environ.get('APART',5))   # mm
TIE=float(os.environ.get('TIE',10))   # how many times harder the wrapping holds the plantaris. A guess
GUTS=float(os.environ.get('GUTS',20000))   # N per metre for each layer of the belly's wall: what is inside gives way about a centimetre under a few kPa. A guess
def group(b):
    """Which moving piece a bone belongs to: 0 upper arm, 1 forearm, 2 shoulder blade, 3 collarbone, 4 trunk and head, 5 thigh, 6 shin and kneecap, 7 foot, 8 hand, 9 top of the heel's tendon."""
    if b in ('right femur',): return 5
    if b in ('right tibia','right fibula','right patella'): return 6
    if any(k in b for k in ('toe','metatars','talus','calcaneus','navicular','cuboid','cuneiform','of foot')): return 7
    if any(k in b for k in ('carpal','finger','thumb','capitate','hamate','lunate','pisiform','scaphoid','trapezi','trapezoid','triquetrum')): return 8
    return 0 if b=='right humerus' else 2 if b=='right scapula' else 3 if b=='right clavicle' else 1 if any(k in b for k in ('ulna','radius')) else 4
LUMBAR=['first','second','third','fourth','fifth'];NECK=['seventh','sixth','fifth','fourth','third']
BACK=np.array([12,12,14,15,16,17])/86;NAPE=np.array([9,17,20,20,15,10,20,25])/136   # how a bend is shared between the joints, top to bottom of the back and bottom to top of the neck: White and Panjabi's typical forward-and-back ranges, from memory
LEAN=np.array([8,6,6,8,6,3])/37;TURN=np.array([2,2,2,2,2,1])/11;NLEAN=np.array([4,7,8,11,11,10,5,5])/61;NTURN=np.array([2,6,7,7,7,3,40,5])/77   # the same for leaning sideways and twisting
JOINTS=('hip','knee','ankle','wrist','back','neck','front','roll','palm','hipout','hipturn','lean','turn','necklean','neckturn');NJ=1+len(JOINTS)   # order of BEND, after the elbow, degrees
def spine(b):
    """Finer pieces of the trunk, used only when the back or neck bends: 4 rib cage with its own vertebrae, 10-14 lumbar vertebrae from the top, 15 pelvis, 16-22 neck vertebrae from the bottom, 23 head."""
    g=group(b)
    if g!=4 or any(k in b for k in ('rib','thoracic','manubrium','xiphoid','body of organ')): return g
    if 'lumbar' in b: return 10+[b.startswith(q) for q in LUMBAR].index(True)
    if b in ('sacrum','coccyx') or 'hip bone' in b: return 15
    if 'cervical' in b: return 16+[b.startswith(q) for q in NECK].index(True)
    return {'axis':21,'atlas':22,'hyoid bone':20}.get(b,18 if any(k in b for k in ('thyroid cart','cricoid','arytenoid','corniculate')) else 23)
def pack(fit,folder,out):
    d=np.load(fit);o=dict(names=[]);n=0
    for p in sorted(glob.glob(os.path.join(folder,'[0-9]*.npz'))):
        z=np.load(p)
        if 'fib' not in z.files: continue
        o['names'].append(str(z['name']))
        for k in ('X','T','end','on','fib','flow','phi'): o[f'{k}{n}']=z[k]
        n+=1
    b=[str(q) for q in d['bones']];o['group']=np.array([group(q) for q in b]);o['bones']=np.array(b)
    for i in range(len(b)): o[f'bv{i}'],o[f'bf{i}']=d[f'bv{i}'],d[f'bf{i}']
    np.savez_compressed(out,**o);print(n,'muscles')
def grads(X,T):
    q=np.stack([X[T[:,i]]-X[T[:,0]] for i in (1,2,3)],2);V=np.linalg.det(q)/6;G=np.linalg.inv(q);return np.concatenate([-G.sum(1,keepdims=True),G],1),V
def apart(m,gap=.003):
    """With the vertebrae moving one by one, a piece held to two of them at once is crushed as they turn. Let go of held spots within `gap` of a spot on another bone, or sharing a piece with one. A hold of under ten spots goes altogether; a bigger one keeps at least five or stays whole."""
    from scipy.spatial import cKDTree
    F=np.where(m.fix)[0];p=F[cKDTree(m.X[F]).query_pairs(gap,output_type='ndarray')].reshape(-1,2);k=np.where(m.fix,m.bone,-1);t=m.T;e=np.concatenate([t[:,[a,b]] for a in range(4) for b in range(a)]);p=np.concatenate([p,e]);p=p[(k[p]>=0).all(1)&(k[p[:,0]]!=k[p[:,1]])]
    if len(p): go=np.unique(p);b=m.bone[go];n=np.bincount(m.bone[m.fix]);m.fix=m.fix.copy();m.fix[[i for i in go if n[m.bone[i]]-(b==m.bone[i]).sum()>=5 or n[m.bone[i]]<10]]=False;m.end=np.where(m.fix,m.end,0)
def trim(z,i,end,on,gap=.004,least=8):
    """The attachments were marked right through a muscle's thickness, up to 15 mm off the bone, and a rigid lump that size crushes what is beside it when the bone turns. Hold only what lies within `gap` of its bone, but always the nearest few."""
    from scipy.spatial import cKDTree
    end=end.copy();X=z[f'X{i}']
    for b in np.unique(on[(end>0)&(on>=0)]):
        v,f=z[f'bv{b}'],z[f'bf{b}'];t=cKDTree(np.concatenate([v]+[(v[f]*np.array(w)[None,:,None]).sum(1) for w in ((1/3,1/3,1/3),(.5,.5,0),(0,.5,.5),(.5,0,.5))]))
        for e in (1,2):
            k=np.where((end==e)&(on==b))[0]
            if len(k)>least: d=t.query(X[k])[0];end[k[d>max(gap,np.sort(d)[least-1])]]=0
    return end
def split(b,back,palm): return 24 if palm and b=='right radius' else (spine if back else group)(b)   # 24: the radius, when the palm turns
def sheet(m,near,deep=.008,step=.005):
    """Between the last rib and the hip bone the belly's deepest muscle starts from the strong sheet that comes off the lumbar spine, which isn't modelled. Left loose there, the wall is a flap and not a ring: whatever presses outwards slips round behind it, and the front folds in. So its back edge goes with the nearest vertebra."""
    X=m.X;back=X[:,2]<.03;y=X[m.fix&back][:,1];y=np.sort(y);g=np.diff(y).argmax();lo,hi=y[g],y[g+1];k=np.zeros(len(X),bool)   # the widest stretch of the back edge that nothing holds
    for q in np.arange(lo,hi,step):
        i=np.where(back&(X[:,1]>=q)&(X[:,1]<q+step)&~m.fix)[0]
        if len(i): k[i[X[i,2]<X[i,2].min()+deep]]=True
    m.fix[k]=True;m.end[k]=1;m.bone[k]=near(X[k])
def unbridge(m):
    """Tendon is marked where the pull is concentrated, and with short fibres that ran from one bone to the other with no muscle between: 30 muscles had such a strip. It can't stretch, so it crushed what it pulled on and went through the bone it was drawn round. Real fibres of one muscle are all of much the same length, so first let go of the held spots that lie closer to the other end than half the usual way. If there is still a strip, its middle becomes muscle."""
    import scipy.sparse as sp
    from scipy.sparse.csgraph import connected_components,dijkstra
    def strip():
        t=m.T[m.ten>.5]
        if not len(t): return np.zeros(len(m.T),bool)
        c=connected_components(sp.csr_matrix((np.ones(3*len(t)),(np.repeat(t[:,0],3),t[:,1:].ravel())),(m.N,m.N)))[1];u=np.unique(t);f=u[m.fix[u]];j=[k for k in np.unique(c[f]) if len(set(m.end[f[c[f]==k]].tolist()))>1 and len(set(m.bone[f[c[f]==k]].tolist()))>1];return (m.ten>.5)&np.isin(c[m.T[:,0]],j)
    m.bridged=None
    if not strip().any(): return
    e=np.unique(np.sort(np.concatenate([m.T[:,[i,j]] for i in range(4) for j in range(i)]),1),axis=0);W=sp.csr_matrix((np.linalg.norm(m.X[e[:,0]]-m.X[e[:,1]],axis=1),(e[:,0],e[:,1])),(m.N,m.N));far=lambda k:np.nan_to_num(dijkstra(W,False,np.where(k)[0],min_only=True),posinf=9.)
    n=[int((m.fix&(m.end==k)).sum()) for k in (1,2)];big=1 if n[0]>=n[1] else 2;h=np.where(m.fix&(m.end==big))[0];d=far(m.fix&(m.end==3-big))[h];o=h[d.argsort()];was=m.fix.copy();gone=0
    for share in (.05,.1,.15,.2,.25,.3,.35,.4,.45,.5):
        m.fix=was.copy();m.fix[o[:int(share*len(o))]]=False
        if not strip().any(): gone=share;break
    else: m.fix=was.copy()
    m.end=np.where(m.fix,m.end,0);m.bridged=(gone,round(d.min()*1e3),round(np.median(d)*1e3),int(strip().sum()))
def muscle(z,i,grp,near=None,fine=False):
    import scipy.sparse as sp
    from scipy.sparse.csgraph import connected_components
    X=z[f'X{i}'].astype(float);T=z[f'T{i}'].astype(int);g,V=grads(X,T);N=len(X);on=z[f'on{i}'];end=z[f'end{i}'] if os.environ.get('NOTRIM') or str(z['names'][i])==FILLING else trim(z,i,z[f'end{i}'],on);fix=end>0;m=types.SimpleNamespace(N=N,M=len(T),X=X,T=T,g=g,vol=V,fix=fix,end=end,a=z[f'fib{i}'].astype(float),S0=1.,SL=1.)
    m.bone=np.where(on>=0,grp[np.maximum(on,0)],4)
    if near is not None and (fix&(on==-1)).any(): m.bone[fix&(on==-1)]=near(X[fix&(on==-1)])   # held on the middle line: goes with the nearest vertebra
    soft=fix&(on==-2)   # ends in a sheet or skin: rides with whatever its nearest held neighbour rides on
    if soft.any() and (fix&~soft).any(): from scipy.spatial import cKDTree;m.bone[soft]=m.bone[fix&~soft][cKDTree(X[fix&~soft]).query(X[soft])[1]]
    if any(q in str(z['names'][i]) for q in ('head of gastrocnemius','Soleus','Calcaneal tendon')): m.bone[soft]=9   # they end in the heel's tendon
    if 'Short head of biceps brachii' in str(z['names'][i]):
        k=fix&(m.bone==2);e=end[k].max() if k.any() else 1;fix[k]=False;end[k]=0;k=X[:,1]>X[:,1].max()-.012;fix[k]=True;end[k]=e;m.bone[k]=27   # its top was marked 3 cm too low, leaving a loose flap above
        m.bone[fix&np.isin(m.bone,(1,24))]=25   # their shapes stop 5 and 3.5 cm short of the bone they pull on, and the biceps' top 1 cm. Fixed to it all the same, the lower end swung back through the upper arm bone as the elbow bent
    if str(z['names'][i]).startswith('Extensor digitorum longus') : m.bone[fix&(m.bone==7)]=26
    if 'Tensor fasciae' in str(z['names'][i]): m.bone[soft]=5   # its long sheet lies along the thigh, and the model stops at the hip: riding with the shin threw it forward
    if 'Supinator' in str(z['names'][i]) and 24 in grp:   # held right up to its other end, 8 mm of belly had to take all of the palm's turn. It winds round to the far side of the radius, so hold it there
        from scipy.spatial import cKDTree;k=np.where(m.fix&(m.bone==24))[0];k=k[cKDTree(X[m.fix&(m.bone!=24)]).query(X[k])[0]<.014];m.fix[k]=False;m.end[k]=0
    if near is not None and 'External abdominal oblique' in str(z['names'][i]):   # its sheet goes on to the groin and the pubic bone, but our shape stops 2 cm short and that edge lifted off
        e=np.where((X[:,1]<.06)&(X[:,0]<.08))[0];b=(X[e,0]/.006).astype(int);e=e[X[e,1]<np.array([X[e[b==q],1].min() for q in b])+.006];m.fix[e]=True;m.end[e]=2;m.bone[e]=15
    if near is not None and 'Transversus abdominis' in str(z['names'][i]): sheet(m,near)
    if near is not None or fine or 'Gluteus maximus' in str(z['names'][i]) and not os.environ.get('NOAPART'): apart(m)   # the big glute is held to pelvis and thigh bone side by side in places, and a piece between them turned inside out as the hip opened
    I=np.repeat(T,4,1).ravel();J=np.tile(T,(1,4)).ravel();m.L=sp.csr_matrix((np.einsum('eia,eja,e->eij',g,g,V).ravel(),(I,J)),(N,N))+1e-12*sp.eye(N)
    m.phi=z[f'phi{i}'].astype(float) if f'phi{i}' in z.files else None
    f=z[f'flow{i}'];o=np.argsort(f);w=np.cumsum(V[o]);ref=f[o[np.searchsorted(w,w[-1]/2)]];ss=lambda t:np.clip(t,0,1)**2*(3-2*np.clip(t,0,1));m.ten=ss((f/ref-DN)/DN);m.ten=np.maximum(m.ten,.3*(m.fix[T].sum(1)>=1))
    if not os.environ.get('BRIDGE'): unbridge(m)
    m.mus=m.ten<.05;m.mu=(1-m.ten)*MU_M+m.ten*MU_T;m.Vn=np.bincount(T.ravel(),np.repeat(V,4),N)
    if any(q in str(z['names'][i]) for q in WALL): m.mu=(1-m.ten)*LOOSE+m.ten*MU_T
    for q,l in SHORT.items():
        if q in str(z['names'][i]): m.SL,m.S0=l,1/l
    if str(z['names'][i])==FILLING: m.ten=np.zeros(len(T));m.mu=np.full(len(T),SOFT);m.mus=np.ones(len(T),bool);m.SL=99.   # no pull and no fibres
    s4=np.concatenate([T[:,[0,2,1]],T[:,[0,1,3]],T[:,[0,3,2]],T[:,[1,2,3]]]);_,j,n=np.unique(np.sort(s4,1),axis=0,return_index=True,return_counts=True);m.SF=s4[j[n==1]];q=X[m.SF];ar=np.linalg.norm(np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0]),axis=1)/2;m.ka=np.zeros(N);np.add.at(m.ka,m.SF,ar[:,None]/3);m.kc=m.ka*5e8*~m.fix;return m
def cross(k): return np.array([[0,-k[2],k[1]],[k[2],0,-k[0]],[-k[1],k[0],0]])
def turn_axis():   # the elbow's hinge, signed so that bending brings the forearm forward
    k=np.cross(HAX,[0,0,1.]);k/=np.linalg.norm(k);C=cross(k);r=np.eye(3)+np.sin(.5)*C+(1-np.cos(.5))*C@C;return -C if (r@np.array([0,-.2,0]))[2]<0 else C
OURS={k:getattr(shoulder,k).copy() for k in ('GH','AC','SC')}
def marks(z):
    """The elbow's middle for this set, after telling the shoulder where its joints are: they move with the size of the bones (size.py)."""
    if 'marks_ELB' not in z:   # back to our own shoulder, in case another person was read before
        for k,v in OURS.items(): setattr(shoulder,k,v.copy())
        return ELB
    for k in ('GH','AC','SC'): setattr(shoulder,k,np.array(z[f'marks_{k}'],float))
    return np.array(z['marks_ELB'],float)
def distance(v,f,lo,n,r):   # signed distance to a solid on a grid
    from scipy.ndimage import distance_transform_edt as e,gaussian_filter
    from fill import fill
    o=np.zeros(n,bool)
    for a,b in zip(v,f):   # each bone in its own small box: filling the whole grid for every one takes minutes
        a=a.astype(float);i=np.clip(np.floor((a.min(0)-lo)/r).astype(int)-2,0,n);j=np.clip(np.ceil((a.max(0)-lo)/r).astype(int)+3,0,n)
        if (j-i>1).all(): o[tuple(slice(p,q) for p,q in zip(i,j))]|=fill(a,b,lo+i*r,j-i,r)!=0
    return gaussian_filter((e(~o)-e(o)).astype(np.float32)*r,1.)
class Body(Whole):
    still,cgtol,look_in=(5e-5,5e-4),.1,10   # stop once nothing moves: polishing the leftover force further took most of the time and moved muscles by hundredths of a millimetre
    reach,near=.05,.015   # muscles further apart than this at rest never touch; near is for two that both stay with the chest, spine, head or legs
    def __init__(s,z,want,B,dev=None,back=False,palm=False):
        names=[str(q) for q in z['names']];ks=[i for i,n in enumerate(names) if any(q in n for q in want.split('|'))];s.names=[names[i] for i in ks];grp=np.array([split(str(b),back,palm) for b in z['bones']]);s.back=back;s.palm=palm;s.joints(z,grp);near=s.nearest(z,grp) if back else None;s.ms=ms=[muscle(z,i,grp,near,back or palm) for i in ks];s.wall=[any(q in n for q in WALL) and FILLING not in s.names for n in s.names];s.full=[n==FILLING for n in s.names];at=np.cumsum([0]+[m.N for m in ms]);cat=lambda k:np.concatenate([np.asarray(getattr(m,k)) for m in ms])
        for m in ms: m.sl=__import__('scipy.sparse.linalg',fromlist=['x'])
        m=types.SimpleNamespace(N=at[-1],M=sum(q.M for q in ms),T=np.concatenate([q.T+o for q,o in zip(ms,at)]),S0=np.concatenate([np.full(q.M,q.S0) for q in ms]),SL=np.concatenate([np.full(q.M,q.SL) for q in ms]),**{k:cat(k) for k in ('X','g','vol','a','ten','mu','Vn','kc','fix','bone')},off=np.zeros(at[-1]),KAP=KAP,SIG=SIG,ET=ET,HAX=HAX,R=.001)
        s.at0=at;s.nm=len(ms);s.who=np.concatenate([np.full(q.N,i) for i,q in enumerate(ms)]);s.loc=np.arange(m.N)-at[s.who];Batch.__init__(s,m,B,None,dev);t=s.t=lambda a,d=D:torch.as_tensor(np.array(a),dtype=d,device=s.dev);L=torch.long
        s.X=t(m.X);s.fixed=t(m.fix,torch.bool);s.bone=t(m.bone,L);s.mus=t(s.who,L);s.el=s.mus[s.T[:,0]];w=np.concatenate([q.vol*q.mus/max((q.vol*q.mus).sum(),1e-12) for q in ms]);s.w=t(w);s.S0m=t([q.S0 for q in ms]);s.kh=None
        s.Ax=t(turn_axis());s.ELB=t(marks(z));s.J={k:t(v) for k,v in s.J.items()};s.Lx=t(cross(np.array([1.,0,0])))
        s.solid=[]
        for b in sorted(set(grp.tolist())):
            j=[i for i in range(len(grp)) if grp[i]==b];v=[z[f'bv{i}'] for i in j];f=[z[f'bf{i}'] for i in j]
            if not j: continue
            P=np.concatenate(v);lo,hi=np.maximum(P.min(0),m.X.min(0)-.02)-.012,np.minimum(P.max(0),m.X.max(0)+.02)+.012
            if (hi<=lo).any(): continue
            n=np.ceil((hi-lo)/.001).astype(int);use=[q for q in range(len(v)) if (v[q].max(0)>lo).all() and (v[q].min(0)<hi).all()];sd=distance([v[q] for q in use],[f[q] for q in use],lo,n,.001)
            near=np.isin(s.who,[i for i,q in enumerate(ms) if (np.maximum(np.maximum(lo-q.X.max(0),q.X.min(0)-hi),0)<.05).all()]);skin=np.zeros(m.N,bool);skin[np.concatenate([q.SF+o for q,o in zip(ms,at)])]=True;i=t(np.where(near&skin&~m.fix)[0],L)
            if len(i): s.solid.append([b,t(sd,S)[None],t(lo)[None],i,None])
        for q in s.solid: q[4]=s.look(q[1],q[2],s.X[None,q[3]]).clamp(max=0)
        s.SF=t(np.concatenate([q.SF+o for q,o in zip(ms,at)]),L);s.fw=s.mus[s.SF[:,0]];s.sp=torch.unique(s.SF);s.ks=t(cat('ka')*whole.PUSH/2);full=t(s.full,torch.bool);s.Kv=torch.where(full[s.mus],YIELD,s.Kv);s.Ke=torch.where(full[s.el],.03*YIELD,s.Ke);s.push=torch.where(full[s.mus],PRESS,s.push);from scipy.spatial import cKDTree
        a,b=[],[];sp=s.sp.cpu().numpy();goes=np.array([(q.bone[q.fix]!=4).any() for q in ms])
        for j,q in enumerate(ms): d,_=cKDTree(q.X).query(m.X[sp],distance_upper_bound=s.reach);k=np.isfinite(d)&(s.who[sp]!=j)&((d<s.near)|goes[j]|goes[s.who[sp]]);a.append(sp[k]);b.append(np.full(k.sum(),j))
        s.pt,s.pj=t(np.concatenate(a),L),t(np.concatenate(b),L);x=s.X[None];s.find(x);s.roff=s.gaps(x)[0][0].clamp(max=0)
        s.x=s.X.expand(B,-1,-1).clone();s.th=torch.zeros(B,NJ,dtype=D,device=s.dev);s.E=torch.full((B,),REST,dtype=D,device=s.dev);s.f=s.frames(s.E,s.th);s.follow=s.pull();s.wrap()
    def effort(s,x,eff): return super().effort(x,eff)*(~s.t(s.full,torch.bool)[s.el])
    def joints(s,z,grp):
        """Middles of the hip, knee, ankle and wrist, found from the bones' own shapes."""
        B=[str(b) for b in z['bones']];v=lambda n:z[f'bv{B.index(n)}'].astype(float)
        def ball(P,c,R):   # centre of the round part near c
            for _ in range(30): Q=P[np.linalg.norm(P-c,axis=1)<R];w=np.linalg.lstsq(np.c_[2*Q,np.ones(len(Q))],(Q**2).sum(1),rcond=None)[0];c=w[:3]
            return c
        F=v('right femur');top=F[F[:,1]>F[:,1].max()-.05];head=top[top[:,0]<np.quantile(top[:,0],.4)].mean(0);low=F[F[:,1]<F[:,1].min()+.04];back=low[low[:,2]<np.median(low[:,2])];hull=back[[(back[:,1:]@d_).argmax() for d_ in [np.array([-np.cos(q),-np.sin(q)]) for q in np.radians(np.arange(0,100,5.))]]];round_=np.linalg.lstsq(np.c_[2*hull[:,1:],np.ones(len(hull))],(hull[:,1:]**2).sum(1),rcond=None)[0]   # the rounded back and bottom of the thigh bone's end
        t=v('right talus');dome=t[t[:,1]>np.quantile(t[:,1],.6)];w=np.concatenate([v('right lunate bone'),v('right scaphoid bone')])
        s.J=dict(hip=ball(F,head,.03),knee=np.r_[low[:,0].mean(),round_[:2]],ankle=np.r_[dome.mean(0)[0],np.quantile(t[:,1],.3),dome.mean(0)[2]],wrist=w.mean(0),radius=(lambda r:r[r[:,1]>np.quantile(r[:,1],.97)].mean(0))(v('right radius')),ulna=(lambda u:u[u[:,1]<np.quantile(u[:,1],.05)].mean(0))(v('right ulna')),heel=(lambda c:c[c[:,2]<np.quantile(c[:,2],.05)].mean(0))(v('right calcaneus')))
        if 'Long head of biceps brachii.r' in [str(q) for q in z['names']]: i=[str(q) for q in z['names']].index('Long head of biceps brachii.r');k=(z[f'end{i}']>0)&(z[f'on{i}']==B.index('right radius'));s.J['tuber']=z[f'X{i}'][k].astype(float).mean(0)   # where the biceps pulls on the forearm
        else: s.J['tuber']=s.J['radius']
        s.J['toes']=v('right lateral cuneiform bone').mean(0);a=v('right scapula');s.J['beak']=a[a[:,2].argmax()]   # the tip of the shoulder blade's beak
        def body(n): q=v(n);q=q[np.abs(q[:,0])<.012];return q[q[:,2]>np.quantile(q[:,2],.6)].mean(0)   # the round front part of a vertebra
        S=v('sacrum');S=S[S[:,1]>S[:,1].max()-.03];top=S[(np.abs(S[:,0])<.015)&(S[:,2]>np.quantile(S[:,2],.7))].mean(0);A=v('atlas')
        c=[body('twelfth thoracic vertebra')]+[body(f'{q} lumbar vertebra') for q in LUMBAR];s.J['back']=np.array([(a+b)/2 for a,b in zip(c,c[1:])]+[(c[-1]+top)/2])
        c=[body('first thoracic vertebra')]+[body(f'{q} cervical vertebra') for q in NECK]+[body('axis'),A.mean(0)];s.J['nape']=np.array([(a+b)/2 for a,b in zip(c,c[1:])]+[np.r_[0,A[:,1].max(),A[:,2].mean()]])
    def nearest(s,z,grp):
        from scipy.spatial import cKDTree
        j=[i for i,g in enumerate(grp) if g==4 or g>9];P=np.concatenate([z[f'bv{i}'] for i in j]);G=np.concatenate([np.full(len(z[f'bv{i}']),grp[i]) for i in j]);k=cKDTree(P);return lambda X:G[k.query(X)[1]]
    def frames(s,E,th):
        """th: the elbow and then JOINTS, degrees. Hip bends forward, knee back, ankle toes up, wrist towards the palm, back and neck forward. front: which way the arm goes up, from the usual 30 degrees forward of sideways (60 is straight ahead, -120 behind). roll: upper arm turned outward beyond its usual turn. palm: turned to face back. hipout, hipturn: thigh out to the side, and turned outward. lean and turn: chest over the modelled side and turned to it, against the pelvis; the same for the neck."""
        P=[pose(float(e),30+float(a),None if not float(b) else float(np.clip((float(e)-REST)/90,0,1)*35+float(b))) for e,a,b in zip(E,th[:,7],th[:,8])];unit=lambda v:v/v.norm();cr=lambda k:s.t(cross(k.cpu().numpy()));o=s.I.expand(s.B,3,3);f={0:(o,torch.zeros(s.B,3,dtype=D,device=s.dev))}
        for b in (2,3): f[b]=(s.t([p[1][b][0] for p in P]),s.t([p[1][b][1] for p in P]))
        C=[p[0][0] for p in P];R=[np.asarray(c[0]).T for c in C];f[4]=(s.t(R),s.t([-r@np.asarray(c[1]) for r,c in zip(R,C)]));Ly,Lz=s.t(cross(np.array([0,1.,0]))),s.t(cross(np.array([0,0,1.])))
        def bend(on,k,a,c): q=torch.deg2rad(a)[:,None,None];r=s.I+torch.sin(q)*k+(1-torch.cos(q))*k@k;u=c-(r@c);return on[0]@r,(on[0]@u[...,None])[...,0]+on[1]
        f[1]=bend(f[0],s.Ax,th[:,0],s.ELB);hips=f[4]
        if s.back:   # the rib cage stays put: the pelvis swings under it, the head over it
            for k in range(6): c=s.J['back'][k];hips=f[10+k]=bend(bend(bend(hips,-s.Lx,th[:,5]*BACK[k],c),Lz,th[:,12]*LEAN[k],c),-Ly,th[:,13]*TURN[k],c)
            head=f[4]
            for k in range(8): c=s.J['nape'][k];head=f[16+k]=bend(bend(bend(head,s.Lx,th[:,6]*NAPE[k],c),-Lz,th[:,14]*NLEAN[k],c),Ly,th[:,15]*NTURN[k],c)
        c=s.J['hip'];f[5]=bend(bend(bend(hips,-s.Lx,th[:,1],c),Lz,th[:,10],c),cr(unit(c-s.J['knee'])),th[:,11],c);f[6]=bend(f[5],s.Lx,th[:,2],s.J['knee']);f[7]=bend(f[6],-s.Lx,th[:,3],s.J['ankle'])
        fore=f[1]
        if s.palm: c=s.J['radius'];fore=f[24]=bend(fore,cr(unit(s.J['ulna']-c)),th[:,9],c)   # the radius rolls over the ulna and takes the hand with it
        f[8]=bend(fore,s.Ax,th[:,4],s.J['wrist'])
        h=s.J['heel'];f[9]=(f[6][0],((f[7][0]-f[6][0])@h[...,None])[...,0]+f[7][1])
        for g,on,by,h,a,side in ((25,f[0],fore,s.J['tuber'],s.t(HAX),.25),(26,f[6],f[7],s.J['toes'],unit(s.J['ankle']-s.J['knee']),.25),(27,f[0],f[2],s.J['beak'],s.t(HAX),1.)):
            go=lambda q:(q[0]@h[...,None])[...,0]+q[1]
            d=go(by)-go(on);a=on[0]@a;k=(d*a).sum(1,keepdim=True)*a;f[g]=(on[0],on[1]+k+side*(d-k))   # the whole pull along the limb, but a tendon lying on it is only drawn a little way off: the long head beside it moved 4 to 7 mm sideways where the forearm's end went 10 to 25
        return f   # 9: the top of the heel's tendon, pulled along by the heel but lying along the shin. 25 to 27 the same for the lower end of the biceps' short head, the long toe extensor and the short head's top
    def pull(s):
        W={b:[] for b in range(1,28)}
        for m,full in zip(s.ms,s.full):
            if full:   # goes over from ribs to pelvis little by little
                a,c=(float(s.J['back'][k][1]) for k in (0,5));w=np.clip((a-m.X[:,1])/(a-c),0,1)*bool(s.back)
                for b in W: W[b].append(w*(b==15)+(1-w)*(b==4))
                continue
            f=~m.fix;lu=None;e=[set(m.bone[m.end==k].tolist()) for k in (1,2)]
            if m.phi is not None and len(e[0])==len(e[1])==1:   # one bone at each end: how far along the fibres a spot is says which it follows, evenly, however small the attachment
                w=np.clip(m.phi,0,1);p,q=e[0].pop(),e[1].pop()
                for b in W: W[b].append((1-w)*(b==p)+w*(b==q))
                continue
            for b in W:
                w=np.where(m.fix&(m.bone==b),1.,0)
                if w.any(): lu=lu or m.sl.splu(m.L[f][:,f].tocsc());w[f]=lu.solve(-m.L[f][:,m.fix]@w[m.fix])
                W[b].append(np.clip(w,0,1))
        W={b:np.concatenate(w) for b,w in W.items()};W={b:s.t(w) for b,w in W.items() if w.any()};arm=s.t([any(k in n for k in ('biceps','triceps','rachialis')) for n in s.names],torch.bool);s.arm=arm;s.keep=s.t([bool(l) or (m.bone[m.fix]==1).any() or (m.bone[m.fix]==8).any() or (m.bone[m.fix]==24).any() or (m.bone[m.fix]>24).any() or m.X[:,1].mean()<-.05 or 'Diaphragm' in n for l,m,n in zip(arm.tolist(),s.ms,s.names)],torch.bool);s.stay={b:w**8 for b,w in W.items()};ex=torch.where(arm[s.mus],4.,1.);return {b:w**ex for b,w in W.items()}
    def lies(s):
        """Which limb piece each spot lies along (shared over 8 cm at a joint). The wrapping round a limb holds a belly to that piece, whatever its ends hold on to."""
        j={k:v.cpu().numpy() for k,v in s.J.items()};E=s.ELB.cpu().numpy();fore=j['wrist']-E;reach=np.linalg.norm(fore);fore=fore/reach;W={b:np.zeros(s.m.N) for b in (0,1,4,5,6,7,8,15)};hips=15 if s.back else 4;on=lambda u:np.clip(u/.08+.5,0,1)
        for i,m in enumerate(s.ms):
            k=slice(s.at0[i],s.at0[i+1]);b=set(m.bone[m.fix].tolist())
            if b&{0,1,2,8,24,25,27}: u=(m.X-E)@fore;c=[(0,1),(1,on(u)),(8,on(u-reach))]
            elif s.back and s.wall[i]: a_,b_=j['back'][0][1],j['back'][5][1];c=[(4,1),(15,np.clip((a_-m.X[:,1])/(a_-b_),0,1))]   # the belly's wall goes over from ribs to pelvis little by little
            elif not b&{5,6,7,9,26}: c=[(4,1)]
            else: c=[(hips,1)]+[(g,on(j[q][1]-m.X[:,1])) for g,q in ((5,'hip'),(6,'knee'),(7,'ankle'))]
            for q,(g,w) in enumerate(c): W[g][k]=w*(1-(c[q+1][1] if q+1<len(c) else 0))
        unit=lambda v:v/np.linalg.norm(v);ax={0:HAX,1:fore,8:fore,4:np.array([0,-1.,0]),15:np.array([0,-1.,0]),5:unit(j['knee']-j['hip']),6:unit(j['ankle']-j['knee']),7:np.array([0,0,1.])}
        return {b:(s.t(w),s.t(ax[b])) for b,w in W.items() if w.any()}
    def guess(s,f):
        """Following its ends, a muscle that goes past a joint is guessed straight through what it bends round: the plantaris went 15 mm into the soleus, and a step was cut in four or more. In the leg each spot goes along with the piece it lies on, and with its bone near its ends. A muscle keeps the old guess where that crushes it less."""
        old=super().guess(f)
        if not hasattr(s,'lie'): s.lie=s.lies()
        if not hasattr(s,'leg'): s.leg=s.t([bool(set(m.bone[m.fix].tolist())&{5,6,7,9,26}) for m in s.ms],torch.bool)
        if not bool(s.leg.any()): return old
        go=dict(s.goes(f));d=sum(w[None,:,None]*go[q] for q,(w,_) in s.lie.items() if q);new=d
        for q,w in s.stay.items(): new=new+w[None,:,None]*(go[q]-d)
        new=s.seat(s.x+new,f);least=lambda x:torch.full((s.B,s.nm),9.,dtype=D,device=s.dev).scatter_reduce_(1,s.el.expand(s.B,-1),torch.linalg.det(torch.einsum('Zeia,eib->Zeab',x[:,s.T],s.g)),'amin')
        a,b=least(old),least(new);return torch.where((s.leg&((b>.3)|(b>a)))[:,s.mus][...,None],new,old)
    def wrap(s):
        if not hasattr(s,'lie'): s.lie=s.lies()
        old=s.X.expand(s.B,-1,-1);tot=torch.zeros(s.nm,dtype=D,device=s.dev).index_add_(0,s.mus,s.Vn);h=s.t(HAX)
        for q,w in s.stay.items(): R,t=s.f[q];old=old+w[None,:,None]*(s.X@R.mT+t[:,None]-s.X)
        to,al=torch.zeros_like(s.x),torch.zeros_like(s.x)
        for q,(w,a) in s.lie.items():
            R,t=s.f[q] if q else (s.I.expand(s.B,3,3),torch.zeros(s.B,3,dtype=D,device=s.dev));to=to+w[None,:,None]*(s.X@R.mT+t[:,None]);al=al+w[None,:,None]*(R@a)[:,None]
        upper=s.arm[s.mus][None,:,None];al=torch.where(upper,h.expand_as(al),al/al.norm(dim=2,keepdim=True).clamp(min=1e-9))
        s.at=torch.where(upper,old,to);s.Ph=s.I-al[...,None]*al[...,None,:];k=HOLD*s.keep*s.t([TIE if 'Plantaris' in n else 1. for n in s.names])   # its half metre of thin tendon runs packed between the calf muscles; free, it goes slack when the knee bends and never comes to rest
        if s.back: k=torch.where(s.t(s.wall,torch.bool),GUTS,k.to(D))   # nothing is modelled inside the belly, and without its contents the wall folds in to the spine when the back bends
        s.kh=(k[s.mus]*s.Vn/tot[s.mus]*~s.fixed)[None,:,None]
        if not hasattr(s,'mid'): s.mid=s.t(np.concatenate([(m.X[:,0]<.003)&~m.fix&(m.X[:,0].min()>-.01) for m in s.ms]),torch.bool)   # only the right half is modelled: where a sheet meets its mirror image it may slide along the middle but not leave it
        if s.mid.any():
            m=s.mid[None,:,None];R,t=s.f[4];at=s.X@R.mT+t[:,None];n=R[:,None,:,0].expand(-1,s.N,-1)
            if s.back:   # between ribs and pelvis, or ribs and head, the middle line leans and twists little by little
                y=s.X[:,1];a,b=s.J['back'][0][1],s.J['back'][5][1];c,d=s.J['nape'][0][1],s.J['nape'][7][1]
                for g,w in ((15,((a-y)/(a-b)).clamp(0,1)),(23,((y-c)/(d-c)).clamp(0,1))): Q,u=s.f[g];w=w[None,:,None];at=at+w*(s.X@Q.mT+u[:,None]-s.X@R.mT-t[:,None]);n=n+w*(Q[:,None,:,0]-R[:,None,:,0])
                n=n/n.norm(dim=2,keepdim=True)
                m=m&~s.t(s.wall,torch.bool)[s.mus][None,:,None]   # the wall is held front to back as well
            s.at=torch.where(m,at,s.at);s.Ph=torch.where(m[...,None],n[...,:,None]*n[...,None,:],s.Ph)
            s.kh=torch.where(s.mid[None,:,None],2000.,s.kh)
if __name__=='__main__':
    if sys.argv[1]=='pack': pack(*sys.argv[2:5]);sys.exit()
    z=np.load(sys.argv[1]);degs,effs,ups=([float(q) for q in a.split(',')] for a in (*sys.argv[2:4],sys.argv[4] if len(sys.argv)>4 else str(REST)));legs=[float(q) for q in os.environ.get('BEND','0,0,0,0').split(',')];legs+=[0.]*(len(JOINTS)-len(legs));P=[(d,e,u) for u in ups for d in degs for e in effs];t0=time.time();say=lambda *q:print(*q,f'{time.time()-t0:.0f} s',flush=True);a=Body(z,os.environ.get('ONLY',SHOULDER),len(P),back=any(legs[4:6]+legs[11:]),palm=bool(legs[8]));say(a.nm,'muscles,',a.N,'points,',a.M,'tets,',len(a.pt),'pairs on',a.dev)
    if os.environ.get('STRICT'): a.still,a.cgtol,a.look_in=None,1e-2,25   # the slow way, to compare with
    to,want,up=(a.t([p[i] for p in P]) for i in range(3));to=torch.cat([to[:,None],a.t([legs]*len(P))],1);work=os.environ.get('WORK','deltoid').split('|');out=os.environ['OUT'];on=a.t([any(q in n for q in work) for n in a.names])
    def write(p,**k): np.savez_compressed(p+'.part.npz',**k);os.replace(p+'.part.npz',p)   # never leaves half a file behind
    each_=os.environ.get('EACH');eff=[0.]   # a folder that keeps every stage, not just the last
    def save():
        if each_: write(os.path.join(each_,f"up{a.E.max().item():.1f}_"+'_'.join(f'{v:.1f}' for v in a.th[0].tolist())+f'_e{eff[0]}.npz'),names=np.array(a.names),now=np.c_[a.E.cpu().numpy(),a.th.cpu().numpy()],effort=str(eff[0]),efforts=(lev[0]).cpu().numpy(),left=now_[0],**{f'x{i}':a.x[:,a.at0[i]:a.at0[i+1]].cpu().numpy().astype(np.float32) for i in range(a.nm)})
        write(out,poses=np.array(P),names=np.array(a.names),now=np.c_[a.E.cpu().numpy(),a.th.cpu().numpy()],**{f'x{i}':a.x[:,a.at0[i]:a.at0[i+1]].cpu().numpy().astype(np.float32) for i in range(a.nm)},**{f'{k}{i}':getattr(m,k) for i,m in enumerate(a.ms) for k in ('X','T','SF','ten')})
    now_=[-1.]
    def levels(v):   # 'part of a name:0 to 1' for each muscle that works, joined by |; the rest stay slack
        e=torch.full((len(P),a.nm),.03,dtype=D,device=a.dev)
        if any(a.full): e[:,a.t([any(w in n for w in WALL) for n in a.names],torch.bool)]=STAND
        for q in filter(None,(v or '').split('|')): k,w=q.split(':');i=a.t([k in n for n in a.names],torch.bool);e[:,i]=e[:,i].clamp(min=float(w))
        return e
    sweep=levels(os.environ.get('SWEEP')) if os.environ.get('SWEEP') or any(a.full) else None   # tension held all through the movement
    def squash():   # the most crushed piece of each muscle, as a share of its own volume
        J=torch.linalg.det(torch.einsum('Zeia,eib->Zeab',a.x[:,a.T],a.g)).amin(0);w=torch.full((a.nm,),9.,dtype=D,device=a.dev).scatter_reduce_(0,a.el,J,'amin');k=w.argsort()[:3].tolist();return 'most squashed',[(a.names[i],round(w[i].item(),2)) for i in k]
    def each(G): n=G.norm(dim=2);q=lambda k:torch.zeros(a.B,a.nm,dtype=D,device=a.dev).index_add_(1,a.mus,n*k);f=q(~a.fixed);r=f/q(a.fixed).clamp(min=5);w=r.amax(0);k=w.argsort(descending=True)[:4].tolist();return [(a.names[i],round(w[i].item(),4)) for i in k]
    if os.environ.get('FROM'):   # carry on from the relaxed first pose of an earlier result
        r=np.load(os.environ['FROM']);n=[str(q) for q in r['names']];a.x=a.t(np.concatenate([r[f'x{n.index(q)}'][:1] for q in a.names],1),D).expand(len(P),-1,-1).clone();a.E=a.t(np.full(len(P),r['now'][0][0]));a.th=a.t(np.tile(np.r_[r['now'][0][1:],np.zeros(1+NJ-len(r['now'][0]))],(len(P),1)));a.f=a.frames(a.E,a.th)
    lev=[levels('')[0]]
    if APART:   # some shapes lie up to 15 mm inside each other as drawn, and that much was let be. Ease them apart before anything moves, by up to APART: what lies deeper keeps the rest, since pushing it all out caught a few spots between two muscles for good. Small stages for the same reason
        full=a.t(a.full,torch.bool);rest_=a.roff.clone();keep=torch.where(full[a.pj]|full[a.mus[a.pt]],rest_,(rest_+APART/1e3).clamp(max=0))
        for q in ((.8,.6,.45,.3,.2,.1,0.) if not os.environ.get('FROM') else (0.,)):
            a.roff=keep+(rest_-keep)*q
            if not os.environ.get('FROM'): G,r,it=a.settle(torch.full((len(P),a.nm),.03,dtype=D,device=a.dev),tol=2e-3);say('eased apart, kept',q,'steps',it,'worst',each(G),*squash())
    G,r,it=a.settle(torch.full((len(P),a.nm),.03,dtype=D,device=a.dev),tol=2e-3);say('at rest steps',it,'worst',each(G));save()
    if sweep is not None:
        for q in (.3,.6,1.): lev[0]=(sweep*q).clamp(min=.03)[0];G,r,it=a.settle((sweep*q).clamp(min=.03),tol=2e-3,maxit=100)
        eff[0]='s';say('tensed',it,'worst',each(G),*squash());save()
    a.tick=lambda at,its:print(f'  {at.min().item():.2f} of a step, {its} steps, {time.time()-t0:.0f} s',flush=True)   # so that a slow step can be told from a stuck one
    while bool(((a.th-to).abs().amax(1)+(a.E-up).abs()>1e-6).any()): n=a.move(up,to,eff=sweep);say(', '.join(f'{k} {v:.1f}' for k,v in zip(('elbow',)+JOINTS,a.th[0].tolist()) if v) or 'arm only','raised',round(a.E.max().item(),1),'steps',n,'touching',a.touching,*squash());save()
    if sweep is not None:   # then other tensions where the movement ends
        for c,v in enumerate(filter(None,os.environ.get('THEN','').split(';'))):
            e=levels(v)
            for q in (.5,1.): G,r,it=a.settle((lev[0]+q*(e-lev[0])).clamp(min=.03),tol=2e-3,maxit=100)
            lev[0]=e[0];eff[0]=f't{c}';now_[0]=r.amax().item();say('then',c,'steps',it,'left',round(now_[0],4),'worst',each(G),*squash());save()
        if os.environ.get('MORE'):   # does what is left over matter? Carry on the slow way and see how far anything still moves
            was=a.x.clone();a.still,a.cgtol,a.patience=None,1e-2,60;G,r,it=a.settle(lev[0].expand(len(P),-1),tol=1e-3,maxit=300);m_=(a.x-was).norm(dim=2)[0]*1e3;say('carried on',it,'left',round(r.amax().item(),4),'worst',each(G),'moved mm: typical %.3f, 95%% %.3f, most %.2f'%(m_.median().item(),m_.quantile(.95).item(),m_.max().item()),[(n,round(m_[a.mus==i].max().item(),2)) for i,n in enumerate(a.names) if m_[a.mus==i].max()>1])
        say('done');sys.exit()
    a.patience=25   # a hard pull can get worse for a dozen steps before it settles
    for q in (0,.1,.3,.6,1):
        if q and not want.any(): break
        G,r,it=a.settle(torch.maximum(torch.minimum(want,a.t(q))[:,None]*on,a.t(.03)),tol=1e-3,maxit=150);now_[0]=r.amax().item();eff[0]=q;say('effort',q,'steps',it,'left',[round(v,4) for v in r.tolist()],'worst',each(G),*squash());save()
    say('done, seconds each',round((time.time()-t0)/len(P),1))
