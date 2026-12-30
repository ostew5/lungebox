"""Skin of the shoulder girdle, upper trunk and upper arm. It follows the bones the way the muscles under it are attached: the weights in data/shoulder.npz were worked
out on reference muscle models (see shoulder_ref.py and ../SOURCES.md). Outside that zone the weights from the dense sculpt stay as they were."""
import os; HERE = os.path.dirname(os.path.abspath(__file__))
import numpy as np, scipy.sparse as sp
from scipy.spatial import cKDTree
def apply(Wt, P, F, src, bones):
    """Wt: weights per low vertex, P: their places on the plain male surface, F: quads, src: which dense point each came from (copies along texture seams share one).
    Returns the new weights and, per vertex, how much of the skinning there should be plain linear blending (0..1)."""
    d = np.load(HERE + '/../data/shoulder.npz'); assert d['bones'].tolist() == bones, 'data/shoulder.npz was made for other bones: run shoulder_ref.py again'
    D, i = cKDTree(d['P']).query(P, k=6); w = 1 / (D + .004) ** 2; w /= w.sum(1, keepdims=True)
    C = (d['W'][i] / 255. * w[..., None]).sum(1); z = (d['Z'][i] / 255. * w).sum(1); z[P[:, 0] > .3] = 0; z[(P[:, 1] < .95) | (P[:, 1] > 1.66)] = 0
    _, first, inv = np.unique(src, return_index=True, return_inverse=True); n = len(first); G = inv[F]; e = np.vstack([G[:, [k, (k + 1) % F.shape[1]]] for k in range(F.shape[1])])
    A = sp.coo_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (n, n)).tocsr(); A.data[:] = 1; A = sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
    Q = C[first]; Z = z[first]
    for _ in range(6): Q = .4 * Q + .6 * (A @ Q)
    for _ in range(3): Z = np.where(Z > 0, .5 * Z + .5 * (A @ Z), 0)
    Q = Q / np.maximum(Q.sum(1, keepdims=True), 1e-6); Q = Q[inv]; Z = Z[inv][:, None]
    return Wt * (1 - Z) + Q * Z, Z[:, 0]
