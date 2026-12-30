# Muscle physics

One biceps on its bones, solved to balance at each elbow angle, relaxed and flexed.
Not part of the app: it is the source the app's small muscle shortcut will learn from.

    pip install numpy scipy trimesh tetgen scikit-image rtree embreex fast-simplification matplotlib pypardiso
    python fem.py .009 0,30,60,90,120     # mesh size in metres, elbow angles; -v detail, -r carry on from out.npz
    python draw.py                        # biceps.png

Needs the male reference model, unzipped to `art/bodies/ref/src_m/` (see `art/bodies/SOURCES.md`), or `REF` set to the folder holding `src_m`.
Runs on the processor, not the graphics card yet.

Known gaps: no sheet of tendon spreading into the muscle, so its deep lower edge drags; no brachialis movement,
skin, fascia or neighbours; the belly gets wider when it contracts, where people's get narrower at 30% effort.
Muscle stiffness, pull (300 kPa) and resting length (1.15) are assumed values.

Tried: marking tendon by where the pull is concentrated instead of by height. The lower back edge drags just the same
(0, 45 and 90 degrees), so it needs a real tendon sheet running up into the belly.

## Two muscles: `muscle.py`, `pair.py`

    python pair.py 0,45,90 relaxed & python pair.py 0,45,90 flexed    # flexed waits for each relaxed shape
    python drawpair.py                                                # needs out.npz from fem.py

Biceps and brachialis, each solved against the other's latest shape for a few rounds. The biceps has a tendon sheet
inside its lower half, which fixed the dragging edge. Checked at 0, 45 and 90 degrees; 120 not run to the end.

At 90 degrees, relaxed to flexed: biceps 59 to 62 mm thick, 71 to 79 mm wide, slice 31 to 39 cm2, front pushed out 12 mm,
elbow leverage 4.1 cm. Brachialis pulls 215 N. (Before short fibres were made to pull less, the biceps read 56 to 69 mm
thick and the brachialis pulled 17 N: weak sections had collapsed on themselves.)
Still wrong: the brachialis loses about 5% of its volume;
its leverage is 0.9 cm. At 0 degrees flexed the shapes were still moving 1.7 mm between rounds. Rechecked at 0 and 90 only.

### Width, checked properly (`site.py`)

The study behind "people get narrower" measured all the elbow flexors together, from 60% of the way down the upper arm to
5 cm below that, at 30% effort. Measured there, at 30% effort: at 90 degrees width falls 10 mm or so at every spot, but thickness
falls 0 to 2 mm where the study's rises; at 0 degrees thickness rises 1 to 4 mm at the upper four spots, width stays within 2 mm.
The abstract does not give the study's elbow angle.

## Graphics card version: `gpu.py`, `check.py`

Many positions at once in PyTorch. Against `muscle.py`: forces and matrix agree to rounding, two whole poses to 0.003 mm.
Only run on a processor so far, never on a graphics card. `check.py` times it, using the files in the project's
`muscle-physics/pc` folder (saved meshes, arm parts, reference shapes).
