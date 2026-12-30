"""The reference anatomy: two muscle models by Ruslan Gadzhiev (CC BY 4.0), used as a guide for where each muscle, tendon and bone lies.
The OBJ files are not in the repo. Download them (see SOURCES.md) and put each in its own folder under art/bodies/ref, or set REF to
the folder holding src_m/*.OBJ (and src_f/*.OBJ). Only the male one is read: one layout is shared by John and Jane."""
import os, glob, sys
import numpy as np, scipy.sparse as sp
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from rast import vnormals
HERE = os.path.dirname(os.path.abspath(__file__))
# their joints, read off the male model (metres, 1.8 m tall); names match ours so the two can be compared bone by bone
_J = dict(hips=(0, .985, -.045), spine1=(0, 1.09, -.055), chest=(0, 1.20, -.055), neck=(0, 1.49, -.055), head=(0, 1.615, -.025))
_S = dict(clav=(.014, 1.472, .028), uarm=(.163, 1.450, -.037), uarmT=(.197, 1.348, -.032), fore=(.267, 1.155, -.030), foreT=(.310, 1.040, -.030), hand=(.358, .915, -.028),
    thumb1=(.385, .892, -.018), thumb2=(.404, .850, -.006), thumb3=(.408, .828, .002), index1=(.380, .832, -.036), index2=(.383, .795, -.032), index3=(.379, .770, -.024), grip1=(.350, .832, -.034), grip2=(.345, .795, -.031), grip3=(.341, .772, -.024),
    thigh=(.073, .922, .006), thighT=(.076, .80, .003), shin=(.078, .520, -.008), foot=(.070, .062, -.012), toes=(.080, .018, .125))
NEXT = dict(hips='spine1', spine1='chest', chest='neck', neck='head')
for s_ in 'LR': NEXT.update({a + s_: b + s_ for a, b in (('clav', 'uarm'), ('uarm', 'fore'), ('uarmT', 'fore'), ('fore', 'hand'), ('foreT', 'hand'), ('hand', 'grip1'), ('thigh', 'shin'), ('thighT', 'shin'), ('shin', 'foot'), ('foot', 'toes'))})
def joints(bones):
    """Their joint table in our bone order; bones we add that they do not have sit on their parent."""
    o = []
    for b in bones:
        if b in _J: o.append(_J[b])
        elif b[:-1] in _S: p = _S[b[:-1]]; o.append((p[0] if b[-1] == 'L' else -p[0], p[1], p[2]))
        else: o.append((np.nan,) * 3)
    return np.array(o, float)
def load():
    base = os.environ.get('REF', HERE + '/../ref'); f = sorted(glob.glob(base + '/src_m/*.[oO][bB][jJ]') + glob.glob(base + '/**/male_skeleton_first*.[oO][bB][jJ]', recursive=True))
    if not f: sys.exit('Reference model missing. Get "Male body muscular system anatomy study" by Ruslan Gadzhiev from Sketchfab (CC BY 4.0), unzip it under ' + base + '/src_m, or set REF. See SOURCES.md.')
    V = []; F = []
    for l in open(f[0], encoding='latin1'):
        if l.startswith('v '): V.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('f '):
            i = [int(x.split('/')[0]) for x in l.split()[1:]]; i = [x - 1 if x > 0 else len(V) + x for x in i]; F += [[i[0], i[j], i[j + 1]] for j in range(1, len(i) - 1)]
    V = np.array(V); F = np.array(F); s = 1.8 / np.ptp(V[:, 1]); V = V * s; V[:, 1] -= V[:, 1].min()
    e = np.vstack([F[:, :2], F[:, 1:]]); _, c = connected_components(sp.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(V),) * 2), directed=False)
    return V, F, c
def arc(a, b):
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); v = np.cross(a, b); c = a @ b; K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + K + K @ K / (1 + c)
def repose(P, W, Ja, Jb, bones, parent):
    """Moves points from one rest pose and bone lengths to the other: each bone swings to the new direction and scales with the body."""
    bi = {b: i for i, b in enumerate(bones)}; g = np.linalg.norm(Jb[bi['footL']] - Jb[bi['neck']]) / np.linalg.norm(Ja[bi['footL']] - Ja[bi['neck']]); X = np.zeros_like(P); M = {}
    for i, n in enumerate(bones):
        if n in NEXT and not np.isnan(Ja[i, 0]): j = bi[NEXT[n]]; M[i] = arc(Ja[j] - Ja[i], Jb[j] - Jb[i]) if n not in ('hips', 'spine1', 'chest', 'neck') else np.eye(3)
        else: M[i] = M.get(parent[i], np.eye(3))
        a = i
        while np.isnan(Ja[a, 0]): a = parent[a]
        X += W[:, i:i + 1] * ((P - Ja[a]) @ M[a].T * g + Jb[a])
    return X

def full_body(d):
    """John's smooth body, both halves, at the first subdivision level: what the trunk of the reference is fitted to."""
    nm = d['bones'].tolist(); sw = [nm.index(b[:-1] + ('R' if b[-1] == 'L' else 'L')) if b[-1] in 'LR' else i for i, b in enumerate(nm)]
    F1 = d['F1']; u = np.unique(F1); mp = np.full(F1.max() + 1, -1); mp[u] = np.arange(len(u)); q = mp[F1]; P = d['male'][u].astype(float); W = d['W'][u].astype(float); n = len(u)
    T = np.vstack([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); return np.vstack([P, P * [-1, 1, 1]]), np.vstack([T, T[:, [0, 2, 1]] + n]), np.vstack([W, W[:, sw]])

def fit(d):
    """Their pieces in our rest pose, pushed out or in until their outermost layer touches our skin. Returns V, F, piece, fitted Y, weights."""
    V, F, c = load(); nm = d['bones'].tolist(); parent = d['parent'].tolist(); bi = {b: i for i, b in enumerate(nm)}; Ja = joints(nm); Jo = d['male_J'].astype(float); X, I, Wo = full_body(d)
    D, i = cKDTree(repose(X, Wo, Jo, Ja, nm, parent)).query(V, k=6); w = 1 / (D + .004) ** 2; w /= w.sum(1, keepdims=True); A = (Wo[i] * w[:, :, None]).sum(1)
    D, i = cKDTree(V).query(V, k=40); ww = np.exp(-(D / .02) ** 2); ww /= ww.sum(1, keepdims=True); Ws = np.zeros_like(A)
    for s in range(0, len(V), 3000): Ws[s:s + 3000] = (A[i[s:s + 3000]] * ww[s:s + 3000, :, None]).sum(1)
    cx = np.bincount(c, V[:, 0]) / np.bincount(c); side = np.where(np.abs(cx[c]) > .012, cx[c], 0)
    for k, b in enumerate(nm):
        if b.endswith('L'): j = bi[b[:-1] + 'R']; q = side > 0; Ws[q, k] += Ws[q, j]; Ws[q, j] = 0; q = side < 0; Ws[q, j] += Ws[q, k]; Ws[q, k] = 0
    Y = repose(V, Ws, Ja, Jo, nm, parent); T = X[I]; FN = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); FN /= np.linalg.norm(FN, axis=1, keepdims=True) + 1e-12; NX = vnormals(X, I)
    B = ((1 / 3,) * 3, (.6, .2, .2), (.2, .6, .2), (.2, .2, .6)); pts = np.vstack([X] + [(T * np.array(b)[None, :, None]).sum(1) for b in B]); pn = np.vstack([NX] + [FN] * 4); PW = np.vstack([Wo] + [(Wo[I] * np.array(b)[None, :, None]).sum(1) for b in B])
    def region(W):
        g = lambda p, s: W[:, [i for i, b in enumerate(nm) if b in [x + s for x in p]]].sum(1); a = ('uarm', 'uarmT', 'fore', 'foreT', 'hand', 'thumb1', 'thumb2', 'thumb3', 'index1', 'index2', 'index3', 'grip1', 'grip2', 'grip3'); l = ('thigh', 'thighT', 'shin', 'foot', 'toes')
        return np.c_[g(a, 'L'), g(a, 'R'), g(l, 'L'), g(l, 'R')]
    RV, RP = region(Ws), region(PW); sub = np.random.default_rng(1).permutation(len(pts))[:12000]; pts, pn, RP = pts[sub], pn[sub], RP[sub]
    for it, s in enumerate([.09, .09, .07, .07, .055, .055, .045, .045, .035, .035, .030, .030, .022, .022]):
        N = vnormals(Y, F); U = []; P = []; R = []; kx = cKDTree(Y); near = kx.query_ball_point(pts, max(.03, .09 - .008 * it))
        for j, l in enumerate(near):
            if not l: continue
            l = np.array(l); l = l[(np.abs(RV[l] - RP[j]).sum(1) < .7) & (N[l] @ pn[j] > .45)]
            if not len(l): continue
            e = Y[l] - pts[j]; h = e @ pn[j]; g = np.linalg.norm(e - np.outer(h, pn[j]), axis=1) < .008
            if g.any(): U.append(-h[g].max() * pn[j]); P.append(pts[j] + pn[j] * h[g].max()); R.append(RP[j])
        U, P, R = map(np.array, (U, P, R)); disp = np.zeros_like(Y); dd, ii = cKDTree(P).query(Y, k=70)
        for a in range(0, len(Y), 3000):
            z = slice(a, a + 3000); w = np.exp(-(dd[z] / s) ** 2) * np.exp(-(np.abs(R[ii[z]] - RV[z][:, None]).sum(2) / .5) ** 2) + 1e-12; disp[z] = (U[ii[z]] * w[:, :, None]).sum(1) / w.sum(1, keepdims=True)
        Y = Y + .75 * disp
    r = np.linalg.norm(U, axis=1); print('fit: outer layer to our skin, mm: median %.1f p90 %.1f' % tuple(1000 * np.percentile(r, [50, 90])))
    return dict(V=V, F=F, c=c, Y=Y, A=A, Ws=Ws)
