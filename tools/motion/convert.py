"""Turns the exercise clips of talktofit-3d-exercises (MIT) into small movement data for John and Jane.
   python3 -I tools/motion/convert.py <its folder> [id ...]        writes motion/c-<set>.js and motion/catalog.js
Only the male body's correct form is read. Joint positions come out of its joint matrices with the body's own rest joints (motions/rig.py and
motions/body.py there), are scaled to our leg length, and are kept at as few key poses as give every joint back within 5 mm and 1 degree."""
import base64, json, re, pathlib, shutil, struct, sys
import numpy as np

OUT = pathlib.Path(__file__).resolve().parents[2] / 'motion'
H = 1.82
def rest():
    r = {}
    for s in (-1, 1):
        for n, v in (('shoulder', (.106, .782, -.029)), ('elbow', (.162, .641, -.032)), ('wrist', (.212, .52, -.004))): r[n, s] = np.array(v) * H * [s, 1, 1]
        for n, v in (('hip', (.092, .955, -.015)), ('knee', (.126, .53, -.045)), ('ankle', (.145, .085, -.066))): r[n, s] = np.array(v) * [s, 1, 1]
    return r
REST = rest(); dist = lambda a, b: np.linalg.norm(REST[a, 1] - REST[b, 1])
SCALE = (0.44 + 0.43) / (dist('hip', 'knee') + dist('knee', 'ankle'))   # LIMB.thigh and shin in core/moves.js
POS, ONE = 10000, 32767                                                   # int16 steps: a tenth of a millimetre, and a quaternion's parts
# a key pose: the hips, three turns (pelvis, chest, head), then per side (+x first) shoulder, hand, elbow, hand's turn, ankle, knee, foot's turn
SIDE = ('sh', 'hand', 'elbow', 'G', 'ankle', 'knee', 'F'); TURNS = {'P', 'C', 'Hd', 'G', 'F'}
HANDS = {'grip': 1, 'overhead': 1, 'grip-rest': 0.3, 'palm': 0, 'palm-flat': 0, 'palm-bend': 0}

def quat(R):
    U, _, Vt = np.linalg.svd(R); R = U @ Vt
    t = np.trace(R)
    if t > 0: s = np.sqrt(t + 1) * 2; q = [(R[2, 1] - R[1, 2]) / s, (R[0, 2] - R[2, 0]) / s, (R[1, 0] - R[0, 1]) / s, s / 4]
    else:
        i = int(np.argmax(np.diag(R))); j, k = (i + 1) % 3, (i + 2) % 3; s = np.sqrt(max(1e-12, 1 + R[i, i] - R[j, j] - R[k, k])) * 2
        q = [0, 0, 0, (R[k, j] - R[j, k]) / s]; q[i], q[j], q[k] = s / 4, (R[j, i] + R[i, j]) / s, (R[k, i] + R[i, k]) / s
    return np.array(q) / np.linalg.norm(q)

def clip(path):
    raw = path.read_bytes(); start = struct.unpack('<I', raw[4:8])[0]; h = json.loads(raw[8:start])
    arr = lambda k, t: np.frombuffer(raw[start + h['layout'][k][0]:start + sum(h['layout'][k])], t)
    return h, arr

def poses(h, arr, joints, key='good'):
    """One dict of our numbers per pose of the path."""
    M = arr(h['paths'][key], '<f4').reshape(-1, len(joints), 3, 4).astype(float); at = {n: i for i, n in enumerate(joints)}
    flat = h['rig'].split('body-')[1].rsplit('-', 1)[0].startswith('palm')
    out = []
    for m in M:
        on = lambda j, v: m[at[j]][:, :3] @ v + m[at[j]][:, 3]
        P, C, Hd = (m[at[n]][:, :3] for n in ('pelvis', 'chest', 'head'))
        o = {'p': (on('pelvis', REST['hip', 1]) + on('pelvis', REST['hip', -1])) / 2, 'n': on('chest', np.array([0, .782, -.029]) * H), 'P': P, 'C': C, 'Hd': Hd}
        for s, k in ((1, 'R'), (-1, 'L')):   # their R is the side of positive x, our first
            x = '+' if s > 0 else '-'
            o['sh' + x] = on('upper' + k, REST['shoulder', s]); o['elbow' + x] = on('fore0' + k, REST['elbow', s])
            # the middle of the fist, or for a flat hand the wrist, which is what stands on the floor
            o['hand' + x] = on('fore2' + k, REST['wrist', s]) if flat else m[at['grip' + k]][:, 3]
            o['G' + x] = m[at['grip' + k]][:, :3]
            o['ankle' + x] = on('foot' + k, REST['ankle', s]); o['knee' + x] = on('shin' + k, REST['knee', s]); o['F' + x] = m[at['foot' + k]][:, :3]
        for n in o:
            if n.rstrip('+-') not in TURNS: o[n] = o[n] * SCALE
        out.append(o)
    return out

NAMES = ['p', 'n', 'P', 'C', 'Hd'] + [n + x for x in '+-' for n in SIDE]
def flat_pose(o, before):
    v = []
    for n in NAMES:
        if n.rstrip('+-') in TURNS:
            q = quat(o[n]); i = len(v)
            if before is not None and np.dot(q, before[i:i + 4]) < 0: q = -q
            v += list(q)
        else: v += list(o[n])
    return np.array(v)

# the numbers of one side mirrored into the other: a place flips x, a turn (x, y, z of its quaternion) flips y and z
def _layout():
    mirror, slack = [], []
    for n in SIDE:
        mirror += [1, -1, -1] if n in TURNS else [-1, 1, 1]; slack += [160 if n in TURNS else 20] * 3
    head = [20] * 6 + [160] * 9
    return len(head), np.array(mirror), np.array(head + slack * 2)
HEAD, MIRROR, SLACK = _layout()

SPANS = []
def _spans():
    i = 0
    for n in NAMES:
        t = n.rstrip('+-') in TURNS; SPANS.append((i, 4 if t else 3, t)); i += 4 if t else 3
_spans()

def err(V, a, b):
    """The worst miss, as a share of what's allowed, between poses a and b and everything in between blended from them."""
    worst, at = 0, None
    for i in range(a + 1, b):
        f = (i - a) / (b - a); m = V[a] * (1 - f) + V[b] * f
        for s, n, turn in SPANS:
            if turn:
                q = m[s:s + 4] / max(1e-9, np.linalg.norm(m[s:s + 4])); e = 2 * np.degrees(np.arccos(min(1, abs(q @ V[i][s:s + 4])))) / 1.0
            else: e = np.linalg.norm(m[s:s + 3] - V[i][s:s + 3]) / 0.005
            if e > worst: worst, at = e, i
    return worst, at

def reduce(V):
    keep = {0, len(V) - 1}
    def split(a, b):
        if b - a < 2: return
        w, i = err(V, a, b)
        if w > 0.95: keep.add(i); split(a, i); split(i, b)
    split(0, len(V) - 1); return sorted(keep)

def curve(depth, tol=0.004):
    """The timing: (frame, place on the path) points that give every frame back within tol."""
    keep = {0, len(depth) - 1}
    def split(a, b):
        if b - a < 2: return
        e = np.abs(np.interp(np.arange(a, b + 1), [a, b], [depth[a], depth[b]]) - depth[a:b + 1]); i = int(e.argmax())
        if e[i] > tol: keep.add(a + i); split(a, a + i); split(a + i, b)
    split(0, len(depth) - 1); return [(i, float(depth[i])) for i in sorted(keep)]

def track(rows, spans):
    """Key frames of a moving part or cable: the same idea as the joints', with its own keys. rows: one array per pose."""
    keep = {0, len(rows) - 1}
    def split(a, b):
        worst, at = 0, None
        for i in range(a + 1, b):
            f = (i - a) / (b - a); m = rows[a] * (1 - f) + rows[b] * f
            for s, n, tol in spans:
                if n == 4: e = 2 * np.degrees(np.arccos(min(1, abs(m[s:s + 4] @ rows[i][s:s + 4]) / max(1e-9, np.linalg.norm(m[s:s + 4]))))) / tol
                else: e = np.linalg.norm(m[s:s + n] - rows[i][s:s + n]) / tol
                if e > worst: worst, at = e, i
        if worst > 0.95: keep.add(at); split(a, at); split(at, b)
    split(0, len(rows) - 1); return sorted(keep)

def machine(h, arr, poses_n):
    """What stands around the movement: meshes that stay put, meshes that move as they are, and cables. All in our scale."""
    place = lambda p: [round(float(x) * SCALE, 4) for x in p[:3]] + [round(float(x), 4) for x in p[3:]]
    still = [[p[0], *place(p[1:])] for p in h.get('pieces') or []]
    if h.get('stationary'): still.append([h['stationary'], 0, 0, 0, 0, 0, 0, 1])
    moving, cables = [], []
    def packed(rows, spans, scale):
        keys = track(rows, spans); last = len(rows) - 1
        v = np.clip(np.round(np.array([rows[i] for i in keys]) * scale), -32768, 32767).astype('<i2')
        return base64.b64encode(struct.pack('<H', len(keys)) + struct.pack(f'<{len(keys)}H', *[round(k / last * 65535) if last else 0 for k in keys]) + v.tobytes()).decode()
    names = h.get('rigid') or []
    if names:
        R = arr('goodRigid', '<f4').reshape(-1, len(names), 7).astype(float); R[:, :, :3] *= SCALE
        for i, n in enumerate(names): moving.append([n, packed(R[:, i], [(0, 3, .006), (3, 4, 1.0)], np.r_[[POS] * 3, [ONE] * 4])])
    # simple shapes [shape, width, depth, colour], moving, or with six more numbers for both ends, fixed
    parts = h.get('parts') or []; free = [p for p in parts if len(p) == 4]; i = 0
    P = arr('goodParts', '<f4').astype(float).reshape(-1, len(free), 6) * SCALE if free and 'goodParts' in h['layout'] else None
    for shape, w, d, color, *ends in parts:
        r = round((w + d) * SCALE / 4, 4)
        if ends: cables.append([r, packed(np.repeat([np.array(ends, float) * SCALE], 2, 0), [(0, 3, .01), (3, 3, .01)], POS)])
        elif P is not None: cables.append([r, packed(P[:, i], [(0, 3, .01), (3, 3, .01)], POS)]); i += 1
    return [still, moving, cables]

def convert(source, e, joints):
    h, arr = clip(source / 'data/clips' / f"{e['id']}-male.bin")
    rows = []
    for o in poses(h, arr, joints): rows.append(flat_pose(o, rows[-1] if rows else None))
    V = np.array(rows); keys = reduce(V)
    # the w of each turn is left out: the sign is chosen so it's positive, and it's worked out from the other three
    cols = []
    for i in keys:
        data = []
        for s, n, turn in SPANS:
            v = V[i][s:s + n]
            if turn: v = (v if v[3] >= 0 else -v)[:3] * ONE
            else: v = v * POS
            data += list(v)
        cols.append(np.clip(np.round(data), -32768, 32767).astype(int))
    Q = np.array(cols); sides = (Q.shape[1] - HEAD) // 2
    # a two-sided movement keeps one side only: the other is its mirror image
    # the two sides of one of theirs differ by a few centimetres where the movement means them to match, so that much is allowed
    mirror = bool((np.abs(Q[:, HEAD + sides:] - Q[:, HEAD:HEAD + sides] * MIRROR) <= np.where(SLACK[HEAD:HEAD + sides] > 20, 3000, 600)).all())
    if mirror: Q = Q[:, :HEAD + sides]
    # what never changes (planted feet, a still back) is written once
    still = (Q.max(0) - Q.min(0)) <= SLACK[:Q.shape[1]]
    mask = bytearray(8)
    for i, f in enumerate(still):
        if f: mask[i >> 3] |= 1 << (i & 7)
    mid = np.round((Q.max(0) + Q.min(0)) / 2).astype(int)
    data = [int(x) for x in mid[still]] + [int(x) for x in Q[:, ~still].ravel()]
    times = curve(arr('depth', '<f4').astype(float)); last = len(V) - 1
    block = bytes([mirror]) + bytes(mask) + struct.pack(f'<{len(keys)}H', *[round(k / last * 65535) if last else 0 for k in keys]) + b''.join(struct.pack('<2H', f, round(d * 65535)) for f, d in times) + struct.pack(f'<{len(data)}h', *data)
    cam = h['camera']; fx, fy, fz = cam['from']; view = [round(float(np.degrees(np.arctan2(fx, fz)))), round(float(np.degrees(np.arcsin(fy / np.linalg.norm([fx, fy, fz])))))]
    rig = h['rig'].split('body-')[1].rsplit('-', 1)[0]
    meta = [len(keys), len(times), h['fps'], view, HANDS[rig], 1 if rig.startswith('palm') else 0, [h.get('prop') or '', len(h.get('propJoints') or [])]]
    return meta, block, machine(h, arr, len(V))

def mesh(source, name):
    """One piece of equipment, cut down to a few thousand triangles at most: runs of at most 255 byte-sized points and triangle indices, one list per shade."""
    import fast_simplification
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    f = source / 'data/equipment' / name; h = json.loads(f.with_suffix('.json').read_text()); raw = f.with_suffix('.bin').read_bytes()
    a = lambda k, t: np.frombuffer(raw[h['layout'][k][0]:sum(h['layout'][k])], t)
    v = a('positions', '<f4').reshape(-1, 3).astype(float) * SCALE; index = np.split(a('indices', '<u2').astype(int), np.cumsum(h['counts'])[:-1])
    shades = {}
    for tri, color in zip(index, h['colors']):
        if not len(tri): continue
        # three shades of our own dark grey stand for their colours: 0 frame, 1 pads and plates, 2 bright fittings
        r, g, b = color >> 16 & 255, color >> 8 & 255, color & 255; light = .3 * r + .59 * g + .11 * b
        shades.setdefault(1 if light < 70 else 2 if light > 190 else 0, []).append(tri.reshape(-1, 3))
    out = []; count = 0; size = 0; all_tris = sum(len(t) for l in shades.values() for t in l)
    # every connected part (a tube, a plate, a pad) is thinned on its own, so none is torn or lost: gym machines up to about 9000 triangles in all,
    # a bench or a box about 700, and never fewer for a part than it needs to keep its outline
    budget = 6000 if name.startswith('gym-') else 700
    welded = []; parts = []
    for shade, l in sorted(shades.items()):
        tri = np.concatenate(l)
        _, first, weld = np.unique(np.round(v * 1000).astype(int), axis=0, return_index=True, return_inverse=True); p = v[first]; tri = weld.ravel()[tri]
        tri = tri[(tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 2] != tri[:, 0])]
        m = coo_matrix((np.ones(len(tri) * 2), (np.r_[tri[:, 0], tri[:, 1]], np.r_[tri[:, 1], tri[:, 2]])), shape=(len(p),) * 2)
        lab = connected_components(m, directed=False)[1]
        for c in np.unique(lab[tri[:, 0]]):
            used, t = np.unique(tri[lab[tri[:, 0]] == c], return_inverse=True); parts.append((shade, p[used], t.reshape(-1, 3)))
    def thin(p, t, want):
        """The part with about `want` triangles, or more where that would change its outline."""
        size = np.ptp(p, axis=0)
        while len(t) > want * 1.2:
            p2, t2 = fast_simplification.simplify(p.astype(np.float32), t.astype(np.int32), 1 - want / len(t), agg=3)
            if len(t2) and np.all(np.abs(np.ptp(p2, axis=0) - size) <= np.maximum(0.008, size * 0.08)): return np.asarray(p2, float), np.asarray(t2)
            want *= 1.7
        return p, t
    # the share each part keeps, found so the whole comes to the budget with the small parts left whole
    low, high = 0.0, 1.0
    for _ in range(20):
        ratio = (low + high) / 2; total = sum(max(min(len(t), 28), len(t) * ratio) for _, _, t in parts)
        low, high = (ratio, high) if total < budget else (low, ratio)
    done = {}
    for shade, p, t in parts:
        p, t = thin(p, t, max(min(len(t), 28), len(t) * low))
        got = done.setdefault(shade, [[], [], 0]); got[0].append(p); got[1].append(t + got[2]); got[2] += len(p)
    welded = [(shade, np.concatenate(P), np.concatenate(T)) for shade, (P, T, _) in done.items()]
    for shade, p, tri in welded:
        # in runs of at most 255 points, so a corner is one byte
        P, I, ids = [], [], {}
        def flush():
            nonlocal P, I, ids, count, size
            if I:
                # a point is one byte a side, counted from the run's corner: a few millimetres at most, as the runs are small
                q = np.array(P); corner = q.min(0); step = max(0.001, float(np.ptp(q, axis=0).max()) / 255)
                a_ = np.round((q - corner) / step).astype('u1').tobytes(); b_ = bytes(I)
                out.append([shade, [round(float(x), 3) for x in corner], round(step, 5), base64.b64encode(a_).decode(), base64.b64encode(b_).decode()]); count += len(I) // 3; size += len(a_) + len(b_)
            P, I, ids = [], [], {}
        for t in tri[np.lexsort(np.round(p[tri].mean(1) / 0.25).astype(int).T)]:
            if len(P) > 252: flush()
            for k in t:
                if k not in ids: ids[k] = len(P); P.append(p[k])
                I.append(ids[k])
        flush()
    (OUT / f'm-{name}.js').write_text(f"LungeClips.mesh('{name}', {json.dumps(out, separators=(',', ':'))});\n")
    return count, size

def main():
    source = pathlib.Path(sys.argv[1]); only = set(sys.argv[2:])
    cat = json.loads((source / 'data/catalog.json').read_text()); joints = json.loads((source / 'data/rigs/body-grip-male.json').read_text())['joints']
    OUT.mkdir(exist_ok=True); sets = {}; total = 0; keys = []; used = set()
    for e in cat:
        if only and e['id'] not in only: continue
        j = json.loads((source / 'data/rigs' / (clip(source / 'data/clips' / f"{e['id']}-male.bin")[0]['rig'] + '.json')).read_text())['joints']
        meta, block, gear = convert(source, e, j); keys.append(meta[0]); total += len(block); used.update(x[0] for x in gear[0] + gear[1])
        sets.setdefault(e['set'], {})[e['id']] = meta + [base64.b64encode(block).decode()] + ([gear] if any(gear) else [])
    head = "/* Made by tools/motion/convert.py from talktofit-3d-exercises, Copyright (c) 2026 Mustafa Cihat Aykas, MIT licence: see motion/LICENSE.txt */\n"
    for s, d in sets.items(): (OUT / f'c-{s}.js').write_text(head + f"LungeClips.add({json.dumps(d, separators=(',', ':'))});\n")
    # id: set, name, muscles with their shares, mistake ids (kept for showing wrong form later)
    (OUT / 'catalog.js').write_text(head + 'LungeClips.setCatalog(' + json.dumps({e['id']: [e['set'], e['name'], [[m['name'], m['share']] for m in e['muscles']], [m['id'] for m in e['mistakes']]] for e in cat}, separators=(',', ':')) + ');\n')
    # the ids by themselves, for matching names (core/clip-match.js)
    f = OUT.parent / 'core/clip-match.js'
    if not only and f.exists(): f.write_text(re.sub(r'const CLIP_IDS = `[^`]*`', 'const CLIP_IDS = `' + ' '.join(e['id'] for e in cat) + '`', f.read_text()))
    shutil.copy(source / 'LICENSE', OUT / 'LICENSE.txt'); shutil.copy(source / 'data/equipment/gym3d-LICENSE.txt', OUT / 'gym3d-LICENSE.txt')
    size = [mesh(source, n) for n in sorted(used)]
    print(len(used), 'meshes', sum(a for a, _ in size), 'triangles', sum(b for _, b in size) // 1024, 'KB; most in one', max(a for a, _ in size))
    print(len(keys), 'clips', total // 1024, 'KB of data, keys median', sorted(keys)[len(keys) // 2], 'most', max(keys))

main()
