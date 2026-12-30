"""Biceps and brachialis through a curl. Each is solved against the other's latest shape, a few rounds until they agree."""
import sys,time,types,numpy as np
src=compile(open('muscle.py').read(),'muscle.py','exec');A=[]
for n in('biceps','brachialis'):
    m=types.ModuleType(n);m.NAME=n;exec(src,m.__dict__);A.append(m);print(n,'orientation',np.sign(__import__('trimesh').Trimesh(m.X,m.SF,process=False).volume))
degs=[int(q) for q in sys.argv[1].split(',')];x=[m.X.copy() for m in A];th=0;t=time.time();res={}
def swap(x): A[0].set_obs((x[1],A[1].SF));A[1].set_obs((x[0],A[0].SF))
def rounds(x,act,n):
    for k in range(n):
        old=[q.copy() for q in x];out=[]
        for i in (1,0):
            A[1-i].__dict__;A[i].set_obs((x[1-i],A[1-i].SF));x[i],G,r,_=A[i].go(x[i],th,act*A[i].fl(x[i]));out.append((i,G,r))
        mv=max(np.abs(a-b).max() for a,b in zip(x,old))*1e3
        if mv<.3: break
    return {i:(G,r) for i,G,r in out},mv
def save(name,deg,tag,y,o,mv):
    for i,m in enumerate(A): m.report(f'{deg} {tag} {m.NAME}',y[i],*o[i])
    print('   still moving',round(mv,2),'mm,',round(time.time()-t),'s',flush=True)
    np.savez(name+'.tmp.npz',**{f'{k}{i}':getattr(m,k) for i,m in enumerate(A) for k in('X','T','SF','ten')},**{f'x{i}':y[i] for i in (0,1)});__import__('os').replace(name+'.tmp.npz',name+'.npz')
if sys.argv[2]=='relaxed':
    for deg in degs:
        while th<deg:
            new=min(th+7.5,deg)
            for i in (1,0): A[i].set_obs((x[1-i],A[1-i].SF));x[i],_,_=A[i].advance(x[i],th,new)
            th=new
        o,mv=rounds(x,.03,3);save(f'pair_{deg}_relaxed',deg,'relaxed',x,o,mv)
else:       # each angle on its own, starting from its relaxed shape, so angles can run side by side
    import os
    for deg in degs:
        f=f'pair_{deg}_relaxed.npz'
        while not os.path.exists(f): time.sleep(2)
        d=np.load(f);x=[d['x0'],d['x1']];th=deg
        for a in (.1,.3,.6,1.): o,mv=rounds(x,a,4 if a==1 else 1)
        save(f'pair_{deg}_flexed',deg,'flexed',x,o,mv)
