"""Copies solvePose and the movements the demo plays out of the app's core/moves.js, so the demo runs on its own."""
import re, os, subprocess, json; R = os.path.dirname(os.path.abspath(__file__)); s = open('/home/claude/forkcast/core/moves.js').read()
want = ['curl', 'squat', 'bench_press', 'pulldown', 'overhead_press', 'deadlift']
line = lambda k: re.search(r'^  %s: \{.*$' % k, s, re.M).group(0)
fn = lambda a, b: s[s.index(a):s.index(b, s.index(a))]
out = "'use strict';\n/* A few movements and the pose solver, copied from the app's core/moves.js for the demo. The app itself does not need this file. */\n" + fn('const LIMB', '\nconst MOVES') + '\nconst GRIPS = {normal: 0, narrow: -0.12, wide: 0.14};\nconst MOVES = {\n' + '\n'.join(line(k) for k in want) + '\n};\n' + fn('// ---- small vectors', '/** Checks a description') + '/** Every joint' + fn(' at t, 0 to 1. */', '\n}\n') + '\n}\n'
out = re.sub(r'const (LIMB|POSE_|DOWN|MOVES|GRIPS|VEC)', r'const \1', out); open(R + '/../poses.js', 'w').write(out)
