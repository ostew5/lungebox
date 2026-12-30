"""Step 7. Packs meshes, rig and textures into body.js."""
import sys, os, io, json, base64; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import numpy as np, scipy.sparse as sp, cv2
from PIL import Image
from scipy.ndimage import distance_transform_edt
import shoulder
W = HERE + '/../work/'; b64 = lambda b: base64.b64encode(b).decode(); QN = int(os.environ.get('QN', 88)); QS = int(os.environ.get('QS', 82))
d = np.load(W + 'dense.npz'); q = np.load(W + 'sculpt.npz'); low = np.load(W + 'low.npz'); assert os.path.getmtime(W + 'bake.npz') > os.path.getmtime(W + 'low.npz'), 'the bake is older than the mesh: run s6_bake.py first'; bk = np.load(W + 'bake.npz'); F = low['F']; src = low['src']; bones = d['bones'].tolist(); mask = bk['mask']
# vertex cache friendly order: triangles by nearest neighbour strips would gain little here, vertices are renumbered by first use
o = np.full(len(src), -1); c = 0
ordr = np.lexsort((np.round(low['uv'][F].mean(1)[:, 0] * 24), low['chart'])); F = F[ordr]
for v in F.ravel():
    if o[v] < 0: o[v] = c; c += 1
inv = np.argsort(o); F = o[F]; src = src[inv]; uv = low['uv'][inv]
# weights: four strongest bones, lightly smoothed over the dense surface first so joints bend evenly
Wt = d['W'].astype(float); Ft = d['F']; n = len(Wt); e = np.vstack([Ft[:, [i, (i + 1) % 4]] for i in range(4)]); A = sp.coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (n, n)).tocsr(); A.data[:] = 1; A = sp.diags(1 / np.asarray(A.sum(1)).ravel()) @ A
fing = Wt[:, [i for i, b in enumerate(bones) if b[:-1] in ('thumb1', 'thumb2', 'thumb3', 'index1', 'index2', 'index3', 'grip1', 'grip2', 'grip3', 'toes', 'hand')] + [bones.index('head')]].sum(1); S = Wt.copy()
for _ in range(60): S = A @ S
def firm(S):
    """Keeps the armpit out of the way: below the shoulder joint a point belongs to the arm or to the chest, with a short hand-over, so raised arms do not drag the ribs along."""
    nm = bones; I = [i for i, b in enumerate(nm) if b[:-1] in ('uarm', 'uarmT', 'fore', 'foreT', 'hand') and b.endswith('L')]; c = nm.index('clavL'); ch = nm.index('chest'); P = d['canon']; J = d['canon_J']; sh, el = J[nm.index('uarmL')], J[nm.index('foreL')]
    t = lambda a, b, v: (lambda u: u * u * (3 - 2 * u))(np.clip((v - a) / (b - a), 0, 1)); ax = (el - sh) / np.linalg.norm(el - sh); along = (P - sh) @ ax; under = t(.015, -.05, P[:, 1] - sh[1] + .75 * np.abs(P[:, 0] - sh[0]) * 0) # 1 below the joint
    A = S[:, I].sum(1); # distance past the armpit, measured at right angles to a plane that halves the angle between arm and ribs
    n_ = np.array([np.cos(np.radians(38)), np.sin(np.radians(38)) * .35, 0]); n_ /= np.linalg.norm(n_); pit = np.array([.212, 1.35, 0]); B = t(-.026, .026, (P - pit) @ n_); new = A * (1 - under) + np.minimum(A, B) * under if 0 else A * (1 - under) + B * under * (A > .002)
    k = np.where(A > 1e-4, new / np.maximum(A, 1e-4), 0); S = S.copy(); spare = A - (S[:, I] * k[:, None]).sum(1); S[:, I] *= k[:, None]; low = under * t(1.40, 1.25, P[:, 1]); S[:, ch] += spare + S[:, c] * low; S[:, c] *= 1 - low; return np.maximum(S, 0) / np.maximum(S, 0).sum(1, keepdims=True)
S = firm(S)
for _ in range(25): S = A @ S
Wt = np.where((fing > .4)[:, None], Wt, S)[src]; mid = d['mid'][src]; Rb = [i for i, b in enumerate(bones) if b.endswith('R')]
# the shoulder blades go on the end, so no earlier step has to know about them: each hangs from its collarbone and carries its upper arm
parent = d['parent'].tolist(); joints = {b: d[b + '_J'] for b in ('male', 'female')}
for sd, side in (('L', 1), ('R', -1)):
    i = len(bones); up = bones.index('uarm' + sd); parent.append(bones.index('clav' + sd)); parent[up] = i
    for b in joints: H = joints[b]; sh = H[up]; joints[b] = np.vstack([H, [sh[0] * .9, sh[1] + .028, sh[2] - .014]])   # the joint at the tip of the shoulder
    bones = bones + ['scap' + sd]
Wt = np.hstack([Wt, np.zeros((len(Wt), len(bones) - Wt.shape[1]))])
Wt, lbs = shoulder.apply(Wt, d['canon'][src], F, src, bones)
for i, b in enumerate(bones):                                             # on the centre line both halves must move as one, so side bones hand over to the spine
    if b[-1] in 'LR': to = bones.index('hips' if b[:-1] in ('thigh', 'thighT', 'shin', 'foot', 'toes') else 'chest'); Wt[mid, to] += Wt[mid, i]; Wt[mid, i] = 0
ix = np.argsort(-Wt, 1)[:, :4]; w4 = np.take_along_axis(Wt, ix, 1); w4 /= w4.sum(1, keepdims=True); w8 = np.round(w4 * 255).astype(int); w8[:, 0] += 255 - w8.sum(1)
def enc(a, ql, lossless=False):
    """Grey plane to WebP; far gutters are flattened to a blur so they cost nothing."""
    dist, ii = distance_transform_edt(~mask, return_indices=True); g = a.astype(np.float32); k = mask.astype(np.float32); num = cv2.GaussianBlur(g * k, (0, 0), 12); den = cv2.GaussianBlur(k, (0, 0), 12) + 1e-4; t = np.clip((dist - 5) / 6, 0, 1); near = g[ii[0], ii[1]]; m = g[mask].mean(); far = num / den * np.clip(den * 5, 0, 1) + m * (1 - np.clip(den * 5, 0, 1)); g = near * (1 - t) + far * t
    im = Image.fromarray(np.clip(np.round(g * 255), 0, 255).astype(np.uint8)); f = io.BytesIO(); im.convert('RGB').save(f, 'WEBP', quality=ql, method=6); return f.getvalue()
gid = bk['group']; f = io.BytesIO(); Image.fromarray((gid * 16).astype(np.uint8)).save(f, 'PNG', optimize=True); ids = f.getvalue(); sizes = {'ids': len(ids)}
D = dict(verts=len(src), bones=bones, parent=parent, index=b64(F.astype(np.uint16).tobytes()), uv=b64(np.round(np.clip(uv, 0, 1) * 65535).astype(np.uint16).tobytes()), bone=b64(ix.astype(np.uint8).tobytes()), weight=b64(w8.astype(np.uint8).tobytes()), ids=b64(ids), lbs=b64(np.round(lbs * 255).astype(np.uint8).tobytes()))
for k, ql in (('shade', QS), ('tone', QS - 5)): b = enc(bk[k], ql); sizes[k] = len(b); D[k] = b64(b)
dg = json.load(open(W + 'digits.json')); wr = np.array(dg['f2'][0]); pn = np.cross(np.array(dg['f2'][1]) - wr, np.array(dg['f5'][1]) - wr); pn /= np.linalg.norm(pn)
for b in ('male', 'female'):
    P = q[b + '_lo'][src].astype(float); sc = np.abs(P).max(); N = bk[b + '_N'][inv]; m = bk[b + '_nm']; nx = enc(m[..., 0] * .5 + .5, QN); ny = enc(m[..., 1] * .5 + .5, QN); sizes[b] = (len(nx), len(ny))
    H = joints[b]; D[b] = dict(scale=float(sc), pos=b64(np.round(P / sc * 32767).astype(np.int16).tobytes()), normal=b64(np.round(N * 127).astype(np.int8).tobytes()), nx=b64(nx), ny=b64(ny), joints=np.round(H, 5).tolist(), hand=dict(palm=(-pn).round(4).tolist()), height=float(P[:, 1].max()))
# muscles that swell (step 11 makes it from this mesh, so it is last step's until step 11 has run again)
if os.path.exists(HERE + '/../data/swell.json'): D['swell'] = json.load(open(HERE + '/../data/swell.json'))
js = open(HERE + '/body_src.js').read().replace('/*DATA*/null', json.dumps(D, separators=(',', ':'))); open(os.environ.get('OUT', HERE + '/../body.js'), 'w').write(js)
print('triangles', len(F) * 2, 'vertices', len(src) * 2, 'bones', len(bones), 'textures', sizes, 'body.js KB', round(len(js) / 1024, 1))
