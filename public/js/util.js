// Small helpers used everywhere: seeded random numbers, clamping, picking.
// No page code here, so the rules can use it in Node too.

// A random number maker from a seed (the same seed always gives the same
// numbers, so a fight can be replayed). Returns a function giving 0 to 1.
export function rng(seed) {
  let a = (seed >>> 0) || 1;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Keeps v between lo and hi.
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// A random item from a list, using the random maker r (or Math.random).
export const pick = (list, r = Math.random) => list[Math.floor(r() * list.length)];

// Shuffles a copy of a list.
export function shuffle(list, r = Math.random) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// Today's date as YYYY-MM-DD, in the player's own time zone.
export function today(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// A number from a text (for picking the same daily challenges all day).
export function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
