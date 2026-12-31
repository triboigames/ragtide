// A player's progress, as plain data and rules: levels and experience,
// coins, unlocked fighters and Wildfruits, fruit mastery, Nerve levels,
// achievements, the daily reward and challenges, and cosmetics. save.js
// keeps it in the browser; this file never touches the page, so npm test
// can check it in Node.
import { FRUITS, FRUIT_BY_ID, RARITIES, STARTER_FRUITS } from './data/fruits.js';
import { FIGHTERS, FIGHTER_BY_ID, STARTER_FIGHTERS } from './data/fighters.js';
import { ACHIEVEMENTS, CHALLENGES, DAILY, COSMETICS, NERVE_TRAIN_COST, NERVE_TRAIN_XP, CROWN_UNLOCK, CHEST_COST } from './data/rewards.js';
import { nerveLevel } from './sim.js';
import { rng, hash, today, shuffle } from './util.js';

export const SAVE_VERSION = 1;

// A brand-new save.
export function newSave() {
  return {
    v: SAVE_VERSION, xp: 0, level: 1, coins: 500,
    fighters: [...STARTER_FIGHTERS], fruits: [...STARTER_FRUITS],
    mastery: {}, nerve: { keen: 0, steel: 0, crown: 0 }, crown: false,
    ach: {}, stats: emptyStats(),
    daily: { last: '', streak: 0 }, challenges: { day: '', list: [] },
    cosm: { owned: ['trail_none', 'aura_none', 'banner_red'], trail: 'trail_none', aura: 'aura_none', banner: 'banner_red' },
    equip: { fighter: 'kip', fruit: 'pogo' },
    settings: { sound: true, music: true, shake: true, numbers: true, touch: 'auto', difficulty: 1, aim: true },
    savedAt: 0,
  };
}

// The running totals that achievements look at.
function emptyStats() {
  return { matches: 0, wins: 0, losses: 0, kos: 0, dmg: 0, awakens: 0, crowns: 0, dodges: 0, tourneyWins: 0, survivalBest: 0, bossKills: 0, bossClears: 0, teamWins: 0, randomWins: 0, perfects: 0 };
}

// Mends a save read from storage: fills in anything missing and drops what
// isn't valid, so a broken or old save never stops the game.
export function checkSave(s) {
  const base = newSave();
  if (!s || typeof s !== 'object') return base;
  const out = { ...base, ...s };
  out.v = SAVE_VERSION;
  out.xp = num(s.xp, 0); out.level = levelFor(out.xp); out.coins = num(s.coins, base.coins);
  out.fighters = uniq([...STARTER_FIGHTERS, ...arr(s.fighters).filter(id => FIGHTER_BY_ID[id] && !FIGHTER_BY_ID[id].boss)]);
  out.fruits = uniq([...STARTER_FRUITS, ...arr(s.fruits).filter(id => FRUIT_BY_ID[id])]);
  out.mastery = {};
  for (const [k, v] of Object.entries(s.mastery || {})) if (FRUIT_BY_ID[k]) out.mastery[k] = num(v, 0);
  out.nerve = { keen: num(s.nerve?.keen, 0), steel: num(s.nerve?.steel, 0), crown: num(s.nerve?.crown, 0) };
  out.crown = !!s.crown;
  out.ach = { ...(s.ach || {}) };
  out.stats = { ...emptyStats() };
  for (const k in out.stats) out.stats[k] = num(s.stats?.[k], 0);
  out.daily = { last: String(s.daily?.last || ''), streak: num(s.daily?.streak, 0) };
  out.challenges = { day: String(s.challenges?.day || ''), list: arr(s.challenges?.list).filter(c => CHALLENGES.some(d => d.id === c.id)) };
  const cosm = s.cosm || {};
  const owned = uniq([...base.cosm.owned, ...arr(cosm.owned).filter(id => COSMETICS.some(c => c.id === id))]);
  out.cosm = { owned, trail: owned.includes(cosm.trail) ? cosm.trail : 'trail_none', aura: owned.includes(cosm.aura) ? cosm.aura : 'aura_none', banner: owned.includes(cosm.banner) ? cosm.banner : 'banner_red' };
  out.equip = { fighter: out.fighters.includes(s.equip?.fighter) ? s.equip.fighter : 'kip', fruit: out.fruits.includes(s.equip?.fruit) ? s.equip.fruit : 'pogo' };
  out.settings = { ...base.settings, ...(s.settings || {}) };
  out.savedAt = num(s.savedAt, 0);
  return out;
}

const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : d);
const arr = v => (Array.isArray(v) ? v : []);
const uniq = a => [...new Set(a)];

// ── Levels ─────────────────────────────────────────────────────────────

// Experience needed to reach a player level.
export function xpForLevel(lv) { return Math.round(120 * (lv - 1) ** 1.6); }
// The player level for an amount of experience (up to 50).
export function levelFor(xp) { let lv = 1; while (lv < 50 && xp >= xpForLevel(lv + 1)) lv++; return lv; }
// A fruit's mastery level (0 to 10) from its mastery experience.
export function masteryLevel(xp) { return Math.min(10, Math.floor(Math.sqrt((xp || 0) / 30))); }
// Mastery experience needed for a mastery level.
export function masteryXpFor(lv) { return lv * lv * 30; }
// What each mastery level gives, for the fruit book.
export const MASTERY_PERKS = [
  [1, '+2.5% damage and -2% cooldowns for every level'],
  [3, 'Awakening uses the fruit\'s awakened move as its ultimate, and a golden glow'],
  [5, 'Awakening lasts 3 seconds longer'],
  [7, 'The awakened move hits 20% harder'],
  [10, 'Mastered: a gold star on the fruit'],
];
// Nerve levels from the save.
export function nerveLevels(save) { return { keen: nerveLevel(save.nerve.keen), steel: nerveLevel(save.nerve.steel), crown: nerveLevel(save.nerve.crown) }; }

// ── After a match ──────────────────────────────────────────────────────

// Adds up a finished match (or mode run) and gives out rewards. r is
// {mode, won, kos, dmg, taken, fruit, ults, awakens, crowns, dodges,
// keenT, steelT, wave, tourneyWon, bossKills, bossClear, team, random}.
// Returns what was earned, for the results screen.
export function recordMatch(save, r) {
  const st = save.stats;
  const fruit = FRUIT_BY_ID[r.fruit];
  st.matches++;
  if (r.won) st.wins++; else if (r.won === false) st.losses++;
  st.kos += r.kos || 0; st.dmg += r.dmg || 0; st.awakens += r.awakens || 0; st.crowns += r.crowns || 0; st.dodges += r.dodges || 0;
  if (r.tourneyWon) st.tourneyWins++;
  if (r.wave) st.survivalBest = Math.max(st.survivalBest, r.wave);
  st.bossKills += r.bossKills || 0;
  if (r.bossClear) st.bossClears++;
  if (r.won && r.team) st.teamWins++;
  if (r.won && r.random) st.randomWins++;
  if (r.won && r.taken === 0) st.perfects++;

  const training = r.mode === 'training';
  const xp = training ? 0 : Math.round(40 + (r.won ? 60 : 0) + (r.kos || 0) * 15 + (r.dmg || 0) / 40 + (r.wave || 0) * 20 + (r.bossKills || 0) * 80 + (r.tourneyWon ? 200 : 0));
  const coins = training ? 0 : Math.round(30 + (r.won ? 50 : 0) + (r.kos || 0) * 10 + (r.wave || 0) * 15 + (r.bossKills || 0) * 60 + (r.tourneyWon ? 300 : 0) + (r.bossClear ? 600 : 0));
  const before = save.level;
  save.xp += xp;
  save.level = levelFor(save.xp);
  let levelCoins = 0;
  for (let lv = before + 1; lv <= save.level; lv++) levelCoins += 100 + lv * 20;
  save.coins += coins + levelCoins;

  // Fruit mastery.
  let masteryUp = null;
  if (fruit) {
    const mb = masteryLevel(save.mastery[fruit.id]);
    save.mastery[fruit.id] = (save.mastery[fruit.id] || 0) + Math.round((training ? 0.4 : 1) * (25 + (r.dmg || 0) / 30 + (r.ults || 0) * 6 + (r.won ? 20 : 0)));
    const ma = masteryLevel(save.mastery[fruit.id]);
    if (ma > mb) masteryUp = ma;
  }
  // Nerve experience comes from using Nerve.
  save.nerve.keen += Math.round((r.keenT || 0) * 2 + (r.dodges || 0) * 3);
  save.nerve.steel += Math.round((r.steelT || 0) * 2);
  if (save.crown) save.nerve.crown += Math.round((r.crowns || 0) * 25);

  const ch = progressChallenges(save, r, fruit);
  const ach = checkAchievements(save);
  return { xp, coins, levelCoins, levelUp: save.level > before ? save.level : null, masteryUp, ach, challenges: ch };
}

// Gives every achievement that is now earned, and its coins. Returns the new ones.
export function checkAchievements(save) {
  const got = [];
  const n = { fruits: FRUITS.length };
  for (const a of ACHIEVEMENTS) {
    if (save.ach[a.id] || !a.check(save.stats, save, n)) continue;
    save.ach[a.id] = true;
    save.coins += a.coins;
    got.push(a);
  }
  return got;
}

// ── Daily reward and challenges ────────────────────────────────────────

// True if today's reward is waiting.
export function dailyReady(save, day = today()) { return save.daily.last !== day; }

// Takes today's reward. A streak goes on if yesterday's was taken too.
// Returns the coins, or 0 if it was already taken today.
export function claimDaily(save, day = today()) {
  if (!dailyReady(save, day)) return 0;
  const y = new Date(day + 'T12:00:00'); y.setDate(y.getDate() - 1);
  const yesterday = today(y);
  save.daily.streak = save.daily.last === yesterday ? save.daily.streak + 1 : 1;
  save.daily.last = day;
  const coins = DAILY[(save.daily.streak - 1) % DAILY.length];
  save.coins += coins;
  return coins;
}

// Today's three challenges (picked the same way all day), made fresh each new day.
export function todaysChallenges(save, day = today()) {
  if (save.challenges.day !== day) {
    const r = rng(hash(day));
    save.challenges = { day, list: shuffle(CHALLENGES, r).slice(0, 3).map(c => ({ id: c.id, prog: 0, done: false })) };
  }
  return save.challenges.list.map(c => ({ ...CHALLENGES.find(d => d.id === c.id), ...c }));
}

// Counts a match towards today's challenges and pays the ones just finished.
function progressChallenges(save, r, fruit) {
  const done = [];
  const vals = {
    won: r.won ? 1 : 0, kos: r.kos || 0, dmg: r.dmg || 0, awakens: r.awakens || 0, ults: r.ults || 0,
    nerveT: Math.max(r.keenT || 0, r.steelT || 0), wave: r.wave || 0, tourneyWon: r.tourneyWon ? 1 : 0, bossKills: r.bossKills || 0,
    wonElement: r.won && fruit?.cat === 'element' ? 1 : 0, wonBeast: r.won && fruit?.cat === 'beast' ? 1 : 0, wonWarp: r.won && fruit?.cat === 'warp' ? 1 : 0,
  };
  for (const c of todaysChallenges(save)) {
    const live = save.challenges.list.find(x => x.id === c.id);
    if (live.done) continue;
    live.prog = c.max ? Math.max(live.prog, vals[c.key] || 0) : live.prog + (vals[c.key] || 0);
    if (live.prog >= c.goal) { live.done = true; save.coins += c.coins; done.push(c); }
  }
  return done;
}

// ── Buying ─────────────────────────────────────────────────────────────

// Unlocks a fighter for coins. Returns true if it worked.
export function buyFighter(save, id) {
  const f = FIGHTER_BY_ID[id];
  if (!f || f.boss || save.fighters.includes(id) || save.coins < f.cost) return false;
  save.coins -= f.cost; save.fighters.push(id);
  checkAchievements(save);
  return true;
}

// What a Wildfruit costs in the shop.
export function fruitPrice(id) { return RARITIES[FRUIT_BY_ID[id].rarity].price; }

// Buys a Wildfruit. Returns true if it worked.
export function buyFruit(save, id) {
  if (!FRUIT_BY_ID[id] || save.fruits.includes(id) || save.coins < fruitPrice(id)) return false;
  save.coins -= fruitPrice(id); save.fruits.push(id);
  checkAchievements(save);
  return true;
}

// Opens a chest: a random Wildfruit you don't own yet (rarer ones are
// less likely). Returns the fruit's id, or null.
export function openChest(save, r = Math.random) {
  const left = FRUITS.filter(f => !save.fruits.includes(f.id));
  if (!left.length || save.coins < CHEST_COST) return null;
  const total = left.reduce((a, f) => a + RARITIES[f.rarity].weight, 0);
  let roll = r() * total;
  let got = left[left.length - 1];
  for (const f of left) { roll -= RARITIES[f.rarity].weight; if (roll <= 0) { got = f; break; } }
  save.coins -= CHEST_COST; save.fruits.push(got.id);
  checkAchievements(save);
  return got.id;
}

// Buys or wears a cosmetic. Returns true if it's now worn.
export function useCosmetic(save, id) {
  const c = COSMETICS.find(x => x.id === id);
  if (!c) return false;
  if (!save.cosm.owned.includes(id)) {
    if (save.coins < c.price) return false;
    save.coins -= c.price; save.cosm.owned.push(id);
  }
  save.cosm[c.kind] = id;
  return true;
}

// Trains a Nerve with coins. Returns true if it worked.
export function trainNerve(save, kind) {
  if (!['keen', 'steel', 'crown'].includes(kind) || save.coins < NERVE_TRAIN_COST) return false;
  if (kind === 'crown' && !save.crown) return false;
  if (nerveLevel(save.nerve[kind]) >= 10) return false;
  save.coins -= NERVE_TRAIN_COST; save.nerve[kind] += NERVE_TRAIN_XP;
  return true;
}

// Awakens Crown Nerve for every fighter (needs a level and coins). Returns true if it worked.
export function unlockCrown(save) {
  if (save.crown || save.level < CROWN_UNLOCK.level || save.coins < CROWN_UNLOCK.coins) return false;
  save.coins -= CROWN_UNLOCK.coins; save.crown = true;
  return true;
}

// The number of fighters and fruits there are, for the collection screen.
export const COUNTS = { fighters: FIGHTERS.length, fruits: FRUITS.length };
