'use strict';
/* Shared by every screen: formatting, icons, navigation and small controls. Logic lives in core/. */
const {html, render, useState, useEffect, useRef} = htmPreact;
const WEB = !!Native.web;
const WIDE = matchMedia('(min-width:1000px)'); // room for more than one column. See ui-wide.js

/* ---------- formatting ---------- */
const energy = kcal => Math.round(settings.kj ? kcal * 4.184 : kcal).toLocaleString();
const energyUnit = () => (settings.kj ? 'kJ' : 'kcal');
const grams = v => (v >= 10 || v === 0 ? Math.round(v).toLocaleString() : String(Math.round(v * 10) / 10));
const amount = (n, v) => (n.k === 'energy_kcal' ? `${energy(v)} ${energyUnit()}` : `${grams(v)} ${n.unit}`);
const clock = t => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${pad(m)} ${h < 12 ? 'am' : 'pm'}`; };
const dayName = k => {
  const t = dayKey(new Date());
  return k === t ? 'Today' : k === shift(t, -1) ? 'Yesterday' : keyDate(k).toLocaleDateString(undefined, {weekday: 'short', day: 'numeric', month: 'short'});
};
const WORDS = {hit: () => 'Goal hit', on: () => 'On pace', over: b => `${b} over`, under: b => `${b} left`,
  togo: b => `${b} to go`, behind: b => `${b} behind pace`, ahead: b => `${b} ahead of pace`, short: b => `${b} short`};
const say = (n, p) => WORDS[p.state](amount(n, p.by));
const mins = h => (h < 1 ? `${Math.round(h * 60)} min` : `${h.toFixed(h < 10 ? 1 : 0).replace('.0', '')} h`);
const perfText = v => (Math.abs(v) < 0.005 ? 'same as usual' : `${Math.round(Math.abs(v) * 1000) / 10}% ${v > 0 ? 'stronger' : 'weaker'}`);
const SHORT = {energy_kcal: 'Calories', saturated_fat_g: 'Sat fat'};
const span = (from, n) => [...Array(n)].map((_, i) => shift(from, i - n + 1));
const kilos = v => `${v.toFixed(1)} kg`;
const when = t => `${dayName(dayKey(new Date(t)))}, ${clock(hhmm(new Date(t)))}`;
const plural = (n, one, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
const parse = v => { const x = parseFloat(String(v).replace(',', '.')); return isFinite(x) && x >= 0 ? x : null; };
const lift = kg => (kg === null || kg === undefined ? '' : String(settings.lb ? Math.round(kg * 2.20462 * 10) / 10 : Math.round(kg * 100) / 100));
const unlift = v => { const x = parse(v); return x === null ? null : settings.lb ? Math.round(x / 2.20462 * 1000) / 1000 : x; };
const liftUnit = () => (settings.lb ? 'lb' : 'kg');
const mmss = s => `${Math.floor(s / 60)}:${pad(Math.round(s % 60))}`;

const PATHS = {back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', close: 'M6 6l12 12M18 6L6 18',
  fork: 'M7 3v7M4 3v4a3 3 0 006 0V3M7 10v11M17 21v-7M17 14c-2 0-3-2-3-5s1-6 3-6z', check: 'M5 12.5l4.5 4.5L19 7.5', mic: 'M12 3a3 3 0 013 3v5a3 3 0 01-6 0V6a3 3 0 013-3zM5.5 11a6.5 6.5 0 0013 0M12 17.5V21', grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z', list: 'M4 4h16v11H4zM4 19h16',
  gear: 'M12 9a3 3 0 100 6 3 3 0 000-6M19.4 13.5l1.6 1.2-1.9 3.2-1.9-.7a7.5 7.5 0 01-2 1.2L14.900 20.500h-3.800l-.3-2.100a7.500 7.500 0 01-2-1.200l-1.900.7L5 14.700l1.600-1.200a7.500 7.500 0 010-2.300L5 10l1.900-3.200 1.900.7a7.500 7.500 0 012-1.200l.3-2.100h3.800l.3 2.100a7.500 7.500 0 012 1.200l1.900-.7L21 10l-1.600 1.200a7.500 7.500 0 010 2.300z', more: 'M5 12h.01M12 12h.01M19 12h.01', plus: 'M12 5v14M5 12h14', sun: 'M12 8a4 4 0 100 8 4 4 0 000-8M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400',
  lift: 'M3 9.500v5M6 6.500v11M18 6.500v11M21 9.500v5M6 12h12', timer: 'M12 6a7.500 7.500 0 100 15 7.500 7.500 0 000-15M12 10v3.500l2 1.500M9.500 2.500h5', spark: 'M12 3l1.900 5.600L19.500 10.500l-5.600 1.900L12 18l-1.900-5.600L4.500 10.500l5.600-1.900z', search: 'M10.500 4a6.500 6.500 0 100 13 6.500 6.500 0 000-13M15.500 15.500L20 20', down: 'M6 9l6 6 6-6',
  play: 'M7 4.5v15l12-7.500z', pause: 'M8 5v14M16 5v14',
  flip: 'M4 12a8 8 0 0113.5-5.8L20 8.500M20 4v4.500h-4.500M20 12a8 8 0 01-13.500 5.800L4 15.500M4 20v-4.500h4.500', camera: 'M3 8h4l2-3h6l2 3h4v12H3zM12 10.5a3.5 3.5 0 100 7 3.5 3.5 0 000-7'};
const Icon = ({n, s = 24}) => html`<svg width=${s} height=${s} viewBox="0 0 24 24" aria-hidden="true"><path d=${PATHS[n]}/></svg>`;

/* ---------- navigation: a tab, with sheets stacked on top ---------- */
const ui = {tab: Native.tab(), sheets: [], range: 'today', pick: null, undo: null, feed: 'all', metric: 'energy_kcal', msg: ''};
const go = p => { Object.assign(ui, p); redraw(); if (window.onNav) onNav(); if (p.tab) requestAnimationFrame(() => window.scrollTo(0, 0)); };
const sheetOpen = () => ui.sheets.length > 0;
const openSheet = (kind, props = {}) => go({msg: '', sheets: [...ui.sheets, {...props, kind, key: uid()}]});
const closeSheet = (n = 1) => go({sheets: ui.sheets.slice(0, -n)});
/** Swaps the top sheet for another, so back doesn't return to a finished step. */
const swapSheet = (kind, props = {}) => go({sheets: [...ui.sheets.slice(0, -1), {...props, kind, key: uid()}]});
const openMeal = (k, id) => openSheet('meal', {k, id});
const openLive = () => { if (active && !ui.sheets.some(s => s.kind === 'live')) openSheet('live'); };

const Sheet = ({title, right, children, foot, back}) => html`<div class="sheet"><main><div class="top"><button class="round" aria-label="Back" onClick=${back || (() => closeSheet())}><${Icon} n="back"/></button><h1 class="st1">${title}</h1>${right}</div>${children}</main>${foot && html`<div class="foot">${foot}</div>`}</div>`;
/** Small menus slide up over what's behind them. */
const Menu = ({title, children}) => html`<div class="sheet menu" onClick=${e => { if (e.target === e.currentTarget) closeSheet(); }}><div role="dialog" aria-label=${title}><h2>${title}</h2>${children}<button class="btn" onClick=${() => closeSheet()}>Close</button></div></div>`;
function notice(msg) { go({msg}); clearTimeout(notice.t); notice.t = setTimeout(() => go({msg: ''}), 6000); }
const Seg = ({name, items, on, pick}) => html`<div class="seg" role="group" aria-label=${name}>${items.map(([id, t]) => html`<button aria-pressed=${on === id} class=${on === id ? 'on' : ''} onClick=${() => pick(id)}>${t}</button>`)}</div>`;
const Pills = ({items, on, pick, style}) => html`<div class="pills" style=${style || ''}>${items.map(([id, t]) => html`<button class=${'pill ' + (on === id ? 'on' : '')} aria-pressed=${on === id} onClick=${() => pick(id)}>${t}</button>`)}</div>`;
const Check = ({id, name, about, on, set}) => html`<div class="f"><label for=${id}>${name}${about && html`<small>${about}</small>`}</label><input id=${id} type="checkbox" checked=${on} onChange=${e => set(e.target.checked)}/></div>`;
/** A delete button that asks once more before it acts. */
function Sure({text, act}) { const [s, setS] = useState(false); return html`<button class="btn bad" onClick=${() => (s ? act() : setS(true))}>${s ? 'Tap again to confirm' : text}</button>`; }
const Working = ({text}) => html`<div class="card empty" style="margin-top:14px"><span class="spin" style="display:block;margin:0 auto 12px"/><p class="grey" role="status">${text}</p></div>`;
const NeedsAi = () => (aiReady() ? null : html`<button class="card need" onClick=${() => openSheet('settings')}><b>Add an AI service</b><small>Needed to read food photos. Workouts and check-ins work without one.</small></button>`);
const Choice = ({on, name, about, pick}) => html`<button class=${'choice ' + (on ? 'on' : '')} aria-pressed=${on} onClick=${pick}><b>${name}</b>${about && html`<small>${about}</small>`}</button>`;
function Num({id, name, unit, v, set, approx, step, start, lo, hi}) {
  const bad = v !== '' && !(v >= lo && v <= hi);
  return html`<div class="f"><label for=${id}>${name}${bad ? html`<small class="warn">Between ${lo} and ${hi}</small>` : approx && html`<small>About</small>`}</label>
    ${approx ? html`<span class="near"><button aria-label=${`Lower ${name}`} onClick=${() => set(Math.max(lo, (v === '' ? start : Math.round(v / step) * step) - step))}>−</button><b id=${id}>${v === '' ? `${start}` : Math.round(v / step) * step} ${unit}</b><button aria-label=${`Higher ${name}`} onClick=${() => set(Math.min(hi, (v === '' ? start : Math.round(v / step) * step) + step))}>+</button></span>`
      : html`<input id=${id} inputmode="decimal" value=${v} onInput=${e => { const x = parseFloat(e.target.value.replace(',', '.')); if (/[.,]$/.test(e.target.value)) return; set(isFinite(x) ? x : ''); }}/><em>${unit}</em>`}</div>`;
}
const HBars = ({rows}) => { const max = Math.max(...rows.map(r => r.v), 1); return html`<div class="hb">${rows.map(r => html`<div><p><span>${r.name}</span><span class="grey">${r.text}</span></p><i style=${`width:${r.v / max * 100}%`}/></div>`)}</div>`; };

/** A line over time. rows = [{t (any number that grows), v, label}]. dots draws faint raw readings behind it. */
function Line({rows, dots = [], fmt, label, W = 340}) {
  const [at, setAt] = useState(null);
  if (rows.length < 2) return null;
  const all = [...rows, ...dots], H = 160, L = 40, t0 = Math.min(...all.map(r => r.t)), t1 = Math.max(...all.map(r => r.t)), vs = all.map(r => r.v), a = Math.min(...vs), b = Math.max(...vs), room = (b - a) * 0.12 || Math.max(1, b * 0.05), lo = Math.max(0, a - room), hi = b + room;
  const X = t => L + (t - t0) / (t1 - t0 || 1) * (W - L - 12), Y = v => 10 + (hi - v) / (hi - lo) * (H - 20), s = at !== null && rows[at] ? rows[at] : null;
  const near = e => { const r = e.currentTarget.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W; setAt(rows.reduce((m, p, i) => (Math.abs(X(p.t) - x) < Math.abs(X(rows[m].t) - x) ? i : m), 0)); };
  return html`<p class="grey pt">${s ? html`<b>${fmt(s.v)}</b> ${s.label}` : WIDE.matches ? 'Click the chart for a day' : 'Tap the chart for a day'}</p>
    <svg class="plot" viewBox=${`0 0 ${W} ${H}`} role="img" aria-label=${`${label}, from ${fmt(rows[0].v)} to ${fmt(rows[rows.length - 1].v)}`} onPointerDown=${near}>
      ${[lo + (hi - lo) * 0.08, (lo + hi) / 2, hi - (hi - lo) * 0.08].map(v => html`<line x1=${L} x2=${W - 12} y1=${Y(v)} y2=${Y(v)} style="stroke:#3a3a3c;stroke-width:1"/><text class="v" x=${L - 6} y=${Y(v) + 4} text-anchor="end">${+v.toFixed(hi - lo < 10 ? 1 : 0)}</text>`)}
      ${dots.map(d => html`<circle cx=${X(d.t)} cy=${Y(d.v)} r="3" style="fill:#7c7c82;stroke:none"/>`)}
      <polyline points=${rows.map(r => `${X(r.t).toFixed(1)},${Y(r.v).toFixed(1)}`).join(' ')} style="stroke:#0a8cff;stroke-width:2"/>
      ${!dots.length && rows.length < 40 && rows.map(r => html`<circle cx=${X(r.t)} cy=${Y(r.v)} r="4" style="fill:#0a8cff;stroke:#1c1c1e;stroke-width:2"/>`)}
      ${s && html`<circle cx=${X(s.t)} cy=${Y(s.v)} r="6" style="fill:#fff;stroke:#0a8cff;stroke-width:3"/>`}</svg>`;
}
