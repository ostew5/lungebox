"""Step 2. Our own unwrap of half the body (the other half shares it, mirrored). Seams run along the inner limbs and over the
trapezius ridge. Uses Blender's unwrapper through bpy. Writes work/uv.npz."""
import sys, os; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import numpy as np, bpy, heapq
W = HERE + '/../work/'
d = np.load(W + 'base.npz'); P = d['male']; F = d['F']; nm = d['bones'].tolist(); H = d['male_J']; Wt = d['W']
half = P[F].mean(1)[:, 0] > 1e-7; Fh = F[half]; eyeq = d['eyeq'][half]
used = np.unique(Fh); mp = np.full(len(P), -1); mp[used] = np.arange(len(used)); f = mp[Fh]; p = P[used]; w = Wt[used]
q = p[f]; c = q.mean(1); N = np.cross(q[:, 2] - q[:, 0], q[:, 3] - q[:, 1]); N /= np.linalg.norm(N, axis=1, keepdims=True)
G = lambda *k: w[:, [nm.index(x + 'L') if x + 'L' in nm else nm.index(x) for x in k]].sum(1)[f].mean(1)
J = lambda k: H[nm.index(k)]
arm = G('uarm', 'uarmT', 'fore', 'foreT'); hand = G('hand', 'thumb1', 'thumb2', 'thumb3', 'index1', 'index2', 'index3', 'grip1', 'grip2', 'grip3'); foot = G('foot', 'toes'); leg = G('thigh', 'thighT', 'shin')
ch = np.zeros(len(f), int)                                             # 0 torso and neck
hy = J('head')[1]; ch[(G('head') > .5)] = 1
ax = J('foreL') - J('uarmL'); ch[(arm + hand > .45) & ((c - J('uarmL')) @ ax / (ax @ ax) > .02)] = 2; ch[hand > .5] = 3
lg = J('thighL')[1]; ch[(leg + foot > .5) & (c[:, 1] < lg - .06)] = 4; ch[foot > .5] = 5; ch[eyeq] = 6
palmN = np.cross(J('index1L') - J('handL'), J('grip1L') - J('handL')); palmN /= np.linalg.norm(palmN); print('hand normal', palmN)
ch[(ch == 3) & (N @ palmN < 0)] = 7; ch[(ch == 5) & (N[:, 1] < -.55) & (c[:, 1] < .045)] = 8
# clean specks: majority vote among neighbours
ek = {}
for i, a in enumerate(f):
    for j in range(4): ek.setdefault(tuple(sorted((a[j], a[(j + 1) % 4]))), []).append(i)
nb = [[] for _ in f]
for a in ek.values():
    if len(a) == 2: nb[a[0]].append(a[1]); nb[a[1]].append(a[0])
for _ in range(12):
    n2 = ch.copy()
    for i in range(len(f)):
        k = [ch[j] for j in nb[i]]
        for v in set(k):
            if v != ch[i] and k.count(v) >= 3 or (v != ch[i] and k.count(v) == 2 and k.count(ch[i]) < 2): n2[i] = v
    ch = n2
seam = {k for k, a in ek.items() if len(a) == 2 and ch[a[0]] != ch[a[1]]}
adj = {}
for k in ek: adj.setdefault(k[0], []).append(k[1]); adj.setdefault(k[1], []).append(k[0])
def path(A, Bs, cost, chart):
    """Cheapest edge path inside one chart from vertex set A to vertex set Bs."""
    ok = set(f[ch == chart].ravel()); D = {a: 0 for a in A}; pr = {}; h = [(0, a) for a in A]; Bs = set(Bs); heapq.heapify(h)
    while h:
        dd, a = heapq.heappop(h)
        if dd > D[a]: continue
        if a in Bs:
            while a in pr: seam.add(tuple(sorted((a, pr[a])))); a = pr[a]
            return
        for b in adj[a]:
            if b not in ok: continue
            e = dd + np.linalg.norm(p[a] - p[b]) * (1 + cost((p[a] + p[b]) / 2))
            if e < D.get(b, 1e9): D[b] = e; pr[b] = a; heapq.heappush(h, (e, b))
    raise SystemExit('no path')
def border(a, b): return list(set(f[ch == a].ravel()) & set(f[ch == b].ravel()))
mid = set(np.where(np.abs(p[:, 0]) < 1e-6)[0])
def off(j0, j1, dr):                                                     # cost for straying from the side of a limb that faces dr
    a = J(j0); u = J(j1) - a; u /= np.linalg.norm(u)
    def g(x): r = x - a; r = r - u * (r @ u); return 12 * (1 - r @ dr / (np.linalg.norm(r) * np.linalg.norm(dr) + 1e-9))
    return g
ah = border(0, 2); lh = border(0, 4); amin = min(ah, key=lambda i: p[i, 1])
o1 = off('uarmL', 'foreL', np.array([-.7, -.7, -.35])); o2 = off('foreL', 'handL', np.array([-.7, -.5, -.3]))
path([amin], border(2, 3) + border(2, 7), lambda x: o1(x) if x[1] > J('foreL')[1] else o2(x), 2)
inner = min(lh, key=lambda i: p[i, 0]); path([inner], border(4, 5) , lambda x: off('thighL', 'shinL', np.array([-1, 0, -.35]))(x) if x[1] > J('shinL')[1] else off('shinL', 'footL', np.array([-1, 0, -.35]))(x), 4)
top = max(ah, key=lambda i: p[i, 1] - abs(p[i, 2] - .0) * .3); path([top], border(0, 1), lambda x: 40 * abs(x[2] + .02) , 0)
path([inner], [i for i in mid if p[i, 1] < lg and i in set(f[ch == 0].ravel())], lambda x: 0, 0)
heel = min(border(5, 4), key=lambda i: p[i, 2]); path([heel], border(5, 8), lambda x: 0, 5)
me = bpy.data.meshes.new('b'); me.from_pydata(p.tolist(), [], f.tolist()); me.update(); ob = bpy.data.objects.new('b', me); bpy.context.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
for e in me.edges: e.use_seam = tuple(sorted(e.vertices)) in seam
me.uv_layers.new(name='u'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.unwrap(method='ANGLE_BASED', margin=.004); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.minimize_stretch(iterations=60); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
uv = np.zeros(len(me.loops) * 2); me.uv_layers['u'].data.foreach_get('uv', uv); uv = uv.reshape(-1, 4, 2)
for k in range(9): t = uv[ch == k]; print(k, len(t), t.min((0,1)), t.max((0,1)))
sc = np.array([1, 1.45, 1, .78, 1, .8, .7, .7, .55])[ch]; uv *= sc[:, None, None]
# pack: bitmap packer over a few rotations, largest island first
isl = np.arange(len(f)); key = {}
def root(i):
    while isl[i] != i: isl[i] = isl[isl[i]]; i = isl[i]
    return i
for i, a in enumerate(f):
    for j in range(4):
        k = tuple(sorted((a[j], a[(j + 1) % 4]))); t = (k, tuple(np.round(uv[i][j if a[j] == k[0] else (j + 1) % 4], 6)), tuple(np.round(uv[i][j if a[j] == k[1] else (j + 1) % 4], 6)))
        if t in key: isl[root(i)] = root(key[t])
        else: key[t] = i
isl = np.array([root(i) for i in range(len(f))]); I = np.unique(isl); print('islands', [(ch[i], (isl == i).sum()) for i in I])
from PIL import Image, ImageDraw
import cv2
area = lambda t: .5 * ((t[:, 2, 0] - t[:, 0, 0]) * (t[:, 3, 1] - t[:, 1, 1]) - (t[:, 2, 1] - t[:, 0, 1]) * (t[:, 3, 0] - t[:, 1, 0]))
A = {i: np.abs(area(uv[isl == i])).sum() for i in I}
def pack(scale, R=512, pad=2):
    occ = np.zeros((R, R), np.float32); res = {}
    for i in sorted(I, key=lambda i: -A[i]):
        best = None
        for ang in range(0, 360, 15 if len(uv[isl == i]) > 100 else 90):
            c, s = np.cos(np.radians(ang)), np.sin(np.radians(ang)); t = uv[isl == i] @ np.array([[c, s], [-s, c]]) * scale; o = t.min((0, 1)); t = t - o; w, h = (np.ceil(t.max((0, 1)) * R) + 2 * pad + 1).astype(int)
            if w >= R or h >= R: continue
            m = np.zeros((h, w), np.uint8)
            for q4 in t: cv2.fillPoly(m, [np.int32(np.round(q4 * R)) + pad], 1)
            m = cv2.dilate(m, np.ones((2 * pad + 1, 2 * pad + 1), np.uint8)); r = cv2.matchTemplate(occ, m.astype(np.float32), cv2.TM_CCORR); y, x = np.where(r < .5)
            if not len(x): continue
            j = np.argmin(np.maximum(x + w, y + h) * 4 + x + y); sc_ = max(x[j] + w, y[j] + h) * 4 + x[j] + y[j]
            if best is None or sc_ < best[0]: best = (sc_, x[j], y[j], m, t)
        if best is None: return None
        _, x, y, m, t = best; occ[y:y + m.shape[0], x:x + m.shape[1]] += m; res[i] = t + (np.array([x, y]) + pad) / R
    return res
lo, hi = .2 / np.sqrt(sum(A.values())), 1.5 / np.sqrt(sum(A.values()))
for _ in range(9):
    mi_ = (lo + hi) / 2; r = pack(mi_)
    if r: lo = mi_; ok_ = r
    else: hi = mi_
for i, t in ok_.items(): uv[isl == i] = t
a = area(uv); print('uv range', uv.min((0, 1)), uv.max((0, 1)), 'fill', np.abs(a).sum(), 'flipped', (a < 0).sum(), 'of', len(a))
np.savez(W + 'uv.npz', half=np.where(half)[0], uv=uv, chart=ch)
im = Image.new('RGB', (1200, 1200)); dr = ImageDraw.Draw(im); C = [(220, 90, 80), (90, 200, 90), (90, 140, 255), (240, 200, 80), (200, 90, 220), (80, 220, 220), (255, 255, 255), (240, 150, 60), (150, 150, 150)]
for t, k in zip(uv, ch): dr.polygon([(x * 1200, 1200 - y * 1200) for x, y in t], outline=C[k])
im.save(HERE + '/../tmp/uv2.png')
