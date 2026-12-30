"""Step 4. Raises every muscle belly out of the dense surface: solves a membrane (Poisson) problem inside each muscle, so each one
bulges in proportion to its width and meets its neighbours in a groove. Writes work/sculpt.npz."""
import sys, os; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import numpy as np, scipy.sparse as sp, muscles, refpaint
from scipy.sparse.linalg import splu, cg
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from assign import assign
from rast import vnormals
W = HERE + '/../work/'
def tri(F): return np.vstack([F[:, [0, 1, 2]], F[:, [0, 2, 3]]])
def cotlap(P, F):
    n = len(P); I = []; J = []; V = []; ar = np.zeros(n)
    for k in range(3):
        a, b, c = F[:, k], F[:, (k + 1) % 3], F[:, (k + 2) % 3]; u = P[b] - P[a]; v = P[c] - P[a]; cr = np.linalg.norm(np.cross(u, v), axis=1) + 1e-14
        ct = np.clip((u * v).sum(1) / cr, -5, 20) / 2; I += [b, c]; J += [c, b]; V += [ct, ct]; np.add.at(ar, a, cr / 6)
    A = sp.coo_matrix((np.concatenate(V), (np.concatenate(I), np.concatenate(J))), (n, n)).tocsr(); return sp.diags(np.asarray(A.sum(1)).ravel()) - A, ar
def smoother(F, n):
    e = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); A = sp.coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (n, n)).tocsr(); A.data[:] = 1
    return A, sp.diags(1 / np.maximum(1, np.asarray(A.sum(1)).ravel())) @ A
AMP = {'male': 1.0, 'female': .6}
if __name__ == '__main__':
    d = dict(np.load(W + 'dense.npz')); F = tri(d['F']); n = len(d['male']); A, Wm = smoother(F, n)
    lab, s, w, x = assign(dict(d, male=d['canon'], male_J=d['canon_J']), d['canon'], d['W']); base, paint = refpaint.load(W + 'paint.npz')
    lab2, s2, w2, put, _ = refpaint.overlay(base, paint, lab, s, w, x['skull'], np.arange(n)[:, None], np.ones((n, 1)))
    keys = [m['key'] for m in muscles.M]; uk = {k: i for i, k in enumerate(dict.fromkeys(keys))}; kid = np.array([uk[k] for k in keys] + [-9, -8, -7]); amps = np.array([m['amp'] for m in muscles.M] + [0, 0, 0.]); torso_mid = d['mid'] & ~x['skull']
    def heights(P, K, ar, lab, body, ref):
        """Membrane bellies; ref adds the steps where one muscle passes over another and the reference's own shapes."""
        L = np.where(lab >= 0, kid[lab], lab - 100); A2 = A.tocoo(); bnd = np.zeros(n, bool); bnd[A2.row[L[A2.row] != L[A2.col]]] = 1
        amp = amps[lab] * 1e-3; free = ~bnd & (lab >= 0) & ~torso_mid; I = np.where(free)[0]; u = np.zeros(n)
        u[I] = splu(K[I][:, I].tocsc()).solve(ar[I] * 2); u = np.maximum(u, 0)                # u = r^2 - x^2 for a strip of half width r
        um = np.zeros(len(uk)); m = lab >= 0; np.maximum.at(um, L[m], u[m]); r = np.zeros(n); r[m] = u[m] / np.maximum(um[L[m]], 1e-9)
        e = .02; h = ((r + e) ** .55 - e ** .55) / ((1 + e) ** .55 - e ** .55) - .22; h[~m] = -.05; h *= amp * AMP[body]
        # a sharp crease right at the border, whatever the muscle's size
        dist, _ = cKDTree(d['canon'][np.where(bnd & (lab >= 0) & ~x['skull'])[0]]).query(d['canon'], workers=-1); soft = np.clip(amp * 1e3 / 4, 0, 1)
        crease = np.where((lab >= 0) & ~x['skull'], .0021 * np.exp(-(dist / .0065) ** 1.3) * soft, 0); step = 0
        if ref:
            over = paint['over'] > 0; dd = paint['dist']; crease = np.where(put, np.where(over, 0, .0019 * np.exp(-(dd / .0055) ** 1.3)), crease)
            step = np.where(put & over & (amp > .0025), .0011 * np.exp(-(dd / .009) ** 1.5), 0) + np.where(put, np.clip(paint['rel'] * .5, -.0025, .0025), 0)
        h = h - crease * AMP[body] ** .5 + step * AMP[body] ** .5
        for _ in range(14 if not ref else 8): h = .5 * h + .5 * (Wm @ h)         # tendon ends sit flatter than the belly
        return h
    out = dict(lab=lab2, s=s2, w=w2)
    for body in ('male', 'female'):
        P = d[body].astype(float); K, ar = cotlap(P, F); h0 = heights(P, K, ar, lab, body, False); h = heights(P, K, ar, lab2, body, True)
        S0 = P.copy()
        for _ in range(12): S0 = Wm @ S0
        N0 = vnormals(S0, F); N0[d['mid'], 0] = 0; N0 /= np.linalg.norm(N0, axis=1, keepdims=True)
        Q = P + N0 * h0[:, None]; Q[d['mid'], 0] = 0; lo = Q.copy(); keep = np.clip(1.25 - np.maximum(np.maximum(d['W'][:, d['bones'].tolist().index('head')], x['hand']), x['foot']) * 1.6, 0, 1)[:, None]
        for _ in range(45): lo = lo + (Wm @ lo - lo) * keep; lo[d['mid'], 0] = 0
        off_ = ((Q - lo) * N0).sum(1)
        for _ in range(120): off_ = Wm @ off_
        lo = lo + N0 * off_[:, None] * keep; lo[d['mid'], 0] = 0; out[body + '_lo0'] = lo.astype(np.float32)   # grooves live in the normal map, so the light mesh follows this rounder shape
        # the light mesh takes on the new muscles only as far as keeps the outline where it was (under 4 mm)
        move = h - h0
        for _ in range(25): move = Wm @ move
        lo = lo + N0 * (np.clip(move, -.0033, .0033)[:, None] * keep); lo[d['mid'], 0] = 0; out[body + '_lo'] = lo.astype(np.float32)
        Q = P + N0 * h[:, None]; Q[d['mid'], 0] = 0; out[body] = Q.astype(np.float32); out[body + '_h'] = h.astype(np.float32); print(body, 'relief', h.min(), h.max(), 'light mesh moved at most', np.abs(move * keep[:, 0]).max())
    # ambient occlusion on the finished sculpt: visibility from many directions, both halves present
    from ao import occlusion
    for b in ('male', 'female'): out[b + '_ao'] = occlusion(out[b].astype(float), F, d['mid'])
    np.savez(W + 'sculpt.npz', **out)
