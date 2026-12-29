'use strict';
/* The morning check-in, body tracking and first-time setup. */

/* ---------- body fat, however you measure it ---------- */
const tapeOf = v => Object.fromEntries(['neck', 'waist', 'hip'].filter(k => v[k]).map(k => [k, v[k]]));
const fatOf = (v, sex, height) => (v.method === 'tape' ? tapeFat({sex, height, neck: v.neck, waist: v.waist, hip: v.hip}) : v.method === 'look' ? (v.look === null || v.look === undefined ? null : lookFat(v.look, sex)) : v.method && v.pct >= 3 && v.pct <= 60 ? v.pct : null);
/** v = {method, pct, look, neck, waist, hip}. Used by setup and the check-in, so both offer the same ways.
 *  The tape formula needs sex and height, so ask is set when it should ask for whichever is missing, right where they're used. */
function FatPicker({v, set, sex, height, none, ask}) {
  const tape = v.method === 'tape' ? fatOf(v, sex, height) : null, last = m => { const k = Object.keys(body.days).filter(k => k !== today() && (body.days[k].fat || {}).method === m).sort().pop(); return k ? `Last time: ${body.days[k].fat.pct}%, ${dayName(k)}. ` : ''; };
  const cm = (id, name, k, lo, hi) => html`<${Num} id=${id} name=${name} unit="cm" v=${v[k] || ''} set=${x => set({[k]: x})} lo=${lo} hi=${hi}/>`;
  return html`${found.fat && html`<button class="btn" style="margin-bottom:12px" onClick=${() => set({method: 'scale', pct: found.fat})}>Use ${found.fat}% from Health Connect</button>`}
    <${Choice} on=${!v.method} name=${none} pick=${() => set({method: ''})}/>
    ${FAT_METHODS.map(x => html`<${Choice} on=${v.method === x.id} name=${x.name} about=${`${last(x.id)}${x.about} Usually within ${x.give} points.`} pick=${() => set({method: x.id})}/>
      ${v.method === x.id && html`<div class="inset">${x.input ? html`<div class="card tight"><${Num} id="pfat" name="Body fat" unit="%" v=${v.pct} set=${pct => set({pct})} lo=${3} hi=${60}/></div>`
        : x.id === 'tape' ? html`${ask && html`<${Seg} name="Sex" items=${[['m', 'Male'], ['f', 'Female']]} on=${sex} pick=${sex => set({sex})}/>${!sex && html`<p class="hint" style="margin:0 0 10px">The formula is different for men and women.</p>`}`}${sex && html`<p class="hint" style="margin:0 0 10px">Relaxed, tape snug but not tight. Neck: just below the Adam's apple. Waist: ${sex === 'f' ? 'the narrowest point. Hips: the widest point.' : 'level with your belly button.'}</p><div class="card tight">${cm('pn', 'Neck', 'neck', 20, 70)}${cm('pw', 'Waist', 'waist', 40, 200)}${sex === 'f' && cm('ph', 'Hips', 'hip', 50, 220)}${ask && html`<${Num} id="pth" name="Your height" unit="cm" v=${height} set=${height => set({height})} lo=${120} hi=${230}/>`}</div>
          ${tape ? html`<p style="margin-top:12px"><b class="sb">About ${tape}%</b> <span class="grey">Measure the same way each time to see change.</span></p>` : !height ? html`<p class="hint warn">Add your height too, the formula needs it.</p>` : v.neck && v.waist && (sex !== 'f' || v.hip) ? html`<p class="hint warn">Those numbers don't add up. Check them and try again.</p>` : ''}`}`
        : html`${FAT_LOOKS.map(([t], i) => html`<${Choice} on=${v.look === i} name=${t} pick=${() => set({look: i})}/>`)}<p class="hint">A guess is only kept as a note. It isn't accurate enough to change your goals.</p>`}</div>`}`)}`;
}

/* ---------- morning check-in ---------- */
const FEEL = {energy: ['Drained', 'Low', 'OK', 'Good', 'Great'], soreness: ['None', 'A little', 'Some', 'Sore', 'Very sore']};
const checkLine = (d, all) => [all && d.period && 'period started', all && d.cycleDay && `cycle day ${d.cycleDay}`, d.kg && `${d.approx ? 'about ' : ''}${kilos(d.kg)}`, d.fat && `${d.fat.pct}% body fat`, d.sleep !== undefined && `slept ${d.sleep} h`, d.energy && `energy ${FEEL.energy[d.energy - 1].toLowerCase()}`, d.soreness > 1 && `soreness: ${FEEL.soreness[d.soreness - 1].toLowerCase()}`].filter(Boolean).join(', ');
function Morning() {
  const d = body.days[today()];
  const done = d && d.at, said = done ? checkLine(d) : d && d.kg ? `${kilos(d.kg)} saved` : '';
  return html`<button class=${'card morning' + (done ? ' did' : '')} onClick=${() => openSheet('checkin', {k: today()})}><${Icon} n="sun" s=${22}/><span><b>Check-in</b>${said && html`<small>${said}</small>`}</span>${done ? html`<${Icon} n="check" s=${20}/>` : html`<em>Start</em>`}</button>`;
}
const TAPES = [['neck', 'Neck', 20, 70], ['waist', 'Waist', 40, 200], ['hip', 'Hips', 50, 220], ['chest', 'Chest', 50, 220], ['arm', 'Upper arm', 15, 80], ['thigh', 'Thigh', 25, 120]];
const Part = ({name, note, open, children}) => { const [o, setO] = useState(open); return html`<section class="part"><button aria-expanded=${o} onClick=${() => setO(!o)}><span><b>${name}</b><small>${note}</small></span><${Icon} n=${o ? 'close' : 'plus'} s=${20}/></button>${o && html`<div>${children}</div>`}</section>`; };
function CheckIn({s: {k}}) {
  const old = body.days[k] || {}, before = lastBody('kg', shift(k, -1)), tall = lastBody('height', k), h0 = old.height || (tall && tall.v) || (profile || {}).height || '';
  const [d, setD] = useState({sex: (profile || {}).sex || '', kg: old.kg || '', approx: !!old.approx, sleep: old.sleep ?? '', energy: old.energy || 0, soreness: old.soreness || 0, note: old.note || '', height: h0, period: !!old.period, cycleDay: old.cycleDay || '', tape: old.tape || {}, method: old.fat ? old.fat.method : '', pct: old.fat ? old.fat.pct : '', look: null}), set = o => setD(x => ({...x, ...o}));
  const fatIn = {...d, neck: d.tape.neck || '', waist: d.tape.waist || '', hip: d.tape.hip || ''}, {sex} = d, [askMe] = useState(!d.sex || !h0), pct = fatOf(fatIn, sex, d.height), [raw, setRaw] = useState(d.kg ? String(d.kg) : ''), bad = raw.trim() !== '' && !okWeight(parse(raw));
  const nudge = by => { const v = Math.round(((parse(raw) || (before && before.v) || 75) + (raw.trim() ? by : 0)) * 10) / 10; setRaw(String(v)); set({kg: v}); };
  const setFat = o => { const {neck, waist, hip, ...rest} = o, t = {neck, waist, hip}, some = Object.fromEntries(Object.entries(t).filter(([, v]) => v !== undefined)); set({...rest, ...(Object.keys(some).length ? {tape: {...d.tape, ...some}} : {})}); };
  const tapes = Object.fromEntries(Object.entries(d.tape).filter(([, v]) => v > 0)), badTall = d.height && (d.height < 120 || d.height > 230), badTape = TAPES.some(([id, , lo, hi]) => tapes[id] && (tapes[id] < lo || tapes[id] > hi)), diff = !bad && parse(raw) && before ? Math.round((parse(raw) - before.v) * 10) / 10 : null;
  const kept = d.method === 'look' && d.look === null && old.fat && old.fat.method === 'look' ? old.fat : null;
  const save = () => {
    const kg = raw.trim() ? parse(raw) : null;
    editBody(k, {...(kg === null && !old.kg ? {} : {kg, approx: d.approx}), sleep: d.sleep === '' ? null : d.sleep, energy: d.energy || null, soreness: d.soreness || null, note: d.note.trim(), ...(settings.cycle ? {period: d.period || null, cycleDay: d.cycleDay >= 1 && d.cycleDay <= 90 ? Math.round(d.cycleDay) : null} : {}), fat: kept || (pct ? {pct, method: d.method} : null), tape: Object.keys(tapes).length ? tapes : null, ...(d.height && d.height !== h0 ? {height: d.height} : {}), at: old.at || Date.now()});
    // Kept for next time, and for setup if that hasn't been done yet.
    const was = profile || {}, more = {...(sex && sex !== was.sex ? {sex} : {}), ...(d.height && !was.height ? {height: d.height} : {}), ...(pct && d.method !== 'look' && k === today() ? {fat: {pct, method: d.method}} : {})};
    if (Object.keys(more).length) saveProfile({...was, ...more});
    closeSheet();
    notice('Check-in saved');
  };
  return html`<${Sheet} title=${k === today() ? 'Check-in' : `Check-in, ${dayName(k)}`} foot=${html`<button class="btn main" disabled=${bad || badTape || badTall} onClick=${save}>Save check-in</button>`}>
    <div class="card tight" style="margin-bottom:12px"><div class="f"><label for="ck">Day</label><input id="ck" class="when" type="date" max=${today()} value=${k} onChange=${e => e.target.value && e.target.value <= today() && swapSheet('checkin', {k: e.target.value})}/></div></div>
    <section class="bigw"><label for="kg">Weight</label><div><button aria-label="0.1 kg less" onClick=${() => nudge(-0.1)}>−</button><span><input id="kg" inputmode="decimal" autocomplete="off" placeholder=${before ? String(before.v) : '0.0'} value=${raw} onInput=${e => { setRaw(e.target.value); set({kg: parse(e.target.value) || ''}); }}/>kg</span><button aria-label="0.1 kg more" onClick=${() => nudge(0.1)}>+</button></div>
      <p class=${bad ? 'warn' : 'grey'}>${bad ? 'Enter a weight between 30 and 300 kg' : diff !== null ? `${diff > 0 ? '+' : diff < 0 ? '−' : ''}${diff ? Math.abs(diff).toFixed(1) : 'Same'}${diff ? ' kg' : ' as'} ${diff ? 'since' : ''} ${dayName(before.k).toLowerCase()}. Day-to-day swings are mostly water` : 'Best after the toilet and before breakfast'}</p>
      <${Seg} name="How exact" items=${[['x', 'Exact'], ['a', 'About']]} on=${d.approx ? 'a' : 'x'} pick=${v => set({approx: v === 'a'})}/>${d.approx && html`<p class="hint" style="margin-top:0">Saved, but left out of your trend.</p>`}</section>
    <h2>Sleep</h2><div class="card tight"><div class="f"><span class="l">Hours slept</span><span class="near"><button aria-label="Less sleep" onClick=${() => set({sleep: Math.max(0, (d.sleep === '' ? 8 : d.sleep) - 0.5)})}>−</button><b>${d.sleep === '' ? '–' : `${d.sleep} h`}</b><button aria-label="More sleep" onClick=${() => set({sleep: Math.min(16, (d.sleep === '' ? 7 : d.sleep) + 0.5)})}>+</button></span></div></div>
    ${[['energy', 'Energy'], ['soreness', 'Soreness']].map(([id, name]) => html`<h2>${name}</h2><div class="feel" role="group" aria-label=${name}>${FEEL[id].map((t, i) => html`<button class=${d[id] === i + 1 ? 'on' : ''} aria-pressed=${d[id] === i + 1} onClick=${() => set({[id]: d[id] === i + 1 ? 0 : i + 1})}>${t}</button>`)}</div>`)}
    ${settings.cycle && html`<h2>Cycle</h2><div class="card tight"><${Check} id="per" name="Period started today" on=${d.period} set=${period => set({period})}/><${Num} id="cd1" name="Cycle day" unit="" v=${d.cycleDay} set=${cycleDay => set({cycleDay})} lo=${1} hi=${90}/></div><p class="hint">Optional. Only noted, never used to predict or advise.</p>`}
    <h2>When you have time</h2>
    <${Part} name="Body fat" open=${!!old.fat} note=${pct ? `${pct}% today` : (lastBody('fat', shift(k, -1)) ? `Last: ${lastBody('fat', shift(k, -1)).v.pct}%, ${dayName(lastBody('fat', shift(k, -1)).k)}` : 'Tape, scale, calipers, DEXA or a guess')}><${FatPicker} v=${fatIn} set=${setFat} sex=${sex} height=${d.height} ask=${askMe} none="Not today"/><//>
    <${Part} name="Measurements" open=${false} note=${Object.keys(tapes).length ? plural(Object.keys(tapes).length, 'measurement') : 'Waist, chest, arms, thighs'}><div class="card tight">${TAPES.map(([id, name, lo, hi]) => html`<${Num} id=${'t' + id} name=${name} unit="cm" v=${d.tape[id] || ''} set=${v => set({tape: {...d.tape, [id]: v}})} lo=${lo} hi=${hi}/>`)}</div><//>
    <${Part} name="Height" open=${false} note=${d.height ? `${d.height} cm` : 'Not set'}><div class="card tight"><${Num} id="ht" name="Height" unit="cm" v=${d.height} set=${height => set({height})} lo=${120} hi=${230}/></div><//>
    <h2>Note</h2><textarea class="text" aria-label="Note" placeholder="Anything worth remembering about today" value=${d.note} onInput=${e => set({note: e.target.value})}/>
    ${old.at || old.kg ? html`<div style="margin-top:12px"><${Sure} text="Delete this check-in" act=${() => { const gone = Object.fromEntries(Object.keys(old).map(x => [x, null])); editBody(k, gone); closeSheet(); }}/></div>` : ''}<//>`;
}

/* ---------- weight trend ---------- */
const signed = v => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(2)} kg`;
/** The weekly change you're after, in words. */
function aimText(kg) {
  const [lo, hi] = weightTarget(settings.aim, kg), n = v => Math.abs(v).toFixed(1);
  return {gain: `gaining ${n(lo)} to ${n(hi)} kg a week`, lose: `losing ${n(hi)} to ${n(lo)} kg a week`, recomp: `holding steady or losing up to ${n(lo)} kg a week`}[settings.aim] || 'staying about the same';
}
function adviceText({trend, eaten, advice}) {
  const aim = aimText(trend.ready ? trend.avg : 0), kc = v => `${energy(v)} ${energyUnit()}`, losing = settings.aim === 'lose' || settings.aim === 'recomp', low = losing ? 'Losing faster than your aim of' : 'Below your aim of', high = settings.aim === 'lose' ? 'Losing slower than your aim of' : settings.aim === 'recomp' ? 'Gaining, when your aim is' : 'Faster than your aim of';
  return {
    wait: `Weigh in a few times a week. The trend needs ${[trend.needCount && `${trend.needCount} more ${trend.needCount === 1 ? 'weigh-in' : 'weigh-ins'}`, trend.needDays && `${trend.needDays} more ${trend.needDays === 1 ? 'day' : 'days'}`].filter(Boolean).join(' over ')}.`,
    good: `Right on track. You're aiming for ${aim}, so keep your calories where they are.${settings.aim === 'recomp' ? " Muscle up and fat down can cancel out on the scale, so check your waist and your lifts too." : ''}`,
    slow: `${low} ${aim}. Set a calorie goal and it can suggest a change.`, fast: `${high} ${aim}.`,
    log: `Outside your aim of ${aim}, but only ${advice.days} of the last 14 days are logged in full. Log a few more before changing anything.`,
    eat: `${low} ${aim}, and you're averaging ${kc(eaten)}, under your ${kc(settings.goals.energy_kcal || 0)} goal. Try reaching that first.`,
    over: `${high} ${aim}. You're averaging ${kc(eaten)}, over your goal, so try sticking closer to it first.`,
    raise: losing ? `${low} ${aim}, even though you're eating to your goal. Eating a little more helps keep your muscle.` : `${low} ${aim}, even though you're reaching your calories. A small increase should help.`,
    lower: losing ? `${high} ${aim}, even though you're eating to your goal. A small cut should help.` : `${high} ${aim}. The extra is more likely to be fat than muscle, so a small cut makes sense.`,
    held: `${high} ${aim}. Eating less isn't suggested ${advice.why === 'young' ? 'under 18' : "when you're this light for your height"}. Talk to a doctor or dietitian first.`,
    water: `${high} ${aim}, but creatine can add water weight in the first month. Give it time before changing anything.`,
  }[advice.kind];
}
/** Why a calorie goal isn't as low as the aim would suggest. */
const heldText = {light: "You're already light for your height, so this keeps you at maintenance rather than cutting. If you want to lose weight, talk to a doctor or dietitian first.", floor: "This stops at the lowest that's sensible without medical advice, so any loss will be slower."};
function WeightCard() {
  const list = weighIns(weights()), T = dayNo(today());
  if (!list.length) return html`<h2>Weight</h2><div class="card"><p class="grey">Add your weight in a few check-ins a week and your trend will show here.</p></div>`;
  const w = list.filter(x => x.d > T - 56), st = weightStatus(), avg = weekAverage(list, T), {trend, advice} = st;
  return html`<h2>Weight</h2><section class="card"><p class="read"><b>${avg ? kilos(avg) : kilos(list[list.length - 1].kg)}</b> <span class="grey">${avg ? '7-day average' : `last weigh-in, ${dayName(list[list.length - 1].k)}`}</span></p>
      <${Line} rows=${w.map(x => ({t: x.d, v: weekAverage(list, x.d), label: dayName(x.k)}))} dots=${w.map(x => ({t: x.d, v: x.kg}))} fmt=${kilos} label="Weight, 7-day average" date=${dayDate}/>
      ${w.length > 1 && html`<div class="legend"><span><i style="background:#0a8cff"/>7-day average</span><span><i style="width:7px;height:7px;border-radius:50%;background:#7c7c82"/>Weigh-ins</span></div>`}
      ${trend.ready && html`<p style="margin-top:12px"><b style="font-weight:600">${signed(trend.perWeek)} a week</b> <span class="grey">over ${trend.span + 1} days</span></p>`}
      <p class=${trend.ready ? '' : 'grey'} style="margin-top:8px">${adviceText(st)}</p>
      ${advice.to && html`<button class="btn" style="background:var(--raise);margin-top:12px" onClick=${() => setCalories(advice.to)}>Change goal to ${energy(advice.to)} ${energyUnit()}</button>`}</section>`;
}

/** Progress, Body. */
function BodyPart() {
  const keys = Object.keys(body.days).sort(), [n, setN] = useState(10), month = shift(today(), -30), recent = keys.filter(k => k > month), avg = f => { const v = recent.map(k => body.days[k][f]).filter(x => x !== undefined); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const methods = FAT_METHODS.map(m => ({m, rows: keys.filter(k => body.days[k].fat && body.days[k].fat.method === m.id).map(k => ({t: dayNo(k), v: body.days[k].fat.pct, label: dayName(k)}))})).filter(x => x.rows.length);
  const tapes = TAPES.map(([id, name]) => { const ks = keys.filter(k => (body.days[k].tape || {})[id]); return {name, ks, first: ks.length && body.days[ks[0]].tape[id], last: ks.length && body.days[ks[ks.length - 1]].tape[id]}; }).filter(x => x.ks.length), sleep = avg('sleep'), en = avg('energy');
  return html`<button class="btn main" onClick=${() => openSheet('checkin', {k: today()})}>${(body.days[today()] || {}).at ? "Edit today's check-in" : 'Check-in'}</button>
    <${WeightCard}/>
    ${methods.map(({m, rows}) => html`<h2>Body fat, ${m.name.toLowerCase()}</h2><div class="card"><p class="read"><b>${rows[rows.length - 1].v}%</b> <span class="grey">${rows[rows.length - 1].label}</span></p><${Line} rows=${rows} fmt=${v => `${v}%`} label="Body fat" date=${dayDate}/><p class="hint">Usually within ${m.give} points, so look for a trend over months.</p></div>`)}
    ${tapes.length > 0 && html`<h2>Measurements</h2><div class="card tight">${tapes.map(t => html`<div class="f"><span class="l">${t.name}<small>${dayName(t.ks[t.ks.length - 1])}</small></span><span style="text-align:right">${t.last} cm${t.ks.length > 1 && html`<small>${t.last === t.first ? 'no change' : `${t.last > t.first ? '+' : '−'}${Math.abs(t.last - t.first).toFixed(1)} cm since ${dayName(t.ks[0])}`}</small>`}</span></div>`)}</div>`}
    ${(sleep !== null || en !== null) && html`<h2>Last 30 days</h2><div class="card total three" style="margin-top:0">${sleep !== null && html`<div class="stat"><small>Sleep</small>${sleep.toFixed(1)} h</div>`}${en !== null && html`<div class="stat"><small>Energy</small>${FEEL.energy[Math.round(en) - 1]}</div>`}<div class="stat"><small>Check-ins</small>${recent.length}</div></div>`}
    ${keys.length > 0 && html`<h2>Check-ins</h2><div class="card tight">${[...keys].reverse().slice(0, n).map(k => html`<button class="f lk" key=${k} onClick=${() => openSheet('checkin', {k})}><span class="l">${dayName(k)}<small>${checkLine(body.days[k], true) || 'Measurements only'}</small></span><${Icon} n="next" s=${18}/></button>`)}${keys.length > n && html`<button class="more blue" onClick=${() => setN(n + 30)}>Show more</button>`}</div>`}`;
}

/** What you don't eat. Saved as you change it. */
function DietPicker() {
  const on = settings.diet || [], turn = id => saveSettings({diet: on.includes(id) ? on.filter(x => x !== id) : [...on, id]});
  return html`<div class="pills" role="group" aria-label="Diet">${DIETS.map(([id, t]) => html`<button class=${'pill ' + (on.includes(id) ? 'on' : '')} key=${id} aria-pressed=${on.includes(id)} onClick=${() => turn(id)}>${t}</button>`)}</div>
    <input class="text" style="margin-top:10px" aria-label="Foods you avoid" placeholder="Anything else, such as mushrooms" defaultValue=${settings.avoid} onChange=${e => saveSettings({avoid: e.target.value.trim()})}/>
    <p class="hint">Used when it suggests food. It's a preference, not an allergy check, so always read the packet.</p>`;
}
/* ---------- you: everything about you on one page, saved as you change it ---------- */
function GoalList({plan}) {
  return html`<div class="card tight" style="margin-top:12px">${NUTRIENTS.slice(1).filter(x => plan.goals[x.k]).map(x => html`<div class="f"><span class="l">${x.name}<small>${{protein_g: `On target from ${amount(x, rangeOf(x.k, plan.goals[x.k], (lastBody('kg') || {}).v || (profile || {}).weight).lo)}`, carbs_g: 'Flexible, fills the rest', fat_g: 'About 28% of calories', fibre_g: 'Australian target. Build up gradually', saturated_fat_g: 'Under 10% of calories', sodium_mg: 'Australian target'}[x.k]}</small></span>${settings.goals[x.k] && Math.round(settings.goals[x.k]) !== plan.goals[x.k] ? html`<span class="grey">${amount(x, settings.goals[x.k])} →</span>` : ''}<b style="font-weight:600">${amount(x, plan.goals[x.k])}</b></div>`)}</div>
        <p class="hint">${plan.usesLean ? 'Based on your lean mass (Cunningham formula), your day and your training.' : 'Based on your size and age (Mifflin-St Jeor formula), your day and your training.'} It's a starting point. After two weeks of weigh-ins, your own trend is better than any formula.</p>
        <p class="hint">If you're pregnant, have a kidney condition or diabetes, or have had an eating disorder, talk to your doctor or a dietitian before using these.</p>`;
}
/** A number that saves when you leave the box, and goes back to what it was if it can't be right. */
const SavedNum = ({id, name, unit, v, lo, hi, save}) => html`<div class="f"><label for=${id}>${name}</label><input id=${id} key=${`${id}${v}`} inputmode="decimal" placeholder="Not set" defaultValue=${v ? String(v) : ''} onChange=${e => { const x = parseFloat(e.target.value.replace(',', '.')); if (x >= lo && x <= hi) save(x); else e.target.value = v ? String(v) : ''; }}/><em>${unit}</em></div>`;
function You() {
  const p = {sex: '', day: 'mix', sessions: 3, ...profile}, kg = lastBody('kg'), fat = lastBody('fat'), weight = kg ? kg.v : p.weight, save = o => saveProfile({...p, weight, approx: false, ...o}, false);
  const [open, setOpen] = useState(false), [f, setF] = useState({method: fat ? fat.v.method : '', pct: fat ? fat.v.pct : '', neck: '', waist: '', hip: '', ...(lastBody('tape') || {v: {}}).v, look: null});
  const me = {...p, weight, aim: settings.aim, fat: fat ? fat.v : null}, plan = startingGoals(me), missing = ['age', 'height', 'weight'].filter(k => !me[k]);
  const goals = plan && Object.fromEntries(Object.entries(plan.goals).filter(([, v]) => v)), same = plan && Object.entries(goals).every(([k, v]) => Math.abs((settings.goals[k] || 0) - v) < 1), had = Object.values(settings.goals).some(Boolean);
  const setFat = o => { const v = {...f, ...o}; setF(v); if (o.sex) save({sex: o.sex}); if (o.height) save({height: o.height}); const pct = v.method && fatOf(v, o.sex || p.sex, o.height || p.height); if (pct) { editBody(today(), {fat: {pct, method: v.method}, ...(v.method === 'tape' ? {tape: {...((body.days[today()] || {}).tape || {}), ...tapeOf(v)}} : {})}); saveProfile({...profile, fat: {pct, method: v.method}}); } };
  const use = () => { const {energy_kcal, ...rest} = goals; saveSettings({goals: {...settings.goals, ...rest}}); setCalories(energy_kcal); };
  return html`<${Sheet} title="You"><p class="grey" style="margin:4px 0 12px">Changes save as you make them.</p>
    <div class="card tight"><${SavedNum} id="page" name="Age" unit="" v=${p.age} lo=${13} hi=${100} save=${age => save({age})}/>
      <${SavedNum} id="pht" name="Height" unit="cm" v=${p.height} lo=${120} hi=${230} save=${height => save({height})}/>
      <${SavedNum} id="pwt" name="Weight" unit="kg" v=${weight} lo=${35} hi=${300} save=${x => { save({weight: x}); editBody(today(), {kg: x, approx: false}); }}/></div>
    ${kg && html`<p class="hint">Weight is your latest weigh-in, ${dayName(kg.k).toLowerCase() === 'today' ? 'today' : dayName(kg.k)}. Changing it logs a new one for today.</p>`}${p.age && p.age < 18 && html`<p class="hint warn">The suggested goals are for adults. If you're under 18, set goals with a doctor or dietitian instead.</p>`}
    <h2>Sex</h2><div class="pills">${[['m', 'Male'], ['f', 'Female'], ['', 'Rather not say']].map(([id, t]) => html`<button class=${'pill ' + (p.sex === id ? 'on' : '')} aria-pressed=${p.sex === id} onClick=${() => save({sex: id})}>${t}</button>`)}</div>${!p.sex && html`<${AvatarPick} on=${settings.avatar || 'male'} pick=${avatar => saveSettings({avatar})}/>`}
    <h2>Aim</h2><div class="pills">${AIMS.map(a => html`<button class=${'pill ' + (settings.aim === a.id ? 'on' : '')} key=${a.id} aria-pressed=${settings.aim === a.id} onClick=${() => saveSettings({aim: a.id})}>${a.name}</button>`)}</div><p class="hint">${aimOf(settings.aim).hint}</p>
    <h2>Anything you don't eat?</h2><${DietPicker}/>
    <h2>Outside the gym</h2><div class="pills">${DAYS.map(d => html`<button class=${'pill ' + (p.day === d.id ? 'on' : '')} key=${d.id} aria-pressed=${p.day === d.id} onClick=${() => save({day: d.id})}>${d.name}</button>`)}</div>
    <h2>Gym sessions a week</h2><div class="pills">${[0, 1, 2, 3, 4, 5, 6, 7].map(x => html`<button class=${'pill num ' + (p.sessions === x ? 'on' : '')} aria-pressed=${p.sessions === x} onClick=${() => save({sessions: x})}>${x}</button>`)}</div>
    <${SportFields} p=${p} set=${save}/>
    <h2>Body fat</h2><section class="part" style="margin:0"><button aria-expanded=${open} onClick=${() => setOpen(!open)}><span><b>${fat ? `${fat.v.pct}%` : 'Not set'}</b><small>${fat ? `${fat.v.method === 'look' ? 'Rough guess, ' : ''}${dayName(fat.k)}` : 'Optional'}</small></span><${Icon} n=${open ? 'close' : 'plus'} s=${20}/></button>${open && html`<div><${FatPicker} v=${f} set=${setFat} sex=${p.sex} height=${p.height} ask=${!p.sex} none="No new reading"/></div>`}</section>
    <h2>Suggested daily goals</h2>${plan ? html`<div class="card"><p class="read" style="margin:0"><b style="font-size:30px">${energy(plan.goals.energy_kcal)}</b> <span class="grey">${energyUnit()}</span></p><p class="grey">${settings.goals.energy_kcal && !same ? `Yours is ${energy(settings.goals.energy_kcal)} now. ` : ''}Likely between ${energy(plan.low)} and ${energy(plan.high)}.</p>${plan.held && html`<p class="warn" style="margin-top:8px">${heldText[plan.held]}</p>`}</div>
      ${same ? html`<p class="hint good">These are the goals you're using.</p>` : html`<button class="btn main" style="margin-top:12px" onClick=${use}>${had ? 'Switch to these goals' : 'Use these goals'}</button>${had && html`<p class="hint">Your goals stay as they are unless you switch.</p>`}`}<${GoalList} plan=${plan}/><${GoalWhy} plan=${plan} aim=${settings.aim} kg=${weight}/>`
      : html`<p class="grey">${missing.length ? `Add your ${missing.join(' and ')} to see these.` : 'These need an adult age.'}</p>`}<//>`;
}

/** How the protein figure was worked out, and how fast weight should move. */
function GoalWhy({plan, aim, kg}) {
  const [lo, hi] = weightTarget(aim, kg), n = v => Math.abs(v).toFixed(1), per = String(+(plan.goals.protein_g / plan.reference).toFixed(1));
  const pace = {lose: `Expect to lose about ${n(hi)} to ${n(lo)} kg a week.`, gain: `Expect to gain about ${n(lo)} to ${n(hi)} kg a week.`, recomp: `Expect your weight to hold or drift down, by up to ${n(lo)} kg a week.`}[aim] || 'Expect your weight to stay about the same.';
  return html`<p class="hint why">Protein is about ${per} g for each kg of ${plan.reference} kg${plan.reference < Math.round(kg) ? ', a reference weight for your height, as body fat needs little' : ''}. ${pace}</p>`;
}
/** Leaving the first questions, by Skip or Back, means they aren't asked again. */
const leaveSetup = () => { saveSettings({setupDone: true}); closeSheet(); };
/* ---------- first run: the same questions, one at a time ---------- */
function Setup() {
  const old = profile || {}, [step, setStep] = useState(0);
  const [p, setP] = useState({sex: '', age: '', height: '', weight: '', day: 'mix', sessions: 3, sport: 0, sportMins: 60, sportName: '', approx: true, ...old, aim: settings.aim, ...(!old.approx && lastBody('kg') ? {weight: lastBody('kg').v} : {}), fat: null, method: old.fat ? old.fat.method : '', pct: old.fat ? old.fat.pct : '', neck: '', waist: '', hip: '', ...(lastBody('tape') || {v: {}}).v, look: null});
  const set = o => setP({...p, ...o});
  // Approximate mode shows a starting value before it is touched, so use what is on screen.
  const near = {age: [p.age, 25, 5], height: [p.height, 175, 5], weight: [p.weight, 75, 5]}, val = k => { const [v, start, by] = near[k]; return p.approx ? (v === '' ? start : Math.round(v / by) * by) : v; };
  const me = {sex: p.sex, age: val('age'), height: val('height'), weight: val('weight'), day: p.day, sessions: p.sessions, sport: p.sport, sportMins: p.sportMins, sportName: p.sportName, aim: p.aim, approx: p.approx};
  const pct = fatOf(p, p.sex, me.height), full = {...me, fat: pct ? {pct, method: p.method} : null}, plan = startingGoals(full), minor = me.age !== '' && me.age < 18;
  const steps = ['Your aim', 'About you', 'Your week', 'Body fat', 'Your goals'], ready = step !== 1 || profileOk(me);
  const finish = use => {
    saveProfile({...old, ...full});
    if (pct) editBody(today(), {fat: full.fat, ...(p.method === 'tape' ? {tape: {...((body.days[today()] || {}).tape || {}), ...tapeOf(p)}} : {})});
    if (use) { const {energy_kcal, ...rest} = plan.goals; saveSettings({aim: p.aim, goals: {...settings.goals, ...rest}}); setCalories(energy_kcal); } else saveSettings({aim: p.aim});
    closeSheet();
    // "I'll set my own" goes to where they're set.
    if (!use && !Object.values(settings.goals).some(Boolean)) openSheet('settings', {at: 'goals'});
  };
  // Each step is kept when you leave it, so stopping halfway loses nothing.
  const next = () => { if (step) saveProfile({...(profile || {}), ...full, fat: full.fat || (profile || {}).fat || null}); saveSettings({aim: p.aim}); setStep(step + 1); [...document.querySelectorAll('.sheet')].pop().scrollTo(0, 0); };
  return html`<div class="sheet"><main><div class="top"><button class="round" aria-label="Back" onClick=${() => (step ? setStep(step - 1) : leaveSetup())}><${Icon} n="back"/></button><h1 style="font-size:22px">${steps[step]}</h1><button class="grey" style="min-height:44px;padding:0 4px" onClick=${leaveSetup}>Skip</button></div>
    <div class="prog" aria-label=${`Step ${step + 1} of 5`}>${steps.map((x, i) => html`<i class=${i <= step ? 'on' : ''}/>`)}</div>
    ${step === 0 && AIMS.map(a => html`<${Choice} key=${a.id} on=${p.aim === a.id} name=${a.name} about=${a.about} pick=${() => set({aim: a.id})}/>`)}
    ${step === 1 && html`<div class="seg" role="group" aria-label="How exact"><button aria-pressed=${p.approx} class=${p.approx ? 'on' : ''} onClick=${() => set({approx: true})}>Approximate</button><button aria-pressed=${!p.approx} class=${p.approx ? '' : 'on'} onClick=${() => set({approx: false, ...(p.approx ? {age: me.age, height: me.height, weight: me.weight} : {})})}>Exact</button></div>
      <p class="hint" style="margin:0 0 14px">${p.approx ? 'Rough numbers are fine to start. Your weight trend corrects them later.' : 'Your weight is also saved as today\'s weigh-in.'}</p>
      ${(found.weight || found.height) && html`<button class="btn" style="margin-bottom:14px" onClick=${() => set({approx: false, age: me.age, height: found.height || me.height, weight: found.weight || me.weight})}>Use ${[found.height && `${found.height} cm`, found.weight && `${found.weight} kg`].filter(Boolean).join(' and ')} from Health Connect</button>`}
      <div class="card tight"><${Num} id="page" name="Age" unit="" v=${p.age} set=${age => set({age})} approx=${p.approx} step=${5} start=${25} lo=${13} hi=${100}/>
        <${Num} id="pht" name="Height" unit="cm" v=${p.height} set=${height => set({height})} approx=${p.approx} step=${5} start=${175} lo=${120} hi=${230}/>
        <${Num} id="pwt" name="Weight" unit="kg" v=${p.weight} set=${weight => set({weight})} approx=${p.approx} step=${5} start=${75} lo=${35} hi=${300}/></div>
      <h2>Sex</h2><p class="hint" style="margin:-6px 0 12px">The formulas differ. Leave it out and it uses the middle.</p><div class="pills">${[['m', 'Male'], ['f', 'Female'], ['', 'Rather not say']].map(([id, t]) => html`<button class=${'pill ' + (p.sex === id ? 'on' : '')} aria-pressed=${p.sex === id} onClick=${() => set({sex: id})}>${t}</button>`)}</div>${!p.sex && html`<${AvatarPick} on=${settings.avatar || 'male'} pick=${avatar => { saveSettings({avatar}); set({}); }}/>`}
      <h2>Anything you don't eat?</h2><${DietPicker}/>
      ${minor && html`<p class="hint warn">These formulas are for adults. If you're under 18, set goals with a doctor or dietitian instead.</p>`}`}
    ${step === 2 && html`<p class="grey" style="margin-bottom:12px">Outside the gym, most days are</p>${DAYS.map(d => html`<${Choice} on=${p.day === d.id} name=${d.name} about=${d.about} pick=${() => set({day: d.id})}/>`)}
      <h2>Gym sessions a week</h2><div class="pills">${[0, 1, 2, 3, 4, 5, 6, 7].map(x => html`<button class=${'pill num ' + (p.sessions === x ? 'on' : '')} aria-pressed=${p.sessions === x} onClick=${() => set({sessions: x})}>${x}</button>`)}</div><${SportFields} p=${p} set=${set}/>`}
    ${step === 3 && html`<p class="grey" style="margin-bottom:12px">Optional. A measured number sharpens your calorie estimate a little.</p><${FatPicker} v=${p} set=${set} sex=${p.sex} height=${me.height} ask=${!me.sex} none="Skip this"/>`}
    ${step === 4 && (plan ? html`<div class="card"><p class="grey">Daily calories</p><p class="read" style="margin:4px 0"><b style="font-size:34px">${energy(plan.goals.energy_kcal)}</b> <span class="grey">${energyUnit()}</span></p><p class="grey">Likely between ${energy(plan.low)} and ${energy(plan.high)}. Staying the same weight should take about ${energy(plan.maintain)}.</p>${plan.held && html`<p class="warn" style="margin-top:8px">${heldText[plan.held]}</p>`}</div>
        ${p.aim === 'recomp' && html`<p class="hint">This only works with regular lifting${p.sessions < 2 ? ', so aim for at least 2 sessions a week' : ''}. Expect slow changes. If you get lean or stall for a couple of months, switch to one aim at a time. Research: <a href="https://link.springer.com/article/10.1007/s00421-026-06209-6" target="_blank" rel="noopener noreferrer">2026 trial</a>, <a href="https://doi.org/10.1080/15502783.2026.2743880" target="_blank" rel="noopener noreferrer">2026 review</a></p>`}
        <${GoalList} plan=${plan}/><${GoalWhy} plan=${plan} aim=${p.aim} kg=${me.weight}/>
        <button class="btn main" style="margin-top:16px" onClick=${() => finish(true)}>Use these goals</button><button class="btn" onClick=${() => finish(false)}>${Object.values(settings.goals).some(Boolean) ? 'Keep my current goals' : 'I\'ll set my own'}</button>`
      : html`<p class="lead">There isn't enough here to work out goals.</p><button class="btn" onClick=${() => setStep(1)}>Go back</button>`)}
    ${step < 4 && html`<button class="btn main" style="margin-top:24px" disabled=${!ready} onClick=${next}>Next</button>`}</main></div>`;
}
