"""One-off: where the skin of the shoulders, chest, upper back and upper arms should follow, worked out from where each muscle of the reference
bodies touches bone. Writes data/shoulder.npz (points on our plain male surface with weights), which shoulder.py reads at pack time, so a build
never needs the reference files. Run again only if the rig's joints or the body shapes change.
usage: python3 shoulder_ref.py REF_DIR     REF_DIR holds m2.npz f2.npz (V metres, F, c piece) and ids.json (which pieces are which bones)
Reference bodies by Ruslan Gadzhiev, CC Attribution, see ../SOURCES.md. Only weights derived from them are kept, never their surfaces."""
import sys, os, json; HERE = os.path.dirname(os.path.abspath(__file__))
import numpy as np, scipy.sparse as sp
from scipy.sparse.linalg import splu
from scipy.spatial import cKDTree
REF = sys.argv[1]; d = np.load(HERE + '/../work/dense.npz'); BN = d['bones'].tolist() + ['scapL', 'scapR']; NB = len(BN); bi = {b: i for i, b in enumerate(BN)}

def ref_joints(k):
    """Joint places read off the reference skeletons, metres."""
    S = 1 if k == 'm' else 1.68 / 1.8; n = 0 if k == 'm' else -.021
    J = dict(hips=(0, .985, -.045), spine1=(0, 1.09, -.055), chest=(0, 1.20, -.055), neck=(0, 1.49, -.055), head=(0, 1.615, -.025))
    a = dict(clav=(.014, 1.472, .028), uarm=(.163 + n, 1.450, -.037), uarmT=(.197 + n, 1.348, -.032), fore=(.267 + n, 1.155, -.030), foreT=(.310 + n, 1.040, -.030), hand=(.358 + n, .915, -.028),
             thumb1=(.385 + n, .892, -.018), thumb2=(.404 + n, .850, -.006), thumb3=(.408 + n, .828, .002), index1=(.380 + n, .832, -.036), index2=(.383 + n, .795, -.032), index3=(.379 + n, .770, -.024), grip1=(.350 + n, .832, -.034), grip2=(.345 + n, .795, -.031), grip3=(.341 + n, .772, -.024),
             thigh=(.073, .922, .006), thighT=(.076, .80, .003), shin=(.078, .520, -.008), foot=(.070, .062, -.012), toes=(.080, .018, .125))
    for b, p in a.items(): J[b + 'L'] = p; J[b + 'R'] = (-p[0], p[1], p[2])
    J['scapL'] = (J['uarmL'][0] * .9, J['uarmL'][1] + .028, J['uarmL'][2] - .014); J['scapR'] = (-J['scapL'][0],) + J['scapL'][1:]
    return np.array([[S * x for x in J[b]] for b in BN])
def our_joints(who):
    J = d[who + '_J']; sh = [J[bi['uarm' + s]] for s in 'LR']
    return np.vstack([J] + [[h[0] * .9, h[1] + .028, h[2] - .014] for h in sh])
def arc(a, b):
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); v = np.cross(a, b); c = a @ b; K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + K + K @ K / (1 + c)
NEXT = dict(hips='spine1', spine1='chest', chest='neck', neck='head')
for s in 'LR': NEXT.update({'clav' + s: 'uarm' + s, 'uarm' + s: 'fore' + s, 'uarmT' + s: 'fore' + s, 'fore' + s: 'hand' + s, 'foreT' + s: 'hand' + s, 'hand' + s: 'grip1' + s, 'thigh' + s: 'shin' + s, 'thighT' + s: 'shin' + s, 'shin' + s: 'foot' + s, 'foot' + s: 'toes' + s})
def to_rest(P, W, Ja, Jb):
    """Our surface moved into the pose of another skeleton, limb by limb."""
    PA = d['parent'].tolist() + [bi['clavL'], bi['clavR']]; X = np.zeros_like(P); g = np.linalg.norm(Jb[bi['footL']] - Jb[bi['neck']]) / np.linalg.norm(Ja[bi['footL']] - Ja[bi['neck']]); M = {}
    for i, n in enumerate(BN[:W.shape[1]]):
        if n in NEXT: j = bi[NEXT[n]]; M[i] = np.eye(3) if n in ('hips', 'spine1', 'chest', 'neck') else arc(Ja[j] - Ja[i], Jb[j] - Jb[i])
        else: M[i] = M.get(PA[i], np.eye(3))
        X += W[:, i:i + 1] * ((P - Ja[i]) @ M[i].T * g + Jb[i])
    return X
RB = dict(hum='uarmT', fem='thighT', tib='shin', fib='shin', clav='clav', scap='scap', ulna='fore', rad='foreT', pelvis='hips', sacrum='hips', ster='chest', skull='head')

def reference(k, ids):
    """Weights on the reference mesh: bone pieces move with their bone, muscles blend smoothly between the bones they touch."""
    r = np.load(f'{REF}/{k}2.npz'); V, F, c = r['V'], r['F'], r['c']; who = 'male' if k == 'm' else 'female'; S = 1 if k == 'm' else 1.68 / 1.8; N = len(V); nc = c.max() + 1
    W = d['W'][::5].astype(float); X = to_rest(d[who][::5].astype(float), W, our_joints(who), ref_joints(k)); D, i = cKDTree(X).query(V, k=6); w = 1 / (D + .004) ** 2; w /= w.sum(1, keepdims=True)
    A = np.zeros((N, NB))
    for n in range(6): A[:, :W.shape[1]] += W[i[:, n]] * w[:, n:n + 1]
    cent = np.array([V[c == j].mean(0) for j in range(nc)]); size = np.array([np.ptp(V[c == j], axis=0).max() for j in range(nc)]); mir = lambda j: int(np.argmin(np.linalg.norm(cent - cent[j] * [-1, 1, 1], axis=1) + abs(size - size[j])))
    rigid = {}
    for a, j in ids[k].items():
        b = RB[a]
        if a in ('sacrum', 'ster', 'skull'): rigid[j] = bi[b]
        elif b == 'hips': rigid[j] = bi[b]; rigid[mir(j)] = bi[b]
        else: rigid[j] = bi[b + 'L']; rigid[mir(j)] = bi[b + 'R']
    for j in range(nc):
        if j in rigid: continue
        m = cent[j] / S
        if abs(abs(m[0]) - .083) < .03 and abs(m[1] - .515) < .03 and m[2] > .02 and size[j] < .06 * S: rigid[j] = bi['shin' + ('L' if m[0] > 0 else 'R')]
        elif size[j] < .075 * S and (m[1] < .12 or abs(m[0]) > .3): rigid[j] = int(A[c == j].mean(0).argmax())
    G = np.zeros_like(A); is_r = np.zeros(N, bool); owner = np.full(nc, -1)
    for j, b in rigid.items(): q = c == j; G[q, b] = 1; is_r |= q; owner[j] = b
    Rv = np.where(is_r)[0]; E = np.vstack([F[:, :2], F[:, 1:], F[:, [0, 2]]]); E = np.unique(np.sort(E, 1), axis=0); ln = np.linalg.norm(V[E[:, 0]] - V[E[:, 1]], axis=1) + 1e-6; ww = 1 / ln
    L = sp.coo_matrix((np.r_[ww, ww], (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), (N, N)).tocsr(); L = sp.diags(np.asarray(L.sum(1)).ravel()) - L; free = ~is_r
    D, i = cKDTree(V[Rv]).query(V); hard = free & (D < .006 * S); pull = np.where(hard, 3000., 0); tgt = np.zeros_like(A); tgt[hard, owner[c[Rv[i[hard]]]]] = 1
    # torso muscles follow the ribs, not the arm, wherever they lie against the trunk
    arm = [n for n, b in enumerate(BN) if b[:-1] in ('uarm', 'uarmT', 'clav')]; x = abs(V[:, 0]) / S; y = V[:, 1] / S; trunk = free & (y > .9) & (y < 1.44) & (x < .155) & ~hard
    pr = A.copy(); t = np.where(trunk)[0]; s = pr[np.ix_(t, arm)].sum(1); pr[np.ix_(t, arm)] = 0; pr[t, bi['chest']] += s
    lam = np.where(trunk, 6., 1.2); K = (L + sp.diags(pull + lam + 1e-3)).tocsc()[free][:, free]; G[free] = splu(K).solve((pull[:, None] * tgt + lam[:, None] * pr)[free]); G = np.clip(G, 0, None); G /= G.sum(1, keepdims=True)
    print(k, 'pieces on bone', len(rigid), 'touching', int(hard.sum()), 'of', int(free.sum()))
    return V, G

if __name__ == '__main__':
    ids = json.load(open(f'{REF}/ids.json')); sm = lambda a, b, v: (lambda u: u * u * (3 - 2 * u))(np.clip((v - a) / (b - a), 0, 1))
    canon = d['canon']; W = d['W'].astype(float)
    # one point per 7 mm cell of the left half's trunk and upper arms
    near = np.where((canon[:, 0] > -.005) & (canon[:, 1] > .95) & (canon[:, 1] < 1.66))[0]; _, first = np.unique(np.floor(canon[near] / .007).astype(int), axis=0, return_index=True); I = near[first]
    Q = 0; Z = 0
    for k in 'mf':
        who = 'male' if k == 'm' else 'female'; S = 1 if k == 'm' else 1.68 / 1.8; V, G = reference(k, ids); R = to_rest(d[who][I].astype(float), W[I], our_joints(who), ref_joints(k))
        D, i = cKDTree(V).query(R, k=12); wt = 1 / (D + .006) ** 2; wt /= wt.sum(1, keepdims=True); C = np.zeros((len(I), NB))
        for n in range(12): C += G[i[:, n]] * wt[:, n:n + 1]
        y = R[:, 1] / S; ax = abs(R[:, 0]) / S; Q = Q + C / 2; Z = Z + sm(1.0, 1.13, y) * (1 - sm(1.50, 1.57, y)) * (1 - sm(.25, .28, ax)) / 2
    P = canon[I]; np.savez_compressed(HERE + '/../data/shoulder.npz', P=P.astype(np.float32), W=np.round(Q * 255).astype(np.uint8), Z=np.round(Z * 255).astype(np.uint8), bones=np.array(BN))
    print('points', len(I), 'KB', os.path.getsize(HERE + '/../data/shoulder.npz') // 1024)
