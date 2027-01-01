'use strict';
/* "Your training": the page for core/report.js, which writes every word and number on it. */
const TONES = {good: 'good', warn: 'warn', grey: 'grey', '': ''};
const RepRows = ({rows}) => html`<div class="card tight">${rows.map(x => html`<div class="f" key=${x.name}><span class="l">${x.name}${x.small && html`<small>${x.small}</small>`}</span><span class=${`rv2 ${TONES[x.tone || '']}`}>${x.value}</span></div>`)}</div>`;
const Meter = ({v, warn, line}) => html`<span class="meter" aria-hidden="true"><i class=${warn ? 'o' : ''} style=${`width:${Math.max(0, Math.min(1, v)) * 100}%`}/>${line !== undefined && html`<u style=${`left:${line * 100}%`}/>`}</span>`;
const Todos = ({list}) => html`<div class="card" style="padding:2px 16px">${list.map((x, i) => html`<div class="todo" key=${x.t}>${list.length > 1 && html`<i>${i + 1}</i>`}<div><b>${x.t}</b><small>${x.s}</small></div></div>`)}</div>`;
const Locks = ({list}) => html`<div class="card" style="padding:2px 16px">${list.map(x => html`<div class="lockq" key=${x.q}><b>${x.q}</b><small>${x.s}</small><${Meter} v=${x.have / x.need}/><em>${x.have} of ${x.need} ${x.unit}</em></div>`)}</div>`;
const Versus = ({c}) => html`<div class="card">${c.rows.map(x => html`<div class="vs" key=${x.k}><b class="sb">${x.name}</b><p><span>${c.name}</span><${Meter} v=${x.pa} warn=${x.behind}/><span>${x.a}</span></p><p><span>The rest</span><${Meter} v=${x.pb}/><span>${x.b}</span></p></div>`)}</div>`;
const SPLIT_HUES = ['#0a8cff', '#7cc0ff', '#2f6fb5', '#6e6e73'];
/** How to log effort, in the way this person's settings ask for it. */
function LogEffort() {
  const rpe = settings.rpe, off = !rpe && settings.askLeft === false;
  return html`<h2>It takes one tap</h2><div class="card"><p>${rpe ? 'After you tick a set, tap how hard it was, from 6 to 10. 8 means you had 2 more reps in you.' : 'After you tick a set, tap how many more you could have done.'}</p>
    ${off && html`<button class="btn main" style="margin-top:14px" onClick=${() => { saveSettings({askLeft: true}); notice('It will ask after your sets'); }}>Ask me after each set</button>`}<p class="hint">Your suggested weights get better too, because a set you've rated tells the model much more.</p></div>`;
}
const RATED = html`<p class="hint">If sets are really that hard, you should slowly lift more. This compares what you say with the weights and reps you do, and only doubts you once time off, sets, sleep and food don't explain it.</p>`;
/** A made-up lifter, for someone whose own report is still locked. */
const EXAMPLE = {example: true, state: 'slack', head: 'Your legs are getting the easy version of you.', lead: "You stop leg sets with 3.5 reps left. Everywhere else you stop with 1.3. The rest of you is trained hard enough to build muscle. Your legs aren't.",
  levels: {Chest: 0.9, Shoulders: 0.85, Triceps: 0.9, Biceps: 0.95, Lats: 0.8, 'Upper back': 0.8, Core: 0.7, Quads: 0.25, Hamstrings: 0.18, Glutes: 0.22, Calves: 0.15},
  compare: {name: 'Legs', rows: [{k: 'left', name: 'Reps left when you stop', a: '3.5', pa: 0.7, b: '1.3', pb: 0.26, behind: true}, {k: 'took', name: 'Took the weight it suggested', a: '64%', pa: 0.64, b: '94%', pb: 0.94, behind: true}, {k: 'kept', name: 'Planned sets you did', a: '77%', pa: 0.77, b: '97%', pb: 0.97, behind: true}, {k: 'sets', name: 'Sets a week for each muscle', a: '3.1', pa: 0.26, b: '10.3', pb: 0.86, behind: true}, {k: 'up', name: 'Stronger over 12 weeks', a: 'No clear change', pa: 0, b: 'Up 6%', pb: 0.6, behind: true}]},
  fixTitle: 'Fix it next leg day', fixes: [{t: 'Stop with 1 or 2 left', s: 'Your last easy one was leg press, 130 kg for 10 with 4 left. You had 14 or so in you.'}, {t: 'Take the weight it gives you', s: 'It asked for 145 kg on leg press. You did 130 kg.'}],
  truth: {rows: [{name: 'Chest', small: 'You say 1.1 left. Weights and reps are up 6% over 11 weeks.', value: 'Adds up', tone: 'good'}, {name: 'Arms', small: 'You say 0.5 left. Weights and reps are flat over 11 weeks.', value: "Doesn't add up", tone: 'warn'}], tell: '', also: ''}};

function Report({s: {example}}) {
  const at = useRef(null), last = useRef({}), on = [training.list, gear.list, settings, body.days, sleepLog.nights, learned, today()];
  // Worked out when the page opens and when something it reads changes, not on every redraw.
  if (!example && !on.every((x, i) => last.current.on && x === last.current.on[i])) last.current = {on, r: trainingReport()};
  const r = example ? EXAMPLE : last.current.r, lit = Object.keys(r.levels).length > 0, open = r.state === 'locked' || r.state === 'early', more = !r.example && r.state !== 'empty';
  // When the ratings are the finding, they're the evidence under the headline. With no effort logged there's nothing to check yet.
  const proof = ['off', 'unsure', 'held'].includes(r.state), ratings = r.truth && r.truth.rows.length > 0 && r.state !== 'locked';
  const jump = id => { const el = at.current.querySelector(`#rp-${id}`); if (el) el.scrollIntoView({behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth'}); }, spots = more ? [['goal', 'Goal'], ['truth', 'Honest?'], ['effort', 'Effort'], ['do', 'What you do'], ['habits', 'Habits'], ['day', 'Good and bad days'], ['model', 'Strength model']].filter(([id]) => ({truth: ratings && !proof, effort: r.dots.rows.length, habits: r.habits.length, day: r.day.length, model: r.knows}[id] ?? true)) : [];
  const total = more ? r.does.sets : 0, most = more ? Math.max(12, ...r.does.week.map(x => x.v)) : 12, scale = 5;
  return html`<${Sheet} title=${html`Your training<small>${r.example ? 'An example. Nobody real' : `Last ${r.weeks} weeks. Goal: ${lowerFirst(r.goal)}`}</small>`}><div class="rp" ref=${at}>
    <div class="card"><${Guy} bg=${CARD} levels=${r.levels} label="How hard you train each muscle, front and back" fallback=${html`<${BodyMap} level=${m => r.levels[m] || null} label="How hard you train each muscle, front and back"/>`} foot=${() => html`<p class="hint">${lit ? 'Brighter means you train it closer to failure' : 'Lights up as you log effort'}</p>`}/></div>
    <h2 class="verdict">${r.head}</h2><p class="lead">${r.lead}</p>
    ${open && html`<button class="btn main" onClick=${() => openSheet('report', {example: true})}>See what a full report looks like</button>`}
    ${proof && html`<${RepRows} rows=${r.truth.rows}/>${r.truth.tell && html`<div class="card"><p>${r.truth.tell}</p></div>`}${RATED}`}
    ${r.compare && !proof && html`<${Versus} c=${r.compare}/>${r.compare.hint && html`<p class="hint">${r.compare.hint}</p>`}`}
    ${r.fixes && r.fixes.length > 0 && html`<h2>${r.fixTitle}</h2><${Todos} list=${r.fixes}/>`}
    ${r.truth && r.truth.also && html`<h2>One more thing</h2><div class="card"><p>${r.truth.also}</p></div>${r.truth.fix && html`<${Todos} list=${[r.truth.fix]}/>`}`}
    ${r.watch && html`<h2>One thing to watch</h2><div class="card"><p>${r.watch}</p></div>`}
    ${r.locks && r.locks.length > 0 && html`<h2>${open ? "What you're missing" : 'Still locked'}</h2><${Locks} list=${r.locks}/>${!open && r.missed > 0 && html`<p class="hint">${countOf(r.missed, 'set')} in ${r.weeks} weeks had no effort logged.</p>`}`}
    ${more && (open || r.missed > 0) && html`<${LogEffort}/>`}
    ${spots.length > 0 && html`<nav class="jump" aria-label="Jump to">${spots.map(([id, t]) => html`<button class="pill" key=${id} onClick=${() => jump(id)}>${t}</button>`)}</nav>`}
    ${more && html`<h2 id="rp-goal">${r.trackTitle}</h2><${RepRows} rows=${r.track}/>`}
    ${ratings && !proof && html`<h2 id="rp-truth">Do your ratings add up?</h2><${RepRows} rows=${r.truth.rows}/>${r.truth.tell && html`<div class="card"><p>${r.truth.tell}</p></div>`}${RATED}`}
    ${more && html`
      ${r.dots.rows.length > 0 && html`<h2 id="rp-effort">How hard you push</h2><div class="card"><p class="sb">Reps left when you stop</p><p class="hint" style="margin:2px 0 12px">The blue band is the aim: ${r.dots.text}. Further left is closer to failure</p><div class="mrows">${r.dots.rows.map(x => html`<div key=${x.name}><span>${x.name}</span><span class="dotline" aria-hidden="true"><u style=${`left:${r.dots.band[0] / scale * 100}%;width:${(r.dots.band[1] - r.dots.band[0]) / scale * 100}%`}/><i class=${x.v > r.dots.band[1] + REPORT.over ? 'o' : ''} style=${`left:${x.v / scale * 100}%`}/></span><span>${num1(x.v)}</span></div>`)}</div><p class="hint">${r.dots.hint}</p></div>`}
      <h2 id="rp-do">What you do</h2><div class="card"><p class="read" style="margin:0"><b>${total}</b> <span class="grey">${total === 1 ? 'set' : 'sets'} in ${countOf(r.does.workouts, 'workout')}${r.does.minutes ? `, about ${r.does.minutes} min each` : ''}</span></p>
        ${total > 0 && html`<div class="split" style="margin-top:14px" aria-hidden="true">${r.does.parts.map((x, i) => x.n > 0 && html`<i style=${`flex:${x.n};background:${SPLIT_HUES[i]}`}/>`)}</div><div class="kinds">${r.does.parts.map((x, i) => html`<div key=${x.name}><small><span class="sw" style=${`background:${SPLIT_HUES[i]}`}/>${x.name}</small>${Math.round(x.n / total * 100)}%</div>`)}</div>`}</div>
      ${r.does.week.length > 0 && html`<div class="card"><p class="sb">Sets a week</p><p class="hint" style="margin:2px 0 12px">Helping muscles count as half${r.does.line ? `. The white line is ${r.does.line}` : ''}</p><div class="mrows">${r.does.week.map(x => html`<div key=${x.name}><span>${x.name}</span><${Meter} v=${x.v / most} warn=${r.does.line && x.v < r.does.line * 0.7} line=${r.does.line ? r.does.line / most : undefined}/><span>${num1(x.v)}</span></div>`)}</div></div>`}
      ${r.does.rows.length > 0 && html`<${RepRows} rows=${r.does.rows}/>`}
      ${r.habits.length > 0 && html`<h2 id="rp-habits">Your habits</h2><${RepRows} rows=${r.habits}/>`}
      ${r.day.length > 0 && html`<h2 id="rp-day">Good and bad days</h2><${RepRows} rows=${r.day}/><p class="hint">These go together in your workouts. That isn't proof that one causes the other.</p>`}
      ${r.knows && html`<h2 id="rp-model">What your strength model knows</h2><div class="card"><p>${r.knows.accuracy}</p></div>${[r.knows.lifts, r.knows.muscles, r.knows.pairs, r.knows.moved].map(l => l.length > 0 && html`<${RepRows} rows=${l}/>`)}${r.knows.balance && html`<p class="hint">${r.knows.balance}</p>`}`}
      <h2>How this works</h2><div class="card"><p>No AI wrote this. It's worked out from what you log, so the same workouts always give the same answer.</p><p class="hint">It only calls a muscle out after ${REPORT.weeks} weeks, with effort logged on at least ${REPORT.effort} sets, and when you're behind your own other muscles on at least ${REPORT.behind} of the 5 measures. It only doubts your ratings after ${REPORT.stall} weeks, going by weights and reps alone. Sets on a machine it doesn't know yet don't count against you.</p>
        <p class="hint">Aims come from the <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC12965823" target="_blank" rel="noopener">2026 ACSM guidance</a> on weekly sets, a <a href="https://rke.abertay.ac.uk/en/publications/exploring-the-dose-response-relationship-between-estimated-resist/" target="_blank" rel="noopener">2024 analysis</a> of how close to failure to train, a <a href="https://pubmed.ncbi.nlm.nih.gov/34542869/" target="_blank" rel="noopener">2021 review</a> of how well people judge reps left, and a <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC7448836/" target="_blank" rel="noopener">15-year study</a> of how fast strength grows. The cut-offs between them are Lungebox's own.</p></div>`}</div><//>`;
}
/** The report's own row: its headline, worked out once the page is up so it never holds it back. */
function ReportCard() {
  const [r, setR] = useState(null), ready = tracked().some(hasSets);
  useEffect(() => { if (!ready) return setR(null); const t = setTimeout(() => setR(trainingReport()), 60); return () => clearTimeout(t); }, [training.list, gear.list, settings, body.days, sleepLog.nights, learned, today()]);
  if (!ready) return null;
  return html`<button class="card repcard" onClick=${() => openSheet('report')}><span><small>Your training</small><b>${r ? r.head.replace(/\.$/, '') : 'How hard you really train'}</b><small>${r ? r.line : 'Working it out'}</small></span><${Icon} n="next" s=${20}/></button>`;
}
