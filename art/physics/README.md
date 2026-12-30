# Muscle physics

One biceps on its bones, solved to balance at each elbow angle, relaxed and flexed.
Not part of the app: it is the source the app's small muscle shortcut will learn from.

    pip install numpy scipy trimesh tetgen scikit-image rtree embreex fast-simplification matplotlib
    python fem.py .009 0,30,60,90,120     # mesh size in metres, elbow angles; -v detail, -r carry on from out.npz
    python draw.py                        # biceps.png

Needs the male reference model, unzipped to `art/bodies/ref/src_m/` (see `art/bodies/SOURCES.md`), or `REF` set to the folder holding `src_m`.
Runs on the processor, not the graphics card yet.

Known gaps: no sheet of tendon spreading into the muscle, so its deep lower edge drags; no brachialis movement,
skin, fascia or neighbours; the belly gets wider when it contracts, where people's get narrower at 30% effort.
Muscle stiffness, pull (300 kPa) and resting length (1.15) are assumed values.

Tried: marking tendon by where the pull is concentrated instead of by height. The lower back edge drags just the same
(0, 45 and 90 degrees), so it needs a real tendon sheet running up into the belly.
