"""Brings an older packed set up to date from a batch made with the newer one: python mend.py older.npz batch-folder[,another] out.npz
Shapes come from the older set (they must be the same mesh); what each muscle holds on to and its fibres come from the batch's first person, turned back from that person's build. Holds only the muscles the batches have. Prints a sum of each part to compare."""
import sys,json,hashlib,numpy as np
old,folders,out=sys.argv[1:4];z=np.load(old);names=[str(n) for n in z['names']];o={k:z[k] for k in z.files if k=='bones' or k[:2] in ('bv','bf')};got=[]
edge=lambda x,T:np.stack([x[T[:,c]]-x[T[:,0]] for c in (1,2,3)],2)
for f in folders.split(','):
    b=np.load(f+'/'+json.load(open(f+'/jobs.json'))[0]['set']);assert (b['bones']==z['bones']).all()
    for i,n in enumerate(map(str,b['names'])):
        if n in got: continue
        j=names.index(n);a=len(got);got.append(n);T=b[f'T{i}'];X=z[f'X{j}'];assert np.array_equal(T,z[f'T{j}']),n
        o[f'X{a}']=X
        for k in ('T','end','on','flow','phi'):
            if f'{k}{i}' in b.files: o[f'{k}{a}']=b[f'{k}{i}']
        F=edge(b[f'X{i}'].astype(float),T)@np.linalg.inv(edge(X.astype(float),T));v=np.linalg.solve(F,b[f'fib{i}'].astype(float)[...,None])[...,0];o[f'fib{a}']=(v/np.linalg.norm(v,axis=1,keepdims=True)).astype(np.float32)
o['names']=np.array(got);np.savez_compressed(out,**o)
s=lambda ks:hashlib.sha256(b''.join(np.ascontiguousarray(o[k]).tobytes() for k in ks)).hexdigest()[:16];N=range(len(got))
print(len(got),'muscles; bones',s(sorted(k for k in o if k[:2] in ('bv','bf'))),'shapes',s([f'X{i}' for i in N]),'holds',s([f'{k}{i}' for i in N for k in ('T','end','on')]),'fibres, rough',[round(float(np.abs(o[f'fib{i}']).sum()),1) for i in N][:5])
