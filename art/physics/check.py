"""Does the graphics card give the same shapes as the processor, and how fast? Sizes to try: python check.py 2 16 64"""
import os,sys,time,types,numpy as np,torch
os.chdir(os.path.dirname(os.path.abspath(__file__)));from gpu import *
sizes=[int(q) for q in sys.argv[1:]] or [2,16,64];d=np.load('data/check.npz');m=types.ModuleType('biceps');m.NAME='biceps';m.NEAR=('brachialis',);sys.argv=['x'];exec(open('muscle.py').read(),m.__dict__)
assert m.X.shape==d['X'].shape and np.allclose(m.X,d['X'],atol=1e-6),'the mesh came out different on this computer, so shapes cannot be compared'
sd=[]
for a in (0,90): m.set_obs((d[f'n{a}'],d['nf']));sd.append((m.sdf,m.dg,m.lo))
for B in sizes:
    k=[i%2 for i in range(B)];b=Batch(m,B,[sd[i] for i in k]);x0=torch.tensor(np.stack([d[f'x{(0,90)[i]}'] for i in k]),device=b.dev);t=time.time()
    x,G,r,it=b.newton(x0,torch.full((B,),.1,dtype=D,device=b.dev),cgtol=1e-2);dt=time.time()-t;x=x.cpu().numpy()
    print(b.dev,B,'positions',round(dt,1),'s,',round(dt/B,2),'s each, furthest from the processor answer',round(max(np.abs(x[i]-d[f'y{(0,90)[k[i]]}']).max() for i in range(B))*1e3,3),'mm, steps',it,flush=True)
