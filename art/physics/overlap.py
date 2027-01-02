"""How deep muscles lie in each other and in bone, step by step: python overlap.py set.npz folder-of-steps [how many of the last]. Runs on the processor."""
import sys,glob,os,numpy as np,torch;torch.set_num_threads(1);from body import Body,D
z=np.load(sys.argv[1]);F=sorted(glob.glob(sys.argv[2]+'/up*.npz'),key=os.path.getmtime);r=np.load(F[0]);names=[str(n) for n in r['names']];s=Body(z,'|'.join(names),1,dev='cpu',palm=any(np.load(f)['now'][0][10] for f in F[-1:]));ix=[names.index(n) for n in s.names]
for f in F[-int(sys.argv[3]) if len(sys.argv)>3 else 0:]:
    r=np.load(f);X=torch.as_tensor(np.concatenate([r[f'x{i}'][:1] for i in ix],1),dtype=D);s.find(X);g=s.gaps(X)[0][0];h=(-g[g<0]*1e3);e=-(g-s.roff)[g<s.roff]*1e3;fr=s.frames(s.t([r['now'][0][0]]),s.t(r['now'][0][1:])[None]);b=0;o=''
    for q,grid,lo,i,off in s.solid:
        R,t=fr[q];d=(off-s.look(grid,lo,(X[:,i]-t[:,None])@R)).clamp(min=0)[0]*1e3;b+=int((d>3).sum())
        if d.max()>3: o+=f' {s.names[int(s.mus[i[d.argmax()]])][:18]} {float(d.max()):.1f}'
    k=lambda v:f'{(v>2).sum()} over 2 mm, {(v>4).sum()} over 4, most {v.max():.1f}'
    print(f"raise {r['now'][0][0]:.0f} elbow {r['now'][0][1]:.0f} e{str(r['effort'])}: in muscle {k(h)}; beyond rest {k(e)}; in bone over 3 mm {b}:{o}",flush=True)
