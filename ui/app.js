'use strict';
/* Puts the screens together and answers the platform's calls. */
const WIDE_TABS = {me: WideMe, train: WideTrain, export: ExportPage};
const SHEETS = {bartests: BarTests, barlive: BarLive, barset: BarSet, count: CountLive, move: MoveCheck, meal: Meal, photo: Photo, plan: Plan, review: Review, week: Week, checkin: CheckIn, setup: Setup, start: Start, note: Note, tip: TipCard, diary: Diary, setgroup: SetGroup, restored: Restored, wipe: Wipe, you: You, settings: Settings, looks: Looks, icon: AppIcon, ai: Ai, service: Service, ask: Ask, live: Live, settype: SetType, block: BlockMenu, another: Another, plates: Plates, wsettings: WSettings, finish: Finish, workout: Workout, past: Past, fixset: FixSet, sport: Sport, logpast: LogPast, times: Times, exercises: Exercises, exercise: Exercise, newgear: NewGear, import: Import, logged: Logged, muscles: Muscles, report: Report, ranks: RanksHow, rankup: RankUp, food: Food, training: Training, body: Body, sleep: Sleep, night: Night, sleepsetup: SleepSetup, sleeprec: RecordSetup, sleeping: Sleeping, sleepfree: SleepFree, bedtime: Bedtime, nightview: NightView, again: Again, cheat: Cheat, gyms: Gyms, traingoal: TrainGoal, reps: Reps, wmenu: WorkoutMenu, next: Next, starter: Starter, gym: Gym, find: Find, editgear: EditGear, routine: Routine, coach: Coach, newplan: NewPlan, export: Export, model: ModelPick, facts: GoodToKnow};

function App() {
  const [, tick] = useState(0), Tab = WIDE.matches ? WIDE_TABS[pageOf(ui.tab)] : Home;
  redraw = () => { readClock(); tick(n => n + 1); tellGlance(); Native.assist(aiReady()); readWaiting(); };
  useEffect(() => { tellGlance(); Native.assist(aiReady()); readWaiting(); }, []);
  // The first-run questions are one thing at a time, so the tabs wait for them too.
  useEffect(() => Native.tabBar(!mustAccept() && !ui.sheets.some(s => s.kind === 'setup' || s.kind === 'sleeping')));
  useEffect(() => { WIDE.addEventListener('change', redraw); return () => WIDE.removeEventListener('change', redraw); }, []);
  // Once a minute keeps times fresh. The day is checked every second, so an open app rolls over at midnight.
  useEffect(() => { let day = today(), n = 0; const t = setInterval(() => { if (today() !== day || ++n >= 60) { day = today(); n = 0; redraw(); } }, 1000); return () => clearInterval(t); }, []);
  return html`<${Tab}/>${WIDE.matches && sheetOpen() && html`<div class="shade" onClick=${() => closeSheet()}/>`}${ui.sheets.map(s => html`<${SHEETS[s.kind]} key=${s.key} s=${s}/>`)}<${LiveBar}/>${ui.msg && html`<div class="notice" role="status">${ui.msg}</div>`}`;
}

/** ui.after holds screens to open once the tab has changed. */
window.onTab = tab => { const next = ui.after; ui.after = null; if (next || pageOf(tab) !== ui.tab || sheetOpen()) go({tab, sheets: next || []}); };
/** A photo for a machine or a workout was called off. The camera is about to leave, so keep what was open. */
window.onComposeCancel = () => { ui.after = ui.sheets; };
window.onAgain = () => go({tab: 'me', sheets: [{kind: 'again', eat: true, key: uid()}]});
window.onCapture = () => { if (ui.undo) go({undo: null}); };
ui.tab = pageOf(Native.tab());
window.onStart = what => {
  if (what === 'checkin') return go({tab: 'train', sheets: [{kind: 'checkin', k: today(), key: uid()}]});
  // From the notification that stays up overnight.
  if (what === 'sleeping') { if (recorderState().running) openRecorder(); return; }
  if (what === 'awake') return recorderState().running ? wakeUp() : syncRecorder();
  const r = routines.list.find(x => x.id === what);
  if (r && !active) startWorkout(r);
  if (active) go({tab: 'train', sheets: [{kind: 'live', key: uid()}]});
};
// Back leaves the app from the first screen, as there is nothing behind it until it's accepted.
window.onBack = () => { if (hideBurst()) return true; if (!sheetOpen() || mustAccept()) return false; if (stayOnNight()) return true; ui.sheets[ui.sheets.length - 1].kind === 'setup' ? leaveSetup() : backOut(); return true; };
window.onResumeApp = () => { syncHealth(); syncRecorder(); syncSleep(); if (recorderState().running && !ui.sheets.some(s => s.kind === 'sleeping')) openRecorder(); onLogged(); redraw(); };
// The phone app says so itself (MainActivity). A browser raises this.
window.addEventListener('online', () => onOnline());
window.onWorkoutOpen = () => { if (active) go({tab: 'train', sheets: [{kind: 'live', key: uid()}]}); };
window.onImport = (t, photos) => { if (!startImport(t)) restored(t, JSON.parse(photos || '[]')); else if (!ui.sheets.some(s => s.kind === 'import')) openSheet('import'); };

showWorkout = id => go({sheets: [{kind: 'workout', id, fresh: true, key: uid()}]});
added = k => notice(`Added to ${dayWord(k)}`);
showWaiting = (k, id) => go({tab: 'me', sheets: [{kind: 'meal', k, id, key: uid()}]});
showPlan = () => go({sheets: [{kind: 'plan', key: uid()}]});
showFind = o => { go({tab: 'me', sheets: [{...o, eat: true, kind: 'find', key: uid()}]}); };
window.onTyped = text => Native.matches(JSON.stringify(quickMatches(text)));
window.onFind = (text, pick, photos, ask, ago) => showFind({q: text, pick, photos: JSON.parse(photos || '[]'), ask: !!ask, ...(ago ? {day: shift(today(), -ago)} : {})});
// Never over a workout in progress, and not again once it has been left.
if (!active && !settings.setupDone && !profile && !Object.values(settings.goals).some(Boolean) && !allDays().length) ui.sheets = [{kind: 'setup', key: uid()}];
else if (active && ui.tab === 'train') ui.sheets = [{kind: 'live', key: uid()}];
if (recorderState().running) ui.sheets = [...ui.sheets, {kind: 'sleeping', key: uid()}];
if (settings.notice !== NOTICE) ui.sheets = [...ui.sheets, {kind: 'facts', key: uid()}];
render(html`<${App}/>`, document.getElementById('app'));
if (window.onNav) onNav(); // a sheet open from the start needs its step back too
onQueue();
retryMoves(); // animations that were waiting for a connection
