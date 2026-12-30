"""Biceps, brachialis and triceps through a curl (or the ones ONLY names). What works on the way up is WORK, biceps and brachialis unless told otherwise; the rest stay relaxed. Each is solved against the other's latest shape, a few rounds until they agree."""
import os,sys,time,types,numpy as np
src=compile(open('muscle.py').read(),'muscle.py','exec');A=[]
NAMES=os.environ.get('ONLY','biceps,brachialis,triceps').split(',');WORK=os.environ.get('WORK','biceps,brachialis').split(',');OUT='pair' if len(NAMES)==2 else os.environ.get('OUT','arm')
for n in NAMES:
    m=types.ModuleType(n);m.NAME=n;m.NEAR=NAMES;exec(src,m.__dict__);A.append(m);print(n,'orientation',np.sign(__import__('trimesh').Trimesh(m.X,m.SF,process=False).volume))
degs=[int(q) for q in sys.argv[1].split(',')];x=[m.X.copy() for m in A];th=0;t=time.time();res={}
ALL=range(len(A));others=lambda i:[(x[j],A[j].SF) for j in ALL if j!=i];act_=lambda i,a:a if A[i].NAME in WORK else .03
def rounds(x,act,n):
    for k in range(n):
        old=[q.copy() for q in x];out=[]
        for i in ALL[::-1]:
            A[i].set_obs(*others(i));x[i],G,r,_=A[i].go(x[i],th,act_(i,act)*A[i].fl(x[i]));out.append((i,G,r))
        mv=max(np.abs(a-b).max() for a,b in zip(x,old))*1e3
        if mv<.3: break
    return {i:(G,r) for i,G,r in out},mv
def save(name,deg,tag,y,o,mv):
    for i,m in enumerate(A): m.report(f'{deg} {tag} {m.NAME}',y[i],*o[i])
    print('   still moving',round(mv,2),'mm,',round(time.time()-t),'s',flush=True)
    np.savez(name+'.tmp.npz',**{f'{k}{i}':getattr(m,k) for i,m in enumerate(A) for k in('X','T','SF','ten')},**{f'x{i}':y[i] for i in ALL});os.replace(name+'.tmp.npz',name+'.npz')
if sys.argv[2]=='relaxed':
    for deg in degs:
        while th<deg:
            new=min(th+7.5,deg)
            for i in ALL[::-1]: A[i].set_obs(*others(i));x[i],_,_=A[i].advance(x[i],th,new)
            th=new
        o,mv=rounds(x,.03,3);save(f'{OUT}_{deg}_relaxed',deg,'relaxed',x,o,mv)
else:       # each angle on its own, starting from its relaxed shape, so angles can run side by side
    for deg in degs:
        f=f'{OUT}_{deg}_relaxed.npz'
        while not os.path.exists(f): time.sleep(2)
        d=np.load(f);x=[d[f'x{i}'] for i in ALL];th=deg
        for a in (.1,.3,.6,1.): o,mv=rounds(x,a,4 if a==1 else 1)
        save(f'{OUT}_{deg}_flexed',deg,'flexed',x,o,mv)
