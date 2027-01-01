'use strict';
/* Shared by every screen: formatting, icons, navigation and small controls. Logic lives in core/. */
const {html, render, useState, useEffect, useLayoutEffect, useRef} = htmPreact;
const WEB = !!Native.web;
const WIDE = matchMedia('(min-width:1000px)'); // room for more than one column. See ui-wide.js

/* ---------- formatting ---------- */
const energy = kcal => Math.round(settings.kj ? kcal * 4.184 : kcal).toLocaleString();
const energyUnit = () => (settings.kj ? 'kJ' : 'kcal');
const grams = v => (v >= 10 || v === 0 ? Math.round(v).toLocaleString() : String(Math.round(v * 10) / 10));
const amount = (n, v) => (n.k === 'energy_kcal' ? `${energy(v)} ${energyUnit()}` : `${grams(v)} ${n.unit}`);
/** A day in the middle of a sentence: "yesterday", "Sunday". */
const dayWord = k => dayName(k).replace(/^(Today|Yesterday)$/, w => w.toLowerCase());
const dayName = k => {
  const t = dayKey(new Date());
  return k === t ? 'Today' : k === shift(t, -1) ? 'Yesterday' : keyDate(k).toLocaleDateString(undefined, {weekday: 'short', day: 'numeric', month: 'short'});
};
/** A goal as the range that counts, worded the same everywhere: "132 g or more", "264 to 396 g", "up to 30 g". */
const rangeText = (n, z) => (z.hi === null ? `${amount(n, z.lo)} or more` : z.lo ? `${n.k === 'energy_kcal' ? energy(z.lo) : grams(z.lo)} to ${amount(n, z.hi)}` : `up to ${amount(n, z.hi)}`);
/** How far to go, or over, from that range. */
const standingText = (n, p) => (p.state === 'low' ? 'Goal is very low' : p.state === 'togo' ? `${amount(n, p.by)} to go` : p.state === 'over' ? `${amount(n, p.by)} over` : n.kind === 'limit' ? 'Within the limit' : 'On target');
/** "165 of 2,800 kcal": what you've had against the goal you see everywhere. */
const ofText = (n, have, goal) => (n.k === 'energy_kcal' ? `${energy(have)} of ${energy(goal)} ${energyUnit()}` : `${grams(have)} of ${grams(goal)} ${n.unit}`);
const mins = h => (h < 1 ? `${Math.round(h * 60)} min` : `${h.toFixed(h < 10 ? 1 : 0).replace('.0', '')} h`);
const perfText = v => (Math.abs(v) < 0.005 ? 'same as usual' : `${Math.round(Math.abs(v) * 1000) / 10}% ${v > 0 ? 'stronger' : 'weaker'}`);
const span = (from, n) => [...Array(n)].map((_, i) => shift(from, i - n + 1));
const kilos = v => `${v.toFixed(1)} kg`;
const when = t => `${dayName(dayKey(new Date(t)))}, ${clock(hhmm(new Date(t)))}`;
const plural = (n, one, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
const parse = v => { const x = parseFloat(String(v).replace(',', '.')); return isFinite(x) && x >= 0 ? x : null; };
const lift = kg => (kg === null || kg === undefined ? '' : String(settings.lb ? Math.round(kg * 2.20462 * 10) / 10 : Math.round(kg * 100) / 100));
const unlift = v => { const x = parse(v); return x === null ? null : settings.lb ? Math.round(x / 2.20462 * 1000) / 1000 : x; };
const liftUnit = () => (settings.lb ? 'lb' : 'kg');
const mmss = s => `${Math.floor(s / 60)}:${pad(Math.round(s % 60))}`;

const PATHS = {trophy: 'M8 4h8v5a4 4 0 01-8 0zM8 6H5a3 3 0 003 4M16 6h3a3 3 0 01-3 4M12 13v4M8.500 20h7M10 17h4', back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', close: 'M6 6l12 12M18 6L6 18',
  fork: 'M7 3v7M4 3v4a3 3 0 006 0V3M7 10v11M17 21v-7M17 14c-2 0-3-2-3-5s1-6 3-6z', check: 'M5 12.5l4.5 4.5L19 7.5', mic: 'M12 3a3 3 0 013 3v5a3 3 0 01-6 0V6a3 3 0 013-3zM5.5 11a6.5 6.5 0 0013 0M12 17.5V21', grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z', list: 'M4 6h16M4 12h16M4 18h16', cal: 'M4 6h16v14H4zM4 11h16M8 3v5M16 3v5', up: 'M12 19V5M6 11l6-6 6 6',
  person: 'M12 4a4 4 0 100 8 4 4 0 000-8M4.500 20.500c.6-4 3.700-6 7.500-6s6.900 2 7.500 6', info: 'M12 3a9 9 0 100 18 9 9 0 000-18M12 11v5M12 7.800v.01', gear: 'M12 9a3 3 0 100 6 3 3 0 000-6M8.10 6.34Q8.55 6.02 9.05 5.80L9.25 5.70Q9.75 5.48 9.84 4.93L10.06 3.43Q10.15 2.89 10.70 2.89L13.30 2.89Q13.85 2.89 13.94 3.43L14.16 4.93Q14.25 5.48 14.75 5.70L14.95 5.80Q15.45 6.02 15.90 6.34L16.08 6.47Q16.53 6.79 17.04 6.59L18.45 6.04Q18.97 5.84 19.24 6.31L20.54 8.57Q20.82 9.05 20.39 9.39L19.20 10.34Q18.77 10.68 18.83 11.23L18.85 11.45Q18.90 12.00 18.85 12.55L18.83 12.77Q18.77 13.32 19.20 13.66L20.39 14.61Q20.82 14.95 20.54 15.43L19.24 17.69Q18.97 18.16 18.45 17.96L17.04 17.41Q16.53 17.21 16.08 17.53L15.90 17.66Q15.45 17.98 14.95 18.20L14.75 18.30Q14.25 18.52 14.16 19.07L13.94 20.57Q13.85 21.11 13.30 21.11L10.70 21.11Q10.15 21.11 10.06 20.57L9.84 19.07Q9.75 18.52 9.25 18.30L9.05 18.20Q8.55 17.98 8.10 17.66L7.92 17.53Q7.47 17.21 6.96 17.41L5.55 17.96Q5.03 18.16 4.76 17.69L3.46 15.43Q3.18 14.95 3.61 14.61L4.80 13.66Q5.23 13.32 5.17 12.77L5.15 12.55Q5.10 12.00 5.15 11.45L5.17 11.23Q5.23 10.68 4.80 10.34L3.61 9.39Q3.18 9.05 3.46 8.57L4.76 6.31Q5.03 5.84 5.55 6.04L6.96 6.59Q7.47 6.79 7.92 6.47z', more: 'M5 12h.01M12 12h.01M19 12h.01', plus: 'M12 5v14M5 12h14', sun: 'M12 8a4 4 0 100 8 4 4 0 000-8M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400',
  lift: 'M3 9.500v5M6 6.500v11M18 6.500v11M21 9.500v5M6 12h12', timer: 'M12 6a7.500 7.500 0 100 15 7.500 7.500 0 000-15M12 10v3.500l2 1.500M9.500 2.500h5', spark: 'M12 4.500l1.900 5.600L19.500 12l-5.600 1.900L12 19.500l-1.900-5.600L4.500 12l5.600-1.900z', search: 'M10.500 4a6.500 6.500 0 100 13 6.500 6.500 0 000-13M15.500 15.500L20 20', down: 'M6 9l6 6 6-6',
  moon: 'M19.500 14.500A8 8 0 019.500 4.500a8 8 0 1010 10z', play: 'M7 4.5v15l12-7.500z', pause: 'M8 5v14M16 5v14',
  flip: 'M4 12a8 8 0 0113.5-5.8L20 8.500M20 4v4.500h-4.500M20 12a8 8 0 01-13.500 5.800L4 15.500M4 20v-4.500h4.500', camera: 'M3 8h4l2-3h6l2 3h4v12H3zM12 10.5a3.5 3.5 0 100 7 3.5 3.5 0 000-7'};
const Icon = ({n, s = 24}) => html`<svg width=${s} height=${s} viewBox="0 0 24 24" aria-hidden="true"><path d=${PATHS[n]}/></svg>`;

/* ---------- navigation: a tab, with sheets stacked on top ---------- */
const ui = {tab: '', sheets: [], range: 'today', pick: null, undo: null, metric: 'energy_kcal', msg: ''};
let undoTimer = 0;
/** Until the first screen is accepted it stays on top, whatever asks for another. */
const mustAccept = () => settings.notice !== NOTICE;
const go = p => {
  if (p.tab) p = {...p, tab: pageOf(p.tab)};
  if (p.sheets && mustAccept()) p = {...p, sheets: [...p.sheets.filter(s => s.kind !== 'facts'), ui.sheets.find(s => s.kind === 'facts') || {kind: 'facts', key: uid()}]};
  // "Logged, Undo" lasts a few seconds, or until you go somewhere else.
  if (p.undo) { clearTimeout(undoTimer); undoTimer = setTimeout(() => go({undo: null}), 8000); }
  else if (ui.undo && ((p.sheets && p.sheets.length) || (p.tab && p.tab !== ui.tab))) p = {...p, undo: null};
  for (const s of p.sheets || []) noteUse(s.kind);
  Object.assign(ui, p);
  redraw();
  // A screen opened from Eat keeps Eat lit, though it's drawn by the app.
  Native.lit(ui.sheets.some(s => s.eat) ? 'camera' : ui.tab);
  if (window.onNav) onNav();
  if (p.tab) requestAnimationFrame(() => window.scrollTo(0, 0));
};
const sheetOpen = () => ui.sheets.length > 0;
const openSheet = (kind, props = {}) => go({msg: '', sheets: [...ui.sheets, {...props, kind, key: uid()}]});
const closeSheet = (n = 1) => go({sheets: ui.sheets.slice(0, -n)});
/** Back from the top screen. One opened from Eat goes back to Eat. */
const backOut = () => { const s = ui.sheets[ui.sheets.length - 1]; closeSheet(); if (s && s.eat && !sheetOpen()) Native.go('camera'); };
/** Swaps the top sheet for another, so back doesn't return to a finished step. */
const swapSheet = (kind, props = {}) => go({sheets: [...ui.sheets.slice(0, -1), {...props, kind, key: uid()}]});
const openMeal = (k, id) => openSheet('meal', {k, id});
const openLive = () => { if (active && !ui.sheets.some(s => s.kind === 'live')) openSheet('live'); };

const Sheet = ({title, right, children, foot, back}) => html`<div class="sheet"><main><div class="top"><button class="round" aria-label="Back" onClick=${back || (() => closeSheet())}><${Icon} n="back"/></button><h1 class="st1">${title}</h1>${right}</div>${children}</main>${foot && html`<div class="foot">${foot}</div>`}</div>`;
/** Small menus slide up over what's behind them. */
const Menu = ({title, children}) => html`<div class="sheet menu" onClick=${e => { if (e.target === e.currentTarget) closeSheet(); }}><div role="dialog" aria-label=${title}><h2>${title}</h2>${children}<button class="btn" onClick=${() => closeSheet()}>Close</button></div></div>`;
function notice(msg) { go({msg}); clearTimeout(notice.t); notice.t = setTimeout(() => go({msg: ''}), 6000); }
const shortDate = (t, long) => new Date(t).toLocaleDateString('en-AU', {day: 'numeric', month: 'short', ...(long ? {year: '2-digit'} : {})});
/** For charts whose days are counted from 1970 (see dayNo). */
const dayDate = d => new Date(d * 86400000).toLocaleDateString('en-AU', {day: 'numeric', month: 'short', timeZone: 'UTC'});
/** One line that opens something: a name, a smaller line under it, and what's on the right. end is for anything on the right that isn't plain grey text. */
const Row = ({icon, name, about, value, end, go: act, tone, w}) => html`<button class=${'f lk' + (w ? ` ${w}` : '')} onClick=${act}>${icon && html`<span class="ri"><${Icon} n=${icon} s=${22}/></span>`}<span class="l">${name}${about && html`<small class=${tone || ''}>${about}</small>`}</span>${value && html`<span class="grey rv">${value}</span>`}${end}<${Icon} n="next" s=${18}/></button>`;
const Seg = ({name, items, on, pick}) => html`<div class="seg" role="group" aria-label=${name}>${items.map(([id, t]) => html`<button aria-pressed=${on === id} class=${on === id ? 'on' : ''} onClick=${() => pick(id)}>${t}</button>`)}</div>`;
/** on is the one picked, or a list where several can be. name says what they're for when no heading does. */
const Pills = ({items, on, pick, style, name, num}) => { const is = id => (Array.isArray(on) ? on.includes(id) : on === id); return html`<div class="pills" style=${style || ''} role=${name ? 'group' : undefined} aria-label=${name}>${items.map(([id, t]) => html`<button key=${id} class=${`pill ${num ? 'num ' : ''}${is(id) ? 'on' : ''}`} aria-pressed=${is(id)} onClick=${() => pick(id)}>${t}</button>`)}</div>`; };
/** Times a week, 0 to 7. */
const PerWeek = ({on, pick, name}) => html`<${Pills} num name=${name} items=${[0, 1, 2, 3, 4, 5, 6, 7].map(x => [x, x])} on=${on} pick=${pick}/>`;
const Check = ({id, name, about, on, set}) => html`<div class="f"><label for=${id}>${name}${about && html`<small>${about}</small>`}</label><input id=${id} type="checkbox" checked=${on} onChange=${e => set(e.target.checked)}/></div>`;
/** A time, as 18:05 in and out. The phone's own time picker where there is one. A browser draws times its own way whatever it's asked, so once 12 or 24-hour is picked here it's typed. */
let timeSet = null;
window.onTime = t => { const set = timeSet; timeSet = null; if (set && t) set(t); };
function TimeBox({id, v, set, start = v, clears}) {
  if (EXTRA.clock) return html`<input id=${id} class="time" readonly inputmode="none" aria-haspopup="dialog" placeholder="Set" value=${v ? clock(v) : ''} onClick=${() => { timeSet = set; EXTRA.clock.pick(JSON.stringify({time: start || '12:00', h24: is24()})); }}/>`;
  if (!settings.clock) return html`<input id=${id} type="time" value=${v} onChange=${e => (e.target.value || clears) && set(e.target.value)}/>`;
  const typed = e => { const t = typedTime(e.target.value, v || start); e.target.value = t ? clock(t) : v ? clock(v) : ''; if (t && t !== v) set(t); };
  return html`<input id=${id} class="time" autocomplete="off" placeholder=${clock('18:05')} value=${v ? clock(v) : ''} onFocus=${e => e.target.select()} onChange=${typed}/>`;
}
/** A delete button that asks once more before it acts. */
function Sure({text, act}) { const [s, setS] = useState(false); return html`<button class="btn bad" onClick=${() => (s ? act() : setS(true))}>${s ? 'Tap again to confirm' : text}</button>`; }
const Working = ({text}) => html`<div class="card empty" style="margin-top:14px"><span class="spin" style="display:block;margin:0 auto 12px"/><p class="grey" role="status">${text}</p></div>`;
/** Nothing here yet: why, and the button that changes that. */
const Empty = ({text, button, go: act, style}) => html`<div class="card empty" style=${style || ''}><p class="grey">${text}</p>${button && html`<button class="btn main" style="margin-top:16px" onClick=${act}>${button}</button>`}</div>`;
/** Less and more, either side of what they change. names: what each button is called out loud. */
const Nudge = ({down, up, names, children}) => html`<span class="near"><button aria-label=${names[0]} onClick=${down}>−</button>${children}<button aria-label=${names[1]} onClick=${up}>+</button></span>`;
/** The same for an amount that can be typed, with its unit after it. */
const Step = ({down, up, unit, children}) => html`<div class="step"><button aria-label="Less" onClick=${down}>−</button>${children}<button aria-label="More" onClick=${up}>+</button><span>${unit}</span></div>`;
/** A day up to today. set is only called with a real one that's different. */
const DayBox = ({id, name, v, set, off}) => html`<div class="f"><label for=${id}>${name}</label><input id=${id} class="when" type="date" max=${today()} disabled=${off} value=${v} onChange=${e => { const k = e.target.value; if (k && k <= today() && k !== v) set(k); }}/></div>`;
/** Something to type or say. What's said goes after what's there. set takes a function. */
function Say({v, set, name, hint, mic}) {
  useEffect(() => { window.onDictate = t => set(n => (n.trim() ? `${n.trim()} ${t}` : t)); return () => { window.onDictate = null; }; }, []);
  return html`<div class="dictate"><textarea class="text" aria-label=${name} placeholder=${hint} value=${v} onInput=${e => { const t = e.target.value; set(() => t); }}/><button class="round" aria-label=${mic} onClick=${() => Native.dictate()}><${Icon} n="mic"/></button></div>`;
}
/** A heading that opens to show what's in it. */
const Part = ({name, note, open, style, children}) => { const [o, setO] = useState(open); return html`<section class="part" style=${style || ''}><button aria-expanded=${o} onClick=${() => setO(!o)}><span><b>${name}</b><small>${note}</small></span><${Icon} n=${o ? 'close' : 'plus'} s=${20}/></button>${o && html`<div>${children}</div>`}</section>`; };
/** Calls act once el is within px of the screen. Returns how to stop. */
const whenNear = (el, px, act) => { const o = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) act(); }, {rootMargin: `${px}px`}); o.observe(el); return () => o.disconnect(); };
/** At the end of a long list: calls go for the next part as you get close. n is how much shows now, so it looks again each time there's more. */
function Further({n, px, go: act}) { const el = useRef(null); useEffect(() => whenNear(el.current, px, act), [n]); return html`<div ref=${el} style="height:1px"/>`; }
/** Under anything AI wrote. */
const ByAi = ({more}) => html`<p class="hint">Written by AI, so it can be wrong.${more ? ` ${more}` : ''}</p>`;
const NeedsAi = () => !aiReady() && html`<button class="card need" onClick=${() => openSheet('ai')}><b>Add an AI service</b><small>It reads food photos and sentences for you. The food list, workouts and check-ins work without one.</small></button>`;
const Choice = ({on, name, about, pick}) => html`<button class=${'choice ' + (on ? 'on' : '')} aria-pressed=${on} onClick=${pick}><b>${name}</b>${about && html`<small>${about}</small>`}</button>`;
function Num({id, name, unit, v, set, approx, step, start, lo, hi}) {
  const bad = v !== '' && !(v >= lo && v <= hi), near = v === '' ? start : Math.round(v / step) * step;
  return html`<div class="f"><label for=${id}>${name}${bad ? html`<small class="warn">Between ${lo} and ${hi}</small>` : approx && html`<small>About</small>`}</label>
    ${approx ? html`<${Nudge} names=${[`Lower ${name}`, `Higher ${name}`]} down=${() => set(Math.max(lo, near - step))} up=${() => set(Math.min(hi, near + step))}><b id=${id}>${near} ${unit}</b><//>`
      : html`<input id=${id} inputmode="decimal" value=${v} onInput=${e => { const x = parseFloat(e.target.value.replace(',', '.')); if (/[.,]$/.test(e.target.value)) return; set(isFinite(x) ? x : ''); }}/><em>${unit}</em>`}</div>`;
}
const HBars = ({rows}) => { const max = Math.max(...rows.map(r => r.v), 1); return html`<div class="hb">${rows.map(r => html`<div><p><span>${r.name}</span><span class="grey">${r.text}</span></p><i style=${`width:${r.v / max * 100}%`}/></div>`)}</div>`; };

/** A line over time. rows = [{t (any number that grows), v, label}]. dots draws faint raw readings behind it. */
function Line({rows, dots = [], fmt, label, date, W = 340}) {
  const [at, setAt] = useState(null);
  if (rows.length < 2) return null;
  const all = [...rows, ...dots], H = 160, L = 40, under = date ? 20 : 0, t0 = Math.min(...all.map(r => r.t)), t1 = Math.max(...all.map(r => r.t)), vs = all.map(r => r.v), a = Math.min(...vs), b = Math.max(...vs), room = (b - a) * 0.12 || Math.max(1, b * 0.05), lo = Math.max(0, a - room), hi = b + room;
  const X = t => L + (t - t0) / (t1 - t0 || 1) * (W - L - 12), Y = v => 10 + (hi - v) / (hi - lo) * (H - 20), s = at !== null && rows[at] ? rows[at] : null;
  const near = e => { const r = e.currentTarget.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W; setAt(rows.reduce((m, p, i) => (Math.abs(X(p.t) - x) < Math.abs(X(rows[m].t) - x) ? i : m), 0)); };
  return html`<p class="grey pt">${s ? html`<b>${fmt(s.v)}</b> ${s.label}` : WIDE.matches ? 'Click the chart for a day' : 'Tap the chart for a day'}</p>
    <svg class="plot" viewBox=${`0 0 ${W} ${H + under}`} role="img" aria-label=${`${label}, from ${fmt(rows[0].v)} to ${fmt(rows[rows.length - 1].v)}`} onPointerDown=${near}>
      ${[lo + (hi - lo) * 0.08, (lo + hi) / 2, hi - (hi - lo) * 0.08].map(v => html`<line x1=${L} x2=${W - 12} y1=${Y(v)} y2=${Y(v)} style="stroke:#3a3a3c;stroke-width:1"/><text class="v" x=${L - 6} y=${Y(v) + 4} text-anchor="end">${(+v.toFixed(hi - lo < 10 ? 1 : 0)).toLocaleString('en-AU')}</text>`)}
      ${dots.map(d => html`<circle cx=${X(d.t)} cy=${Y(d.v)} r="3" style="fill:#7c7c82;stroke:none"/>`)}
      <polyline points=${rows.map(r => `${X(r.t).toFixed(1)},${Y(r.v).toFixed(1)}`).join(' ')} style="stroke:#0a8cff;stroke-width:2"/>
      ${!dots.length && rows.length < 40 && rows.map(r => html`<circle cx=${X(r.t)} cy=${Y(r.v)} r="4" style="fill:#0a8cff;stroke:#1c1c1e;stroke-width:2"/>`)}
      ${s && html`<circle cx=${X(s.t)} cy=${Y(s.v)} r="6" style="fill:#fff;stroke:#0a8cff;stroke-width:3"/>`}
      ${date && [[t0, 'start'], [(t0 + t1) / 2, 'middle'], [t1, 'end']].map(([t, anchor]) => html`<text class="v day" x=${X(t)} y=${H + 12} text-anchor=${anchor}>${date(t)}</text>`)}</svg>`;
}
/* A button that removes something must never turn up, or arm, under a finger that was tapping something else.
   So a tap on one is ignored until it has been where it is, saying what it says, for a moment. */
const STILL_MS = 600;
if (typeof MutationObserver !== 'undefined') {
  const seen = new WeakMap(), place = el => { let y = el.getBoundingClientRect().top; for (let p = el.parentElement; p; p = p.parentElement) y += p.scrollTop; return Math.round(y / 4); };
  const look = () => { for (const el of document.querySelectorAll('button.bad')) { const mark = `${place(el)} ${el.textContent}`; if ((seen.get(el) || {}).mark !== mark) seen.set(el, {mark, at: Date.now()}); } };
  new MutationObserver(look).observe(document.documentElement, {subtree: true, childList: true, characterData: true, attributes: true});
  for (const e of ['load', 'animationend', 'transitionend', 'toggle']) document.addEventListener(e, look, true);
  document.addEventListener('click', e => { const el = e.target.closest && e.target.closest('button.bad'); if (!el) return; look(); if (Date.now() - seen.get(el).at < STILL_MS) { e.stopPropagation(); e.preventDefault(); } }, true);
}
