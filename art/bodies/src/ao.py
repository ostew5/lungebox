"""Ambient occlusion by depth maps from evenly spread directions."""
import numpy as np, numba as nb
from rast import vnormals
@nb.njit(cache=True)
def _depth(x, y, z, F, S, zb):
    for i in range(F.shape[0]):
        a, b, c = F[i]; x0, y0, x1, y1, x2, y2 = x[a], y[a], x[b], y[b], x[c], y[c]; d = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
        if abs(d) < 1e-9: continue
        for yy in range(max(0, int(min(y0, y1, y2))), min(S - 1, int(max(y0, y1, y2)) + 1) + 1):
            for xx in range(max(0, int(min(x0, x1, x2))), min(S - 1, int(max(x0, x1, x2)) + 1) + 1):
                u = ((y1 - y2) * (xx - x2) + (x2 - x1) * (yy - y2)) / d; v = ((y2 - y0) * (xx - x2) + (x0 - x2) * (yy - y2)) / d; w = 1 - u - v
                if u < 0 or v < 0 or w < 0: continue
                q = u * z[a] + v * z[b] + w * z[c]
                if q > zb[yy, xx]: zb[yy, xx] = q
def occlusion(P, F, mid, dirs=160, S=1000, bias=.004):
    n = len(P); P2 = np.vstack([P, P * [-1, 1, 1]]); F2 = np.vstack([F, F[:, [0, 2, 1]] + n]).astype(np.int64); N = vnormals(P2, F2)[:n]; N[mid, 0] = 0; N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
    i = np.arange(dirs) + .5; ph = np.arccos(1 - 2 * i / dirs); th = np.pi * (1 + 5 ** .5) * i; D = np.c_[np.cos(th) * np.sin(ph), np.cos(ph), np.sin(th) * np.sin(ph)]; vis = np.zeros(n); tot = np.zeros(n)
    c = (P2.min(0) + P2.max(0)) / 2; r = np.linalg.norm(P2 - c, axis=1).max()
    for d in D:
        a = np.cross(d, [0, 1, 0]) ; a /= np.linalg.norm(a) + 1e-9; b = np.cross(d, a); Q = P2 - c; x = (Q @ a / r * .5 + .5) * (S - 1); y = (Q @ b / r * .5 + .5) * (S - 1); z = Q @ d; zb = np.full((S, S), -9.); _depth(x, y, z, F2, S, zb)
        X = np.round(x[:n]).astype(int); Y = np.round(y[:n]).astype(int); co = np.maximum(0, N @ d) * (1 + .25 * d[1]); seen = z[:n] + bias + .004 * (1 - co) > zb[Y, X]; vis += co * seen; tot += co
    return (vis / tot).astype(np.float32)
