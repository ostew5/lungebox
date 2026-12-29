"""Which muscle covers each surface point. Works on any set of points given by position (male rest shape) and bone weights."""
import numpy as np, charts, muscles
from scipy.spatial import cKDTree
def assign(d, P, W):
    fr = charts.frames(d); nm = d['bones'].tolist(); g = lambda *k: W[:, [nm.index(x) for x in k]].sum(1); P = P.astype(float); Z = P[:, 2] * 100; Y = P[:, 1] * 100; X = P[:, 0] * 100
    skull = Y > np.interp(Z, [-6, -3, 0, 3, 5.5, 6.8, 8.2, 10.5, 16], [168.5, 167.5, 165.5, 163.5, 164.5, 161.5, 158.6, 156.6, 156.2])
    tu, tv = charts.torso(fr, P); au, av = charts.arm(fr, P); lu, lv = charts.leg(fr, P)
    armw = g('uarmL', 'uarmTL', 'foreL', 'foreTL', 'handL'); legw = g('thighL', 'thighTL', 'shinL', 'footL', 'toesL'); hand = g('handL', 'thumb1L', 'thumb2L', 'thumb3L', 'index1L', 'index2L', 'index3L', 'grip1L', 'grip2L', 'grip3L'); foot = g('footL', 'toesL')
    onarm = (P[:, 0] > .135) & (g('clavL') + armw + hand > .3)
    V = dict(T=(armw + hand < .75) & ((legw < .6) | (tu > 25)) & (P[:, 1] > .77) & (P[:, 1] < 1.70) & ~skull, F=(tu < 95) & (armw < .9) & (P[:, 1] > .86), A=onarm & (av > -.45), L=(legw + foot > .02) & (P[:, 1] < 1.03) & (P[:, 1] > .035))
    ear = (X > 6.9) & (Z > 2.8) & (Z < 6.7) & (Y > 163.3) & (Y < 169.6); V['HS'] = skull & (X > 2.6) & ~ear; V['HF'] = skull & (Z > 9.5) & (X < 5.6) & (X < 3.2 + (Z - 9.5) * .9)
    UV = dict(HS=(Z, Y), HF=(X, Y), T=(tu, tv), F=(P[:, 0], P[:, 1]), A=(au, av), L=(lu, lv))
    n = len(P); lab = np.full(n, -1, np.int16); s = np.zeros(n, np.float32); w = np.zeros(n, np.float32)
    for k, m in enumerate(muscles.M):
        c = m['chart']
        if c not in UV: continue
        o, a, b = muscles.look(muscles.layer(k), c, *UV[c]); ok = V[c] & o; lab[ok] = k; s[ok] = a[ok]; w[ok] = b[ok]
    lab[skull & (lab < 0) & ~((Z > 9.2) & (Y < 170.5))] = -3; lab[ear] = -3   # bare skull and ears
    lab[(hand > .55) | (foot > .6)] = -2
    gap = lab == -1; ok = lab >= 0                              # slivers between neighbours go to the nearest muscle
    _, j = cKDTree(P[ok]).query(P[gap], workers=-1); I = np.where(ok)[0][j]; lab[gap] = lab[I]; s[gap] = s[I]; w[gap] = w[I]
    return lab, s, w, dict(skull=skull, ear=ear, tu=tu, tv=tv, au=au, av=av, lu=lu, lv=lv, hand=hand, foot=foot, head=g('head'), neck=g('neck'))
