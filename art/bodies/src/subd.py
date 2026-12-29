"""Catmull-Clark subdivision as sparse matrices, so one refinement carries positions, weights and uvs."""
import numpy as np, scipy.sparse as sp
def cc(F, n, linear=False):
    m = len(F); a = F.ravel(); b = np.roll(F, -1, 1).ravel(); key = np.minimum(a, b).astype(np.int64) * n + np.maximum(a, b)
    uk, inv, cnt = np.unique(key, return_inverse=True, return_counts=True); ne = len(uk); ea = uk // n; eb = uk % n
    fi = np.repeat(np.arange(m), 4); Fp = sp.coo_matrix((np.full(m * 4, .25), (fi, a)), (m, n)).tocsr()
    Em = sp.coo_matrix((np.full(ne * 2, .5), (np.r_[np.arange(ne)] .repeat(2), np.c_[ea, eb].ravel())), (ne, n)).tocsr()
    inner = cnt == 2
    if linear: E = Em; V = sp.eye(n).tocsr()
    else:
        EF = sp.coo_matrix((np.ones(m * 4), (inv, fi)), (ne, m)).tocsr(); w = np.where(inner, .5, 1.); u = np.where(inner, .25, 0.)
        E = sp.diags(w) @ Em + sp.diags(u) @ EF @ Fp
        deg = np.maximum(1, np.bincount(a, minlength=n)).astype(float); VF = sp.coo_matrix((np.ones(m * 4), (a, fi)), (n, m)).tocsr(); VE = sp.coo_matrix((np.ones(ne * 2), (np.c_[ea, eb].ravel(), np.arange(ne).repeat(2))), (n, ne)).tocsr()
        be = np.where(~inner)[0]; isb = np.zeros(n, bool); isb[ea[be]] = 1; isb[eb[be]] = 1
        V = sp.diags(1 / deg ** 2) @ VF @ Fp + sp.diags(2 / deg / np.maximum(1, np.asarray(VE.sum(1)).ravel())) @ VE @ Em + sp.diags((deg - 3) / deg)
        Bv = sp.coo_matrix((np.full(len(be) * 2, .125), (np.r_[ea[be], eb[be]], np.r_[eb[be], ea[be]])), (n, n)).tocsr() + sp.diags(np.where(isb, .75, 0.))
        V = sp.diags(np.where(isb, 0., 1.)) @ V + Bv
    M = sp.vstack([V, E, Fp]).tocsr(); e = n + inv.reshape(m, 4); c = n + ne + np.arange(m)
    F2 = np.stack([np.c_[F[:, i], e[:, i], c, e[:, i - 1]] for i in range(4)], 1).reshape(-1, 4)   # child i keeps corner i of its parent first
    return M, F2
def corner_uv(T):
    """Linear refinement of per-corner uvs (m,4,2) in the same child order as cc()."""
    c = T.mean(1); return np.stack([np.stack([T[:, i], (T[:, i] + T[:, (i + 1) % 4]) / 2, c, (T[:, i] + T[:, i - 1]) / 2], 1) for i in range(4)], 1).reshape(-1, 4, 2)
