'use strict';
/* Which gym you're at. Off until you turn it on, checked once when a workout starts or when you ask, and always yours to change.
   A gym can hold a spot {lat, lon}. Spots stay in gear.json and your backups, and are never part of anything sent to AI. */
const NEAR_M = 150; // CHOICE: roughly a large gym and its car park
let place = null, placing = '', placeNote = ''; // place = {lat, lon, acc, at}, the last reading, kept only while the app is open
const metres = (a, b) => { const r = Math.PI / 180, x = (b.lon - a.lon) * r * Math.cos((a.lat + b.lat) / 2 * r), y = (b.lat - a.lat) * r; return Math.hypot(x, y) * 6371000; };
/** The closest gym with a spot within reach of a reading, or null. A vague reading reaches a little further. */
function gymAt(p, gyms) { return gyms.filter(g => g.spot).map(g => ({g, d: metres(p, g.spot)})).filter(x => x.d <= NEAR_M + Math.min(100, p.acc || 0)).sort((a, b) => a.d - b.d).map(x => x.g)[0] || null; }
const freshPlace = () => (place && Date.now() - place.at < 20 * 60000 && place.acc <= 150 ? place : null);
const herePlace = () => { const p = freshPlace(); return p ? {lat: Math.round(p.lat * 1e5) / 1e5, lon: Math.round(p.lon * 1e5) / 1e5} : null; };
const training1 = () => !!active && !active.editing;
/** The gym of the workout in progress, or the last one used. */
const gymNow = () => (active ? active.gym || null : gear.gym);
/** asked: you pressed a button to say this is about where you are now, so a gym you name next is here even without a workout running. */
function locateGym(asked) { if (placing) return; placing = asked === true ? 'asked' : 'yes'; placeNote = ''; redraw(); Native.locate(); }
window.onPlace = (status, json) => {
  const asked = placing === 'asked';
  placing = '';
  if (status === 'ok') {
    place = {...JSON.parse(json), at: Date.now(), asked};
    const g = place.acc <= 500 ? gymAt(place, gear.gyms) : null;
    if (place.acc > 500) placeNote = 'Only a rough location came back. Allow precise location, or pick your gym above.';
    else if (g) placeNote = `Looks like ${g.name}.`;
    else placeNote = gear.gyms.length ? "You don't seem to be at a gym you've saved. Pick or add it above, and it will be recognised next time." : 'Got it. Name this gym above, and it will be recognised next time.';
    // A gym you picked yourself for this workout is never overruled.
    if (training1() && !active.gymPicked && place.acc <= 500) { if (g || gear.gyms.some(x => x.id === active.gym && x.spot)) saveActive({...active, gym: g ? g.id : null}); }
    if (g && gear.gym !== g.id) saveGear({gym: g.id});
  } else placeNote = {denied: "Location isn't allowed. Turn it on for this app in your phone's settings, or pick your gym above.", off: "Your phone's location is turned off.", none: "Couldn't find where you are. Being indoors can do that. Pick your gym above."}[status] || "Couldn't find where you are.";
  redraw();
};
/** You say where you are. The first time, that also teaches the app where that gym is. */
function pickGym(id) {
  placeNote = '';
  const spot = herePlace(), g = gear.gyms.find(x => x.id === id);
  if (training1()) saveActive({...active, gym: id, gymPicked: true}); else if (active) saveActive({...active, gym: id});
  saveGear({gym: id, ...(g && !g.spot && spot && (training1() || place.asked) ? {gyms: gear.gyms.map(x => (x.id === id ? {...x, spot} : x))} : {})});
}
/** Adds a gym by name, or finds the one already called that. Returns its id. */
function gymNamed(name) {
  const at = name.trim(), had = gear.gyms.find(g => g.name.toLowerCase() === at.toLowerCase());
  if (had) return had.id;
  const id = uid(); saveGear({gyms: [...gear.gyms, {id, name: at}]});
  return id;
}
const editGym = (id, c) => saveGear({gyms: gear.gyms.map(g => (g.id === id ? {...g, ...c} : g))});
/** Machines there stay on your list without a gym. */
function removeGym(id) { saveGear({gyms: gear.gyms.filter(g => g.id !== id), gym: gear.gym === id ? null : gear.gym, list: gear.list.map(g => (g.gym === id ? {...g, gym: null} : g))}); if (active && active.gym === id) saveActive({...active, gym: null}); }
/** For an exercise on another gym's machine: your machine of the same kind here, null if none, undefined if it isn't elsewhere. */
function sameHere(name) { const g = gearOf(name), here = gymNow(); return !g || !g.gym || !here || g.gym === here || !training1() ? undefined : gear.list.find(x => x.gym === here && x.type && x.type === g.type && sameSides(x.name, name)) || null; }
