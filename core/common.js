'use strict';
/* Small things used all over: counting and listing in words, middles of lists, pounds. Loads first and needs nothing. */
/** Pounds in a kilogram. Weights are always saved in kg. */
const POUNDS = 2.20462;
/** "1 set", "3 sets", "1,200 sets". many is for words that don't just take an s. */
const countOf = (n, one, many = `${one}s`) => `${n.toLocaleString('en-AU')} ${n === 1 ? one : many}`;
/** "Chest", "Chest and Back", "Chest, Back and Biceps". */
const listOf = l => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);
/** The middle number, and the higher of the two middle ones when there's an even count. */
const midOf = l => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)];
/** The middle number, halfway between the two middle ones when there's an even count. */
const halfwayOf = l => { const s = [...l].sort((a, b) => a - b); return (s[Math.floor((s.length - 1) / 2)] + s[Math.floor(s.length / 2)]) / 2; };
/** Sorts workouts oldest first. */
const byStart = (a, b) => a.start - b.start;
/** Two words that differ by one letter: changed, missing, extra or swapped with the next. */
function oneOff(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) || a.slice(i) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}

if (typeof module !== 'undefined') module.exports = {POUNDS, countOf, listOf, midOf, halfwayOf, byStart, oneOff};
