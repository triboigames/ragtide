// The game modes: how fights are put together and strung into a run.
// Classic Duel, Local Versus, AI Battle, Fruit Randomizer, Team Battle,
// Tournament, Survival, Boss Rush and Training. A Run makes the options for
// each round's Match (sim.js), hears how it ended, and says what comes next.
// No page code.
import { FIGHTERS, BOSSES, FIGHTER_BY_ID } from './data/fighters.js';
import { FRUITS } from './data/fruits.js';
import { ARENAS, ARENA_BY_ID, TRAINING_ARENA } from './data/arenas.js';
import { rng, pick, shuffle } from './util.js';

// Every mode, for the menus. players: how many people can play it.
export const MODES = [
  { id: 'duel', name: 'Classic Duel', blurb: 'One on one against the computer. Pick your fighter, fruit and arena.', players: 1 },
  { id: 'versus', name: 'Local Versus', blurb: 'Two players on one keyboard (or two controllers).', players: 2 },
  { id: 'team', name: 'Team Battle', blurb: '2 vs 2 or 3 vs 3. Bring a friend or fight with computer crewmates.', players: 2 },
  { id: 'tournament', name: 'Tournament', blurb: 'Win three fights in a row against tougher and tougher rivals to be champion.', players: 1 },
  { id: 'survival', name: 'Survival', blurb: 'Endless waves of foes. How long can you last?', players: 1 },
  { id: 'bossrush', name: 'Boss Rush', blurb: 'Five giant bosses, one after another, with huge health bars and tricks of their own.', players: 1 },
  { id: 'random', name: 'Fruit Randomizer', blurb: 'Everyone gets a random Wildfruit every round.', players: 2 },
  { id: 'watch', name: 'AI Battle', blurb: 'Sit back and watch two computer fighters battle.', players: 0 },
  { id: 'training', name: 'Training', blurb: 'Practise on a dummy with endless energy and no cooldowns.', players: 1 },
];

// Picks an arena: a chosen one, or a random one if 'random'.
function arenaFor(id, r) {
  if (id && id !== 'random' && ARENA_BY_ID[id]) return ARENA_BY_ID[id];
  return pick(ARENAS, r);
}

// A random fighter that isn't one of those in avoid.
function rivalFighter(r, avoid = []) {
  return pick(FIGHTERS.filter(f => !avoid.includes(f.id)), r);
}

export class Run {
  // cfg: {mode, p1: {fighter, fruit}, p2: {fighter, fruit} (a second
  // person, or null), opp: {fighter, fruit, cpu} (the computer, 'random'
  // allowed), arena, rounds (to win), teamSize, cpu (level), dummy, seed}.
  // spec(fighterId, fruitId, who) builds a fighter for the Match: who is
  // 'p1', 'p2' or a computer level.
  constructor(cfg, spec) {
    this.cfg = cfg;
    this.spec = spec;
    this.mode = cfg.mode;
    this.r = rng(cfg.seed || Date.now());
    this.round = 0;
    this.wins = [0, 0];
    this.stage = 0;
    this.over = false;
    this.won = null;
    this.toWin = this.mode === 'tournament' || this.mode === 'bossrush' || this.mode === 'survival' || this.mode === 'training' ? 1 : (cfg.rounds || 2);
    this.totals = { kos: 0, dmg: 0, taken: 0, ults: 0, awakens: 0, crowns: 0, dodges: 0, keenT: 0, steelT: 0, bossKills: 0 };
    this.wave = 0;
    this.carryHp = 1;
    if (this.mode === 'tournament') this.makeBracket();
    this.log = [];
  }

  // Sets up the eight fighters of a tournament bracket.
  makeBracket() {
    const p = this.cfg.p1;
    const rivals = shuffle(FIGHTERS.filter(f => f.id !== p.fighter), this.r).slice(0, 7);
    this.bracket = [{ id: p.fighter, fruit: p.fruit, you: true }, ...rivals.map(f => ({ id: f.id, fruit: pick(FRUITS, this.r).id }))];
    this.alive = this.bracket.map((_, i) => i);
    this.results = [];
  }

  // Who you fight in the tournament right now (the entry from the bracket).
  tournamentRival() {
    const i = this.alive.indexOf(0);
    const pairIdx = i % 2 === 0 ? i + 1 : i - 1;
    return this.bracket[this.alive[pairIdx]];
  }

  // The options for the next round's Match.
  nextMatch() {
    const c = this.cfg;
    const r = this.r;
    this.round++;
    const fighters = [];
    const randomFruit = () => pick(FRUITS, r).id;
    const fruitFor = (f) => (this.mode === 'random' ? randomFruit() : f);
    const oppFighter = (o) => (o.fighter === 'random' || !o.fighter ? rivalFighter(r, [c.p1?.fighter]).id : o.fighter);
    const oppFruit = (o) => (o.fruit === 'random' || !o.fruit ? randomFruit() : o.fruit);
    let arena = arenaFor(c.arena, r);
    let opts = {};

    if (this.mode === 'training') {
      arena = TRAINING_ARENA;
      fighters.push({ ...this.spec(c.p1.fighter, c.p1.fruit, 'p1'), team: 0 });
      const d = c.opp || {};
      fighters.push({ ...this.spec(oppFighter(d), oppFruit(d), c.dummy === 'cpu' ? (c.cpu ?? 1) : 'dummy'), team: 1, dummy: c.dummy || 'stand' });
      opts = { training: true, infiniteEnergy: c.infinite !== false, noCooldown: c.noCooldown !== false };
    } else if (this.mode === 'watch') {
      const a = c.p1, b = c.opp;
      fighters.push({ ...this.spec(a.fighter === 'random' ? rivalFighter(r).id : a.fighter, oppFruit(a), c.cpu ?? 2), team: 0 });
      fighters.push({ ...this.spec(oppFighter(b), oppFruit(b), b.cpu ?? c.cpu ?? 2), team: 1 });
    } else if (this.mode === 'team') {
      const size = c.teamSize || 2;
      fighters.push({ ...this.spec(c.p1.fighter, fruitFor(c.p1.fruit), 'p1'), team: 0 });
      if (c.p2) fighters.push({ ...this.spec(c.p2.fighter, fruitFor(c.p2.fruit), 'p2'), team: 0 });
      const used = fighters.map(f => f.def.id);
      while (fighters.length < size) { const f = rivalFighter(r, used); used.push(f.id); fighters.push({ ...this.spec(f.id, randomFruit(), c.cpu ?? 1), team: 0, ally: true }); }
      for (let i = 0; i < size; i++) { const f = rivalFighter(r, used); used.push(f.id); fighters.push({ ...this.spec(f.id, randomFruit(), c.cpu ?? 1), team: 1 }); }
    } else if (this.mode === 'tournament') {
      const rival = this.tournamentRival();
      const lvl = Math.min(3, (c.cpu ?? 1) + this.stage);
      fighters.push({ ...this.spec(c.p1.fighter, c.p1.fruit, 'p1'), team: 0 });
      fighters.push({ ...this.spec(rival.id, rival.fruit, lvl), team: 1 });
    } else if (this.mode === 'survival') {
      fighters.push({ ...this.spec(c.p1.fighter, c.p1.fruit, 'p1'), team: 0 });
      opts = { endless: true };
      this.wave = 0;
    } else if (this.mode === 'bossrush') {
      const boss = BOSSES[this.stage];
      arena = arenaFor(['harbor', 'bastion', 'deck', 'spire', 'caldera'][this.stage], r);
      const p = this.spec(c.p1.fighter, c.p1.fruit, 'p1');
      fighters.push({ ...p, team: 0, startHp: this.carryHp });
      fighters.push({ ...this.spec(boss.id, boss.fruit, Math.min(3, (c.cpu ?? 1) + 1)), team: 1 });
    } else {
      // duel, versus, random
      fighters.push({ ...this.spec(c.p1.fighter, fruitFor(c.p1.fruit), 'p1'), team: 0 });
      if (this.mode === 'versus' || (this.mode === 'random' && c.p2)) fighters.push({ ...this.spec(c.p2.fighter, fruitFor(c.p2.fruit), 'p2'), team: 1 });
      else {
        const o = c.opp || {};
        fighters.push({ ...this.spec(oppFighter(o), this.mode === 'random' ? randomFruit() : oppFruit(o), o.cpu ?? c.cpu ?? 1), team: 1 });
      }
    }
    return { arena, fighters, seed: Math.floor(r() * 1e9), ...opts };
  }

  // Called every frame of an endless (Survival) match: sends the next wave
  // when this one is beaten. Returns a short message when a wave starts.
  tick(m) {
    if (this.mode !== 'survival' || m.over) return null;
    const you = m.fighters.find(f => f.team === 0);
    if (you.hp <= 0) { m.finish(1); return null; }
    const foes = m.fighters.filter(f => f.team === 1 && f.hp > 0);
    if (foes.length) { this.clearT = 0; return null; }
    this.clearT = (this.clearT || 0) + 1 / 60;
    if (this.wave > 0 && this.clearT < 1.4) return null;
    this.wave++;
    if (this.wave > 1) you.hp = Math.min(you.maxHp, you.hp + you.maxHp * 0.25);
    // Tidy away the knocked-out foes of the wave before.
    m.fighters = m.fighters.filter(f => f.team === 0 || f.hp > 0);
    m.fighters.forEach((f, i) => { f.i = i; });
    const n = Math.min(3, 1 + Math.floor((this.wave - 1) / 3));
    const lvl = Math.min(3, Math.floor((this.wave - 1) / 3));
    for (let k = 0; k < n; k++) {
      const f = rivalFighter(this.r, [this.cfg.p1.fighter]);
      const spec = { ...this.spec(f.id, pick(FRUITS, this.r).id, lvl), team: 1, hpMul: 0.55 + this.wave * 0.06 };
      const x = pick(m.arena.spawns, this.r);
      const nf = m.addFighter(spec, Math.abs(x - you.x) < 250 ? 1600 - x : x);
      nf.y = 80; nf.inv = 1;
    }
    this.waveInputsChanged = true;
    return `WAVE ${this.wave}`;
  }

  // Hears how a round ended. Returns 'round' (another round of this match),
  // 'match' (on to the next match of the run) or 'done' (the run is over).
  roundOver(m) {
    const team = m.winTeam;
    // Add up the person's numbers (player one; in AI Battle, nobody's).
    const me = m.fighters.find(f => f.human && f.team === 0) || (this.mode === 'versus' ? m.fighters[0] : null);
    if (me) for (const k of ['kos', 'dmg', 'taken', 'ults', 'awakens', 'crowns', 'dodges', 'keenT', 'steelT']) this.totals[k] += me.stats[k] || 0;
    this.log.push({ round: this.round, team });

    if (this.mode === 'training') { this.over = true; this.won = null; return 'done'; }
    if (this.mode === 'survival') { this.over = true; this.won = this.wave > 1; return 'done'; }
    if (this.mode === 'bossrush') {
      if (team === 0) {
        this.totals.bossKills++;
        const you = m.fighters.find(f => f.team === 0);
        this.carryHp = Math.min(1, Math.max(0.3, you.hp / you.maxHp + 0.4));
        this.stage++;
        if (this.stage >= BOSSES.length) { this.over = true; this.won = true; return 'done'; }
        return 'match';
      }
      this.over = true; this.won = false; return 'done';
    }
    if (this.mode === 'tournament') {
      if (team !== 0) { this.over = true; this.won = false; return 'done'; }
      // Everyone else's fights in this round of the bracket are decided too.
      const next = [];
      for (let i = 0; i < this.alive.length; i += 2) {
        const a = this.alive[i], b = this.alive[i + 1];
        next.push(a === 0 || b === 0 ? 0 : (this.r() < 0.5 ? a : b));
      }
      this.results.push(this.alive.slice());
      this.alive = next;
      this.stage++;
      if (this.alive.length === 1) { this.results.push(this.alive.slice()); this.over = true; this.won = true; return 'done'; }
      return 'match';
    }
    if (team === 0 || team === 1) this.wins[team]++;
    if (this.wins[0] >= this.toWin || this.wins[1] >= this.toWin) {
      this.over = true;
      this.won = this.mode === 'watch' ? null : this.wins[0] > this.wins[1];
      return 'done';
    }
    return 'round';
  }

  // The numbers for progress.recordMatch once the run is over.
  result() {
    return {
      mode: this.mode, won: this.won, ...this.totals, fruit: this.cfg.p1?.fruit,
      wave: this.mode === 'survival' ? this.wave : 0, tourneyWon: this.mode === 'tournament' && this.won,
      bossClear: this.mode === 'bossrush' && this.won, team: this.mode === 'team', random: this.mode === 'random',
    };
  }

  // Words about where the run is, for the screen between rounds.
  stageName() {
    if (this.mode === 'tournament') return ['Quarter-final', 'Semi-final', 'Final'][this.stage] || 'Final';
    if (this.mode === 'bossrush') return `Boss ${this.stage + 1} of ${BOSSES.length}: ${BOSSES[this.stage]?.name || ''}`;
    if (this.mode === 'survival') return `Wave ${this.wave}`;
    return `Round ${this.round}`;
  }
}

// Fighter names in a bracket entry, for the bracket screen.
export function entryName(e) { return FIGHTER_BY_ID[e.id]?.name || e.id; }
