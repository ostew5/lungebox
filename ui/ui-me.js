'use strict';
/* Cards about the day, and how one meal looks in the history (ui-history.js). The phone's home screen is in ui-home.js. */
const entriesOn = k => [...loadDay(k).meals.map(m => ({k, m, t: minutes(m.time)})), ...training.list.filter(w => dayKey(new Date(w.start)) === k).map(w => { const d = new Date(w.start); return {k, w, t: d.getHours() * 60 + d.getMinutes()}; })].sort((a, b) => b.t - a.t);

/** Once a week: how it's going, in a few sentences made by rules. */
const Going = () => html`${goingWords(goingFacts()).map(x => html`<p style="margin-top:6px">${x}</p>`)}`;
const GoingCard = () => (goingDue() ? html`<section class="card going" style="margin-bottom:14px"><b>How you're going</b><${Going}/><button class="blue tb" onClick=${() => saveSettings({goingSeen: today()})}>OK</button></section>` : null);
const GoingSection = () => html`<h2 style="margin-top:0">How you're going</h2><div class="card going" style="margin-bottom:14px"><${Going}/></div>`;
/** Always the camera with its note, except on a cheat day, when there's nothing to log. With no AI service, photos wait on the entry until there is one, and Search foods is beside the note. */
const logFood = () => (isCheat(today()) ? openSheet('cheat') : Native.go('camera'));
/* ---------- a day in the history ---------- */
function Swipe({ps, name, open}) {
  const [at, setAt] = useState(0);
  return ps.length > 0 && html`<div class="swipe" onScroll=${e => setAt(Math.round(e.target.scrollLeft / e.target.clientWidth))}>
      ${ps.map((p, i) => html`<img key=${p} loading="lazy" src=${`photo/${p}`} alt=${i ? `${name}, photo ${i + 1}` : name} onClick=${open}/>`)}</div>
    ${ps.length > 1 && html`<div class="dots" aria-hidden="true">${ps.map((p, i) => html`<i class=${i === at ? 'on' : ''}/>`)}</div>`}`;
}
function Post({k, m}) {
  const ps = shots(m), open = () => openMeal(k, m.id), from = m.items ? [...new Set(m.items.map(i => (i.edited ? 'your numbers' : {label: 'the label', web: 'the web', estimate: 'an estimate', usda: 'USDA food data', manual: 'your numbers'}[i.source])))] : [];
  return html`<article class="post"><button class="posthead" onClick=${open}><strong>${title(m)}${m.status === 'working' && html`<span class="spin" role="status" aria-label="Working it out"/>`}</strong>
      <small>${clock(m.time)}${m.status === 'working' ? ', working it out' : from.length ? `, from ${from.join(' and ')}` : ''}</small>${m.items && m.items.length > 0 && html`<${Macros} t=${totals(m.items)}/>`}
      ${(m.items || []).some(i => faults(i).length) && html`<p class="hint warn">A number here looks misread. Tap to check it.</p>`}
      ${m.error && html`<p class="fail">${m.wait ? 'Not read yet. Tap to add an AI service or pick the foods.' : !m.items && !aiReady() ? 'Not read. Tap to pick it from the food list.' : `${m.error.replace(/[.]$/, '')}.${m.items ? '' : ' Tap to retry.'}`}</p>`}</button>
    ${asksFat(m) && html`<${FatAsk} k=${k} m=${m}/>`}<${Swipe} ps=${ps} name=${title(m)} open=${open}/>
    ${m.items && summaryOf(m) && summaryOf(m) !== title(m) && html`<p class="cap">${summaryOf(m)}</p>`}</article>`;
}
/** The best set of an exercise. With help, that's the least of it. */
const topSet = b => { const score = x => (assisted(b.ex) ? (x.reps || 0) - (x.kg || 0) * 1000 : (x.kg || 0) * (x.reps || 1) + (x.reps || 0) + (x.secs || 0)); return b.sets.filter(x => x.type !== 'warmup' && x.reps !== 0).reduce((m, x) => (!m || score(x) > score(m) ? x : m), null); };
/** Starts a day's review, or opens the one there is. */
function ReviewButton({k, w, name = 'Review so far'}) {
  const v = loadDay(k).review, busy = v && v.status === 'working';
  return html`<button class=${w} disabled=${busy} onClick=${() => { if (!v || v.status === 'failed') review(k); openSheet('review', {k}); }}>${busy ? 'Reviewing' : v && v.verdict ? 'See review' : name}</button>`;
}
function DayHead({k}) {
  const d = loadDay(k), on = isLogged(d), t = on && dayTotals(d);
  // Today's totals are already at the top of the page.
  const line = d.cheat ? ['Cheat day', (body.days[k] || {}).kg && kilos(body.days[k].kg)].filter(Boolean).join(', ') : k === today() ? '' : [on && `${energy(t.energy_kcal)} ${energyUnit()}`, on && `${grams(t.protein_g)} g protein`, (body.days[k] || {}).kg && kilos(body.days[k].kg)].filter(Boolean).join(', ');
  return html`<div class="dayhead"><div><b>${dayName(k)}</b>${line && html`<small>${line}</small>`}</div>${on && !d.cheat && html`<${ReviewButton} k=${k} w="pill" name=${k === today() ? undefined : 'Review day'}/>`}</div>`;
}
