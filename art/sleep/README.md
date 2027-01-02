# Sleep stages from sound

`core/stages.js` names each half minute of a night awake, light, deep or REM from how loud the room was and how the phone moved, ten readings a second. This folder trains the network it uses.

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

Those are the scores before the next step, which is what the app now uses.

## Real sound

`real.py` and `further.py` carry on training with PSG-Audio: whole nights from a microphone a metre above the bed, with a technician's stages. Korompili G et al., "PSG-Audio, a scored polysomnography dataset with simultaneous audio recordings for sleep apnea studies", Scientific Data 2021, CC BY 4.0, from a partial copy at huggingface.co/datasets/dust-systems/psg-audio with sound for 191 people. Only loudness is kept, and none of it is in this repository. Most of these people have severe sleep apnoea and little deep or REM sleep, so the simulated nights stay in the training.

Scored as the app runs it. For real sound, five networks were each trained without a fifth of the people and scored on that fifth. The app's own network is trained on all of them, so it has no real sound left to be scored on.

| | Nights with stages | Same as the lab | Kappa | Awake found | Light | Deep | REM |
|---|---|---|---|---|---|---|---|
| Real sound, before | 159 of 191 | 75% | 0.26 | 34% | 82% | 50% | 38% |
| Real sound, after | 161 of 191 | 81% | 0.31 | 33% | 89% | 42% | 32% |
| Simulated, before | 180 of 189 | 67% | 0.43 | 53% | 75% | 57% | 53% |
| Simulated, after | 180 of 189 | 65% | 0.41 | 57% | 72% | 55% | 55% |

So: fewer false alarms of awake, deep and REM in a real room, but it finds a little less of them, and it is slightly worse on the simulated nights. Agreement looks high on real sound because about four fifths of those nights is light sleep; kappa allows for that. Minutes of deep and REM for one night are still about as far out as guessing an average.

**Finer pitch was tried and not used.** A network reading 20 pitch bands ten times a second, first taught on simulated nights and then on real ones, got kappa 0.33 on one fifth of the people, against 0.35 for this one and 0.30 for the network before it (every half minute, blanks included). Averaging the two gave 0.36. Worth another look with more people who sleep well.

## With a fan on, and movement

A fan drowns breathing out. On the first night it was tried beside one, breathing was clear for about a quarter of the night, and the network guessed the rest from the time of night. So it now also reads how the phone moved on the mattress: whether it moved in each second, never how hard. `movedOf` in `core/stages.js` turns that into five numbers a half minute.

Movement to learn from: the chest belts of the nights above, `sleep-accel` (31 healthy people with a watch, Walch O, 2019, doi 10.13026/hmhs-py35, ODC-By 1.0) and BIDSleep (47 healthy people at home with a watch, stages from a headband, doi 10.13026/rees-1092, ODC-By 1.0). `fans.py` adds louder fans to every night, and `moving.py` carries on training from `further.py`'s network. The two watch sets have no breathing sound, so they train on a fan and movement alone.

Two networks were each trained without a fifth of the people and scored on that fifth, every half minute. 77 people for real sound and 50 watch nights across the two groups, and the same 80 simulated nights for both.

| Kappa | Before, group 1 and 2 | After | After, movement taken away |
|---|---|---|---|
| Real sound | 0.40, 0.38 (had trained on them) | 0.39, 0.37 | |
| Real sound, loud fan | 0.20, 0.22 | 0.32, 0.30 | 0.21, 0.16 |
| Simulated | 0.43, 0.43 | 0.43, 0.43 | |
| Simulated, loud fan | 0.25, 0.25 | 0.36, 0.36 | 0.28, 0.29 |
| Watch, no breathing at all | 0.00, 0.02 | 0.39, 0.35 | 0.01, 0.10 |

A watch on a wrist feels more than a phone on a mattress, so expect less than that last row from a phone. How much less is unknown: nobody has worn a headband beside this app.

**Left blank.** A minute is shown only when breathing was heard nearby or movement was measured, and one stage has a chance of at least 0.45. With a fan that leaves out 5% of real nights, 14% of simulated ones and 24% of the watch nights, and lifts kappa on what's shown by 0.01 to 0.05. Under six unsure minutes in a row are filled with the best guess. Without movement or breathing it's all left out.

The easy wake-up still listens to breathing only, so a fan leaves it less to go by.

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

The network trained further on real sound was tried on 83 such alarms beside the one before: 7% of rings in deep sleep for both, and the same share rang early, so the rule stays.

**To run it again:** `get.py 994` (paths are at its top), `sound.py`, `measure.js`, `train.py`, then `real.py`, `measure.js` on its output, `further.py` with group 9, `bid.py`, `fans.py`, `measure.js`, `moving.py` with group -1, `pack.py`, then `score.js` on `sound.py` output for the held-out people. Python needs numpy, scipy, wfdb and torch.
