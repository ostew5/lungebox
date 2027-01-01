# Lungebox

A food diary, workout tracker and check-in that share one set of data. It reads food from photos with the AI service you choose, using your own key. One codebase makes an Android app and a website you can install.

- **Website:** https://ostew5.github.io/lungebox/
- **Android app:** download `Lungebox.apk` from [Releases](https://github.com/ostew5/lungebox/releases)

There is no server. Everything stays on your device, and photos go straight to your AI service when an entry is read. The website and the Android app keep separate data. Move it with a backup, in Settings: one file with every entry, photo and saved chat, which keeps the newer version of anything both have.

**Two models:** a rapid one for photos and small jobs, and a review one for reviews, plans and questions. Each can come from any service.

**AI services:** Anthropic, OpenAI, Google Gemini, OpenRouter, and any server that speaks the OpenAI or Anthropic API, such as Ollama or LM Studio at home. Each key is encrypted and locked to the one address it was saved for.

## How it's built

    core/                 all the logic, no screens and no platform code
      connector.js        the contract every platform must meet
      nutrition.js        what the AI is asked about food, checks, totals, pace, ideas, day reviews
      providers.js        one adapter per AI service
      stats.js weight.js  analytics and weight trend
      carry.js            how one day affects the next, and what counts as on target (cheat days are worked out in weight.js)
      body.js             starting goals and body fat
      exercises.js        the exercise library
      workout.js training.js   sets, records, supersets, reading a Hevy file, food against performance
      strength.js         the strength model: suggests weights, learns each machine and its muscles
      reps.js             training goals with their research, and a model that learns your rep ranges
      next.js             what to do next in a session
      moves.js            the animated movements, which one an exercise is, and how to do each
      newmove.js          a movement for an exercise nothing matches: made from the nearest one, or new, as joint angles
      checks.js           what a movement has to pass, used by the tests and by the phone
      clips.js            imported movements and machines, loaded from motion/ when a figure needs them; clip-match.js picks one
      gear.js             what a machine or typed exercise is, which muscles it starts on, and a first session
      readout.js          what the strength model has learned, in words
      report.js           "Your training": how hard you train, whether your ratings match your growth, and the verdict
      history.js          every PR and the workout it came from, and fixing a saved set
      place.js            which gym you're at, from a one-off location check
      import.js           workouts from other apps: Strong, FitNotes, Fitbod, Jefit, StrongLifts, LiftTrack and plain CSVs by their headings, anything else with AI
      gym.js              your equipment, joined to the model and your workouts
      coach.js            routines, workout reviews and questions
      foods.js            the built-in food list, made by art/foods from USDA SR28 (public domain)
      pick.js             finding a food in it, or typing the numbers in, with no AI
      stages.js           light, deep and REM sleep, estimated from how loud the room was (stages-net.js is the trained part)
      record.js           a night recorded with the microphone, from Start sleep to the morning
      sleep.js            your nights, from a recording, the screen log the phone keeps, or a watch
      diary.js            saved data, settings, the live workout, jobs
      backup.js           backing up, and bringing a backup in
      glance.js           the short summary that home screen widgets draw from
      tips.js             the feature you haven't tried yet, one a day at most, from what you've logged
      data.js xlsx.js     every table in one place, and the Excel file made from it
    ui/                   the shared screens and styles. On a phone: Train, Eat and Sleep pages (ui-home.js), with each platform's own camera screen for logging food. A laptop has its own layout (ui-wide.js)
      body-art.js         the body drawing, from react-native-body-highlighter (MIT, licence in the file)
      looks.js            the ways the two can be drawn: Classic, Pop art, Lava and so on
      figure.js           runs John and Jane: your muscles on Me, your exercises, the avatar choice
      person.js           their two bodies and the renderer, with no library; built by art/bodies (MakeHuman CC0 base); working muscles thicken as they shorten
      routine.js          what they do when picked, from CMU motion capture; built by art/mocap
      ui-wide.js          laptop layouts and export
    connectors/android/   native camera, encrypted keys, Health Connect, workout reminders, the next-set glow, widgets, files, dictation (Java)
    connectors/web/       browser camera, storage, offline support
    build.py              builds dist/web/ and dist/Lungebox.apk
    art/icon/             draws the app icon, in every look and rank
    ship.py               makes a dev, beta or release build and its tag
    test/run.sh           runs every test

Change something in `core/` or `ui/` and both apps get it. A new platform only needs a new connector. Things only some platforms can do (the glow, widgets, reminders, health data) are optional extras, listed under `EXTRAS` in `core/connector.js`: leave one out and the app hides that feature. On Android they are in `Extras.java`.

`core/data.js` is where food, training and body data come together. The Excel export and "Ask about your data" both read `tables()`, and anything added later, such as an MCP server, should too.

## Set reminders

During a workout the Android app runs `WorkoutService`. It keeps the next set in a notification, times the rest, and asks if you did your set when you pick the phone back up (after at least 15 seconds off) or have been on it for a few minutes. It stops after three reminders per set and closes itself after three hours. Websites can't do this.

## How days follow on

Calories within 10% of the goal count as on target. Anything beyond that is shared over the next four days, never moving a day by more than 10%. Protein and fibre never move. Small days only count if they look fully logged. It can be turned off.

What that rests on:

- A day of eating 50% extra didn't make people eat less the next day ([2019](https://dx.doi.org/10.1017/S0007114519000205)), and after two big days they made up about 30% over four ([2014](https://pubmed.ncbi.nlm.nih.gov/23913807/)). In daily life corrections show up after 3 to 4 days ([2008](https://pmc.ncbi.nlm.nih.gov/articles/PMC2747299)).
- Lifters who dieted in blocks with breaks ended up with similar fat and muscle to those who dieted evenly ([ICECAP, 2021](https://pubmed.ncbi.nlm.nih.gov/33587549/)).
- Flexible dieting goes with less overeating than strict rules ([1999](https://pubmed.ncbi.nlm.nih.gov/10336790/)).
- Protein for building muscle is set per day, from about 1.6 g per kg ([2018](https://pubmed.ncbi.nlm.nih.gov/29497353/)).

The 10% range, four days and 10% cap are practical choices that fit those findings. No study tested these exact numbers.

## Cheat days

A day can be marked as a cheat day, then or later. What was eaten counts as unknown, whatever was logged, so the day is left out of averages, reports and carry-over. The weigh-ins around it say what it did: `cheatEffects` in `core/weight.js` splits the jump on the scale into water, which drains, and energy, which stays. 1,000 kcal is only 0.13 kg and one weigh-in swings by about half a kilo, so it always gives a range. Trends leave out the water, and a cheat day never makes the app suggest a lower goal for the usual days. The starting guesses are marked `CHOICE`.

## Publishing

Only a plain version tag such as `v2.30.0` publishes: it runs the tests, then publishes the website and makes the Android release. `ship.py` makes the tag. Nothing else that lands on `main` is published.

The Android signing key is kept in a repository secret called `ANDROID_KEYSTORE` and must never be committed. Phones refuse an update signed with a different key.

## Good to know

The goals and advice are general information for adults, not medical advice. Nutrition read from photos is an estimate.

Uses [Preact](https://preactjs.com) (MIT), [htm](https://github.com/developit/htm) (Apache 2.0) and the Figtree font (SIL Open Font License).

The app was called Servings, then Forkcast. The Android package is still `app.servings`, because changing it would make phones treat it as a different app and lose the diary. The browser database keeps the name `servings` and saved workouts keep `from: 'forkcast'` for the same reason.

## The strength model

`core/strength.js` is one Bayesian state-space model with no AI and no randomness, so the same workouts always give the same answer. Each set is evidence about what you could lift once, split into the strength of 15 muscles, the kind of exercise, the particular machine, and the day (sleep, energy, soreness, earlier sets). A Kalman filter updates it after every set. EM refits which muscles each machine uses, and a new map is only kept if it would have predicted your sets better.

`core/reps.js` is a second, smaller model for rep ranges. Each exercise has its own estimate that starts at the goal's range, moves fast for a few sessions, then settles. Two odd sessions in a row wake it up again. It also sorts exercises into heavier and lighter styles when they clearly differ.

AI does a few small jobs: reading a machine's sticker (or placing an exercise the library doesn't have), working out how an unmatched exercise moves, and naming the columns of an unknown app's export. Muscle shares, conversion and suggestions are all plain code.

Settings marked `CHOICE` are judgement, not measurements. `test/strength.js` simulates lifters with a known truth to check changes against. If the model does worse than repeating your last weights on your own data, the app stops using it.

## Imported movements

`motion/` holds movements and machines converted from [talktofit-3d-exercises](https://github.com/cihataykas/talktofit-3d-exercises) (MIT; machines from gym3d, MIT), both licences beside them. Make them again with `tools/motion/convert.py`, then `settle.js` (sits the body on seats and pads), then `fit.js` (small corrections; lists what still fails in `left-out.txt` and our own movement is used).

## Changes

`main` holds everything that's finished and tested. Each piece of work gets its own short-lived branch from `main`, and is merged back and deleted when it passes `test/run.sh`. A pull request also runs the tests on GitHub. Half-finished features stay on their branch.

`version.json` holds the version being worked towards, and `ship.py` makes every build and its tag. It counts up from the tags on GitHub, tests, builds, checks what the finished app says it is, and only then tags. Never make a tag by hand.

| Command | Tag | What it is |
| --- | --- | --- |
| `python3 ship.py dev` | `v2.30.0-dev.1` | A rough build, from any branch, after the logic tests |
| `python3 ship.py beta` | `v2.30.0-beta.1` | Steady enough to train with, from `main`, after every test |
| `python3 ship.py release --publish` | `v2.30.0` | The latest beta, released. The only tag that publishes anything |
| `python3 ship.py next` | none | After a release, raises `version.json` |
| `python3 ship.py tidy` | none | Deletes branches whose work is all in `main` |

GitHub adds the dev and beta tags when `ship.py` asks (`builds.yml`). It works the number out again itself, and refuses to make a release tag.

Dev and beta are built on your own machine, not on GitHub. Each is an app of its own beside the real one, with its own data: Lungebox Dev is purple and Lungebox Beta is orange. Both say which they are in a small pill above every screen and on the icon; the release has none. They're signed with a separate key, kept out of the repository (`BETA_KEY` says where).
