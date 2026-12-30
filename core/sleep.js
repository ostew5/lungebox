'use strict';
/* Sleep, worked out after the fact so nothing runs overnight. The phone already keeps a log of when its screen was on, and the app reads that log when
   it's opened: the long quiet stretch over the night is when you slept. A watch or ring that shares sleep with the phone's health app wins over that, and what you type wins over both.
   Telling sleep from screen use alone was 24 minutes a night out for students and 53 for working mothers (2019, PMC6547769, 14 people).
   sleep.json = {nights: {'2026-12-28': {h, from, to, woke, by: 'phone' | 'health' | 'you'}}, skip: {}, at}. A night belongs to the day you wake up. h is hours asleep; from and to are missing on nights typed as hours only. */
const MINUTE = 60000;
// CHOICE: judgement, not measurement.
const NIGHT = {opens: 18, closes: 15, shortest: 3 * HOUR, longest: 13 * HOUR, solid: 2.5 * HOUR, piece: 45 * MINUTE, awake: 30 * MINUTE, glance: 5 * MINUTE, bed: 22 * 60, wake: 7 * 60, early: 5.5 * 60};

/** Stretches the phone was really in use. A locked screen lighting up for a message isn't, unless it stays on. events: [[time, 'on' | 'off' | 'lock' | 'unlock' | 'up' | 'down']], oldest first. */
function screenUses(events, now) {
  const out = []; let on = null, locked = false, used = false, last = null;
  const close = t => { if (on !== null && (used || t - on >= NIGHT.glance)) out.push([on, t]); on = null; };
  for (const [t, what] of events) {
    if (what === 'on') { if (on === null) { on = t; used = !locked; } }
    else if (what === 'unlock') { locked = false; used = true; }
    else if (what === 'lock') locked = true;
    else if (what === 'off' || what === 'down') close(t);
    else if (what === 'up') close(last === null ? t : last); // it died with the screen on
    last = t;
  }
  close(now);
  return out;
}
/** Minutes since midnight at the start of day k, so 11 pm the night before is -60. */
const minuteOf = (k, t) => (t - keyDate(k).getTime()) / MINUTE;
const middle = l => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)];
/** When this person usually goes to bed and wakes, or null until there are five nights to go by. */
function usualNight(nights, k) {
  const l = Object.keys(nights).filter(x => x < k && x >= shift(k, -21) && nights[x].from).sort().slice(-14).map(x => [minuteOf(x, nights[x].from), minuteOf(x, nights[x].to)]);
  return l.length < 5 ? null : {bed: middle(l.map(x => x[0])), wake: middle(l.map(x => x[1]))};
}
/** The night before day k, or null if the phone's log doesn't show one. */
function nightFrom(k, uses, usual) {
  const at = h => { const d = keyDate(k); d.setHours(h); return d.getTime(); }, lo = at(NIGHT.opens - 24), hi = at(NIGHT.closes), m = t => minuteOf(k, t);
  // Only gaps with use on both sides: otherwise the log just starts or stops there.
  const gaps = uses.slice(1).map((u, i) => [uses[i][1], u[0]]).filter(([a, b]) => a >= lo && b <= hi && b - a >= NIGHT.piece);
  const wake = usual ? usual.wake : NIGHT.wake, bed = usual ? usual.bed - 30 : NIGHT.bed - 24 * 60, long = g => g[1] - g[0];
  // A phone left in a locker all morning is quiet too, so the night has to start before you'd normally be up.
  const main = gaps.filter(g => m(g[0]) < wake).reduce((x, g) => (!x || long(g) > long(x) ? g : x), null);
  if (!main || long(main) < NIGHT.solid) return null; // no solid stretch, so more likely a night awake
  const pieces = [main], first = gaps.indexOf(main);
  // Up for a moment in the night, then back to sleep. Not an evening away from the phone, or breakfast.
  for (let i = first - 1; i >= 0 && pieces[0][0] - gaps[i][1] <= NIGHT.awake && m(gaps[i][0]) >= bed; i--) pieces.unshift(gaps[i]);
  for (let i = first + 1; i < gaps.length && gaps[i][0] - pieces[pieces.length - 1][1] <= NIGHT.awake && m(gaps[i][0]) < (usual ? usual.wake - 60 : NIGHT.early); i++) pieces.push(gaps[i]);
  const asleep = pieces.reduce((s, p) => s + long(p), 0);
  if (asleep < NIGHT.shortest || asleep > NIGHT.longest) return null;
  return {h: Math.round(asleep / HOUR * 100) / 100, from: pieces[0][0], to: pieces[pieces.length - 1][1], woke: pieces.length - 1, by: 'phone'};
}
/** Nights from a watch or ring. sessions: [{start, end, awake (ms), app}]. Two apps can report the same night, so only the fuller one counts. */
function nightsFromHealth(sessions) {
  const by = {};
  for (const s of sessions) {
    if (!(s.end > s.start) || s.end - s.start > 24 * HOUR) continue;
    const d = new Date(s.end), k = d.getHours() >= NIGHT.opens ? shift(dayKey(d), 1) : dayKey(d), apps = by[k] = by[k] || {};
    (apps[s.app] = apps[s.app] || []).push(s);
  }
  const out = {};
  for (const [k, apps] of Object.entries(by)) for (const l of Object.values(apps)) {
    l.sort((a, b) => a.start - b.start);
    let ms = 0, end = 0; // pieces of one night can overlap
    for (const s of l) { ms += Math.max(0, s.end - Math.max(s.start, end) - (s.start >= end ? s.awake || 0 : 0)); end = Math.max(end, s.end); }
    const h = Math.round(ms / HOUR * 100) / 100;
    if (ms >= NIGHT.shortest && h <= 24 && (!out[k] || h > out[k].h)) out[k] = {h, from: l[0].start, to: end, by: 'health'};
  }
  return out;
}

/* ---------- saved nights ---------- */
const okNight = n => isObj(n) && typeof n.h === 'number' && n.h >= 0 && n.h <= 24;
function tidyNight(n) {
  const timed = storedNum(n.from) !== null && storedNum(n.to) !== null && n.to > n.from && n.to - n.from <= 30 * HOUR;
  return {h: n.h, ...(timed ? {from: n.from, to: n.to} : {}), ...(timed && storedNum(n.woke) > 0 ? {woke: n.woke} : {}), by: ['phone', 'health'].includes(n.by) ? n.by : 'you'};
}
const tidyNights = o => Object.fromEntries(Object.entries(isObj(o) ? o : {}).filter(([k, n]) => isDay(k) && okNight(n)).map(([k, n]) => [k, tidyNight(n)]));
let sleepLog = (s => ({nights: tidyNights(s.nights), skip: isObj(s.skip) ? s.skip : {}, at: storedNum(s.at) || 0}))(readJson('sleep', {}));
const sleptOn = k => (sleepLog.nights[k] || {}).h;
const saveSleep = o => { sleepLog = {...sleepLog, ...o}; return Native.write('sleep', JSON.stringify(sleepLog)); };
/** Adds nights. What you typed or removed is never replaced, and the phone's guess never replaces a watch's. */
function addNights(more) {
  const now = sleepLog.nights, next = {...now}, rank = {phone: 0, health: 1, you: 2};
  for (const [k, n] of Object.entries(more)) if (!sleepLog.skip[k] && (!now[k] || (now[k].by !== 'you' && rank[n.by] >= rank[now[k].by]))) next[k] = n;
  if (JSON.stringify(next) === JSON.stringify(now)) return false;
  saveSleep({nights: next});
  return true;
}
/** Your own times for a night, or null to remove it for good. */
function editNight(k, n) {
  const {[k]: gone, ...nights} = sleepLog.nights, {[k]: was, ...skip} = sleepLog.skip;
  saveSleep(n ? {nights: {...nights, [k]: {...n, by: 'you'}}, skip} : {nights, skip: {...skip, [k]: 1}});
  redraw();
}
/** Before 2.30 sleep was typed into the check-in. Those hours move here, and are saved here before they leave there. */
function moveTypedSleep() {
  const typed = Object.entries(body.days).filter(([, d]) => d.sleep !== undefined);
  if (!typed.length) return;
  const nights = {...sleepLog.nights};
  for (const [k, d] of typed) if (!nights[k] && d.sleep <= 24) nights[k] = {h: d.sleep, by: 'you'};
  if (!saveSleep({nights})) return;
  for (const [k] of typed) editBody(k, {sleep: null});
}
moveTypedSleep();

/* ---------- reading the phone ---------- */
const DAYS_KEPT = 6; // Android keeps its log for "a few days"
let screenAt = 0;
const sleepAuto = () => settings.sleepAuto && !!EXTRA.sleep && EXTRA.sleep.status() === 'on';
/** Called when the app opens or comes back. The one bit of work sleep tracking does, at most every ten minutes. */
function syncSleep(now = Date.now()) {
  if (!sleepAuto() || now - screenAt < 10 * MINUTE) return;
  screenAt = now;
  EXTRA.sleep.read(keyDate(shift(today(), sleepLog.at > now - 20 * HOUR ? -1 : -DAYS_KEPT)).getTime());
}
window.onSleep = json => {
  if (json) {
    const events = JSON.parse(json);
    if (Array.isArray(events)) {
      const now = Date.now(), uses = screenUses(events, now), found = {}, T = today();
      for (let n = DAYS_KEPT - 1; n >= 0; n--) {
        const k = shift(T, -n), old = sleepLog.nights[k];
        // Awake at 3 am isn't the end of the night. Older nights were read when the log was whole.
        if ((!n && new Date(now).getHours() < 5) || (old && n > 1)) continue;
        const night = nightFrom(k, uses, usualNight({...sleepLog.nights, ...found}, k));
        if (night) found[k] = night;
      }
      addNights(found);
      saveSleep({at: now});
    }
  }
  redraw();
};
syncSleep();
