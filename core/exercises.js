'use strict';
/* The exercise library. Names follow Hevy's style, "Bench Press (Barbell)", so imported history joins up.
   name | main muscle | equipment | kind | other muscles.   kind: w = weight and reps, b = bodyweight reps (extra weight optional), t = time, d = distance and time */
const LIBRARY = `Bench Press (Barbell)|Chest|Barbell|w|Triceps,Shoulders
Bench Press (Dumbbell)|Chest|Dumbbell|w|Triceps,Shoulders
Bench Press (Smith Machine)|Chest|Machine|w|Triceps,Shoulders
Bench Press - Close Grip (Barbell)|Triceps|Barbell|w|Chest,Shoulders
Incline Bench Press (Barbell)|Chest|Barbell|w|Shoulders,Triceps
Incline Bench Press (Dumbbell)|Chest|Dumbbell|w|Shoulders,Triceps
Incline Bench Press (Smith Machine)|Chest|Machine|w|Shoulders,Triceps
Decline Bench Press (Barbell)|Chest|Barbell|w|Triceps
Chest Press (Machine)|Chest|Machine|w|Triceps,Shoulders
Incline Chest Press (Machine)|Chest|Machine|w|Shoulders,Triceps
Decline Chest Press (Machine)|Chest|Machine|w|Triceps,Shoulders
Chest Fly (Dumbbell)|Chest|Dumbbell|w|
Chest Fly (Machine)|Chest|Machine|w|
Cable Fly Crossovers|Chest|Cable|w|
Low Cable Fly Crossovers|Chest|Cable|w|Shoulders
Push Up|Chest|Bodyweight|b|Triceps,Shoulders
Chest Dip|Chest|Bodyweight|b|Triceps,Shoulders
Pullover (Dumbbell)|Chest|Dumbbell|w|Lats
Pullover (Machine)|Lats|Machine|w|Chest
Overhead Press (Barbell)|Shoulders|Barbell|w|Triceps,Traps
Overhead Press (Dumbbell)|Shoulders|Dumbbell|w|Triceps
Seated Overhead Press (Barbell)|Shoulders|Barbell|w|Triceps,Traps
Shoulder Press (Dumbbell)|Shoulders|Dumbbell|w|Triceps
Shoulder Press (Machine Plates)|Shoulders|Machine|w|Triceps
Overhead Press (Smith Machine)|Shoulders|Machine|w|Triceps
Arnold Press (Dumbbell)|Shoulders|Dumbbell|w|Triceps
Push Press|Shoulders|Barbell|w|Triceps,Quads
Lateral Raise (Dumbbell)|Shoulders|Dumbbell|w|
Lateral Raise (Cable)|Shoulders|Cable|w|
Lateral Raise (Machine)|Shoulders|Machine|w|
Front Raise (Dumbbell)|Shoulders|Dumbbell|w|
Rear Delt Reverse Fly (Dumbbell)|Shoulders|Dumbbell|w|Upper back
Rear Delt Reverse Fly (Machine)|Shoulders|Machine|w|Upper back
Face Pull|Shoulders|Cable|w|Upper back
Upright Row (Barbell)|Shoulders|Barbell|w|Traps
Shrug (Barbell)|Traps|Barbell|w|
Shrug (Dumbbell)|Traps|Dumbbell|w|
Shrug (Machine)|Traps|Machine|w|
Shrug (Smith Machine)|Traps|Machine|w|
Pull Up|Lats|Bodyweight|b|Biceps,Upper back
Chin Up|Lats|Bodyweight|b|Biceps,Upper back
Pull Up (Assisted)|Lats|Machine|w|Biceps,Upper back
Lat Pulldown (Cable)|Lats|Cable|w|Biceps,Upper back
Lat Pulldown (Machine)|Lats|Machine|w|Biceps,Upper back
Lat Pulldown - Close Grip (Cable)|Lats|Cable|w|Biceps
Straight Arm Lat Pulldown (Cable)|Lats|Cable|w|
Bent Over Row (Barbell)|Upper back|Barbell|w|Lats,Biceps,Lower back
Bent Over Row (Dumbbell)|Upper back|Dumbbell|w|Lats,Biceps
Pendlay Row (Barbell)|Upper back|Barbell|w|Lats,Biceps
Dumbbell Row|Upper back|Dumbbell|w|Lats,Biceps
Seated Cable Row - V Grip (Cable)|Upper back|Cable|w|Lats,Biceps
Seated Cable Row - Bar Wide Grip|Upper back|Cable|w|Lats,Biceps
Seated Row (Machine)|Upper back|Machine|w|Lats,Biceps
High Row (Machine)|Lats|Machine|w|Upper back,Biceps
Chest Supported Incline Row (Dumbbell)|Upper back|Dumbbell|w|Lats,Biceps
T Bar Row|Upper back|Barbell|w|Lats,Biceps
T Bar Row (Machine)|Upper back|Machine|w|Lats,Biceps
Inverted Row|Upper back|Bodyweight|b|Biceps,Lats
Deadlift (Barbell)|Lower back|Barbell|w|Quads,Glutes,Hamstrings,Traps
Deadlift (Trap Bar)|Glutes|Barbell|w|Quads,Hamstrings,Lower back
Sumo Deadlift (Barbell)|Glutes|Barbell|w|Quads,Hamstrings,Lower back
Rack Pull (Barbell)|Lower back|Barbell|w|Traps,Glutes
Back Extension (Hyperextension)|Lower back|Bodyweight|b|Glutes,Hamstrings
Back Extension (Machine)|Lower back|Machine|w|Glutes
Good Morning (Barbell)|Hamstrings|Barbell|w|Lower back,Glutes
Bicep Curl (Barbell)|Biceps|Barbell|w|Forearms
Bicep Curl (Dumbbell)|Biceps|Dumbbell|w|Forearms
Bicep Curl (Cable)|Biceps|Cable|w|Forearms
Bicep Curl (Machine)|Biceps|Machine|w|
EZ Bar Biceps Curl|Biceps|Barbell|w|Forearms
Hammer Curl (Dumbbell)|Biceps|Dumbbell|w|Forearms
Hammer Curl (Cable)|Biceps|Cable|w|Forearms
Preacher Curl (Barbell)|Biceps|Barbell|w|
Preacher Curl (Dumbbell)|Biceps|Dumbbell|w|
Preacher Curl (Machine)|Biceps|Machine|w|
Seated Incline Curl (Dumbbell)|Biceps|Dumbbell|w|
Concentration Curl|Biceps|Dumbbell|w|
Reverse Curl (Barbell)|Forearms|Barbell|w|Biceps
Seated Wrist Curl (Barbell)|Forearms|Barbell|w|
Farmers Walk|Forearms|Dumbbell|w|Traps,Core
Triceps Pushdown|Triceps|Cable|w|
Triceps Rope Pushdown|Triceps|Cable|w|
Triceps Extension (Cable)|Triceps|Cable|w|
Triceps Extension (Dumbbell)|Triceps|Dumbbell|w|
Triceps Extension (Machine)|Triceps|Machine|w|
Overhead Triceps Extension (Cable)|Triceps|Cable|w|
Skullcrusher (Barbell)|Triceps|Barbell|w|
Skullcrusher (Dumbbell)|Triceps|Dumbbell|w|
Triceps Dip|Triceps|Bodyweight|b|Chest,Shoulders
Triceps Dip (Assisted)|Triceps|Machine|w|Chest,Shoulders
Seated Dip Machine|Triceps|Machine|w|Chest
Bench Dip|Triceps|Bodyweight|b|Chest
Triceps Kickback (Dumbbell)|Triceps|Dumbbell|w|
Squat (Barbell)|Quads|Barbell|w|Glutes,Adductors,Lower back
Front Squat|Quads|Barbell|w|Glutes,Core
Squat (Smith Machine)|Quads|Machine|w|Glutes
Goblet Squat|Quads|Dumbbell|w|Glutes
Hack Squat (Machine)|Quads|Machine|w|Glutes
Pendulum Squat (Machine)|Quads|Machine|w|Glutes
Belt Squat (Machine)|Quads|Machine|w|Glutes
Squat (Bodyweight)|Quads|Bodyweight|b|Glutes
Leg Press (Machine)|Quads|Machine|w|Glutes
Leg Extension (Machine)|Quads|Machine|w|
Bulgarian Split Squat|Quads|Dumbbell|w|Glutes
Lunge (Dumbbell)|Quads|Dumbbell|w|Glutes,Hamstrings
Walking Lunge (Dumbbell)|Quads|Dumbbell|w|Glutes,Hamstrings
Reverse Lunge (Dumbbell)|Quads|Dumbbell|w|Glutes
Step Up|Quads|Dumbbell|w|Glutes
Sissy Squat|Quads|Bodyweight|b|
Romanian Deadlift (Barbell)|Hamstrings|Barbell|w|Glutes,Lower back
Romanian Deadlift (Dumbbell)|Hamstrings|Dumbbell|w|Glutes,Lower back
Straight Leg Deadlift|Hamstrings|Barbell|w|Glutes,Lower back
Single Leg Romanian Deadlift (Dumbbell)|Hamstrings|Dumbbell|w|Glutes
Lying Leg Curl (Machine)|Hamstrings|Machine|w|
Seated Leg Curl (Machine)|Hamstrings|Machine|w|
Nordic Hamstrings Curls|Hamstrings|Bodyweight|b|
Hip Thrust (Barbell)|Glutes|Barbell|w|Hamstrings,Quads
Hip Thrust (Machine)|Glutes|Machine|w|Hamstrings
Glute Bridge|Glutes|Bodyweight|b|Hamstrings
Glute Kickback (Machine)|Glutes|Machine|w|
Cable Pull Through|Glutes|Cable|w|Hamstrings
Hip Abduction (Machine)|Glutes|Machine|w|
Hip Adduction (Machine)|Adductors|Machine|w|Glutes
Kettlebell Swing|Glutes|Kettlebell|w|Hamstrings,Lower back
Standing Calf Raise (Machine)|Calves|Machine|w|
Standing Calf Raise (Smith Machine)|Calves|Machine|w|
Standing Calf Raise (Dumbbell)|Calves|Dumbbell|w|
Seated Calf Raise|Calves|Machine|w|
Calf Press (Machine)|Calves|Machine|w|
Crunch|Core|Bodyweight|b|
Cable Crunch|Core|Cable|w|
Crunch (Machine)|Core|Machine|w|
Torso Rotation (Machine)|Core|Machine|w|
Decline Crunch|Core|Bodyweight|b|
Hanging Leg Raise|Core|Bodyweight|b|
Hanging Knee Raise|Core|Bodyweight|b|
Leg Raise Parallel Bars|Core|Bodyweight|b|
Ab Wheel|Core|Bodyweight|b|
Russian Twist (Weighted)|Core|Dumbbell|w|
Cable Core Palloff Press|Core|Cable|w|
Bicycle Crunch|Core|Bodyweight|b|
Plank|Core|Bodyweight|t|
Side Plank|Core|Bodyweight|t|
Dead Hang|Forearms|Bodyweight|t|Lats
Wall Sit|Quads|Bodyweight|t|
Clean and Jerk (Barbell)|Full body|Barbell|w|
Power Clean|Full body|Barbell|w|
Snatch (Barbell)|Full body|Barbell|w|
Thruster (Barbell)|Full body|Barbell|w|
Burpee|Full body|Bodyweight|b|
Turkish Get Up|Full body|Kettlebell|w|
Running|Cardio|None|d|
Treadmill|Cardio|Machine|d|
Walking|Cardio|None|d|
Cycling|Cardio|Machine|d|
Rowing Machine|Cardio|Machine|d|
Elliptical Trainer|Cardio|Machine|d|
Swimming|Cardio|None|d|
Stair Machine|Cardio|Machine|t|
Jump Rope|Cardio|Other|t|
Stretching|Other|None|t|
Warm Up|Other|None|t|`.split('\n').map(l => { const [name, muscle, equip, kind, more] = l.split('|'); return {name, muscle, equip, kind, more: more ? more.split(',') : []}; });
const MUSCLES = ['Chest', 'Shoulders', 'Triceps', 'Lats', 'Upper back', 'Traps', 'Biceps', 'Forearms', 'Quads', 'Hamstrings', 'Glutes', 'Adductors', 'Calves', 'Lower back', 'Core', 'Full body', 'Cardio', 'Other'];
const EQUIPMENT = ['Barbell', 'Dumbbell', 'Machine', 'Cable', 'Bodyweight', 'Kettlebell', 'Other', 'None'];
const KINDS = {w: 'Weight and reps', b: 'Bodyweight reps', t: 'Time', d: 'Distance and time'};

if (typeof module !== 'undefined') module.exports = {LIBRARY, MUSCLES, EQUIPMENT, KINDS};
