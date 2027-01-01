'use strict';
/* Which imported movement (core/clips.js) goes with an exercise's name. The library's own names were matched one by one and checked by eye.
   Anything else, typed or imported, is matched on its words, and only when they clearly agree: otherwise the movements in core/moves.js are used. */
const CLIP_FOR = Object.fromEntries(`
Bench Press (Barbell)=barbell-bench-press
Bench Press (Dumbbell)=dumbbell-bench-press
Bench Press (Smith Machine)=smith-machine-bench-press
Bench Press - Close Grip (Barbell)=barbell-close-grip-bench-press
Incline Bench Press (Barbell)=barbell-incline-bench-press
Incline Bench Press (Dumbbell)=dumbbell-incline-bench-press
Incline Bench Press (Smith Machine)=smith-machine-incline-bench-press
Decline Bench Press (Barbell)=decline-barbell-bench-press
Chest Press (Machine)=machine-chest-press
Incline Chest Press (Machine)=incline-machine-chest-press
Chest Fly (Dumbbell)=dumbbell-chest-fly
Chest Fly (Machine)=machine-pec-fly
Cable Fly Crossovers=cable-pec-fly
Low Cable Fly Crossovers=cable-low-to-high-fly
Push Up=push-up
Chest Dip=parallel-bar-dips
Pullover (Dumbbell)=dumbbell-pullover
Pullover (Machine)=machine-lat-pullover
Overhead Press (Barbell)=barbell-overhead-press
Overhead Press (Dumbbell)=standing-dumbbell-overhead-press
Seated Overhead Press (Barbell)=seated-barbell-military-press
Shoulder Press (Dumbbell)=dumbbell-seated-overhead-press
Shoulder Press (Machine Plates)=machine-plate-loaded-front-military-press
Overhead Press (Smith Machine)=smith-machine-seated-overhead-press
Arnold Press (Dumbbell)=arnold-press
Push Press=dumbbell-push-press
Lateral Raise (Dumbbell)=dumbbell-lateral-raise
Lateral Raise (Cable)=cable-low-single-arm-lateral-raise
Lateral Raise (Machine)=machine-lateral-raise
Front Raise (Dumbbell)=dumbbell-front-raise
Rear Delt Reverse Fly (Dumbbell)=dumbbell-rear-delt-fly
Rear Delt Reverse Fly (Machine)=reverse-pec-deck
Face Pull=cable-rope-face-pulls
Upright Row (Barbell)=barbell-upright-row
Shrug (Barbell)=barbell-shrug
Shrug (Dumbbell)=dumbbell-shrug
Shrug (Smith Machine)=smith-machine-standing-shrugs
Pull Up=pull-ups
Chin Up=chin-ups
Pull Up (Assisted)=machine-assisted-pull-up
Lat Pulldown (Cable)=lat-pulldown
Lat Pulldown (Machine)=machine-pulldown
Lat Pulldown - Close Grip (Cable)=narrow-pulldown
Straight Arm Lat Pulldown (Cable)=straight-arm-lat-pulldown
Bent Over Row (Barbell)=barbell-bent-over-row
Bent Over Row (Dumbbell)=dumbbell-row-bilateral
Pendlay Row (Barbell)=pendlay-row
Dumbbell Row=dumbbell-single-arm-row
Seated Cable Row - V Grip (Cable)=machine-seated-cable-row
Seated Cable Row - Bar Wide Grip=wide-grip-seated-cable-row
Seated Row (Machine)=machine-neutral-row
High Row (Machine)=hammer-strength-high-row
Chest Supported Incline Row (Dumbbell)=chest-supported-dumbbell-row
T Bar Row=landmine-t-bar-rows
T Bar Row (Machine)=machine-plate-loaded-t-bar-row
Inverted Row=inverted-row
Deadlift (Barbell)=barbell-deadlift
Deadlift (Trap Bar)=trap-bar-deadlift
Sumo Deadlift (Barbell)=sumo-deadlift
Rack Pull (Barbell)=barbell-rack-pull
Back Extension (Hyperextension)=machine-45-degree-back-extension
Back Extension (Machine)=machine-back-extension
Good Morning (Barbell)=good-mornings
Bicep Curl (Barbell)=barbell-curl
Bicep Curl (Dumbbell)=dumbbell-curl
Bicep Curl (Cable)=cable-bar-curl
Bicep Curl (Machine)=machine-preacher-curl
EZ Bar Biceps Curl=ez-bar-curl
Hammer Curl (Dumbbell)=dumbbell-hammer-curl
Hammer Curl (Cable)=cable-rope-hammer-curl
Preacher Curl (Barbell)=ez-bar-preacher-curl
Preacher Curl (Dumbbell)=dumbbell-preacher-curl
Preacher Curl (Machine)=machine-preacher-curl
Seated Incline Curl (Dumbbell)=dumbbell-incline-curl
Concentration Curl=dumbbell-concentration-curl
Reverse Curl (Barbell)=reverse-grip-barbell-curl
Seated Wrist Curl (Barbell)=barbell-wrist-curl
Farmers Walk=dumbbell-farmer-carry
Triceps Pushdown=cable-bar-pushdown
Triceps Rope Pushdown=cable-rope-pushdown
Triceps Extension (Cable)=cable-rope-overhead-tricep-extension
Triceps Extension (Dumbbell)=dumbbell-seated-overhead-tricep-extension
Triceps Extension (Machine)=machine-tricep-extension
Overhead Triceps Extension (Cable)=cable-rope-overhead-tricep-extension
Skullcrusher (Barbell)=barbell-skullcrusher
Skullcrusher (Dumbbell)=dumbbell-skullcrusher
Triceps Dip=parallel-bar-dips
Seated Dip Machine=machine-dips
Bench Dip=bench-dips
Triceps Kickback (Dumbbell)=dumbbell-tricep-kickback
Squat (Barbell)=barbell-squat
Front Squat=front-squat
Squat (Smith Machine)=smith-machine-squat
Goblet Squat=dumbbell-goblet-squat
Hack Squat (Machine)=machine-hack-squat
Pendulum Squat (Machine)=pendulum-squat-v-squat
Belt Squat (Machine)=belt-squat
Squat (Bodyweight)=bodyweight-squat
Leg Press (Machine)=machine-leg-press
Leg Extension (Machine)=machine-leg-extension
Bulgarian Split Squat=dumbbell-bulgarian-split-squat
Lunge (Dumbbell)=dumbbell-alternating-forward-lunge
Walking Lunge (Dumbbell)=dumbbell-walking-lunges
Reverse Lunge (Dumbbell)=dumbbell-reverse-lunge
Step Up=dumbbell-step-up-high
Sissy Squat=sissy-squat
Romanian Deadlift (Barbell)=barbell-romanian-deadlift
Romanian Deadlift (Dumbbell)=dumbbell-stiff-leg-deadlift
Straight Leg Deadlift=barbell-stiff-leg-deadlifts
Single Leg Romanian Deadlift (Dumbbell)=single-leg-dumbbell-romanian-deadlift
Lying Leg Curl (Machine)=lying-leg-curl
Seated Leg Curl (Machine)=seated-leg-curl
Nordic Hamstrings Curls=nordic-hamstring-curl
Hip Thrust (Barbell)=barbell-hip-thrust
Hip Thrust (Machine)=machine-hip-thrust
Glute Bridge=glute-bridge
Glute Kickback (Machine)=glute-kickback-machine
Cable Pull Through=cable-pull-through
Hip Abduction (Machine)=machine-hip-abduction
Hip Adduction (Machine)=machine-hip-adduction
Kettlebell Swing=kettlebell-swing
Standing Calf Raise (Machine)=standing-calf-raise-machine
Standing Calf Raise (Smith Machine)=smith-machine-calf-raise
Standing Calf Raise (Dumbbell)=dumbbell-single-leg-calf-raise
Seated Calf Raise=machine-seated-calf-raise
Calf Press (Machine)=calf-press
Crunch=crunches
Cable Crunch=kneeling-cable-crunch
Crunch (Machine)=machine-crunch
Torso Rotation (Machine)=selectorized-torso-rotation-machine
Decline Crunch=decline-crunch
Hanging Leg Raise=hanging-leg-raise
Hanging Knee Raise=hanging-knee-raises
Leg Raise Parallel Bars=captains-chair-knee-raise
Russian Twist (Weighted)=dumbbell-russian-twist
Cable Core Palloff Press=cable-pallof-press
Bicycle Crunch=bicycle-crunches
Plank=front-plank-on-elbows
Side Plank=elbow-side-plank
Dead Hang=dead-hang
Wall Sit=wall-sit
Clean and Jerk (Barbell)=barbell-clean-and-jerk
Power Clean=power-clean-no-overhead-press
Snatch (Barbell)=barbell-snatch
Thruster (Barbell)=barbell-thruster
Burpee=burpee
Turkish Get Up=kettlebell-turkish-get-up
`.trim().split('\n').map(l => l.split('=')));

/* Every imported movement's id: its words are its name. Written by tools/motion/convert.py. */
const CLIP_IDS = `bodyweight-squat barbell-squat pause-squat front-squat barbell-banded-back-squat barbell-box-squats bodyweight-box-squat barbell-hack-squat barbell-thruster belt-squat bodyweight-squat-to-stand dumbbell-squat dumbbell-sumo-squat dumbbell-front-squat dumbbell-front-squat-tempo heel-elevated-dumbbell-front-squat dumbbell-goblet-squat kettlebell-goblet-squat goblet-squat-prying-hold prying-goblet-squat dumbbell-overhead-squat kettlebell-thruster dumbbell-thruster band-squat zercher-squat smith-machine-squat smith-machine-front-squat squat-to-calf-raise wall-sit alternating-barbell-forward-lunges forward-lunge dumbbell-alternating-forward-lunge dumbbell-goblet-forward-lunge plate-forward-lunge barbell-reverse-lunge bodyweight-reverse-lunge bodyweight-alternating-reverse-lunges dumbbell-reverse-lunge dumbbell-goblet-reverse-lunge bodyweight-deficit-reverse-lunge dumbbell-goblet-alternating-curtsy-lunge kettlebell-alternating-curtsy-lunge walking-lunge barbell-walking-lunge dumbbell-walking-lunges kettlebell-walking-lunges walking-lunge-with-twist barbell-split-squat dumbbell-goblet-split-squat split-squat-isometric-hold front-foot-elevated-split-squat barbell-bulgarian-split-squat bulgarian-split-squat dumbbell-bulgarian-split-squat dumbbell-goblet-bulgarian-split-squat kettlebell-assisted-bulgarian-split-squat smith-machine-bulgarian-split-squat bodyweight-step-up dumbbell-step-up-low dumbbell-step-up-high step-up-with-knee-drive barbell-step-up-knee-drive barbell-front-rack-step-up-knee-drive pistol-squat assisted-pistol-squat single-leg-barbell-squat-low-box single-leg-step-down bodyweight-alternating-lateral-lunge dumbbell-lateral-lunge cossack-squat dumbbell-cossack-squat machine-leg-press machine-45-degree-single-leg-press machine-horizontal-leg-press single-leg-press calf-press machine-hack-squat reverse-hack-squat pendulum-squat-v-squat sissy-squat machine-goblet-sissy-squat machine-leg-extension machine-plate-loaded-leg-extension machine-single-leg-extension seated-leg-curl seated-single-leg-curl lying-leg-curl hamstring-curl dumbbell-leg-curl band-leg-curl cable-single-leg-laying-leg-curl nordic-hamstring-curl eccentric-nordic-assisted towel-slide-leg-curl dumbbell-curl barbell-deadlift barbell-rack-pull snatch-grip-deadlift deficit-deadlift sumo-deadlift barbell-romanian-deadlift barbell-stiff-leg-deadlifts hip-hinge-speed-romanian-deadlift deficit-barbell-romanian-deadlift smith-machine-sumo-romanian-deadlift dumbbell-stiff-leg-deadlift deficit-dumbbell-romanian-deadlift kettlebell-romanian-deadlift dumbbell-deadlift bodyweight-deadlift dumbbell-cross-body-romanian-deadlift kickstand-dumbbell-romanian-deadlift single-legged-romanian-deadlifts single-leg-dumbbell-romanian-deadlift single-leg-dumbbell-romanian-deadlift-deficit barbell-spinal-jefferson-curl bodyweight-spinal-jefferson-curl dumbbell-spinal-jefferson-curl kettlebell-spinal-jefferson-curl good-mornings dumbbell-good-morning band-good-morning band-romanian-deadlift hip-hinge-drill romanian-deadlift-hamstring-sweeps kettlebell-sumo-deadlift kettlebell-swing trap-bar-deadlift dumbbell-farmer-carry kettlebell-farmers-carry trap-bar-carry dumbbell-suitcase-carry kettlebell-suitcase-carry cable-pull-through band-pull-through lever-romanian-deadlift-plate-loaded glute-bridge barbell-glute-bridge band-glute-bridge frog-pump single-leg-glute-bridge barbell-hip-thrust b-stance-hip-thrust single-leg-hip-thrust dumbbell-single-leg-hip-thrust kettlebell-hip-thrust dumbbell-heels-elevated-hip-thrust dumbbell-figure-four-heels-elevated-hip-thrust dumbbell-feet-elevated-glute-bridge machine-hip-thrust single-leg-slider-leg-curl stability-ball-leg-curl machine-45-degree-back-extension back-extension b-stance-back-extension dumbbell-back-extension machine-back-extension reverse-hyperextension roman-chair-45-degree-side-bend supermans dumbbell-superman banded-clamshell bodyweight-hip-abduction band-hip-abduction cable-hip-abduction standing-cable-hip-abduction cable-kickback cable-bench-straight-leg-kickback glute-kickback-machine fire-hydrants quadruped-bent-knee-hip-extension hip-circles machine-hip-abduction machine-hip-adduction slider-adductor-slide banded-monster-walk kettlebell-calf-raise single-leg-standing-calf-raise dumbbell-single-leg-calf-raise eccentric-calf-lowers standing-calf-raise-machine standing-calf-raise-machine-shrug smith-machine-calf-raise bent-knee-soleus-raise bodyweight-donkey-calf-raise machine-seated-calf-raise seated-calf-raise tibialis-raise dumbbell-tibialis-raise banded-eccentric-tibialis-raise barbell-bench-press wide-grip-barbell-bench-press barbell-close-grip-bench-press reverse-grip-barbell-bench-press barbell-incline-bench-press barbell-high-incline-bench-press decline-barbell-bench-press smith-machine-bench-press smith-machine-close-grip-bench-press smith-machine-incline-bench-press smith-machine-decline-bench-press jm-press barbell-floor-press dumbbell-bench-press dumbbell-incline-bench-press dumbbell-decline-bench-press neutral-grip-dumbbell-bench-press dumbbell-neutral-high-incline-bench-press floor-press dumbbell-single-arm-chest-press kettlebell-bench-press kettlebell-incline-bench-press kettlebell-floor-press dumbbell-chest-fly dumbbell-incline-chest-fly dumbbell-decline-chest-fly incline-dumbbell-fly-with-twist cable-bench-chest-fly cable-bench-press cable-incline-bench-press cable-decline-bench-press barbell-pullover dumbbell-pullover front-raise-and-pullover band-pullover barbell-skullcrusher ez-bar-skullcrusher dumbbell-skullcrusher dumbbell-decline-skullcrusher tate-press push-up wide-push-up bodyweight-knee-push-ups diamond-push-ups incline-push-up bodyweight-elevated-push-up close-grip-incline-push-up wide-incline-push-up decline-push-up stability-ball-feet-elevated-push-up dumbbell-close-grip-push-up plyometric-kettlebell-push-up reverse-grip-incline-push-up archer-push-up push-up-plus plyometric-push-up-test incline-push-up-depth-jump pike-push-up parallel-bar-dips parallel-bar-support-hold bench-dips machine-dips machine-chest-press incline-machine-chest-press decline-machine-chest-press lever-incline-single-arm-chest-press lever-lying-chest-press-plate-loaded machine-pec-fly reverse-pec-deck cable-pec-fly cable-high-to-low-fly cable-low-to-high-fly single-arm-cable-fly cable-chest-press cable-standing-single-arm-chest-press barbell-overhead-press seated-barbell-military-press z-press smith-machine-seated-overhead-press behind-the-neck-press bradford-press standing-dumbbell-overhead-press dumbbell-seated-overhead-press standing-neutral-grip-dumbbell-overhead-press single-arm-dumbbell-overhead-press dumbbell-single-arm-neutral-overhead-press standing-alternating-dumbbell-overhead-press two-arm-kettlebell-military-press kettlebell-seated-overhead-press single-arm-kettlebell-military-press-to-side arnold-press dumbbell-push-press kettlebell-push-press selectorized-overhead-press-machine machine-plate-loaded-front-military-press cable-overhead-press band-overhead-press dumbbell-lateral-raise dumbbell-seated-lateral-raises dumbbell-seated-full-lateral-raise band-lateral-raise band-single-arm-lateral-raise cable-low-single-arm-lateral-raise leaning-single-arm-dumbbell-lateral-raise leaning-cable-lateral-raise machine-lateral-raise lying-single-arm-lateral-raise dumbbell-lying-single-arm-rear-lateral-raise single-arm-incline-lateral-raise dumbbell-front-raise barbell-front-raise kettlebell-front-raise plate-front-raise lateral-raise-to-front-raise cable-front-raise dumbbell-incline-front-raise dumbbell-laying-reverse-fly dumbbell-rear-delt-fly dumbbell-seated-rear-delt-fly cable-crossover-rear-delt-fly prone-y-t-raises anti-gravity-press barbell-upright-row ez-bar-upright-row dumbbell-upright-row dumbbell-single-arm-upright-row cable-upright-row cable-rope-upright-row cuban-press barbell-shrug dumbbell-shrug kettlebell-shrug trap-bar-shrug smith-machine-standing-shrugs dumbbell-seated-shrug band-shrug barbell-behind-the-back-30-degree-shrug cable-30-degree-shrug band-external-rotation cable-external-rotation band-internal-rotation-endurance-test dumbbell-halo kettlebell-halo landmine-press single-arm-landmine-press overhead-hold-with-load smith-machine-single-arm-shoulder-press-seated-side-on broomstick-pass-throughs band-shoulder-dislocates arm-circles-front-back plate-pinch barbell-curl close-grip-barbell-curl wide-grip-barbell-curl reverse-grip-barbell-curl ez-bar-curl barbell-drag-curl dumbbell-hammer-curl seated-dumbbell-curl alternating-hammer-curl cross-body-hammer-curl dumbbell-standing-single-arm-curl dumbbell-standing-single-arm-hammer-curl zottman-curl kettlebell-curl kettlebell-goblet-curl backpack-curls band-curl cable-bar-curl cable-bar-reverse-grip-curl cable-rope-hammer-curl bayesian-curl dumbbell-incline-curl dumbbell-incline-hammer-curl spider-curl dumbbell-concentration-curl ez-bar-preacher-curl ez-bar-reverse-preacher-curl dumbbell-preacher-curl dumbbell-hammer-preacher-curl machine-preacher-curl dumbbell-single-arm-incline-bench-preacher-curl towel-isometric-curls cable-bar-pushdown reverse-grip-tricep-pushdown cable-rope-pushdown machine-cable-v-bar-push-downs cable-single-arm-rope-pushdown cross-body-cable-tricep-extension cable-rope-overhead-tricep-extension cable-overhead-straight-bar-extensions cable-overhead-tricep-press single-arm-overhead-cable-extension single-arm-tricep-extension dumbbell-seated-overhead-tricep-extension dumbbell-tricep-kickback band-tricep-kickbacks cable-tricep-kickback machine-tricep-extension barbell-wrist-curl dumbbell-wrist-curl dumbbell-wrist-extension loaded-wrist-flexor-eccentric loaded-wrist-extensor-eccentric cable-wrist-curl controlled-forearm-pronation-supination wrist-roller barbell-bent-over-row barbell-bent-over-row-overhand underhand-barbell-row yates-row barbell-rear-delt-row smith-machine-bent-over-row pendlay-row dumbbell-row-bilateral kettlebell-row backpack-row band-row kettlebell-gorilla-row dumbbell-single-arm-row kettlebell-single-arm-row dumbbell-row-unilateral kettlebell-row-single single-arm-landmine-row meadows-row landmine-t-bar-rows chest-supported-dumbbell-row dumbbell-incline-row-elbows-in chest-supported-t-bar-row machine-plate-loaded-t-bar-row seal-row lying-cambered-barbell-row inverted-row towel-doorframe-row kettlebell-renegade-rows machine-seated-cable-row wide-grip-seated-cable-row straight-bar-bench-mid-row cable-supinating-row cable-seated-single-arm-row cable-single-arm-underhand-grip-row cable-row-bar-standing-row cable-single-arm-neutral-grip-row cable-single-arm-rear-delt-row cable-single-arm-high-row-bench-supported hammer-strength-high-row hammer-strength-single-arm-high-row hammer-strength-iso-lateral-row hammer-strength-single-arm-iso-lateral-row machine-neutral-row machine-underhand-row cable-rope-face-pulls cable-bar-face-pull cable-rope-kneeling-face-pull cable-seated-rope-face-pull band-high-face-pull pull-ups wide-grip-pull-up chin-ups neutral-grip-pull-up weighted-pull-ups band-assisted-pull-up foot-assisted-pull-up machine-assisted-pull-up l-sit-pull-up dead-hang scapular-pull-up towel-hang muscle-up lat-pulldown wide-grip-lat-pulldown narrow-pulldown neutral-grip-lat-pulldown single-arm-lat-pulldown band-seated-pulldown band-kneeling-pulldown machine-pulldown lever-lateral-wide-pulldown machine-lat-pullover straight-arm-lat-pulldown cable-rope-pullover crunches sit-up dumbbell-situp press-sit-up v-up hollow-body-hold lying-straight-leg-raise reverse-crunch bicycle-crunches dead-bug dead-bug-weighted dumbbell-russian-twist bodyweight-russian-twist decline-crunch decline-sit-up dumbbell-decline-crunch-behind-head bench-dragon-flag kneeling-cable-crunch machine-crunch selectorized-torso-rotation-machine front-plank-on-elbows rkc-plank body-saw hand-plank mountain-climber bird-dog bear-crawl elbow-side-plank dumbbell-side-plank side-plank-lateral-raise copenhagen-plank hanging-knee-raises hanging-leg-raise toes-to-bar dip-bar-knee-raise weighted-parallel-bar-straight-leg-raise l-sit-hold-parallel-bars captains-chair-knee-raise cable-wood-chopper standing-high-to-low-cable-chop cable-standing-low-to-high-wood-chopper band-wood-chopper pallof-press cable-pallof-press dumbbell-side-bend cable-side-bend power-clean-no-overhead-press hang-power-clean hang-clean barbell-clean-and-press barbell-clean-and-jerk push-jerk split-jerk barbell-snatch barbell-power-snatch hang-snatch barbell-muscle-snatch snatch-pull snatch-grip-high-pull single-arm-dumbbell-snatch dumbbell-single-arm-clean-and-press double-kettlebell-clean-and-press burpee squat-thrusts devil-press man-maker dumbbell-turkish-get-up kettlebell-turkish-get-up dumbbell-windmill kettlebell-windmill wall-ball medicine-ball-throw vertical-jump jump-squats pogo-hops tuck-jump snap-down-landing jumping-jack jump-rope box-jump broad-jump single-leg-hop timed-side-hop-test skater-bound 2-to-1-landing suspension-row suspension-biceps-curl suspension-reverse-biceps-curl suspension-face-pull suspension-y-raise suspension-t-fly suspension-i-raise suspension-w-fly suspension-shoulder-scarecrow suspension-single-arm-row suspension-single-arm-biceps-curl suspension-power-pull suspension-inverted-row suspension-inverted-biceps-curl suspension-squat suspension-squat-row suspension-assisted-hip-hinge suspension-assisted-jump-squat suspension-assisted-lateral-lunge suspension-assisted-reverse-lunge suspension-assisted-single-leg-squat suspension-assisted-single-leg-hinge suspension-crossing-balance-lunge suspension-resisted-rotation suspension-chest-press suspension-chest-fly suspension-split-fly suspension-single-leg-chest-press suspension-clock-press suspension-standing-triceps-extension suspension-kneeling-triceps-extension suspension-kneeling-rollout suspension-single-arm-chest-press suspension-chest-stretch suspension-high-plank suspension-feet-elevated-push-up suspension-knee-tuck suspension-pike suspension-atomic-push-up suspension-mountain-climber suspension-body-saw suspension-inverted-shoulder-press suspension-hamstring-curl suspension-hip-press suspension-hamstring-stretch suspension-lunge suspension-sprinter-start suspension-half-kneeling-hip-flexor-stretch suspension-side-plank suspension-burpee 90-90-hip-switches pilates-mermaid knee-flexion-extension-range-of-motion supine-overhead-shoulder-flexion-test abdominals-stretch-variation-four thomas-test-hip-extension thoracic-extension-over-foam-roller open-book-rotation cat-camel quadruped-thoracic-rotation frog-rock-backs prone-press-up-spinal-extension abdominals-stretch-variation-one abdominals-stretch-variation-three abdominals-stretch-variation-two half-kneeling-hip-flexor-rock banded-ankle-dorsiflexion-mobilization knee-to-wall-ankle-dorsiflexion-test adductor-groin-stretch leg-swings-front-to-back single-leg-balance single-leg-balance-reach walking-knee-hugs standing-wall-shoulder-opening-stretch spiderman-stretch worlds-greatest-stretch seated-ankle-circles seated-chin-tuck-neck-retraction seated-lateral-neck-flexion-hold seated-pelvic-tilt-anterior-posterior seated-shoulder-rolls-scapular-retraction seated-thoracic-extension-chest-opener seated-wrist-extensor-stretch seated-wrist-flexor-stretch seated-hip-rotation-range-test neck-curl neck-extension heel-and-toe-walks treadmill-run incline-treadmill-walk long-run tempo-run running-intervals running-cooldown hill-climb-repeats trail-run high-knees-running bounds hiking single-leg-bound lunge-sprint indoor-cycling-spin-bike steady-state-ride upright-stationary-bike cycling-warmup cycling-cooldown cycling-intervals cycling-sprint assault-bike elliptical arc-trainer stair-climber versaclimber steady-state-rowing-machine rowing-intervals rowing-sprint ski-erg battle-ropes sled-push-pull sled-pull shadow-boxing freestyle-swim swim-sprint-intervals swim-pull-drill swim-kick-drill backstroke-swim breaststroke-swim butterfly-swim`;

/** One way of saying each word, so "Biceps Curls" and "bicep curl" are the same. */
const clipWords = text => {
  let s = ' ' + String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ') + ' ';
  for (const [r, to] of [[/ (db|dumbell|dumbbells) /g, ' dumbbell '], [/ (bb|barbells) /g, ' barbell '], [/ (kb|kettlebells) /g, ' kettlebell '], [/ smith( machine)? /g, ' smith '], [/ (pull ?downs?) /g, ' pulldown '], [/ (push ?downs?) /g, ' pushdown '], [/ (push ?ups?) /g, ' pushup '], [/ (pull ?ups?) /g, ' pullup '], [/ (chin ?ups?) /g, ' chinup '], [/ (sit ?ups?) /g, ' situp '], [/ (step ?ups?) /g, ' stepup '], [/ (flye?s|flies) /g, ' fly '], [/ (triceps?) pushdown /g, ' pushdown '], [/ (triceps?) /g, ' tricep '], [/ (biceps?) /g, ' '], [/ (lever|selectorized|plate loaded|hammer strength) /g, ' machine '], [/ skull ?crushers? /g, ' skullcrusher '], [/ back squat /g, ' squat '], [/ (hamstring|ham) curls? /g, ' leg curl '], [/ (hex|trap) bar /g, ' barbell trap '], [/ pec deck /g, ' machine pec fly '], [/ shoulder press /g, ' overhead press '], [/ military press /g, ' overhead press '], [/ (rope|v bar) /g, ' '], [/ neutral grip /g, ' neutral '], [/ close grip /g, ' close '], [/ wide grip /g, ' wide '], [/ (the|a|on|with|and|of|cable machine) /g, m => (m.includes('cable') ? ' cable ' : ' ')]]) s = s.replace(r, to).replace(r, to);
  return [...new Set(s.trim().split(' ').filter(Boolean).map(w => (w.length > 3 && /[^s]s$/.test(w) && !/press$/.test(w) ? w.slice(0, -1) : w)))];
};
const CLIP_GEAR = ['barbell', 'dumbbell', 'kettlebell', 'cable', 'machine', 'smith', 'band', 'suspension', 'landmine', 'bodyweight'];
// what the movement is called: the two names must share these
const CLIP_DOES = ['press', 'curl', 'row', 'raise', 'squat', 'deadlift', 'lunge', 'fly', 'extension', 'pushdown', 'pulldown', 'pushup', 'pullup', 'chinup', 'situp', 'stepup', 'shrug', 'crunch', 'plank', 'thrust', 'bridge', 'dip', 'pullover', 'skullcrusher', 'kickback', 'swing', 'clean', 'snatch', 'carry', 'walk', 'twist', 'chop', 'abduction', 'adduction', 'hang', 'jump', 'run', 'stretch', 'pull', 'hyperextension', 'morning'];
// words that change the movement: one side having one the other lacks rules it out
const CLIP_CHANGES = ['incline', 'decline', 'seated', 'standing', 'lying', 'single', 'reverse', 'front', 'rear', 'lateral', 'overhead', 'upright', 'sumo', 'romanian', 'hammer', 'preacher', 'concentration', 'bulgarian', 'hack', 'goblet', 'split', 'side', 'hanging', 'kneeling', 'floor', 'pendlay', 'arnold', 'nordic', 'calf', 'leg', 'wrist', 'glute', 'hip', 'face', 'straight', 'wide', 'close', 'alternating', 'high', 'low', 'sissy', 'zercher', 'pistol', 'cossack', 'trap', 'rack', 'inverted', 'pallof', 'russian', 'bicycle', 'copenhagen', 'turkish', 'behind', 'deficit', 'pause', 'box', 'curtsy', 'jefferson', 'spider', 'zottman', 'meadows', 'seal', 'yates', 'renegade', 'gorilla', 'landmine', 'z', 'banded', 'tempo', 'isometric', 'eccentric', 'drill', 'assisted', 'weighted'];
/* Imported movements that don't pass our joint limits (test/limits.js) or a coach's rules (test/form.js) on both bodies: the movements in
   core/moves.js are used for those. Written by tools/motion/fit.js. */
const CLIP_SKIP = new Set(`bodyweight-squat barbell-thruster bodyweight-squat-to-stand barbell-bulgarian-split-squat bulgarian-split-squat dumbbell-bulgarian-split-squat dumbbell-goblet-bulgarian-split-squat kettlebell-assisted-bulgarian-split-squat smith-machine-bulgarian-split-squat bodyweight-step-up dumbbell-step-up-low dumbbell-step-up-high step-up-with-knee-drive barbell-step-up-knee-drive barbell-front-rack-step-up-knee-drive cossack-squat dumbbell-cossack-squat machine-horizontal-leg-press single-leg-press calf-press pendulum-squat-v-squat sissy-squat seated-leg-curl lying-leg-curl band-leg-curl cable-single-leg-laying-leg-curl eccentric-nordic-assisted towel-slide-leg-curl dumbbell-curl snatch-grip-deadlift deficit-deadlift barbell-stiff-leg-deadlifts dumbbell-stiff-leg-deadlift romanian-deadlift-hamstring-sweeps kettlebell-swing glute-bridge barbell-glute-bridge band-glute-bridge frog-pump single-leg-glute-bridge barbell-hip-thrust dumbbell-feet-elevated-glute-bridge machine-hip-thrust single-leg-slider-leg-curl stability-ball-leg-curl machine-45-degree-back-extension b-stance-back-extension dumbbell-back-extension reverse-hyperextension supermans dumbbell-superman banded-clamshell bodyweight-hip-abduction fire-hydrants dumbbell-single-leg-calf-raise banded-eccentric-tibialis-raise barbell-incline-bench-press decline-barbell-bench-press barbell-floor-press dumbbell-neutral-high-incline-bench-press floor-press kettlebell-floor-press band-pullover bench-dips machine-chest-press incline-machine-chest-press decline-machine-chest-press seated-barbell-military-press behind-the-neck-press standing-alternating-dumbbell-overhead-press single-arm-dumbbell-overhead-press arnold-press dumbbell-push-press machine-plate-loaded-front-military-press cable-low-single-arm-lateral-raise machine-lateral-raise dumbbell-seated-rear-delt-fly anti-gravity-press cuban-press broomstick-pass-throughs band-shoulder-dislocates dumbbell-hammer-curl alternating-hammer-curl cross-body-hammer-curl zottman-curl cable-bar-curl dumbbell-incline-curl dumbbell-concentration-curl machine-preacher-curl cable-rope-overhead-tricep-extension cable-overhead-straight-bar-extensions dumbbell-seated-overhead-tricep-extension barbell-bent-over-row pendlay-row kettlebell-gorilla-row dumbbell-single-arm-row landmine-t-bar-rows wide-grip-seated-cable-row machine-neutral-row chin-ups foot-assisted-pull-up muscle-up narrow-pulldown band-kneeling-pulldown crunches press-sit-up v-up hollow-body-hold lying-straight-leg-raise reverse-crunch bicycle-crunches dead-bug dead-bug-weighted dumbbell-russian-twist bodyweight-russian-twist decline-crunch decline-sit-up dumbbell-decline-crunch-behind-head bench-dragon-flag machine-crunch mountain-climber bird-dog hanging-leg-raise toes-to-bar weighted-parallel-bar-straight-leg-raise standing-high-to-low-cable-chop cable-standing-low-to-high-wood-chopper band-wood-chopper power-clean-no-overhead-press hang-power-clean hang-clean barbell-clean-and-press barbell-clean-and-jerk split-jerk barbell-snatch barbell-power-snatch hang-snatch barbell-muscle-snatch snatch-pull snatch-grip-high-pull single-arm-dumbbell-snatch dumbbell-single-arm-clean-and-press double-kettlebell-clean-and-press burpee squat-thrusts devil-press man-maker dumbbell-turkish-get-up kettlebell-turkish-get-up dumbbell-windmill kettlebell-windmill vertical-jump tuck-jump snap-down-landing box-jump broad-jump 2-to-1-landing suspension-assisted-reverse-lunge suspension-knee-tuck suspension-atomic-push-up suspension-hamstring-curl suspension-hip-press suspension-hamstring-stretch suspension-lunge suspension-burpee pilates-mermaid knee-flexion-extension-range-of-motion supine-overhead-shoulder-flexion-test abdominals-stretch-variation-four thomas-test-hip-extension thoracic-extension-over-foam-roller open-book-rotation frog-rock-backs prone-press-up-spinal-extension abdominals-stretch-variation-one half-kneeling-hip-flexor-rock leg-swings-front-to-back single-leg-balance-reach walking-knee-hugs spiderman-stretch worlds-greatest-stretch running-intervals high-knees-running bounds indoor-cycling-spin-bike steady-state-ride cycling-intervals steady-state-rowing-machine rowing-intervals rowing-sprint shadow-boxing freestyle-swim swim-sprint-intervals swim-pull-drill backstroke-swim butterfly-swim`.split(' '));
/** Which limb works alone, by the exercise's name: 'arm', 'leg' or ''. */
function oneLimb(name) {
  const s = String(name || ''), m = s.match(/\b(?:single|one|1)[ -]?(arm|hand|leg)(?:ged|ed)?\b/i);
  return m ? (/leg/i.test(m[1]) ? 'leg' : 'arm') : /\bunilateral\b/i.test(s) ? (/\bleg|squat|calf|hip|glute|hamstring|quad|lunge|deadlift/i.test(s) ? 'leg' : 'arm') : '';
}
/** Said one way: "One-arm", "single handed" and "unilateral" all become "Single Arm". */
const plainSide = name => { const limb = oneLimb(name), s = String(name || ''); return limb ? s.replace(/\b((single|one|1)[ -]?(arm|hand|leg)(ged|ed)?|unilateral)\b/i, `Single ${limb === 'arm' ? 'Arm' : 'Leg'}`) : s; };
/* One-sided exercises whose usual name shares too few words with the movement's. Keys are the name's words, in order. Checked by eye. '' means none of them: ours is used. */
const CLIP_ONE = {'arm curl dumbbell single': 'dumbbell-standing-single-arm-curl', 'arm curl dumbbell hammer single': 'dumbbell-standing-single-arm-hammer-curl', 'arm curl dumbbell preacher single': 'dumbbell-single-arm-incline-bench-preacher-curl',
  'arm cable crossover single': 'single-arm-cable-fly', 'arm cable crossover fly single': 'single-arm-cable-fly', 'arm cable lateral raise single': 'leaning-cable-lateral-raise', 'arm cable chest press single': 'cable-standing-single-arm-chest-press',
  'arm machine row single': 'hammer-strength-single-arm-iso-lateral-row', 'arm machine row seated single': 'hammer-strength-single-arm-iso-lateral-row', 'arm cable row seated single v grip': 'cable-seated-single-arm-row', 'curl leg machine single': 'seated-single-leg-curl', 'bodyweight leg single squat': 'pistol-squat',
  'arm dumbbell extension single tricep': 'single-arm-tricep-extension', 'arm cable extension single tricep': 'cable-single-arm-rope-pushdown', 'arm extension machine single tricep': ''};
let clipIndex = null;
/** The imported movement for a name and equipment, or null. */
function clipFor(name, equipment) {
  if (Object.prototype.hasOwnProperty.call(CLIP_FOR, name)) return CLIP_SKIP.has(CLIP_FOR[name]) ? null : CLIP_FOR[name];
  if (!clipIndex) clipIndex = CLIP_IDS.split(' ').map(id => [id, clipWords(id)]);
  const gearIn = w => w.filter(x => CLIP_GEAR.includes(x)), gear = {Barbell: 'barbell', Dumbbell: 'dumbbell', Kettlebell: 'kettlebell', Cable: 'cable', Machine: 'machine', Bodyweight: 'bodyweight'}[equipment];
  const words = clipWords(plainSide(name)), want = gearIn(words).length ? gearIn(words) : gear ? [gear] : [], core = words.filter(w => !CLIP_GEAR.includes(w)), does = core.filter(w => CLIP_DOES.includes(w));
  const limb = oneLimb(name); if (limb) { const key = [...core, ...want].sort().join(' '), id = Object.keys(CLIP_ONE).find(k => k.split(' ').sort().join(' ') === key); if (id) return CLIP_SKIP.has(CLIP_ONE[id]) ? null : CLIP_ONE[id] || null; }
  if (!does.length || equipment === 'Cardio') return null;
  let best = null, score = 0;
  for (const [id, w] of clipIndex) {
    if (CLIP_SKIP.has(id) || oneLimb(id) !== limb && /arm|leg/.test(oneLimb(id) && limb)) continue; // one arm is not one leg
    const has = gearIn(w), mine = w.filter(x => !CLIP_GEAR.includes(x));
    if (!does.every(d => mine.includes(d)) || mine.some(d => CLIP_DOES.includes(d) && !does.includes(d))) continue;
    if (CLIP_CHANGES.some(c => mine.includes(c) !== core.includes(c))) continue;
    // the same equipment. An id that names none may be a plain barbell, cable or machine exercise, never a dumbbell or band one
    if (has.length ? !want.some(g => has.includes(g)) || (has.includes('smith') !== want.includes('smith')) : want.some(g => !['bodyweight', 'barbell', 'machine', 'cable'].includes(g))) continue;
    const both = mine.filter(x => core.includes(x)).length, s = both / (mine.length + core.length - both) + (has.length && want.includes(has[0]) ? 0.05 : 0);
    if (s > score) { score = s; best = id; }
  }
  return score >= 0.6 ? best : null;
}
if (typeof module !== 'undefined') module.exports = {CLIP_FOR, CLIP_IDS, CLIP_SKIP, clipFor, clipWords, oneLimb, plainSide, CLIP_ONE};
