// The checks `npm test` runs: every file starts with a comment, no borrowed
// words from other games or series, the data fits together, every move of
// every Wildfruit works, whole fights between computer players finish in
// every arena and mode, and progress (saves, buying, rewards) behaves.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Match, DT, tryCast, awaken } from '../public/js/sim.js';
import { think } from '../public/js/ai.js';
import { castMove, moveFor } from '../public/js/moves.js';
import { Run, MODES } from '../public/js/modes.js';
import { FIGHTERS, BOSSES, FIGHTER_BY_ID, STYLES } from '../public/js/data/fighters.js';
import { FRUITS, FRUIT_BY_ID, RARITIES, CATEGORIES, PASSIVES, fruitAbilities } from '../public/js/data/fruits.js';
import { ARENAS, TRAINING_ARENA } from '../public/js/data/arenas.js';
import { ACHIEVEMENTS, CHALLENGES, COSMETICS } from '../public/js/data/rewards.js';
import * as P from '../public/js/progress.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0, checks = 0;

// Records one check.
function ok(cond, what) {
  checks++;
  if (!cond) { fails++; console.log('FAIL', what); }
}

// Every file under a folder.
function walk(dir) {
  return readdirSync(dir).flatMap(n => { const p = join(dir, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
}

// ── Files ──────────────────────────────────────────────────────────────
const code = [...walk(join(root, 'public')), ...walk(join(root, 'src')), ...walk(join(root, 'tests'))].filter(p => /\.(js|css|html)$/.test(p));
for (const p of code) {
  const text = readFileSync(p, 'utf8');
  const first = text.split('\n').find(l => l.trim() && !l.startsWith('<!doctype'));
  ok(/^\s*(\/\/|\/\*|<!--)/.test(first), `${p} starts with a comment saying what it is for`);
  if (p.endsWith('.html')) {
    ok(!/<script(?![^>]*src=)[^>]*>/.test(text), `${p} has no inline script`);
    ok(!/style="/.test(text), `${p} has no inline style`);
  }
}

// Words from other games and series that must never appear.
const BANNED = ['devil fruit', 'haki', 'luffy', 'zoro', 'nami', 'sanji', 'usopp', 'chopper', 'gomu', 'mera mera', 'hie hie', 'goro goro', 'yami yami', 'no mi', 'nika', 'gear 5', 'gear fifth', 'one piece',
  'straw hat', 'yonko', 'yonkou', 'shichibukai', 'marineford', 'grand line', 'new world', 'den den', 'conqueror', 'armament', 'observation', 'supreme duelist', 'stickman', 'blox', 'roblox', 'kaido', 'shanks', 'whitebeard', 'blackbeard', 'akainu', 'kizaru', 'aokiji'];
const words = [...code, join(root, 'README.md'), join(root, 'AGENTS.md')].filter(p => { try { statSync(p); return true; } catch { return false; } });
for (const p of words) {
  if (p.endsWith('run.js')) continue;
  const text = readFileSync(p, 'utf8').toLowerCase();
  for (const w of BANNED) ok(!new RegExp(`\\b${w}\\b`).test(text), `${p} doesn't use the borrowed word "${w}"`);
}

// ── Data ───────────────────────────────────────────────────────────────
const KINDS = ['shot', 'beam', 'dash', 'slam', 'wave', 'burst', 'pull', 'zone', 'rain', 'strike', 'grab', 'blink', 'buff', 'summon', 'wall', 'orbit', 'hit', 'spin', 'form', 'counter', 'trap'];
ok(FRUITS.length >= 60, `at least 60 Wildfruits (${FRUITS.length})`);
ok(new Set(FRUITS.map(f => f.id)).size === FRUITS.length, 'fruit ids are different');
ok(new Set(FRUITS.map(f => f.name)).size === FRUITS.length, 'fruit names are different');
let abilities = 0;
for (const f of FRUITS) {
  ok(CATEGORIES[f.cat], `${f.id} has a known category`);
  ok(RARITIES[f.rarity], `${f.id} has a known rarity`);
  ok(f.moves.length === 4, `${f.id} has four moves`);
  ok(f.passive.length >= 1 && f.passive.every(p => PASSIVES[p]), `${f.id} has known passives`);
  ok(f.aw?.name && f.aw.move?.k, `${f.id} has an awakening`);
  for (const m of [...f.moves, f.ult, f.aw.move]) {
    ok(typeof m.n === 'string' && m.n.length > 1, `${f.id} move has a name`);
    ok(KINDS.includes(m.k), `${f.id} ${m.n} has a known kind (${m.k})`);
    ok(m.k === 'form' || m.k === 'buff' || m.k === 'blink' || m.k === 'counter' || m.k === 'wall' || m.k === 'summon' || m.dmg > 0 || m.k === 'pull' || m.k === 'zone', `${f.id} ${m.n} does damage or something else`);
  }
  if (f.cat === 'beast') ok(f.moves[0].k === 'form', `${f.id}: a Beast fruit's first move is its form`);
  abilities += fruitAbilities(f).length;
}
ok(new Set(FRUITS.flatMap(f => [...f.moves, f.ult].map(m => m.n))).size > FRUITS.length * 5 - 10, 'move names are (nearly all) different');
for (const r of Object.keys(RARITIES)) ok(FRUITS.some(f => f.rarity === r), `there is a ${r} fruit`);
ok(FIGHTERS.length >= 20, `at least 20 fighters (${FIGHTERS.length})`);
for (const f of [...FIGHTERS, ...BOSSES]) {
  ok(STYLES[f.style], `${f.id} has a known style`);
  ok(FRUIT_BY_ID[f.fruit], `${f.id}'s favourite fruit exists`);
}
ok(ARENAS.length >= 10, `at least 10 arenas (${ARENAS.length})`);
for (const a of [...ARENAS, TRAINING_ARENA]) ok(a.spawns.length >= 2 && a.plats.length >= 1, `${a.id} has spawns and platforms`);
ok(MODES.length >= 9, 'nine modes');

// ── Every move works ───────────────────────────────────────────────────
const arena = ARENAS[0];
for (const f of FRUITS) {
  for (let s = 0; s < 5; s++) {
    for (const awake of [false, true]) {
      const m = new Match({ arena, seed: 7, training: true, infiniteEnergy: true, fighters: [
        { def: FIGHTERS[0], fruit: f.id, team: 0, mastery: 10 }, { def: FIGHTERS[1], fruit: 'pogo', team: 1 }] });
      const me = m.fighters[0], foe = m.fighters[1];
      foe.x = me.x + 160;
      let threw = null;
      try {
        for (let i = 0; i < 30; i++) m.step([]);
        if (awake) { me.aw = 100; awaken(m, me); }
        me.en = 100;
        tryCast(m, me, s);
        for (let i = 0; i < 60 * 4; i++) m.step([]);
      } catch (e) { threw = e; }
      ok(!threw, `${f.id} slot ${s}${awake ? ' awakened' : ''} runs (${threw?.message})`);
      ok([me, foe].every(x => Number.isFinite(x.x) && Number.isFinite(x.y) && Number.isFinite(x.hp)), `${f.id} slot ${s} keeps numbers sane`);
      ok(me.stats.casts === 1 || awake, `${f.id} slot ${s} was cast`);
    }
  }
}

// Aiming with the mouse: a shot flies towards the cursor, even behind you and up.
{
  const fid = FRUITS.find(f => f.moves[0].k === 'shot').id;
  const m = new Match({ arena, seed: 7, training: true, infiniteEnergy: true, fighters: [
    { def: FIGHTERS[0], fruit: fid, team: 0 }, { def: FIGHTERS[1], fruit: 'pogo', team: 1 }] });
  const me = m.fighters[0];
  for (let i = 0; i < 30; i++) m.step([]);
  me.face = 1;
  me.input = { aim: { x: me.x - 300, y: me.y - 400 } };
  tryCast(m, me, 0);
  const shot = m.ents.find(e => e.type === 'proj' && e.owner === me);
  ok(me.face === -1, 'casting turns you towards the cursor');
  ok(shot && shot.vx < 0 && shot.vy < 0, 'a shot flies up and back towards the cursor');
}

// ── Whole fights ───────────────────────────────────────────────────────
// Plays one Match with computer players until it ends (or a limit).
function play(opts, limit = 60 * 150, run = null) {
  const m = new Match({ timer: 99, ...opts });
  let n = 0;
  while (!m.over && n < limit) {
    m.step(m.fighters.map(f => (f.cpu === null || f.cpu === undefined ? {} : think(m, f))));
    run?.tick(m);
    m.events.length = 0; n++;
    for (const f of m.fighters) if (!Number.isFinite(f.x) || !Number.isFinite(f.y) || !Number.isFinite(f.hp)) { ok(false, `numbers stay sane in ${opts.arena.id}`); return m; }
  }
  return m;
}
let ended = 0, kos = 0;
const GAMES = Number(process.env.FIGHTS || 48);
for (let g = 0; g < GAMES; g++) {
  const a = ARENAS[g % ARENAS.length];
  const m = play({ arena: a, seed: g + 1, fighters: [
    { def: FIGHTERS[g % FIGHTERS.length], fruit: FRUITS[(g * 2) % FRUITS.length].id, team: 0, cpu: g % 4, mastery: 5 },
    { def: FIGHTERS[(g + 5) % FIGHTERS.length], fruit: FRUITS[(g * 2 + 1) % FRUITS.length].id, team: 1, cpu: (g + 1) % 4, mastery: 5 }] });
  if (m.over) ended++;
  if (m.fighters.some(f => f.hp <= 0)) kos++;
}
ok(ended === GAMES, `every computer fight ends (${ended}/${GAMES})`);
ok(kos >= GAMES * 0.6, `most fights end in a knock-out, not the clock (${kos}/${GAMES})`);

// Every mode runs from start to finish with computer players in the people's places.
const cpuSpec = (id, fruit, who) => ({ def: FIGHTER_BY_ID[id], fruit, cpu: who === 'dummy' ? null : typeof who === 'number' ? who : 2, mastery: 4, nerve: { keen: 5, steel: 5, crown: 5 } });
for (const mode of MODES.map(x => x.id)) {
  const run = new Run({ mode, p1: { fighter: 'kip', fruit: 'ember' }, p2: mode === 'versus' ? { fighter: 'vela', fruit: 'frost' } : null, opp: { fighter: 'random', fruit: 'random', cpu: 1 }, arena: 'random', rounds: 1, teamSize: 3, cpu: 1, seed: 3 }, cpuSpec);
  let guard = 0, last;
  while (!run.over && guard++ < 12) {
    const opts = run.nextMatch();
    if (mode === 'training') opts.training = false;
    const m = play({ ...opts, training: false }, 60 * 200, run);
    if (!m.over) m.finish(m.fighters.filter(f => f.hp > 0).sort((a, b) => b.hp / b.maxHp - a.hp / a.maxHp)[0]?.team ?? -1);
    last = run.roundOver(m);
  }
  ok(run.over, `${mode} finishes (${last})`);
  const r = run.result();
  ok(typeof r.dmg === 'number', `${mode} gives a result`);
}

// ── Progress ───────────────────────────────────────────────────────────
const save = P.newSave();
ok(P.checkSave(JSON.parse(JSON.stringify(save))).coins === save.coins, 'a save survives being stored and read');
ok(P.checkSave(null).level === 1 && P.checkSave({ coins: 'lots', fruits: ['nope', 'ember'] }).fruits.includes('ember'), 'broken saves are mended');
const earned = P.recordMatch(save, { mode: 'duel', won: true, kos: 1, dmg: 900, taken: 0, fruit: 'pogo', ults: 2 });
ok(earned.xp > 0 && earned.coins > 0, 'a win gives experience and coins');
ok(save.ach.first_win && save.ach.perfect, 'achievements are earned');
ok(P.claimDaily(save, '2026-12-30') === 100 && P.claimDaily(save, '2026-12-30') === 0 && P.claimDaily(save, '2026-12-31') === 150, 'daily rewards and streaks work');
save.coins = 100000;
ok(P.buyFighter(save, 'drake') && save.fighters.includes('drake'), 'fighters can be bought');
ok(P.buyFruit(save, 'volt') && save.fruits.includes('volt'), 'fruits can be bought');
ok(P.openChest(save, () => 0.5), 'chests give a fruit');
ok(P.trainNerve(save, 'keen') && !P.trainNerve(save, 'crown'), 'Nerve trains, Crown needs unlocking');
save.xp = 1e6; save.level = P.levelFor(save.xp);
ok(P.unlockCrown(save) && P.trainNerve(save, 'crown'), 'Crown Nerve unlocks');
ok(P.useCosmetic(save, 'trail_gold') && save.cosm.trail === 'trail_gold', 'cosmetics can be bought and worn');
ok(P.todaysChallenges(save, '2026-12-31').length === 3, 'three daily challenges');
ok(ACHIEVEMENTS.length >= 20 && CHALLENGES.length >= 10 && COSMETICS.length >= 12, 'enough achievements, challenges and cosmetics');

console.log(`\n${FIGHTERS.length} fighters, ${BOSSES.length} bosses, ${FRUITS.length} Wildfruits, ${abilities} abilities, ${ARENAS.length} arenas, ${MODES.length} modes.`);
console.log(`${checks - fails} of ${checks} checks passed.`);
if (fails) process.exit(1);
void DT; void castMove; void moveFor;
