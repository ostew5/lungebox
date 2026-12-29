"""Chart coordinates used to draw the muscles: an angle around the body part and a position along it. Angles in degrees, on the male rest shape.
torso: angle 0 front, 90 the body's left side, 180 back; v = height in metres.   arm: 0 = front of the biceps, 90 = outer side; v 0 shoulder, 1 elbow, 2 wrist.
leg: 0 front, 90 outer, 180 back, -90 inner; v 0 hip joint, 1 knee, 2 ankle."""
import numpy as np
from scipy.interpolate import PchipInterpolator
def unit(v): return v / np.linalg.norm(v, axis=-1, keepdims=True)
def frames(d):
    nm = d['bones'].tolist(); H = d['male_J']; J = lambda k: H[nm.index(k)].astype(float); P = d['male']; W = d['W']; g = lambda *k: W[:, [nm.index(x) for x in k]].sum(1)
    mid = d['mid'] & (P[:, 1] > .86); ys = np.arange(.86, 1.80, .02); z = []
    for y in ys: m = mid & (np.abs(P[:, 1] - y) < .012); z.append((P[m, 2].min() + P[m, 2].max()) / 2 if m.any() else np.nan)
    z = np.array(z); ok = ~np.isnan(z); zc = PchipInterpolator(ys[ok], np.convolve(np.pad(z[ok], 3, 'edge'), np.ones(7) / 7, 'valid'))
    return dict(J=J, zc=zc, y0=.86, y1=ys[ok].max(), arm=[J('uarmL'), J('foreL'), J('handL')], leg=[J('thighL'), J('shinL'), J('footL')])
def torso(fr, p):
    z = p[:, 2] - fr['zc'](np.clip(p[:, 1], fr['y0'], fr['y1'])); return np.degrees(np.arctan2(p[:, 0], z)), p[:, 1]
def limb(p, a, b, c, ref, side):
    u1 = unit(b - a); u2 = unit(c - b); bis = unit(u1 + u2); s = (p - b) @ bis; w = np.clip(.5 + s / .10, 0, 1)[:, None]; w = w * w * (3 - 2 * w)
    v = w[:, 0]; t = (1 + (p - b) @ u1 / np.linalg.norm(b - a)) * (1 - v) + (1 + (p - b) @ u2 / np.linalg.norm(c - b)) * v   # eased across the joint, so it never runs backwards on the outside of the bend
    ax = unit(u1 * (1 - w) + u2 * w); q = p - b; q = q - ax * (q * ax).sum(1, keepdims=True); f = ref - ax * (ax @ ref)[:, None]; f = unit(f); o = np.cross(ax, f) * side
    return np.degrees(np.arctan2((q * o).sum(1), (q * f).sum(1))), t
def arm(fr, p):
    a, b, c = fr['arm']; u = unit(b - a); f = (c - b) - u * ((c - b) @ u); f = unit(unit(f) + np.array([0, 0, .0])); return limb(p, a, b, c, f, -1)
def leg(fr, p):
    a, b, c = fr['leg']; return limb(p, a, b, c, np.array([0, 0, 1.]), -1)
