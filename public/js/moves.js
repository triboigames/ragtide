// How every kind of Wildfruit move works. A move in data/fruits.js names a
// kind (shot, beam, dash...) and its numbers; castMove here turns it into
// things in the fight (projectiles, beams, waves, zones, minions...), and
// stepEntities moves them and makes them hit. Adding a fruit never needs a
// change here unless it needs a brand-new kind. No page code.
import { hit, spawnHit, damageObject, hitObjectsNear, knockOut, DT, GRAVITY } from './sim.js';
import { moveBox, circleBox, segDist } from './physics.js';
import { WORLD_W } from './data/arenas.js';

// The move in slot s (0-3, 4 the ultimate) as the fighter would use it now:
// stronger and bigger while awakened, and the ultimate becomes the
// awakened move once the fruit's mastery is 3 or more.
export function moveFor(f, s) {
  const fruit = f.fruit;
  let mv = s < 4 ? fruit.moves[s] : fruit.ult;
  if (f.awake > 0) {
    if (s === 4 && f.mastery >= 3) mv = { ...fruit.aw.move, dmg: fruit.aw.move.dmg * (f.mastery >= 7 ? 1.2 : 1) };
    else {
      mv = { ...mv };
      if (mv.r) mv.r *= 1.2;
      if (mv.cnt) mv.cnt = mv.k === 'summon' ? mv.cnt + 1 : Math.round(mv.cnt * 1.4 + 1);
      if (mv.dur && mv.k !== 'form' && mv.k !== 'buff') mv.dur *= 1.2;
      if (mv.reach) mv.reach *= 1.2;
    }
  }
  return mv;
}

// How far away a move reaches, so the computer players know when to use it.
export function moveRange(mv) {
  switch (mv.k) {
    case 'shot': return Math.min(900, (mv.spd || 800) * (mv.life || 1.6));
    case 'beam': return mv.down ? 900 : mv.len;
    case 'dash': return mv.dist;
    case 'slam': return (mv.r || 120) + 120;
    case 'wave': return (mv.spd || 600) * (mv.life || 1);
    case 'burst': return (mv.r || 150) + (mv.at || 0);
    case 'pull': return (mv.at || 0) + mv.r;
    case 'zone': return Math.max(160, (mv.at || 0) + (mv.w || 200) / 2);
    case 'rain': case 'strike': case 'summon': return 900;
    case 'grab': return mv.reach;
    case 'blink': return mv.to === 'forward' ? (mv.dist || 380) : 600;
    case 'wall': return 220;
    case 'orbit': return (mv.r || 120) + 60;
    case 'hit': return (mv.reach || 80) + (mv.r || 30);
    case 'spin': return (mv.r || 100) + (mv.move ? 200 : 0);
    case 'counter': return 130;
    case 'trap': return 160;
    default: return Infinity;
  }
}

// Which way a move is aimed (degrees up from straight ahead). With the mouse,
// it points at the cursor (f.input.aim, a place in the arena). Without it,
// holding up aims up and holding down in the air aims down.
function aimOf(f) {
  const aim = f.input.aim;
  if (aim) {
    const h = hand(f);
    const ahead = Math.max(1, (aim.x - h.x) * f.face), up = h.y - aim.y;
    return Math.max(-85, Math.min(85, Math.atan2(up, ahead) * 180 / Math.PI));
  }
  if (f.input.up) return 35;
  if (f.input.down && !f.ground) return -35;
  return 0;
}

// Where an aimed-at-a-place move lands: under the cursor when aiming with the
// mouse, else under the nearest foe (a little ahead of where they're going),
// or in front of the caster.
function targetSpot(m, f) {
  const aim = f.input.aim;
  if (aim) return { x: Math.max(20, Math.min(WORLD_W - 20, aim.x)), y: aim.y };
  const t = m.nearestFoe(f);
  if (t) return { x: t.x + t.vx * 0.25, y: t.y };
  return { x: f.x + f.face * 300, y: f.y };
}

// The caster's hand, where shots and beams come from.
function hand(f) { return { x: f.x + f.face * 26 * f.size, y: f.y - 58 * f.size }; }

// Uses move mv for fighter f. s is the slot (-1 for moves made by the game,
// like a boss calling minions). again is true when a repeating move goes on.
export function castMove(m, f, mv, s, again = false) {
  const k = mv.k;
  if (!again) m.ev({ t: 'cast', f, mv, s, x: f.x, y: f.y - f.h / 2 });
  const pose = { shot: 'fwd', beam: 'fwd', rain: 'up', strike: 'up', burst: 'wide', pull: 'fwd', zone: 'wide', summon: 'up', wall: 'down', orbit: 'wide', trap: 'down', grab: 'grab', buff: 'up', form: 'wide', wave: 'down' }[k];
  if (pose) { f.anim = 'cast'; f.animCast = pose; f.animT = 0; f.castT = 0.28; }
  const steel = f.nerveOn;
  const base = { owner: f, team: f.team, dmg: mv.dmg || 0, kb: mv.kb || 0, st: mv.st || null, fx: mv.fx || 'punch', steel, drain: mv.drain || 0, t: 0 };

  if (k === 'shot') {
    const cnt = mv.cnt || 1;
    const spread = mv.spread || 0;
    for (let i = 0; i < cnt; i++) {
      let off = cnt > 1 ? -spread / 2 + spread * i / (cnt - 1) : 0;
      if (spread >= 360) off = 360 * i / cnt;
      if (mv.jitter) off += (m.rand() - 0.5) * 12;
      if (mv.stream) off = (m.rand() - 0.5) * 6;
      spawnShot(m, f, mv, off, mv.stream ? i * mv.stream : 0);
    }
  } else if (k === 'beam') {
    const make = (angDeg) => {
      const a = angDeg * Math.PI / 180;
      m.ents.push({ ...base, type: 'beam', ang: a, len: mv.len, w: mv.w * (f.awake > 0 ? 1.2 : 1), life: mv.dur, tick: mv.tick || 0.1, tt: 0, slash: mv.slash, down: mv.down, hitSet: new Set() });
    };
    if (mv.down) {
      const sp = targetSpot(m, f);
      m.ents.push({ ...base, type: 'beam', down: true, x: sp.x, len: 900, w: mv.w, life: mv.dur, tick: mv.tick || 0.1, tt: 0.25, hitSet: new Set() });
    } else if (mv.cross) { make(aimOf(f) + 22); make(aimOf(f) - 22); }
    else make(aimOf(f));
    f.act = { k: 'hold', t: Math.max(0.15, mv.dur), pose: 'fwd' };
  } else if (k === 'dash') {
    const spd = mv.spd || 1500;
    const a = (mv.ang ?? (f.input.aim ? aimOf(f) : f.input.up ? 30 : 0)) * Math.PI / 180;
    const tgt = m.nearestFoe(f);
    if (tgt && mv.repeat) f.face = Math.sign(tgt.x - f.x) || f.face;
    const dur = mv.dist / spd;
    f.act = { ...base, k: 'dash', t: dur, dur, vx: Math.cos(a) * spd * f.face, vy: -Math.sin(a) * spd, noGrav: true, thru: mv.thru, ball: mv.ball, big: mv.big, armor: mv.armor, trail: mv.trail || null, repeat: mv.repeat || 1, hitSet: new Set() };
    if (mv.trail && mv.trail !== 'star' && mv.trail !== 'fire') {
      // Some dashes leave a cloud behind them.
      m.ents.push({ ...base, type: 'zone', x: f.x + f.face * mv.dist / 2, y: f.y - 40, w: mv.dist, h: 90, life: 2.5, tick: 0.35, tt: 0.2, dmg: Math.round((mv.dmg || 30) * 0.15), kb: 0, st: mv.st || { slow: 0.5 } });
    }
    if (mv.boomStart) explode(m, { ...base, dmg: 30, kb: 400 }, f.x - f.face * 30, f.y - f.h / 2, 80);
  } else if (k === 'slam') {
    if (f.ground) { f.vy = mv.high ? -1250 : -900; f.ground = false; }
    else if (mv.fast) f.vy = 1700;
    f.act = { ...base, k: 'slam', phase: mv.fast && !f.ground ? 'down' : 'up', age: 0, r: mv.r * (f.awake > 0 ? 1.15 : 1), fast: mv.fast, repeat: mv.repeat || 1 };
  } else if (k === 'wave') {
    const dirs = mv.both ? [-1, 1] : [f.face];
    const gy = mv.air ? f.y - f.h / 2 : m.floor(f.x, f.y - 10);
    for (const d of dirs) m.ents.push({ ...base, type: 'wave', x: f.x + d * 30, y: gy, dir: d, spd: mv.spd || 600, life: mv.life || 1, h: (mv.h || 60) * (f.awake > 0 ? 1.2 : 1), air: !!mv.air, ang: mv.ang, slash: mv.slash, hitSet: new Set() });
    if (mv.buffTeam) for (const a of m.fighters) if (a.team === f.team && a.hp > 0) a.buffs.push({ dmg: mv.buffTeam.dmg, t: mv.buffTeam.dur });
    m.ev({ t: 'shake', a: Math.min(10, (mv.h || 60) / 25) });
  } else if (k === 'burst') {
    const at = mv.at || 0;
    m.ents.push({ ...base, type: 'burst', x: f.x + f.face * at, y: f.y - f.h / 2, follow: !at, r: mv.r * (f.awake > 0 ? 1.15 : 1), delay: mv.delay ?? 0.12, maxDelay: mv.delay ?? 0.12, repeat: mv.repeat || 1, up: mv.ang === 90 });
    if (mv.selfBuff) f.buffs.push({ dmg: mv.selfBuff.dmg, t: mv.selfBuff.dur });
  } else if (k === 'pull') {
    const self = mv.toward === 'self';
    m.ents.push({ ...base, type: 'pull', x: f.x + f.face * (mv.at || 0), y: f.y - f.h / 2, r: mv.r, life: mv.dur, force: mv.force, tt: 0.15, self, boom: mv.boom || null });
  } else if (k === 'zone') {
    const at = mv.at || 0;
    const x = f.x + f.face * at;
    const y = mv.ground ? m.floor(x, f.y - 10) : f.y - f.h / 2 + (mv.h || 200) / 2;
    m.ents.push({ ...base, type: 'zone', x, y, w: mv.w, h: mv.h || 200, life: mv.dur, tick: mv.tick || 0.3, tt: 0, follow: mv.follow, lift: mv.lift, push: mv.push, sink: mv.sink, heavy: mv.heavyGrav, end: mv.end || null, then: mv.then || null, ground: mv.ground });
  } else if (k === 'rain') {
    const sp = targetSpot(m, f);
    const cnt = mv.cnt || 6;
    for (let i = 0; i < cnt; i++) {
      const x = Math.max(20, Math.min(WORLD_W - 20, sp.x + (m.rand() - 0.5) * (mv.w || 400)));
      const delay = m.rand() * (mv.fast ? 0.45 : 0.95) + 0.1;
      if (mv.bolt) m.ents.push({ ...base, type: 'strike', x, y: m.floor(x, sp.y - 200), delay: delay + 0.35, maxDelay: delay + 0.35, r: 42, from: 'sky', ang: 70 });
      else if (mv.fromGround) m.ents.push({ ...base, type: 'strike', x, y: m.floor(x, sp.y - 200), delay: delay + 0.3, maxDelay: delay + 0.3, r: mv.r || 36, from: 'ground', ang: 80 });
      else if (mv.slashes) m.ents.push({ ...base, type: 'strike', x, y: sp.y - 40 - m.rand() * 120, delay: delay + 0.2, maxDelay: delay + 0.2, r: 55, from: 'slash', ang: 40 });
      else m.ents.push({ ...base, type: 'proj', x: x - 80, y: -40 - m.rand() * 160, vx: 160 + (m.rand() - 0.5) * 60, vy: 650, grav: 1200, r: (mv.r || 16) * (f.awake > 0 ? 1.15 : 1), life: 3, delay, boom: mv.boom || 0, hitSet: new Set(), fall: true });
    }
  } else if (k === 'strike') {
    const sp = targetSpot(m, f);
    m.ents.push({ ...base, type: 'strike', x: sp.x, y: m.floor(sp.x, sp.y - 30), delay: mv.delay || 0.5, maxDelay: mv.delay || 0.5, r: mv.r * (f.awake > 0 ? 1.15 : 1), from: mv.from || 'sky', ang: mv.ang ?? 70 });
  } else if (k === 'grab') {
    m.ents.push({ ...base, type: 'grab', ext: 0, reach: mv.reach * (f.awake > 0 ? 1.2 : 1), spd: 1600, state: 'out', victim: null, hold: mv.hold || 0.12, throwAng: mv.throwAng ?? 35, dir: f.face, aim: aimOf(f) });
    f.act = { k: 'hold', t: 0.6, pose: 'grab' };
  } else if (k === 'blink') {
    blink(m, f, mv, base);
  } else if (k === 'buff') {
    const who = mv.team ? m.fighters.filter(a => a.team === f.team && a.hp > 0) : [f];
    for (const a of who) {
      if (mv.heal) a.hp = Math.min(a.maxHp, a.hp + a.maxHp * mv.heal);
      if (mv.cleanse) for (const key in a.st) a.st[key] = 0;
      const b = { t: mv.dur || 3 };
      for (const key of ['spd', 'dmg', 'def', 'armor', 'dodge', 'size', 'regen', 'thorns', 'fly', 'floaty', 'rooted', 'cdr', 'fade']) if (mv[key] !== undefined) b[key] = mv[key];
      if (Object.keys(b).length > 1) a.buffs.push(b);
      m.ev({ t: 'buff', f: a, fx: mv.fx, heal: !!mv.heal });
    }
    if (mv.rewind && f.hist.length) {
      const [hx, hy] = f.hist[0];
      f.x = hx; f.y = hy; f.vx = 0; f.vy = 0;
      f.rd.shift(hx - f.rd.p[2].x, hy - 44 * f.size - f.rd.p[2].y);
      m.ev({ t: 'blink', x: f.x, y: f.y - f.h / 2, fx: 'time' });
    }
    if (mv.trail) f.buffs.push({ t: mv.dur, trailFx: mv.trail });
  } else if (k === 'summon') {
    const cnt = mv.cnt || 1;
    for (let i = 0; i < cnt; i++) {
      const size = mv.size || 1;
      const ox = mv.charge ? -f.face * 500 + (i - cnt / 2) * 40 : f.face * (40 + i * 34);
      m.ents.push({ ...base, type: 'minion', isMinion: true, x: Math.max(30, Math.min(WORLD_W - 30, f.x + ox)), y: mv.charge ? m.floor(f.x, f.y - 10) - i * 0 : f.y - (mv.fly ? 60 + i * 20 : 0),
        vx: 0, vy: 0, w: 30 * size, h: 76 * size, size, hp: mv.hp || 100, maxHp: mv.hp || 100, life: mv.life || 8, fly: mv.fly, look: mv.look || 'minion', decoy: mv.decoy, charge: mv.charge, face: f.face, atkT: 0.4 + i * 0.15, hitSet: new Set(), bob: m.rand() * 6 });
      m.ev({ t: 'poof', x: f.x + ox, y: f.y - 40 });
    }
  } else if (k === 'wall') {
    const x = Math.max(mv.w, Math.min(WORLD_W - mv.w, f.x + f.face * (mv.at || 90)));
    const bottom = m.floor(x, f.y - 10);
    const h = mv.h * (f.awake > 0 ? 1.2 : 1);
    const plat = { x: x - mv.w / 2, y: bottom - h, w: mv.w, h, type: 'solid', temp: true, dx: 0, dy: 0 };
    m.plats.push(plat);
    const e = { ...base, type: 'wall', x, y: bottom, w: mv.w, h, life: mv.dur || 4, plat, reflect: mv.reflect, thorny: mv.thorny, sticky: mv.sticky, tt: 0.4 };
    m.ents.push(e);
    for (const o of targetsOf(m, e)) {
      if (Math.abs(o.x - x) < mv.w / 2 + o.w / 2 && o.y > bottom - h - 10 && o.y - o.h < bottom) {
        o.x = x + Math.sign(o.x - x || f.face) * (mv.w / 2 + o.w / 2 + 2);
        if (mv.dmg) strikeTarget(m, e, o, { dmg: mv.dmg, kb: mv.kb, dirx: Math.sign(o.x - x) || f.face, diry: -0.5 });
      }
    }
  } else if (k === 'orbit') {
    m.ents.push({ ...base, type: 'orbit', cnt: mv.cnt || 6, r: mv.r || 120, life: mv.dur || 4, size: mv.size || 14, ang: 0, last: new Map(), launch: mv.launch });
  } else if (k === 'hit') {
    const multi = mv.multi || 1;
    if (mv.lunge !== 0) f.vx += f.face * 260;
    spawnHit(m, f, { reach: (mv.reach || 70) * f.size, r: (mv.r || 36) * f.size * (f.awake > 0 ? 1.15 : 1), dmg: mv.dmg, kb: mv.kb, ang: mv.ang ?? 25, fx: mv.fx, st: mv.st, drain: mv.drain, delay: 0.07, life: multi > 1 ? 0.07 : 0.1, hits: multi, every: 0.07, melee: true, steel });
    f.anim = mv.slash ? 'slash' : mv.ang > 45 ? 'uppercut' : 'punch'; f.animT = 0; f.animReach = (mv.reach || 70) * f.size;
    f.castT = 0.12 + multi * 0.07;
  } else if (k === 'spin') {
    f.act = { ...base, k: 'spin', t: mv.dur, every: mv.tick || 0.1, tick: 0, r: mv.r * (f.awake > 0 ? 1.15 : 1), move: mv.move, tug: mv.tug, ball: mv.ball, armor: mv.armor };
  } else if (k === 'form') {
    f.form = { ...mv, t: mv.dur };
    f.hp = Math.min(f.maxHp, f.hp + f.maxHp * 0.08);
    m.ev({ t: 'form', f, x: f.x, y: f.y - f.h / 2 });
  } else if (k === 'counter') {
    f.act = { k: 'counter', t: mv.win || 0.7, dmg: mv.dmg, kb: mv.kb, fx: mv.fx };
  } else if (k === 'trap') {
    const cnt = mv.cnt || 1;
    for (let i = 0; i < cnt; i++) {
      const x = Math.max(20, Math.min(WORLD_W - 20, f.x + f.face * (30 + i * 90)));
      m.ents.push({ ...base, type: 'trap', x, y: m.floor(x, f.y - 10), r: mv.r || 70, life: mv.life || 8, arm: 0.45 });
    }
  }
}

// Fires one projectile from fighter f. off is extra angle in degrees; delay
// holds it back (for streams of shots).
export function spawnShot(m, f, mv, off, delay) {
  const lob = mv.ang || 0;
  const a = ((mv.spread >= 360 ? 0 : aimOf(f) * (lob ? 0.4 : 1)) + lob + off) * Math.PI / 180;
  const spd = mv.spd || 800;
  const h = hand(f);
  m.ents.push({
    type: 'proj', owner: f, team: f.team, x: h.x, y: h.y, vx: Math.cos(a) * spd * f.face, vy: -Math.sin(a) * spd,
    grav: mv.grav || 0, r: (mv.r || 12) * Math.sqrt(f.size) * (f.awake > 0 && !mv.basic ? 1.2 : 1), life: mv.life || 1.6,
    dmg: mv.dmg, kb: mv.kb, st: mv.st || null, fx: mv.fx || 'shot', pierce: mv.pierce, bounce: mv.bounce || 0, home: mv.home || 0,
    boom: mv.boom || 0, multi: mv.multi || 0, lift: mv.lift || 0, tug: mv.tug || 0, drain: mv.drain || 0, steel: mv.steel || f.nerveOn,
    basic: mv.basic, slash: mv.slash, hitSet: new Set(), lastHit: new Map(), t: 0, delay: delay || 0, anchor: !!delay,
  });
}

// Teleporting moves: forward, behind the nearest foe, or swapping places.
function blink(m, f, mv, base) {
  const tgt = m.nearestFoe(f);
  const fromX = f.x, fromY = f.y;
  m.ev({ t: 'blink', x: f.x, y: f.y - f.h / 2, fx: mv.fx });
  if (mv.to === 'swap' && tgt) {
    const tx = tgt.x, ty = tgt.y;
    tgt.x = f.x; tgt.y = f.y; f.x = tx; f.y = ty;
    tgt.rd.shift(tgt.x - tx, tgt.y - ty); f.rd.shift(tx - fromX, ty - fromY);
    f.face = Math.sign(tgt.x - f.x) || f.face;
    strikeTarget(m, { ...base }, tgt, { dmg: mv.dmg, kb: mv.kb, dirx: f.face, diry: -0.5, st: { stun: 0.4 } });
  } else if (mv.to === 'behind' && tgt && Math.abs(tgt.x - f.x) < 700) {
    const side = Math.sign(tgt.x - f.x) || 1;
    f.x = Math.max(20, Math.min(WORLD_W - 20, tgt.x + side * (tgt.w / 2 + 36)));
    f.y = tgt.y; f.vy = 0;
    f.face = -side;
    f.rd.shift(f.x - fromX, f.y - fromY);
    strikeTarget(m, { ...base }, tgt, { dmg: mv.dmg, kb: mv.kb, dirx: f.face, diry: -0.45, melee: true });
  } else {
    let nx = f.x + f.face * (mv.dist || 380);
    nx = Math.max(20, Math.min(WORLD_W - 20, nx));
    for (const o of targetsOf(m, { team: f.team })) {
      if (segDist(o.x, o.y - o.h / 2, f.x, f.y - f.h / 2, nx, f.y - f.h / 2) < 40 + o.w / 2) strikeTarget(m, { ...base }, o, { dmg: mv.dmg, kb: mv.kb, dirx: f.face, diry: -0.4 });
    }
    f.rd.shift(nx - f.x, 0);
    f.x = nx;
  }
  m.ev({ t: 'blink', x: f.x, y: f.y - f.h / 2, fx: mv.fx });
  const left = (mv.repeat || 1) - 1;
  f.act = { k: 'blink', t: left > 0 ? 0.28 : 0.12, repeat: left, mv };
}

// ── The things moves leave in the fight ────────────────────────────────

// Everything an entity of team e.team can hit: foes, and foes' minions.
function targetsOf(m, e) {
  const out = [];
  for (const f of m.fighters) if (f.hp > 0 && f.team !== e.team) out.push(f);
  for (const n of m.ents) if (n.type === 'minion' && !n.dead && n.team !== e.team && e.team !== -9) out.push(n);
  return out;
}

// Hits a fighter or a minion with the numbers from entity e (h overrides).
function strikeTarget(m, e, tgt, h) {
  const full = { dmg: e.dmg, kb: e.kb, st: e.st, fx: e.fx, steel: e.steel, drain: e.drain, basic: e.basic, melee: e.melee, ...h };
  if (tgt.isMinion) return hitMinion(m, e.owner, tgt, full);
  return hit(m, e.owner, tgt, full);
}

// A minion takes a hit: loses health and gets pushed.
function hitMinion(m, att, n, h) {
  const dmg = Math.round(h.dmg * (att ? (att.def.pow || 1) : 1));
  n.hp -= dmg;
  const l = Math.hypot(h.dirx || 1, h.diry || 0) || 1;
  n.vx = (h.dirx || 1) / l * (h.kb || 0) * 0.6;
  n.vy = Math.min(-100, (h.diry || -0.4) / l * (h.kb || 0) * 0.6);
  m.ev({ t: 'hit', x: n.x, y: n.y - n.h / 2, n: dmg, fx: h.fx });
  if (n.hp <= 0) { n.dead = true; m.ev({ t: 'poof', x: n.x, y: n.y - n.h / 2 }); }
  return true;
}

// An explosion: hurts everything within r of (x, y), pushing it away.
function explode(m, e, x, y, r) {
  m.ev({ t: 'boom', x, y, r, fx: e.fx, big: r > 150 });
  if (r > 90) m.ev({ t: 'shake', a: Math.min(14, r / 18) });
  for (const o of targetsOf(m, e)) {
    const dx = o.x - x, dy = (o.y - o.h / 2) - y;
    if (Math.hypot(dx, dy) < r + o.w / 2) strikeTarget(m, e, o, { dirx: Math.sign(dx) || 1, diry: -0.8 });
  }
  hitObjectsNear(m, e.owner, x, y, r, e.dmg || 40, 0, -400);
}

// True if fighter/minion o is inside the box centred on x with bottom at y.
function inRect(o, x, bottom, w, h) {
  return Math.abs(o.x - x) < w / 2 + o.w / 2 && o.y > bottom - h && o.y - o.h < bottom;
}

// One frame of every entity in the fight.
export function stepEntities(m) {
  for (const e of m.ents) {
    if (e.dead) continue;
    const step = STEP[e.type];
    if (step) step(m, e);
  }
  m.ents = m.ents.filter(e => !e.dead);
  m.plats = m.plats.filter(p => !p.temp || m.ents.some(e => e.plat === p));
}

const STEP = {
  // A melee hit area in front of a fighter, possibly hitting several times.
  hit(m, e) {
    const f = e.owner;
    if (!f || f.hp <= 0 || f.rag > 0 || f.grabbedBy) { e.dead = true; return; }
    if (e.delay > 0) { e.delay -= DT; return; }
    const x = f.x + f.face * (e.reach || 0);
    const y = f.y + (e.oy ?? -54 * f.size);
    e.x = x; e.y = y;
    const last = !e.hits || e.hits <= 1;
    for (const o of targetsOf(m, e)) {
      if (e.hitSet.has(o) || !circleBox(x, y, e.r, o.x, o.y, o.w, o.h)) continue;
      e.hitSet.add(o);
      const kb = last ? e.kb : 140;
      const throwHit = e.throwHit;
      strikeTarget(m, e, o, { kb: throwHit ? e.kb * 1.1 : kb, ang: throwHit ? 62 : e.ang, multi: !last, dirx: undefined, diry: undefined });
      if (!last && !o.isMinion) { o.vx = f.vx + f.face * 60; o.vy = Math.min(o.vy, -60); }
    }
    hitObjectsNear(m, f, x, y, e.r, e.dmg, f.face * e.kb * 0.6, -200);
    e.life -= DT;
    if (e.life <= 0) {
      if (e.hits > 1) { e.hits--; e.life = e.every; e.hitSet = new Set(); m.ev({ t: 'swing', f, fx: e.fx, soft: true }); }
      else e.dead = true;
    }
  },

  // A flying projectile.
  proj(m, e) {
    if (e.delay > 0) {
      e.delay -= DT;
      if (e.anchor && e.owner) { const h = hand(e.owner); e.x = h.x; e.y = h.y; e.vx = Math.abs(e.vx) * e.owner.face; }
      return;
    }
    e.t += DT;
    if (e.home && e.owner) {
      const t = m.nearestFoe(e.owner);
      if (t) {
        const want = Math.atan2(t.y - t.h / 2 - e.y, t.x - e.x);
        const now = Math.atan2(e.vy, e.vx);
        let d = want - now;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        const turn = Math.max(-e.home * DT, Math.min(e.home * DT, d));
        const sp = Math.hypot(e.vx, e.vy);
        e.vx = Math.cos(now + turn) * sp; e.vy = Math.sin(now + turn) * sp;
      }
    }
    e.vy += (e.grav || 0) * DT;
    const ox = e.x, oy = e.y;
    e.x += e.vx * DT; e.y += e.vy * DT;
    // Bumping into platforms (shots that fall from the sky only stop on the ground).
    for (const pl of m.plats) {
      if (pl.type !== 'solid' && !(e.fall && e.vy > 0 && oy <= pl.y)) continue;
      if (e.x > pl.x && e.x < pl.x + pl.w && e.y > pl.y && e.y < pl.y + pl.h) {
        const wall = m.ents.find(w => w.plat === pl);
        if (wall && wall.reflect && wall.team !== e.team) {
          e.vx = -e.vx; e.owner = wall.owner; e.team = wall.team; e.x = ox; e.hitSet = new Set();
          m.ev({ t: 'block', x: e.x, y: e.y });
          return;
        }
        if (e.bounce > 0) {
          e.bounce--;
          if (oy <= pl.y || oy >= pl.y + pl.h) { e.vy = -e.vy * 0.8; e.y = oy; } else { e.vx = -e.vx * 0.9; e.x = ox; }
          m.ev({ t: 'boing', x: e.x, y: e.y });
          continue;
        }
        if (e.boom) explode(m, e, e.x, Math.min(e.y, pl.y), e.boom);
        else m.ev({ t: 'puff', x: e.x, y: e.y, fx: e.fx });
        e.dead = true; return;
      }
    }
    for (const o of targetsOf(m, e)) {
      if (!circleBox(e.x, e.y, e.r, o.x, o.y, o.w, o.h)) continue;
      if (e.multi) {
        const last = e.lastHit.get(o) || -9;
        if (e.t - last < e.multi) continue;
        e.lastHit.set(o, e.t);
      } else if (e.hitSet.has(o)) continue;
      e.hitSet.add(o);
      if (e.boom) { explode(m, e, e.x, e.y, e.boom); e.dead = true; return; }
      const l = Math.hypot(e.vx, e.vy) || 1;
      strikeTarget(m, e, o, { dirx: e.vx / l, diry: e.lift ? -1.4 : Math.min(-0.3, e.vy / l), multi: !!e.multi });
      if (e.lift && !o.isMinion) o.vy = Math.min(o.vy, -e.lift);
      if (e.tug && !o.isMinion) { o.vx += (e.x - o.x) * 2; }
      if (!e.pierce) { e.dead = true; return; }
    }
    for (const ob of m.objects) {
      if (!ob.dead && Math.abs(ob.x - e.x) < ob.w / 2 + e.r && e.y > ob.y - ob.h - e.r && e.y < ob.y + e.r) {
        damageObject(m, ob, e.dmg, e.vx * 0.5, -150, e.owner);
        if (e.boom) { explode(m, e, e.x, e.y, e.boom); e.dead = true; return; }
        if (!e.pierce) { e.dead = true; return; }
      }
    }
    e.life -= DT;
    if (e.life <= 0 || e.y > 1200 || e.x < -200 || e.x > WORLD_W + 200) {
      if (e.boom && e.life <= 0) explode(m, e, e.x, e.y, e.boom);
      e.dead = true;
    }
  },

  // A beam from the caster's hand (or from the sky), hurting all along it.
  beam(m, e) {
    const f = e.owner;
    if (!e.down && (!f || f.hp <= 0 || f.rag > 0 || f.st.stun > 0)) { e.dead = true; return; }
    let ax, ay, bx, by;
    if (e.down) { ax = e.x; ay = -40; bx = e.x; by = m.floor(e.x, 0); }
    else {
      const h = hand(f);
      ax = h.x; ay = h.y;
      bx = ax + Math.cos(e.ang) * e.len * f.face; by = ay - Math.sin(e.ang) * e.len;
    }
    e.ax = ax; e.ay = ay; e.bx = bx; e.by = by;
    e.tt -= DT;
    if (e.tt <= 0) {
      e.tt = e.tick;
      const once = e.tick >= 1;
      for (const o of targetsOf(m, e)) {
        if (once && e.hitSet.has(o)) continue;
        if (segDist(o.x, o.y - o.h / 2, ax, ay, bx, by) > e.w / 2 + o.w / 2 + 6) continue;
        e.hitSet.add(o);
        strikeTarget(m, e, o, { dirx: e.down ? (Math.sign(o.x - e.x) || 1) * 0.4 : (bx - ax), diry: e.down ? -1 : (by - ay) - 0.3 * e.len, multi: !once });
      }
      hitObjectsNear(m, f, (ax + bx) / 2, (ay + by) / 2, e.w, e.dmg, (bx - ax) * 0.3, -200);
      if (once) e.tick = 99;
    }
    e.life -= DT;
    if (e.life <= 0) e.dead = true;
  },

  // A wave travelling along the ground (or through the air).
  wave(m, e) {
    e.x += e.dir * e.spd * DT;
    if (!e.air) {
      const fy = m.floor(e.x, e.y - 40);
      if (fy - e.y > 60 || fy === 900) { e.dead = true; m.ev({ t: 'puff', x: e.x, y: e.y, fx: e.fx }); return; }
      e.y = fy;
    }
    for (const o of targetsOf(m, e)) {
      if (e.hitSet.has(o)) continue;
      const hitIt = e.air ? Math.abs(o.x - e.x) < 30 + o.w / 2 && Math.abs((o.y - o.h / 2) - e.y) < e.h / 2 + o.h / 2
        : Math.abs(o.x - e.x) < 30 + o.w / 2 && o.y > e.y - e.h - 10 && o.y - o.h < e.y + 10;
      if (!hitIt) continue;
      e.hitSet.add(o);
      const up = e.ang ? Math.tan(e.ang * Math.PI / 180) : 0.7;
      strikeTarget(m, e, o, { dirx: e.dir, diry: -up });
    }
    hitObjectsNear(m, e.owner, e.x, e.y - e.h / 2, 30, e.dmg, e.dir * 400, -300);
    e.life -= DT;
    if (e.life <= 0 || e.x < -100 || e.x > WORLD_W + 100) e.dead = true;
  },

  // A blast around a point, after a short wind-up (it may pulse a few times).
  burst(m, e) {
    if (e.follow && e.owner) { e.x = e.owner.x; e.y = e.owner.y - e.owner.h / 2; }
    e.delay -= DT;
    if (e.delay > 0) return;
    m.ev({ t: 'boom', x: e.x, y: e.y, r: e.r, fx: e.fx, big: e.r > 200, ring: true });
    m.ev({ t: 'shake', a: Math.min(16, e.r / 22) });
    for (const o of targetsOf(m, e)) {
      const dx = o.x - e.x, dy = (o.y - o.h / 2) - e.y;
      if (Math.hypot(dx, dy) > e.r + o.w / 2) continue;
      strikeTarget(m, e, o, e.up ? { dirx: (Math.sign(dx) || 1) * 0.15, diry: -1 } : { dirx: Math.sign(dx) || 1, diry: -0.6 });
    }
    hitObjectsNear(m, e.owner, e.x, e.y, e.r, e.dmg, 0, -500);
    e.repeat--;
    if (e.repeat > 0) e.delay = 0.28; else e.dead = true;
  },

  // A whirlpool or black hole that drags foes in, then maybe explodes.
  pull(m, e) {
    if (e.self && e.owner) { e.x = e.owner.x; e.y = e.owner.y - e.owner.h / 2; }
    for (const o of targetsOf(m, e)) {
      const dx = e.x - o.x, dy = e.y - (o.y - o.h / 2);
      const d = Math.hypot(dx, dy);
      if (d > e.r || d < 8) continue;
      const k = e.force * DT * (1 - d / e.r * 0.5);
      if (!o.isMinion && o.rag > 0) o.rd.shift(dx / d * k * DT * 60 * 0.4, dy / d * k * DT * 60 * 0.4);
      else { o.vx += dx / d * k; o.vy += dy / d * k * 0.7; if (!o.isMinion) o.ground = false; }
      if (e.self && d < 70) { o.vx *= 0.5; }
    }
    e.tt -= DT;
    if (e.tt <= 0) {
      e.tt = 0.3;
      for (const o of targetsOf(m, e)) if (Math.hypot(e.x - o.x, e.y - (o.y - o.h / 2)) < e.r * 0.6 && e.dmg) strikeTarget(m, e, o, { kb: 0, multi: true });
    }
    e.life -= DT;
    if (e.life <= 0) {
      e.dead = true;
      if (e.boom) explode(m, { ...e, dmg: e.boom.dmg, kb: e.boom.kb }, e.x, e.y, e.boom.r);
    }
  },

  // An area that hurts or pushes anyone inside it, again and again.
  zone(m, e) {
    if (e.follow && e.owner) { e.x = e.owner.x; e.y = e.owner.y - e.owner.h / 2 + e.h / 2; }
    const bottom = e.ground ? e.y : e.y;
    e.tt -= DT;
    const inside = targetsOf(m, e).filter(o => inRect(o, e.x, bottom, e.w, e.h));
    for (const o of inside) {
      if (o.isMinion) continue;
      if (e.push) o.vx += Math.sign(o.x - e.x || 1) * e.push * DT * 3;
      if (e.sink) { o.vx *= 0.9; if (o.ground) o.st.slow = Math.max(o.st.slow, 0.3); }
      if (e.heavy) o.heavyGrav = 0.3;
    }
    if (e.tt <= 0) {
      e.tt = e.tick;
      for (const o of inside) {
        if (e.dmg || e.st) strikeTarget(m, e, o, { kb: 0, multi: true, unblockable: true });
        if (e.lift && !o.isMinion) { o.vy = -e.lift; o.ground = false; if (o.rag > 0) o.rd.shift(0, -10); }
      }
      if (e.dmg) hitObjectsNear(m, e.owner, e.x, bottom - e.h / 2, Math.min(e.w, e.h) / 2, e.dmg, 0, e.lift ? -600 : 0);
    }
    e.life -= DT;
    if (e.life <= 0) {
      e.dead = true;
      if (e.end) {
        m.ev({ t: 'boom', x: e.x, y: bottom - e.h / 2, r: Math.min(e.w, e.h) / 2, fx: e.fx, big: true });
        for (const o of targetsOf(m, e)) if (inRect(o, e.x, bottom, e.w, e.h)) strikeTarget(m, e, o, { dmg: e.end.dmg, kb: e.end.kb, dirx: Math.sign(o.x - e.x) || 1, diry: -0.8, unblockable: true });
      }
      if (e.then && e.owner && e.owner.hp > 0) castMove(m, e.owner, e.then, -1, true);
    }
  },

  // A marked spot that is struck after a moment: lightning, a falling
  // anchor, a pillar from the ground, a slash in the air.
  strike(m, e) {
    e.delay -= DT;
    if (e.delay > 0) return;
    e.dead = true;
    m.ev({ t: 'strike', x: e.x, y: e.y, r: e.r, fx: e.fx, from: e.from });
    m.ev({ t: 'shake', a: Math.min(14, e.r / 12) });
    for (const o of (e.team === -9 ? m.fighters.filter(f => f.hp > 0) : targetsOf(m, e))) {
      const dx = o.x - e.x;
      let inside;
      if (e.from === 'sky') inside = Math.abs(dx) < e.r + o.w / 2 && o.y > e.y - 1000 && o.y - o.h < e.y + 10;
      else if (e.from === 'ground') inside = Math.abs(dx) < e.r + o.w / 2 && o.y > e.y - e.r * 4 && o.y - o.h < e.y + 10;
      else inside = Math.hypot(dx, (o.y - o.h / 2) - e.y) < e.r + o.w / 2;
      if (!inside) continue;
      const a = (e.ang ?? 70) * Math.PI / 180;
      const h = { dirx: Math.cos(a) * (Math.sign(dx) || 1), diry: -Math.sin(a) };
      if (o.isMinion) hitMinion(m, e.owner, o, { dmg: e.dmg, kb: e.kb, fx: e.fx, ...h });
      else hit(m, e.owner, o, { dmg: e.dmg, kb: e.kb, st: e.st, fx: e.fx, steel: e.steel, ...h, friendly: e.team === -9 });
    }
    hitObjectsNear(m, e.owner, e.x, e.y - e.r, e.r, e.dmg, 0, -600);
  },

  // A reaching hand, vine, chain or tentacle that grabs a foe and throws them.
  grab(m, e) {
    const f = e.owner;
    if (!f || f.hp <= 0 || f.rag > 0 || f.st.stun > 0) { if (e.victim) e.victim.grabbedBy = null; e.dead = true; return; }
    const h = hand(f);
    const a = e.aim * Math.PI / 180;
    const dx = Math.cos(a) * e.dir, dy = -Math.sin(a);
    if (e.state === 'out') {
      e.ext += e.spd * DT;
      e.tx = h.x + dx * e.ext; e.ty = h.y + dy * e.ext;
      for (const o of targetsOf(m, e)) {
        if (!circleBox(e.tx, e.ty, 28, o.x, o.y, o.w, o.h)) continue;
        if (o.isMinion) { hitMinion(m, f, o, { dmg: e.dmg, kb: e.kb, fx: e.fx, dirx: e.dir, diry: -0.6 }); e.state = 'back'; break; }
        if (o.boss || o.inv > 0) { hit(m, f, o, { dmg: e.dmg * 0.6, kb: 300, dirx: e.dir, diry: -0.3, fx: e.fx }); e.state = 'back'; break; }
        e.victim = o; o.grabbedBy = f; o.rag = 0; o.act = null; e.state = 'pull'; e.pullT = 0;
        m.ev({ t: 'grab', x: o.x, y: o.y - o.h / 2, fx: e.fx });
        break;
      }
      if (e.state === 'out' && e.ext >= e.reach) e.state = 'back';
    } else if (e.state === 'back') {
      e.ext -= e.spd * 1.6 * DT;
      e.tx = h.x + dx * e.ext; e.ty = h.y + dy * e.ext;
      if (e.ext <= 0) { e.dead = true; if (f.act?.k === 'hold') f.act = null; }
    } else {
      const v = e.victim;
      if (v.hp <= 0) { v.grabbedBy = null; e.dead = true; return; }
      const gx = f.x + f.face * (f.w / 2 + v.w / 2 + 6), gy = f.y;
      v.x += (gx - v.x) * 0.25; v.y += (gy - v.y) * 0.25; v.vx = 0; v.vy = 0;
      e.tx = v.x; e.ty = v.y - v.h / 2;
      f.act = { k: 'hold', t: 0.2, pose: 'grab' };
      e.pullT += DT;
      if (e.pullT > 0.22 + e.hold) {
        v.grabbedBy = null;
        e.dead = true;
        const ta = e.throwAng * Math.PI / 180;
        hit(m, f, v, { dmg: e.dmg, kb: e.kb, dirx: Math.cos(ta) * f.face, diry: -Math.sin(ta), fx: e.fx, st: e.st, drain: e.drain, steel: e.steel, unblockable: true });
        f.act = null;
      } else if (e.pullT > 0.22 && Math.floor(e.pullT * 10) !== Math.floor((e.pullT - DT) * 10)) {
        m.ev({ t: 'squeeze', x: v.x, y: v.y - v.h / 2, fx: e.fx });
      }
    }
  },

  // A temporary wall (a solid platform) that blocks fighters and shots.
  wall(m, e) {
    e.tt -= DT;
    if (e.tt <= 0 && (e.thorny || e.sticky)) {
      e.tt = 0.4;
      for (const o of targetsOf(m, e)) {
        if (o.isMinion || !inRect(o, e.x, e.y, e.w + 16, e.h + 10)) continue;
        if (e.thorny) hit(m, e.owner, o, { dmg: 12, kb: 300, dirx: Math.sign(o.x - e.x) || 1, diry: -0.4, fx: 'vine', multi: true });
        if (e.sticky) o.st.slow = Math.max(o.st.slow, 1);
      }
    }
    e.life -= DT;
    if (e.life <= 0) { e.dead = true; m.ev({ t: 'break', x: e.x, y: e.y - e.h / 2, kind: 'wall', fx: e.fx }); }
  },

  // Things circling the caster that hit anyone they touch, and may fly off at the end.
  orbit(m, e) {
    const f = e.owner;
    if (!f || f.hp <= 0) { e.dead = true; return; }
    e.ang += 4.2 * DT;
    e.t += DT;
    const cx = f.x, cy = f.y - f.h / 2;
    e.cx = cx; e.cy = cy;
    for (let i = 0; i < e.cnt; i++) {
      const a = e.ang + i * Math.PI * 2 / e.cnt;
      const x = cx + Math.cos(a) * e.r, y = cy + Math.sin(a) * e.r * 0.8;
      for (const o of targetsOf(m, e)) {
        if (!circleBox(x, y, e.size, o.x, o.y, o.w, o.h)) continue;
        if (e.t - (e.last.get(o) || -9) < 0.4) continue;
        e.last.set(o, e.t);
        strikeTarget(m, e, o, { dirx: Math.cos(a + Math.PI / 2), diry: -0.6 });
      }
    }
    e.life -= DT;
    if (e.life <= 0) {
      e.dead = true;
      if (e.launch) {
        for (let i = 0; i < e.cnt; i++) {
          const a = e.ang + i * Math.PI * 2 / e.cnt;
          m.ents.push({ type: 'proj', owner: f, team: f.team, x: cx + Math.cos(a) * e.r, y: cy + Math.sin(a) * e.r * 0.8, vx: Math.cos(a) * 500, vy: Math.sin(a) * 500, grav: 0, r: e.size, life: 1.6, dmg: e.dmg, kb: e.kb, fx: e.fx, home: 6, hitSet: new Set(), lastHit: new Map(), t: 0, delay: 0 });
        }
      }
    }
  },

  // A helper made by a move: walks or flies at foes and hits them.
  minion(m, e) {
    const f = e.owner;
    e.life -= DT;
    if (e.life <= 0 || !f || (f.hp <= 0 && !f.boss)) { e.dead = true; m.ev({ t: 'poof', x: e.x, y: e.y - e.h / 2 }); return; }
    e.atkT -= DT;
    let tgt = null, bd = Infinity;
    for (const o of m.fighters) if (o.hp > 0 && o.team !== e.team) { const d = Math.abs(o.x - e.x) + Math.abs(o.y - e.y) * 0.5; if (d < bd) { bd = d; tgt = o; } }
    if (e.charge) {
      e.vx = e.face * 720;
      e.x += e.vx * DT;
      e.vy += GRAVITY * DT; moveBox(e, m.plats, DT);
      for (const o of targetsOf(m, e)) if (!e.hitSet.has(o) && !o.isMinion && inRect(o, e.x, e.y, e.w + 10, e.h)) { e.hitSet.add(o); strikeTarget(m, e, o, { dirx: e.face, diry: -0.6 }); }
      if (e.x < -100 || e.x > WORLD_W + 100) e.dead = true;
      return;
    }
    if (tgt) {
      const dx = tgt.x - e.x, dy = (tgt.y - tgt.h * 0.6) - (e.y - e.h / 2);
      e.face = Math.sign(dx) || e.face;
      if (e.fly) {
        const d = Math.hypot(dx, dy) || 1;
        const sp = 260;
        e.vx += (dx / d * sp - e.vx) * 0.08; e.vy += (dy / d * sp + Math.sin(m.t * 5 + e.bob) * 60 - e.vy) * 0.08;
        e.x += e.vx * DT; e.y += e.vy * DT;
      } else {
        const sp = 170 / Math.sqrt(e.size);
        if (Math.abs(dx) > 30) e.vx += (Math.sign(dx) * sp - e.vx) * 0.15; else e.vx *= 0.8;
        e.vy += GRAVITY * DT;
        const res = moveBox(e, m.plats, DT);
        if (res.ground && dy < -120 && Math.abs(dx) < 260 && m.rand() < 0.03) e.vy = -880;
        if (res.hitWall && res.ground) e.vy = -700;
      }
      const reach = 30 * e.size + tgt.w / 2;
      if (Math.abs(tgt.x - e.x) < reach && Math.abs((tgt.y - tgt.h / 2) - (e.y - e.h / 2)) < 50 * e.size + 20 && e.atkT <= 0) {
        e.atkT = 0.95;
        if (e.decoy) { explode(m, { ...e, kb: e.kb }, e.x, e.y - e.h / 2, 90); e.dead = true; return; }
        strikeTarget(m, e, tgt, { dirx: e.face, diry: -0.45, melee: true });
        m.ev({ t: 'swing', f: e, fx: e.fx });
      }
    } else if (!e.fly) { e.vy += GRAVITY * DT; moveBox(e, m.plats, DT); }
    if (e.y > m.arena.fallY) e.dead = true;
  },

  // A mine on the ground that explodes when a foe steps near it.
  trap(m, e) {
    e.arm -= DT;
    e.life -= DT;
    if (e.life <= 0) { e.dead = true; return; }
    if (e.arm > 0) return;
    for (const o of targetsOf(m, e)) {
      if (Math.abs(o.x - e.x) < e.r * 0.6 + o.w / 2 && o.y > e.y - 60 && o.y - o.h < e.y) {
        e.dead = true;
        explode(m, e, e.x, e.y - 20, e.r);
        return;
      }
    }
  },
};

// So knockOut is reachable by name for minion explosions in the future.
export { knockOut };
