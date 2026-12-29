"""Loads the MakeHuman CC0 base mesh, morph targets, joints, rig and weights."""
import numpy as np, json, os
D = '/home/claude/mh/mh/makehuman/data/'
def base(groups=('body',)):
    V = []; Q = {}; g = ''; J = {}
    for l in open(D + '3dobjs/base.obj'):
        if l[:2] == 'v ': V.append([float(x) for x in l.split()[1:4]])
        elif l[:2] == 'g ': g = l.split()[1]
        elif l[:2] == 'f ':
            ix = [int(x.split('/')[0]) - 1 for x in l.split()[1:]]
            if g in groups: Q.setdefault(g, []).append(ix)
            elif g.startswith('joint-'): J.setdefault(g[6:], set()).update(ix)
    return np.array(V), Q, {k: sorted(v) for k, v in J.items()}
def add(V, name, w=1.):
    if not w: return
    for l in open(D + 'targets/' + name + '.target'):
        if l[0] == '#' or not l.strip(): continue
        i, x, y, z = l.split(); V[int(i)] += w * np.array([float(x), float(y), float(z)])
def person(male, muscle=1., ideal=1., extra=()):
    """MakeHuman macro blend: gender, young adult, average weight, muscle between average and max. Units: decimetres."""
    V, Q, J = base(('body', 'helper-l-eye', 'helper-r-eye')); m = 'macrodetails/'
    for g, w in (('male', male), ('female', 1 - male)):
        if not w: continue
        for e in ('african', 'asian', 'caucasian'): add(V, f'{m}{e}-{g}-young', w / 3)
        for k, u in (('max', muscle), ('average', 1 - muscle)):
            if u:
                add(V, f'{m}universal-{g}-young-{k}muscle-averageweight', w * u)
                add(V, f'{m}proportions/{g}-young-{k}muscle-averageweight-idealproportions', w * u * ideal)
    for n, w in extra: add(V, n, w)
    return V, Q, J
def skeleton():
    return json.load(open(D + 'rigs/default.mhskel')), json.load(open(D + 'rigs/default_weights.mhw'))['weights']
