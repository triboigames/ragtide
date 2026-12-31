// The floppy bodies: every fighter is a little ragdoll of 11 joints joined by
// sticks. While a fighter is in control, each joint is pulled towards a pose
// (standing, running, punching...) but keeps some of its own swing, so arms
// and legs flop a bit. When a big hit sends them flying, the pull is turned
// off and the joints fall, tumble and bounce on their own: that's the ragdoll.
// Also: the collision helpers for boxes and platforms. No page code here.

// Joint numbers.
export const J = { head: 0, neck: 1, pelvis: 2, elbowL: 3, handL: 4, elbowR: 5, handR: 6, kneeL: 7, footL: 8, kneeR: 9, footR: 10 };

// Which joints are joined, and how long each stick is (at size 1).
const STICKS = [
  [0, 1, 16], [1, 2, 34],
  [1, 3, 19], [3, 4, 19], [1, 5, 19], [5, 6, 19],
  [2, 7, 23], [7, 8, 23], [2, 9, 23], [9, 10, 23],
];

// How heavy each joint is: the body's middle is heavy and the hands and feet
// are light, so a hit swings the arms and legs more than the chest.
const MASS = [1.6, 2.2, 3, 0.8, 0.5, 0.8, 0.5, 1.2, 0.7, 1.2, 0.7];
const INV = MASS.map(m => 1 / m);

// Joints that must stay at least this far apart (at size 1), like bones and
// muscles would keep them: elbows and knees can't fold flat, and the head
// can't sink into the hips.
const APART = [[1, 4, 14], [1, 6, 14], [2, 8, 18], [2, 10, 18], [0, 2, 42], [0, 4, 10], [0, 6, 10], [7, 9, 6], [8, 10, 4]];

// How much a sliding joint keeps of its sideways speed on the ground.
const GRIP = 0.6;

// The standing pose: each joint's place from the pelvis (x forward, y down).
const STAND = [[2, -52], [0, -34], [0, 0], [-7, -20], [-5, -4], [8, -20], [12, -5], [-5, 22], [-8, 44], [7, 22], [9, 44]];

// Height from the feet to the pelvis at size 1.
export const LEG = 44;

export class Ragdoll {
  // Makes a ragdoll standing with its feet at (x, y).
  constructor(x, y, size) {
    this.size = size;
    this.p = STAND.map(([ox, oy]) => ({ x: x + ox * size, y: y - LEG * size + oy * size, px: 0, py: 0 }));
    for (const q of this.p) { q.px = q.x; q.py = q.y; }
    this.sticks = STICKS.map(([a, b, l]) => [a, b, l * size]);
    this.apart = APART.map(([a, b, l]) => [a, b, l * size]);
    this.spin = 0;
  }

  // Changes the ragdoll's size (growing, shrinking, beast forms).
  resize(size) {
    if (Math.abs(size - this.size) < 0.001) return;
    this.size = size;
    this.sticks = STICKS.map(([a, b, l]) => [a, b, l * size]);
    this.apart = APART.map(([a, b, l]) => [a, b, l * size]);
  }

  // Moves every joint by (dx, dy), keeping their speeds.
  shift(dx, dy) {
    for (const q of this.p) { q.x += dx; q.y += dy; q.px += dx; q.py += dy; }
  }

  // A hit that doesn't send the fighter flying still jolts the body: the head
  // and chest snap back the way the hit pushed, and the arms flail. (vx, vy)
  // is the knockback speed per second.
  flinch(vx, vy) {
    const dt = 1 / 60;
    const push = [[J.head, 1], [J.neck, 0.7], [J.elbowL, 0.6], [J.handL, 1.1], [J.elbowR, 0.6], [J.handR, 1.1]];
    for (const [i, k] of push) {
      const q = this.p[i];
      q.px -= vx * dt * k * 0.6;
      q.py -= vy * dt * k * 0.4;
    }
  }

  // One frame of the ragdoll in control: the pelvis is fixed to (x, y) and
  // the other joints swing towards the pose. pose is a list of [x, y] from
  // the pelvis, facing right; face is 1 or -1.
  animate(x, y, pose, face, stiff = 0.34) {
    const s = this.size;
    const pel = this.p[J.pelvis];
    pel.px = pel.x; pel.py = pel.y; pel.x = x; pel.y = y;
    for (let i = 0; i < this.p.length; i++) {
      if (i === J.pelvis) continue;
      const q = this.p[i];
      const tx = x + pose[i][0] * s * face, ty = y + pose[i][1] * s;
      const vx = (q.x - q.px) * 0.55, vy = (q.y - q.py) * 0.55;
      q.px = q.x; q.py = q.y;
      const k = i <= 1 ? stiff + 0.3 : stiff;
      q.x += vx + (tx - q.x) * k;
      q.y += vy + (ty - q.y) * k;
    }
    this.solve(2, J.pelvis);
  }

  // Throws the ragdoll with speed (vx, vy) per second: every joint gets the
  // speed, plus a random twist so no two falls look the same.
  launch(vx, vy, rand) {
    const dt = 1 / 60;
    this.spin = (rand() - 0.5) * 0.6;
    for (let i = 0; i < this.p.length; i++) {
      const q = this.p[i];
      const wob = i === J.head ? 1.35 : i === J.pelvis ? 0.9 : 1 + (rand() - 0.5) * 0.5;
      q.px = q.x - vx * dt * wob - (rand() - 0.5) * 3;
      q.py = q.y - vy * dt * wob - (rand() - 0.5) * 3;
    }
  }

  // One frame of free ragdoll: gravity, sticks, and bumping into platforms.
  // bounce is how much it bounces off the ground (0 to 1).
  fall(grav, plats, bounce = 0.35, dt = 1 / 60) {
    const g = grav * dt * dt;
    for (let i = 0; i < this.p.length; i++) {
      const q = this.p[i];
      let vx = (q.x - q.px) * 0.992, vy = (q.y - q.py) * 0.992;
      if (i === J.head) vx += this.spin;
      q.px = q.x; q.py = q.y;
      q.x += vx; q.y += vy + g;
    }
    this.spin *= 0.98;
    for (let n = 0; n < 4; n++) {
      this.solve(1, -1);
      this.keepApart();
      for (const q of this.p) collidePoint(q, plats, bounce);
    }
  }

  // Keeps every stick at its length (it == how many passes, pin == a joint that doesn't move).
  solve(it, pin) {
    for (let n = 0; n < it; n++) {
      for (const [a, b, len] of this.sticks) {
        const A = this.p[a], B = this.p[b];
        const dx = B.x - A.x, dy = B.y - A.y;
        const d = Math.hypot(dx, dy) || 0.001;
        const diff = (d - len) / d;
        if (a === pin) { B.x -= dx * diff; B.y -= dy * diff; }
        else if (b === pin) { A.x += dx * diff; A.y += dy * diff; }
        else {
          // The lighter joint moves more than the heavier one.
          const wa = INV[a] / (INV[a] + INV[b]), wb = 1 - wa;
          A.x += dx * diff * wa; A.y += dy * diff * wa; B.x -= dx * diff * wb; B.y -= dy * diff * wb;
        }
      }
    }
  }

  // Pushes apart joints that came too close (see APART), so limbs bend like
  // real ones instead of folding flat.
  keepApart() {
    for (const [a, b, len] of this.apart) {
      const A = this.p[a], B = this.p[b];
      const dx = B.x - A.x, dy = B.y - A.y;
      const d = Math.hypot(dx, dy) || 0.001;
      if (d >= len) continue;
      const diff = (d - len) / d;
      const wa = INV[a] / (INV[a] + INV[b]), wb = 1 - wa;
      A.x += dx * diff * wa; A.y += dy * diff * wa; B.x -= dx * diff * wb; B.y -= dy * diff * wb;
    }
  }

  // How fast the pelvis is moving, per frame.
  speed() {
    const q = this.p[J.pelvis];
    return Math.hypot(q.x - q.px, q.y - q.py);
  }

  // The lowest point of the ragdoll (for standing back up).
  lowest() {
    let y = -1e9;
    for (const q of this.p) y = Math.max(y, q.y);
    return y;
  }
}

// Pushes one joint out of any platform it sank into, losing some speed.
function collidePoint(q, plats, bounce) {
  for (const pl of plats) {
    if (q.x < pl.x || q.x > pl.x + pl.w) continue;
    if (pl.type === 'thru') {
      if (q.py <= pl.y + 1 && q.y > pl.y && q.y < pl.y + 30) {
        const vy = q.y - q.py, vx = q.x - q.px;
        q.y = pl.y; q.py = pl.y + vy * bounce; q.px = q.x - vx * GRIP;
      }
      continue;
    }
    if (q.y < pl.y || q.y > pl.y + pl.h) continue;
    const vx = q.x - q.px, vy = q.y - q.py;
    const up = q.y - pl.y, down = pl.y + pl.h - q.y, left = q.x - pl.x, right = pl.x + pl.w - q.x;
    const m = Math.min(up, down, left, right);
    if (m === up) { q.y = pl.y; q.py = pl.y + vy * bounce; q.px = q.x - vx * GRIP; }
    else if (m === down) { q.y = pl.y + pl.h; q.py = q.y + vy * bounce; }
    else if (m === left) { q.x = pl.x; q.px = q.x + vx * bounce; }
    else { q.x = pl.x + pl.w; q.px = q.x + vx * bounce; }
  }
}

// Moves a box (feet at x, y; width w, height h) by its speed for one frame,
// stopping it on platforms. Returns {ground, plat, hitWall, hitHead}.
// drop: true lets it fall through 'thru' platforms.
export function moveBox(b, plats, dt, drop = false) {
  const res = { ground: false, plat: null, hitWall: 0, hitHead: false };
  const hw = b.w / 2;
  // Sideways first, against solid platforms.
  b.x += b.vx * dt;
  for (const pl of plats) {
    if (pl.type !== 'solid') continue;
    if (b.y <= pl.y + 1 || b.y - b.h >= pl.y + pl.h) continue;
    if (b.x + hw > pl.x && b.x - hw < pl.x + pl.w) {
      if (b.vx > 0 || b.x < pl.x + pl.w / 2) { b.x = pl.x - hw; res.hitWall = 1; }
      else { b.x = pl.x + pl.w + hw; res.hitWall = -1; }
    }
  }
  // Then up and down.
  const oldY = b.y;
  b.y += b.vy * dt;
  for (const pl of plats) {
    if (b.x + hw <= pl.x || b.x - hw >= pl.x + pl.w) continue;
    if (b.vy >= 0 && oldY <= pl.y + 2 && b.y >= pl.y) {
      if (pl.type === 'thru' && drop) continue;
      b.y = pl.y; b.vy = 0; res.ground = true; res.plat = pl;
    } else if (pl.type === 'solid' && b.vy < 0 && oldY - b.h >= pl.y + pl.h - 2 && b.y - b.h < pl.y + pl.h) {
      b.y = pl.y + pl.h + b.h; b.vy = 0; res.hitHead = true;
    } else if (pl.type === 'solid' && b.y > pl.y && b.y - b.h < pl.y + pl.h && oldY > pl.y + 2) {
      // Stuck inside (a platform moved into it): pop out on top.
      if (b.y - pl.y < 30) { b.y = pl.y; b.vy = Math.min(0, b.vy); res.ground = true; res.plat = pl; }
    }
  }
  return res;
}

// The top of the first platform at or below (x, y), or null.
export function floorBelow(plats, x, y) {
  let best = null;
  for (const pl of plats) {
    if (x < pl.x || x > pl.x + pl.w || pl.y < y - 4) continue;
    if (best === null || pl.y < best) best = pl.y;
  }
  return best;
}

// Distance from point (px, py) to the segment (ax, ay)-(bx, by).
export function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

// True if a circle (cx, cy, r) touches a fighter-style box (feet x, y, w, h).
export function circleBox(cx, cy, r, x, y, w, h) {
  const nx = Math.max(x - w / 2, Math.min(cx, x + w / 2));
  const ny = Math.max(y - h, Math.min(cy, y));
  return (cx - nx) ** 2 + (cy - ny) ** 2 <= r * r;
}

// ── Poses ──────────────────────────────────────────────────────────────
// Each pose is a list of 11 [x, y] joint places from the pelvis, facing right.

// Mixes two poses (t from 0 to 1).
function mix(a, b, t) { return a.map((p, i) => [p[0] + (b[i][0] - p[0]) * t, p[1] + (b[i][1] - p[1]) * t]); }

// Returns the pose for a fighter right now. f is the fighter (sim.js), t the match time.
export function poseFor(f, t) {
  const P = STAND.map(p => [p[0], p[1]]);
  const st = f.anim;
  const k = f.animT;
  if (st === 'idle') {
    const b = Math.sin(t * 3 + f.i) * 1.5;
    for (const i of [0, 1, 3, 4, 5, 6]) P[i][1] += b;
    if (f.guard) { P[3] = [10, -26]; P[4] = [18, -38]; P[5] = [14, -24]; P[6] = [20, -40]; }
    return P;
  }
  if (st === 'run') {
    const c = t * 14 * Math.min(1.6, f.runSpd);
    const s = Math.sin(c), s2 = Math.sin(c + Math.PI);
    P[0][0] = 7; P[1][0] = 5;
    P[7] = [s * 14 + 2, 18 - Math.max(0, s) * 6]; P[8] = [s * 22, 42 - Math.max(0, s) * 12];
    P[9] = [s2 * 14 + 2, 18 - Math.max(0, s2) * 6]; P[10] = [s2 * 22, 42 - Math.max(0, s2) * 12];
    P[3] = [s2 * 10, -20]; P[4] = [s2 * 16 + 4, -8]; P[5] = [s * 10, -20]; P[6] = [s * 16 + 4, -8];
    return P;
  }
  if (st === 'jump') {
    const up = f.vy < 0;
    P[3] = [-14, up ? -38 : -30]; P[4] = [-20, up ? -54 : -42]; P[5] = [14, up ? -38 : -30]; P[6] = [22, up ? -54 : -42];
    P[7] = [6, 12]; P[8] = [-4, 30]; P[9] = [12, 16]; P[10] = [14, 36];
    return P;
  }
  if (st === 'fall') {
    P[3] = [-16, -30]; P[4] = [-24, -40]; P[5] = [16, -30]; P[6] = [24, -40];
    P[7] = [-4, 20]; P[8] = [-10, 40]; P[9] = [8, 18]; P[10] = [12, 40];
    return P;
  }
  if (st === 'punch' || st === 'kick' || st === 'slash' || st === 'stab') {
    const e = Math.sin(Math.min(1, k * 2.2) * Math.PI);
    const reach = f.animReach || 50;
    const alt = (f.combo % 2) === 1;
    if (st === 'kick') {
      const ang = (f.animAng || 0) * Math.PI / 180;
      const fx = Math.cos(ang) * reach * 0.9, fy = -Math.sin(ang) * reach * 0.9 + 10;
      P[0][0] -= 6 * e; P[1][0] -= 5 * e;
      const hi = alt ? 9 : 7, lo = alt ? 10 : 8;
      P[hi] = [fx * 0.5 * e + 4, fy * 0.5 * e + 18 * (1 - e)];
      P[lo] = [fx * e + 6 * (1 - e), fy * e + 42 * (1 - e)];
      P[3] = [-12, -28]; P[4] = [-18, -36]; P[5] = [6, -28]; P[6] = [14, -34];
    } else if (st === 'slash') {
      const sw = -1.6 + Math.min(1, k * 2.2) * 3;
      const ax = Math.cos(sw) * reach * 0.7, ay = Math.sin(sw) * reach * 0.6 - 28;
      P[5] = [ax * 0.5 + 6, ay * 0.5 - 14]; P[6] = [ax + 8, ay];
      P[3] = [ax * 0.4, ay * 0.4 - 14]; P[4] = [ax * 0.8 + 4, ay * 0.9 + 4];
      P[0][0] += 6 * e; P[1][0] += 4 * e;
      P[7] = [10, 20]; P[8] = [18, 44]; P[9] = [-6, 22]; P[10] = [-14, 44];
    } else {
      const ex = 8 + reach * 0.45 * e, hx = 10 + reach * 0.95 * e;
      if (alt) { P[3] = [ex, -26]; P[4] = [hx, -28]; P[5] = [4, -20]; P[6] = [6, -30]; }
      else { P[5] = [ex, -26]; P[6] = [hx, -28]; P[3] = [-4, -20]; P[4] = [2, -30]; }
      P[0][0] += 8 * e; P[1][0] += 6 * e;
      P[7] = [10, 20]; P[8] = [16, 44]; P[9] = [-6, 22]; P[10] = [-12, 44];
    }
    return P;
  }
  if (st === 'uppercut') {
    const e = Math.min(1, k * 3);
    P[5] = [10, -30 - 10 * e]; P[6] = [14, -36 - 36 * e]; P[3] = [-6, -18]; P[4] = [-2, -28];
    P[0][0] += 4; P[7] = [6, 16]; P[8] = [8, 40]; P[9] = [-6, 22]; P[10] = [-10, 44];
    return P;
  }
  if (st === 'stomp') {
    P[3] = [-14, -40]; P[4] = [-12, -58]; P[5] = [14, -40]; P[6] = [12, -58];
    P[7] = [4, 24]; P[8] = [2, 48]; P[9] = [-4, 24]; P[10] = [-4, 48];
    return P;
  }
  if (st === 'cast') {
    const c = f.animCast;
    if (c === 'up') { P[3] = [-6, -44]; P[4] = [-4, -64]; P[5] = [6, -44]; P[6] = [8, -66]; }
    else if (c === 'down') { P[3] = [8, -10]; P[4] = [18, 6]; P[5] = [12, -10]; P[6] = [24, 6]; P[0][0] += 8; P[1][0] += 6; P[7] = [10, 14]; P[8] = [4, 36]; P[9] = [-8, 16]; P[10] = [-14, 38]; }
    else if (c === 'wide') { P[3] = [-20, -36]; P[4] = [-38, -46]; P[5] = [20, -36]; P[6] = [38, -46]; P[7] = [-10, 22]; P[8] = [-18, 44]; P[9] = [10, 22]; P[10] = [18, 44]; }
    else if (c === 'grab') { P[5] = [20, -28]; P[6] = [40, -30]; P[3] = [14, -28]; P[4] = [34, -32]; P[0][0] += 6; }
    else { P[5] = [18, -30]; P[6] = [36, -32]; P[3] = [14, -26]; P[4] = [32, -26]; P[0][0] += 5; P[7] = [10, 20]; P[8] = [18, 44]; P[9] = [-6, 22]; P[10] = [-14, 44]; }
    return P;
  }
  if (st === 'dash') {
    P[0] = [18, -46]; P[1] = [12, -30]; P[3] = [-10, -26]; P[4] = [-24, -20]; P[5] = [24, -30]; P[6] = [40, -32];
    P[7] = [-8, 18]; P[8] = [-24, 32]; P[9] = [6, 20]; P[10] = [-6, 38];
    return P;
  }
  if (st === 'ball') {
    P[0] = [4, -22]; P[1] = [2, -14]; P[3] = [8, -10]; P[4] = [10, 4]; P[5] = [-8, -10]; P[6] = [-4, 6];
    P[7] = [10, 2]; P[8] = [4, 12]; P[9] = [-10, 2]; P[10] = [-4, 12];
    return P;
  }
  if (st === 'hurt') {
    P[0] = [-10, -48]; P[1] = [-7, -32]; P[3] = [-18, -30]; P[4] = [-28, -40]; P[5] = [6, -30]; P[6] = [14, -42];
    return P;
  }
  if (st === 'getup') {
    const e = Math.min(1, k * 2.5);
    return mix([[10, -20], [6, -12], [12, -2], [20, 8], [-4, -4], [4, 8], [10, 4], [2, 14], [-8, 6], [-14, 14], [0, 0]].map((p, i) => i === 10 ? [-8, 14] : p), P, e);
  }
  if (st === 'win') {
    const b = Math.sin(t * 6) * 4;
    P[3] = [-12, -46 + b]; P[4] = [-14, -68 + b]; P[5] = [12, -46 - b]; P[6] = [14, -68 - b];
    return P;
  }
  if (st === 'spin') {
    const a = t * 30;
    P[3] = [Math.cos(a) * 18, -28]; P[4] = [Math.cos(a) * 36, -30]; P[5] = [-Math.cos(a) * 18, -28]; P[6] = [-Math.cos(a) * 36, -30];
    return P;
  }
  return P;
}
