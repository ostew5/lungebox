'use strict';
/* The web connector: camera screen, storage, key, API calls and navigation for the browser.
   See core/connector.js for the contract. */
const $ = id => document.getElementById(id);
const crashed = e => { try { localStorage.setItem('servings.crash', String((e && (e.stack || e.message)) || e).slice(0, 4000)); } catch (x) { /* storage blocked */ } };
addEventListener('error', e => crashed(e.error || e.message));
addEventListener('unhandledrejection', e => crashed(e.reason));
function toast(s) { $('toast').textContent = s; $('toast').classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => $('toast').classList.remove('on'), 3500); }

/* ---------- storage ---------- */
const dbReady = new Promise((ok, no) => {
  const r = indexedDB.open('servings', 1);
  r.onupgradeneeded = () => ['data', 'photos', 'vault'].forEach(s => r.result.createObjectStore(s));
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
async function tx(store, mode, fn) {
  const t = (await dbReady).transaction(store, mode), req = fn(t.objectStore(store));
  return new Promise((ok, no) => { t.oncomplete = () => ok(req && req.result); t.onerror = t.onabort = () => no(t.error || new Error('Storage failed')); });
}
const mem = {}, have = new Set();   // app.js reads synchronously, so days are held here and written through
let wiped = false;   // deleting everything, so nothing more is saved
let booted = false, tab = 'camera', page = 'train';   // page is where closing the camera goes back to
const roomy = matchMedia('(min-width:1000px) and (min-height:481px)');   // a laptop keeps the tabs down its side
const peers = 'BroadcastChannel' in window ? new BroadcastChannel('servings') : null;
if (peers) peers.onmessage = e => {  // the same diary open in another tab changed something
  if (e.data.wiped) { wiped = true; return location.replace(location.pathname); }
  const {name, json} = e.data;
  mem[name] = json;
  if (booted) onStored(name, json);
};

/* ---------- API key: AES-GCM with a key the browser won't let any script read out ---------- */
async function secret() {
  let k = await tx('vault', 'readonly', s => s.get('aes'));
  if (!k) { k = await crypto.subtle.generateKey({name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt']); await tx('vault', 'readwrite', s => s.put(k, 'aes')); }
  return k;
}
const keys = new Set();
let keySaved = Promise.resolve();
/** Each key is stored with the one origin it may be sent to. Before 2.0 there was a single Anthropic key, saved as "key". */
async function storeKey(id, k, origin) {
  if (!k) return tx('vault', 'readwrite', s => { s.delete(`key:${id}`); if (id === 'anthropic') s.delete('key'); });
  const iv = crypto.getRandomValues(new Uint8Array(12)), data = await crypto.subtle.encrypt({name: 'AES-GCM', iv}, await secret(), new TextEncoder().encode(k));
  return tx('vault', 'readwrite', s => s.put({iv, data, origin}, `key:${id}`));
}
async function apiKey(id, origin) {
  await keySaved;
  let v = await tx('vault', 'readonly', s => s.get(`key:${id}`));
  if (!v && id === 'anthropic') { v = await tx('vault', 'readonly', s => s.get('key')); if (v) v.origin = 'https://api.anthropic.com'; }
  if (!v) throw new Error('nokey');
  if (v.origin !== origin) throw new Error("This key was saved for a different address, so it wasn't sent");
  return new TextDecoder().decode(await crypto.subtle.decrypt({name: 'AES-GCM', iv: v.iv}, await secret(), v.data));
}

/* ---------- AI requests ---------- */
const base64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
/** Swaps photo references anywhere in the request for the pictures themselves. */
async function fillPhotos(x) {
  if (typeof x === 'string') {
    const m = /^photo-(base64|dataurl):([a-f0-9-]{36})$/.exec(x);
    if (!m) return x;
    const blob = await tx('photos', 'readonly', s => s.get(m[2]));
    if (!blob) throw new Error('A photo for this entry is missing');
    return (m[1] === 'dataurl' ? 'data:image/jpeg;base64,' : '') + await base64(blob);
  }
  if (!x || typeof x !== 'object') return x;
  for (const k of Object.keys(x)) x[k] = await fillPhotos(x[k]);
  return x;
}
async function callApi(id, json) {
  let status = 0, out;
  try {
    const {url, method, headers, auth, body} = JSON.parse(json), origin = new URL(url).origin;
    if (auth) headers[auth.header] = auth.prefix + await apiKey(auth.key, origin);
    if (origin === 'https://api.anthropic.com') headers['anthropic-dangerous-direct-browser-access'] = 'true';
    const r = await fetch(url, {method, headers, body: body ? JSON.stringify(await fillPhotos(body)) : undefined, redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout ? AbortSignal.timeout(240000) : undefined});
    out = await r.text();
    status = r.status;
  } catch (e) {
    status = 0;
    out = e.name === 'TimeoutError' ? 'timeout' : e instanceof TypeError ? (navigator.onLine ? "Couldn't reach that service from the browser" : 'offline') : e.message;
  }
  onApi(id, status, out);
}

/* ---------- photos ---------- */
const canvasBlob = c => new Promise((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error('No picture'))), 'image/jpeg', 0.88));
/** Shrinks to 2048 px, stores it, and shows it in the strip. Redrawing also drops location data. */
async function addPhoto(src, w, h) {
  const k = Math.min(1, 2048 / Math.max(w, h)), c = document.createElement('canvas');
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  const blob = await canvasBlob(c), id = crypto.randomUUID();
  await tx('photos', 'readwrite', s => s.put(blob, id));
  have.add(id);
  draft.photos.push(id);
  const b = document.createElement('button'), img = new Image();
  img.src = URL.createObjectURL(blob); img.alt = '';
  b.setAttribute('aria-label', `Remove photo ${draft.photos.length}`);
  b.append(img);
  b.onclick = () => { draft.photos.splice(draft.photos.indexOf(id), 1); URL.revokeObjectURL(img.src); b.remove(); Native.deletePhoto(id); refresh(); };
  $('thumbs').append(b);
  refresh();
  $('thumbs').scrollLeft = 1e6;
}
async function busy(fn) { draft.saving++; refresh(); try { await fn(); } catch (e) { toast(e && e.name === 'QuotaExceededError' ? 'This browser is out of storage' : "Couldn't save that photo"); } draft.saving--; refresh(); }

/* ---------- capture screen ---------- */
const draft = {photos: [], saving: 0, ask: false, tag: '', ai: true};
let stream = null, starting = false, front = false;
function refresh() {
  // Without an AI service or photos the button opens the food list, so it always has somewhere to go.
  const ok = !draft.saving && (finds() || draft.ask || draft.tag || draft.photos.length || $('cnote').value.trim());
  $('clog').disabled = !ok;
  $('clog').textContent = draft.ask ? 'Ask' : draft.tag ? draft.button : draft.ai ? 'Log it' : draft.photos.length ? 'Save it' : 'Find food';
  $('shutter').disabled = !!draft.saving || !stream;
  $('thumbs').hidden = !draft.photos.length;
  $('cmany').hidden = draft.photos.length > 0;
}
/** Logging food with no AI service to read it. */
const finds = () => !draft.ai && !draft.ask && !draft.tag;
function showMatches(list) {
  $('matches').textContent = '';
  for (const m of list) {
    const b = document.createElement('button'), name = document.createElement('b'), sub = document.createElement('small');
    name.textContent = m.name; sub.textContent = m.sub;
    b.append(name, sub);
    b.onclick = () => find(m.id);
    $('matches').append(b);
  }
  $('matches').hidden = !list.length;
}
const typed = () => { if (booted) { if (draft.ask || draft.tag) showMatches([]); else onTyped($('cnote').value); } };
/** Over to the food list. The note and photos stay here until something is saved from it. */
function find(pick) {
  const text = $('cnote').value.trim(), photos = JSON.stringify(draft.ask ? [] : draft.photos), ask = draft.ask;
  show('me');
  onFind(text, pick, photos, ask, +$('cday').value);
}
/** The days something can be logged for: today and the six before. */
function fillDays() {
  const was = $('cday').value;
  $('cday').textContent = '';
  for (let n = 0; n < 7; n++) { const d = new Date(); d.setDate(d.getDate() - n); $('cday').add(new Option(n === 0 ? 'Today' : n === 1 ? 'Yesterday' : d.toLocaleDateString('en-AU', {weekday: 'long'}), n)); }
  $('cday').value = was || '0';
}
fillDays();
$('cday').onfocus = fillDays;
function clearCapture() {
  draft.photos = [];
  $('cday').value = '0';
  $('thumbs').textContent = '';
  $('cnote').value = '';
  setAside(null);
  showMatches([]);
  setTag();
  front = false;
  setMode(false);
}
/** A suggestion being logged, shown above the note. */
function setTag(title, detail, tag, hint, button) {
  draft.tag = tag || '';
  draft.hint = hint || '';
  draft.button = button || '';
  $('ctag').hidden = !tag;
  $('ctag').querySelector('b').textContent = title || '';
  $('ctag').querySelector('small').textContent = detail || '';
}
/* A photo that isn't food (a machine, a workout) hides the food buttons, and cancelling it goes back to where it started. */
let aside = null; // {tab, had: photos already waiting}
function setAside(a) { aside = a; $('capture').classList.toggle('aside', !!a); }
/** Forgets the photo being taken for something else. Returns where it was asked from, or null. */
function dropAside() {
  const a = aside;
  if (!a) return null;
  setAside(null);
  [...$('thumbs').children].slice(a.had).forEach(b => b.click());
  $('cnote').value = '';
  setTag();
  setMode(false);
  return a;
}
function cancelAside() { const a = dropAside(); if (!a) return; if (window.onComposeCancel) onComposeCancel(); show(a.tab); }
$('ctag').querySelector('button').onclick = () => { if (aside) return cancelAside(); setTag(); setMode(false); };
function setMode(ask) {
  if (ask) setTag();
  draft.ask = ask;
  $('cday').hidden = ask || !!draft.tag;
  $('mfood').classList.toggle('on', !ask); $('mask').classList.toggle('on', ask);
  $('mfood').setAttribute('aria-pressed', !ask); $('mask').setAttribute('aria-pressed', ask);
  $('cnote').placeholder = ask ? 'Snap your fridge. Feel like anything?' : draft.tag ? draft.hint : 'Brands, how much, how it was cooked';
  $('cmany').textContent = ask ? 'Photos of your fridge or a menu both work.' : 'Take as many photos as you like. They all count as one meal.';
  $('cmany').hidden = draft.photos.length > 0;
  $('cwhen').hidden = ask || !!draft.tag;
  if (ask || draft.tag) showMatches([]);
  refresh();
}
function camMessage(s) { $('cammsg').hidden = !s; $('cammsg').textContent = s || ''; }
async function startCamera() {
  if (stream || starting || tab !== 'camera' || document.hidden) return;
  if (!navigator.mediaDevices) return camMessage("This browser can't open the camera here.\n\nUse the photo button or type what you ate.");
  starting = true;
  try {
    const s = await navigator.mediaDevices.getUserMedia({audio: false, video: {facingMode: {ideal: front ? 'user' : 'environment'}, width: {ideal: 2560}, height: {ideal: 1920}}});
    if (tab !== 'camera' || document.hidden) s.getTracks().forEach(t => t.stop());
    else {
      stream = s;
      $('video').srcObject = s;
      $('video').classList.toggle('me', front);
      camMessage(null);
      const t = s.getVideoTracks()[0], caps = t.getCapabilities ? t.getCapabilities() : {};
      $('torch').hidden = !caps.torch;
      $('torch').setAttribute('aria-pressed', false);
      t.onended = () => { stopCamera(); startCamera(); };
    }
  } catch (e) {
    camMessage(`${e.name === 'NotAllowedError' ? 'Camera access is off. Allow it for this site in your browser, then tap here.' : 'The camera is unavailable. Tap to try again.'}\n\nYou can also use the photo button${aside ? '' : ' or type what you ate'}.`);
  }
  starting = false;
  refresh();
}
function stopCamera() { if (stream) stream.getTracks().forEach(t => { t.onended = null; t.stop(); }); stream = null; $('video').srcObject = null; refresh(); }
$('cammsg').onclick = startCamera;
$('cclose').onclick = () => show(page);
$('mfood').onclick = () => setMode(false);
$('mask').onclick = () => setMode(true);
$('mrep').onclick = () => { show('me'); if (booted) onAgain(); };
$('flip').onclick = () => { front = !front; stopCamera(); startCamera(); };
$('cnote').oninput = () => { refresh(); typed(); };
$('cfind').onclick = () => { if (booted) find(''); };
$('torch').onclick = async () => {
  const on = $('torch').getAttribute('aria-pressed') !== 'true';
  try { await stream.getVideoTracks()[0].applyConstraints({advanced: [{torch: on}]}); $('torch').setAttribute('aria-pressed', on); } catch (e) { toast("Couldn't switch the torch"); }
};
$('shutter').onclick = () => {
  const v = $('video');
  if (!v.videoWidth) return toast("The camera isn't ready yet");
  $('blink').classList.remove('go'); void $('blink').offsetWidth; $('blink').classList.add('go');
  busy(() => addPhoto(v, v.videoWidth, v.videoHeight));
};
$('cgal').onclick = () => $('fphotos').click();
$('fphotos').onchange = e => { const files = [...e.target.files]; e.target.value = ''; addFiles(files); };
async function addFiles(files) {
  for (const f of files) await busy(async () => {
    const url = URL.createObjectURL(f), img = new Image();
    try { img.src = url; await img.decode(); await addPhoto(img, img.naturalWidth, img.naturalHeight); } finally { URL.revokeObjectURL(url); }
  });
}
/* On a computer, a food photo can be dropped anywhere or pasted. */
const pictures = d => [...((d && d.files) || [])].filter(f => f.type.startsWith('image/')), holdsFiles = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
const takeFiles = files => { if (files.length) { show('camera'); addFiles(files); } };
addEventListener('dragover', e => { if (holdsFiles(e)) { e.preventDefault(); $('dropping').hidden = false; } });
addEventListener('dragleave', e => { if (!e.relatedTarget) $('dropping').hidden = true; });
addEventListener('drop', e => { if (!holdsFiles(e)) return; e.preventDefault(); $('dropping').hidden = true; const p = pictures(e.dataTransfer); if (p.length) takeFiles(p); else toast('Only photos can be dropped here'); });
addEventListener('paste', e => { const p = pictures(e.clipboardData); if (p.length) { e.preventDefault(); takeFiles(p); } });
$('clog').onclick = () => {
  if (booted && !draft.ai && !draft.tag && (draft.ask || !draft.photos.length)) return find('');
  const q = readQueue();
  q.push({photos: draft.photos, note: $('cnote').value.trim(), ask: draft.ask, at: Date.now(), ago: +$('cday').value, ...(draft.tag ? {tag: draft.tag} : {})});
  try { localStorage.setItem('servings.queue', JSON.stringify(q)); } catch (e) { return toast("Couldn't save that entry"); }
  clearCapture();
  show('me');
  if (booted) onQueue();
  // Ask the browser not to clear the diary when space runs low. It decides, usually yes once installed.
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
};
const readQueue = () => { try { return JSON.parse(localStorage.getItem('servings.queue')) || []; } catch (e) { return []; } };

/* ---------- dictation, where the browser has it ---------- */
const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
function dictate(done, button) {
  if (rec) return rec.stop();
  rec = new Speech();
  rec.lang = navigator.language;
  if (button) button.classList.add('listening');
  toast('Listening');
  rec.onresult = e => done(e.results[0][0].transcript);
  rec.onerror = e => { if (e.error !== 'aborted') toast(e.error === 'not-allowed' ? 'Microphone access is off for this site' : "Didn't catch that"); };
  rec.onend = () => { rec = null; if (button) button.classList.remove('listening'); };
  rec.start();
}
$('cmic').hidden = !Speech;
$('cmic').onclick = () => dictate(t => { const o = $('cnote').value.trim(); $('cnote').value = o ? `${o} ${t}` : t; refresh(); typed(); }, $('cmic'));

/* ---------- tabs and the back button ---------- */
const light = name => document.querySelectorAll('#nav button').forEach(b => (b.dataset.tab === (['eat', 'sleep'].includes(name) ? 'me' : name) ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
function show(name) {
  tab = name;
  const cam = name === 'camera';
  if (!cam) page = name;
  light(name);
  if (cam && booted && window.onCapture) onCapture();
  $('capture').hidden = !cam;
  $('app').hidden = cam;
  document.documentElement.classList.toggle('cam', cam);
  if (cam) { resumeBar(); startCamera(); } else { dropAside(); stopCamera(); if (booted) onTab(name); }
  if (booted) onNav();
}
$('nav').onclick = e => { const b = e.target.closest('button'); if (b) show(b.dataset.tab); };
// Opening a sheet adds one history step, so the phone's back button closes it instead of leaving.
// history.back() only happens later, so until it has, nothing else touches history. Asking twice would walk out of the app.
let unwinding = 0;
const unwound = () => { clearTimeout(unwinding); unwinding = 0; window.onNav(); };
window.onNav = () => {
  if (unwinding) return;
  // On a phone the camera lies over the pages, so back closes it too.
  const open = sheetOpen() || (tab === 'camera' && !roomy.matches), marked = !!(history.state && history.state.sheet);
  if (open && !marked) history.pushState({sheet: true}, '');
  else if (!open && marked) { unwinding = setTimeout(unwound, 1000); history.back(); }
};
addEventListener('popstate', () => {
  if (unwinding) return unwound(); // our own step back has landed
  if (!booted || (history.state && history.state.sheet)) return;
  if (aside && tab === 'camera') cancelAside(); else if (tab === 'camera' && !roomy.matches) show(page); else onBack();
  window.onNav(); // a sheet may still be open underneath
});
document.addEventListener('visibilitychange', () => { if (document.hidden) stopCamera(); else { startCamera(); if (booted) onResumeApp(); } });

let restTimer = 0, barWorkout = null;
/** The workout in progress stays in reach on Eat too. */
function resumeBar() {
  $('cresume').hidden = !barWorkout;
  if (!barWorkout) return;
  const left = Math.ceil((barWorkout.restUntil - Date.now()) / 1000);
  $('cresume').querySelector('b').textContent = barWorkout.title;
  $('cresume').querySelector('small').textContent = left > 0 ? `Rest ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : '';
}
setInterval(() => { if (barWorkout && tab === 'camera') resumeBar(); }, 500);
$('cresume').onclick = () => { show('train'); if (booted && window.onWorkoutOpen) onWorkoutOpen(); };
function saveFile(name, blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }

/* ---------- backups: a zip with data.json and photos/ID.jpg ---------- */
async function saveBackup(name, json, ids) {
  const parts = [], dir = [];
  let at = 0;
  const add = async (as, blob) => {
    const z = zipEntry(as, crc32(new Uint8Array(await blob.arrayBuffer())), blob.size, at);
    parts.push(z.before, blob); dir.push(z.listed); at += z.before.length + blob.size;
    if (at > 0xF0000000 || dir.length > 65000) throw new Error('too big for a zip');
  };
  if (ids.length > 20) toast('Gathering your photos');
  await add('data.json', new Blob([json]));
  for (const id of ids) { const b = await tx('photos', 'readonly', s => s.get(id)); if (b) await add(`photos/${id}.jpg`, b); }
  saveFile(name, new Blob([...parts, ...dir, zipEnd(dir.length, dir.reduce((s, b) => s + b.length, 0), at)], {type: 'application/zip'}));
  toast(`Saved ${name} to your downloads`);
}
/** The files in a zip as [name, get its blob], from the list at its end. */
async function unzip(f) {
  const bytes = async (from, to) => new DataView(await f.slice(from, to).arrayBuffer()), tail = await bytes(Math.max(0, f.size - 65557), f.size);
  let e = tail.byteLength - 22;
  while (e >= 0 && tail.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('not a whole zip');
  const start = tail.getUint32(e + 16, true), size = tail.getUint32(e + 12, true), dir = await bytes(start, start + size), out = [];
  for (let o = 0; o + 46 <= dir.byteLength && dir.getUint32(o, true) === 0x02014b50;) {
    const how = dir.getUint16(o + 10, true), packed = dir.getUint32(o + 20, true), whole = dir.getUint32(o + 24, true), n = dir.getUint16(o + 28, true), at = dir.getUint32(o + 42, true);
    out.push([new TextDecoder().decode(new Uint8Array(dir.buffer, o + 46, n)), whole, async () => {
      const h = await bytes(at, at + 30), from = at + 30 + h.getUint16(26, true) + h.getUint16(28, true), b = f.slice(from, from + packed);
      return how === 0 ? b : new Response(b.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
    }]);
    o += 46 + n + dir.getUint16(o + 30, true) + dir.getUint16(o + 32, true);
  }
  return out;
}
/** A file someone picked: a backup with photos, one from before 2.30, or a table from another app. */
async function openFile(f) {
  if (await f.slice(0, 4).text() !== 'PK\x03\x04') return onImport(await f.text(), '[]');
  const came = [];
  try {
    const files = await unzip(f), data = files.find(([n, size]) => n === 'data.json' && size < 268435456);
    if (!data) return toast("That file isn't a Lungebox backup");
    const text = await (await data[2]()).text();
    if (files.length > 20) toast('Bringing in your photos');
    for (const [n, size, get] of files) {
      const id = (/^photos\/([a-f0-9-]{36})\.jpg$/.exec(n) || [])[1];
      if (!id || have.has(id) || size > 20971520) continue;
      const b = new Blob([await (await get()).arrayBuffer()], {type: 'image/jpeg'});
      if (b.size < 4 || new DataView(await b.slice(0, 2).arrayBuffer()).getUint16(0) !== 0xFFD8) continue;
      await tx('photos', 'readwrite', s => s.put(b, id));
      have.add(id); came.push(id);
    }
    onImport(text, JSON.stringify(came));
  } catch (e) {
    came.forEach(id => Native.deletePhoto(id));
    toast(e && e.name === 'QuotaExceededError' ? 'This browser is out of storage, so nothing was brought in' : "Couldn't read that file, so nothing was brought in");
  }
}

// No extras: a page can't light a locked phone, sit on the home screen, see the phone being picked up or read its health app.
window.Native = {
  web: true,
  read: n => (n in mem ? mem[n] : null),
  write: (n, json) => {
    if (wiped) return false;
    mem[n] = json;
    tx('data', 'readwrite', s => s.put(json, n)).catch(() => toast("Couldn't save. This browser may be out of storage."));
    if (peers) peers.postMessage({name: n, json});
    return true;
  },
  list: () => JSON.stringify(Object.keys(mem).sort()),
  hasKey: id => keys.has(id),
  setKey: (id, k, origin) => { if (k) keys.add(id); else keys.delete(id); keySaved = storeKey(id, k.trim(), origin).catch(() => { keys.delete(id); toast("Couldn't save the key"); redraw(); }); return true; },
  assist: on => { if (on !== draft.ai) { draft.ai = on; setMode(draft.ask); } },
  matches: json => showMatches(JSON.parse(json)),
  used: () => clearCapture(),
  country: () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone.startsWith('Australia/') ? 'AU' : new Intl.Locale(navigator.language).region || ''; } catch (e) { return ''; } },
  takeQueue: () => { const q = JSON.stringify(readQueue()); localStorage.removeItem('servings.queue'); return q; },
  tab: () => (tab === 'camera' ? (roomy.matches ? 'me' : page) : tab),
  tabBar: show => document.documentElement.classList.toggle('nobar', !show),
  lit: name => { if (tab === 'camera') return; if (name !== 'camera') tab = page = name; light(name); },
  go: show,
  ask: () => { setMode(true); show('camera'); },
  locate: () => {
    const tell = (s, j) => window.onPlace && onPlace(s, j);
    if (!navigator.geolocation) return setTimeout(tell, 0, 'none', null);
    navigator.geolocation.getCurrentPosition(p => tell('ok', JSON.stringify({lat: p.coords.latitude, lon: p.coords.longitude, acc: Math.round(p.coords.accuracy)})), e => tell(e.code === 1 ? 'denied' : 'none', null), {enableHighAccuracy: true, timeout: 15000, maximumAge: 60000});
  },
  compose: (title, detail, tag, hint, button) => { const from = tab; setTag(title, detail, tag, hint, button); setMode(false); setAside(/^\{"(gear|workout)"/.test(tag || '') ? {tab: from, had: draft.photos.length} : null); show('camera'); },
  api: callApi,
  dictate: () => (Speech ? dictate(t => window.onDictate && onDictate(t)) : toast("This browser can't take dictation. Use the mic on your keyboard.")),
  hasPhoto: id => have.has(id),
  deletePhoto: id => { have.delete(id); tx('photos', 'readwrite', s => s.delete(id)).catch(() => {}); },
  workout: json => {  // a page can time the rest while it's open. It can't see the phone being picked up
    clearTimeout(restTimer);
    const w = json ? JSON.parse(json) : null, left = w ? w.restUntil - Date.now() : 0;
    barWorkout = w;
    resumeBar();
    if (left > 0) restTimer = setTimeout(() => { if (navigator.vibrate) navigator.vibrate([200, 100, 200]); new Audio('latch.mp3').play().catch(() => {}); if (document.hidden) return; toast(w.next.length ? `Rest over. Next: ${w.next[0].exercise}` : 'Rest over'); }, left);
  },
  crash: () => localStorage.getItem('servings.crash'),
  wipe: async () => {
    wiped = true; if (peers) peers.postMessage({wiped: true}); stopCamera();
    try {
      await Promise.all(['data', 'photos', 'vault'].map(s => tx(s, 'readwrite', x => x.clear())));
      const kept = await stillStore(); if (kept) await new Promise(ok => { const t = kept.transaction('p', 'readwrite'); t.objectStore('p').clear(); t.oncomplete = t.onerror = t.onabort = ok; });
      Object.keys(localStorage).filter(k => k.startsWith('servings.')).forEach(k => localStorage.removeItem(k));
    } catch (e) { return toast("Couldn't delete everything. Clear this site's data in your browser's settings instead"); }
    location.replace(location.pathname);
  },
  backup: (name, json, ids) => { saveBackup(name, json, JSON.parse(ids)).catch(() => toast("Couldn't make the backup")); },
  exportFile: (name, type, data) => { saveFile(name, new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))], {type})); toast(`Saved ${name} to your downloads`); },
  restore: () => $('fjson').click(),
};
$('fjson').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f && window.onImport) await openFile(f); };

/* ---------- start ---------- */
setMode(false);
const load = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error(`Couldn't load ${src}`)); document.body.append(s); });
/** Photos are served from storage by the service worker, so it has to be in charge before any are shown. */
async function worker() {
  if (!('serviceWorker' in navigator)) return;
  await navigator.serviceWorker.register('sw.js');
  await navigator.serviceWorker.ready;
  if (!navigator.serviceWorker.controller) await Promise.race([new Promise(ok => navigator.serviceWorker.addEventListener('controllerchange', ok, {once: true})), new Promise(ok => setTimeout(ok, 2000))]);
}
(async () => {
  try {
    const [names, values, ids, vault] = await Promise.all([tx('data', 'readonly', s => s.getAllKeys()), tx('data', 'readonly', s => s.getAll()), tx('photos', 'readonly', s => s.getAllKeys()), tx('vault', 'readonly', s => s.getAllKeys())]);
    names.forEach((n, i) => { mem[n] = values[i]; });
    vault.forEach(k => { if (k === 'key') keys.add('anthropic'); else if (k.startsWith('key:')) keys.add(k.slice(4)); });
    Native.assist(keys.size > 0); // a first guess: the app says for sure once it has loaded
    const want = new URLSearchParams(location.search).get('open');
    const old = {diary: 'eat', feed: 'eat', stats: 'eat', me: 'eat'}, to = roomy.matches ? (old[want] || ['sleep'].includes(want) ? 'me' : want) : old[want] || want;  // home screen shortcuts from before the pages
    show((roomy.matches ? ['me', 'train', 'camera', 'export'] : ['train', 'eat', 'sleep', 'camera']).includes(to) ? to : !roomy.matches || (mem.active && mem.active !== 'null') ? 'train' : keys.size || mem.settings ? 'camera' : 'me');
    ids.forEach(i => have.add(i));
    await worker().catch(crashed);
    for (const s of __SCRIPTS__) await load(s);
    booted = true;
    if (tab !== 'camera' && tab !== ui.tab) onTab(tab); // calling it for the same tab would close the first-run setup
  } catch (e) {
    crashed(e);
    $('app').hidden = false;
    $('app').innerHTML = '<main><h1>Lungebox can\'t start</h1><p class="lead">This browser is blocking storage. Turn off private browsing, or allow site data, then reload.</p></main>';
  }
})();
