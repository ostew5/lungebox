# Sources and licences

| What | From | Licence |
|---|---|---|
| Base mesh `base.obj`, body shape targets (gender, muscle, proportions), joint positions, `default_weights.mhw` skin weights | MakeHuman, github.com/makehumancommunity/makehuman, files under `makehuman/data` | CC0 1.0. Its LICENSE.md and LICENSE.ASSETS.md put the base mesh and targets under CC0. No MakeHuman program code (AGPL) is used or shipped |
| Where each muscle, tendon and bone lies on the trunk and limbs (`src/refpaint.py`) | "Male body muscular system anatomy study" by Ruslan Gadzhiev, on sketchfab.com | CC BY 4.0. Muscle anatomy adapted from models by Ruslan Gadzhiev: fitted to our own bodies, repainted and re-sculpted. The credit is also shown in Settings |
| Muscle attachments behind the shoulder, chest, upper back and upper arm weights (`data/shoulder.npz`, made by `src/shoulder_ref.py`) | "Male Body Muscular System - Anatomy Study" and "Female Body Muscular System - Anatomy Study" by Ruslan Gadzhiev, sketchfab.com | CC Attribution. Only skinning weights worked out on those models are kept, carried over onto our own surface. None of their geometry or textures is in any file here |
| How thick each muscle is under the skin and the line it pulls along, for the swell (`data/swell.json`, made by `src/s11_swell.py`) | Measured on both of Ruslan Gadzhiev's models above, fitted to our bodies | CC Attribution. Only numbers per point of our own surface are kept. None of their geometry or textures is in any file here |
| Arm bones and arm muscles for the muscle physics (`art/physics/data/*.npz`, not shipped in the app) | "Male body muscular system anatomy study" by Ruslan Gadzhiev, on sketchfab.com | CC BY 4.0. This is its geometry: seven arm muscle and bone pieces and the shoulder blade, scaled to metres, and the muscles rebuilt as solid meshes |
| Shapes of 238 single muscle parts, the bones, and where muscles meet bone, fitted to our skeleton by `art/physics/lineup.py` (not in the repo or the app yet) | Z-Anatomy, The open source atlas of anatomy, CC BY-SA 4.0 (github.com/LluisV/Z-Anatomy, commit 6c7f9016), itself from BodyParts3D, The Database Center for Life Science, CC BY-SA 2.1 Japan | CC BY-SA 4.0. Anything made from these shapes must be credited and shared under the same licence. The ear bones are left out: one ear model in that set bars commercial use |
| Three muscles Z-Anatomy lacks (semispinalis capitis, levator and tensor veli palatini) | BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International | CC BY 4.0. Fitted to our own bones |
| How much thicker a few muscles get when working (`src/swell_muscles.py`) | Published ultrasound and scan studies: calf (Maganaris 1998, PMC2231202; Narici 1996, PMC1160844), inner quad (PMC3872419), front quad (Muscle & Nerve 2010), upper arm girth (PMC7013868), effort (Hodges 2003). Read from abstracts and one table. Muscles with no figure get a set volume-keeping amount | Figures only |
| Head, hands and feet layout (`src/muscles.py`), sculpt, uv layout, light mesh, all textures, rig reduction, pose solver, shaders, demo | Made for this project by the scripts in `src/` | Yours |
| `poses.js` (demo only) | Copied from Lungebox `core/moves.js` | Yours |

Joint movement and shoulder blade figures come from published studies, named where they are used (`core/moves.js`, `src/body_src.js`).

The reference models are not in this repo (`data/shoulder.npz` is, so only the paint needs one). Step 11 also needs both models fitted to our bodies (`m2.npz`, `f2.npz`, `mfit.npz`, `ffit.npz`) in the same folder; to change only `body_src.js` or the swell data, run `src/repack.py`. To rebuild, download the male model above (the female one is not needed, one layout serves both bodies) and unzip it so the OBJ file is in `art/bodies/ref/src_m/`, or set `REF` to the folder that holds `src_m`.

`body.js` has no third-party code. A stock illustration of muscle figures and fitness photos were looked at as a guide to the look and build. No pixels or measurements from them are in any file here.

Build tools, not shipped: Blender through `bpy` (GPL, used only to unwrap uvs; its licence does not cover the output), NumPy, SciPy, Numba, OpenCV, Pillow, Playwright.
