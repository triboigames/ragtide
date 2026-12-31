// The computer players. Each one presses the same keys a person would
// (left, right, jump, atk, a1-a4, ult, nerve, awaken), decided from what it
// can see in the match, so it plays by exactly the same rules. Four levels:
// 0 Easy, 1 Normal, 2 Hard, 3 Expert. No page code.
import { moveFor, moveRange } from './moves.js';
import { crownBurst } from './sim.js';

export const AI_LEVELS = ['Easy', 'Normal', 'Hard', 'Expert'];

// How each level plays: how quickly it reacts (seconds), how often it uses
// moves (chance per decision), how well it dodges, and its aim.
const LEVEL = [
  { react: 0.6, cast: 0.15, dodge: 0.02, attack: 0.4, nerve: 0.05 },
  { react: 0.38, cast: 0.3, dodge: 0.12, attack: 0.6, nerve: 0.25 },
  { react: 0.22, cast: 0.5, dodge: 0.35, attack: 0.8, nerve: 0.5 },
  { react: 0.12, cast: 0.7, dodge: 0.6, attack: 0.95, nerve: 0.8 },
];

// Works out which keys computer fighter f holds this frame.
export function think(m, f) {
  if (f.hp <= 0) return {};
  const L = LEVEL[Math.max(0, Math.min(3, f.cpu ?? 1))];
  const s = f.aiState || (f.aiState = { t: 0, keys: {}, press: {}, want: 0, jumpT: 0, plan: null, fruitR: null });
  s.t -= 1 / 60;
  s.jumpT -= 1 / 60;
  const out = { ...s.keys };
  // A "press" only lasts one frame, then the key is let go so it can be pressed again.
  for (const k in s.press) { if (s.press[k] > 0) { out[k] = true; s.press[k]--; } else out[k] = false; }

  const tgt = pickTarget(m, f, s);
  if (!tgt) { s.keys = {}; return {}; }
  const dx = tgt.x - f.x, dy = tgt.y - f.y;
  const adx = Math.abs(dx);

  // Getting back onto the arena matters more than anything else.
  const below = m.floor(f.x, f.y - 5);
  const offStage = below >= 900 || (m.lavaY !== null && below > m.lavaY - 10);
  if (offStage && f.rag <= 0) {
    const home = safeSpot(m, f);
    out.left = home < f.x - 20; out.right = home > f.x + 20;
    if (f.vy > -100 && s.jumpT <= 0) { s.press.jump = 1; s.jumpT = 0.3; }
    out.jump = true;
    s.keys = { left: out.left, right: out.right };
    return out;
  }

  // Jump out of the way of shots heading this way.
  if (m.rand() < L.dodge * 0.25) {
    for (const e of m.ents) {
      if (e.type !== 'proj' || e.team === f.team) continue;
      const ex = f.x - e.x;
      if (Math.abs(ex) < 260 && Math.sign(e.vx) === Math.sign(ex) && Math.abs(e.y - (f.y - f.h / 2)) < 80 && f.ground) { s.press.jump = 1; break; }
    }
  }

  if (s.t > 0) return out;
  s.t = L.react * (0.6 + m.rand() * 0.8);

  // Decide on a move to use, if one is ready and the foe is in its reach.
  let castSlot = -1;
  if (m.rand() < L.cast) {
    const order = [4, 3, 2, 1, 0].sort(() => m.rand() - 0.5);
    for (const sl of order) {
      if (f.cds[sl] > 0) continue;
      const mv = moveFor(f, sl);
      if (f.en < mv.cost) continue;
      const r = moveRange(mv);
      if (mv.k === 'form' && f.form) continue;
      if (mv.k === 'buff' && f.buffs.length && m.rand() < 0.7) continue;
      if (mv.k === 'counter' && adx > 160) continue;
      if (r === Infinity || (adx < r * 0.9 && Math.abs(dy) < Math.max(120, r * 0.5))) { castSlot = sl; break; }
    }
  }

  // Where to stand: close for punching, or at the reach of a ranged move.
  const reach = f.style.reach * f.size + tgt.w / 2;
  let want = reach * 0.8;
  if (s.fruitR === null) s.fruitR = Math.min(500, Math.max(...f.fruit.moves.map(moveRange).filter(r => r < 2000)) * 0.55);
  if (f.en > 40 && f.cds.some(c => c <= 0) && m.rand() < 0.3) want = Math.max(want, s.fruitR);
  s.keys = {};
  if (adx > want + 20) s.keys[dx > 0 ? 'right' : 'left'] = true;
  else if (adx < want - 60 && want > 150) s.keys[dx > 0 ? 'left' : 'right'] = true;
  else if (Math.sign(dx) !== f.face) s.keys[dx > 0 ? 'right' : 'left'] = true;

  // Don't walk off the edge or into hazards.
  const ahead = f.x + (s.keys.right ? 60 : s.keys.left ? -60 : 0);
  const aheadFloor = m.floor(ahead, f.y - 5);
  if (f.ground && (aheadFloor >= 900 || aheadFloor - f.y > 260) && !(dy > 100 && aheadFloor < 900)) { s.keys.left = false; s.keys.right = false; }
  for (const h of m.hz) {
    if ((h.type === 'spikes' || h.type === 'quicksand') && ahead > h.x - 20 && ahead < h.x + h.w + 20 && f.ground && Math.abs(f.y - h.y) < 10) {
      if (f.vy >= 0 && s.jumpT <= 0) { s.press.jump = 1; s.jumpT = 0.6; }
    }
  }
  if (m.lavaY !== null && f.y > m.lavaY - 80 && s.jumpT <= 0) { s.press.jump = 1; s.jumpT = 0.4; }

  // Climb up to a foe above, drop down to one below.
  if (dy < -110 && adx < 320 && s.jumpT <= 0 && m.rand() < 0.7) { s.press.jump = 1; s.jumpT = 0.55; s.keys.jump = true; }
  else if (dy > 110 && f.ground && f.plat?.type === 'thru' && adx < 300 && m.rand() < 0.5) { s.keys.down = true; s.press.jump = 1; }
  if (!f.ground && f.vy > 0 && dy < -60) s.keys.jump = true;

  // Attack.
  if (castSlot >= 0) {
    const key = ['a1', 'a2', 'a3', 'a4', 'ult'][castSlot];
    if (Math.sign(dx) !== f.face) s.keys[dx > 0 ? 'right' : 'left'] = true;
    if (dy < -140 && m.rand() < 0.5) s.keys.up = true;
    s.press[key] = 1;
  } else if (adx < reach + 24 && Math.abs(dy) < 80 && m.rand() < L.attack) {
    if (dy < -50 && m.rand() < 0.5) s.keys.up = true;
    s.press.atk = 1;
  } else if (!f.ground && adx < 60 && dy > 40 && dy < 200 && m.rand() < 0.4) {
    s.keys.down = true; s.press.atk = 1;
  }

  // Guard when a foe is winding up close by (Hard and up).
  if ((f.cpu ?? 1) >= 2 && adx < 110 && tgt.atkT > 0 && f.ground && m.rand() < L.dodge * 0.4 && castSlot < 0) { s.keys = { down: true }; }

  // Nerve, Crown and awakening.
  if (!f.nerveOn && f.en > 65 && adx < 400 && m.rand() < L.nerve * 0.5) s.press.nerve = 1;
  else if (f.nerveOn && (f.en < 22 || adx > 700)) s.press.nerve = 1;
  if (f.hasCrown && f.crownCd <= 0 && f.en > 55 && adx < 260 && m.rand() < L.nerve * 0.25) crownBurst(m, f);
  if (f.aw >= 100 && f.awake <= 0 && m.rand() < 0.6) s.press.awaken = 1;

  for (const k in s.keys) out[k] = s.keys[k];
  for (const k in s.press) if (s.press[k] > 0) { out[k] = true; }
  // Pressing needs the key let go first: if it was held last frame, skip a frame.
  for (const k of ['atk', 'a1', 'a2', 'a3', 'a4', 'ult', 'nerve', 'awaken', 'jump']) if (s.press[k] > 0 && f.prev[k]) out[k] = false;
  return out;
}

// The foe this computer player goes after: usually the nearest, but it
// keeps the same one for a while instead of switching every frame.
function pickTarget(m, f, s) {
  if (s.target && s.target.hp > 0 && m.rand() > 0.01) return s.target;
  s.target = m.nearestFoe(f);
  return s.target;
}

// The x of the middle of the nearest safe platform, for getting back on.
function safeSpot(m, f) {
  let best = 800, bd = Infinity;
  for (const p of m.plats) {
    if (p.temp || (m.lavaY !== null && p.y > m.lavaY - 20)) continue;
    const cx = p.x + p.w / 2;
    const d = Math.abs(cx - f.x) + Math.max(0, f.y - p.y) * 0.2;
    if (d < bd) { bd = d; best = cx; }
  }
  return best;
}
