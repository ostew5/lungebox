"""Step 6. Bakes the sculpt onto the light mesh's uvs: tangent-space normals per body, plus shared shade (occlusion, creases, fibre
streaks), tone (muscle to tendon) and muscle-group id. Works at 2048 and halves. Writes work/bake.npz."""
import sys, os; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import numpy as np, numba as nb, muscles, cv2, refpaint
from scipy.spatial import cKDTree
from assign import assign
from rast import vnormals
W = HERE + '/../work/'; R = 2048
@nb.njit(cache=True)
def raster(uv, R, eps=1e-3):
    ti = np.full((R, R), -1, np.int64); bc = np.zeros((R, R, 3), np.float32)
    for i in range(uv.shape[0]):
        x0, y0, x1, y1, x2, y2 = uv[i, 0, 0] * R, uv[i, 0, 1] * R, uv[i, 1, 0] * R, uv[i, 1, 1] * R, uv[i, 2, 0] * R, uv[i, 2, 1] * R; d = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
        if abs(d) < 1e-12: continue
        for y in range(max(0, int(min(y0, y1, y2)) - 1), min(R - 1, int(max(y0, y1, y2)) + 1) + 1):
            for x in range(max(0, int(min(x0, x1, x2)) - 1), min(R - 1, int(max(x0, x1, x2)) + 1) + 1):
                px = x + .5; py = y + .5; u = ((y1 - y2) * (px - x2) + (x2 - x1) * (py - y2)) / d; v = ((y2 - y0) * (px - x2) + (x0 - x2) * (py - y2)) / d; w = 1 - u - v
                if u < -eps or v < -eps or w < -eps: continue
                ti[y, x] = i; bc[y, x, 0] = u; bc[y, x, 1] = v; bc[y, x, 2] = w
    return ti, bc
def tri(F): return np.vstack([F[:, [0, 1, 2]], F[:, [0, 2, 3]]])
def unit(v): return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)
def tangents(P, N, uv, F):
    """Same recipe as body.js: per-vertex tangent from uv gradients, made perpendicular to the normal."""
    e1 = P[F[:, 1]] - P[F[:, 0]]; e2 = P[F[:, 2]] - P[F[:, 0]]; a = uv[F[:, 1]] - uv[F[:, 0]]; b = uv[F[:, 2]] - uv[F[:, 0]]; T = np.zeros_like(P)
    t = (e1 * b[:, 1:] - e2 * a[:, 1:])                                       # weighted by uv area
    for k in range(3): np.add.at(T, F[:, k], t)
    return unit(T - N * (N * T).sum(1, keepdims=True))
def hash2(i, j, seed): x = np.sin(i * 127.1 + j * 311.7 + seed * 74.7) * 43758.5453; return x - np.floor(x)
def noise(x, y, seed=0):
    i = np.floor(x); j = np.floor(y); fx = x - i; fy = y - j; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy)
    return (hash2(i, j, seed) * (1 - fx) + hash2(i + 1, j, seed) * fx) * (1 - fy) + (hash2(i, j + 1, seed) * (1 - fx) + hash2(i + 1, j + 1, seed) * fx) * fy
def segd(P, pts):
    """Distance to a polyline and position along it."""
    best = np.full(len(P), 9.); 
    for a, b in zip(pts[:-1], pts[1:]): ab = b - a; t = np.clip((P - a) @ ab / (ab @ ab), 0, 1); best = np.minimum(best, np.linalg.norm(P - a - t[:, None] * ab, axis=1))
    return best
def fill(img, mask, it=24):
    """Bleeds chart colours into the gutters so filtering never picks up background."""
    from scipy.ndimage import distance_transform_edt
    ix = distance_transform_edt(~mask, return_distances=False, return_indices=True); return img[ix[0], ix[1]]
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
if __name__ == '__main__':
    d = dict(np.load(W + 'dense.npz')); d['male'] = d['canon']; d['male_J'] = d['canon_J'];   # everything painted refers to the plain body
    q = np.load(W + 'sculpt.npz'); low = np.load(W + 'low.npz'); F = d['F'].astype(np.int64); Ft = tri(F); uvt = np.vstack([d['uv'][:, [0, 1, 2]], d['uv'][:, [0, 2, 3]]]).astype(np.float64)
    ti, bc = raster(uvt, R); mask = ti >= 0; tt = ti[mask]; bb = bc[mask].astype(np.float64); at = lambda A: sum(A[Ft[tt, k]] * (bb[:, k, None] if A.ndim > 1 else bb[:, k]).astype(A.dtype) for k in range(3))
    P = at(d['male'].astype(float)); Wt = np.empty((len(tt), d['W'].shape[1]), np.float32)
    for c_ in range(Wt.shape[1]): Wt[:, c_] = at(d['W'][:, c_])
    eye = np.r_[d['chart'], d['chart']][tt] == 6
    lab, s, w, x = assign(d, P, Wt); base, paint = refpaint.load(W + 'paint.npz'); lab, s, w, put, near = refpaint.overlay(base, paint, lab, s, w, x['skull'], Ft[tt], bb); over = paint['over'][near] > 0; lab[eye] = -3; put &= ~eye; del Wt; x = {k: v for k, v in x.items() if k in ('skull', 'hand', 'foot')}; nT = len(lab); print('texels', nT, 'of', R * R)
    # tidy the borders: median filter on the label image, then re-read position along and across for the texels that changed hands
    Li = np.zeros((R, R), np.uint8); Li[mask] = lab + 4; Li = cv2.medianBlur(fill(Li, mask), 7)[mask].astype(int) - 4; ch = np.where((Li != lab) & (Li >= 0))[0]
    for k in np.unique(Li[ch]):
        I = ch[Li[ch] == k]; S_ = np.where(lab == k)[0]
        if len(S_): _, j = cKDTree(P[S_]).query(P[I]); s[I] = s[S_[j]]; w[I] = w[S_[j]]
    keepb = (Li < 0) != (lab < 0); lab = np.where(keepb, lab, Li)
    keys = [m['key'] for m in muscles.M]; uk = {k: i for i, k in enumerate(dict.fromkeys(keys))}; kid = np.array([uk[k] for k in keys] + [-9, -8, -7]); L = np.where(lab >= 0, kid[lab], lab - 100)
    # distance to the nearest border between two muscles
    Limg = np.full((R, R), -999); Limg[mask] = L; e = np.zeros((R, R), bool)
    for ax in (0, 1): df = (np.diff(Limg, axis=ax) != 0); sl = [slice(None)] * 2; sl[ax] = slice(0, -1); a = Limg[tuple(sl)]; sl2 = [slice(None)] * 2; sl2[ax] = slice(1, None); b = Limg[tuple(sl2)]; e[tuple(sl)] |= df & (a != -999) & (b != -999)
    db, jb = cKDTree(P[e[mask]]).query(P, workers=-1)
    # which of the two muscles at the nearest border this texel belongs to decides whether it lies over or under, so the edge runs clean
    Mimg = np.full((R, R), -999); Mimg[mask] = lab; other = np.full((R, R), -999)
    for ax in (1, 0): nxt = np.roll(Mimg, -1, ax); d_ = (np.roll(Limg, -1, ax) != Limg) & (nxt != -999); other[d_] = nxt[d_]
    ea = Mimg[mask][e[mask]]; eb = other[mask][e[mask]]; la = ea[jb]; lb_ = eb[jb]; opp = np.where(lab == la, lb_, la)
    both = put & (opp >= base) & (lab >= base); over = np.where(both, paint['pair'][np.clip(lab - base, 0, None), np.clip(opp - base, 0, None)] > 0, over)
    # physical size of each muscle, for fibre spacing
    tone = np.zeros(nT); hf = np.zeros(nT); alb = np.ones(nT); fine = at(d['male'].astype(float)); area = np.ones(nT)
    pu = np.zeros((R, R, 3)); pu[mask] = P; dA = np.zeros((R, R)); dA[:-1, :-1] = np.linalg.norm(np.cross(pu[1:, :-1] - pu[:-1, :-1], pu[:-1, 1:] - pu[:-1, :-1]), axis=2); dA = dA[mask]; dA[dA > 1e-5] = np.median(dA)
    for k, m in enumerate(muscles.M):
        I = np.where(lab == k)[0]
        if len(I) < 30: continue
        si = s[I]; b = np.clip((si * 16).astype(int), 0, 15); cs = np.array([P[I][b == j].mean(0) for j in range(16) if (b == j).sum() > 4]); ln = max(np.linalg.norm(np.diff(cs, axis=0), axis=1).sum() * 1.05, .01); wd = dA[I].sum() / ln
        ref = m['chart'] == 'ref'; ln = m['len'] if ref else ln                      # the reference knows its own length, hidden parts and all
        nf = max(4, wd / .0043); nf *= np.clip(.3 / max(np.ptp(np.percentile(w[I], [25, 75])), 1e-3), 1, 3) if ref else 1   # a fan's middle fibres crowd into a narrow range of w
        sl = si * ln / .060; wi = w[I]; a = noise(wi * nf, sl, k); b2 = noise(wi * nf * 2.3 + 7, sl * 1.6, k + 50); c3 = noise(wi * nf * .4 + 3, sl * .5, k + 90); fib = .55 * a + .45 * b2
        jag = (noise(wi * nf * .8, si * 0 + 3, k + 20) - .5) * .020 + (noise(wi * nf * 1.7, si * 0 + 9, k + 30) - .5) * .022; jag *= .75 if ref else 1.; f = (.024 if ref else .015) / ln; j = jag / ln; reach = min(1., .22 / ln) if ref else 1.
        # tendons narrow to a point: at its edges a belly carries on further than in the middle
        sp_ = (np.abs(wi - .5) * 2) ** 2 * .045 / ln if ref else 0.
        te = 0. * si
        if m['t0'] > 0: te = np.maximum(te, 1 - smooth(m['t0'] + j - f, m['t0'] + j + 2.2 * f, si + sp_))
        if m['t1'] < 1: te = np.maximum(te, smooth(m['t1'] + j - 2.2 * f, m['t1'] + j + f, si - sp_))
        ends = 0 * si
        if m['t0'] > 0: ends = np.maximum(ends, 1 - smooth(m['t0'], m['t0'] + .30 * reach, si + jag / ln))
        if m['t1'] < 1: ends = np.maximum(ends, smooth(m['t1'] - .34 * reach, m['t1'], si + jag / ln))
        te = np.maximum(te, .38 * ends * (.55 + .9 * (c3 - .2))) * m['tend'];   # bellies pale gradually towards their tendons
        belly = np.exp(-((wi - .5) / .27) ** 2) * smooth(.05, .4, si) * (1 - smooth(.6, .95, si)); streak = (1 - m['tone']) * (.34 * np.maximum(0, c3 - .45) * 1.6 + .20 * belly * (.35 + 1.3 * fib))
        if m['tone'] < .5 and m['fib'] >= 1: te = np.maximum(te, streak + .16 * (fib - .5) * 2 + .05)   # paler fibre bundles inside the belly
        tone[I] = m['tone'] + (1 - m['tone']) * np.clip(te, 0, 1); amt = m['fib'] * (1 - .55 * (tone[I] > .6)); hf[I] = amt * (.00055 * (a - .5) + .00030 * (b2 - .5) + .00025 * (c3 - .5)); alb[I] = 1 - amt * (.36 * (1 - fib) + .16 * (1 - c3))
    body = lab >= 0; pale = np.array([m['tone'] for m in muscles.M] + [1, 1, 1.])[lab]; head = x['skull']
    cr = np.exp(-(db / .0021) ** 1.25) * body
    # where the reference lies, a border is one muscle passing over another: shade the lower one, leave the upper edge clean and a little lit
    cr = np.where(put, np.where(over, .22 * np.exp(-(db / .0012) ** 1.5), np.exp(-(db / .0036) ** 1.25)), cr); hf -= .00075 * cr * (1 - .4 * pale) * np.where(head, .5, 1); alb *= 1 - .46 * cr * (1 - .65 * pale) * np.where(head, .7, 1)
    alb *= 1 + .07 * np.where(put & over, np.exp(-((db - .0032) / .0022) ** 2), 0) * (1 - pale)
    # hands and feet: pale, with cords running to each finger and toe, and muscle pads in the palm
    nm = d['bones'].tolist(); H = d['male_J']; J = lambda k: H[nm.index(k)]; base = np.load(W + 'base.npz'); sk = None
    from mhbase import skeleton
    import json; ends = json.load(open(W + 'digits.json')); hand = lab == -2; isH = hand & (x['hand'] > .5); isF = hand & (x['foot'] > .5)
    Nr = at(vnormals(d['male'].astype(float), Ft)); tone[hand] = .62; palm = unit(np.cross(np.array(ends['f2'][1]) - J('handL'), np.array(ends['f5'][1]) - J('handL'))); dors = Nr @ palm; print('dorsal side sign', np.sign(dors[isH]).mean())
    grain = noise(P[:, 0] * 260, P[:, 1] * 260 + P[:, 2] * 170, 5)
    for nme, sel, up, rad in [(k, isH, dors, .0021) for k in ('f2', 'f3', 'f4', 'f5')] + [(k, isF, Nr[:, 1], .0023) for k in ('t1', 't2', 't3', 't4', 't5')]:
        pts = np.array(ends[nme]); g = np.exp(-(segd(P, pts[:3]) - 0) * 0); dd = segd(P[sel] * 1., pts[:3]); 
        # cords are at skin level, so measure sideways only
        ax = unit(pts[1] - pts[0]); side = unit(np.cross(ax, palm if sel is isH else [0, 1, 0])); t = (P[sel] - pts[0]) @ ax / np.linalg.norm(pts[1] - pts[0]); lat = np.abs((P[sel] - pts[0]) @ side); on = np.exp(-(lat / rad) ** 2) * smooth(-.35, .0, t) * (1 - smooth(1.0, 1.25, t)) * smooth(.15, .5, up[sel])
        I = np.where(sel)[0]; tone[I] = np.maximum(tone[I], .62 + .38 * on); hf[I] += .0011 * on; alb[I] *= 1 - .22 * np.exp(-((lat - rad * 1.9) / rad) ** 2) * smooth(-.35, 0, t) * (1 - smooth(1., 1.25, t)) * smooth(.15, .5, up[sel])
        tone[I] -= .34 * (1 - on) * np.exp(-((lat - rad * 2.6) / (rad * 1.5)) ** 2) * smooth(-.1, .2, t) * (1 - smooth(.75, 1.0, t)) * smooth(.15, .5, up[sel])
    th = np.array(ends['f1']); hy = np.array(ends['f5'])
    for a, b, r in ((th[0], th[1], .017), (hy[0], hy[1], .013)): g = np.exp(-(segd(P, np.array([a, b])) / (r * 1.25)) ** 4) * isH * smooth(.1, -.4, dors); tone -= .42 * g
    alb[hand] *= .94 + .06 * grain[hand]; bare = lab == -3; tone[bare] = .97; alb[bare] *= .96 + .04 * grain[bare]
    # eyes: a soft iris and pupil so the face does not look blank
    from s1_base import sphere
    c, er_ = sphere(P[eye]); q_ = P[eye] - c; r = np.linalg.norm(q_[:, :2], axis=1); iris = 1 - smooth(.0043, .0056, r); tone[eye] = 1; alb[eye] = .80 - .10 * smooth(0, .006, q_[:, 1]) - .66 * iris - .05 * (1 - smooth(.0016, .0026, r)); hf[eye] = 0
    e_ = np.sqrt(((P[:, 0] - c[0]) / 1.30) ** 2 + (P[:, 1] - c[1]) ** 2); near = (~eye) & x['skull'] & (P[:, 2] > c[2] - .006) & (P[:, 0] > 0) & (P[:, 2] > .09); g = near * (1 - smooth(.0095, .0165, e_))   # lids: pale, plain skin instead of red muscle right up to the eye
    tone = tone * (1 - g) + .60 * g; alb = alb * (1 - g) + .95 * g; hf = hf * (1 - g)
    tone = np.clip(tone, 0, 1); ao = (at(q['male_ao'].astype(float)) + at(q['female_ao'].astype(float))) / 2; ao[eye] = 1; ao = ao * (1 - g) + np.maximum(ao, .72) * g; shade = np.clip(np.clip(ao * 1.12, 0, 1) ** .85, 0, 1) * np.clip(alb, 0, 1.15)
    grp = np.array([m['group'] for m in muscles.M] + [0, 0, 0])[lab]
    def img(v, sg=0.):
        o = np.zeros((R, R) + v.shape[1:]); o[mask] = v; o = fill(o, mask); return cv2.GaussianBlur(o, (0, 0), sg) if sg else o
    half = lambda a: cv2.resize(a.astype(np.float32), (R // 2, R // 2), interpolation=cv2.INTER_AREA)
    out = dict(shade=half(img(shade, .8)), tone=half(img(tone, 1.1)), group=fill(img(grp), mask)[1::2, 1::2].astype(np.uint8), mask=mask[1::2, 1::2])
    hI = cv2.GaussianBlur(img(hf).astype(np.float32), (0, 0), .8)
    # normals
    del pu, dA, Limg, e, db, tone, alb, hf, ao, shade, s, w, lab, P; import gc; gc.collect(); f32 = np.float32
    Fl = low['F'].astype(np.int64); uvl = low['uv']; tl, bl = raster(uvl[Fl].astype(np.float64), R, .02); mu = mask & (tl >= 0); hs = hI
    for b in ('male', 'female'):
        D = q[b].astype(float); N = vnormals(D, Ft); N[d['mid'], 0] = 0; N = unit(N); Vl = q[b + '_lo'].astype(float)[low['src']]; Nl = N[low['src']]
        # vertex normals of the light mesh: its own faces blended with the sculpt, so the map only has to carry the difference
        us, iv = np.unique(low['src'], return_inverse=True); G = iv[Fl]; NN = vnormals(Vl[np.unique(iv, return_index=True)[1]], G)[iv]; NN[low['mid'], 0] = 0; NN = unit(NN); Nl = unit(NN + .6 * Nl); Tl = tangents(Vl, Nl, uvl, Fl)
        out[b + '_N'] = Nl.astype(np.float32)
        Pi = np.zeros((R, R, 3), f32); Pi[mask] = at(D); Pi = fill(Pi, mask); Ni = np.zeros((R, R, 3), f32); Ni[mask] = unit(at(N))
        gx = (np.roll(Pi, -1, 1) - np.roll(Pi, 1, 1)); gy = (np.roll(Pi, -1, 0) - np.roll(Pi, 1, 0)); hx = (np.roll(hs, -1, 1) - np.roll(hs, 1, 1)); hy_ = (np.roll(hs, -1, 0) - np.roll(hs, 1, 0))
        E = (gx * gx).sum(2); Fm = (gx * gy).sum(2); Gm = (gy * gy).sum(2); det = np.maximum(E * Gm - Fm * Fm, 1e-16); gr = ((Gm * hx - Fm * hy_) / det)[..., None] * gx + ((E * hy_ - Fm * hx) / det)[..., None] * gy
        bad = (E > (.004 * 2) ** 2) | (Gm > (.004 * 2) ** 2) | (E < 1e-9) | (Gm < 1e-9); gr[bad] = 0; gl = np.linalg.norm(gr, axis=2, keepdims=True); gr *= np.minimum(1, .8 / (gl + 1e-9)); Nd = unit(Ni - gr * (.8 if b == 'female' else 1.))
        t3 = tl[mu]; b3 = bl[mu][:, :, None].astype(float); n_ = unit((Nl[Fl[t3]] * b3).sum(1)); t_ = (Tl[Fl[t3]] * b3).sum(1); t_ = unit(t_ - n_ * (n_ * t_).sum(1, keepdims=True)); bt = np.cross(n_, t_); v = Nd[mu]; ts = np.stack([(v * t_).sum(1), (v * bt).sum(1), (v * n_).sum(1)], 1); print(b, 'steepest', ts[:, 2].min(), np.percentile(ts[:, 2], 1))
        o = np.zeros((R, R, 3), f32); o[mu] = ts; o = fill(o, mu); o = np.stack([half(o[..., k]) for k in range(3)], 2); out[b + '_nm'] = unit(o).astype(np.float32)
    np.savez(W + 'bake.npz', **out)
    from PIL import Image
    for k in ('shade', 'tone'): Image.fromarray((np.clip(out[k], 0, 1) * 255).astype('uint8')).save(W + k + '.png')
    Image.fromarray(((out['male_nm'] * .5 + .5) * 255).astype('uint8')).save(W + 'nm.png'); Image.fromarray((out['group'] * 16).astype('uint8')).save(W + 'group.png')
    import resource; print('peak MB', resource.getrusage(resource.RUSAGE_SELF).ru_maxrss // 1024)
