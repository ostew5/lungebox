"""Names every piece of the reference that reaches the surface, and turns what was cast into paint: a muscle for each point, the position
along it (s, 0 at the upper or origin end) and across its fibres (w), and how it meets its neighbours. Piece numbers are those of the male model."""
import numpy as np, scipy.sparse as sp, charts, muscles
from scipy.spatial import cKDTree
G = muscles.GROUPS
# name: piece, group, how fibres run, where the belly starts and ends, options. For 'arm' and 'leg' the ends are positions along the limb
# (arm: 0 shoulder, 1 elbow, 2 wrist; leg: 0 hip, 1 knee, 2 ankle), otherwise parts of the muscle's own length.
T = {}
def m(piece, name, group, run, a=0., b=1., amp=6., tone=0., tend=.95, fib=1., apex=None):
    T[name] = dict(piece=piece, name=name, group=group, run=run, a=a, b=b, amp=amp, tone=tone, tend=tend, fib=fib * (1.35 if tone < .5 else 1), apex=apex)
ARM, PEC, DELT, TRAP, LAT, HIP = 'arm', (.232, 1.385, .02), (.305, 1.365, .0), (.20, 1.50, -.04), (.20, 1.34, -.02), (.17, .87, -.02)
m(108, 'pec sternal', 'Chest', 'fan', .03, .92, 9, apex=PEC); m(107, 'pec clavicular', 'Chest', 'fan', .03, .92, 7, apex=PEC); m(109, 'pec abdominal', 'Chest', 'fan', 0, .92, 5, apex=PEC)
m(131, 'delt front', 'Shoulders', 'fan', .05, .92, 8, apex=DELT); m(131, 'delt middle', 'Shoulders', 'fan', .08, .91, 9, apex=DELT); m(131, 'delt rear', 'Shoulders', 'fan', .05, .92, 8, apex=DELT)
m(139, 'biceps', 'Biceps', ARM, .22, .90, 10); m(141, 'brachialis', 'Biceps', ARM, .3, .98, 5)
m(145, 'triceps lateral', 'Triceps', ARM, .05, .72, 9); m(146, 'triceps long', 'Triceps', ARM, .05, .70, 9); m(147, 'triceps medial', 'Triceps', ARM, .2, .88, 6)
for p_, n_, b_ in ((159, 'brachioradialis', 1.52), (157, 'extensor radialis long', 1.42), (155, 'extensor radialis short', 1.55), (151, 'extensor digitorum', 1.66), (149, 'extensor ulnaris', 1.68), (171, 'flexor ulnaris', 1.70), (163, 'flexor digitorum', 1.72), (165, 'palmaris', 1.50), (167, 'flexor radialis', 1.58), (169, 'pronator', 1.45)):
    m(p_, n_, 'Forearms', ARM, .7, b_, 5.5)
m(175, 'thumb muscles', 'Forearms', ARM, 1.4, 1.84, 3)
m(100, 'trapezius upper', 'Traps', 'fan', .03, .93, 9, fib=1.1, apex=TRAP); m(100, 'trapezius', 'Upper back', 'fan', .08, .90, 8, fib=1.05, apex=TRAP)
m(101, 'lat', 'Lats', 'fan', .02, .92, 8, fib=1.5, apex=LAT); m(101, 'fascia', 'Lower back', 'axis', amp=1, tone=.88, fib=.8); m(101, 'erector', 'Lower back', 'axis', .1, .84, 5, tone=.06)
m(135, 'teres major', 'Upper back', 'axis', .06, .9, 9, fib=1.5); m(137, 'infraspinatus', 'Upper back', 'fan', .08, .88, 9, fib=1.5, apex=DELT)
m(110, 'rectus', 'Core', 'axis', 0, .96, 9.5); m(111, 'oblique', 'Core', 'slant', 0, .97, 4, fib=1.4); m(111, 'sheath', None, 'slant', amp=.3, tone=.34, fib=.9)
for i_, p_ in enumerate((124, 125, 126, 127, 129)): m(p_, 'serratus%d' % i_, 'Core', 'axis', .02, .93, 4.5)
m(185, 'glute med', 'Glutes', 'fan', .03, .9, 7, apex=HIP); m(187, 'glute max', 'Glutes', 'fan', .04, .9, 8, apex=HIP)
m(189, 'tfl', 'Glutes', 'leg', -.3, .2, 5, tend=.75); m(189, 'it band', None, 'leg', amp=1.2, tone=.78)
m(191, 'rectus femoris', 'Quads', 'penn', .06, .74, 9); m(193, 'vastus medialis', 'Quads', 'leg', 0, .88, 10); m(195, 'vastus lateralis', 'Quads', 'leg', 0, .82, 8); m(211, 'sartorius', 'Quads', 'leg', -.05, .93, 5)
m(213, 'gracilis', 'Adductors', 'leg', 0, .80, 4); m(203, 'adductor magnus', 'Adductors', 'leg', 0, .84, 5); m(209, 'adductor longus', 'Adductors', 'leg', 0, .80, 6); m(205, 'pectineus', 'Adductors', 'axis', .03, .92, 4)
m(197, 'biceps femoris', 'Hamstrings', 'leg', .12, .78, 9); m(199, 'semimembranosus', 'Hamstrings', 'leg', .12, .76, 7); m(201, 'semitendinosus', 'Hamstrings', 'leg', .1, .70, 7)
m(225, 'gastrocnemius medial', 'Calves', 'leg', 0, 1.55, 9); m(225, 'gastrocnemius lateral', 'Calves', 'leg', 0, 1.50, 8); m(225, 'achilles', None, 'leg', amp=2.5, tone=1, fib=.7)
m(223, 'soleus', 'Calves', 'leg', 1.0, 1.84, 6); m(219, 'peroneus', 'Calves', 'leg', 1.0, 1.76, 4.5); m(221, 'peroneus short', 'Calves', 'leg', 1.2, 1.85, 3)
m(215, 'tibialis anterior', None, 'leg', 1.05, 1.76, 6.5); m(217, 'toe extensor', None, 'leg', 1.05, 1.72, 4); m(227, 'peroneus third', None, 'leg', 1.3, 1.74, 2); m(229, 'big toe extensor', None, 'leg', 1.3, 1.72, 2)
m(54, 'scm', None, 'axis', .1, .94, 5); m(53, 'infrahyoid', None, 'axis', amp=2.5, tone=.12); m(68, 'infrahyoid2', None, 'axis', amp=2, tone=.12); m(71, 'infrahyoid3', None, 'axis', amp=2, tone=.12); m(73, 'scalenes', None, 'axis', amp=3)
for p_, n_ in ((238, 'ulna'), (239, 'radius'), (233, 'pelvis'), (328, 'iliac crest'), (329, 'sacrum'), (333, 'sternum'), (337, 'clavicle'), (387, 'femur'), (388, 'tibia'), (389, 'fibula'), (391, 'patella'), (335, 'scapula')):
    m(p_, n_, None, 'axis', amp=dict(patella=5, clavicle=4).get(n_, 1.5), tone=1, fib=.35)
m(None, 'ab line', 'Core', 'axis', amp=.3, tone=.76, fib=.5); m(None, 'spine line', None, 'axis', amp=.4, tone=.68, fib=.8); m(None, 'knee side', None, 'axis', amp=.6, tone=.5, fib=.7)
m(None, 'deep', None, 'axis', amp=0, tone=.22, fib=.8)          # hollows where nothing of theirs reaches the skin
NAMES = list(T)
def register():
    """Adds the reference muscles to the painted list, once; returns where they start. 'ref' is not a chart, so they are never drawn by hand."""
    for x in muscles.M:
        if x['name'] == 'tibia#knee': x['tone'] = .5                      # the sides of the knee: mid grey, the kneecap and its ligament stay pale
    if not any(x['chart'] == 'ref' for x in muscles.M):
        for n in NAMES:
            t = T[n]; muscles.M.append(dict(name=n, key=n.split(' 2')[0], group=G.index(t['group']) + 1 if t['group'] else 0, chart='ref', L=None, R=None, amp=t['amp'], t0=t['a'], t1=t['b'], tone=t['tone'], tend=t['tend'], sharp=1., fib=t['fib']))
    return next(i for i, x in enumerate(muscles.M) if x['chart'] == 'ref')
def smooth_on(F, n):
    e = np.vstack([F[:, [i, (i + 1) % 4]] for i in range(4)]); A = sp.coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (n, n)).tocsr(); A.data[:] = 1
    return A, sp.diags(1 / np.maximum(1, np.asarray(A.sum(1)).ravel())) @ A, e
def paint(d, r, hit):
    P = d['male'].astype(float); n = len(P); nm = d['bones'].tolist(); A, S, edges = smooth_on(d['F'], n); fr = charts.frames(dict(d, male=d['male'], male_J=d['male_J']))
    V, F, c, Y = r['V'], r['F'], r['c'], r['Y']; npc = c.max() + 1
    cent = np.array([np.bincount(c, V[:, k], npc) / np.bincount(c, minlength=npc) for k in range(3)]).T; size = np.array([np.bincount(c, minlength=npc)]).T
    named = [t['piece'] for t in T.values() if t['piece'] is not None]; alias = np.arange(npc)
    for p in named:                                                         # the other side's twin of a named piece means the same thing
        if cent[p, 0] > .012:
            q = np.argmin(np.linalg.norm(cent - cent[p] * [-1, 1, 1], axis=1) + 1e-3 * np.abs(size[:, 0] - size[p, 0]) / size[p, 0]); alias[q] = p
    piece = np.where(hit['face'] >= 0, alias[c[F[np.maximum(hit['face'], 0), 0]]], -1)
    au, av = charts.arm(fr, P); lu, lv = charts.leg(fr, P); tu, tv = charts.torso(fr, P); x, y, z = P.T
    onarm = d['W'][:, [nm.index(b) for b in ('uarmL', 'uarmTL', 'foreL', 'foreTL', 'handL')]].sum(1) > .5
    first = {}
    for k, name in enumerate(NAMES):
        p = T[name]['piece']
        if p is not None: first.setdefault(p, k)
    lab = np.full(n, -1)
    for p, k in first.items(): lab[piece == p] = k
    I = lambda name: NAMES.index(name)
    def put(sel, name): lab[sel] = I(name)
    # one piece of theirs, more than one muscle or tendon of ours
    q = piece == 131; front = np.interp(av, [-.42, -.15, .08, .3, .54], [46, 50, 56, 67, 79]); rear = np.interp(av, [-.42, -.15, .1, .32, .54], [128, 124, 117, 106, 90])
    put(q & (au >= front) & (au < rear), 'delt middle'); put(q & ((au >= rear) | (au < -90)), 'delt rear')
    q = piece == 100; put(q & (y < np.interp(np.abs(tu), [70, 100, 122, 140, 160, 180], [1.478, 1.481, 1.486, 1.498, 1.512, 1.525])), 'trapezius')
    q = piece == 101; edge = np.interp(y, [.90, 1.0, 1.06, 1.12, 1.22, 1.31], [120, 140, 141, 148, 166, 181]); fas = q & (tu > edge); put(fas, 'fascia')
    put(fas & (np.abs(x - np.interp(y, [1.02, 1.1, 1.22], [.040, .042, .030])) < np.interp(y, [1.0, 1.04, 1.11, 1.2, 1.26], [0, .016, .024, .013, 0])), 'erector')
    q = piece == 111; put(q & (x < np.interp(y, [.90, .95, 1.0, 1.08, 1.2, 1.36], [.155, .12, .098, .088, .084, .080])) & (y < 1.3) & (z > 0), 'sheath')
    q = piece == 189; put(q & (lv > .17 + .03 * np.sin(lu * .12)), 'it band')
    q = piece == 225; ang = np.where(lu < 0, lu + 360, lu); put(q & (ang < np.interp(lv, [.8, 1.0, 1.3, 1.6], [180, 180, 179, 180])), 'gastrocnemius lateral')
    ach = q & (lv > np.interp(np.abs(ang - 180), [0, 8, 20, 36, 60], [1.54, 1.58, 1.70, 1.82, 1.86])); put(ach, 'achilles')
    # behind the knee the calf heads only start low down, leaving the hollow between the hamstring tendons; the hip bone's knob is covered
    ba = np.abs(np.where(lu < 0, lu + 360, lu) - 180); q = np.isin(lab, [I('gastrocnemius medial'), I('gastrocnemius lateral'), I('achilles')]) & (ba < 80) & (lv < np.interp(ba, [0, 10, 24, 40], [1.14, 1.08, .93, .90]))
    hollow = q & (lv > .84) & (ba < np.interp(lv, [.84, 1.0, 1.14], [6, 26, 4])); lab[q & ~hollow] = -1; put(hollow, 'deep'); lab[(lab == I('femur')) & (lv < .35)] = -1
    lab[(lab == I('pec abdominal')) & (d['canon'][:, 0] < .11) & (y < np.percentile(y[lab == I('pec sternal')], 6))] = -1      # its hanging tip read as a lobe
    # the shin is a narrow strip of bone, with muscle either side of it well down the leg
    q = (lab == I('tibia')) & (lv > 1.14) & (lv < 1.74); put(q & (lu > 2), 'tibialis anterior'); put(q & (lu < -48), 'soleus')
    # soleus shows either side of the Achilles tendon below the calf heads
    q = np.isin(lab, [I('gastrocnemius medial'), I('gastrocnemius lateral')]) & (lv < 1.86) & (lv > np.interp(ba, [0, 14, 30, 46, 62], [1.52, 1.60, 1.66, 1.56, 1.38])); put(q, 'soleus')
    lab[(lv > .72) & (lv < 1.1) & (ba < 58) & (np.abs(lu) > 115) & ~onarm & np.isin(lab, [I(x) for x in NAMES if T[x]['group'] in ('Quads', 'Adductors', 'Glutes')])] = I('deep')
    lab[(lv > .55) & (lv < .84) & (np.abs(lu) > 135) & ~onarm & np.isin(lab, [I(x) for x in NAMES if T[x]['group'] == 'Quads'])] = -1      # no quad shows from behind
    body = lab >= 0
    # tendon lines the reference leaves to the imagination: the bands across the abs, the line down the middle, the diamond over the spine
    cx_, cy_, cz_ = d['canon'].astype(float).T; rect = lab == I('rectus')
    half = .0037 + .0038 * np.clip(np.abs(cx_ - .045) / .040, 0, 1.3) ** 4       # thin across the middle of each belly, wide at its corners, so they read round
    for ys in ((1.229, 1.237, 1.216), (1.164, 1.172, 1.155), (1.098, 1.106, 1.094)): put(rect & (np.abs(cy_ - np.interp(cx_, [.006, .047, .09], ys)) < half), 'ab line')
    mid_ = ((lab == I('rectus')) | (lab == I('sheath'))) & (cx_ < .0046) & (cz_ > 0); put(mid_, 'ab line')
    back = ((lab == I('trapezius')) | (lab == I('trapezius upper'))) & (cz_ < 0); put(back & (np.abs(cx_) < np.interp(cy_, [1.2, 1.3, 1.42, 1.455, 1.505, 1.555, 1.60], [0, .0025, .004, .009, .017, .006, .002])), 'spine line')
    q = (lab == I('femur')) | (lab == I('tibia')); knee = q & (lv > .8) & (lv < 1.16); ba = np.abs(np.where(lu < 0, lu + 360, lu) - 180); put(knee & (ba < 75), 'deep'); put(knee & (ba >= 75) & (np.abs(lu) > 38), 'knee side')
    c_ = (lab == I('clavicle')).astype(np.float32)
    for _ in range(9): c_ = S @ c_
    put((c_ > .2) & np.isin(lab, [I(x) for x in ('pec clavicular', 'pec sternal', 'trapezius upper', 'scm', 'delt front', 'scalenes')]), 'clavicle')
    # hollows: the back of the knee and other gaps between their pieces
    miss = (piece < 0) | ~body
    kneeback = miss & (lv > .86) & (lv < 1.14) & (np.abs(np.where(lu < 0, lu + 360, lu) - 180) < 50) & ~onarm; put(kneeback, 'deep'); miss &= ~kneeback
    ok = np.where(~miss)[0]; q = np.where(miss)[0]; _, j = cKDTree(P[ok]).query(P[q]); lab[q] = lab[ok[j]]
    back_knee = (ba < 72) & (lv > .72) & (lv < 1.12) & ~onarm & (np.abs(lu) > 100)
    put(back_knee & np.isin(lab, [I(x) for x in ('femur', 'tibia', 'patella', 'knee side', 'vastus medialis', 'vastus lateralis', 'sartorius', 'it band')]), 'deep')
    q = (lab == I('deep')) & (lv < 1.06) & (ba > np.interp(lv, [.8, .95, 1.06], [10, 27, 34])) & (ba < 72)       # the hamstring tendons run down either side of the hollow
    put(q & (lu > 0), 'biceps femoris'); put(q & (lu <= 0), 'semitendinosus')
    # round the borders off: each label is smoothed as a field; the three strongest are kept so that s6 can draw borders between vertices
    used = np.unique(lab); top = np.zeros((n, 3)); tid = np.zeros((n, 3), int)
    for k in used:
        f = (lab == k).astype(np.float32)
        for _ in range(3 if NAMES[k] in ('ab line', 'spine line') else 22): f = S @ f
        f = f * (1.6 if NAMES[k] in ('ab line', 'spine line') else 1.); j = top.argmin(1); g = f > top[np.arange(n), j]; top[g, j[g]] = f[g]; tid[g, j[g]] = k
    lab = tid[np.arange(n), top.argmax(1)]; field = (tid, top)
    # position along and across
    s = np.zeros(n, np.float32); w = np.zeros(n, np.float32)
    N = np.zeros_like(P); Ft = np.vstack([d['F'][:, [0, 1, 2]], d['F'][:, [0, 2, 3]]]); fn = np.cross(P[Ft[:, 1]] - P[Ft[:, 0]], P[Ft[:, 2]] - P[Ft[:, 0]])
    for k_ in range(3): np.add.at(N, Ft[:, k_], fn)
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
    rng = lambda v: (np.percentile(v, 1), max(np.percentile(v, 99) - np.percentile(v, 1), 1e-6))
    spans = {}; length = np.full(len(NAMES), .15); seg = lambda ch: np.linalg.norm(np.diff(np.array(fr[ch]), axis=0), axis=1).mean()
    for k in np.unique(lab):
        t = T[NAMES[k]]; q = np.where(lab == k)[0]; p = t['piece']
        if p is None: s[q] = .5; w[q] = .5; continue
        pv = Y[(alias[c] == p)]; pv = pv[pv[:, 0] > -.004] if cent[p, 0] > .012 else pv[pv[:, 0] >= 0]
        if len(pv) < 10: pv = P[q]
        mean = P[q].mean(0); _, U = np.linalg.eigh(np.cov((P[q] - mean).T)); ax = U[:, 2]; ax = -ax if ax[1] > 0 else ax; run = t['run']
        if run in ('arm', 'leg', 'penn'):
            chart = charts.arm if t['piece'] in (139, 141, 145, 146, 147, 149, 151, 155, 157, 159, 163, 165, 167, 169, 171, 175) else charts.leg
            u_, v_ = chart(fr, pv); lo, ln = rng(v_); au_, av_ = chart(fr, P[q]); s[q] = np.clip((av_ - lo) / ln, 0, 1)
            mid = np.degrees(np.angle(np.exp(1j * np.radians(au_)).mean())); da = (au_ - mid + 180) % 360 - 180
            bone = np.array(fr['arm' if chart is charts.arm else 'leg']); a0, a1 = bone[0], bone[2]; axis = (a1 - a0) / np.linalg.norm(a1 - a0); rad = np.linalg.norm((P[q] - a0) - np.outer((P[q] - a0) @ axis, axis), axis=1)
            lat = np.radians(da) * np.median(rad)
            if run == 'penn':                                               # feathered: fibres slant in to a middle seam
                mid_ = np.interp(s[q], np.linspace(0, 1, 9), [np.median(lat[np.abs(s[q] - g) < .12]) if (np.abs(s[q] - g) < .12).any() else 0 for g in np.linspace(0, 1, 9)])
                lat = np.abs(lat - mid_) * .82 + (av_ - lo) * .40 * .57
            lo2, ln2 = rng(lat); w[q] = np.clip((lat - lo2) / ln2, 0, 1)
            spans[k] = (np.clip((t['a'] - lo) / ln, 0, 1), np.clip((t['b'] - lo) / ln, 0, 1)); length[k] = ln * seg('arm' if chart is charts.arm else 'leg')
        else:
            if run == 'fan':
                ap = np.array(t['apex']); lo, ln = rng(np.linalg.norm(pv - ap, axis=1)); s[q] = np.clip(1 - (np.linalg.norm(P[q] - ap, axis=1) - lo) / ln, 0, 1)
                v = P[q] - ap; e1 = mean - ap; e1 /= np.linalg.norm(e1); nn = N[q].mean(0); nn -= e1 * (nn @ e1); nn /= np.linalg.norm(nn) + 1e-12; e2 = np.cross(nn, e1)
                lat = np.arctan2(v @ e2, v @ e1) * np.median(np.linalg.norm(v, axis=1))
            else:
                if run == 'slant': ax = np.array([-.55, -.78, .30]); ax = ax / np.linalg.norm(ax)
                elif NAMES[k] in ('rectus', 'fascia', 'erector'): ax = np.array([0, -1., 0])
                lo, ln = rng((pv - mean) @ ax); s[q] = np.clip(((P[q] - mean) @ ax - lo) / ln, 0, 1); side = np.cross(N[q], ax); side /= np.linalg.norm(side, axis=1, keepdims=True) + 1e-12; lat = ((P[q] - mean) * side).sum(1)
            lo2, ln2 = rng(lat); w[q] = np.clip((lat - lo2) / ln2, 0, 1); spans[k] = (t['a'], t['b']); length[k] = ln
    # which neighbour lies over which: by the height of their surfaces where the two meet, one answer for each pair
    h = hit['h'].astype(float); hs = h.copy()
    for _ in range(3): hs = S @ hs
    e0, e1 = edges[:, 0], edges[:, 1]; e0, e1 = np.r_[e0, e1], np.r_[e1, e0]; diff = lab[e0] != lab[e1]; e0, e1 = e0[diff], e1[diff]
    nb = len(NAMES); key = lab[e0] * nb + lab[e1]; dh = np.bincount(key, hs[e0] - hs[e1], nb * nb) / np.maximum(1, np.bincount(key, minlength=nb * nb))
    # how far along two rings of neighbours each side reaches
    deep = np.array([T[x]['tone'] >= .7 for x in NAMES]); over = np.where(dh[key] - dh[lab[e1] * nb + lab[e0]] >= 0, 1., -1.)
    over = np.where(deep[lab[e0]] & ~deep[lab[e1]], -1., np.where(deep[lab[e1]] & ~deep[lab[e0]], 1., over))       # muscle lies over tendon and bone
    pair = dh.reshape(nb, nb) - dh.reshape(nb, nb).T; pair = np.where(pair >= 0, 1, -1); pair[deep[:, None] & ~deep[None, :]] = -1; pair[~deep[:, None] & deep[None, :]] = 1
    bv, inv = np.unique(e0, return_inverse=True); ov = np.where(np.bincount(inv, over) >= 0, 1., -1.)
    dist, j = cKDTree(P[bv]).query(P, workers=-1)
    low = h.copy()
    for _ in range(150): low = S @ low
    rel = h - low
    for _ in range(3): rel = S @ rel
    t0 = np.zeros(len(NAMES)); t1 = np.ones(len(NAMES))
    for k, (a_, b_) in spans.items(): t0[k] = a_; t1[k] = b_
    print('reference paint: %d parts, gaps filled %.1f%%' % (len(np.unique(lab)), 100 * miss.mean()))
    return dict(lab=lab, s=s, w=w, over=ov[j].astype(np.float32), dist=dist.astype(np.float32), rel=rel.astype(np.float32), pair=pair.astype(np.int8), t0=t0, t1=t1, length=length, fid=field[0].astype(np.int16), fw=field[1].astype(np.float32), names=np.array(NAMES))

def load(path):
    """The saved paint, with the reference muscles registered and their belly ends filled in."""
    p = dict(np.load(path)); base = register()
    for k, n in enumerate(p['names']): muscles.M[base + k].update(t0=float(p['t0'][k]), t1=float(p['t1'][k]), len=max(float(p['length'][k]), .03))
    return base, p
def overlay(base, p, lab, s, w, skull, corners, bary):
    """Puts the reference over the hand-painted layout everywhere but the head, hands and feet. Each point is given as the dense vertices
    around it (corners) with their weights (bary)."""
    keep = [i for i, x in enumerate(muscles.M[:base]) if x['name'] in ('wrist band', 'ankle band')]
    put = (lab != -2) & (lab != -3) & ~skull & ~np.isin(lab, keep); near = corners[np.arange(len(corners)), bary.argmax(1)]
    # where the painted layout reads better than the reference, it stays: the abdominal wall and flank, the shoulder blade the hamstrings and the knee
    nm = list(p['names']); old = np.array([x['name'] for x in muscles.M[:base]] + ['', '', '']); was = old[np.where(lab >= 0, np.minimum(lab, base - 1), -1)]; is_ = lambda *k: np.isin(p['lab'][near], [nm.index(i) for i in k])
    put &= ~(np.char.startswith(was, 'rectus') | is_('rectus', 'ab line', 'sheath') & (lab >= 0))
    put &= ~(np.isin(was, ['infraspinatus', 'teres major', 'teres minor']) & is_('trapezius', 'lat', 'infraspinatus', 'teres major', 'spine line'))
    put &= ~(np.char.startswith(was, 'oblique') & is_('oblique', 'sheath', 'deep', 'rectus', 'lat'))
    put &= ~np.isin(was, ['patella', 'quad tendon', 'tibia#lig', 'popliteal', 'tibia#knee'])
    put &= ~np.isin(was, ['biceps femoris', 'semitendinosus', 'semimembranosus'])                  # two long bellies parting round the hollow of the knee
    put &= ~(np.isin(was, ['vastus medialis', 'vastus lateralis', 'rectus femoris', 'thighfill']) & (s > .6))   # the quads come down beside the kneecap
    put &= ~((was != '') & is_('femur', 'tibia', 'patella', 'knee side') & np.isin(was, ['thighfill', 'shankfill', 'it band', 'sartorius', 'gracilis']))
    fid = p['fid'][corners].reshape(len(corners), -1); fw = (p['fw'][corners] * bary[:, :, None]).reshape(len(corners), -1)
    score = np.stack([(fw * (fid == fid[:, [c]])).sum(1) for c in range(fid.shape[1])], 1); k = fid[np.arange(len(fid)), score.argmax(1)]
    same = (p['lab'][corners] == k[:, None]) * bary + 1e-9 * bary; same /= same.sum(1, keepdims=True)
    lab = np.where(put, base + k, lab).astype(np.int16); s = np.where(put, (p['s'][corners] * same).sum(1), s).astype(np.float32); w = np.where(put, (p['w'][corners] * same).sum(1), w).astype(np.float32)
    return lab, s, w, put, near
