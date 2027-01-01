'use strict';
/* The contract between Lungebox and whatever it runs on. A platform provides an object called `Native` with every
   method below. To support a new platform, write these and load the shared files. Nothing in core/ or ui/ should change.

   The platform calls back into the app with:
     onApi(id, status, body)   an answer to Native.api. If status is 0, body is 'nokey', 'offline', 'timeout' or a message
     onQueue()                 something was captured, collect it with takeQueue
     onTab(name)               the platform left its capture screen for one of the app's pages: train, eat or sleep ('me' still means eat). A platform with tabs of its own, for
                               wide screens, sends me, train or export. The capture screen, which it calls camera, is the platform's: it opens over the pages and has its own way to close
     onCapture()               the capture screen is now showing
     onAgain()                 the person asked, on the capture screen, to repeat an earlier meal
     onBack()                  back was pressed. Returns true if a sheet was closed (sheetOpen() says if one is)
     onResumeApp()             the app came back to the front
     onDictate(text)           dictated words, when a screen asked for them
     onImport(text, photos)    contents of a file picked after restore(), and the ids of any photos that came with it as JSON
     onPlace(status, json)     after locate. 'ok' with {lat, lon, acc in metres}, or 'denied', 'off' or 'none'
     onTime(time)              the time chosen in Clock's pick, as 18:05
     onStored(name, json)      optional: another window of the same app saved something
     onTyped(text)             the capture note changed. Answers through matches
     onFind(text, pick, photos, ask)  the platform has switched to eat: open the food list for what was typed. pick is a match's id or '', photos the ids on screen as JSON, ask true in "What to eat"
   It also serves photo/ID and thumb/ID as JPEGs, and shows its own capture screen. */
const CONNECTOR = {
  // method: number of arguments
  read: 1,        // (name) -> saved JSON text or null
  write: 2,       // (name, json) -> true if saved
  list: 0,        // -> JSON array of saved names
  hasKey: 1,      // (service) -> is an API key saved for it? The key itself is never handed to the app
  setKey: 3,      // (service, key, origin) -> true if saved encrypted. The key may only ever be sent to that origin. '' removes it
  api: 2,         // (id, {url, method, headers, auth: {key: service, header, prefix} or null, body} as JSON). Adds the key if the address matches its origin, follows no
                  // redirects, allows http only on the local network, and swaps "photo-base64:ID" and "photo-dataurl:ID" strings for the picture
  takeQueue: 0,   // -> JSON array of captures {photos, note, ask, at, tag}, removing them
  hasPhoto: 1, deletePhoto: 1,
  tab: 0, go: 1,  // the page showing (never camera), and switch to a page or the camera
  tabBar: 1,      // (show) hide the platform's own tabs, where it has any, while there is something to accept first. On a phone the pages carry their own
  lit: 1,         // (page) the person swiped to this page, so remember it as where the capture screen goes back to. camera means a screen opened from there is showing. Nothing while the capture screen is up
  ask: 0,         // open the capture screen in "What should I eat?" mode
  compose: 5,     // (title, detail, tag, hint, button): open it for one particular thing, named on screen. Photos and a note are optional, hint is the empty note's text,
                  // button is the text on the button, and tag comes back in the queue
  dictate: 0,     // listen, then call onDictate
  backup: 3,      // (filename, json, photo ids as JSON): let the person save one zip holding data.json and photos/ID.jpg for each of those there is. Stored, not compressed
  exportFile: 3,  // (filename, type, base64): let the person save a file, such as Excel
  restore: 0,     // let the person pick a file, then call onImport. From a zip that backup made, its photos are saved first, never over one that is here
  workout: 1,     // (json, or '' when none is running): {title, start, last, restUntil, next: [{exercise, set, plan, ok, reps, rest}], nudge, minutes, glow}. Time the rest. The rest
                  // of what is sent is for the extras below
  locate: 0,      // find where the phone is, once, asking permission if needed. Never in the background. Answers through onPlace
  country: 0,     // -> two-letter country code or ''
  assist: 1,      // (on) is there an AI service to read what is captured? Without one the capture screen's button says "Find food" and calls onFind instead of queueing
  matches: 1,     // (json) [{id, name, sub}] to offer under the capture note as it's typed, [] for none. Tapping one calls onFind
  used: 0,        // what was on the capture screen has been saved from the food list, so clear its note and photos
  crash: 0,       // -> last crash text or null
  wipe: 0,        // delete everything this app has saved, keys, photos, recordings and alarms included, then open it again as if new. Files the person saved elsewhere stay
};
/* Extras: things only some platforms can do. A platform provides the ones it has as objects called NativeGlow, NativeWidgets and so on, and leaves the
   others out. The screens ask EXTRA.glow and so on, and show a feature only where it exists, so a connector never needs a pretend version. Part of an extra
   isn't allowed: all of its methods or none. */
const EXTRAS = {
  Reminders: {    // keeps a workout visible outside the app, and reminds the person to log a set. Calls onLogged() when something is waiting, and onWorkoutOpen() when tapped
    takeLogged: 0,  // -> JSON array of things done outside the app, removing them: a set {at, said}, or a change to the rest {rest: when it ends, or 0}
  },
  Glow: {         // lights the screen of a locked phone when a rest ends
    status: 0,      // -> 'on', or 'blocked' by a phone setting
    ask: 0,         // open that setting
    preview: 0,     // show what it looks like
  },
  Widgets: {      // on the home screen. Calls onStart(what) when one asks to start something: a routine's id, or 'checkin'
    show: 1,        // (json from core/glance.js): what they should say now
    canAdd: 0,      // -> true if the home screen lets an app offer one
    add: 1,         // ('food', 'workout' or 'morning'): offer it
  },
  Icon: {         // the app's own icon, from the ones that ship with it. Named what the bar is made of (a look, or 'rank') and how many plates it has less one: 'lava_3'
    want: 1,        // (name): the one to have. It changes once the app is out of sight, and not during a workout or a recorded night
    picture: 1,     // (name) -> what it looks like on this phone, as a data: address, or ''
  },
  Sleep: {        // when the screen was on, from the log the phone keeps anyway. Nothing may run or wake the phone for this. Calls onSleep(json) after read, null if it failed
    status: 0,      // -> 'none' if there is no such log, 'ask' if not allowed yet, 'on'
    ask: 0,         // open the phone's setting for it
    details: 0,     // open the phone's page about this app
    strict: 0,      // -> true if the phone may refuse that setting to an app installed from a file, until it's allowed on that page
    read: 1,        // (from, ms) -> [[time, 'on' | 'off' | 'lock' | 'unlock' | 'up' | 'down']] since then, oldest first. Only that: never which apps were used
  },
  Recorder: {     // listens overnight, only between start and stop. Sound becomes ten loudness numbers a second and is never saved or sent. Calls onMic() after ask, and onStart('sleeping' or 'awake')
                  // from the notification that must show the whole time
    status: 0,      // -> 'none' without a microphone, 'ask' if not allowed yet, 'on'
    ask: 0,         // for the microphone and for notifications
    start: 0,       // -> true if starting. A night that was cut short carries on. Replaces the last night otherwise
    state: 0,       // -> {start, end, why, running, last, battery, used, charging}. start 0 without a night, end 0 until it ends, why 'you', 'used', 'long' or 'lost', last when its numbers stop, used in percent
    stop: 2,        // (time it ended, why)
    drop: 0,        // as if it never started
    read: 0,        // -> the numbers as base64, a byte each: 0 not recorded, 1 pure silence, else half decibels
    all: 0,         // -> everything measured as base64, for the person to save while this is being tested
    awake: 1,       // (on) the night screen is up: keep the screen on and as dim as it goes, until told otherwise
    log: 0,         // -> [[time, what, detail]] for this night. what: 'start', 'again', 'refused', 'nomic', 'mic', 'closed', 'stop why', 'dark why battery' (why: 'button', 'away', 'closed' or 'battery'), 'light battery', or 'exit' and Android's number for why the app closed
    free: 0, askFree: 0,  // is battery saving kept from closing it, and ask for that
    listen: 1, level: 0,  // (on) for the bar in setup, and how loud it is now in decibels, -1 before anything is heard
  },
  Alarm: {        // wakes the person. The latest time must be given to the phone's own alarm clock at once, and ring whatever happens to the app or the recording. Calls onStart('awake') when they say they're up,
                  // after ending the recording itself
    set: 1,         // (json {at, window, quiet, vibrate, snooze}, or '' for none) -> true if set. window: minutes it may ring early if the recorder hears them sleeping lightly, 0 for exactly then
    state: 0,       // -> {at, next, ringing, volume}. at 0 when none is set, next later than at after a snooze, volume 0 when the phone's alarms are silent
  },
  Bar: {          // an experiment, in dev builds only: films a set and listens for echoes of a high tone, on one clock. Kept on the phone until the person saves or deletes it. Calls onBar() after ask
    may: 0, ask: 0, // is it allowed the camera and microphone, and ask for both
    start: 2,       // (front camera, tone) -> an id, or '' if it can't. Without the tone it only films and the microphone stays off. Ends by itself after 5 minutes, or when the app is left
    stop: 0,        // returns once the files are whole
    state: 0,       // -> {on, secs, tone: decibels the tones stand above the sound around them or -1, volume 0 to 1, cameraWrong, soundWrong, filming, free in MB}
    take: 0,        // -> the small grey pictures since last time as base64: each 4 bytes of milliseconds, biggest first, then 96 x 128 bytes
    sound: 1,       // (id) -> the echo as base64: 4,800 pairs of 16-bit numbers a second around 19.8 kHz, lowest byte first
    info: 1,        // (id) -> how and when it was recorded, as JSON
    label: 2,       // (id, json) -> true if kept: what the person said about it
    list: 0,        // -> [{id, mb, video, echo, whole, label}]
    drop: 1, save: 1, // (id) delete one. (filename) let the person save all of them as one zip
  },
  Clock: {        // how this phone writes the time. Without it the browser's language decides, and the browser draws its own time boxes
    is24: 0,        // -> true if the phone is set to 24-hour time
    set: 1,         // ('12', '24', or '' to follow the phone): how whatever is drawn outside the app's pages, such as the alarm, should write it
    pick: 1,        // (json {time, h24}): let the person choose a time, starting from that one, then call onTime. Nothing if they back out
  },
  Health: {       // workouts, sleep and body numbers from the phone's health app. Both calls answer through onHealth(status, json): json null after ask, or with workouts,
                  // weights, fat, sleep [{start, end, awake, app}], sleepAllowed, height or error after read
    name: 0,        // -> what the person knows it as, such as Health Connect
    status: 0,      // -> 'none' if there is nothing to connect to, 'ask' if not allowed yet, 'on'
    ask: 0, read: 1,  // ask for access, and read the last N days
  },
};
/** The extras this platform has: {glow, widgets, ...}, each null if it hasn't. */
const findExtras = from => Object.fromEntries(Object.keys(EXTRAS).map(k => [k.toLowerCase(), from[`Native${k}`] || null]));
const missingFromExtras = from => Object.entries(EXTRAS).flatMap(([k, methods]) => (from[`Native${k}`] ? Object.keys(methods).filter(m => typeof from[`Native${k}`][m] !== 'function').map(m => `Native${k}.${m}`) : []));
const missingFromConnector = n => Object.keys(CONNECTOR).filter(k => typeof n[k] !== 'function');
if (typeof module !== 'undefined') module.exports = {CONNECTOR, EXTRAS, missingFromConnector, missingFromExtras, findExtras};
else if (missingFromConnector(Native).length || missingFromExtras(window).length) throw new Error(`Connector is missing: ${[...missingFromConnector(Native), ...missingFromExtras(window)].join(', ')}`);
const EXTRA = findExtras(typeof window === 'undefined' ? {} : window);
