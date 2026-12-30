'use strict';
/* A look at the animation made for one of your machines (core/newmove.js): keep it, say what's wrong, or remove it. */
/** Said on every movement AI had a hand in. Unchecked: no model looked at it drawn. */
const AiMade = ({saved}) => html`<b class="aimade">AI-made${saved.checked ? '' : ', check it looks right'}</b>`;
function MoveCheck({s: {id}}) {
  const g = gear.list.find(x => x.id === id), [saying, setSaying] = useState(false), [words, setWords] = useState('');
  if (!g) return html`<${Sheet} title="Animation"><p class="grey">This exercise was removed.</p><//>`;
  const saved = g.pose, {spec, fits} = pictureOf(g.name), busy = drawing.has(id), links = (saved && saved.links) || [];
  const keep = () => { const {check, ...rest} = saved; setPose(id, rest); closeSheet(); };
  const asks = (spec && saved && saved.check && saved.question) || '';
  const send = () => { setSaying(false); setWords(''); askPose(id, asks ? `Asked: ${asks} Answer: ${words.trim()}` : words.trim()); };
  return html`<${Sheet} title=${g.name}>
    ${busy ? html`<${Working} text="Working out how it moves. This can take a minute."/>` : html`
      ${spec ? html`<${Figure} key=${saved && saved.at} spec=${spec} name=${g.name}/>` : html`<p class="lead">${g.poseWait ? "You're offline. It will be made when you're back." : fits === 'none' ? 'No animation passed the checks for this one.' : 'No animation yet.'}</p>`}
      ${spec && saved && saved.source && html`<p class="hint"><${AiMade} saved=${saved}/> ${saved.source}.${fits === 'close' ? ' Close, not an exact match.' : ''} No machine is drawn, only what you rest on.</p>`}
      ${spec && saved && saved.how && html`<p class="grey" style="margin-top:10px">${saved.how}</p>`}
      ${links.length > 0 && html`<div class="origin"><b>Pages it used</b>${links.map(l => html`<p key=${l.url}><a href=${l.url} target="_blank" rel="noopener noreferrer">${l.title}</a></p>`)}</div>`}
      ${drawError && html`<p class="fail" role="status">${drawError}</p>`}
      ${asks && aiReady() && html`<p style="margin-top:14px"><b>${asks}</b></p>`}
      ${saying || (asks && aiReady()) ? html`<textarea class="text" style="margin-top:14px" aria-label="What's wrong" placeholder=${asks ? 'Your answer' : 'e.g. my chest is against a pad and my elbows go out wider'} value=${words} onInput=${e => setWords(e.target.value)}/>
          <button class="btn main" style="margin-top:10px" disabled=${!words.trim() || !aiReady()} onClick=${send}>${asks ? 'Answer' : 'Try again'}</button>
          ${asks && !saying && saved.check && html`<button class="btn" style="margin-top:10px" onClick=${keep}>Looks right</button>`}`
        : html`${spec && saved && saved.check && html`<button class="btn main" style="margin-top:16px" onClick=${keep}>Looks right</button>`}
          ${spec && aiReady() && html`<button class="btn" onClick=${() => setSaying(true)}>Not quite</button>`}
          ${!spec && aiReady() && html`<button class="btn main" style="margin-top:14px" onClick=${() => askPose(id)}>${saved ? 'Try again' : 'Make an animation'}</button>`}`}
      ${spec && saved && html`<button class="btn bad" onClick=${() => { setPose(id, {fits: 'none'}); closeSheet(); }}>Looks wrong</button>`}`}<//>`;
}
