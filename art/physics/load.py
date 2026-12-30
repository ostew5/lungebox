import numpy as np,scipy.sparse as s,scipy.sparse.csgraph as g,glob,os
U=0.11 # metres per model unit
HERE=os.path.dirname(os.path.abspath(__file__))
def parts():
    ref=glob.glob(os.path.join(os.environ.get('REF',os.path.join(HERE,'../bodies/ref')),'src_m','*.OBJ'))
    if not ref: d=np.load(os.path.join(HERE,'data','arm.npz'));return lambda c:(d[f'v{c}'],d[f'f{c}'])   # just the arm, so other computers don't need the whole model
    V=[];F=[]
    for l in open(ref[0],errors='ignore'):
        if l.startswith('v '): V.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('f '):
            i=[int(t.split('/')[0]) for t in l.split()[1:]]
            F+=[[i[0]-1,i[k]-1,i[k+1]-1] for k in range(1,len(i)-1)]
    V=np.array(V);F=np.array(F)
    n,l=g.connected_components(s.coo_matrix((np.ones(len(F)*2),(np.r_[F[:,0],F[:,1]],np.r_[F[:,1],F[:,2]])),shape=(len(V),)*2),directed=False)
    fl=l[F[:,0]]
    def get(c):
        f=F[fl==c];u,inv=np.unique(f,return_inverse=True);return V[u]*U,inv.reshape(-1,3)
    return get
