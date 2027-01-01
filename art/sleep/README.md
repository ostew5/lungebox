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

## Part of a night

A fan that sweeps has a beat as slow as breathing. `takeOutFan` in `core/record.js` finds a beat too regular to be a person, takes it out and says so. Then an hour of heard breathing is enough to show, with the rest left blank. Tried on 80 of the held-out people, with breathing made inaudible and a fan's beat added for the first 35 to 60% of the night: stages shown for 71 of 80, half the minutes left blank, the same stage as the lab 67% of the time, kappa 0.40. Whole nights from the same 80 people: 68%, 0.44.

With no audible breathing all night, only a fan's beat: stages shown for 56 of 80, 71% blank, 63%, kappa 0.33. Before this, a fan passed for breathing on 78 of 80. So movement and the time of night alone give the network something, and a graph can appear without much breathing behind it.

## The easy wake-up

`wake.js` asks the network about the end of each night hearing only what came before, for 127 alarms set when the person was really asleep (64 of the held-out people). From 30 minutes before the alarm, `SleepRecorder.java` rings once the chance of being awake passes 0.40, easing to 0.15 by the alarm time. The lab's stage when it rang:

| | Already awake | Light | Deep | REM |
|---|---|---|---|---|
| At the exact time | 0% (by choice) | 66% | 6% | 28% |
| Easy wake-up | 18% | 56% | 3% | 23% |

64% of them rang early, by 18 minutes on average. So it helps a little: deep sleep is already rare near morning. The rule was picked on these same alarms, so expect slightly less. `Stages.java` is the same sums as `core/stages.js` for when the app is closed, and `test/alarm.js` holds them together.

**To run it again:** `get.py 994` (paths are at its top), `sound.py`, `measure.js`, `train.py`, `pack.py`, then `score.js` on `sound.py` output for the held-out people. Python needs numpy, scipy, wfdb and torch.
