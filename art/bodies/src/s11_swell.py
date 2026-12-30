"""Step 11. Bakes the muscle swell: which muscles lie under each point of the light mesh and how thick they are there, the line each muscle
pulls along, and two pose correctives (bent elbow girth, neck corner with the arms overhead). Writes data/swell.json, then puts it in
ui/person.js (repack.py). The thickness is measured on the reference muscle models fitted to our bodies (m2.npz, f2.npz, mfit.npz, ffit.npz,
not in this repo; set REF to their folder). Nothing of their surfaces is kept. See SOURCES.md."""
import os, sys, json, base64, subprocess; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import numpy as np, scipy.sparse as sp
from scipy.sparse.csgraph import dijkstra
from numba import njit
from swell_muscles import M, ACT
REF = os.environ.get('REF', HERE + '/../ref')
subprocess.run(['node', HERE + '/s11_dump.js'], check=True)
D = json.load(open(HERE + '/../work/swell_dump.json')); B = D['bones']; bi = {b: i for i, b in enumerate(B)}; F = np.array(D['index']).reshape(-1, 3)
bone = np.array(D['bone']).reshape(-1, 4); W = np.array(D['weight']).reshape(-1, 4) / 255.; n = len(W)
# ---------- the app's vertex shader in numpy
def body(k):
    b=D['bodies'][k]; return np.array(b['P']).reshape(-1,3),np.array(b['N']).reshape(-1,3),np.array(b['C']).reshape(-1,2),np.array(b['J']),b['poses']
def qrot(q,v): t=2*np.cross(q[...,:3],v); return v+q[...,3:]*t+np.cross(q[...,:3],t)
def skin(P,N,C,J,pose,both=False):
    Q=np.array(pose['Q']); H=np.array(pose['H']); t=H-qrot(Q,J)
    def mul(a,b): av,aw,bv,bw=a[...,:3],a[...,3:],b[...,:3],b[...,3:]; return np.concatenate([aw*bv+bw*av+np.cross(av,bv),aw*bw-(av*bv).sum(-1,keepdims=True)],-1)
    Dq=0.5*mul(np.c_[t,np.zeros(len(t))],Q)
    q=Q[bone]; e=Dq[bone]; s=np.where((q*q[:,:1]).sum(2,keepdims=True)<0,-1.,1.); s[:,0]=1
    r=(W[:,:,None]*s*q).sum(1); d=(W[:,:,None]*s*e).sum(1); l=np.linalg.norm(r,axis=1,keepdims=True); r/=l; d/=l
    p=qrot(r,P)+2*(r[:,3:]*d[:,:3]-d[:,3:]*r[:,:3]+np.cross(r[:,:3],d[:,:3])); nn=qrot(r,N)
    a=C[:,1:2]
    lp=(W[:,:,None]*(qrot(q,P[:,None,:])+2*(q[:,:,3:]*e[:,:,:3]-e[:,:,3:]*q[:,:,:3]+np.cross(q[:,:,:3],e[:,:,:3])))).sum(1)
    ln=(W[:,:,None]*qrot(q,N[:,None,:])).sum(1)
    p=p*(1-a)+lp*a; nn=nn*(1-a)+ln*a; nn/=np.linalg.norm(nn,axis=1,keepdims=True)
    return (p,nn,r) if both else p
@njit(cache=True)
def hits(o, d, A, B_, C, far):
    """the two nearest crossings of each ray with a surface (inf where none)"""
    out = np.full((len(o), 2), np.inf)
    for i in range(len(o)):
        dx, dy, dz = d[i]
        for t in range(len(A)):
            e1x, e1y, e1z = B_[t, 0]-A[t, 0], B_[t, 1]-A[t, 1], B_[t, 2]-A[t, 2]; e2x, e2y, e2z = C[t, 0]-A[t, 0], C[t, 1]-A[t, 1], C[t, 2]-A[t, 2]
            px, py, pz = dy*e2z-dz*e2y, dz*e2x-dx*e2z, dx*e2y-dy*e2x; det = e1x*px+e1y*py+e1z*pz
            if abs(det) < 1e-14: continue
            sx, sy, sz = o[i, 0]-A[t, 0], o[i, 1]-A[t, 1], o[i, 2]-A[t, 2]; u = (sx*px+sy*py+sz*pz)/det
            if u < 0 or u > 1: continue
            qx, qy, qz = sy*e1z-sz*e1y, sz*e1x-sx*e1z, sx*e1y-sy*e1x; v = (dx*qx+dy*qy+dz*qz)/det
            if v < 0 or u+v > 1: continue
            h = (e2x*qx+e2y*qy+e2z*qz)/det
            if h <= 0 or h > far: continue
            if h < out[i, 0]: out[i, 1] = out[i, 0]; out[i, 0] = h
            elif h < out[i, 1] and h > out[i, 0]+1e-6: out[i, 1] = h
    return out

sm = lambda a, b, v: (lambda t: t*t*(3-2*t))(np.clip((v-a)/(b-a), 0, 1))
h = n//2
# how much thicker the upper arm is made than the reference's biceps and brachialis, found by trial so its girth rises by the published 10.5% (PMC7013868)
ARM = dict(male=6.0, female=0.76)
def build(k):
    P, N, C, J, poses = body(k); tag = dict(male='m', female='f')[k]
    R = np.load(REF + '/%s2.npz' % tag); Y = np.load(REF + '/%sfit.npz' % tag)['Y']; Fr, cr = R['F'], R['c']; fc = cr[Fr[:, 0]]
    keys = {}; inv = np.array([keys.setdefault(tuple(np.floor(p*1e5+0.5).astype(int)), len(keys)) for p in P[:h]]); nu = len(keys)     # numbered as swell.js numbers them: first seen, first
    first = np.zeros(nu, int); first[inv[::-1]] = np.arange(h)[::-1]
    U = P[first]; NU = np.zeros((nu, 3)); np.add.at(NU, inv, N[:h]); NU[U[:, 0] < 2e-4, 0] = 0; NU /= np.linalg.norm(NU, axis=1, keepdims=True)
    half = F[(F < h).all(1)]; Fu = inv[half]
    e = np.vstack([Fu[:, :2], Fu[:, 1:], Fu[:, [0, 2]]]); e = e[e[:, 0] != e[:, 1]]; A = sp.coo_matrix((np.ones(2*len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (nu, nu)).tocsr(); A.data[:] = 1
    As = sp.diags(1/np.maximum(np.asarray(A.sum(1)).ravel(), 1))@A
    nm = len(M); T = np.zeros((nu, nm)); entry = np.full((nu, nm), np.inf); paths = []; S = np.zeros((nu, nm))
    for m, (name, group, pm, pf, gain, path) in enumerate(M):
        j = pm if k == 'male' else pf; tris = Fr[fc == j]; V = Y[np.unique(tris)]
        lo, hi = V.min(0)-0.06, V.max(0)+0.06; sel = np.where(((U > lo) & (U < hi)).all(1))[0]
        hh = hits(U[sel]+0.015*NU[sel], -NU[sel], Y[tris[:, 0]], Y[tris[:, 1]], Y[tris[:, 2]], 0.10)
        two = np.isfinite(hh[:, 1]); one = np.isfinite(hh[:, 0]) & ~two
        T[sel[two], m] = hh[two, 1]-hh[two, 0]; entry[sel[two], m] = hh[two, 0]-0.015; T[sel[one], m] = hh[one, 0]; entry[sel[one], m] = 0
        # its line: ends of the piece along its long axis, and the named places
        Vh = V[V[:, 0] > -0.003]; c = Vh.mean(0); ax = np.linalg.svd(Vh-c, full_matrices=False)[2][0]; t = (Vh-c)@ax; e1 = Vh[t < np.percentile(t, 4)].mean(0); e2 = Vh[t > np.percentile(t, 96)].mean(0)
        jp = lambda b: J[bi[b]]
        def place(w):
            if w[0] == 'mid': return (jp(w[1])+jp(w[2]))/2+w[3:]
            return jp(w[0])+w[1:]
        last = path[-1]; goal = place(last[1]) if isinstance(last[1], tuple) else jp(last[0])
        near, far = (e1, e2) if np.linalg.norm(e1-goal) < np.linalg.norm(e2-goal) else (e2, e1)
        pts = []
        for bone_, w in path:
            p = far if w == 'p0' else near if w == 'p1' else place(w); ab = bone_.split('|'); pts.append((bi[ab[0]], bi[ab[-1]], np.asarray(p, float)))
        paths.append(pts)
        # how far along that line each point of skin is
        Q = np.array([p for _, _, p in pts]); seg = Q[1:]-Q[:-1]; L = np.linalg.norm(seg, axis=1); cum = np.r_[0, np.cumsum(L)]
        best = np.full(nu, np.inf)
        for i in range(len(seg)):
            tt = np.clip((U-Q[i])@seg[i]/max(L[i]**2, 1e-9), 0, 1); d = np.linalg.norm(U-Q[i]-tt[:, None]*seg[i], axis=1); b = d < best; best[b] = d[b]; S[b, m] = (cum[i]+tt[b]*L[i])/cum[-1]
        # and along the piece itself, so the belly is where the flesh is
        a0, a1 = (far, near); ab_ = a1-a0; sp_ = np.clip((U-a0)@ab_/(ab_@ab_), 0, 1); S[:, m] = sp_
    for side_name, sign in (('gastroc_lat', 1), ('gastroc_med', -1)):
        m = [x[0] for x in M].index(side_name); j = M[m][2] if k == 'male' else M[m][3]; cx = Y[np.unique(Fr[fc == j])]; cx = cx[cx[:, 0] > 0][:, 0].mean(); T[:, m] *= sm(-0.008, 0.008, sign*(U[:, 0]-cx))
    present = (entry < 0.05) & (T > 0.002)
    ent = np.where(present, entry, np.inf); outer = np.where(np.isfinite(ent).any(1), ent.argmin(1), -1)
    # borders: points whose neighbours show a different muscle
    coo = A.tocoo(); diff = outer[coo.row] != outer[coo.col]; border = np.unique(coo.row[diff])
    el = np.linalg.norm(U[coo.row]-U[coo.col], axis=1); G = sp.coo_matrix((el, (coo.row, coo.col)), (nu, nu)).tocsr()
    dist = dijkstra(G, indices=border, min_only=True)
    same = np.ones(nu); grp = np.array([M[o][1] if o >= 0 else '' for o in outer])
    soft = np.zeros(nu, bool); d2 = coo.row[diff & (grp[coo.row] == grp[coo.col])]; soft[d2] = True
    hard = np.unique(coo.row[diff & (grp[coo.row] != grp[coo.col])]); dh = dijkstra(G, indices=hard, min_only=True)
    fade = (0.45+0.55*sm(0.0, 0.018, dist))*sm(0.0, 0.016, dh)
    bell = sm(0.04, 0.34, S)*(1-sm(0.66, 0.96, S))
    Tcap = np.array([0.018 if x[0] in ('soleus', 'gastroc_lat', 'gastroc_med') else 0.05 for x in M])   # calf heads are thin sheets; the ray through the fitted piece overstates them
    W_ = np.where(present, np.minimum(T, Tcap), 0)*bell*fade[:, None]
    W_[:, [x[0] in ('biceps', 'brachialis') for x in M]] *= ARM[k]
    for _ in range(3): W_ = 0.5*W_+0.5*(As@W_)
    # nothing on the head, hands and feet
    keep = np.zeros(n)
    for b, i in bi.items():
        if b.startswith(('head', 'hand', 'thumb', 'index', 'grip', 'foot', 'toes')): keep += ((bone == i)*W).sum(1)
    W_ *= (1-sm(0.15, 0.6, keep[first]))[:, None]
    top = np.argsort(-W_, 1)[:, :3]; val = np.take_along_axis(W_, top, 1); q = np.clip(np.round(val*4000), 0, 255).astype(np.uint8); top[q == 0] = 0
    used = np.where(q.any(1))[0]
    # ---- elbow: the girth skinning loses along the upper arm when the elbow is fully bent
    R0 = poses['relaxed'][0]; rel = skin(P, N, C, J, R0); curl = poses['curl'][2]; pc = skin(P, N, C, J, curl)
    def radial(p, pz):
        H = np.array(pz['H']); o = H[bi['uarmL']]; ax = H[bi['foreL']]-o; L = np.linalg.norm(ax); ax /= L; d = p-o; t = d@ax; return np.linalg.norm(d-np.outer(t, ax), axis=1), t/L
    r0, s0 = radial(rel, R0); r1, _ = radial(pc, curl)
    bwm = np.zeros((n, len(B)))
    for i in range(4): np.add.at(bwm, (np.arange(n), bone[:, i]), W[:, i])
    own = bwm[:, bi['uarmL']]+bwm[:, bi['uarmTL']]; ql = (own > 0.6) & (r0 < 0.11) & (np.arange(n) < h)
    st = np.linspace(0.2, 1.0, 9); med = np.array([np.median((r0-r1)[ql & (np.abs(s0-t) < 0.08)]) if (ql & (np.abs(s0-t) < 0.08)).sum() > 6 else 0 for t in st])
    med = np.clip(med, 0, 0.006)
    elbow = np.where((own > 0.4) & (r0 < 0.11), np.interp(s0, st, med, left=0, right=0), 0)[first]*sm(0.4, 0.9, own[first])
    for _ in range(4): elbow = 0.5*elbow+0.5*(As@elbow)
    # ---- neck: with the arms overhead the slope from neck to shoulder folds into a sharp corner; relax it there
    pz = poses['overhead_press'][2]; pp, _, rq = skin(P, N, C, J, pz, both=True)
    # raise a rounded trapezius slope into the corner, as a shrugging trapezius does; detail underneath is untouched
    centre = dict(male=np.array([0.082, 1.560, 0.004]), female=np.array([0.076, 1.415, 0.028]))[k]; dc = np.linalg.norm((U-centre)*[1, 0.8, 0.75], axis=1)
    mask = np.exp(-(dc/0.045)**2)*(1-sm(0.3, 0.8, (bwm[:, bi['head']])[first]))*sm(0.012, 0.045, U[:, 0])*(1-sm(0.040, 0.062, U[:, 1]-centre[1]))
    up_ = np.zeros((nu, 3)); ny = np.zeros(nu); np.add.at(ny, inv, pp[:h][:, 1]*0); _, pn, _ = skin(P, N, C, J, pz, both=True); ny = pn[first, 1]
    mask *= sm(-0.5, 0.3, ny)
    dp = mask[:, None]*np.array([0.0, 0.030, 0.0])
    for _ in range(4): dp = 0.5*dp+0.5*(As@dp)
    Q = np.array(pz['Q']); ov = lambda v, q: qrot(q, v)
    a = C[first, 1][:, None, None]; I = np.eye(3)
    Md = np.stack([ov(np.broadcast_to(I[i], (nu, 3)), rq[first]) for i in range(3)], 2)
    qv = Q[bone[first]]; Ml = sum(W[first, i][:, None, None]*np.stack([qrot(qv[:, i], np.broadcast_to(I[c], (nu, 3))) for c in range(3)], 2) for i in range(4))
    Mx = Md*(1-a)+Ml*a
    dr = np.linalg.solve(Mx+1e-6*I, dp[..., None])[..., 0]; l = np.linalg.norm(dr, axis=1); dr *= np.minimum(1, 0.045/(l+1e-9))[:, None]
    dr[U[:, 0] < 0.008, 0] = 0
    nk = np.where(np.linalg.norm(dr, axis=1) > 0.0007)[0]
    b64 = lambda a: base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()
    el_i = np.where(elbow > 0.00025)[0]
    return dict(
        idx=b64(used.astype('<u2')), mus=b64(top[used].astype(np.uint8)), w=b64(q[used]),
        paths=b64(np.array([v for pts in paths for a_, b_, p in pts for v in (a_, b_, *p)], '<f4')), plen=b64(np.array([len(p) for p in paths], np.uint8)),
        eidx=b64(el_i.astype('<u2')), ew=b64(np.clip(np.round(elbow[el_i]*20000), 0, 255).astype(np.uint8)),
        nidx=b64(nk.astype('<u2')), nd=b64(np.clip(np.round(dr[nk]*2500), -127, 127).astype(np.int8))), dict(used=len(used), welded=nu, elbow_max_mm=float(1000*elbow.max()), elbow_by_station_mm=(1000*med).round(1).tolist(), neck=len(nk), neck_max_mm=float(1000*np.linalg.norm(dr, axis=1).max()))

meta = dict(groups=sorted(set(m[1] for m in M)), names=[m[0] for m in M], group=[m[1] for m in M], gain=[m[4] for m in M], act=[ACT.get(m[0], 0.078) for m in M])
data = dict(meta=meta); data.update({k: build(k)[0] for k in ('male', 'female')})
open(HERE + '/../data/swell.json', 'w').write(json.dumps(data, separators=(',', ':')) + '\n')
subprocess.run([sys.executable, HERE + '/repack.py'], check=True)
