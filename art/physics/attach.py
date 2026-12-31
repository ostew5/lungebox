"""Finds both ends of every solid muscle and which way its fibres run: python attach.py fitted.npz folder attachments.txt
Ends come from the set's own marks on the bones where it has them, else from where the muscle touches bone. Adds them to each file in the folder.
end 0 none, 1 first, 2 second. on: which bone a held point rides on (number in `bones`), -1 the middle line of the body, -2 nothing hard (skin or a sheet of tendon)."""
import sys,os,glob,json,numpy as np,scipy.sparse as sp,scipy.sparse.linalg as sl
from multiprocessing import Pool
from scipy.sparse.csgraph import dijkstra,connected_components
from scipy.spatial import cKDTree
from lineup import surface
from body import group
NEAR=.0035
SPINE=' vertebra';BY_HAND={   # where the marks cover only a small part of the muscle: which bones each end takes (parts of names)
 'Latissimus dorsi':((SPINE,'sacrum','hip bone','twelfth rib','eleventh rib','tenth rib','middle line'),('humerus',)),
 'part of trapezius':((SPINE,'occipital','middle line'),('scapula','clavicle')),'Sternocostal head of pectoralis':(('body of organ','manubrium'),('humerus',)),'Clavicular head of pectoralis':(('clavicle',),('humerus',)),
 'Gluteus maximus':(('hip bone','sacrum','coccyx'),('femur','outer band')),   # two patches of 22 and 13 points left it flopping: it also starts on the sacrum and tailbone, and most of it ends in the band down the outside of the thigh
 'Rectus abdominis':(('hip bone',),('costal cartilage','xiphoid','body of organ'))}
RIDES={'Short head of biceps brachii':'right radius','Rhomboid minor':'seventh cervical vertebra'}   # where an end runs into another muscle's tendon or stops just short: what it moves with
JOINS=(   # textbook ends of the arm and shoulder muscles (first, second), checked after everything else; None leaves an end as found
 ('Long head of biceps brachii','right scapula','right radius'),('Short head of biceps brachii','right scapula','right radius'),('Brachialis','right humerus','right ulna'),('Coracobrachialis','right scapula','right humerus'),
 ('Lateral head of triceps','right humerus','right ulna'),('Medial head of triceps','right humerus','right ulna'),('Long head of triceps','right scapula','right ulna'),('pectoralis major',None,'right humerus'),('Latissimus',None,'right humerus'),
 ('Teres m','right scapula','right humerus'),('spinatus','right scapula','right humerus'),('Subscapularis','right scapula','right humerus'),('part of deltoid',None,'right humerus'),('Transverse part of trap',None,'right scapula'),
 ('Short head of biceps femoris','right femur','right fibula'),('Extensor carpi radialis longus','right humerus','right second metacarpal bone'),('Extensor carpi radialis brevis','right humerus','right third metacarpal bone'),
 ('Ulnar head of flexor carpi ulnaris','right ulna','right pisiform bone'),('Humeral head of extensor carpi ulnaris','right humerus','right fifth metacarpal bone'),('Fibularis brevis','right fibula','right fifth metatarsal bone'),('Extensor digitorum longus','right fibula','right lateral cuneiform bone'),('Posterior belly of digastric','right temporal bone','hyoid bone'))
NOT={'Iliocostalis':((0,2),),'Sternothyroid':((0,3),),'Palmaris longus':((1,8),),'Flexor carpi radialis':((2,1),),'Extensor digiti minimi':((2,1),),'Extensor indicis':((1,8),)}   # ends found where that muscle only passes by: (which end, 0 for both; moving piece the bone belongs to)
def grads(X,T):
    D=np.stack([X[T[:,i]]-X[T[:,0]] for i in (1,2,3)],2);V=np.linalg.det(D)/6;G=np.linalg.inv(D);return np.concatenate([-G.sum(1,keepdims=True),G],1),V
def start(a,marks):
    global BP,BI,BN,MK,PT
    d=np.load(a);BN=[str(q) for q in d['bones']];P=[surface(d[f'bv{i}'].astype(float),d[f'bf{i}'],3000) for i in range(len(BN))];BI=np.repeat(np.arange(len(BN)),3000);BP=cKDTree(np.concatenate(P))
    names=[str(q) for q in d['marks']];on=[str(q) for q in d['on']];MK={};PT={}
    for l in open(marks,encoding='utf-8-sig'):
        c=l.rstrip('\n').split('\t')
        if len(c)>=6 and c[1] in names:
            i=names.index(c[1]);PT[c[1]]=d[f'mv{i}'].astype(float) if len(d[f'mv{i}'])>200 else surface(d[f'mv{i}'].astype(float),d[f'mf{i}'],400)
            if float(c[5])<8: MK.setdefault(c[0],[]).append((c[1],BN.index(on[i]) if on[i] in BN else -2,1 if c[3]=='origin' else 2))
def one(p):
    z=np.load(p);X=z['X'].astype(float);T=z['T'].astype(int);name=str(z['name']);g,V=grads(X,T);b=V<0;T[b]=T[b][:,[0,2,1,3]];g,V=grads(X,T);N=len(X);s4=np.concatenate([T[:,[0,2,1]],T[:,[0,1,3]],T[:,[0,3,2]],T[:,[1,2,3]]]);_,i,n=np.unique(np.sort(s4,1),axis=0,return_index=True,return_counts=True);SF=s4[i[n==1]];sf=np.zeros(N,bool);sf[SF]=True
    e=np.unique(np.sort(np.concatenate([T[:,[a,b]] for a in range(4) for b in range(a)]),1),axis=0);W=sp.csr_matrix((np.linalg.norm(X[e[:,0]]-X[e[:,1]],axis=1),e.T),(N,N));k,lab=connected_components(W,directed=False);h=np.median(W.data)
    bd,bi=BP.query(X);bi=BI[bi];touch=sf&(bd<NEAR);end=np.zeros(N,int);on=np.full(N,-2);how=[];moved=[]
    hand=next((v for q,v in BY_HAND.items() if q in name),None)
    for s,B in enumerate(hand or (),1):
        for b in B: m=(end==0)&((sf&(np.abs(X[:,0])<.004)&(np.abs(X[:,1]-X[:,1].mean())>-1)) if b=='middle line' else sf&(X[:,0]>np.quantile(X[:,0],.94)) if b=='outer band' else touch&np.array([b in q for q in BN])[bi]);end[m]=s;on[m]=-1 if b=='middle line' else -2 if b=='outer band' else bi[m]
    for patch,bone,side in [] if hand else MK.get(name,[]):
        q=cKDTree(PT[patch]).query(X)[0];m=sf&((q<max(.002,.45*h))|(touch&(bi==bone)&(q<.012)))&(end==0)
        if m.sum()<4: m=sf&(end==0)&(q<=np.partition(np.where(sf,q,9),4)[4])&(q<.012)
        end[m]=side;on[m]=bone
    for c in range(k):
        me=lab==c
        if me.sum()<4: continue
        have=[((end==s)&me).sum()>=3 for s in (1,2)];w=''
        if not any(have):   # no marks: split the bones it touches into the two groups furthest apart
            B=[b for b in np.unique(bi[touch&me]) if (touch&me&(bi==b)).sum()>=3];C=np.array([X[touch&me&(bi==b)].mean(0) for b in B])
            if len(B)>=2:
                D=((C[:,None]-C[None])**2).sum(2);i,j=np.unravel_index(D.argmax(),D.shape);t=(C-C[i])@(C[j]-C[i])/D[i,j]
                for b,s in zip(B,t): m=touch&me&(bi==b);end[m]=1 if s<.5 else 2;on[m]=b
                w='bones'
            else:
                o=np.where(me)[0];u=o[dijkstra(W,False,o[0])[o].argmax()];du=dijkstra(W,False,u);v=o[du[o].argmax()];dv=dijkstra(W,False,v);t=du/(du+dv+1e-9);L=du[v]
                for s,q in ((1,du),(2,dv)):
                    m=me&sf&(q<max(.12*L,1.5*h));end[m]=s;n_=m&(bd<NEAR);on[m]=np.where(bd<NEAR,bi,np.where(np.abs(X[:,0])<.004,-1,-2))[m]
                w='length'
        elif not all(have):   # one end marked: the other is the bone, or the middle line, far along from it
            s=2 if have[0] else 1;d=dijkstra(W,False,np.where((end==3-s)&me)[0],min_only=True);L=d[me].max();mid=sf&(np.abs(X[:,0])<.004)
            has=np.unique(on[(end==3-s)&me]);w='far bone'
            for near,far in ((NEAR,.55),(.007,.75),(.012,.85)):   # another bone first, looking a little wider if none touches: the shape's skin can sit off its tendon's bone
                m=me&sf&(end==0)&(bd<near)&~np.isin(bi,has)&(d>far*L)
                if m.sum()>=3: break
            if m.sum()>=3: on[m]=bi[m]
            else: m=me&(end==0)&(touch|mid)&(d>.55*L);on[m]=np.where(touch,bi,-1)[m];w='far bone' if m.sum()>=3 else 'far end'
            if m.sum()<3: m=me&sf&(end==0)&(d>.88*L)
            end[m]=s
        else: w='marks'
        how.append(w)
    for c in range(k):   # an end held by only a few points tears: spread it to the skin around it
        me=np.where((lab==c)&sf)[0];need=min(12,max(4,len(me)//12))
        for t in (1,2):
            H=me[end[me]==t];F=me[end[me]==0]
            if not len(H) or len(H)>=need or len(F)<need: continue
            q,j=cKDTree(X[H]).query(X[F]);o=np.argsort(q)[:need-len(H)];end[F[o]]=t;on[F[o]]=on[H[j[o]]]
    for q,b in RIDES.items():
        if q in name: on[on==-2]=BN.index(b)
    for q,b1,b2 in JOINS:
        if q not in name: continue
        for t,b in ((1,b1),(2,b2)):
            if not b: continue
            db=cKDTree(BP.data[BI==BN.index(b)]).query(X)[0];E=end==t;good=E&(db<.015)
            if good.sum()<3: good=sf&(end!=3-t)&(db<=np.partition(np.where(sf&(end!=3-t),db,9),12)[12]);moved.append([t,round(float(db[good].max()*1e3),1)])
            end[E]=0;on[E]=-2;end[good]=t;on[good]=BN.index(b)
    gr=np.array([group(b) for b in BN]);bans=next((v for q,v in NOT.items() if q in name),())
    for t,b_ in bans: w=(end>0 if not t else end==t)&(on>=0)&(gr[on]==b_);end[w]=0;on[w]=-2
    if k==1 and (end==1).any() and (end==2).any():   # ends far too close together for the muscle's length: one mark is off, so that end goes to where its bone is touched further away
        short=dijkstra(W,False,np.where(end==2)[0],min_only=True);span=short.max();moved.append(['apart',round(float(np.median(short[end==1])/span),2)])
        if 'Short head of biceps femoris' in name: b=on[end==1][0];db=cKDTree(BP.data[BI==b]).query(X)[0];good=sf&(short>.4*span)&(db<.008)&(end==0);end[end==1]=0;end[good]=1;on[good]=b
    for c in range(k):   # held points of a piece's two ends stay clear of each other, or the sliver of muscle between them is crushed when the bones move
        me=lab==c;room=min(max(.006,1.5*h),.2*np.linalg.norm(np.ptp(X[me],0)))
        for _ in range(3):
            A_,B_=(end==1)&me,(end==2)&me
            if not A_.any() or not B_.any(): break
            da=cKDTree(X[A_]).query(X)[0];db=cKDTree(X[B_]).query(X)[0];drop=(A_&(db<room))|(B_&(da<room))
            if not drop.any() or (A_&~drop).sum()<3 or (B_&~drop).sum()<3: break
            end[drop]=0;on[drop]=-2
    for c in range(k):   # a piece still without two ends is held at its two far tips
        me=lab==c;hs=[((end==s)&me).any() for s in (1,2)]
        if all(hs): continue
        o=np.where(me)[0];u=o[dijkstra(W,False,o[0])[o].argmax()];du=dijkstra(W,False,u);v=o[du[o].argmax()];dv=dijkstra(W,False,v)
        for s,q in ((1,du),(2,dv)): m=me&(q<=np.partition(q[me],min(3,me.sum()//3))[min(3,me.sum()//3)]);end[me&(end==s)]=0;end[m]=s;on[m]=np.where(bd<NEAR,bi,-2)[m]
        how.append('tips')
    gr=np.array([group(b) for b in BN]);of=np.where(on>=0,gr[on],4)
    for c in range(k):   # where a joint lies between the two ends, the wider one keeps clear of the other: held right up to it, the muscle over the joint has no room to give
        me=lab==c;e_=[np.where(me&(end==t))[0] for t in (1,2)]
        if not all(len(q) for q in e_) or set(of[e_[0]])&set(of[e_[1]]): continue
        big,small=(0,1) if len(e_[0])>=len(e_[1]) else (1,0);dd=dijkstra(W,False,e_[small],min_only=True);span=dd[me].max();cut=e_[big][dd[e_[big]]<min(.06,.25*span)]
        if len(e_[big])-len(cut)>=12: end[cut]=0;on[cut]=-2;moved.append(['cleared',len(cut)])
    fix=end>0;a1=[((end==1)&(lab==c)).any() and ((end==2)&(lab==c)).any() for c in range(k)];I=np.repeat(T,4,1).ravel();J=np.tile(T,(1,4)).ravel();L=sp.csr_matrix((np.einsum('eia,eja,e->eij',g,g,V).ravel(),(I,J)),(N,N))+1e-12*sp.eye(N);phi=np.where(end==2,1.,0.)
    if (~fix).any(): phi[~fix]=sl.spsolve(L[~fix][:,~fix].tocsc(),-L[~fix][:,fix]@phi[fix])
    q_=np.linalg.norm(np.einsum('eia,ei->ea',g,phi[T]),axis=1);still=np.zeros(N);np.maximum.at(still,T.ravel(),np.repeat(q_,4));m=~fix&sf&(still<.12*np.average(q_,weights=V))&(bd<.006)&(dijkstra(W,False,np.where(fix)[0],min_only=True)>.02)   # long strands no pull runs through (dead ends) spring loose: where they lie on bone, they are held there
    gr=np.array([group(b) for b in BN]);side=np.zeros(N,int)
    for t in (1,2): w=end==t;side[np.isin(gr[bi],np.unique(np.where(on[w]>=0,gr[on[w]],4)))]=t   # only on a bone that moves with one of its ends, or it would tie down a muscle that must slide past
    m&=side>0
    for t,b_ in bans: m&=~(((side==t)|(not t))&(gr[bi]==b_))
    for t in (1,2):   # and well away from the other end, or the muscle between them is crushed when the joint bends
        w=np.where(end==3-t)[0]
        if len(w) and len(set(gr[on[on>=0]]))>1: m&=~((side==t)&(dijkstra(W,False,w,min_only=True)<max(.07,.45*np.ptp(X,0).max())))
    if m.any(): end[m]=side[m];on[m]=bi[m];fix=end>0;phi=np.where(end==2,1.,0.);phi[~fix]=sl.spsolve(L[~fix][:,~fix].tocsc(),-L[~fix][:,fix]@phi[fix])
    G=np.einsum('eia,ei->ea',g,phi[T]);flow=np.linalg.norm(G,axis=1);psi=phi   # flow: how much pull squeezes through each spot, which shows where it narrows to tendon
    for q in range(12):   # fibres: even spacing from end to end, so they run straight for a small attachment instead of all changing right beside it
        w=np.linalg.norm(np.einsum('eia,ei->ea',g,psi[T]),axis=1);w=np.clip(w/np.average(w,weights=V),.03,30)**2;K=sp.csr_matrix((np.einsum('eia,eja,e->eij',g,g,V*w).ravel(),(I,J)),(N,N))+1e-12*sp.eye(N);u=psi.copy();u[~fix]=sl.spsolve(K[~fix][:,~fix].tocsc(),-K[~fix][:,fix]@psi[fix]);psi=(psi+u)/2 if q else (2*psi+u)/3
    phi=psi;G=np.einsum('eia,ei->ea',g,phi[T]);n=np.linalg.norm(G,axis=1);ok=n>.08*np.average(n,weights=V);c=X[T].mean(1);A=G/np.maximum(n,1e-9)[:,None]
    if not ok.all() and ok.any(): A[~ok]=A[ok][cKDTree(c[ok]).query(c[~ok])[1]]
    free=~fix[T].all(1)&ok;q=np.where(free)[0] if free.any() else np.arange(len(T));o=q[np.argsort(n[q])];w=np.cumsum(V[o]);L_=1/max(n[o[np.searchsorted(w,w[-1]/2)]],1);area=V.sum()/max(L_,1e-6)
    np.savez_compressed(p,X=X.astype(np.float32),T=T.astype(np.int32),name=name,end=end.astype(np.int8),on=on.astype(np.int16),fib=A.astype(np.float32),flow=(flow*max(L_,1e-6)).astype(np.float32),phi=phi.astype(np.float32))
    return dict(name=name,how=sorted(set(how)),pieces=k,loose=int(k-sum(a1)),held=[int((end==1).sum()),int((end==2).sum())],bones=[sorted({BN[b] if b>=0 else ('middle line' if b==-1 else 'soft') for b in np.unique(on[end==s])}) for s in (1,2)],moved=moved,strands=int(m.sum()),fibre_mm=round(L_*1e3),cm3=round(V.sum()*1e6,1))
def safe(p):
    try: return one(p)
    except Exception as e: return dict(name=os.path.basename(p),why=type(e).__name__+': '+str(e)[:90])
if __name__=='__main__':
    a,b,m=sys.argv[1:4]
    with Pool(int(os.environ.get('JOBS',4)),start,(a,m)) as p:
        R=[]
        for r in p.imap_unordered(safe,sorted(glob.glob(os.path.join(b,'[0-9]*.npz')))): R.append(r);print(json.dumps(r),flush=True)
    json.dump(sorted(R,key=lambda r:r['name']),open(os.path.join(b,'ends.json'),'w'),indent=0)
