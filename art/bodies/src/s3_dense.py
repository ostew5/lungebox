"""Step 3a. Dense version of the half body (Catmull-Clark, 3 levels) with chart coordinates. Writes work/dense.npz."""
import sys, os; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import numpy as np, scipy.sparse as sp
from subd import *
W = HERE + '/../work/'; LEVELS = 3
def dense():
    d = np.load(W + 'base.npz'); u = np.load(W + 'uv.npz'); F = d['F']; T = np.full((len(F), 4, 2), np.nan); T[u['half']] = u['uv']; ch = np.full(len(F), -1); ch[u['half']] = u['chart']
    n = len(d['male']); M = None; F1 = None
    for l in range(LEVELS):
        m, F = cc(F, n if M is None else M.shape[0]); M = m if M is None else m @ M; T = corner_uv(T); ch = np.repeat(ch, 4)   # child order: corner 0 of each parent..., matches corner_uv

        if l == 0: n1 = M.shape[0]; F1 = F; T1 = T; ch1 = ch
    out = {}; h = ch >= 0; used = np.unique(F[h]); mp = np.full(M.shape[0], -1); mp[used] = np.arange(len(used)); Mh = M[used]
    out['F'] = mp[F[h]].astype(np.int32); out['uv'] = T[h].astype(np.float32); out['chart'] = ch[h]
    h1 = ch1 >= 0; u1 = mp[np.arange(n1)]; out['F1'] = u1[F1[h1]]; out['uv1'] = T1[h1]; out['chart1'] = ch1[h1]; assert out['F1'].min() >= 0
    e = np.sort(np.vstack([out['F'][:, [i, (i + 1) % 4]] for i in range(4)]), 1); u, c = np.unique(e, axis=0, return_counts=True); mid = np.zeros(len(used), bool); mid[u[c == 1].ravel()] = 1; mid &= np.abs((Mh @ d['canon'])[:, 0]) < .004   # the open centre line
    for k in ('canon', 'male', 'female'):
        P = Mh @ d[k]; print(k, 'centre line was off by', np.abs(P[mid, 0]).max()); P[mid, 0] = 0; out[k] = P.astype(np.float32); out[k + '_J'] = d[k + '_J']; out[k + '_T'] = d[k + '_T']
    out['mid'] = mid; out['W'] = (Mh @ d['W']).astype(np.float32); out['bones'] = d['bones']; out['parent'] = d['parent']; out['src'] = used
    np.savez(W + 'dense.npz', **out); print({k: v.shape for k, v in out.items()})
if __name__ == '__main__': dense()
