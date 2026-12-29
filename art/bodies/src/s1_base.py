"""Step 1. Male and female base surfaces from the MakeHuman CC0 mesh: tuned proportions, plain chest, no mouth bag,
exactly symmetric, on one shared quad topology, with our own small skeleton's weights. Writes work/base.npz."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, scipy.sparse as sp
from scipy.sparse.linalg import splu
from scipy.spatial import cKDTree
from scipy.interpolate import RBFInterpolator
from mhbase import *
W = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../work/')
HEIGHT = {'male': 1.80, 'female': 1.68}
SHAPE = {'male': (1., 1.0), 'female': (0., .82)}
# our bones: name -> (parent, MakeHuman bones whose weight it takes)
B = [('hips', None, ['root', 'pelvis.L', 'pelvis.R', 'spine05']), ('spine1', 'hips', ['spine04', 'spine03']), ('chest', 'spine1', ['spine02', 'spine01', 'breast.L', 'breast.R']),
     ('neck', 'chest', ['neck01', 'neck02']), ('head', 'neck', ['neck03', 'head', '*'])]
for s in 'LR':
    B += [('clav' + s, 'chest', ['clavicle.' + s, 'shoulder01.' + s]), ('uarm' + s, 'clav' + s, ['upperarm01.' + s]), ('uarmT' + s, 'uarm' + s, ['upperarm02.' + s]), ('fore' + s, 'uarmT' + s, ['lowerarm01.' + s]),
          ('foreT' + s, 'fore' + s, ['lowerarm02.' + s]), ('hand' + s, 'foreT' + s, ['wrist.' + s] + ['metacarpal%d.%s' % (i, s) for i in (1, 2, 3, 4)]),
          ('thumb1' + s, 'hand' + s, ['finger1-1.' + s]), ('thumb2' + s, 'thumb1' + s, ['finger1-2.' + s]), ('thumb3' + s, 'thumb2' + s, ['finger1-3.' + s]),
          ('index1' + s, 'hand' + s, ['finger2-1.' + s]), ('index2' + s, 'index1' + s, ['finger2-2.' + s]), ('index3' + s, 'index2' + s, ['finger2-3.' + s]),
          ('grip1' + s, 'hand' + s, ['finger%d-1.%s' % (i, s) for i in (3, 4, 5)]), ('grip2' + s, 'grip1' + s, ['finger%d-2.%s' % (i, s) for i in (3, 4, 5)]), ('grip3' + s, 'grip2' + s, ['finger%d-3.%s' % (i, s) for i in (3, 4, 5)]),
          ('thigh' + s, 'hips', ['upperleg01.' + s]), ('thighT' + s, 'thigh' + s, ['upperleg02.' + s]), ('shin' + s, 'thighT' + s, ['lowerleg01.' + s, 'lowerleg02.' + s]), ('foot' + s, 'shin' + s, ['foot.' + s]),
          ('toes' + s, 'foot' + s, ['toe%d-%d.%s' % (i, j, s) for i in range(1, 6) for j in (1, 2, 3)])]
HEADS = {'hips': 'root', 'spine1': 'spine04', 'chest': 'spine02', 'neck': 'neck01', 'head': 'head'}

def sphere(P): A = np.c_[2 * P, np.ones(len(P))]; c = np.linalg.lstsq(A, (P * P).sum(1), rcond=None)[0]; return c[:3], np.sqrt(c[3] + c[:3] @ c[:3])
def lids(P, F, eyeq):
    """Lowers the upper lids to a relaxed height by turning them about the centre of each eyeball, so they keep sliding over it."""
    P = P.copy(); ev = np.unique(F[eyeq]); isE = np.zeros(len(P), bool); isE[ev] = 1; t = lambda a, b, v: (lambda u: u * u * (3 - 2 * u))(np.clip((v - a) / (b - a), 0, 1))
    for sd in (1, -1):
        c, r = sphere(P[ev[P[ev, 0] * sd > 0]]); q = P - c; d = np.linalg.norm(q, axis=1); phi = np.degrees(np.arctan2(q[:, 1], q[:, 2])); I = ~isE & (q[:, 2] > 0) & (d < 2.2 * r); up = t(-4, 9, phi) * (1 - t(30, 72, phi)); lo = t(-34, -22, phi) * (1 - t(-12, -2, phi)); w = (1 - t(1.35, 2.1, d / r)) * (1 - t(.75, 1.15, np.abs(q[:, 0]) / r))
        a = np.radians(-6.5 * up + 2.0 * lo) * w * I; cs, sn = np.cos(a), np.sin(a); P[:, 1] = c[1] + q[:, 1] * cs + q[:, 2] * sn; P[:, 2] = c[2] + q[:, 2] * cs - q[:, 1] * sn; print('eyeball', np.round(c, 4), round(r, 4))
    return P
def feminine(X):
    """Narrower shoulders, slimmer neck and a softer jaw for the female, applied alike to surface and joints (metres, 1.68 m tall)."""
    t = lambda a, b, v: (lambda u: u * u * (3 - 2 * u))(np.clip((v - a) / (b - a), 0, 1)); X = np.array(X, float); q = np.atleast_2d(X); x = np.abs(q[:, 0]); y = q[:, 1]; z = q[:, 2]; sg = np.sign(q[:, 0])
    arm_ = np.maximum(t(1.10, 1.28, y) * (1 - t(1.41, 1.47, y)), t(.23, .29, x) * (y > .85)); ax_ = np.clip((x - .164) / .168, 0, 1); cy = 1.325 - .18 * ax_; cz = .024; fat = .10 * t(.17, .21, x) * (1 - t(.33, .42, x)) * (y > 1.05)   # upper arm: a little slimmer about its bone
    dy = y - (1.325 - 1.0714 * (x - .164)); y = y - dy * fat * .5; x = x - dy * fat * .5; z = cz + (z - cz) * (1 - fat)
    y = y - .009 * t(.05, .17, x) * t(1.15, 1.30, y); x = x - .020 * t(.035, .175, x) * arm_
    k = .115 * t(1.35, 1.42, y) * (1 - t(1.46, 1.53, y)) * (1 - t(.06, .11, x)) * (1 - t(.05, .085, z)); x = x * (1 - k); z = .004 + (z - .004) * (1 - k)
    x = x * (1 - .13 * (1 - t(1.465, 1.545, y)) * t(1.42, 1.45, y) * t(.03, .07, z)); return np.c_[sg * x, y, z].reshape(X.shape)

def masculine(X):
    """Small corrections towards the look we want for the male: shoulders a touch narrower and lower, a slimmer head, fuller inner thighs (metres, 1.80 m tall)."""
    t = lambda a, b, v: (lambda u: u * u * (3 - 2 * u))(np.clip((v - a) / (b - a), 0, 1)); X = np.array(X, float); q = np.atleast_2d(X); x = np.abs(q[:, 0]); y = q[:, 1]; z = q[:, 2]; sg = np.sign(q[:, 0])
    y = y - .010 * t(.06, .20, x) * t(1.25, 1.42, y) * (1 - t(1.53, 1.57, y)); x = x - .014 * t(.05, .20, x) * np.maximum(t(1.15, 1.35, y) * (1 - t(1.52, 1.57, y)), t(.26, .32, x) * (y > .9)); x = x * (1 - .055 * t(1.54, 1.62, y) * (x < .12))
    x = np.where(x > .012, np.maximum(.010, x - .011 * t(.66, .78, y) * (1 - t(.84, .885, y)) * (1 - t(.05, .13, x))), x); return np.c_[sg * x, y, z].reshape(X.shape)

T_ = lambda a, b, v: (lambda u: u * u * (3 - 2 * u))(np.clip((v - a) / (b - a), 0, 1))
bump = lambda v, c, lo, hi: np.where(v < c, T_(c - lo, c, v), 1 - T_(c, c + hi, v))
def physique(P, H, W, names, who):
    """Idealised athletic build, applied after the plain body: John a strong V taper, Jane an athletic hourglass. Works on limbs about their bones, so joints hardly move."""
    P = P.copy(); H = H.copy(); at = lambda k: H[names.index(k)]; w = lambda *k: W[:, [i for i, b in enumerate(names) if b[:-1] in k]].sum(1)
    arm, leg = w('uarm', 'uarmT', 'fore', 'foreT', 'hand', 'thumb1', 'thumb2', 'thumb3', 'index1', 'index2', 'index3', 'grip1', 'grip2', 'grip3'), w('thigh', 'thighT', 'shin', 'foot', 'toes')
    def limb(a, b, amount, wt):                                               # amount(t along, unit offset from the bone, side) = extra radius as a share
        for sd in (1, -1):
            A = at(a + 'L') * [sd, 1, 1]; B_ = at(b + 'L') * [sd, 1, 1]; u = (B_ - A); L_ = np.linalg.norm(u); u = u / L_; q = P - A; t = q @ u / L_; r = q - np.outer(q @ u, u); d = r / (np.linalg.norm(r, axis=1, keepdims=True) + 1e-9); P[:] = P + r * (amount(t, d * [sd, 1, 1]) * wt * (P[:, 0] * sd > 0))[:, None]
    torso = np.clip(1 - arm - np.clip(leg, 0, 1), 0, 1); x, y, z = P.T; J = who == 'male'
    if J:
        limb('uarm', 'fore', lambda t, d: .125 * bump(t, .10, .50, .36) * (.45 + .55 * np.clip(d[:, 0] * .8 + d[:, 1] * .5 + .3, 0, 1)) + .055 * bump(t, .52, .32, .36), np.clip(arm + .35 * w('clav'), 0, 1)); limb('fore', 'hand', lambda t, d: .045 * bump(t, .22, .36, .40) - .03 * bump(t, .75, .3, .25), arm)
        limb('thigh', 'shin', lambda t, d: -.125 * bump(t, .35, .50, .75) + .085 * bump(t, .45, .36, .42) * np.clip(.15 + .95 * d[:, 0] + .35 * d[:, 2], 0, 1.2) + .065 * bump(t, .78, .16, .14) * np.clip(d[:, 2] - .8 * d[:, 0], 0, 1), leg); limb('shin', 'foot', lambda t, d: .045 * bump(t, .28, .24, .34) * np.clip(.5 - .7 * d[:, 2], 0, 1.1) - .035 * bump(t, .55, .5, .4), leg)
        x, y, z = P.T; P[:, 0] = x * (1 - .045 * bump(y, .94, .16, .14) * (1 - arm)); x, y, z = P.T; k = 1 - .135 * bump(y, 1.12, .17, .16) + .065 * bump(y, 1.35, .13, .12); P[:, 0] = x * (1 + (k - 1) * torso); zc = -.02; P[:, 2] = zc + (z - zc) * (1 - .05 * bump(y, 1.12, .14, .14) * torso)
        x, y, z = P.T; P[:, 2] += torso * (z > .02) * (.013 * bump(y, 1.40, .10, .07) + .006 * bump(y, 1.325, .035, .08)) * T_(.0, .05, np.abs(x)) * (1 - T_(.13, .19, np.abs(x)))
        ax = np.abs(P[:, 0]); P[:, 1] += -.004 * bump(P[:, 1], 1.50, .05, .09) * bump(ax, .075, .05, .07) * (1 - arm)
        nk = -.03 * bump(P[:, 1], 1.545, .07, .055) * (1 - T_(.07, .11, ax)); P[:, 0] *= 1 + nk; P[:, 2] = .0 + P[:, 2] * (1 + nk)
        out = .019; f = lambda X, a: X + np.c_[np.sign(X[:, 0]) * out * a, 0 * a, 0 * a]; P[:] = f(P, np.clip(arm + .6 * w('clav'), 0, 1)); jw = np.array([1. if b[:-1] in ('uarm', 'uarmT', 'fore', 'foreT', 'hand', 'thumb1', 'thumb2', 'thumb3', 'index1', 'index2', 'index3', 'grip1', 'grip2', 'grip3') else 0 for b in names]); H = f(H, jw)
        hd = lambda X: (lambda c, a: c + (X - c) * (1 - .045 * a)[:, None])(at('head') * [0, 1, 1], T_(1.585, 1.64, X[:, 1])); P = hd(P)
        up = .86; leg_ = lambda X: X + np.c_[0 * X[:, 0], np.where(X[:, 1] < up, X[:, 1] * .04, up * .04), 0 * X[:, 0]]; P, H = leg_(P), leg_(H); g = 1.82 / P[:, 1].max(); P *= g; H *= g
    else:
        limb('uarm', 'fore', lambda t, d: .16 * bump(t, .09, .42, .34) * (.35 + .65 * np.clip(d[:, 0] + d[:, 1], 0, 1)) + .05 * bump(t, .52, .32, .36), np.clip(arm + .3 * w('clav'), 0, 1))
        limb('thigh', 'shin', lambda t, d: -.065 * bump(t, .35, .45, .75) + .06 * bump(t, .45, .36, .42) * np.clip(.1 + .9 * d[:, 0] + .4 * d[:, 2], 0, 1.2) + .04 * bump(t, .78, .16, .14) * np.clip(d[:, 2] - .8 * d[:, 0], 0, 1), leg); limb('shin', 'foot', lambda t, d: .05 * bump(t, .30, .28, .40) * np.clip(.4 - .7 * d[:, 2], 0, 1), leg)
        x, y, z = P.T; k = 1 - .10 * bump(y, 1.09, .15, .16) + .03 * bump(y, 1.27, .10, .10); P[:, 0] = x * (1 + (k - 1) * torso); P[:, 2] = -.01 + (z + .01) * (1 - .07 * bump(y, 1.08, .13, .13) * torso); x, y, z = P.T
        hipw = np.clip(1 - arm, 0, 1); P[:, 0] = x * (1 + .022 * bump(y, .87, .20, .13) * T_(.05, .12, np.abs(x)) * hipw); back = np.clip((-.02 - z) / .08, 0, 1); P[:, 2] -= .016 * bump(y, .875, .085, .12) * back * bump(np.abs(x), .075, .07, .09) * hipw
        x, y, z = P.T; dy = y - 1.222; e = np.sqrt((np.where(np.abs(x) > .070, (np.abs(x) - .070) / .070, (np.abs(x) - .070) / .062)) ** 2 + np.where(dy > 0, dy / .098, dy / .056) ** 2); P[:, 2] += (z > .02) * .027 * np.clip(1 - e * e, 0, 1) ** 1.4 * (1 - arm)   # plain chest contour, no detail
        o_ = .010; a_ = np.clip(arm + .6 * w('clav'), 0, 1); P[:, 0] += np.sign(P[:, 0]) * o_ * a_; H[:, 0] += np.sign(H[:, 0]) * o_ * np.array([1. if b[:-1] in ('uarm', 'uarmT', 'fore', 'foreT', 'hand', 'thumb1', 'thumb2', 'thumb3', 'index1', 'index2', 'index3', 'grip1', 'grip2', 'grip3') else 0 for b in names])
        x, y = P[:, 0], P[:, 1]; P[:, 0] = x * (1 - .38 * np.exp(-(x / .030) ** 2) * T_(1.10, 1.20, y) * (1 - T_(1.34, 1.40, y)))   # breastbone strip a little narrower than his
        up = .84; leg_ = lambda X: X * [1, 1, 1] + np.c_[0 * X[:, 0], np.where(X[:, 1] < up, X[:, 1] * .045, up * .045), 0 * X[:, 0]]; P, H = leg_(P), leg_(H); g = 1.70 / P[:, 1].max(); P *= g; H *= g
    return P, H

def lap(F, n):
    e = np.vstack([F[:, [i, (i + 1) % 4]] for i in range(4)]); A = sp.coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (n, n)).tocsr(); A.data[:] = 1
    return A, sp.eye(n) - sp.diags(1 / np.maximum(1, np.asarray(A.sum(1)).ravel())) @ A

def fill(V, L, mask):
    """Replaces the masked patch with the smoothest surface that meets its surroundings (bilaplacian fill)."""
    K = (L.T @ L).tocsr(); I = np.where(mask)[0]; O = np.where(~mask)[0]; S = V.copy()
    lu = splu(K[I][:, I].tocsc()); S[I] = lu.solve(-(K[I][:, O] @ V[O])); return S

if __name__ == '__main__':
    skel, wts = skeleton(); D3 = D + '3dobjs/base.obj'
    # raw base: uv per corner, to find the mouth bag (its own uv island) and mirror pairs
    T = []; Q = []; QT = []; g = ''; V0 = []
    for l in open(D3):
        if l[:2] == 'v ': V0.append([float(x) for x in l.split()[1:4]])
        elif l[:3] == 'vt ': T.append([float(x) for x in l.split()[1:3]])
        elif l[:2] == 'g ': g = l.split()[1]
        elif l[:2] == 'f ' and g in ('body', 'helper-l-eye', 'helper-r-eye'):
            c = [x.split('/') for x in l.split()[1:]]; Q.append([int(x[0]) - 1 for x in c]); QT.append((int(c[0][1]) - 1, g))
    V0 = np.array(V0); T = np.array(T); Q = np.array(Q); t0 = T[[a for a, _ in QT]]; grp = np.array([b for _, b in QT])
    bag = (grp == 'body') & (t0[:, 0] > .755) & (t0[:, 1] < .14) & (np.abs(V0[Q].mean(1)[:, 0]) < .8); Q0 = Q; Q = Q[~bag]; grp = grp[~bag]
    mouthv = np.zeros(len(V0), bool); mouthv[np.intersect1d(np.unique(Q0[bag]), np.unique(Q))] = 1; ze = V0[Q].mean(1)[:, 2]; eye = grp != 'body'; zc = {}
    for h in ('helper-l-eye', 'helper-r-eye'):
        m = grp == h; c = V0[np.unique(Q[m])].mean(0); eye[m & (ze < c[2] + .02)] = 0; grp[m & (ze < c[2] + .02)] = 'drop'
    Q = Q[grp != 'drop']; eyeq = (grp[grp != 'drop'] != 'body')
    used = np.unique(Q); mp = np.full(len(V0), -1); mp[used] = np.arange(len(used)); F = mp[Q]; n = len(used)
    R = V0[used]; tr = cKDTree(R); d, mir = tr.query(R * [-1, 1, 1]); print('verts', n, 'quads', len(F), 'mirror err', d.max())
    A, L = lap(F, n); mouth = mouthv[used]
    # weights
    WM = np.zeros((n, len(B)), np.float64); own = {b: i for i, x in enumerate(B) for b in x[2]}
    for b, a in wts.items():
        a = np.array(a); 
        if not len(a): continue
        v = mp[a[:, 0].astype(int)]; k = v >= 0; np.add.at(WM, (v[k], own.get(b, own['*'])), a[k, 1])
    er = np.unique(F[eyeq]); WM[er] = 0; WM[er, 4] = 1; WM /= WM.sum(1, keepdims=True)
    swap = [[x[0] for x in B].index(b[0][:-1] + {'L': 'R', 'R': 'L'}[b[0][-1]]) if b[0][-1] in 'LR' and b[1] else i for i, b in enumerate(B)]
    WM = (WM + WM[mir][:, swap]) / 2
    bw = np.zeros(len(V0))
    for b in ('breast.L', 'breast.R'): a = np.array(wts[b]); np.maximum.at(bw, a[:, 0].astype(int), a[:, 1])
    bw = bw[used]; out = {}
    for name, (male, mu) in SHAPE.items():
        V, _, J = person(male, mu); P = V[used] * .1
        c = [mp[int(np.array(wts['breast.' + s])[np.argmax(np.array(wts['breast.' + s])[:, 1]), 0])] for s in 'LR']
        m = np.zeros(n, bool)
        for i in c: m |= np.linalg.norm(P - P[i], axis=1) < (.05 if male else .03)
        if not male: m |= bw > .02
        P = fill(P, L, m)
        # the patch is a height field facing forward: take its depth from a thin-plate fit to the ring of vertices around it
        for sd in (1, -1):
            I = np.where(m & (sd * P[:, 0] > 0))[0]; c0 = P[I].mean(0); r = np.linalg.norm(P[I] - c0, axis=1).max()
            Nz = np.zeros(n); q = P[F]; fn = np.cross(q[:, 2] - q[:, 0], q[:, 3] - q[:, 1]); np.add.at(Nz, F.ravel(), np.repeat(fn[:, 2] / np.linalg.norm(fn, axis=1), 4)); Nz /= np.maximum(1, np.bincount(F.ravel(), minlength=n))
            K = np.where(~m & (np.linalg.norm(P - c0, axis=1) < r + .035) & (P[:, 2] > c0[2] - .12) & (Nz > .45))[0]
            P[I, 2] = RBFInterpolator(P[K, :2], P[K, 2], kernel='thin_plate_spline', smoothing=1e-6)(P[I, :2])
        good = (mir[mir] == np.arange(n)) & (d < .02); P = np.where(good[:, None], (P + P[mir] * [-1, 1, 1]) / 2, P)
        # close the lips: the open edge left by the mouth bag, upper and lower side meet halfway
        ek = np.sort(np.vstack([F[:, [i, (i + 1) % 4]] for i in range(4)]), 1); u, ct = np.unique(ek, axis=0, return_counts=True); bv = np.unique(u[ct == 1])
        m2 = [i for i in bv if abs(P[i, 0]) < .045 and mouth[i]]; m2 = np.array(m2); Y = P[m2]; dl = np.zeros((n, 3))
        lo_ = np.array([(q_[1] < np.mean(Y[np.argsort(np.abs(np.abs(Y[:, 0]) - abs(q_[0])))[:4], 1])) for q_ in Y])
        for side, oth in ((lo_, ~lo_), (~lo_, lo_)):
            o = np.argsort(np.abs(Y[oth, 0])); a = np.abs(Y[oth, 0])[o]
            for c in (1, 2): dl[m2[side], c] = (np.interp(np.abs(Y[side, 0]), a, Y[oth, c][o]) - Y[side, c]) / 2
        g_ = np.zeros(n, bool); g_[m2] = 1; tot = dl.copy()
        for r_ in range(4): nx_ = (A @ g_.astype(float) > 0) & ~g_; cnt = np.maximum(1, A @ g_.astype(float)); tot[nx_] = ((A @ (tot * g_[:, None])) / cnt[:, None])[nx_] * .7; g_ |= nx_
        P = P + tot
        y0 = P[:, 1].min(); s = HEIGHT[name] / (P[:, 1].max() - y0); fix = lambda X: (X * .1 - [0, y0, 0]) * s
        jp = lambda k: fix(V[skel['joints'][k]].mean(0)); H = []; TL = []
        for b in B:
            nm = HEADS.get(b[0]) or b[2][0]
            if b[0].startswith('grip'): nm = nm.replace('finger3', 'finger4'); 
            H.append(jp(skel['bones'][nm]['head'])); TL.append(jp(skel['bones'][nm]['tail']))
        H = np.array(H); TL = np.array(TL); H = (H + H[swap] * [-1, 1, 1]) / 2; TL = (TL + TL[swap] * [-1, 1, 1]) / 2
        fm = feminine if name == 'female' else masculine; H = fm(H); TL = fm(TL); Q0 = lids(fm((P - [0, y0, 0]) * s), F, eyeq);
        if name == 'male': out['canon'] = Q0; out['canon_J'] = H; out['canon_T'] = TL                       # muscles are drawn on this plain body, then carried to both shapes point by point
        out[name], H = physique(Q0, H, WM, [b[0] for b in B], name); out[name + '_J'] = H; out[name + '_T'] = TL
        nm = [b[0] for b in B]; print(name, {k: np.round(H[nm.index(k)], 3).tolist() for k in ('hips', 'spine1', 'chest', 'neck', 'head', 'clavL', 'uarmL', 'foreL', 'handL', 'thighL', 'shinL', 'footL', 'toesL')})
    np.savez(W + 'base.npz', F=F, W=WM, mir=mir, eyeq=eyeq, bones=np.array([b[0] for b in B]), parent=np.array([-1 if b[1] is None else [x[0] for x in B].index(b[1]) for b in B]), **out)
    # finger and toe joint lines on the finished male, for the cords painted on hands and feet
    import json; V, _, J = person(*SHAPE['male']); y0 = (V[used] * .1)[:, 1].min(); dg = {}
    P = V[used] * .1; s = HEIGHT['male'] / (P[:, 1].max() - y0); jp = lambda k: masculine((V[skel['joints'][k]].mean(0) * .1 - [0, y0, 0]) * s).tolist(); w0 = jp(skel['bones']['wrist.L']['head']); f0 = jp(skel['bones']['foot.L']['head'])
    for i in range(1, 6):
        b = lambda j: skel['bones']['finger%d-%d.L' % (i, j)]; dg['f%d' % i] = [w0 if i > 1 else jp(b(1)['head']), jp(b(1)['head']) if i > 1 else jp(b(2)['head']), jp(b(2)['head']) if i > 1 else jp(b(3)['head']), jp(b(3)['tail'])]
        b = lambda j: skel['bones']['toe%d-%d.L' % (i, j)]; dg['t%d' % i] = [f0, jp(b(1)['head']), jp(b(2)['head']), jp(b(2)['tail'])]
    json.dump(dg, open(W + 'digits.json', 'w'))
