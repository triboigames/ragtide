// Who is playing, and saved games that follow a player on a TRI_BOI account
// from one device to another.
//
// Every player is treated as if they were under 13, so the player's own name
// is never typed in the game: it's a made-up name like SwiftFox27 from the TRI_BOI accounts
// service, the same in every TRI_BOI game, and changed on the account page
// only. The page never talks to the accounts service itself: it asks this
// game's own server (/api/player and /api/save in src/worker.js), which asks
// accounts with the player's cookie. With no accounts service (a copy on your
// own computer) nobody has a name, and the game plays exactly as before.
//
// The game still saves to this browser first, as it always has. For a player
// on an account, the save (the browser storage keys in KEYS, sent together) is
// also sent to the server a few seconds after a save, and when the game starts
// the newer of this browser's copy and the server's is kept. A free player's
// game stays on the device.
//
// Next to the save, the browser keeps a note about it (META_KEY):
//   owner    the player id it belongs to, or null if made without an account
//   savedAt  when it was made (milliseconds since 1970, from this device)
//   uploaded true once the server has a copy
// The note matters when two players share a device (two children, or a
// parent switching players on the account page): a save that belongs to
// somebody else is never handed to the player playing now, free or on an
// account. If the server doesn't have it, it is put aside under its owner's
// id (asideKey) and given back the next time its owner plays here.

// The browser storage key that makes up the save (progress, unlocks,
// mastery and settings). Its backup copy stays
// on the device. (Written out here, not imported from save.js, because
// save.js imports this file.)
const KEYS = ['ragtide.save'];
const META_KEY = 'ragtide.cloud';
const BACKUP_KEY = 'ragtide.cloudBackup';
// How long the game waits at start for the server before playing on without it.
const WAIT_MS = 20000;
// How long after a save it's sent, so a game that saves often sends at most
// one save in that time.
const SEND_AFTER_MS = 10000;
// Browsers only finish sending a request after the page has closed when it is
// under 64 KB, so a bigger save left unsent on the way out waits for next time.
const KEEPALIVE_LIMIT = 60000;

// Where somebody else's save is put aside on this device, by their player id.
const asideKey = id => META_KEY + "-aside-" + id;

let player = null;    // {id, name, member}, once startCloud has found one
let synced = false;  // true once this browser has seen the server's copy
let timer = 0;       // the save waiting to be sent, if any

// Reads a key from browser storage as JSON, or null.
function readJSON(key) {
  try { return JSON.parse(localStorage.getItem(key)) || null; } catch { return null; }
}

// Writes a value to browser storage as JSON, or removes the key for null.
function writeJSON(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch { /* storage blocked or full */ }
}

// The note about the save in this browser.
const readMeta = () => readJSON(META_KEY) || {};
// Writes the note.
function writeMeta(meta) {
  try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch { /* storage blocked */ }
}

// The save as it is in this browser now: {key: text} for each of KEYS that's
// there, or null if none is.
function snapshot() {
  const keys = {};
  try {
    for (const key of KEYS) {
      const text = localStorage.getItem(key);
      if (text !== null) keys[key] = text;
    }
  } catch { return null; }
  return Object.keys(keys).length ? keys : null;
}

// Puts a save into this browser: each of KEYS from keys, and any it doesn't
// have removed. The backup copy save.js keeps is of the save being replaced,
// so it goes too: otherwise loadData could bring back the old progress (or
// another player's) when the new save is missing.
function restore(keys) {
  try {
    for (const key of KEYS) {
      if (typeof keys?.[key] === 'string') localStorage.setItem(key, keys[key]);
      else localStorage.removeItem(key);
    }
    for (const key of KEYS) localStorage.removeItem(key + '.bak');
  } catch { /* storage blocked: play on with what's here */ }
}

// Sends a save to the server. Resolves to true if the server has it now:
// stored, or it already had a newer one (the newer save is always the one
// kept, so sending an old one does no harm).
async function send(keys, savedAt, leaving = false) {
  const body = JSON.stringify({ save: { keys: keys || {} }, savedAt });
  try {
    const res = await fetch('/api/save', { method: 'PUT', headers: { 'content-type': 'application/json' }, body, keepalive: leaving && body.length < KEEPALIVE_LIMIT });
    return res.ok;
  } catch {
    return false;
  }
}

// Asks the server who is playing here (it makes a free player if nobody is),
// makes the save in this browser theirs (claim), and for a player on an
// account makes it their newest one.
// Call it once at start, before the game reads its save. Resolves to
// {id, name, member}, or null when there's no accounts service or the server
// couldn't be reached.
export async function startCloud() {
  try {
    const res = await fetch('/api/player', { signal: AbortSignal.timeout(WAIT_MS) });
    if (!res.ok) return null;
    const { accounts, player: p } = await res.json();
    if (!accounts || !p || typeof p.id !== 'string' || typeof p.name !== 'string' || !/^[A-Za-z0-9]{3,24}$/.test(p.name)) return null;
    player = { id: p.id, name: p.name, member: p.member === true || p.premium === true };
  } catch {
    return null;
  }
  claim(player.id);
  if (player.member) await sync(player.id);
  return player;
}

// Makes the save in this browser player me's, for every player, free or on
// an account. Somebody else's save is put aside under their id (unless the
// server already has it), and me's own, if it was put aside here before,
// comes back. A save with no owner, made before this device had a player,
// becomes me's.
function claim(me) {
  // A save put aside by an older copy of this file, in one key for everyone.
  const old = readJSON(BACKUP_KEY);
  if (old?.owner && !readJSON(asideKey(old.owner))) writeJSON(asideKey(old.owner), { savedAt: old.savedAt, keys: old.keys });
  writeJSON(BACKUP_KEY, null);
  const meta = readMeta();
  if (meta.owner === me) return;
  if (!meta.owner) {
    writeMeta({ ...meta, owner: me });
    return;
  }
  const keys = snapshot();
  if (keys && !meta.uploaded) writeJSON(asideKey(meta.owner), { savedAt: meta.savedAt, keys });
  const mine = readJSON(asideKey(me));
  writeJSON(asideKey(me), null);
  restore(mine?.keys || null);
  writeMeta(mine ? { owner: me, savedAt: mine.savedAt, uploaded: false } : { owner: me });
}

// Makes this browser hold the newest save of player me: from here or the
// server, whichever is newer.
async function sync(me) {
  // A save of ours put aside here by an older copy of this file: send it up.
  const aside = readJSON(asideKey(me));
  if (aside && (await send(aside.keys, aside.savedAt))) writeJSON(asideKey(me), null);
  // claim has already made the save here ours (or left none).
  const keys = snapshot();
  let meta = readMeta();
  // A save here that the server may not have: one made before this device had
  // an account player, or one that didn't get sent. It becomes this player's.
  // A save from before saves were timed counts as the oldest possible.
  if (keys && !(meta.owner === me && meta.uploaded)) {
    const savedAt = meta.savedAt || Date.UTC(2026, 0, 1);
    writeMeta({ owner: me, savedAt, uploaded: await send(keys, savedAt) });
    meta = readMeta();
  }
  // Now take the server's copy if it's newer than what's here.
  let cloud = null;
  try {
    const res = await fetch('/api/save', { signal: AbortSignal.timeout(WAIT_MS) });
    if (!res.ok) throw new Error(res.status);
    cloud = (await res.json()).save;
  } catch {
    // Can't reach the server: play on with what this device has, but send
    // nothing this time. A new game made here now would be newer than the
    // player's real one on the server, and would replace it.
    return;
  }
  if (cloud?.save?.keys && typeof cloud.savedAt === 'number' && (!keys || cloud.savedAt > (meta.savedAt || 0))) {
    restore(cloud.save.keys);
    writeMeta({ owner: me, savedAt: cloud.savedAt, uploaded: true });
  }
  synced = true;
}

// Call after every save (or deleted save) in this browser. Notes whose save
// it is, and for a player on an account sends it to the server a few seconds
// later (once this browser has seen the server's copy at start).
export function cloudSaved() {
  if (player && !player.member) writeMeta({ owner: player.id, savedAt: Date.now(), uploaded: false });
  if (!player?.member || !synced) return;
  writeMeta({ owner: player.id, savedAt: Date.now(), uploaded: false });
  if (!timer) timer = setTimeout(upload, SEND_AFTER_MS);
}

// Sends the save in this browser now, if it hasn't been sent.
async function upload(leaving = false) {
  clearTimeout(timer);
  timer = 0;
  const meta = readMeta();
  if (!player?.member || meta.owner !== player.id || meta.uploaded) return;
  const ok = await send(snapshot(), meta.savedAt, leaving);
  // Only mark it sent if no newer save was made meanwhile.
  if (ok && readMeta().savedAt === meta.savedAt) writeMeta({ ...meta, uploaded: true });
}

// A save still waiting when the page is closed or hidden is sent straight away.
addEventListener('pagehide', () => { if (timer) upload(true); });
document.addEventListener('visibilitychange', () => { if (document.hidden && timer) upload(true); });
