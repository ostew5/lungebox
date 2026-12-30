'use strict';
/* A night recorded with the microphone. The phone (SleepRecorder on Android) keeps ten loudness numbers a second and no sound; in the morning they are read here once and turned into a night with stages.
   A night then carries sound: {at, end, line, why, say}. line is the stages in minutes from at, such as 'a12l30d25x10', where x is a stretch it couldn't tell. An empty line means times only, and say is why: 'noise', 'quiet', 'mic' or 'short'.
   Only the hours go anywhere else (suggested weights, the AI service, spreadsheets). Stages stay on the sleep pages, as how good they are in a real bedroom isn't known. */
// CHOICE: judgement, not measurement, apart from heard, which steady noise passes less than one time in a hundred.
const REC = {heard: 0.27, near: 10, share: 0.15, stages: 3 * 60, least: 30, smooth: 3, blip: 4, undo: 5 * 60000, low: 30, flat: 15, again: 3 * HOUR};
const canRecord = () => !!EXTRA.recorder && EXTRA.recorder.status() !== 'none';
const mayRecord = () => !!EXTRA.recorder && EXTRA.recorder.status() === 'on';
/** What the recorder says: {start, end, why, running, last, battery, used, charging}. */
const recorderState = () => (canRecord() ? JSON.parse(EXTRA.recorder.state()) : {});

/** Stage letters by the minute to 'l30d25', and back to [[letter, minutes]]. */
const packLine = l => l.replace(/(.)\1*/g, (m, c) => c + m.length);
const lineParts = s => (s.match(/[aldrx]\d+/g) || []).map(p => [p[0], +p.slice(1)]);
const okLine = s => typeof s === 'string' && /^([aldrx]\d{1,4})*$/.test(s);
/** Minutes in each stage: {a, l, d, r, x}. */
const lineTotals = s => lineParts(s).reduce((o, [c, m]) => ({...o, [c]: (o[c] || 0) + m}), {});
const tidySound = s => (isObj(s) && storedNum(s.at) > 0 && storedNum(s.end) > s.at && okLine(s.line) ? {at: s.at, end: s.end, line: s.line, ...(typeof s.why === 'string' ? {why: s.why.slice(0, 8)} : {}), ...(typeof s.say === 'string' ? {say: s.say.slice(0, 8)} : {})} : null);

/** Stretches too short to believe join whatever is beside them. Being up for a couple of minutes is real, so that stays. */
function evenOut(l) {
  for (let w = 1; w < REC.blip; w++) {
    const parts = l.match(/(.)\1*/g) || [];
    l = parts.map((p, i) => (p.length > w || (p[0] === 'a' && p.length > 1) || p[0] === 'x' || !i || i === parts.length - 1 || parts[i - 1][0] === 'x' ? p : parts[i - 1][0].repeat(p.length))).join('');
  }
  return l;
}
/** The night in a recording. bytes: what the recorder kept (0 not recorded, 1 silence from the microphone, else half decibels). Returns {line, say, from, to, h}; from and to are minutes into it. */
function readNight(bytes, net) {
  const loud = new Float32Array(bytes.length); let none = 0, mute = 0;
  for (let i = 0; i < bytes.length; i++) { const v = bytes[i]; if (v < 2) { loud[i] = NaN; v ? mute++ : none++; } else loud[i] = (v - 2) / 2; }
  const total = Math.floor(bytes.length / 600), plain = say => ({line: '', say, from: 0, to: total, h: total / 60});
  if (total < REC.stages) return plain('short');
  if (mute + none > bytes.length / 2) return plain('mic');
  const b = breathing(loud), p = stageChances(net, b), n = b.n;
  // Heard: enough half minutes nearby had a breathing-like rhythm in them.
  const told = e => { let s = 0, c = 0; for (let j = Math.max(0, e - REC.near); j <= Math.min(n - 1, e + REC.near); j++) { c++; if (b.clear[j] > REC.heard) s++; } return b.have[e] && s / c >= REC.share; };
  let l = '';
  for (let m = 0; m < total; m++) {
    const e = m * 2, sum = [0, 0, 0, 0]; let c = 0;
    for (let j = Math.max(0, e - REC.smooth + 1); j <= Math.min(n - 1, e + REC.smooth); j++) if (b.have[j]) { c++; for (let s = 0; s < 4; s++) sum[s] += p[j * 4 + s]; }
    l += c && told(Math.min(n - 1, e)) ? 'aldr'[sum.indexOf(Math.max(...sum))] : 'x';
  }
  l = evenOut(l);
  const clear = l.replace(/x/g, '').length;
  if (clear < REC.stages || clear < total * 0.5) return plain('noise');
  // Asleep from the first ten minutes that are mostly not awake, to the last.
  const sleepy = m => { const s = l.slice(m, m + 10); return s.length > 5 && s.replace(/a/g, '').length > s.length / 2 && s[0] !== 'a'; };
  let from = 0, to = total; while (from < total && !sleepy(from)) from++;
  while (to > from && l[to - 1] === 'a') to--;
  const asleep = to - from - (l.slice(from, to).match(/a/g) || []).length;
  return asleep < REC.stages ? plain('noise') : {line: packLine(l), say: '', from, to, h: asleep / 60};
}
/** Can breathing be heard in the last five minutes? null until there are three minutes to go by. */
function breathHeard(bytes) {
  if (bytes.length < 1800) return null;
  const b = breathing(Float32Array.from(bytes.subarray(Math.max(0, bytes.length - 3000)), v => (v < 2 ? NaN : (v - 2) / 2)));
  return b.clear.filter(c => c > REC.heard).length / b.n >= REC.share;
}
/** Two recordings in one night, such as one stopped by mistake at 3 am. Up in between counts as awake. */
function joinNights(a, b) {
  const between = Math.max(0, Math.round((b.sound.at - a.sound.end) / MINUTE)), had = s => s.line || `x${Math.round((s.end - s.at) / MINUTE)}`;
  const both = a.sound.line || b.sound.line;
  return {h: Math.round((a.h + b.h) * 100) / 100, from: a.from, to: b.to, by: 'sound', sound: {...b.sound, at: a.sound.at, line: both ? packLine([...lineParts(had(a.sound)), ['a', between], ...lineParts(had(b.sound))].map(([c, m]) => c.repeat(m)).join('')) : '', ...(both ? {say: ''} : {})}};
}
const bytesOf = b64 => { const s = atob(b64), a = new Uint8Array(s.length); for (let i = 0; i < a.length; i++) a[i] = s.charCodeAt(i); return a; };
let readingNight = false;
/** Once a recording has ended: work out the night, keep it, and say which day it belongs to, or null if there wasn't enough to keep. The numbers stay on the phone until the next night starts. */
function keepNight(st) {
  saveSettings({recRead: st.start});
  const got = readNight(bytesOf(EXTRA.recorder.read()).subarray(0, Math.max(0, Math.floor((st.end - st.start) / 100))), STAGE_NET), length = (st.end - st.start) / MINUTE, d = new Date(st.end), h = new Date(st.start).getHours();
  const night = h >= NIGHT.opens || h < NIGHT.ready;
  if (length < REC.least || (!night && got.h * HOUR < NIGHT.shortest)) return null; // a nap isn't the night
  const k = d.getHours() >= NIGHT.opens ? shift(dayKey(d), 1) : dayKey(d), t = m => st.start + m * MINUTE, plain = !got.line;
  let n = {h: Math.round((plain ? length / 60 : got.h) * 100) / 100, from: plain ? st.start : t(got.from), to: plain ? st.end : t(got.to), by: 'sound', sound: {at: st.start, end: st.end, line: got.line, why: st.why, say: got.say}};
  const was = [sleepLog.nights[k], sleepLog.auto[k]].find(x => x && x.by === 'sound');
  if (was && was.sound && st.start >= was.sound.end) n = joinNights(was, n);
  if (n.h > 24) return null;
  addNights({[k]: n});
  return k;
}

/* ---------- starting and stopping ----------
   settings.sleepMic: recording has been set up. settings.recRead: the start of the last recording that was read, so none is read twice. */
let recordNote = null; // opens the right page: set by the screens
function startRecording() {
  if (!EXTRA.recorder.start()) return false;
  saveSettings({sleepMic: true, ...(settings.sleepFrom && settings.sleepFrom !== 'type' ? {} : {sleepFrom: 'mic'})});
  return true;
}
/** Ends it if it's going, then reads it. Reading takes a second or two, so the screen gets to say so first. */
function finishRecording(end = Date.now(), why = 'you') {
  const st = recorderState();
  if (!st.start || st.start === settings.recRead || readingNight) return;
  if (!st.end) EXTRA.recorder.stop(end, why);
  readingNight = true;
  redraw();
  setTimeout(() => { let k = null; try { k = keepNight(recorderState()); } finally { readingNight = false; if (recordNote) recordNote(k); redraw(); } }, 60);
}
const cancelRecording = () => { EXTRA.recorder.drop(); redraw(); };
/** Called when the app opens or comes back. */
function syncRecorder(now = Date.now()) {
  const st = recorderState();
  if (!st.start || st.start === settings.recRead || st.running) return;
  // Android stopped it, or the phone restarted. Still the middle of the night, so carry on; the missing part shows as a gap.
  if (!st.end && new Date(now).getHours() < NIGHT.ready && now - st.last < REC.again && EXTRA.recorder.start()) return;
  finishRecording(Math.max(st.last, st.start + 1), 'lost');
}
/** Two hours before the usual bedtime, or from 8 pm until that's known, to 4 am. */
function bedtime(now = new Date()) {
  const h = now.getHours(), usual = usualNight(sleepLog.nights, shift(today(), 1));
  const m = h * 60 + now.getMinutes(), from = usual ? Math.min(usual.bed + 1440, 1440) - 120 : 20 * 60;
  return h < 4 || m >= from;
}

/* ---------- the alarm ----------
   settings.alarmMode: 'easy' rings in the last alarmWindow minutes when sleep seems lightest, 'exact' at the time, 'none'. The phone rings it by itself: see Alarm in core/connector.js. */
const alarmState = () => (EXTRA.alarm ? JSON.parse(EXTRA.alarm.state()) : {});
/** When it has to ring by, or 0. */
const alarmSet = () => { const s = alarmState(); return s.at ? Math.max(s.at, s.next) : 0; };
/** The next time a clock says this, today or tomorrow. */
function nextAt(time, now = Date.now()) { const [h, m] = time.split(':').map(Number), d = new Date(now); d.setHours(h, m, 0, 0); if (d.getTime() <= now) { d.setDate(d.getDate() + 1); d.setHours(h, m, 0, 0); } return d.getTime(); }
const setAlarm = (at, window = settings.alarmMode === 'easy' ? settings.alarmWindow : 0) => EXTRA.alarm.set(JSON.stringify({at, window, quiet: settings.alarmQuiet, vibrate: settings.alarmVibrate, snooze: settings.alarmSnooze}));
const stopAlarm = () => { if (EXTRA.alarm) EXTRA.alarm.set(''); };
