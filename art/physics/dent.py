"""How far the belly's front wall lies in front of (+) or behind (-) a straight line from its top to its bottom, in mm at nine heights from the top: python dent.py set.npz result.npz [more ...]"""
import sys,numpy as np
for p in sys.argv[2:]:
    d=np.load(p);N=[str(n) for n in d['names']];out=[]
    s=np.load(sys.argv[1]);M=[str(n) for n in s['names']]
    for n in ('Rectus abdominis muscle.r','External abdominal oblique muscle.r','Transversus abdominis muscle.r'):
        if n not in N: continue
        X=s[f"X{M.index(n)}"];x=d[f'x{N.index(n)}'][0];k=(X[:,0]<.05)&(X[:,2]>.05);a,b=X[k],x[k]
        top,bot=[(b[abs(a[:,1]-np.quantile(a[:,1],q))<.012]).mean(0) for q in (.97,.03)];ax=(bot-top)/np.linalg.norm(bot-top);side=np.array([1.,0,0])
        f=np.cross(ax,side);f/=np.linalg.norm(f);h=(b-top)@f;t=(b-top)@ax/np.linalg.norm(bot-top);h0=[h[abs(t-q)<.05].mean()*1e3 for q in np.arange(.1,.95,.1)];out.append((n[:12],np.round(h0,0).tolist()))
    print(p,out)
