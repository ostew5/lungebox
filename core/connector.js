'use strict';
/* The contract between Lungebox and whatever it runs on. A platform provides an object called `Native` with every
   method below. To support a new platform, write these and load the shared files. Nothing in core/ or ui/ should change.

   The platform calls back into the app with:
     onApi(id, status, body)   an answer to Native.api. If status is 0, body is 'nokey', 'offline', 'timeout' or a message
     onQueue()                 something was captured, collect it with takeQueue
     onTab(name)               the person switched to me or train. Eat is the platform's own capture screen, which it calls camera
     onAgain()                 the person asked, on the capture screen, to repeat an earlier meal
     onBack()                  back was pressed. Returns true if a sheet was closed (sheetOpen() says if one is)
     onResumeApp()             the app came back to the front
     onLogged()                a set was logged outside the app, collect it with takeLogged
     onWorkoutOpen()           the person tapped the workout notification
     onStart(what)             a widget asked to start something: a routine's id, or 'checkin'
     onDictate(text)           dictated words, when a screen asked for them
     onImport(text)            contents of a file picked after restore()
     onHealth(status, json)    after healthAsk (json null) or healthRead (json with workouts, weights, fat, height, or error)
     onPlace(status, json)     after locate. 'ok' with {lat, lon, acc in metres}, or 'denied', 'off' or 'none'
     onStored(name, json)      optional: another window of the same app saved something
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
  tab: 0, go: 1,  // current tab, and switch tab
  ask: 0,         // open the capture screen in "What should I eat?" mode
  compose: 5,     // (title, detail, tag, hint, button): open it for one particular thing, named on screen. Photos and a note are optional, hint is the empty note's text,
                  // button is the text on the button, and tag comes back in the queue
  dictate: 0,     // listen, then call onDictate
  export: 2,      // (filename, json): let the person save a file
  exportFile: 3,  // (filename, type, base64): the same for files that aren't text, such as Excel
  restore: 0,     // let the person pick a file, then call onImport
  health: 0,      // -> 'none' if the platform has no health data, 'ask' if not allowed yet, 'on'
  healthAsk: 0, healthRead: 1,  // ask for access, and read the last N days. Both answer through onHealth
  workout: 1,     // (json, or '' when none is running): {title, start, last, restUntil, next: [{exercise, set, plan, ok, reps, rest}], nudge, minutes, glow}. Time the rest,
                  // keep the workout visible, and remind the person to log a set where the platform can
  takeLogged: 0,  // -> JSON array of things done outside the app, removing them: a set {at, said}, or a change to the rest {rest: when it ends, or 0}
  glow: 0,        // -> can the screen light up for the next set while the phone is locked? 'on', 'blocked' by a phone setting, or 'none'
  glowAsk: 0, glowTry: 0,  // open that setting, and show what it looks like
  addWidget: 1,   // ('food', 'workout' or 'morning'): offer to put that widget on the home screen. '' only asks. -> true if the platform can
  glance: 1,      // (json from core/glance.js): what home screen widgets should show
  locate: 0,      // find where the phone is, once, asking permission if needed. Never in the background. Answers through onPlace
  country: 0,     // -> two-letter country code or ''
  crash: 0,       // -> last crash text or null
};
const missingFromConnector = n => Object.keys(CONNECTOR).filter(k => typeof n[k] !== 'function');
if (typeof module !== 'undefined') module.exports = {CONNECTOR, missingFromConnector};
else if (missingFromConnector(Native).length) throw new Error(`Connector is missing: ${missingFromConnector(Native).join(', ')}`);
