"""Step 3b. Fits the reference anatomy to John's smooth body and works out, for every point of the dense surface, which muscle, tendon or
bone is outermost there, where along and across it the point lies, and which of two neighbours passes over the other.
Writes work/fit.npz (slow to redo, so kept) and work/paint.npz."""
import sys, os; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import numpy as np, refmodel, refpaint
from raycast import Grid
from rast import vnormals
W = HERE + '/../work/'
def cast(d, r):
    """Along the surface normal, the outermost point of the fitted reference: its face, weights and height above our skin."""
    P = d['male'].astype(float); Ft = np.vstack([d['F'][:, [0, 1, 2]], d['F'][:, [0, 2, 3]]]); N = vnormals(P, Ft); N[d['mid'], 0] = 0; N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
    h, face, bc = Grid(r['Y'], r['F']).cast(P, N, -.045, .045); h[face < 0] = 0
    return dict(face=face, bc=bc, h=h)
if __name__ == '__main__':
    d = dict(np.load(W + 'dense.npz'))
    if not os.path.exists(W + 'fit.npz') or os.path.getmtime(W + 'fit.npz') < os.path.getmtime(HERE + '/refmodel.py'): np.savez(W + 'fit.npz', **refmodel.fit(d))
    r = dict(np.load(W + 'fit.npz')); hit = cast(d, r)
    np.savez(W + 'paint.npz', **refpaint.paint(d, r, hit))
