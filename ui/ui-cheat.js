'use strict';
/* Cheat days: the Eat page switched off for the day, marking one, and what each one did. The working out is in core/weight.js. */
const CHEAT_HI = 'Cheat day, enjoy!';
/** Something on the Eat page that a cheat day switches off: still there, greyed out and out of reach. */
const Off = ({children}) => html`<div class="off" inert aria-hidden="true">${children}</div>`;
const markCheat = (k, on = true) => { setCheat(k, on); if (k === today() && on) { closeSheet(); window.scrollTo({top: 0, behavior: 'smooth'}); } };
/** Today on a laptop, in place of the day's numbers. */
const CheatCard = () => html`<section class="card today" aria-label="Nutrition today"><div class="big"><b>${CHEAT_HI}</b></div><p class="grey" style="margin-top:8px">Nothing to log. Tomorrow starts as usual.</p><button class="more blue" onClick=${() => openSheet('cheat')}>Cheat days</button>${settings.creatine > 0 && html`<${Creatine} day=${loadDay(today())}/>`}</section>`;
const kgOf = v => `${v.toFixed(1)} kg`;
/** What one cheat day did, in a line or two. Someone eating too little overall gets no numbers to make up for. */
function cheatWords(e) {
  const old = dayNo(today()) - dayNo(e.k) > 21, out = [];
  if (!settings.weight) return ['Turn on weigh-ins in Settings and this works out what it did.'];
  if (e.before && e.after) out.push(e.water >= 0.2 ? `About ${kgOf(e.water)} extra on the scale the next morning, mostly water and food still in you. It fades within about a week.` : 'It barely showed on the scale.');
  if (e.ready) { const r = cheatRange(e); if (!lowFuel()) out.push(`Around ${energy(r.mid)} ${energyUnit()} over a usual day, likely between ${energy(r.lo)} and ${energy(r.hi)}. About ${kgOf(r.mid / CHEAT.perKg)} of that stays.`); }
  else if (e.needBefore) out.push("There weren't enough weigh-ins before it to tell how big it was.");
  else if (old) out.push("There weren't enough weigh-ins after it to tell how big it was.");
  else out.push(`Too early to tell how big it was. ${e.needAfter ? `${plural(e.needAfter, 'more weigh-in')} will help${e.needDays > e.needAfter ? `, over the next ${plural(e.needDays, 'day')}` : ''}.` : `Weigh in again in ${plural(e.needDays, 'day')}.`}`);
  return out;
}
function Cheat() {
  const [n, setN] = useState(7), T = today(), on = isCheat(T), facts = cheatFacts(), days = [...facts.days].reverse(), u = facts.usual;
  const about = k => { const d = loadDay(k); return isLogged(d) ? `${energy(dayTotals(d).energy_kcal)} ${energyUnit()} logged` : 'Nothing logged'; };
  return html`<${Sheet} title="Cheat days">
    ${on ? html`<div class="card" style="margin-top:4px"><b class="sb">${CHEAT_HI}</b><p class="grey" style="margin-top:4px">Nothing to log today. Anything you logged earlier is kept.</p></div><button class="btn" style="margin-top:10px" onClick=${() => markCheat(T, false)}>Today isn't a cheat day</button>`
      : html`<p class="grey" style="margin:4px 0 14px">No logging for the day. It stays out of your averages, and nothing is taken off the days after it.</p><button class="btn main" onClick=${() => markCheat(T)}>Make today a cheat day</button>`}
    ${days.length > 0 && html`<h2>What they did</h2>${u && !lowFuel() && html`<div class="card" style="margin-bottom:10px"><b class="sb">Your usual cheat day</b><p style="margin-top:4px">Around ${energy(Math.round(Math.max(0, u.kcal) / 100) * 100)} ${energyUnit()} over a normal day, going by ${u.n} of them.</p></div>`}
      ${days.map(e => html`<div class="card item" key=${e.k}><b class="sb">${dayName(e.k)}</b>${cheatWords(e).map(x => html`<p class="grey" style="margin-top:4px">${x}</p>`)}</div>`)}
      <p class="hint">Worked out from your weigh-ins before and after, so weigh in most mornings. One day is small next to how much weight swings, so the range is wide. It gets closer with each cheat day.</p>`}
    <h2>Mark an earlier day</h2><div class="card tight">${span(shift(T, -1), n).reverse().map(k => html`<${Check} key=${k} id=${`cheat${k}`} name=${dayName(k)} about=${about(k)} on=${isCheat(k)} set=${v => markCheat(k, v)}/>`)}</div>
    ${n < 60 && html`<button class="more blue" onClick=${() => setN(Math.min(60, n + 14))}>Show earlier days</button>`}<//>`;
}
