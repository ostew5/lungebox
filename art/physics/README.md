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

At 90 degrees flexed: biceps 56 to 69 mm thick, 72 to 84 mm wide (people get narrower), elbow leverage 4.2 cm.
Still wrong: the brachialis loses 7% of its volume and pulls only 17 N at 90 degrees; at 45 degrees flexed the shapes
were still moving 2.7 mm between rounds.
