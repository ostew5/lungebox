# Sources and licences

| What | From | Licence |
|---|---|---|
| Base mesh `base.obj`, body shape targets (gender, muscle, proportions), joint positions, `default_weights.mhw` skin weights | MakeHuman, github.com/makehumancommunity/makehuman, files under `makehuman/data` | CC0 1.0. Its LICENSE.md and LICENSE.ASSETS.md put the base mesh and targets under CC0. No MakeHuman program code (AGPL) is used or shipped |
| Where each muscle, tendon and bone lies on the trunk and limbs (`src/refpaint.py`) | "Male body muscular system anatomy study" by Ruslan Gadzhiev, on sketchfab.com | CC BY 4.0. Muscle anatomy adapted from models by Ruslan Gadzhiev: fitted to our own bodies, repainted and re-sculpted. The credit is also shown in Settings |
| Muscle attachments behind the shoulder, chest, upper back and upper arm weights (`data/shoulder.npz`, made by `src/shoulder_ref.py`) | "Male Body Muscular System - Anatomy Study" and "Female Body Muscular System - Anatomy Study" by Ruslan Gadzhiev, sketchfab.com | CC Attribution. Only skinning weights worked out on those models are kept, carried over onto our own surface. None of their geometry or textures is in any file here |
| Head, hands and feet layout (`src/muscles.py`), sculpt, uv layout, light mesh, all textures, rig reduction, pose solver, shaders, demo | Made for this project by the scripts in `src/` | Yours |
| `poses.js` (demo only) | Copied from Lungebox `core/moves.js` | Yours |

Joint movement and shoulder blade figures come from published studies, named where they are used (`core/moves.js`, `src/body_src.js`).

The reference models are not in this repo (`data/shoulder.npz` is, so only the paint needs one). To rebuild, download the male model above (the female one is not needed, one layout serves both bodies) and unzip it so the OBJ file is in `art/bodies/ref/src_m/`, or set `REF` to the folder that holds `src_m`.

`body.js` has no third-party code. A stock illustration of muscle figures and fitness photos were looked at as a guide to the look and build. No pixels or measurements from them are in any file here.

Build tools, not shipped: Blender through `bpy` (GPL, used only to unwrap uvs; its licence does not cover the output), NumPy, SciPy, Numba, OpenCV, Pillow, Playwright.
