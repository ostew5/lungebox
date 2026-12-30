"""Outermost hit along a ray: how far out the last muscle, tendon or bone lies, and which one."""
import numpy as np, numba as nb
@nb.njit(cache=True)
def _cells(lo, hi, n):
    total = 0
    for i in range(len(lo)):
        total += (hi[i, 0] - lo[i, 0] + 1) * (hi[i, 1] - lo[i, 1] + 1) * (hi[i, 2] - lo[i, 2] + 1)
    k = np.empty(total, np.int64); t = np.empty(total, np.int64); m = 0
    for i in range(len(lo)):
        for x in range(lo[i, 0], hi[i, 0] + 1):
            for y in range(lo[i, 1], hi[i, 1] + 1):
                for z in range(lo[i, 2], hi[i, 2] + 1): k[m] = (x * n[1] + y) * n[2] + z; t[m] = i; m += 1
    return k, t
@nb.njit(cache=True)
def _cast(O, D, t0, t1, V, F, start, tri, org, n, cell, allow, rmask, best, face, bu, bv):
    for r in range(len(O)):
        best[r] = -1e9; face[r] = -1; last = -1; t = t0
        while t <= t1 + 1e-9:
            x = int((O[r, 0] + D[r, 0] * t - org[0]) / cell); y = int((O[r, 1] + D[r, 1] * t - org[1]) / cell); z = int((O[r, 2] + D[r, 2] * t - org[2]) / cell); t += cell * .25
            if x < 0 or y < 0 or z < 0 or x >= n[0] or y >= n[1] or z >= n[2]: continue
            k = (x * n[1] + y) * n[2] + z
            if k == last: continue
            last = k
            for j in range(start[k], start[k + 1]):
                f = tri[j]
                if allow[f] & rmask[r] == 0: continue
                a = V[F[f, 0]]; e1 = V[F[f, 1]] - a; e2 = V[F[f, 2]] - a; d0 = D[r, 0]; d1 = D[r, 1]; d2 = D[r, 2]
                px = d1 * e2[2] - d2 * e2[1]; py = d2 * e2[0] - d0 * e2[2]; pz = d0 * e2[1] - d1 * e2[0]; det = e1[0] * px + e1[1] * py + e1[2] * pz
                if abs(det) < 1e-14: continue
                sx = O[r, 0] - a[0]; sy = O[r, 1] - a[1]; sz = O[r, 2] - a[2]; u = (sx * px + sy * py + sz * pz) / det
                if u < -1e-6 or u > 1 + 1e-6: continue
                qx = sy * e1[2] - sz * e1[1]; qy = sz * e1[0] - sx * e1[2]; qz = sx * e1[1] - sy * e1[0]; v = (d0 * qx + d1 * qy + d2 * qz) / det
                if v < -1e-6 or u + v > 1 + 1e-6: continue
                h = (e2[0] * qx + e2[1] * qy + e2[2] * qz) / det
                if h < t0 or h > t1 or h <= best[r]: continue
                best[r] = h; face[r] = f; bu[r] = u; bv[r] = v
class Grid:
    def __init__(s, V, F, cell=.012):
        s.V = np.ascontiguousarray(V, np.float64); s.F = np.ascontiguousarray(F, np.int64); s.cell = cell; T = s.V[s.F]; s.org = s.V.min(0) - cell; s.n = np.ceil((s.V.max(0) - s.org) / cell).astype(np.int64) + 2
        lo = ((T.min(1) - s.org) / cell).astype(np.int64); hi = ((T.max(1) - s.org) / cell).astype(np.int64); k, t = _cells(lo, hi, s.n); o = np.argsort(k, kind='stable'); s.tri = t[o]; s.start = np.searchsorted(k[o], np.arange(np.prod(s.n) + 1))
    def cast(s, O, D, t0, t1, allow=None, rmask=None):
        """allow and rmask are bit sets: a ray only sees faces that share a bit with it. Returns distance, face (-1 for none) and barycentrics."""
        n = len(O); best = np.zeros(n); face = np.zeros(n, np.int64); bu = np.zeros(n); bv = np.zeros(n)
        _cast(np.ascontiguousarray(O, np.float64), np.ascontiguousarray(D, np.float64), t0, t1, s.V, s.F, s.start, s.tri, s.org, s.n, s.cell, np.ones(len(s.F), np.int64) if allow is None else allow, np.ones(n, np.int64) if rmask is None else rmask, best, face, bu, bv)
        return best, face, np.c_[1 - bu - bv, bu, bv]
