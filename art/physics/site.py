import types,numpy as np,trimesh
exec(open('muscle.py').read().split("H=globals()")[0].replace("import pypardiso",""),globals()) if 0 else None
HAX=np.array([.097,-.282,0]);HAX/=np.linalg.norm(HAX);SHO=np.array([.165,.525,-.03]);side=np.cross(HAX,[0,0,1.])
def sec(ms,s):
    P=[];A=0
    for x,f in ms:
        c=trimesh.Trimesh(x,f,process=False).section(HAX,SHO+HAX*s)
        if c is None: continue
        for d in c.discrete: P.append(d);u,w=(d-SHO)@side,d[:,2];A+=abs(np.sum(u*np.roll(w,-1)-w*np.roll(u,-1)))/2
    P=np.concatenate(P);return A*1e4,np.ptp(P[:,2])*1e3,np.ptp((P-SHO)@side)*1e3
# study: from 60% of the way acromion to lateral epicondyle, to 5 cm further down. Acromion sits about 2 cm above the humeral head centre.
L=.30
for g in (0,90):
    r,f=[np.load(f'pair_{g}_{k}.npz') for k in('relaxed','flexed')]
    for who in ('biceps','both'):
        for off in (0,.01,.02,.03,.04,.05):
            s=.6*(L+.02)-.02+off;o=[sec([(d['x0'],d['SF0'])]+([(d['x1'],d['SF1'])] if who=='both' else []),s) for d in(r,f)]
            print(g,who,f'60%+{off*100:.0f}cm','area %.1f>%.1f thick %.0f>%.0f width %.0f>%.0f'%(o[0][0],o[1][0],o[0][1],o[1][1],o[0][2],o[1][2]))
