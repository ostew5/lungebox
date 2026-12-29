"""Small software renderer for checking work in progress (numba z-buffer, smooth normals, per-vertex colour)."""
import numpy as np, numba as nb
from PIL import Image
@nb.njit(cache=True)
def _rast(P, N, C, F, S_w, S_h, im, zb, L):
    for i in range(F.shape[0]):
        a, b, c = F[i, 0], F[i, 1], F[i, 2]
        x0, y0, x1, y1, x2, y2 = P[a, 0], P[a, 1], P[b, 0], P[b, 1], P[c, 0], P[c, 1]
        d = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
        if d >= -1e-12: continue
        xa = int(max(0, np.floor(min(x0, x1, x2)))); xb = int(min(S_w - 1, np.ceil(max(x0, x1, x2))))
        ya = int(max(0, np.floor(min(y0, y1, y2)))); yb = int(min(S_h - 1, np.ceil(max(y0, y1, y2))))
        for y in range(ya, yb + 1):
            for x in range(xa, xb + 1):
                px = x + .5; py = y + .5
                u = ((y1 - y2) * (px - x2) + (x2 - x1) * (py - y2)) / d
                v = ((y2 - y0) * (px - x2) + (x0 - x2) * (py - y2)) / d
                w = 1 - u - v
                if u < -1e-4 or v < -1e-4 or w < -1e-4: continue
                z = u * P[a, 2] + v * P[b, 2] + w * P[c, 2]
                if z <= zb[y, x]: continue
                zb[y, x] = z
                nx = u * N[a, 0] + v * N[b, 0] + w * N[c, 0]; ny = u * N[a, 1] + v * N[b, 1] + w * N[c, 1]; nz = u * N[a, 2] + v * N[b, 2] + w * N[c, 2]
                l = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-12; nx /= l; ny /= l; nz /= l
                dif = max(0., nx * L[0] + ny * L[1] + nz * L[2]); sh = .25 + .75 * dif + .1 * ny + .25 * (1 - abs(nz)) ** 3
                for k in range(3): im[y, x, k] = min(255., (u * C[a, k] + v * C[b, k] + w * C[c, k]) * sh)
def vnormals(V, F):
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); N = np.zeros_like(V)
    for k in range(3): np.add.at(N, F[:, k], n)
    return N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-20)
def render(V, F, C=None, az=0, el=0, box=(-.6, .6, -.05, 1.9), ppm=600, N=None, bg=(28, 28, 30), ss=2):
    """box = (x0,x1,y0,y1) in view space metres; ppm = pixels per metre."""
    if N is None: N = vnormals(V, F)
    if C is None: C = np.full((len(V), 3), 190.)
    C = np.ascontiguousarray(np.broadcast_to(np.asarray(C, float), (len(V), 3)))
    a = np.radians(az); e = np.radians(el)
    Ry = np.array([[np.cos(a), 0, -np.sin(a)], [0, 1, 0], [np.sin(a), 0, np.cos(a)]]); Rx = np.array([[1, 0, 0], [0, np.cos(e), -np.sin(e)], [0, np.sin(e), np.cos(e)]])
    R = Rx @ Ry; P = V @ R.T; n = N @ R.T; s = ppm * ss
    W = int((box[1] - box[0]) * s); H = int((box[3] - box[2]) * s)
    Pp = np.stack([(P[:, 0] - box[0]) * s, (box[3] - P[:, 1]) * s, P[:, 2]], 1)
    im = np.empty((H, W, 3)); im[:] = bg; zb = np.full((H, W), -1e9); L = np.array([-.4, .55, .75]); L /= np.linalg.norm(L)
    _rast(np.ascontiguousarray(Pp), np.ascontiguousarray(n), C, np.ascontiguousarray(F.astype(np.int64)), W, H, im, zb, L)
    I = Image.fromarray(im.astype('uint8'))
    return I.resize((W // ss, H // ss), Image.LANCZOS) if ss > 1 else I
def row(ims):
    h = max(i.height for i in ims); o = Image.new('RGB', (sum(i.width for i in ims), h), (28, 28, 30)); x = 0
    for i in ims: o.paste(i, (x, 0)); x += i.width
    return o
