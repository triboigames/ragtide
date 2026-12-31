// The fight itself, as plain JavaScript with no page code, so npm test can
// play whole fights in Node. A Match is one round in one arena: fighters
// move, jump, punch, use their Wildfruit moves, their Nerve and their
// awakening; get hit, fly, tumble as ragdolls, get up, and get knocked out.
// It steps in fixed 1/60-second frames. Everything that should be seen or
// heard is added to match.events for the page to show (render.js, audio.js).
import { Ragdoll, J, LEG, moveBox, floorBelow, circleBox, poseFor } from './physics.js';
import { FRUIT_BY_ID } from './data/fruits.js';
import { STYLES } from './data/fighters.js';
import { WORLD_W } from './data/arenas.js';
import { castMove, stepEntities, moveFor, spawnShot } from './moves.js';
import { rng } from './util.js';

export const DT = 1 / 60;
export const GRAVITY = 2300;
const RUN = 330;            // running speed at spd 1
const JUMP = 860;           // jump speed at jump 1
const EN_MAX = 100;
const EN_REGEN = 12;        // energy back per second
const NERVE_DRAIN = 7;      // energy per second while Nerve is on
const AW_MAX = 100;
const AW_TIME = 12;         // seconds an awakening lasts
const CROWN_COST = 40;
const CROWN_CD = 12;
const RAG_KB = 480;         // knockback above this sends a fighter flying as a ragdoll
const RING_OUT = 0.1;       // part of health lost for falling off the arena
export const ROUND_TIME = 99;
// How much health people's fighters and bosses have, compared with normal.
// Over 1 makes the game easier for people; under 1 makes bosses quicker to beat.
export const PLAYER_HP = 1.2;
export const BOSS_HP = 0.8;

// The keys a fighter's controls can press.
export const KEYS = ['left', 'right', 'up', 'down', 'jump', 'atk', 'a1', 'a2', 'a3', 'a4', 'ult', 'nerve', 'awaken'];

// Nerve levels (1 to 10) from Nerve experience.
export function nerveLevel(xp) { return Math.max(1, Math.min(10, 1 + Math.floor(Math.sqrt((xp || 0) / 60)))); }

export class Match {
  // Starts a round. opts: {arena, fighters: [spec], seed, timer, training,
  // noCooldown, infiniteEnergy}. A fighter spec is {def, fruit (id), team,
  // human, cpu (0-3), mastery, nerve: {keen, steel, crown} levels, crown,
  // name, hpMul, cosmetics}.
  constructor(opts) {
    this.opts = opts;
    this.rand = rng(opts.seed ?? 1);
    this.arena = opts.arena;
    this.grav = opts.arena.grav ?? 1;
    this.fric = opts.arena.fric ?? 1;
    this.plats = opts.arena.plats.map(([x, y, w, h, type], i) => ({ x, y, w, h, type, x0: x, y0: y, dx: 0, dy: 0, i }));
    this.t = 0;
    this.timer = opts.timer ?? ROUND_TIME;
    this.fighters = [];
    this.ents = [];
    this.objects = (opts.arena.objects || []).map(o => makeObject(o));
    this.events = [];
    this.over = false;
    this.winTeam = -1;
    this.endT = 0;
    this.hz = (opts.arena.hazards || []).map(h => ({ ...h, t: h.offset || 0, warn: null }));
    this.lavaY = this.hz.find(h => h.type === 'lava')?.y ?? null;
    this.wind = 0;
    for (const spec of opts.fighters) this.addFighter(spec);
  }

  // Adds a fighter to the fight (used at the start, and by Survival waves).
  addFighter(spec, at) {
    const i = this.fighters.length;
    const spawns = this.arena.spawns;
    const x = at ?? spawns[i % spawns.length];
    const f = makeFighter(this, spec, i, x);
    this.fighters.push(f);
    return f;
  }

  // Adds something for the page to show or play.
  ev(e) { this.events.push(e); }

  // One frame. inputs[i] is the keys held by fighter i ({left: true, ...}).
  step(inputs) {
    this.t += DT;
    if (!this.over && !this.opts.training) this.timer = Math.max(0, this.timer - DT);
    stepHazards(this);
    for (const f of this.fighters) {
      f.prev = f.input;
      f.input = inputs[f.i] || {};
    }
    for (const f of this.fighters) stepFighter(this, f);
    stepEntities(this);
    stepObjects(this);
    pushApart(this);
    this.checkEnd();
  }

  // Ends the round when a team has nobody standing, or time runs out.
  checkEnd() {
    if (this.over || this.opts.training || this.opts.endless) return;
    const alive = new Set(this.fighters.filter(f => f.hp > 0).map(f => f.team));
    if (alive.size <= 1) return this.finish(alive.size ? [...alive][0] : -1);
    if (this.timer <= 0) {
      const score = {};
      for (const f of this.fighters) score[f.team] = (score[f.team] || 0) + Math.max(0, f.hp) / f.maxHp;
      const teams = Object.entries(score).sort((a, b) => b[1] - a[1]);
      this.finish(teams[0][1] - (teams[1]?.[1] ?? 0) > 0.001 ? Number(teams[0][0]) : -1);
    }
  }

  // Marks the round over with the winning team (-1 for a draw).
  finish(team) {
    this.over = true;
    this.winTeam = team;
    this.endT = this.t;
    this.ev({ t: 'end', team });
    for (const f of this.fighters) if (f.hp > 0 && f.team === team) { f.anim = 'win'; }
  }

  // The fighters on other teams that are still in the fight.
  foesOf(f) { return this.fighters.filter(o => o.team !== f.team && o.hp > 0); }

  // The nearest foe of fighter f, or null.
  nearestFoe(f) {
    let best = null, bd = Infinity;
    for (const o of this.foesOf(f)) {
      const d = Math.hypot(o.x - f.x, o.y - f.y);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }

  // The top of the floor under (x, y), or the bottom of the world.
  floor(x, y) { return floorBelow(this.plats, x, y) ?? 900; }
}

// ── Fighters ───────────────────────────────────────────────────────────

// Builds one fighter from its spec.
function makeFighter(m, spec, i, x) {
  const def = spec.def;
  const fruit = FRUIT_BY_ID[spec.fruit] || FRUIT_BY_ID.pogo;
  const size = def.size * (spec.sizeMul || 1);
  const y = m.floor(x, 0);
  const maxHp = Math.round(1000 * def.hp * (spec.hpMul || 1));
  const f = {
    i, team: spec.team ?? i, def, fruit, name: spec.name || def.name, human: !!spec.human, cpu: spec.cpu ?? null,
    boss: !!def.boss, mech: def.mech || [], style: STYLES[def.style] || STYLES.brawler,
    x, y, vx: 0, vy: 0, face: x < WORLD_W / 2 ? 1 : -1, ground: false, plat: null, jumps: 0, dropT: 0,
    baseSize: size, size, w: 34 * size, h: 92 * size,
    maxHp, hp: maxHp, en: EN_MAX, aw: 0, awake: 0, awakeCount: 0,
    mastery: spec.mastery || 0,
    nerve: { keen: spec.nerve?.keen || 1, steel: spec.nerve?.steel || 1, crown: spec.nerve?.crown || 1 },
    hasCrown: !!(def.crown || spec.crown), nerveOn: false, nerveHold: 0, crownCd: 0,
    cds: [0, 0, 0, 0, 0], st: { burn: 0, freeze: 0, slow: 0, poison: 0, stun: 0, shrink: 0 }, dotT: 0,
    buffs: [], form: null, act: null, rag: 0, inv: 0, hitstop: 0, hurt: 0, guard: false,
    combo: 0, comboT: 0, atkT: 0, atkHit: null,
    anim: 'idle', animT: 0, animReach: 50, animAng: 0, animCast: 'fwd', runSpd: 0,
    castT: 0, lastStand: false, ko: false, koT: 0, grabbedBy: null, hist: [], respawnT: 0,
    tag: spec.tag || null, input: {}, prev: {}, aiState: null, cos: spec.cosmetics || {}, enrage: false, summonT: 6, hazardT: 5,
    stats: { dmg: 0, taken: 0, hits: 0, kos: 0, casts: 0, ults: 0, awakens: 0, crowns: 0, dodges: 0, keenT: 0, steelT: 0 },
  };
  if (spec.startHp) f.hp = Math.max(1, Math.round(maxHp * spec.startHp));
  f.dummy = spec.dummy || null;
  f.rd = new Ragdoll(x, y, size);
  return f;
}

// Was this key pressed this frame (held now, not last frame)?
export function pressed(f, k) { return !!f.input[k] && !f.prev[k]; }

// Every multiplier on a fighter's stat, from buffs, forms, awakening,
// Nerve, passives and statuses. key: 'dmg', 'def', 'spd', 'jump'.
export function mult(f, key) {
  let v = 1;
  if (key === 'dmg') v *= f.def.pow * (1 + f.mastery * 0.025);
  if (key === 'def') v *= f.def.def;
  if (key === 'spd') v *= f.def.spd;
  if (key === 'jump') v *= f.def.jump;
  for (const b of f.buffs) if (b[key]) v *= b[key];
  if (f.form && f.form[key]) v *= f.form[key];
  if (f.awake > 0) v *= { dmg: 1.25, def: 1.2, spd: 1.12, jump: 1.1 }[key] || 1;
  const p = f.fruit.passive;
  if (key === 'def' && p.includes('armor')) v *= 1.15;
  if (key === 'spd' && p.includes('swift')) v *= 1.15;
  if (key === 'dmg' && p.includes('rage')) v *= 1 + 0.4 * (1 - f.hp / f.maxHp);
  if (f.nerveOn) {
    const s = f.nerve.steel;
    if (key === 'dmg') v *= 1.1 + 0.015 * s;
    if (key === 'def') v *= 1.1 + 0.015 * s;
  }
  if (f.enrage && (key === 'dmg' || key === 'spd')) v *= 1.25;
  if (key === 'spd' && f.st.slow > 0) v *= 0.6;
  if (key === 'dmg' && f.st.shrink > 0) v *= 0.7;
  return v;
}

// The fighter's size right now (buffs and forms change it).
function sizeNow(f) {
  let s = f.baseSize;
  for (const b of f.buffs) if (b.size) s *= b.size;
  if (f.form?.size) s *= f.form.size;
  if (f.act?.big) s *= f.act.big;
  if (f.st.shrink > 0) s *= 0.75;
  return s;
}

// True if a fighter can act (not stunned, frozen, flying or knocked out).
function free(f) { return f.hp > 0 && f.rag <= 0 && f.st.stun <= 0 && f.st.freeze <= 0 && !f.grabbedBy && f.hurt <= 0; }

// One frame for one fighter.
function stepFighter(m, f) {
  // Timers.
  f.animT += DT;
  for (let s = 0; s < 5; s++) f.cds[s] = Math.max(0, f.cds[s] - DT * (f.buffs.some(b => b.cdr) ? 2 : 1) * (f.enrage ? 1.3 : 1));
  for (const k in f.st) f.st[k] = Math.max(0, f.st[k] - DT);
  f.buffs = f.buffs.filter(b => (b.t -= DT) > 0);
  if (f.form && (f.form.t -= DT) <= 0) { f.form = null; m.ev({ t: 'poof', x: f.x, y: f.y - f.h / 2 }); }
  if (f.awake > 0 && (f.awake -= DT) <= 0) { f.awake = 0; if (f.form?.fromAwake) f.form = null; }
  f.inv = Math.max(0, f.inv - DT);
  f.hurt = Math.max(0, f.hurt - DT);
  f.crownCd = Math.max(0, f.crownCd - DT);
  f.castT = Math.max(0, f.castT - DT);
  f.comboT -= DT;
  if (f.comboT <= 0) f.combo = 0;
  f.hist.push([f.x, f.y, f.hp]);
  if (f.hist.length > 130) f.hist.shift();

  if (f.hp <= 0) return stepKO(m, f);

  // Health over time: burns and poison hurt, regeneration heals.
  f.dotT += DT;
  if (f.dotT >= 0.5) {
    f.dotT = 0;
    if (f.st.burn > 0) dot(m, f, 7, 'fire');
    if (f.st.poison > 0) dot(m, f, 6, 'poison');
    let heal = 0;
    if (f.fruit.passive.includes('regen')) heal += f.maxHp * 0.004;
    for (const b of f.buffs) if (b.regen) heal += f.maxHp * b.regen * 0.5;
    if (heal && f.st.poison <= 0) f.hp = Math.min(f.maxHp, f.hp + heal);
  }

  // Energy and Nerve.
  const flow = f.fruit.passive.includes('energyFlow') ? 1.5 : 1;
  if (m.opts.infiniteEnergy && f.human) f.en = EN_MAX;
  if (f.nerveOn) {
    f.en -= NERVE_DRAIN * DT;
    f.stats.keenT += DT; f.stats.steelT += DT;
    if (f.en <= 0) { f.en = 0; f.nerveOn = false; m.ev({ t: 'nerveOff', f }); }
  } else f.en = Math.min(EN_MAX, f.en + EN_REGEN * flow * DT);

  // Bosses: getting angry, calling help, and making the arena dangerous.
  if (f.boss) stepBoss(m, f);

  // Size can change mid-fight (forms, buffs).
  const s = sizeNow(f);
  if (Math.abs(s - f.size) > 0.001) {
    f.size = s; f.w = 34 * s; f.h = 92 * s; f.rd.resize(s);
  }

  if (f.hitstop > 0) { f.hitstop -= DT; animate(m, f); return; }

  // Held by a grab: pulled along by whoever holds it (moves.js moves it).
  if (f.grabbedBy) { animate(m, f); return; }

  // Flying as a ragdoll.
  if (f.rag > 0) return stepRag(m, f);

  // Moves that take over the body (dash, slam, spin, counter...).
  if (f.act) {
    stepAct(m, f);
  } else if (free(f)) {
    control(m, f);
  } else {
    f.vx *= 0.85;
  }
  physics(m, f);
  animate(m, f);
}

// The controls: running, jumping, guarding, attacks, moves, Nerve and awakening.
function control(m, f) {
  const inp = f.input;
  const spd = RUN * mult(f, 'spd') * (f.buffs.some(b => b.rooted) ? 0 : 1);
  let dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
  f.guard = f.ground && inp.down && !dir && f.castT <= 0;
  if (f.guard) dir = 0;
  const target = dir * spd;
  const acc = (f.ground ? 4200 * m.fric : 2400) * DT;
  f.vx += Math.max(-acc, Math.min(acc, target - f.vx));
  if (dir && f.castT <= 0 && f.atkT <= 0) f.face = dir;
  f.runSpd = Math.abs(f.vx) / RUN;

  // Jumping (one extra jump in the air, more with some fruits).
  const airJumps = 1 + (f.fruit.passive.includes('airJump') ? 1 : 0) + (f.form?.jump ? 1 : 0);
  const flying = f.form?.fly || f.buffs.some(b => b.fly);
  if (pressed(f, 'jump')) {
    if (f.ground && inp.down && f.plat?.type === 'thru') { f.dropT = 0.25; f.ground = false; }
    else if (f.ground) { f.vy = -JUMP * mult(f, 'jump'); f.ground = false; f.jumps = 0; m.ev({ t: 'jump', f }); }
    else if (f.jumps < airJumps || flying) { f.vy = -JUMP * 0.9 * mult(f, 'jump'); f.jumps++; m.ev({ t: 'jump2', f }); }
  }
  if (pressed(f, 'down') && f.ground && f.plat?.type === 'thru' && !f.guard) { /* hold down + jump drops */ }

  // Basic attacks: a combo, an uppercut (up), or a stomp (down in the air).
  f.atkT -= DT;
  if (pressed(f, 'atk') && f.atkT <= 0 && f.castT <= 0) basicAttack(m, f);

  // Wildfruit moves.
  const slots = ['a1', 'a2', 'a3', 'a4', 'ult'];
  for (let s = 0; s < 5; s++) if (pressed(f, slots[s])) { tryCast(m, f, s); break; }

  // Nerve: tap to turn on or off; hold to let out a Crown burst.
  if (inp.nerve) {
    f.nerveHold += DT;
    if (f.nerveHold >= 0.45 && f.nerveHold - DT < 0.45) crownBurst(m, f);
  } else if (f.prev.nerve) {
    if (f.nerveHold < 0.45) toggleNerve(m, f);
    f.nerveHold = 0;
  }

  if (pressed(f, 'awaken')) awaken(m, f);
}

// Turns a fighter aiming with the mouse to face the cursor.
function faceAim(f) {
  const aim = f.input.aim;
  if (aim && Math.abs(aim.x - f.x) > 4) f.face = Math.sign(aim.x - f.x);
}

// Uses the Wildfruit move in slot s (0-3, 4 the ultimate) if it's ready.
export function tryCast(m, f, s) {
  if (!free(f) || f.act || f.castT > 0) return false;
  const mv = moveFor(f, s);
  const cost = m.opts.infiniteEnergy && f.human ? 0 : mv.cost;
  if (f.cds[s] > 0 || f.en < cost) { if (f.human) m.ev({ t: 'nope', f }); return false; }
  f.en -= cost;
  f.cds[s] = (m.opts.noCooldown && f.human) ? 0.2 : mv.cd * (1 - f.mastery * 0.02) * (f.awake > 0 ? 0.6 : 1);
  f.stats.casts++;
  if (s === 4) f.stats.ults++;
  f.lastCast = { s, n: mv.n, t: m.t };
  faceAim(f);
  castMove(m, f, mv, s);
  return true;
}

// The basic attack combo of the fighter's style.
function basicAttack(m, f) {
  faceAim(f);
  const sty = f.style;
  const inp = f.input;
  const form = f.form;
  const reach = (sty.reach + (form ? 14 : 0)) * f.size;
  const r = sty.r * f.size * (form ? 1.2 : 1);
  const steelLv = f.nerveOn ? f.nerve.steel : 0;
  if (inp.up) {
    f.anim = 'uppercut'; f.animT = 0; f.atkT = 0.42;
    spawnHit(m, f, { reach: 26 * f.size, oy: -60 * f.size, r: r * 1.1, dmg: sty.dmg[1] * 1.3, kb: 700, ang: 82, delay: 0.07, melee: true, fx: form ? 'claw' : 'punch' });
    return;
  }
  if (inp.down && !f.ground) {
    f.anim = 'stomp'; f.animT = 0; f.atkT = 0.5; f.vy = Math.max(f.vy, 1200);
    spawnHit(m, f, { reach: 0, oy: -6, r: r * 1.2, dmg: sty.dmg[2] * 1.1, kb: 620, ang: -60, life: 0.3, delay: 0, melee: true, fx: 'punch' });
    return;
  }
  const n = sty.dmg.length;
  const c = f.combo % n;
  const last = c === n - 1;
  f.combo++; f.comboT = 0.7;
  f.atkT = 1 / sty.rate + (last ? 0.12 : 0);
  f.animT = 0;
  f.animReach = reach;
  f.animAng = sty.ang || 0;
  f.anim = form ? 'slash' : sty.slash ? 'slash' : def(f) === 'kicker' ? 'kick' : 'punch';
  f.vx += f.face * 120 * (f.ground ? 1 : 0.3);
  const ang = last ? (sty.ang ?? 22) : 8;
  if (sty.gun && last) {
    f.anim = 'punch';
    spawnShot(m, f, { dmg: sty.dmg[c] * 1.1, kb: sty.kb[c], spd: 1300, r: 7, life: 0.6, fx: 'shot', basic: true }, 0);
    m.ev({ t: 'gun', f });
  } else {
    spawnHit(m, f, { reach, r, dmg: sty.dmg[c], kb: sty.kb[c], ang, delay: 0.06, melee: true, basic: true, throwHit: sty.throwLast && last, fx: form ? 'claw' : sty.slash ? 'slash' : 'punch' });
  }
  // Steel Nerve, level 4 and up: the last hit sends a short shockwave of force.
  if (last && steelLv >= 4) spawnShot(m, f, { dmg: 22 + steelLv * 2, kb: 420, spd: 900, r: 16, life: 0.32, fx: 'steel', basic: true, steel: true }, 0);
}

// The fighter's style id.
function def(f) { return f.def.style; }

// Puts a melee hit area in front of the fighter (moves.js runs it).
export function spawnHit(m, f, h) {
  m.ents.push({ type: 'hit', owner: f, team: f.team, t: 0, delay: h.delay ?? 0.06, life: h.life ?? 0.1, hitSet: new Set(), ...h });
  m.ev({ t: 'swing', f, fx: h.fx });
}

// Turns Nerve (Keen and Steel) on or off.
function toggleNerve(m, f) {
  if (!f.nerveOn && f.en < 12) return m.ev({ t: 'nope', f });
  f.nerveOn = !f.nerveOn;
  m.ev({ t: f.nerveOn ? 'nerveOn' : 'nerveOff', f });
}

// Crown Nerve: a shockwave that knocks back everyone nearby and stuns the
// weaker ones (those with less health left, compared to their best).
export function crownBurst(m, f) {
  if (!f.hasCrown || f.crownCd > 0 || f.en < CROWN_COST) { if (f.human) m.ev({ t: 'nope', f }); return false; }
  f.en -= CROWN_COST;
  f.crownCd = CROWN_CD;
  f.stats.crowns++;
  const lv = f.nerve.crown;
  const r = 300 + (lv >= 7 ? 120 : 0) + lv * 8;
  const kb = 650 + (lv >= 7 ? 350 : 0) + lv * 15;
  m.ev({ t: 'crown', f, x: f.x, y: f.y - f.h / 2, r });
  for (const o of m.foesOf(f)) {
    const dx = o.x - f.x, dy = (o.y - o.h / 2) - (f.y - f.h / 2);
    const d = Math.hypot(dx, dy);
    if (d > r) continue;
    const weaker = !o.boss && o.hp / o.maxHp <= f.hp / f.maxHp + 0.15;
    hit(m, f, o, { dmg: 30 + lv * 4, kb, dirx: Math.sign(dx) || f.face, diry: -0.45, fx: 'crown', steel: true, st: weaker ? { stun: 1.2 + lv * 0.08 } : null, unblockable: true });
    if (weaker) m.ev({ t: 'text', x: o.x, y: o.y - o.h - 20, s: 'OVERWHELMED!', c: '#ff4a4a' });
  }
  return true;
}

// Awakening: when the meter is full, the fruit's true power wakes up for a while.
export function awaken(m, f) {
  if (f.aw < AW_MAX || f.awake > 0) { if (f.human) m.ev({ t: 'nope', f }); return false; }
  f.aw = 0;
  f.awake = AW_TIME + (f.mastery >= 5 ? 3 : 0);
  f.awakeCount++;
  f.stats.awakens++;
  f.hp = Math.min(f.maxHp, f.hp + f.maxHp * 0.1);
  f.cds = f.cds.map(c => c * 0.5);
  if (f.fruit.aw.form) f.form = { ...f.fruit.moves[0], ...f.fruit.aw.form, t: f.awake, fromAwake: true };
  m.ev({ t: 'awaken', f, x: f.x, y: f.y - f.h / 2 });
  for (const o of m.foesOf(f)) {
    if (Math.hypot(o.x - f.x, o.y - f.y) < 220) hit(m, f, o, { dmg: 20, kb: 520, dirx: Math.sign(o.x - f.x) || 1, diry: -0.4, fx: f.fruit.moves[0].fx || 'light' });
  }
  return true;
}

// Moving and landing for a fighter in control (or in a move).
function physics(m, f) {
  const floaty = (f.fruit.passive.includes('float') || f.buffs.some(b => b.floaty)) && f.input.jump && f.vy > 0;
  const flying = (f.form?.fly || f.buffs.some(b => b.fly)) && f.input.jump && f.vy > 0;
  const heavy = f.heavyGrav > 0 ? 1.8 : 1;
  f.heavyGrav = Math.max(0, (f.heavyGrav || 0) - DT);
  if (!f.act?.noGrav) f.vy += GRAVITY * m.grav * heavy * DT;
  if (floaty) f.vy = Math.min(f.vy, 160);
  if (flying) f.vy = Math.min(f.vy, 60);
  f.vy = Math.min(f.vy, 1900);
  f.vx += m.wind * DT * (f.ground ? 0.6 : 1) / f.def.wt;
  if (f.ground && f.plat) { f.x += f.plat.dx; f.y += f.plat.dy; }
  if (f.ground && !f.input.left && !f.input.right && !f.act) f.vx *= m.fric < 1 ? 0.985 : 0.8;
  f.dropT = Math.max(0, f.dropT - DT);
  const was = f.ground;
  const res = moveBox(f, m.plats, DT, f.dropT > 0);
  f.ground = res.ground;
  f.plat = res.plat;
  if (f.ground) {
    f.jumps = 0;
    if (!was) m.ev({ t: 'land', f });
  }
  if (res.hitWall && f.act?.k === 'dash') f.act.t = 0;
  bounds(m, f);
}

// Keeps a fighter inside the arena: walls on the sides, and falling off the
// bottom (or into the sea) costs health and brings them back to the top.
function bounds(m, f) {
  if (m.arena.walls) {
    const hw = f.w / 2;
    if (f.x < hw) { f.x = hw; if (f.vx < 0) f.vx = -f.vx * 0.3; }
    if (f.x > WORLD_W - hw) { f.x = WORLD_W - hw; if (f.vx > 0) f.vx = -f.vx * 0.3; }
  } else {
    if (f.x < -300 || f.x > WORLD_W + 300) f.y = Math.max(f.y, m.arena.fallY + 1);
  }
  const water = m.hz.find(h => h.type === 'water');
  const fall = water ? water.y + 40 : m.arena.fallY;
  if (f.y > fall) ringOut(m, f);
}

// Falling off the arena: lose some health and drop back in from above.
function ringOut(m, f) {
  m.ev({ t: 'splash', x: f.x, y: Math.min(f.y, 880), f });
  const lost = Math.round(f.maxHp * RING_OUT);
  f.hp -= lost;
  f.stats.taken += lost;
  m.ev({ t: 'dmg', x: f.x, y: 700, n: lost, c: '#7fd0ff' });
  const sp = m.arena.spawns;
  const x = sp[(f.i + Math.floor(m.t)) % sp.length];
  f.x = x; f.y = 120; f.vx = 0; f.vy = 0; f.rag = 0; f.act = null; f.inv = 1.2; f.grabbedBy = null;
  f.rd = new Ragdoll(f.x, f.y, f.size);
  if (f.hp <= 0) knockOut(m, f, f.lastHitBy);
}

// One frame of flying through the air as a ragdoll.
function stepRag(m, f) {
  f.rag -= DT;
  const bounce = f.fruit.passive.includes('bouncy') ? 0.75 : 0.32;
  f.rd.fall(GRAVITY * m.grav, m.plats, bounce);
  const pel = f.rd.p[J.pelvis];
  f.x = pel.x;
  f.y = Math.min(f.rd.lowest(), pel.y + LEG * f.size);
  f.vx = (pel.x - pel.px) * 60; f.vy = (pel.y - pel.py) * 60;
  // A flying fighter who crashes into another knocks them over too.
  if (f.rd.speed() > 11) {
    for (const o of m.fighters) {
      if (o === f || o.hp <= 0 || o.rag > 0 || o.inv > 0 || o.bumpT > m.t) continue;
      if (circleBox(pel.x, pel.y, 26 * f.size, o.x, o.y, o.w, o.h)) {
        o.bumpT = m.t + 0.6;
        const kb = Math.min(700, f.rd.speed() * 40);
        hit(m, f.lastHitBy || f, o, { dmg: 18, kb, dirx: Math.sign(f.vx) || 1, diry: -0.5, fx: 'bump', friendly: true });
      }
    }
    for (const ob of m.objects) if (!ob.dead && Math.abs(ob.x - pel.x) < ob.w / 2 + 20 && pel.y > ob.y - ob.h - 10 && pel.y < ob.y + 10) damageObject(m, ob, 40, f.vx, f.vy, f.lastHitBy || f);
  }
  bounds(m, f);
  if (f.rag <= 0 && f.hp > 0) {
    if (f.rd.speed() > 3 && f.rag > -1.5) { f.rag = 0.05; return; }
    const fy = m.floor(f.x, f.y - 30);
    f.y = Math.min(fy, f.y);
    f.vx = 0; f.vy = 0;
    f.anim = 'getup'; f.animT = 0; f.hurt = 0.32; f.inv = 0.5;
    f.ground = fy - f.y < 4;
  }
}

// A knocked-out fighter just flops around as a ragdoll.
function stepKO(m, f) {
  f.koT += DT;
  f.rd.fall(GRAVITY * m.grav, m.plats, 0.3);
  const pel = f.rd.p[J.pelvis];
  f.x = pel.x; f.y = pel.y + LEG * f.size;
  if (f.y > m.arena.fallY + 300) f.rd.shift(0, -(f.y - m.arena.fallY - 300));
}

// Moves the fighter's ragdoll joints towards the right pose.
function animate(m, f) {
  if (f.rag > 0 || f.hp <= 0) return;
  if (!f.act && f.hurt <= 0 && f.castT <= 0 && f.atkT <= 0 && f.anim !== 'win') {
    if (f.anim === 'getup' && f.animT < 0.3) { /* keep getting up */ }
    else if (!f.ground) f.anim = f.vy < 0 ? 'jump' : 'fall';
    else f.anim = Math.abs(f.vx) > 40 ? 'run' : 'idle';
  }
  if (f.hurt > 0 && f.anim !== 'getup') f.anim = 'hurt';
  if (f.st.stun > 0 || f.st.freeze > 0) f.anim = 'hurt';
  f.rd.animate(f.x, f.y - LEG * f.size, poseFor(f, m.t), f.face, f.st.freeze > 0 ? 0.9 : 0.34);
}

// One frame of a move that takes over the body (set up in moves.js).
function stepAct(m, f) {
  const a = f.act;
  a.t -= DT;
  a.age = (a.age || 0) + DT;
  if (a.k === 'dash') {
    f.vx = a.vx; f.vy = a.vy;
    f.anim = a.ball ? 'ball' : 'dash';
    if (a.thru) f.inv = Math.max(f.inv, 0.05);
    if (a.trail && Math.floor(a.age * 20) !== Math.floor((a.age - DT) * 20)) m.ev({ t: 'trail', x: f.x, y: f.y - f.h / 2, fx: a.trail });
    for (const o of m.foesOf(f)) {
      if (a.hitSet.has(o) || !circleBox(f.x, f.y - f.h / 2, Math.max(f.w, 40) * (a.big || 1), o.x, o.y, o.w, o.h)) continue;
      a.hitSet.add(o);
      hit(m, f, o, { dmg: a.dmg, kb: a.kb, dirx: Math.sign(a.vx) || f.face, diry: a.vy < 0 ? -0.8 : -0.35, fx: a.fx, st: a.st, drain: a.drain });
    }
    hitObjectsNear(m, f, f.x, f.y - f.h / 2, 40, a.dmg, a.vx, -200);
    if (a.t <= 0) {
      f.vx *= 0.3; f.vy = Math.min(f.vy, 0) * 0.3;
      if (a.repeat > 1) {
        const tgt = m.nearestFoe(f);
        const dir = tgt ? Math.sign(tgt.x - f.x) || f.face : -f.face;
        f.face = dir;
        f.act = { ...a, t: a.dur, vx: dir * Math.abs(a.vx), repeat: a.repeat - 1, hitSet: new Set() };
      } else f.act = null;
    }
  } else if (a.k === 'slam') {
    f.anim = a.phase === 'down' ? 'stomp' : 'jump';
    if (a.phase === 'up') {
      if (a.age > (a.fast ? 0.12 : 0.32) || f.vy >= 0) { a.phase = 'down'; f.vy = 1700; }
    } else if (f.ground || a.age > 2.2) {
      const r = a.r;
      m.ev({ t: 'boom', x: f.x, y: f.y, r, fx: a.fx, big: r > 200 });
      m.ev({ t: 'shake', a: Math.min(18, r / 14) });
      for (const o of m.foesOf(f)) {
        const dx = o.x - f.x, dy = o.y - f.y;
        if (Math.abs(dx) < r + o.w / 2 && Math.abs(dy) < r * 0.7 + o.h / 2) hit(m, f, o, { dmg: a.dmg, kb: a.kb, dirx: Math.sign(dx) || f.face, diry: -0.75, fx: a.fx, st: a.st });
      }
      hitObjectsNear(m, f, f.x, f.y - 20, r, a.dmg, 0, -500);
      if (a.repeat > 1) { f.act = { ...a, phase: 'up', age: 0, repeat: a.repeat - 1 }; f.vy = -1100; f.ground = false; }
      else f.act = null;
    }
  } else if (a.k === 'spin') {
    f.anim = a.ball ? 'ball' : 'spin';
    const dir = (f.input.right ? 1 : 0) - (f.input.left ? 1 : 0);
    if (dir) f.face = dir;
    f.vx = a.move ? f.face * a.move : f.vx * 0.9;
    a.tick -= DT;
    if (a.tick <= 0) {
      a.tick = a.every;
      for (const o of m.foesOf(f)) {
        const dx = o.x - f.x, dy = (o.y - o.h / 2) - (f.y - f.h / 2);
        if (Math.hypot(dx, dy) > a.r + o.w / 2) continue;
        if (a.tug) { o.vx -= Math.sign(dx) * a.tug * 0.3; }
        hit(m, f, o, { dmg: a.dmg, kb: a.t <= a.every ? a.kb : 140, dirx: Math.sign(dx) || 1, diry: -0.5, fx: a.fx, st: a.st, multi: true });
      }
      hitObjectsNear(m, f, f.x, f.y - f.h / 2, a.r, a.dmg, f.face * 200, -200);
    }
    if (a.t <= 0) f.act = null;
  } else if (a.k === 'counter') {
    f.anim = 'idle'; f.guard = true; f.vx *= 0.8;
    if (a.t <= 0) { f.act = null; f.guard = false; }
  } else if (a.k === 'blink') {
    f.vx = 0; f.vy = 0; f.anim = 'punch';
    if (a.t <= 0) {
      if (a.repeat > 0) castMove(m, f, { ...a.mv, repeat: a.repeat }, -1, true);
      else f.act = null;
    }
  } else if (a.k === 'hold') {
    f.vx *= 0.8; f.anim = 'cast'; f.animCast = a.pose || 'fwd';
    if (a.t <= 0) f.act = null;
  } else f.act = null;
}

// ── Getting hit ────────────────────────────────────────────────────────

// Fighter att hits fighter tgt. h: {dmg, kb, ang (degrees, from att's facing)
// or dirx/diry, st (statuses), fx, steel (beats elemental bodies), melee,
// drain (part of the damage healed), multi (a quick repeated hit)}.
// Returns true if it landed.
export function hit(m, att, tgt, h) {
  if (!tgt || tgt.hp <= 0 || tgt.inv > 0) return false;
  if (att && att.team === tgt.team && !h.friendly && att !== tgt) return false;
  if (m.over && m.t - m.endT > 0.1) return false;
  const steel = h.steel || (att && att.nerveOn);
  const midY = tgt.y - tgt.h / 2;

  // Counter stance: the hit is caught and turned back.
  if (tgt.act?.k === 'counter' && att && att !== tgt) {
    const c = tgt.act;
    tgt.act = null; tgt.guard = false; tgt.inv = 0.4;
    m.ev({ t: 'counter', x: tgt.x, y: midY, f: tgt });
    m.ev({ t: 'text', x: tgt.x, y: tgt.y - tgt.h - 20, s: 'COUNTER!', c: '#ffe04a' });
    tgt.face = Math.sign(att.x - tgt.x) || tgt.face;
    hit(m, tgt, att, { dmg: c.dmg, kb: c.kb, dirx: tgt.face, diry: -0.5, fx: c.fx });
    return false;
  }

  // Dodging: mirages, instincts and Keen Nerve.
  if (!h.unblockable && att && att !== tgt) {
    let dodge = 0;
    const p = tgt.fruit.passive;
    if (p.includes('mirage')) dodge += 0.12;
    if (p.includes('keenSense')) dodge += 0.1;
    for (const b of tgt.buffs) if (b.dodge) dodge += b.dodge;
    const kl = tgt.nerveOn ? tgt.nerve.keen : 0;
    if (kl) dodge += 0.12 + 0.015 * kl + (kl >= 7 ? 0.12 : 0);
    if (h.multi) dodge *= 0.4;
    if (dodge > 0 && m.rand() < Math.min(0.75, dodge)) {
      tgt.inv = 0.22;
      tgt.stats.dodges++;
      if (kl) tgt.en = Math.max(0, tgt.en - 4);
      m.ev({ t: 'dodge', x: tgt.x, y: midY, f: tgt, slow: kl >= 4 });
      // Keen Nerve level 7: future sight, slipping behind the attacker for a quick hit back.
      if (kl >= 7 && att.hp > 0 && m.rand() < 0.5 && Math.abs(att.x - tgt.x) < 220) {
        tgt.x = att.x - att.face * 50; tgt.face = att.face;
        m.ev({ t: 'blink', x: tgt.x, y: midY, fx: 'keen' });
        hit(m, tgt, att, { dmg: 35, kb: 480, dirx: tgt.face, diry: -0.4, fx: 'keen', steel: true, unblockable: true });
      }
      return false;
    }
  }

  // Elemental bodies: plain hits pass straight through, unless backed by Steel Nerve.
  if (tgt.fruit.passive.includes('phase') && !steel && att && att !== tgt && !h.friendly && m.rand() < 0.3) {
    tgt.inv = 0.15;
    m.ev({ t: 'phase', x: tgt.x, y: midY, f: tgt, fx: tgt.fruit.moves[0].fx });
    return false;
  }

  // Damage.
  let dmg = h.dmg * (att ? mult(att, 'dmg') : 1) / mult(tgt, 'def');
  if (att && att.nerveOn && att.nerve.steel >= 7) dmg *= 1.1;
  const front = Math.sign((h.dirx ?? (att ? att.face : 1))) === -tgt.face;
  if (tgt.guard && front && !h.unblockable) { dmg *= 0.35; m.ev({ t: 'block', x: tgt.x + tgt.face * 20, y: midY }); }
  if (tgt.boss && h.melee && !steel) dmg *= 0.9;
  dmg = Math.max(1, Math.round(dmg));
  tgt.hp -= dmg;
  tgt.stats.taken += dmg;
  tgt.lastHitBy = att || tgt.lastHitBy;
  if (!att) tgt.inv = Math.max(tgt.inv, 0.7);
  if (att && att !== tgt) {
    att.stats.dmg += dmg; att.stats.hits++;
    if (att.awake <= 0) att.aw = Math.min(AW_MAX, att.aw + dmg * 0.09);
    if (att.fruit.passive.includes('greed')) att.en = Math.min(EN_MAX, att.en + 3);
    let heal = 0;
    if (att.fruit.passive.includes('lifesteal')) heal += dmg * 0.08;
    if (h.drain) heal += dmg * h.drain;
    if (heal && att.st.poison <= 0) att.hp = Math.min(att.maxHp, att.hp + heal);
    // Thorns: hitting a thorny fighter up close hurts.
    const thorns = (tgt.fruit.passive.includes('thorns') ? 0.15 : 0) + tgt.buffs.reduce((a, b) => a + (b.thorns || 0), 0);
    if (h.melee && thorns) { att.hp -= Math.round(dmg * thorns); att.stats.taken += Math.round(dmg * thorns); if (att.hp <= 0) knockOut(m, att, tgt); }
    // Basic attacks carry the fruit's touch.
    if (h.basic) {
      const p = att.fruit.passive;
      if (p.includes('burnTouch')) tgt.st.burn = Math.max(tgt.st.burn, 1.5);
      if (p.includes('freezeTouch')) tgt.st.slow = Math.max(tgt.st.slow, 1.2);
      if (p.includes('poisonTouch')) tgt.st.poison = Math.max(tgt.st.poison, 2);
      if (p.includes('shockTouch') && m.rand() < 0.2) tgt.st.stun = Math.max(tgt.st.stun, 0.25);
      if (p.includes('stickyTouch') || p.includes('inkTouch')) tgt.st.slow = Math.max(tgt.st.slow, 1);
    }
    // Crown Nerve coating (level 4 and up): hits crackle with black lightning.
    if (att.nerveOn && att.hasCrown && att.nerve.crown >= 4 && h.melee) m.ev({ t: 'crownSpark', x: tgt.x, y: midY });
  }
  if (tgt.awake <= 0) tgt.aw = Math.min(AW_MAX, tgt.aw + dmg * 0.06);
  if (h.st) for (const k in h.st) tgt.st[k] = Math.max(tgt.st[k] || 0, h.st[k] * (tgt.boss ? 0.5 : 1));
  if (tgt.st.freeze > 0 || tgt.st.stun > 0) tgt.act = null;
  const big = dmg >= 90;
  m.ev({ t: 'hit', x: tgt.x, y: midY, n: dmg, fx: h.fx, big, att, tgt });
  m.ev({ t: 'dmg', x: tgt.x + (m.rand() - 0.5) * 30, y: tgt.y - tgt.h - 8, n: dmg, c: big ? '#ffcf3a' : '#ffffff' });

  // Knockback: more when hurt, less when heavy, armoured or guarding.
  let kb = h.kb || 0;
  if (kb > 0) {
    kb *= (0.75 + 0.75 * (1 - Math.max(0, tgt.hp) / tgt.maxHp)) / tgt.def.wt;
    if (tgt.fruit.passive.includes('heavy')) kb *= 0.75;
    if (att && att.nerveOn && att.hasCrown && att.nerve.crown >= 4 && h.melee) kb *= 1.15;
    if (tgt.guard && front) kb *= 0.3;
    const armored = tgt.buffs.some(b => b.armor) || tgt.act?.armor;
    const bossArmor = tgt.mech.includes('armor') && kb < 900 && !(att && att.awake > 0);
    if (armored || bossArmor) kb *= 0.25;
    let dx, dy;
    if (h.dirx !== undefined) { const l = Math.hypot(h.dirx, h.diry) || 1; dx = h.dirx / l; dy = h.diry / l; }
    else { const a = (h.ang ?? 20) * Math.PI / 180; const face = att ? att.face : 1; dx = Math.cos(a) * face; dy = -Math.sin(a); }
    tgt.vx = dx * kb; tgt.vy = Math.min(dy * kb, tgt.ground ? -120 : dy * kb);
    if (tgt.act && !tgt.act.armor) tgt.act = null;
    if (kb > RAG_KB && !armored) {
      tgt.rag = Math.min(2.2, 0.35 + kb / 1500);
      tgt.grabbedBy = null;
      tgt.rd.launch(tgt.vx, tgt.vy, m.rand);
      if (kb > 900) m.ev({ t: 'launch', f: tgt, x: tgt.x, y: midY });
    } else if (kb > 120) { tgt.hurt = Math.max(tgt.hurt, 0.18); tgt.rd.flinch(tgt.vx, tgt.vy); }
  }
  const stop = Math.min(0.12, 0.02 + dmg / 1500);
  tgt.hitstop = Math.max(tgt.hitstop, stop);
  if (att && h.melee) att.hitstop = Math.max(att.hitstop, stop * 0.7);
  if (big) m.ev({ t: 'shake', a: Math.min(16, dmg / 14) });
  if (tgt.hp <= 0) knockOut(m, tgt, att);
  return true;
}

// Damage from burning or poison (no knockback, can't miss).
function dot(m, f, n, fx) {
  f.hp -= n;
  f.stats.taken += n;
  m.ev({ t: 'dmg', x: f.x + (m.rand() - 0.5) * 20, y: f.y - f.h - 4, n, c: fx === 'fire' ? '#ff8a3a' : '#8aff5a', small: true });
  if (f.hp <= 0) knockOut(m, f, f.lastHitBy);
}

// A fighter's health ran out: knocked out (unless a last stand saves them).
export function knockOut(m, f, by) {
  if (f.ko) return;
  if (f.fruit.passive.includes('lastStand') && !f.lastStand) {
    f.lastStand = true; f.hp = Math.round(f.maxHp * 0.25); f.inv = 1;
    m.ev({ t: 'text', x: f.x, y: f.y - f.h - 20, s: 'LAST STAND!', c: '#ffcf3a' });
    return;
  }
  f.hp = 0; f.ko = true; f.act = null; f.nerveOn = false; f.awake = 0; f.form = null; f.grabbedBy = null;
  if (f.rag <= 0) f.rd.launch(f.vx || (by ? by.face * 300 : 200), Math.min(f.vy, -300), m.rand);
  f.rag = 99;
  if (by && by !== f) by.stats.kos++;
  m.ev({ t: 'ko', f, by, x: f.x, y: f.y - f.h / 2 });
  m.ev({ t: 'shake', a: 14 });
}

// Pushes fighters apart so they bump into each other instead of overlapping.
function pushApart(m) {
  const fs = m.fighters;
  for (let a = 0; a < fs.length; a++) {
    for (let b = a + 1; b < fs.length; b++) {
      const A = fs[a], B = fs[b];
      if (A.hp <= 0 || B.hp <= 0 || A.rag > 0 || B.rag > 0) continue;
      const dx = B.x - A.x, need = (A.w + B.w) / 2 * 0.8;
      if (Math.abs(dx) >= need || A.y - A.h > B.y || B.y - B.h > A.y) continue;
      const push = (need - Math.abs(dx)) / 2 * (Math.sign(dx) || 1);
      const wa = A.def.wt * A.size, wb = B.def.wt * B.size;
      A.x -= push * 2 * wb / (wa + wb); B.x += push * 2 * wa / (wa + wb);
    }
  }
}

// ── Bosses ─────────────────────────────────────────────────────────────

// A boss's own tricks: anger at half health, calling minions, and hazards.
function stepBoss(m, f) {
  if (f.mech.includes('enrage') && !f.enrage && f.hp < f.maxHp / 2) {
    f.enrage = true;
    m.ev({ t: 'text', x: f.x, y: f.y - f.h - 30, s: 'ENRAGED!', c: '#ff3a3a' });
    m.ev({ t: 'shake', a: 12 });
  }
  if (f.mech.includes('summon') && (f.summonT -= DT) <= 0) {
    f.summonT = f.enrage ? 9 : 13;
    castMove(m, f, { n: 'Call the Crew', k: 'summon', dmg: 30, kb: 380, cnt: 2, hp: 140, size: 0.9, life: 12, look: 'minion', fx: 'smoke' }, -1);
  }
  if (f.mech.includes('hazard') && (f.hazardT -= DT) <= 0) {
    f.hazardT = f.enrage ? 6 : 9;
    castMove(m, f, { n: 'Boss Storm', k: 'rain', dmg: 40, kb: 450, cnt: 8, w: 1300, r: 20, boom: 60, bolt: f.fruit.moves[0].fx === 'bolt', fx: f.fruit.moves[0].fx }, -1);
  }
}

// ── The arena ──────────────────────────────────────────────────────────

// One frame of the arena's hazards.
function stepHazards(m) {
  m.wind *= 0.97;
  for (const pl of m.plats) { pl.dx = 0; pl.dy = 0; }
  for (const h of m.hz) {
    h.t += DT;
    if (h.type === 'mover') {
      const pl = m.plats[h.plat];
      const k = (1 - Math.cos((h.t / h.period) * Math.PI * 2)) / 2;
      const nx = pl.x0 + h.dx * k, ny = pl.y0 + h.dy * k;
      pl.dx = nx - pl.x; pl.dy = ny - pl.y; pl.x = nx; pl.y = ny;
    } else if (h.type === 'rock') {
      m.wind = Math.sin(h.t / h.period * Math.PI * 2) * h.force;
    } else if (h.type === 'wind') {
      const phase = h.t % h.every;
      if (phase > h.every - h.dur) {
        if (!h.dir) { h.dir = m.rand() < 0.5 ? -1 : 1; m.ev({ t: 'gust', dir: h.dir }); }
        m.wind = h.dir * h.force;
      } else h.dir = 0;
    } else if (h.type === 'lava') {
      const k = (1 - Math.cos((h.t / h.every) * Math.PI * 2)) / 2;
      m.lavaY = h.y - h.rise * k;
      for (const f of m.fighters) {
        if (f.hp > 0 && f.y > m.lavaY && f.inv <= 0) hit(m, null, f, { dmg: 45, kb: 1100, dirx: (800 - f.x) / 800, diry: -1.6, fx: 'magma', st: { burn: 2 }, unblockable: true });
      }
    } else if (h.type === 'cannon') {
      if (h.t >= h.every) {
        h.t = 0;
        m.ents.push({ type: 'proj', owner: null, team: -9, x: h.x, y: h.y, vx: h.dir * 900, vy: -60, grav: 300, r: 18, life: 3, dmg: 60, kb: 700, boom: 90, fx: 'cannon', hitSet: new Set(), t: 0 });
        m.ev({ t: 'boom', x: h.x, y: h.y, r: 30, fx: 'cannon' });
      }
    } else if (h.type === 'lightning') {
      if (h.t >= h.every) {
        h.t = 0;
        const alive = m.fighters.filter(f => f.hp > 0);
        const x = alive.length && m.rand() < 0.6 ? alive[Math.floor(m.rand() * alive.length)].x : 100 + m.rand() * 1400;
        m.ents.push({ type: 'strike', owner: null, team: -9, x, y: m.floor(x, 0), delay: 0.9, r: 60, dmg: 70, kb: 650, from: 'sky', fx: 'bolt', st: { stun: 0.4 }, t: 0 });
      }
    } else if (h.type === 'rocks') {
      if (h.t >= h.every) {
        h.t = 0;
        for (let n = 0; n < 3; n++) {
          const x = 150 + m.rand() * 1300;
          m.ents.push({ type: 'proj', owner: null, team: -9, x, y: -60 - n * 120, vx: 0, vy: 300, grav: 900, r: 22, life: 4, dmg: 45, kb: 500, boom: 60, fx: 'rock', hitSet: new Set(), t: 0, shadow: true });
        }
      }
    } else if (h.type === 'geyser') {
      const phase = h.t % h.every;
      if (phase < DT) m.ev({ t: 'geyserWarn', x: h.x, y: h.y });
      if (phase > 0.6 && phase < 1.1) {
        if (Math.floor(phase * 30) % 3 === 0) m.ev({ t: 'trail', x: h.x + (m.rand() - 0.5) * 50, y: h.y - m.rand() * 260, fx: 'water' });
        for (const f of m.fighters) if (f.hp > 0 && Math.abs(f.x - h.x) < 55 && f.y > h.y - 320) { f.vy = -1150; f.ground = false; }
      }
    } else if (h.type === 'spikes') {
      for (const f of m.fighters) {
        if (f.hp > 0 && f.inv <= 0 && f.x > h.x && f.x < h.x + h.w && f.y >= h.y - 4) hit(m, null, f, { dmg: 35, kb: 900, dirx: 0.2 * (f.x < h.x + h.w / 2 ? -1 : 1), diry: -1, fx: 'spike', unblockable: true });
      }
    } else if (h.type === 'quicksand') {
      for (const f of m.fighters) if (f.hp > 0 && f.ground && f.x > h.x && f.x < h.x + h.w) f.st.slow = Math.max(f.st.slow, 0.15);
    }
  }
}

// ── Crates, barrels and kegs ───────────────────────────────────────────

// Makes one breakable object from the arena's list.
function makeObject(o) {
  const size = { crate: [46, 46, 80], barrel: [38, 50, 60], keg: [34, 40, 30] }[o.type];
  return { type: o.type, x: o.x, y: o.y, w: size[0], h: size[1], hp: size[2], vx: 0, vy: 0, dead: false, spin: 0 };
}

// One frame for every object: falling, sliding and rolling.
function stepObjects(m) {
  for (const ob of m.objects) {
    if (ob.dead) continue;
    ob.vy += GRAVITY * m.grav * DT;
    const res = moveBox(ob, m.plats, DT);
    if (res.ground) { ob.vx *= ob.type === 'barrel' ? 0.99 : 0.85; if (res.plat) { ob.x += res.plat.dx; ob.y += res.plat.dy; } }
    if (ob.type === 'barrel') ob.spin += ob.vx * DT / 20;
    if (m.arena.walls) ob.x = Math.max(ob.w / 2, Math.min(WORLD_W - ob.w / 2, ob.x));
    if (ob.y > m.arena.fallY) { ob.dead = true; m.ev({ t: 'splash', x: ob.x, y: 880 }); }
    // A rolling barrel bowls fighters over.
    if (ob.type === 'barrel' && Math.abs(ob.vx) > 250) {
      for (const f of m.fighters) {
        if (f.hp > 0 && f !== ob.by && Math.abs(f.x - ob.x) < (f.w + ob.w) / 2 && Math.abs(f.y - ob.y) < 30 && (f.bumpT || 0) < m.t) {
          f.bumpT = m.t + 0.8;
          hit(m, ob.by || null, f, { dmg: 30, kb: 600, dirx: Math.sign(ob.vx), diry: -0.6, fx: 'bump', friendly: true });
        }
      }
    }
  }
}

// Hurts or pushes an object; a keg explodes and a crate or barrel breaks.
export function damageObject(m, ob, dmg, vx, vy, by) {
  if (ob.dead) return;
  ob.hp -= dmg;
  ob.vx += (vx || 0) * 0.6; ob.vy += Math.min(0, (vy || 0) * 0.5);
  ob.by = by;
  if (ob.hp > 0) { m.ev({ t: 'thud', x: ob.x, y: ob.y - ob.h / 2 }); return; }
  ob.dead = true;
  m.ev({ t: 'break', x: ob.x, y: ob.y - ob.h / 2, kind: ob.type });
  if (ob.type === 'keg') {
    m.ev({ t: 'boom', x: ob.x, y: ob.y - 20, r: 150, fx: 'fire', big: true });
    m.ev({ t: 'shake', a: 12 });
    for (const f of m.fighters) {
      const dx = f.x - ob.x, dy = (f.y - f.h / 2) - (ob.y - 20);
      if (f.hp > 0 && Math.hypot(dx, dy) < 150) hit(m, by || null, f, { dmg: 80, kb: 900, dirx: Math.sign(dx) || 1, diry: -0.9, fx: 'fire', st: { burn: 2 }, friendly: true, unblockable: true });
    }
    for (const o of m.objects) if (o !== ob && !o.dead && Math.hypot(o.x - ob.x, o.y - ob.y) < 150) damageObject(m, o, 100, Math.sign(o.x - ob.x) * 400, -400, by);
  }
}

// Hurts every object within r of (x, y).
export function hitObjectsNear(m, by, x, y, r, dmg, vx, vy) {
  for (const ob of m.objects) {
    if (ob.dead) continue;
    if (Math.abs(ob.x - x) < r + ob.w / 2 && Math.abs((ob.y - ob.h / 2) - y) < r + ob.h / 2) damageObject(m, ob, dmg, vx, vy, by);
  }
}
