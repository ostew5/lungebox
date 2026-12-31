# Lifts fitted to a body

A plan and mock-ups, not in the app: Oliver wants it once the muscle rig is ready (2026-12-31). The plan, with its sources: https://claude.ai/artifact/WZqCfVRfyhxQR8cf6d2SnH. The mock-ups: https://claude.ai/artifact/2o1YffgZYf4roTNnpZEpYv

- `lifts.js` six tape measurements to bone lengths (the same ones `art/physics/size.py` takes, in cm here and metres there), then where a squat, bench press and deadlift put the body.
- `check.js` how far the answers move with the body, and with a slip of the tape: `node art/form/check.js`
- `mock/` how the pictures were made. `shape.js` stretches the app's present figure to given bone lengths, patched into a copy of `ui/person.js` just before `out.bodies[k]` is set. `fig.js` draws a lift with it.

Not checked yet: the offsets from skin to joints fit the medians of ANSUR II, not single people, and no angle has been compared with a real lifter. The deadlift is the least certain.
