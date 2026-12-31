'use strict';
/* Sleep, worked out after the fact so nothing runs overnight. The phone already keeps a log of when its screen was on, and the app reads that log when
   it's opened: the long quiet stretch over the night is when you slept. A watch or ring that shares sleep with the phone's health app wins over that, and what you type wins over both.
   Telling sleep from screen use alone was 24 minutes a night out for students and 53 for working mothers (2019, PMC6547769, 14 people).
   sleep.json = {nights: {'2026-12-28': {h, from, to, woke, by: 'phone' | 'sound' | 'health' | 'you', sound (core/record.js)}}, auto: {what was found, for nights you changed or removed}, skip: {removed}, at}. A night belongs to the day you wake up. h is hours asleep; from and to are missing on nights typed as hours only. */
const MINUTE = 60000;
// CHOICE: judgement, not measurement.
const NIGHT = {opens: 18, closes: 15, shortest: 3 * HOUR, longest: 13 * HOUR, solid: 2.5 * HOUR, piece: 45 * MINUTE, awake: 30 * MINUTE, glance: 5 * MINUTE, bed: 22 * 60, wake: 7 * 60, early: 5.5 * 60, ready: 5};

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
  return {h: n.h, ...(timed ? {from: n.from, to: n.to} : {}), ...(timed && storedNum(n.woke) > 0 ? {woke: n.woke} : {}), by: ['phone', 'sound', 'health'].includes(n.by) ? n.by : 'you', ...(storedNum(n.edited) > 0 ? {edited: n.edited} : {}), ...(tidySound(n.sound) ? {sound: tidySound(n.sound)} : {})};
}
const tidyNights = o => Object.fromEntries(Object.entries(isObj(o) ? o : {}).filter(([k, n]) => isDay(k) && okNight(n)).map(([k, n]) => [k, tidyNight(n)]));
let sleepLog = (s => ({nights: tidyNights(s.nights), auto: tidyNights(s.auto), skip: isObj(s.skip) ? s.skip : {}, at: storedNum(s.at) || 0}))(readJson('sleep', {}));
const sleptOn = k => (sleepLog.nights[k] || {}).h;
const saveSleep = o => { sleepLog = {...sleepLog, ...o}; return Native.write('sleep', JSON.stringify(sleepLog)); };
const without = (o, k) => { const {[k]: gone, ...rest} = o; return rest; };
/** Adds nights found by the phone or a watch. One you corrected or removed stays that way, and what was found is kept beside it in case you want it back. A watch beats a recording, and a recording beats the screen log. */
function addNights(more) {
  const nights = {...sleepLog.nights}, auto = {...sleepLog.auto}, rank = n => ['phone', 'sound', 'health'].indexOf(n.by), beats = (n, o) => !o || rank(n) >= rank(o);
  for (const [k, n] of Object.entries(more)) {
    const mine = sleepLog.skip[k] || (nights[k] || {}).by === 'you', into = mine ? auto : nights;
    const old = into[k], sound = n.sound || (old || {}).sound; // the stages stay, whoever's times win
    if (beats(n, old)) into[k] = {...n, ...(sound ? {sound} : {})};
    else if (n.sound) into[k] = {...old, sound: n.sound};
    if (n.sound && mine && nights[k]) nights[k] = {...nights[k], sound: n.sound};
    // A recording that was cut short has no wake time of its own, so it takes the one from the phone's screen log.
    if (n.by === 'phone' && old && old.by === 'sound' && old.sound && old.sound.why === 'lost' && n.to > old.to + MINUTE) into[k] = {...old, to: n.to, h: Math.round((old.h + (n.to - old.to) / HOUR) * 100) / 100};
  }
  if (JSON.stringify([nights, auto]) === JSON.stringify([sleepLog.nights, sleepLog.auto])) return false;
  // The strength model starts over when the nights change, so they stay the same object if they haven't.
  saveSleep({auto, ...(JSON.stringify(nights) === JSON.stringify(sleepLog.nights) ? {} : {nights})});
  return true;
}
/** Your own times for a night, or null to remove it. Either way what was there can come back. */
function editNight(k, n) {
  const old = sleepLog.nights[k], auto = old && (old.by !== 'you' || (!n && !sleepLog.auto[k])) ? {...sleepLog.auto, [k]: old} : sleepLog.auto;
  saveSleep(n ? {auto, nights: {...sleepLog.nights, [k]: {...n, by: 'you', edited: Date.now(), ...(old && old.sound ? {sound: old.sound} : {})}}, skip: without(sleepLog.skip, k)} : {auto, nights: without(sleepLog.nights, k), skip: {...sleepLog.skip, [k]: 1}});
  redraw();
}
/** Back to what was there before it was corrected or removed. */
function bringBack(k) {
  if (!sleepLog.auto[k]) return;
  saveSleep({nights: {...sleepLog.nights, [k]: {...sleepLog.auto[k], edited: Date.now()}}, auto: without(sleepLog.auto, k), skip: without(sleepLog.skip, k)});
  redraw();
}
/** Before 2.30 sleep was typed into the check-in. Those hours move here, and are saved here before they leave there. */
function moveTypedSleep() {
  const typed = Object.entries(body.days).filter(([, d]) => d.sleep !== undefined);
  if (!typed.length) return;
  const nights = {...sleepLog.nights};
  for (const [k, d] of typed) if (!nights[k] && d.sleep <= 24) nights[k] = {h: d.sleep, by: 'you'};
  if (!saveSleep({nights})) return;
  for (const [k] of typed) editBody(k, {sleep: null}, true);
}
moveTypedSleep();

/* ---------- turning it on, and reading the phone ----------
   settings.sleepFrom: '' until chosen, then 'phone', 'watch', 'type', or 'mic' for recording alone. settings.sleepStep is how far setup has got, kept because Android may close the app while its settings are open:
   'asking' and 'info' while one of Android's pages is open, 'denied' and 'unlocked' once back from them without access, 'watch' while Health Connect asks, 'done' until the result has been seen. */
const DAYS_KEPT = 6; // Android keeps its log for "a few days"
let screenAt = 0, readingScreen = false;
const usageOn = () => !!EXTRA.sleep && EXTRA.sleep.status() === 'on';
const canUsePhone = () => !!EXTRA.sleep && EXTRA.sleep.status() !== 'none';
const canUseWatch = () => !!EXTRA.health && EXTRA.health.status() !== 'none';
const startPhoneSleep = () => { saveSettings({sleepFrom: 'phone', sleepStep: 'done', sleepSince: today()}); screenAt = 0; };
/** Opens one of Android's two pages for this. */
function askUsage(page = 'asking') { saveSettings({sleepStep: page}); if (page === 'info') EXTRA.sleep.details(); else EXTRA.sleep.ask(); }
/** Called when the app opens or comes back: finishes setup if access came, then reads the log. The one bit of work sleep tracking does, at most every ten minutes. */
function syncSleep(now = Date.now()) {
  const step = settings.sleepStep;
  if (['asking', 'info', 'denied', 'unlocked'].includes(step)) { if (usageOn()) startPhoneSleep(); else if (step === 'asking') saveSettings({sleepStep: 'denied'}); else if (step === 'info') saveSettings({sleepStep: 'unlocked'}); }
  if (settings.sleepFrom !== 'phone' || !usageOn() || now - screenAt < 10 * MINUTE) return;
  screenAt = now; readingScreen = true;
  EXTRA.sleep.read(keyDate(shift(today(), sleepLog.at > now - 20 * HOUR ? -1 : -DAYS_KEPT)).getTime());
}
window.onSleep = json => {
  readingScreen = false;
  const events = json ? JSON.parse(json) : null;
  if (Array.isArray(events)) {
    const now = Date.now(), uses = screenUses(events, now), nights = {}, T = today();
    for (let n = DAYS_KEPT - 1; n >= 0; n--) {
      const k = shift(T, -n), old = sleepLog.nights[k];
      // Awake at 3 am isn't the end of the night. Older nights were read when the log was whole.
      if ((!n && new Date(now).getHours() < NIGHT.ready) || (old && old.by !== 'you' && n > 1)) continue;
      const night = nightFrom(k, uses, usualNight({...sleepLog.nights, ...nights}, k));
      if (night) nights[k] = night;
    }
    addNights(nights);
    saveSleep({at: now});
  }
  redraw();
};
/** What came from the phone's health app. shared: may the app see sleep there? */
let sleepShared = null;
function healthSleep(shared, sessions) {
  sleepShared = shared;
  const nights = shared ? nightsFromHealth(sessions || []) : {}, asked = settings.sleepStep === 'watch';
  if (settings.sleepFrom !== 'type' || asked) addNights(nights);
  if (asked) saveSettings(shared ? {sleepFrom: 'watch', sleepStep: 'done', sleepSince: today()} : {sleepStep: ''});
  else if (!settings.sleepFrom && Object.keys(nights).length) saveSettings({sleepFrom: 'watch'});
}
/** Everything the sleep card can be saying. null shows nothing. */
function sleepState(now = new Date()) {
  const T = today(), n = sleepLog.nights[T], from = settings.sleepFrom, step = settings.sleepStep;
  const rec = recorderState();
  if (readingNight) return 'reading';
  if (rec.running) return 'recording';
  if ((settings.sleepMic || (from && canRecord())) && canRecord() && bedtime(now)) return 'bed';
  if (n) return {phone: 'phone', sound: 'sound', health: 'watch'}[n.by] || 'typed';
  if (sleepLog.skip[T]) return 'removed';
  if (!from || (from === 'phone' && !usageOn())) {
    if (step && step !== 'done' && step !== 'watch') return 'unfinished';
    if (from) return 'lost';
    return canUsePhone() || canUseWatch() || canRecord() ? 'off' : 'type';
  }
  if (from === 'type') return 'type';
  if (from === 'watch' && sleepShared === false) return 'lost';
  if (now.getHours() < NIGHT.ready) return null;
  return settings.sleepSince === T || !Object.values(sleepLog.nights).some(x => x.by !== 'you') ? 'waiting' : 'missing';
}
if (settings.sleepStep === 'watch' && (!EXTRA.health || EXTRA.health.status() !== 'on')) saveSettings({sleepStep: ''}); // closed while it was being asked
syncRecorder();
syncSleep();
