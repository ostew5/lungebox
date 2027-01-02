# Muscle physics

One biceps on its bones, solved to balance at each elbow angle, relaxed and flexed.
Not part of the app: it is the source the app's small muscle shortcut will learn from.

    pip install numpy scipy trimesh tetgen scikit-image rtree embreex fast-simplification matplotlib pypardiso pymeshlab
    python fem.py .009 0,30,60,90,120     # mesh size in metres, elbow angles; -v detail, -r carry on from out.npz
    python draw.py                        # biceps.png

Needs the male reference model, unzipped to `art/bodies/ref/src_m/` (see `art/bodies/SOURCES.md`), or `REF` set to the folder holding `src_m`.
`fem.py` runs on the processor.

Known gaps: no sheet of tendon spreading into the muscle, so its deep lower edge drags; no brachialis movement,
skin, fascia or neighbours; the belly gets wider when it contracts, where people's get narrower at 30% effort.
Muscle stiffness, pull (300 kPa) and resting length (1.15) are assumed values.

Tried: marking tendon by where the pull is concentrated instead of by height. The lower back edge drags just the same
(0, 45 and 90 degrees), so it needs a real tendon sheet running up into the belly.

## Two muscles: `muscle.py`, `pair.py`

    python pair.py 0,45,90 relaxed & python pair.py 0,45,90 flexed    # flexed waits for each relaxed shape
    python drawpair.py                                                # arm.png; "pair" for the two-muscle run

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
`data/` holds what `check.py` needs, so the full model is not required. On an RTX 4070 (12 GB), biceps, 21 steps,
same shapes as the processor to 0.002 mm:

| At once | Seconds each | First version |
|---|---|---|
| 2 | 2.6 | 5.9 |
| 16 | 1.47 | 5.5 |
| 32 | 1.48 | out of memory |
| 64 | 5.1 (card full) | out of memory |

Use 16 to 32. The gain came from doing the inner solve in single precision and adding a coarse step (48 clumps of points):
926 rounds became 126 at most. The slowest part is now `pieces()`, building the matrices.

## Triceps

`NAME='triceps'` in `muscle.py`; `pair.py` now runs all three arm muscles (`ONLY`, `WORK` and `OUT` choose others).
Long, lateral and medial heads as one body, fibres leaning about 10 degrees back to a tendon sheet over the lower back surface.
Its triangles are evened out with `pymeshlab` first (needs the `libopengl0` system package): the grooves between the heads
otherwise leave slivers that stop the solver at full effort.

Alone, relaxed to full effort: 53 to 56 mm thick at 0 degrees, 51 to 53 at 45, 53 to 50 at 90. Leftover force under 0.03%.
Leverage at the elbow, full effort: 2.3 to 2.6 cm at 0 degrees, 2.8 to 3.2 at 45, 1.9 to 2.2 at 90. Published (Murray 2000):
average 2.0, peak 2.3. So it is too long at 45 degrees. The hinge was checked against the bone and is within about 5 mm.
No published figure for how much a triceps thickens has been found.

## Three muscles together

Biceps and brachialis at full effort, triceps relaxed. Biceps thickness relaxed to flexed: 51 to 52 mm at 0 degrees, 54 to 57 at 45,
57 to 63 at 90. Shapes still moved 0.3 to 2.4 mm in the last round (worst at 0 degrees flexed). At 90 degrees relaxed the biceps had
2.5% of its force left over, so it was not fully settled. The brachialis still loses up to 6% of its volume.

## All muscles in one go: `whole.py`

    python whole.py 0,45,90 0,1                                        # elbow angles, efforts; saves whole.npz
    ONLY=biceps,brachialis,triceps,deltoid WORK=deltoid,triceps python whole.py 10 0,1 60,120,150
    python drawcard.py whole.npz arm.png

Taking turns (`pair.py`, `card.py`) agreed when the muscles tensed, but a relaxed biceps at 45 degrees ended 13 mm apart between the
two versions. Three things caused it, and all are fixed here: each muscle saw the others as rigid; nothing kept a slack muscle from
flopping (now 1,000 N per metre of sideways drift, a guess, not used on the deltoid); and the body model's muscles overlap by up to
17 mm. `SPLIT` in `muscle.py` gives each shared spot to one muscle, which leaves at most about 3 mm (`data/split_*.npz`), so volumes
are smaller: biceps 438, brachialis 110, triceps 415, deltoid 535 cm3. Reached by two different routes, the relaxed arm at 45 degrees
now differs by 0.1 to 0.2 mm on average per muscle, 5 mm at worst, and settling it again moves nothing.

Bones: `shoulder.py` turns the shoulder blade and collarbone with the arm, using the same published figures as the app's own figures.
Seen from the upper arm, so the elbow muscles are unchanged. The deltoid is hollowed where the model runs it through the joint.

Raised poses used to freeze. Which triangle a point touches is now looked up once per step, not inside the line search, where one point
slipping over an edge stopped the whole arm. A step moves nothing more than 3 mm, and a raise is cut into smaller pieces when its first
guess would push one muscle more than 2.5 mm deeper into another. On the processor the relaxed arm now settles at 26, 49 and 56 degrees
(0.2% of the force left), and tensing deltoid and triceps at 56 degrees settles all the way to full effort (0.04% left).

On the RTX 4070 (1,035 s for six poses, 172 s each) five of six poses settled at 60, 120 and 150 degrees, relaxed and at full effort,
to 0.5% or better (before: 18% to 1,463% left when flexed). At 120 degrees flexed the slack biceps kept 2.8%, about 0.4 N, because it ran
into the limit of 60 steps, which is now 150 while tensing (not rerun yet).

## Every muscle: `lineup.py`

    REF=../bodies/ref python lineup.py muscles.npz skeleton.npz fitted.npz
    python drawset.py fitted.npz fitted.png

Carries a whole anatomy set over to our skeleton. 62 of its bones and bone groups are matched to ours one by one, then everything between them follows
smoothly. The bones end 0.5 to 7 mm off on average.
The set used is Z-Anatomy (235 muscle parts, and 364 patches showing where they meet bone), plus three muscles from BodyParts3D that it
lacks. Still missing: psoas minor and styloglossus. These are the muscles of a leaner man: in BodyParts3D the biceps is 230 cm3 and the deltoid
362 cm3 against 438 and 535 in the model used so far.

    python solids.py fitted.npz folder        # a solid mesh per muscle, overlaps shared out, bones cut away; report.json lists them all
    python attach.py fitted.npz folder attachments.txt   # both ends and the fibre direction of each
    python body.py pack fitted.npz folder set.npz
    OUT=res.npz WORK=deltoid python body.py set.npz 10 0,1 90
    python drawbody.py res.npz set.npz res.png

`body.py` runs any of these muscles together, on five moving groups of bones (upper arm, forearm, shoulder blade, collarbone, the rest). First
run on the RTX 4070: 28 shoulder and upper arm muscles (33,269 points, 102,491 elements) with the arm hanging settled in 357 s, worst
muscle 1.1% left. Raising it stopped at 41
degrees: the subclavius was crushed in one spot, because a point beside a thin edge was read as being inside it, and because the first solid shapes
held pieces a few thousandths of a millimetre thin. Both are fixed (`gaps()` in whole.py; `stuff.py` fills shapes from a regular lattice, with thin
tendons and sheets thickened to fit it, so some thin muscles gain volume: lats 441 to 604 cm3, upper trapezius 109 to 157). `STOP` in gpu.py stiffens
any piece squashed under 40%. `JOINS` in attach.py holds the arm and shoulder muscles to their textbook bones. With these all 28 reach 90 degrees (1,565 s for a relaxed and a tensed
pose, 11.3 GB of the card's 12.3 with the rest of the PC). The relaxed pose has 4.2% left, but that is a slack muscle: under .1 N at any point where
that was checked on six of the muscles. Subscapularis is crushed to 4% in 13 of its 12,431 pieces, right beside its attachment on the upper arm.
From there they reach 150 degrees (2,573 s); relaxed settles to 0.02%. Tensing the deltoid there stopped at 28.5% in the long biceps because the
solver gave up too soon: it now waits 25 steps for an improvement (`patience`), which settles a nine-muscle test, but not yet rerun with all 28.
The stiffness, the coarse step and the contact search now work in slices: same answers, 2.0 GB at the peak instead of 5.6 for the 28 (on the processor).
The set's "Ascending" and "Descending" trapezius labels look swapped: its Ascending part is the one from skull to collarbone.
Muscles pinned only to the chest, spine or head move with the chest; the forearm muscles are not in yet.

### All 238 at once, and the leg's joints

`all-muscles-solid.npz` (238 parts, 2.2 million tets) settled at rest to 2.5% in 69 minutes on the RTX 4070, 11.3 GB of the card's 12.3 with the rest
of the PC. `drawall.py` draws it. A few thin strands sprang loose; `attach.py` now holds dead-end strands where they lie on bone (not rerun).
`body.py` has a hip, knee, ankle and wrist (`BEND=90,90,0,0`), with middles found from the bones' shapes. The kneecap turns with the shin. Toes and
fingers don't bend. Calf muscles end on group 9, the top of the heel's tendon, which the heel pulls along.
Two more numbers bend the back and neck forward (`BEND=90,90,0,0,45,30`): the rib cage stays one piece, and the five lumbar and seven neck vertebrae,
pelvis and head each turn, sharing the bend by White and Panjabi's typical ranges (from memory). Only then is the trunk split into pieces (`spine()`), so other runs are unchanged.
Only the right half is modelled, so sheets that meet their mirror image at the front are held to the middle plane, free to slide in it.
The leg (43 muscles) reached 67.5 degrees of hip and knee, then stalled. Three causes, all fixed: wide attachments reaching across the knee; the
tensor fasciae latae riding with the shin; and the gentle hold that keeps slack bellies in place pulling them to where they stood before the leg bent, which bowed the calf
out by 8 cm. It now holds a belly to the limb it lies along (`lies()`). With these it reached 90 degrees (91 minutes, 5.1 GB of the card); the plantaris
did not settle (40% left) and the vastus lateralis is crushed to 12% in places near the knee.

### Other builds: `build.py`

`node ../bodies/src/s11_dump.js` writes John and Jane's surfaces and joints; `python build.py set.npz swell_dump.json male out.npz` thickens the limb muscles about their bones
until muscle, fat and skin reach the person's girth at every height. The meshes are bent, not rebuilt. John's limbs land within about 1 cm of girth (upper arm 18 to 31 cm).
Growing side by side to match the surface exactly was tried: it starved some muscles to feed others, so growth is even all the way round.
Not yet: the trunk, bone size and limb lengths (Jane's forearm and ankle need smaller bones), and the outer thigh swells too much. The fat thicknesses are guesses.
`girth.py` measures the upper arm as a tape would, round muscle and bone only. With `whole.py` on the split meshes: 28.2 cm hanging and relaxed (halfway down), 30.4 at its
widest bent to 90 degrees and tensed, so 2.2 cm more. In 188 men of the general population the means are 30.8 and 33.3 cm, 2.5 more (PMC10975034, Table 1).
The older take-turns solver gave 28.2 and 30.9. The relaxed triceps carries 434 N at 90 degrees, which is too much.
A few stubs stick out of the finger and toe tendons at the wrist and ankle in the source set; they are not yet trimmed.

Speed: a stage now stops once 999 points in 1,000 move under 0.05 mm and none over 0.5 mm, twice running, and the inner solve is looser. On three thigh muscles that was
about 1.2 times faster and within 0.06 mm of the strict answer (`STRICT=1` goes back). `farm.py` works through a list of poses unattended.

Joints (`JOINTS` in `body.py`, the order `BEND` takes): hip, knee, ankle, wrist, back, neck, front, roll, palm, hipout, hipturn, lean, turn, necklean, neckturn, in degrees. Older pose files still load.
Turning the palm splits the radius from the ulna, and leaning or twisting splits the spine as bending does; the thoracic spine stays stiff, so a trunk twist is only the lumbar part. Tried with a few muscles
at a time: arm 60 degrees forward, palm turned 80, hip 30 out and 30 turned, back leaning 25 and turned 15. The arm behind the body, the neck, and any of these with all muscles are untried.

Attachments: `apart` lets go of spots that tie one piece to two vertebrae (the back jammed at 15 degrees on them), `trim` holds only what lies within 4 mm of its bone (`NOTRIM=1` skips it), and the supinator
is held only to the far side of the radius. The gluteus maximus was held by 22 and 13 points and settled into shapes up to 67 mm apart in two runs; `attach.py` now also starts it on the sacrum and tailbone
and ends it in the band down the outside of the thigh (`leg-set-3.npz`). The full leg has not been rerun with it.

The leg to 90 degrees takes 2,776 s on the RTX 4070, down from 5,484 s.

Back: all 17 muscles reach 45 degrees in 993 s. The belly's wall folded in to the spine, since nothing is modelled inside it; each of its layers is now pressed towards a smooth curve between ribs and pelvis
(`GUTS`, a guess). Tried on two layers only.

Bodies: `size.py` gives a set other bone lengths and widths, by name or from the app's figures; `build.py` then sets limb girths. John, Jane, five random bodies of 1.50 to 1.86 m and seven more (one with
textbook lengths, six with odd ones such as a long thigh and short trunk) come out with no folded pieces after `size.py`; after `build.py` Jane's tibialis anterior still has one crushed to 12%.
Our skeleton's thigh (37 cm) is short for its shin (48 cm). On John and Jane the elbow bent to 90 with the arm raised to 60 settles, but the medial triceps is crushed to 4% in its worst spot.
On John the outer thigh still stands out 2 to 3 cm past his skin. Trunk muscles are not fitted.

### Runs to learn from: `trial.py`

`python trial.py set.npz folder 16 arm` makes 16 runs, each with its own made-up person (height 1.50 to 2.00 m, every bone length, chest, frame
and muscle thickness on its own), its own place to move to and its own tensions, spread evenly by a Latin hypercube. Half the muscle teams rest in
any run. A person whose muscles would fold is brought nearer to our own body, and the job says by how much (`nearer`). `SWEEP` holds tensions all
through a movement, and `THEN` tries others where it ends. Checked on the processor with six muscles from one made-up person: elbow to 30 degrees
with the biceps at 0.8, then two other tensions, all settled (largest leftover 1.5%). The whole shoulder has not been run this way yet.

Reading a second person in the same process used to keep the first one's shoulder joints, which folded muscles that were fine; `marks()` now
puts ours back.

### Settling and timing, 31 December

Leg to 90 degrees with the re-held gluteus maximus: 3,026 s, all muscles settled except the plantaris (leftover 3.4 times its pull). Its thin
tendon is now held ten times harder by the wrapping (`TIE`, a guess): with six calf muscles and the knee at 22.5 degrees it takes about 30% fewer
steps per stage and ends 7% off balance. The whole leg hasn't been rerun with it. Relaxed arm from rest to 150 degrees, 28 muscles: 1,789 s,
leftover under 1%, nearly half of it in the last 20 degrees. Worst single pieces there: subscapularis 4% of its volume, subclavius 6%, serratus 13%.

### What's in the belly: `belly.py`

`python belly.py set.npz out.npz` adds one soft part, 'Belly contents', to a set with the diaphragm and the belly's wall. It is found by flooding the
space between them, the spine and the pelvis (3.2 litres on the modelled side), keeps its volume, has no fibres and slides along what it touches
(`SOFT`, 5 kPa, a guess). With it in the set the push on the wall (`GUTS`) is off: bending to 45 degrees, that push had only cut the worst fold from
38 to 25 mm. On the processor with the diaphragm, transversus and rectus only, the wall doesn't fold in up to 30 degrees, where the test was read.
The rectus buckles 3 cm outward there, with no obliques over it to hold it down.

Whole back to 45 degrees with the filling, 18 muscles, on the 4070. How far each layer sits behind a straight line from its top to its bottom, at the
deepest of nine heights (`dent.py`), in mm:

| | external oblique | rectus | transversus |
|---|---|---|---|
| hollow | 56 | 69 | 91 |
| push on the wall | 39 | 60 | 73 |
| filled, 1 kPa | 12 | 31 | 53 |
| filled, 5 kPa | 6 | 23 | 42 |

At 1 kPa it ended well short of settled (leftover force 1.1 in the filling). At 5 kPa it settles (0.06) and takes 1,628 s with the card to itself.

Every one of those still creased, the last one too: the transversus kinked 42 mm in. Four things were wrong, found one at a time at 45 degrees with the
six belly parts only (diaphragm, wall and contents):

1. Slack muscle was 15 kPa firm. From ribs to pubis the wall has to get 27% shorter; the rectus shortened about 10% and buckled for the rest. Shear waves
   cross slack belly muscle at 1.45 to 1.82 m/s (PMC8241952), which is 2 to 3 kPa. `LOOSE`, 3 kPa: rectus dent 31 to 18 mm, crease mostly gone.
2. The transversus was held to nothing at the back between the last rib and the hip bone, where it starts from the sheet off the lumbar spine. The wall was a
   flap, not a ring. Its back edge now goes with the nearest vertebra or rib (`sheet()`).
3. The contents only kept their volume. They now also press outwards (`PRESS`, `YIELD`, guesses).
4. The wall had no tone. It now never drops below 8% (`STAND`, a guess); on its own this changed nothing.

With all four there is no fold, and seen from the spine the contents' front moves 3 to 7 mm forward at every height below the ribs. `dent.py` still puts the
rectus 17 mm and the transversus 35 mm behind a straight line (standing: 5 to 14 mm in front, and 5 behind to 4 in front): a flat belly, not a round
one. The contents end 4.2% larger than they started. What each of 2, 3 and 4 adds to that
wasn't separated. The external oblique's lower edge lifted off in that run, since our shape stops 2 cm short of the pubic bone; it is now held
to the pelvis (not yet rerun). There is no skin or fat in any of this.


### The small model: `learn.py`

`python learn.py folder model.npz` reads the runs `farm.py` has finished. Each muscle first follows its bones, then up to 24 learned shapes per muscle
are added. How much of each comes from the learned positions most like this one (kernel ridge regression): where the muscle's ends have gone, the pose,
the person's measurements and every muscle's pull. It is marked only on people held back.

First trial: 16 made-up people, one arm movement and three sets of tensions each, 28 muscles, 262 states, 5.6 hours on a 4070, a quarter of the people
held back in turn. In mm, over the muscles' surfaces:

| | typical | 95% within |
|---|---|---|
| bones only | 3.7 | 29.2 |
| a small neural network given the raw angles | 1.9 | 13.4 |
| the same data, given where each muscle's ends are | 1.3 | 8.9 |
| target | 2 | 5 |

The settings were chosen on these same 16 people, so the last figure is a little flattering until new people are run. More people help steadily: 95%
within 12.5 mm from 4 people, 10.3 from 8, 7.4 to 8.6 from 12 to 15. It is worst with the arm high and far to one side, where one run is all it has seen, so later
batches of `trial.py` go nearer the ends of each joint.

The medial triceps' worst piece falls to a few per cent of its volume past 90 degrees of elbow. That is about 1% of the muscle below 0.4 of its
volume and 0.05% below 0.1, at the edge of its hold on the ulna. Several runs end with a leftover force above 0.5; `MORE=1` carries on the slow way: in one of them (arm0009) a typical point then moved 0.02 mm and 95% less than 0.7 mm, the worst spot 10.7 mm on the upper chest, with 0.47 still left over.

Second round, 2 January 2027: 48 people with the softer slack muscle, more of them near the ends of each joint. 46 finished, two got stuck at a deep elbow bend with the medial triceps
crushed. 765 states. How much each thing counts is now found for every muscle from the runs themselves (`tune()`, about 4 minutes for the folds and the final model), and what
only one person's states share is put down to that person. In mm, on people held back:

| | typical | 95% within |
|---|---|---|
| bones only | 4.7 | 30.5 |
| fixed weights, as in the first trial | 1.3 | 9.1 |
| weights found per muscle | 1.1 | 8.1 |
| the same, in or out of the surface only | 0.4 | 4.3 |
| bones only, in or out | 1.7 | 16.3 |

The last two leave out sliding along the surface, which can't be seen: a spot that slid stays on the same surface. By that measure the shape is inside the target of 2 and 5, and by
plain distance it isn't. Three times the people didn't lower the first trial's figure, but these poses are harder. With the fixed weights, 95% was within 5.4 mm with the arm below 30 degrees and 16.3 above 120. Worst: the
deltoid's rear part (17 mm) and the transverse trapezius (16 mm).

### Guessing the next shape in the leg

The first leg run (leg1000) stalled twice, 30 minutes each, between 7.5 and 15 degrees of knee bend. Each step starts from a guess where muscles follow their ends, and the plantaris, which hangs between thigh
bone and heel, was guessed 15 mm into the soleus. Steps that go too deep are halved, so one became four or more. Nothing was written in between either, so a slow step looked like a stuck one. In the leg, each spot
now goes along with the piece it lies on and with its bone near its ends, unless that crushes the muscle more (`guess()` in `body.py`), and every part of a step is written to the log. With the six calf muscles alone the first
7.5 degrees took 59 solver steps instead of 162 and ended better settled (0.17 left over, not 2.1), and it went through the place where the full leg stalled. The muscles ended within 0.2 mm typically of where they did before, the plantaris
0.8 (5 at 95%). At rest, with all 43 muscles, far fewer spots are guessed more than 2.5 mm too deep: 511 instead of 2,570 in one test step and 734 instead of 3,599 in another. With this and the glute fix below, the full leg1000 finished on the 4070 in 22 minutes at its first try, and the bend it
stalled in took one whole step and 93 seconds. One of its two end states is poorly settled (5.4 left over, plantaris and sartorius), the last one well (0.24). The arm and back are unchanged.

The second leg run (leg1001) showed another fault: a piece of the big glute turned inside out (-0.41 of its volume) at 15 degrees, and nothing stops a run for that. The glute is held to pelvis and thigh bone, and in a few places held spots of the two
were neighbours in one piece. Those ten or so spots are now let go, as was already done for the spine and palm (`apart()`). With the two biggest glutes alone, leg1001 used to crawl from 15 degrees on in hundredths of a step and was stopped at
0.6 of one; now it reaches the end, with the most squashed piece at 0.40 or more. On the same body, three of the furthest hip poses got past 80 degrees of hip bend before they were stopped, lowest 0.22. Look at "most squashed" in the log: below 0 means a broken shape.

### Muscles that didn't press on each other (2 January 2027)

Oliver saw it in the animation. Slices through two arm runs showed four faults, so every arm and leg run made before this, and the small model's figures above, are to be redone:

- The biceps' short head went straight through the upper arm bone. Its shape stops 5 cm short of the forearm but was fixed to it, so the end swung back as the elbow bent. The long toe extensor stops 3.5 cm short too and landed up to 25 mm off. Both ends are now
  drawn along the limb by the bone they pull on (groups 25 to 27 in `body.py`), and the short head's top is held where it is highest. Three forearm muscles (flexor carpi ulnaris, both extensor carpi radialis) stop 4 to 5 cm short as well and aren't fixed yet.
- Contact was too soft: tensed muscles sank up to 6 mm into each other. It is four times firmer (`PUSH`).
- Some shapes lie up to 15 mm inside each other as drawn, and that much was let be. They are eased apart by up to 5 mm before anything moves (`APART`), in seven stages. In three stages and all the way, a few spots of the upper chest were caught for good (15.9 left over, against 0.05).
- 30 muscles had tendon running from bone to bone with no muscle between, which can't stretch. It crushed the triceps' medial head and drew it 7 mm into the bone. The broad end now lets go of the spots nearest the other end, as few as it takes, 5 to 50% (`unbridge()`).

Two full arms with all of this except the seven stages and the 5 mm, against the old runs, at the end of each:

| | arm1002 | arm1008, raised to 146 |
|---|---|---|
| spots over 4 mm inside another muscle | 701, now 21 | 92, now 2 |
| spots over 3 mm inside bone | 60, now 2 | 184, now 45 |
| most crushed piece of the medial triceps | 0.05, now 0.24 | 0.03, now above 0.13 |
| time | 941 s, now 758 | 1458 s, now 1469 |

Left: the teres minor still goes 8 mm into bone with the arm high, the supraspinatus 5. `overlap.py` measures all this for a run.

### Most of the overlap came from making bodies muscular (2 January 2027, later)

A leg run with everything above still had 953 spots over 4 mm inside a neighbour. The shapes as drawn have next to none: 5 in the leg, 5 in the shoulder. `build.py` put it there. It only thickened a muscle about the bones it is held to, so the biceps, calf, hamstrings and long front thigh muscle stayed as they were (volume 1.00 to 1.10) while their neighbours grew by 1.6 or so into them. Chest, back and arm each had their own rule too, and met in the armpit.

Now every spot moves by one rule, whichever muscle it belongs to. Arm and trunk go over into each other by which bone is nearer, and the growth goes in five small steps so nothing folds. Where a thin muscle still folds at the elbow or ankle, its spots share their neighbours' move. Spots over 4 mm deep before a run starts:

| thickened by | before | now |
|---|---|---|
| shoulder and arm, 1.4 | 1,169 (arm muscles all growing, but by separate rules) | 22 |
| arm1002 | 1,291 | 8 |
| leg, 1.4 | not measured | 38 |

This also means all earlier made-up people had arms and legs with the wrong proportions. `python trial.py again set.npz old-folder new-folder` builds the same people afresh with the same movements. John's and Jane's own builds (`main` in `build.py`) got the same choice of muscles but haven't been rebuilt or checked.

### How firm slack muscle is

Until 1 January 2027 every muscle was 15 kPa firm when slack. Nine muscles of the arm, leg and hand measured at rest are 2.99 to 4.50 kPa (Lacourpaille 2012, PubMed
22370174), so it is now 3.5 (`SLACK`), and 3 for the belly's wall (`LOOSE`). With the elbow at 90 degrees that moves the biceps' surface by 1.3 to 2.3 mm
typically and up to 7, as much as the small model is allowed to be off, so arm runs made before this are not mixed with later ones. Leg, arm and back
results above this line are at 15 kPa unless they say otherwise. The triceps is drawn with a straight elbow, at its shortest, and now pulls hardest and goes taut at 1.25
times that length (`SHORT`), as `muscle.py` already had it; at 120 degrees its long head slides along the arm by 7 mm typically and 20 at most. The medial
triceps' worst piece is still crushed to 3% there. The
outer and middle vasti don't need it: with the knee at 90 degrees, going taut at 1.3 times the drawn length instead of 1 moved their surface by under 0.6 mm
typically (4 mm at 95%), and real ones go taut by about 23 degrees of knee bend (PMC5983182). The big glute hasn't been checked.

With slack muscle this soft, many arm runs end with a large leftover force in one muscle, mostly the rhomboid minor (the worst in 43 of the 54 end states
above 0.5, out of 92; once 344 times what its ends carry, usually far less). Rebuilt with that muscle
and the transverse trapezius alone it comes from three or four points within 3 mm of the spine, where the two press together as both pull. Elsewhere they mostly settle; the other large ones were the
rhomboid major in arm1024 (20) and the teres major in arm1002 (15). Leaving those 54 states out of the training doesn't help the small model: 1.14 and 8.25 mm on unseen people without them, 1.13 and 8.09
with. So they stay in. A step that isn't a number
no longer breaks a run: it falls back to a plain downhill step (`newton()`).
