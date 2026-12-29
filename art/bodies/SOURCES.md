# Sources and licences

| What | From | Licence |
|---|---|---|
| Base mesh `base.obj`, body shape targets (gender, muscle, proportions), joint positions, `default_weights.mhw` skin weights | MakeHuman, github.com/makehumancommunity/makehuman, files under `makehuman/data` | CC0 1.0. Its LICENSE.md and LICENSE.ASSETS.md put the base mesh and targets under CC0. No MakeHuman program code (AGPL) is used or shipped |
| Muscle layout (`src/muscles.py`), sculpt, uv layout, light mesh, all textures, rig reduction, pose solver, shaders, demo | Made for this project by the scripts in `src/` | Yours |
| `poses.js` (demo only) | Copied from Lungebox `core/moves.js` | Yours |

`body.js` has no third-party code. A stock illustration of muscle figures and fitness photos were looked at as a guide to the look and build. No pixels or measurements from them are in any file here.

Build tools, not shipped: Blender through `bpy` (GPL, used only to unwrap uvs; its licence does not cover the output), NumPy, SciPy, Numba, OpenCV, Pillow, Playwright.
