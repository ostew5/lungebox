# Sleep stages from sound

`core/stages.js` names each half minute of a night awake, light, deep or REM from how loud the room was, ten readings a second. This folder trains the network it uses.

**Data.** Airflow, chest, chin and the technician's stages from the training set of the PhysioNet/CinC 2018 challenge, recorded at Massachusetts General Hospital's sleep laboratory. Ghassemi MM et al., "You Snooze, You Win", 2018, doi 10.22489/CinC.2018.049. Open Data Commons Attribution License 1.0. None of it is in this repository. 992 of 994 people were usable: 710 to train on, 93 to choose the best pass, 189 to score.

**No sound was recorded there.** `sound.py` makes up the loudness a phone would hear from the airflow, movement, and random room noise, distance and passing sounds. So these scores say how well stages can be told from breathing heard clearly, not how well Lungebox does in a bedroom. That is unknown.

**Scores**, by `score.js`, which runs the app's own code on the 189 people held out:

| | Found | Right when shown | Minutes a night, typical miss | Miss if you guess everyone's average |
|---|---|---|---|---|
| Awake | 55% | 59% | 26 | 33 |
| Light | 74% | 74% | 45 | 55 |
| Deep | 59% | 53% | 28 | 27 |
| REM | 53% | 56% | 22 | 23 |

The same stage as the lab 67% of the time, kappa 0.43 (0 is chance, 1 is perfect). 133 of 189 nights had breathing clear enough to show stages. Hours asleep were 41 minutes out, usually too long. REM and deep minutes for one night are no better than guessing an average, so the app rounds them, says they are often wrong, and uses hours alone for anything else. These people were at a sleep clinic, many with sleep apnoea, so their nights are harder than most.

**To run it again:** `get.py 994` (paths are at its top), `sound.py`, `measure.js`, `train.py`, `pack.py`, then `score.js` on `sound.py` output for the held-out people. Python needs numpy, scipy, wfdb and torch.
