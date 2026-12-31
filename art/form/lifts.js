'use strict';
/* From a tape to a lift. Not in the app yet: it waits for the muscle rig (art/physics), whose size.py takes the same lengths.
   lengths(m): tape readings (cm, landmarks a person can find alone) to distances between joint middles (cm).
   squat, bench, deadlift: where the body has to be for the bar to stay over the middle of the foot. Side-on or front-on stick models: a starting point, not a rule.
   The offsets below come from the medians of ANSUR II (US Army, 2012), so they fit the middle person of each sex. How far single people stray from them is not checked yet. */
const RAD = Math.PI / 180, sin = d => Math.sin(d * RAD), cos = d => Math.cos(d * RAD), asin = x => Math.asin(Math.max(-1, Math.min(1, x))) / RAD;
// medians, cm: height, sitting height, seat to shoulder, floor to knee, back to knee, shoulder to elbow, elbow to fingertip, shoulder width
const MEDIAN = {m: {height: 175.5, sit: 91.8, sitShoulder: 60.3, knee: 55.3, backKnee: 61.7, upper: 36.3, fore: 48, width: 41.5, foot: 27.1}, f: {height: 162.6, sit: 85.7, sitShoulder: 56.4, knee: 51, backKnee: 58.9, upper: 33.4, fore: 43.8, width: 36.5, foot: 24.6}};
// kneeTop: knee joint to the top of the knee. ankle: ankle joint to the floor. seat: thigh joint to the wall plus knee joint to the front of the knee.
// stand: hip joint above (height less sitting height). shoulder: acromion to shoulder joint. half: half the width, less from the bone's edge to the joint.
const OFF = {m: {kneeTop: 6.2, ankle: 7.3, seat: 20.9, stand: 6.2, trunk: 10, upper: 6.9, fore: 0.54, half: 4.5}, f: {kneeTop: 4.5, ankle: 6.3, seat: 21, stand: 7.5, trunk: 10, upper: 6.4, fore: 0.548, half: 4.2}};
function lengths(m, sex) {
  const o = OFF[sex], shin = m.knee - o.kneeTop - o.ankle, a = m.backKnee - o.seat, b = m.height - m.sit + o.stand - (m.knee - o.kneeTop);
  return {thigh: (a + b) / 2, thighTwoWays: [a, b], apart: Math.abs(a - b), shin, trunk: m.sitShoulder - o.trunk, uarm: m.upper - o.upper, fore: m.fore * o.fore, grip: m.fore * o.fore + 7.5, half: m.width / 2 - o.half, ankleUp: o.ankle, mid: m.foot * 0.25 + 0.5, width: m.width};
}
/** Hips level with the knees, bar over mid-foot. shin: how far the shin tips forward (degrees). out: how far the thighs open to the side. heel: cm under the heels.
 *  bar 'high' sits on the traps, 'low' a few cm further down and back. Gives the trunk's lean from upright, and the joints from the side: x forward of the ankle, y up. */
function squat(L, {shin = 32, out = 28, heel = 0, bar = 'high', depth = 0} = {}) {
  const mid = L.mid, tip = shin + asin(heel / (L.mid * 2.6)), T = L.trunk + (bar === 'high' ? 4 : -3), back = bar === 'high' ? 5 : 8, ank = [0, L.ankleUp + heel];
  const kn = [L.shin * sin(tip), ank[1] + L.shin * cos(tip)], hip = [kn[0] - L.thigh * cos(out) * cos(depth), kn[1] - L.thigh * sin(depth)], R = Math.hypot(T, back), need = (mid - hip[0]) / R;
  if (need > 1) return {lean: 90, falls: true};
  const lean = asin(need) + Math.atan2(back, T) / RAD, neck = [hip[0] + L.trunk * sin(lean), hip[1] + L.trunk * cos(lean)];
  return {lean, ank, kn, hip, sh: neck, bar: [mid, hip[1] + T * cos(lean) + back * sin(lean)], shin: tip};
}
/** chest: the bar at the chest is about this far above the shoulder joint, set so the middle lifter moves the bar about 42 cm, as measured in PMC5968970.
 *  Bar on the chest, forearms upright from the front. tuck: angle of the upper arm out from the ribs. Gives the space between the hands' middles, and how far the bar goes. */
function bench(L, {tuck = 50, chest = 17, hands = null, drop = 14} = {}) {
  const across = L.uarm * cos(drop) * sin(tuck), w = hands === null ? 2 * (L.half + across) : hands, reach = L.uarm + L.grip, tilt = asin((w / 2 - L.half - across) / L.grip);
  return {hands: w, tilt, travel: Math.sqrt(Math.max(0, reach * reach - (w / 2 - L.half) ** 2)) - chest, narrow: 1.5 * L.width};
}
/** Bar at plate height over mid-foot, shins to the bar, arms straight down with the shoulders just in front of it. */
function deadlift(L, {plate = 22.5, front = 3, out = 12} = {}) {
  const bar = [L.mid, plate], sh = [bar[0] + front, bar[1] + Math.sqrt((L.uarm + L.grip) ** 2 - front * front - (L.half * 0.35) ** 2)]; let best = null;
  for (let tip = 5; tip < 40; tip += 0.25) {
    const kn = [L.shin * sin(tip), L.ankleUp + L.shin * cos(tip)], gap = bar[0] - 1.5 - 5 - (L.shin * sin(tip) * Math.min(1, (plate - L.ankleUp) / (L.shin * cos(tip)))); // the front of the shin is 5 cm ahead of the joints' line
    if (!best || Math.abs(gap) < best.gap) best = {gap: Math.abs(gap), kn, tip};
  }
  const {kn} = best, th = L.thigh * cos(out), d = Math.hypot(sh[0] - kn[0], sh[1] - kn[1]), x = (d * d + th * th - L.trunk * L.trunk) / (2 * d); if (Math.abs(x) > th) return null;
  const y = Math.sqrt(th * th - x * x), ux = [(sh[0] - kn[0]) / d, (sh[1] - kn[1]) / d], hip = [kn[0] + ux[0] * x - ux[1] * y, kn[1] + ux[1] * x + ux[0] * y];
  return {lean: Math.atan2(sh[0] - hip[0], sh[1] - hip[1]) / RAD, ank: [0, L.ankleUp], kn, hip, sh, bar};
}
if (typeof module !== 'undefined') module.exports = {MEDIAN, OFF, lengths, squat, bench, deadlift};
