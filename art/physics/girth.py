"""Upper-arm tape measure from the three-muscle results: hull round biceps, brachialis, triceps and bone."""
import numpy as np,sys
from scipy.spatial import ConvexHull
A=sys.argv[1] if len(sys.argv)>1 else '/mnt/project-files/muscle-physics/arm/'
H=np.array([.097,-.282,0]);H/=np.linalg.norm(H);F=np.array([0,0,1.]);S=np.cross(H,F)
z=np.load('/mnt/project-files/muscle-physics/sets/shoulder-set-3.npz');h=z[f"bv{[str(b) for b in z['bones']].index('right humerus')}"].astype(float)
top,bot=(h@H).min(),(h@H).max()
def run(d,n=3):
    P=np.concatenate([d[f'x{i}'][np.unique(d[f'SF{i}'])] for i in range(n)]+[h]).astype(float);o=[]
    for f in np.arange(.4,.86,.05):
        c=top+f*(bot-top);q=P[abs(P@H-c)<.006];q=np.c_[q@F,q@S];o.append(ConvexHull(q).area*100)
    return np.array(o)
if __name__=='__main__':
    print('share down the arm',np.arange(.4,.86,.05).round(2));R={}
    for q in (0,45,90):
        for k in ('relaxed','flexed'): R[q,k]=run(np.load(f'{A}arm_{q}_{k}.npz'));print(q,k,R[q,k].round(1),'max',R[q,k].max().round(1))
    print('mid relaxed hanging',R[0,'relaxed'][2].round(1),'-> widest tensed at 90',R[90,'flexed'].max().round(1),'widest to widest',R[0,'relaxed'].max().round(1))
