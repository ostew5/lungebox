"""Step 5. The light mesh: one half-edge collapse for both bodies at once (their error quadrics are added), keeping uv seams and the
centre line, so male and female share triangles, uvs and weights. Writes work/low.npz."""
import sys, os, heapq; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import numpy as np
W = HERE + '/../work/'; TARGET = int(os.environ.get('HALF_TRIS', 5980))
d = np.load(W + 'dense.npz'); q = np.load(W + 'sculpt.npz'); F1 = d['F1']; uvq = d['uv1']; ch = d['chart1']
used = np.unique(F1); mp = np.full(F1.max() + 1, -1); mp[used] = np.arange(len(used)); T = np.vstack([F1[:, [0, 1, 2]], F1[:, [0, 2, 3]]]); T = mp[T]; Tc = np.r_[ch, ch]; tuv = np.vstack([uvq[:, [0, 1, 2]], uvq[:, [0, 2, 3]]]).astype(float)
Pm = q['male_lo0'][used].astype(float); Pf = q['female_lo0'][used].astype(float) * 1.05; mid = d['mid'][used]; WT = d['W'][used]; nm = d['bones'].tolist(); n = len(Pm)
# wedges: vertex + chart-side uv
wk = {}; Wd = np.zeros_like(T)
for i in range(len(T)):
    for k in range(3): Wd[i, k] = wk.setdefault((T[i, k], Tc[i], round(tuv[i, k, 0], 5), round(tuv[i, k, 1], 5)), len(wk))
wuv = np.zeros((len(wk), 2)); wv = np.zeros(len(wk), int)
for (v, c, a, b), i in wk.items(): wuv[i] = a, b; wv[i] = v
print('start', n, len(T), 'wedges', len(wk))
g = lambda *k: WT[:, [nm.index(x) for x in k]].sum(1)
imp = np.ones(n); imp += 7.0 * g('head') * (Pm[:, 2] > .05) * (Pm[:, 1] > 1.55) + .3 * g('head') * ((Pm[:, 2] < .05) | (Pm[:, 1] > 1.72))
imp += 3.5 * g('handL', 'thumb1L', 'thumb2L', 'thumb3L', 'index1L', 'index2L', 'index3L', 'grip1L', 'grip2L', 'grip3L') + .1 * g('footL') + 1.2 * g('toesL')
fr = {k: d['male_J'][nm.index(k)] for k in ('uarmL', 'foreL', 'shinL', 'handL')}
for k, r in (('uarmL', .10), ('foreL', .07), ('shinL', .09), ('handL', .05)): imp += 1.2 * np.exp(-(np.linalg.norm(Pm - fr[k], axis=1) / r) ** 2)
imp[(np.abs(Pm[:, 0]) > .069) & (Pm[:, 1] > 1.63)] *= .9                        # ears
Q = np.zeros((2, n, 4, 4)); vt = [set() for _ in range(n)]
for i, t in enumerate(T):
    for v in t: vt[v].add(i)
ed = {}
for i, t in enumerate(T):
    for k in range(3): ed.setdefault((min(t[k], t[k - 1]), max(t[k], t[k - 1])), []).append(i)
for bi, P in enumerate((Pm, Pf)):
    N = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); A = np.linalg.norm(N, axis=1) / 2 + 1e-14; N = N / (2 * A[:, None]); pl = np.c_[N, -(N * P[T[:, 0]]).sum(1)]; K = pl[:, :, None] * pl[:, None] * A[:, None, None] * imp[T].mean(1)[:, None, None]
    for k in range(3): np.add.at(Q[bi], T[:, k], K)
    for (a, b), ts in ed.items():
        seam = len(ts) == 1 or len({(Wd[t][list(T[t]).index(a)], Wd[t][list(T[t]).index(b)]) for t in ts}) > 1
        if not seam: continue
        e = P[b] - P[a]; w = (e @ e) * (3. if len(ts) == 1 else .7)
        for t in ts: m = np.cross(e, N[t]); m /= np.linalg.norm(m) + 1e-12; p4 = np.r_[m, -m @ P[a]]; K1 = np.outer(p4, p4) * w; Q[bi, a] += K1; Q[bi, b] += K1
alive = np.ones(len(T), bool); ver = np.zeros(n, int); gone = np.zeros(n, bool); H1 = np.c_[Pm, np.ones(n)]; H2 = np.c_[Pf, np.ones(n)]
def cost(u, v): L = Pm[u] - Pm[v]; return H1[v] @ Q[0, u] @ H1[v] + H2[v] @ Q[1, u] @ H2[v] + 9e-10 * (L @ L) / 1e-4 * imp[u]
def nbrs(u): return {x for t in vt[u] for x in T[t]} - {u}
def ok(u, v):
    es = [t for t in vt[u] if v in T[t]]
    if not es: return None
    if mid[u] and not mid[v]: return None
    nb = nbrs(u); com = nb & nbrs(v)
    if len(com) != len(es): return None
    ub = any(sum(1 for t in vt[u] if x in T[t]) == 1 for x in nb)
    if ub and len(es) != 1: return None
    m = {}
    for t in es:
        a = Wd[t][list(T[t]).index(u)]; b = Wd[t][list(T[t]).index(v)]
        if m.setdefault(a, b) != b: return None
    for t in vt[u]:
        k = list(T[t]).index(u)
        if Wd[t][k] not in m: return None
        if v in T[t]: continue
        a, b = T[t][(k + 1) % 3], T[t][(k + 2) % 3]
        for P in (Pm, Pf):
            n0 = np.cross(P[a] - P[u], P[b] - P[u]); n1 = np.cross(P[a] - P[v], P[b] - P[v]); l1 = np.sqrt(n1 @ n1); 
            if n0 @ n1 < .25 * np.sqrt(n0 @ n0) * l1: return None
            if l1 < .06 * max((P[a] - P[v]) @ (P[a] - P[v]), (P[b] - P[v]) @ (P[b] - P[v]), (P[a] - P[b]) @ (P[a] - P[b])): return None
        p0, p1, p2 = wuv[m[Wd[t][k]]], wuv[Wd[t][(k + 1) % 3]], wuv[Wd[t][(k + 2) % 3]]
        if (p1[0] - p0[0]) * (p2[1] - p0[1]) - (p1[1] - p0[1]) * (p2[0] - p0[0]) <= 1e-9: return None
    return m
h = [(cost(u, v), u, v, 0, 0) for a, b in ed for u, v in ((a, b), (b, a))]; heapq.heapify(h); nt = len(T)
while nt > TARGET and h:
    c, u, v, a, b = heapq.heappop(h)
    if gone[u] or gone[v] or ver[u] != a or ver[v] != b: continue
    m = ok(u, v)
    if m is None: continue
    for t in list(vt[u]):
        if v in T[t]:
            alive[t] = 0; nt -= 1
            for x in T[t]: vt[x].discard(t)
        else: k = list(T[t]).index(u); T[t][k] = v; Wd[t][k] = m[Wd[t][k]]; vt[v].add(t)
    gone[u] = 1; Q[:, v] += Q[:, u]; ver[v] += 1
    nb = nbrs(v)
    for x in nb:
        for a1, b1 in ((v, x), (x, v)): heapq.heappush(h, (cost(a1, b1), a1, b1, ver[a1], ver[b1]))
        # neighbours that were blocked may be free now
Wd = Wd[alive]; Tc = Tc[alive]; uw, inv = np.unique(Wd, return_inverse=True); Fl = inv.reshape(-1, 3); src = used[wv[uw]]
print('half: tris', len(Fl), 'verts', len(uw), 'positions', len(np.unique(src)), {int(c): int((Tc == c).sum()) for c in np.unique(Tc)})
np.savez(W + 'low.npz', F=Fl, src=src, uv=wuv[uw], chart=Tc, mid=d['mid'][src])
