// Drawing fighters, Wildfruits and minions on a canvas. Everything is drawn
// by code: bold outlines, big anime-style eyes, flat colours. Used by the
// fight (render.js) and by the menus (ui.js) for portraits and fruit icons.
import { J } from './physics.js';

const INK = '#1a1420';

// Colour and look for every move effect: two colours and a shape.
export const FX = {
  fire: ['#ff5a1f', '#ffd23a', 'orb'], ice: ['#7fdcff', '#ffffff', 'shard'], bolt: ['#fff04a', '#5a6cff', 'bolt'],
  sand: ['#e2b45a', '#fff0c0', 'orb'], magma: ['#ff3a12', '#3a1a12', 'orb'], light: ['#fff6b0', '#ffffff', 'orb'],
  dark: ['#3a1a5a', '#a05aff', 'void'], gas: ['#7ad13a', '#d0ff9a', 'blob'], wind: ['#d0fff0', '#53c9a3', 'crescent'],
  water: ['#2f8bff', '#c9f0ff', 'bubble'], mud: ['#6b4a2a', '#a07a4a', 'blob'], snow: ['#ffffff', '#a9d8ff', 'orb'],
  smoke: ['#6b6b6b', '#c9c9c9', 'blob'], rock: ['#8a7a6a', '#5a4a3a', 'rock'], star: ['#7ad7ff', '#ffffff', 'star'],
  spring: ['#ff6fa8', '#ffd1e6', 'orb'], clay: ['#c9774a', '#e8a77a', 'rock'], metal: ['#c0c6cf', '#5a6270', 'shard'],
  fizz: ['#ff3a5a', '#ffffff', 'bubble'], ink: ['#1a1a3a', '#3ad1ff', 'blob'], sound: ['#ff9a3a', '#ffe0a0', 'ring'],
  time: ['#d9b45a', '#fff2c0', 'ring'], glue: ['#f2f2d0', '#c9c96a', 'blob'], bounce: ['#ff8a1a', '#1a1aff', 'orb'],
  grow: ['#4ac9a8', '#ffcf4a', 'ring'], rift: ['#ff3af0', '#141414', 'crescent'], card: ['#ffffff', '#ff2a3a', 'card'],
  gold: ['#ffd24a', '#b8860b', 'coin'], chain: ['#9a9aaa', '#5a5a6a', 'shard'], jelly: ['#3aff9a', '#b0ffd8', 'blob'],
  paper: ['#fffaf0', '#e05a5a', 'card'], puff: ['#ffd0f0', '#ff7ad0', 'bubble'], vine: ['#3a8a2a', '#c93a6a', 'shard'],
  shimmer: ['#ffe0a0', '#a0e0ff', 'star'], spike: ['#ff5ad0', '#4a1a6a', 'shard'], jet: ['#d0d8e0', '#ff6a1a', 'orb'],
  wisp: ['#ffb34a', '#fff2a0', 'orb'], cannon: ['#2a2a2a', '#ffb000', 'orb'], glass: ['#c0f0ff', '#ffffff', 'shard'],
  honey: ['#ffb000', '#ffe07a', 'blob'], shot: ['#ffe07a', '#ffffff', 'orb'], steel: ['#5a6aff', '#c9d0ff', 'crescent'],
  feather: ['#f2e2c0', '#8a5a2a', 'shard'], claw: ['#ffffff', '#ff9a3a', 'crescent'], slash: ['#ffffff', '#b0ffb0', 'crescent'],
  moon: ['#f0f0ff', '#b0a0ff', 'crescent'], poison: ['#a03aff', '#7aff3a', 'blob'], stone: ['#9a9a8a', '#d0d0c0', 'ring'],
  bite: ['#ffffff', '#c93a3a', 'crescent'], tentacle: ['#c94a8a', '#ffb0d0', 'blob'], shell: ['#3a7a3a', '#c9b86a', 'ring'],
  roar: ['#ffcf3a', '#ff6a1a', 'ring'], punch: ['#ffffff', '#ffe07a', 'ring'], bump: ['#ffffff', '#c9c9c9', 'ring'],
  crown: ['#1a0a0a', '#ff3a3a', 'bolt'], keen: ['#5ae0ff', '#ffffff', 'ring'], heal: ['#7aff9a', '#ffffff', 'orb'],
};

// The colours of an effect (defaults to white).
export function fxColors(fx) { return FX[fx] || FX.punch; }

// Mixes two hex colours (t from 0 to 1).
export function mixColor(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const r = Math.round(((pa >> 16) & 255) * (1 - t) + ((pb >> 16) & 255) * t);
  const g = Math.round(((pa >> 8) & 255) * (1 - t) + ((pb >> 8) & 255) * t);
  const bl = Math.round((pa & 255) * (1 - t) + (pb & 255) * t);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1);
}

// Draws a thick limb with an outline.
function limb(ctx, a, b, w, color) {
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK; ctx.lineWidth = w + 4;
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = w;
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
}

// Draws an arm or leg of two parts, with a hand or foot at the end.
function twoPart(ctx, a, b, c, w, col1, col2, endCol, endR) {
  limb(ctx, a, b, w, col1);
  limb(ctx, b, c, w * 0.9, col2);
  ctx.fillStyle = endCol; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(c.x, c.y, endR, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
}

// Draws a whole fighter from its ragdoll joints. opts: {face, size, look,
// awake (colour or null), steel, keen, ko, hurt, form (beast look), alpha,
// tint, frozen, t (time, for wobbles)}.
export function drawFighter(ctx, p, o) {
  const L = o.look;
  const s = o.size;
  const face = o.face;
  let skin = L.skin;
  if (o.form) skin = mixColor(skin, o.formColor || '#888888', 0.45);
  if (o.tint) skin = mixColor(skin, o.tint, 0.35);
  const shirt = o.tint ? mixColor(L.shirt, o.tint, 0.3) : L.shirt;
  const pants = o.tint ? mixColor(L.pants, o.tint, 0.3) : L.pants;
  const armCol = o.steel ? '#2b2f45' : shirt;
  const handCol = o.steel ? '#3a3f5a' : skin;
  ctx.save();
  ctx.globalAlpha = o.alpha ?? 1;

  // Auras: awakening, Nerve, and cosmetic glows.
  if (o.awake || o.aura) {
    const c = o.awake || o.aura;
    const pel = p[J.pelvis];
    const g = ctx.createRadialGradient(pel.x, pel.y - 20 * s, 10 * s, pel.x, pel.y - 20 * s, (o.awake ? 85 : 60) * s);
    g.addColorStop(0, c + (o.awake ? 'aa' : '55'));
    g.addColorStop(1, c + '00');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(pel.x, pel.y - 20 * s, (o.awake ? 85 : 60) * s, 0, Math.PI * 2); ctx.fill();
  }

  const back = face > 0 ? [J.elbowL, J.handL, J.kneeL, J.footL] : [J.elbowR, J.handR, J.kneeR, J.footR];
  const front = face > 0 ? [J.elbowR, J.handR, J.kneeR, J.footR] : [J.elbowL, J.handL, J.kneeL, J.footL];

  formBehind(ctx, p, o, s, face);

  // Back arm and leg (a little darker).
  twoPart(ctx, p[J.neck], p[back[0]], p[back[1]], 8 * s, mixColor(armCol, '#000000', 0.2), mixColor(armCol, '#000000', 0.2), mixColor(handCol, '#000000', 0.15), 5 * s);
  twoPart(ctx, p[J.pelvis], p[back[2]], p[back[3]], 10 * s, mixColor(pants, '#000000', 0.2), mixColor(pants, '#000000', 0.2), '#2a1a10', 5.5 * s);

  // A long coat behind the body.
  if (L.coat) {
    const n = p[J.neck], pl = p[J.pelvis];
    ctx.fillStyle = L.coat; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(n.x - 9 * s, n.y); ctx.lineTo(n.x + 9 * s, n.y);
    ctx.lineTo(pl.x + 12 * s - face * 4 * s, pl.y + 22 * s); ctx.lineTo(pl.x - 12 * s - face * 10 * s, pl.y + 26 * s);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }

  // Body.
  limb(ctx, p[J.neck], p[J.pelvis], 15 * s, shirt);
  // Belt.
  const pl = p[J.pelvis], nk = p[J.neck];
  const bx = pl.x + (nk.x - pl.x) * 0.12, by = pl.y + (nk.y - pl.y) * 0.12;
  ctx.fillStyle = '#3a2a1a'; ctx.beginPath(); ctx.arc(bx, by, 7.5 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e8c04a'; ctx.fillRect(bx - 2.5 * s, by - 2.5 * s, 5 * s, 5 * s);
  if (L.scarf) {
    ctx.strokeStyle = L.scarf; ctx.lineWidth = 6 * s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(nk.x - 6 * s, nk.y + 2 * s); ctx.lineTo(nk.x + 6 * s, nk.y + 2 * s); ctx.stroke();
    const wave = Math.sin((o.t || 0) * 8) * 4 * s;
    ctx.lineWidth = 4 * s;
    ctx.beginPath(); ctx.moveTo(nk.x - face * 4 * s, nk.y + 2 * s); ctx.quadraticCurveTo(nk.x - face * 14 * s, nk.y + 6 * s + wave, nk.x - face * 22 * s, nk.y + 2 * s - wave); ctx.stroke();
  }

  // Front leg and arm.
  twoPart(ctx, p[J.pelvis], p[front[2]], p[front[3]], 10 * s, pants, pants, '#3a2a1a', 5.5 * s);
  formMiddle(ctx, p, o, s, face);
  drawHead(ctx, p[J.head], p[J.neck], o, s, face, skin);
  twoPart(ctx, p[J.neck], p[front[0]], p[front[1]], 8 * s, armCol, armCol, handCol, 5.5 * s);
  if (o.steel) {
    // Steel Nerve: a dark shine on the arms.
    ctx.strokeStyle = '#8a9aff'; ctx.lineWidth = 1.5 * s;
    ctx.beginPath(); ctx.moveTo(p[front[0]].x, p[front[0]].y - 3 * s); ctx.lineTo(p[front[1]].x, p[front[1]].y - 3 * s); ctx.stroke();
  }
  formFront(ctx, p, o, s, face, front);

  if (o.frozen) {
    const hd = p[J.head], ft = p[J.footL];
    ctx.fillStyle = 'rgba(160,230,255,0.45)'; ctx.strokeStyle = '#e0faff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(Math.min(hd.x, ft.x) - 26 * s, hd.y - 22 * s, 52 * s, ft.y - hd.y + 30 * s, 6); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

// Draws the head: face, eyes, hair and hat.
function drawHead(ctx, h, n, o, s, face, skin) {
  const L = o.look;
  const r = 15 * s;
  const ang = Math.atan2(h.y - n.y, h.x - n.x) + Math.PI / 2;
  ctx.save();
  ctx.translate(h.x, h.y);
  ctx.rotate(ang * 0.6);
  ctx.scale(face, 1);
  // Hair behind the head.
  ctx.fillStyle = L.hair; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  if (L.hairStyle === 'long' || L.hairStyle === 'ponytail') {
    ctx.beginPath(); ctx.ellipse(-r * 0.5, r * 0.5, r * 0.7, r * 1.25, 0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (L.hairStyle === 'ponytail') { ctx.beginPath(); ctx.ellipse(-r * 1.3, r * 0.2, r * 0.45, r * 0.9, 0.9, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  }
  if (L.hairStyle === 'pigtails') for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(sx * r * 1.05, r * 0.3, r * 0.42, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  if (L.hairStyle === 'bun') { ctx.beginPath(); ctx.arc(-r * 0.4, -r * 1.05, r * 0.45, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  // Face.
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // Hair on top.
  ctx.fillStyle = L.hair;
  const hs = L.hairStyle;
  if (hs === 'spiky' || hs === 'messy') {
    ctx.beginPath(); ctx.moveTo(-r, -r * 0.1);
    const spikes = hs === 'spiky' ? [[-0.9, -1.4], [-0.5, -0.9], [-0.2, -1.6], [0.2, -1], [0.6, -1.5], [0.8, -0.7], [1.1, -0.4]] : [[-0.8, -1.2], [-0.3, -1.1], [0.1, -1.35], [0.5, -1.05], [0.95, -0.8], [1.05, -0.3]];
    for (const [x, y] of spikes) ctx.lineTo(x * r, y * r);
    ctx.lineTo(r * 0.9, -r * 0.2); ctx.quadraticCurveTo(0, -r * 0.6, -r, -r * 0.1); ctx.fill(); ctx.stroke();
  } else if (hs === 'mohawk') {
    ctx.beginPath(); ctx.moveTo(-r * 0.6, -r * 0.7); ctx.lineTo(-r * 0.3, -r * 1.6); ctx.lineTo(0, -r * 1.1); ctx.lineTo(r * 0.25, -r * 1.7); ctx.lineTo(r * 0.5, -r * 0.8); ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (hs !== 'bald') {
    ctx.beginPath(); ctx.arc(0, -r * 0.15, r * 1.02, Math.PI * 1.05, Math.PI * 1.98); ctx.quadraticCurveTo(r * 0.2, -r * 0.35, -r * 1.0, -r * 0.05); ctx.fill(); ctx.stroke();
    if (hs === 'bob' || hs === 'long') { ctx.beginPath(); ctx.ellipse(-r * 0.7, r * 0.1, r * 0.35, r * 0.65, 0.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    if (hs === 'curly') for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(-r * 0.8 + i * r * 0.4, -r * 0.75 - (i % 2) * r * 0.15, r * 0.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  }
  // Beard.
  if (L.beard) {
    ctx.fillStyle = L.beard;
    ctx.beginPath(); ctx.moveTo(-r * 0.4, r * 0.45); ctx.quadraticCurveTo(r * 0.3, r * 1.6, r * 0.95, r * 0.35); ctx.quadraticCurveTo(r * 0.3, r * 0.75, -r * 0.4, r * 0.45); ctx.fill(); ctx.stroke();
  }
  // Eyes: big and bright, or swirly when knocked out.
  const ex = r * 0.45, ey = -r * 0.05;
  if (o.ko || o.dizzy) {
    ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    for (const dx of [ex - r * 0.15, ex + r * 0.42]) {
      ctx.beginPath(); ctx.moveTo(dx - 4 * s, ey - 4 * s); ctx.lineTo(dx + 4 * s, ey + 4 * s); ctx.moveTo(dx + 4 * s, ey - 4 * s); ctx.lineTo(dx - 4 * s, ey + 4 * s); ctx.stroke();
    }
  } else {
    const eyeCol = o.keen ? '#5ae0ff' : o.awakeEyes ? '#ffe04a' : L.eyes;
    for (const [dx, w] of [[ex - r * 0.18, 1], [ex + r * 0.42, 0.8]]) {
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(dx, ey, 3.6 * s * w, 5.2 * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = eyeCol;
      ctx.beginPath(); ctx.ellipse(dx + 0.8 * s, ey + 0.6 * s, 2.4 * s * w, 3.8 * s, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(dx + 1 * s, ey + 1 * s, 1.3 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(dx - 0.2 * s, ey - 1.6 * s, 1.1 * s, 0, Math.PI * 2); ctx.fill();
    }
    if (o.keen) { ctx.strokeStyle = 'rgba(90,224,255,0.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(ex + r * 0.7, ey); ctx.lineTo(ex + r * 1.6, ey - 2); ctx.stroke(); }
    // Brows, angry when fighting hard.
    ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
    const angry = o.angry ? 2.5 * s : 0;
    ctx.beginPath(); ctx.moveTo(ex - r * 0.4, ey - 7 * s - angry * 0.3); ctx.lineTo(ex + r * 0.05, ey - 6.5 * s + angry); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ex + r * 0.25, ey - 6.5 * s + angry); ctx.lineTo(ex + r * 0.65, ey - 7 * s - angry * 0.3); ctx.stroke();
  }
  // Mouth.
  ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.beginPath();
  if (o.shout) { ctx.fillStyle = '#7a1a2a'; ctx.ellipse(r * 0.55, r * 0.5, 3.5 * s, 3 * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  else if (o.hurt || o.ko) { ctx.moveTo(r * 0.3, r * 0.6); ctx.quadraticCurveTo(r * 0.55, r * 0.35, r * 0.8, r * 0.6); ctx.stroke(); }
  else { ctx.moveTo(r * 0.3, r * 0.5); ctx.quadraticCurveTo(r * 0.55, r * 0.68, r * 0.8, r * 0.45); ctx.stroke(); }
  if (L.patch) { ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(ex + r * 0.42, ey, 4 * s, 5 * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.moveTo(-r, -r * 0.3); ctx.lineTo(r, -r * 0.1); ctx.stroke(); }
  if (L.scar) { ctx.strokeStyle = '#a03a3a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(ex - r * 0.35, ey - 8 * s); ctx.lineTo(ex - r * 0.05, ey + 8 * s); ctx.stroke(); }
  drawHat(ctx, L, r, s);
  formHead(ctx, o, r, s);
  ctx.restore();
}

// Draws a fighter's hat (the head is already moved, turned and facing right).
function drawHat(ctx, L, r, s) {
  const c = L.hatColor || '#3a2a1a';
  ctx.fillStyle = c; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  switch (L.hat) {
    case 'bandana':
      ctx.beginPath(); ctx.arc(0, -r * 0.2, r * 1.03, Math.PI * 1.08, Math.PI * 1.92); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-r * 0.95, -r * 0.4); ctx.lineTo(-r * 1.6, -r * 0.1); ctx.lineTo(-r * 1.45, -r * 0.6); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffffff'; for (const [x, y] of [[-0.3, -0.75], [0.3, -0.7]]) { ctx.beginPath(); ctx.arc(x * r, y * r, 1.6 * s, 0, Math.PI * 2); ctx.fill(); }
      break;
    case 'tricorn':
      ctx.beginPath(); ctx.moveTo(-r * 1.5, -r * 0.55); ctx.quadraticCurveTo(0, -r * 0.2, r * 1.5, -r * 0.55); ctx.lineTo(r * 0.8, -r * 1.05); ctx.quadraticCurveTo(0, -r * 1.9, -r * 0.8, -r * 1.05); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#e8c04a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-r * 1.35, -r * 0.55); ctx.quadraticCurveTo(0, -r * 0.3, r * 1.35, -r * 0.55); ctx.stroke();
      break;
    case 'captain':
      ctx.beginPath(); ctx.ellipse(0, -r * 0.75, r * 1.2, r * 0.32, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.roundRect(-r * 0.85, -r * 1.55, r * 1.7, r * 0.8, 4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e8c04a'; ctx.beginPath(); ctx.arc(0, -r * 1.15, 3 * s, 0, Math.PI * 2); ctx.fill();
      break;
    case 'beanie':
      ctx.beginPath(); ctx.arc(0, -r * 0.3, r * 1.0, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, -r * 1.35, 4 * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      break;
    case 'goggles':
      ctx.fillStyle = '#5a3a1a'; ctx.fillRect(-r, -r * 0.75, r * 2, r * 0.3);
      ctx.fillStyle = '#9ae0ff'; for (const x of [-0.1, 0.55]) { ctx.beginPath(); ctx.arc(x * r, -r * 0.6, 4.5 * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      break;
    case 'hood':
      ctx.beginPath(); ctx.arc(0, -r * 0.05, r * 1.18, Math.PI * 0.85, Math.PI * 2.05); ctx.lineTo(r * 0.7, r * 0.2); ctx.quadraticCurveTo(0, -r * 0.7, -r * 0.9, r * 0.6); ctx.closePath(); ctx.fill(); ctx.stroke();
      break;
    case 'wide':
      ctx.beginPath(); ctx.ellipse(0, -r * 0.7, r * 1.8, r * 0.35, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, -r * 1.05, r * 0.85, r * 0.55, 0, Math.PI, 0); ctx.fill(); ctx.stroke();
      break;
    case 'crown':
      ctx.fillStyle = '#ffd24a';
      ctx.beginPath(); ctx.moveTo(-r * 0.8, -r * 0.7); ctx.lineTo(-r * 0.9, -r * 1.6); ctx.lineTo(-r * 0.4, -r * 1.15); ctx.lineTo(0, -r * 1.75); ctx.lineTo(r * 0.4, -r * 1.15); ctx.lineTo(r * 0.9, -r * 1.6); ctx.lineTo(r * 0.8, -r * 0.7); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ff3a5a'; ctx.beginPath(); ctx.arc(0, -r * 1.0, 2.5 * s, 0, Math.PI * 2); ctx.fill();
      break;
    case 'horns':
      ctx.fillStyle = '#f2e8d0';
      for (const sx of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sx * r * 0.5, -r * 0.8); ctx.quadraticCurveTo(sx * r * 1.3, -r * 1.2, sx * r * 1.2, -r * 2); ctx.quadraticCurveTo(sx * r * 0.9, -r * 1.2, sx * r * 0.2, -r * 0.95); ctx.closePath(); ctx.fill(); ctx.stroke(); }
      break;
    case 'shell':
      ctx.fillStyle = '#ffb0c0'; ctx.beginPath(); ctx.moveTo(-r * 0.2, -r * 0.85); ctx.lineTo(r * 0.5, -r * 1.5); ctx.lineTo(r * 0.9, -r * 0.7); ctx.closePath(); ctx.fill(); ctx.stroke();
      break;
    case 'leaf':
      ctx.fillStyle = '#5ad13a'; ctx.beginPath(); ctx.ellipse(r * 0.2, -r * 1.15, r * 0.35, r * 0.75, 0.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      break;
    case 'mask':
      ctx.fillStyle = INK; ctx.beginPath(); ctx.roundRect(-r * 0.15, -r * 0.4, r * 1.1, r * 0.55, 5); ctx.fill();
      ctx.fillStyle = '#ffffff'; for (const x of [0.25, 0.75]) { ctx.beginPath(); ctx.ellipse(x * r, -r * 0.12, 2.5 * s, 2 * s, 0, 0, Math.PI * 2); ctx.fill(); }
      break;
    default: break;
  }
}

// ── Beast forms: extra body parts drawn behind, around and in front ────

// Parts drawn behind the body (wings, tails, shells, tentacles).
function formBehind(ctx, p, o, s, face) {
  const f = o.form;
  if (!f) return;
  const nk = p[J.neck], pl = p[J.pelvis];
  const t = o.t || 0;
  const c1 = o.formColor || '#888', c2 = o.formColor2 || '#ccc';
  ctx.strokeStyle = INK; ctx.lineWidth = 3;
  if (['hawk', 'bat', 'thunderbird', 'wyvern', 'griffin', 'beetle'].includes(f)) {
    const flap = Math.sin(t * 9) * 0.35;
    for (const side of [1, 0.75]) {
      ctx.fillStyle = side === 1 ? c1 : mixColor(c1, '#000000', 0.25);
      ctx.beginPath();
      ctx.moveTo(nk.x, nk.y + 4 * s);
      const wx = nk.x - face * 70 * s * side, wy = nk.y - 40 * s * side - flap * 40 * s;
      if (f === 'bat' || f === 'wyvern') {
        ctx.lineTo(wx, wy); ctx.lineTo(wx + face * 10 * s, wy + 30 * s); ctx.lineTo(wx + face * 25 * s, wy + 22 * s); ctx.lineTo(wx + face * 38 * s, wy + 44 * s);
      } else if (f === 'beetle') {
        ctx.ellipse(nk.x - face * 26 * s, nk.y + 10 * s, 14 * s, 34 * s, face * (0.8 + flap), 0, Math.PI * 2);
      } else {
        ctx.quadraticCurveTo(wx + face * 20 * s, wy - 10 * s, wx, wy); ctx.lineTo(wx + face * 14 * s, wy + 22 * s); ctx.lineTo(wx + face * 22 * s, wy + 16 * s); ctx.lineTo(wx + face * 30 * s, wy + 36 * s);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    if (f === 'thunderbird') { ctx.strokeStyle = '#fff04a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(nk.x - face * 20 * s, nk.y - 10 * s); ctx.lineTo(nk.x - face * 40 * s, nk.y - 30 * s); ctx.lineTo(nk.x - face * 34 * s, nk.y - 18 * s); ctx.lineTo(nk.x - face * 56 * s, nk.y - 40 * s); ctx.stroke(); }
  }
  if (['tiger', 'wyvern', 'shark', 'griffin', 'serpent', 'scorpion', 'behemoth'].includes(f)) {
    ctx.strokeStyle = INK; ctx.lineWidth = (f === 'serpent' ? 16 : 9) * s + 4; ctx.lineCap = 'round';
    const sw = Math.sin(t * 4) * 10 * s;
    const path = () => {
      ctx.beginPath(); ctx.moveTo(pl.x, pl.y);
      if (f === 'scorpion') { ctx.quadraticCurveTo(pl.x - face * 50 * s, pl.y + 10 * s, pl.x - face * 40 * s, pl.y - 50 * s); ctx.quadraticCurveTo(pl.x - face * 30 * s, pl.y - 90 * s, pl.x + face * 5 * s, pl.y - 80 * s + sw * 0.3); }
      else if (f === 'serpent') { ctx.quadraticCurveTo(pl.x - face * 40 * s, pl.y + 40 * s, pl.x - face * 70 * s, pl.y + 30 * s + sw); }
      else ctx.quadraticCurveTo(pl.x - face * 30 * s, pl.y + 10 * s, pl.x - face * 50 * s, pl.y - 10 * s + sw);
      ctx.stroke();
    };
    path(); ctx.strokeStyle = c1; ctx.lineWidth = (f === 'serpent' ? 16 : 9) * s; path();
    if (f === 'scorpion') { ctx.fillStyle = c2; ctx.beginPath(); ctx.arc(pl.x + face * 5 * s, pl.y - 80 * s + sw * 0.3, 6 * s, 0, Math.PI * 2); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.stroke(); }
  }
  if (f === 'turtle' || f === 'crab') {
    ctx.fillStyle = f === 'turtle' ? '#3a7a3a' : '#ff5a2a'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    const mx = (nk.x + pl.x) / 2 - face * 10 * s, my = (nk.y + pl.y) / 2;
    ctx.beginPath(); ctx.ellipse(mx, my, 20 * s, 26 * s, Math.atan2(pl.y - nk.y, pl.x - nk.x) - Math.PI / 2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = f === 'turtle' ? '#c9b86a' : '#ffd0a0'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(mx, my, 9 * s, 0, Math.PI * 2); ctx.stroke();
  }
  if (f === 'octo' || f === 'kraken') {
    ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const a = Math.sin(t * 5 + i * 1.7) * 16 * s;
      ctx.strokeStyle = INK; ctx.lineWidth = 9 * s + 3;
      ctx.beginPath(); ctx.moveTo(pl.x, pl.y); ctx.quadraticCurveTo(pl.x + (i - 1.5) * 18 * s + a, pl.y + 26 * s, pl.x + (i - 1.5) * 30 * s, pl.y + 46 * s); ctx.stroke();
      ctx.strokeStyle = c1; ctx.lineWidth = 9 * s;
      ctx.beginPath(); ctx.moveTo(pl.x, pl.y); ctx.quadraticCurveTo(pl.x + (i - 1.5) * 18 * s + a, pl.y + 26 * s, pl.x + (i - 1.5) * 30 * s, pl.y + 46 * s); ctx.stroke();
    }
  }
}

// Parts drawn over the body (fur, stripes, a shark's fin).
function formMiddle(ctx, p, o, s, face) {
  const f = o.form;
  if (!f) return;
  const nk = p[J.neck], pl = p[J.pelvis];
  if (f === 'tiger') {
    ctx.strokeStyle = INK; ctx.lineWidth = 2.5 * s;
    for (let i = 1; i < 4; i++) { const x = nk.x + (pl.x - nk.x) * i / 4, y = nk.y + (pl.y - nk.y) * i / 4; ctx.beginPath(); ctx.moveTo(x - 6 * s, y); ctx.lineTo(x + 6 * s, y - 3 * s); ctx.stroke(); }
  }
  if (f === 'shark') {
    ctx.fillStyle = o.formColor || '#4a7a9a'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    const x = (nk.x + pl.x) / 2 - face * 8 * s, y = (nk.y + pl.y) / 2;
    ctx.beginPath(); ctx.moveTo(x, y - 10 * s); ctx.lineTo(x - face * 22 * s, y - 26 * s); ctx.lineTo(x - face * 4 * s, y + 8 * s); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  if (f === 'gorilla' || f === 'bear' || f === 'behemoth') {
    ctx.fillStyle = (o.formColor || '#3a3a3a') + 'aa';
    ctx.beginPath(); ctx.ellipse((nk.x + pl.x) / 2, (nk.y + pl.y) / 2, 14 * s, 22 * s, 0, 0, Math.PI * 2); ctx.fill();
  }
}

// Parts drawn on the head (ears, horns, beaks, fins).
function formHead(ctx, o, r, s) {
  const f = o.form;
  if (!f) return;
  const c1 = o.formColor || '#888';
  ctx.fillStyle = c1; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
  const ear = (x, y, w, h, rot) => { ctx.beginPath(); ctx.ellipse(x, y, w, h, rot, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); };
  if (f === 'bear' || f === 'gorilla') { ear(-r * 0.6, -r * 0.85, r * 0.32, r * 0.32, 0); ear(r * 0.55, -r * 0.9, r * 0.3, r * 0.3, 0); }
  if (f === 'tiger' || f === 'bat') { for (const x of [-0.5, 0.45]) { ctx.beginPath(); ctx.moveTo(x * r - r * 0.3, -r * 0.7); ctx.lineTo(x * r, -r * (f === 'bat' ? 1.8 : 1.45)); ctx.lineTo(x * r + r * 0.3, -r * 0.75); ctx.closePath(); ctx.fill(); ctx.stroke(); } }
  if (f === 'hare') { ear(-r * 0.35, -r * 1.7, r * 0.28, r * 0.95, -0.2); ear(r * 0.3, -r * 1.75, r * 0.26, r * 0.9, 0.25); }
  if (f === 'rhino' || f === 'beetle') { ctx.fillStyle = '#f2e8d0'; ctx.beginPath(); ctx.moveTo(r * 0.6, -r * 0.2); ctx.quadraticCurveTo(r * 1.6, -r * 0.6, r * 1.4, -r * 1.4); ctx.quadraticCurveTo(r * 1.1, -r * 0.7, r * 0.5, -r * 0.6); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  if (f === 'behemoth' || f === 'wyvern') { ctx.fillStyle = '#f2e8d0'; for (const sx of [-1, 0.6]) { ctx.beginPath(); ctx.moveTo(sx * r * 0.4, -r * 0.8); ctx.quadraticCurveTo(sx * r * 1.4, -r * 1.3, sx * r * 1.1, -r * 2); ctx.quadraticCurveTo(sx * r * 0.9, -r * 1.2, sx * r * 0.05, -r); ctx.closePath(); ctx.fill(); ctx.stroke(); } }
  if (f === 'hawk' || f === 'griffin' || f === 'thunderbird') { ctx.fillStyle = '#ffcf3a'; ctx.beginPath(); ctx.moveTo(r * 0.8, -r * 0.1); ctx.lineTo(r * 1.5, r * 0.25); ctx.lineTo(r * 0.8, r * 0.4); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  if (f === 'griffin') { ctx.fillStyle = '#c98a3a'; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(-r * 0.9, -r * 0.6 + i * r * 0.35, r * 0.35, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); } }
  if (f === 'thunderbird') { ctx.fillStyle = '#fff04a'; ctx.beginPath(); ctx.moveTo(-r * 0.3, -r * 0.9); ctx.lineTo(-r * 0.1, -r * 1.8); ctx.lineTo(r * 0.2, -r * 1.1); ctx.lineTo(r * 0.5, -r * 1.7); ctx.lineTo(r * 0.6, -r * 0.8); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  if (f === 'shark') { ctx.fillStyle = '#ffffff'; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(r * (0.2 + i * 0.2), r * 0.45); ctx.lineTo(r * (0.3 + i * 0.2), r * 0.7); ctx.lineTo(r * (0.4 + i * 0.2), r * 0.45); ctx.fill(); } }
  if (f === 'serpent') { ctx.fillStyle = c1; ctx.beginPath(); ctx.ellipse(-r * 0.3, 0, r * 1.5, r * 1.2, 0, Math.PI * 0.6, Math.PI * 1.6); ctx.fill(); ctx.stroke(); }
  if (f === 'mantis') { ctx.strokeStyle = INK; ctx.lineWidth = 2; for (const x of [-0.2, 0.4]) { ctx.beginPath(); ctx.moveTo(x * r, -r * 0.9); ctx.quadraticCurveTo(x * r + r * 0.3, -r * 1.8, x * r + r * 0.9, -r * 1.7); ctx.stroke(); } }
  if (f === 'octo' || f === 'kraken') { ctx.fillStyle = c1; ctx.beginPath(); ctx.ellipse(-r * 0.2, -r * 0.8, r * 1.0, r * 0.75, -0.3, Math.PI, Math.PI * 2.1); ctx.fill(); ctx.stroke(); }
}

// Parts drawn in front of everything (claws, pincers, scythes).
function formFront(ctx, p, o, s, face, front) {
  const f = o.form;
  if (!f) return;
  const hd = p[front[1]];
  ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
  if (f === 'crab') {
    ctx.fillStyle = '#ff5a2a';
    ctx.beginPath(); ctx.arc(hd.x, hd.y, 11 * s, -0.6 * face, Math.PI * 1.4 * face, face < 0); ctx.lineTo(hd.x, hd.y); ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (f === 'mantis') {
    ctx.fillStyle = '#d0ff9a';
    ctx.beginPath(); ctx.moveTo(hd.x, hd.y); ctx.quadraticCurveTo(hd.x + face * 30 * s, hd.y - 30 * s, hd.x + face * 34 * s, hd.y + 6 * s); ctx.quadraticCurveTo(hd.x + face * 20 * s, hd.y - 12 * s, hd.x, hd.y + 4 * s); ctx.fill(); ctx.stroke();
  } else if (['tiger', 'bear', 'gorilla', 'griffin', 'behemoth', 'wyvern'].includes(f)) {
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
    for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(hd.x + face * 4 * s, hd.y + i * 3 * s); ctx.lineTo(hd.x + face * 11 * s, hd.y + i * 4 * s - 2 * s); ctx.stroke(); }
  }
}

// ── Wildfruit icons ────────────────────────────────────────────────────

// Draws a Wildfruit at (x, y) with radius r, from its look: shape, two
// colours and a pattern. Every fruit gets its own look this way.
export function drawFruit(ctx, look, x, y, r, t = 0) {
  const { shape, c1, c2, pat } = look;
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = INK; ctx.lineWidth = Math.max(2, r * 0.09);
  const g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.1);
  g.addColorStop(0, mixColor(c1, '#ffffff', 0.45)); g.addColorStop(0.6, c1); g.addColorStop(1, mixColor(c1, '#000000', 0.3));
  ctx.fillStyle = g;
  ctx.beginPath();
  if (shape === 'pear') { ctx.moveTo(0, -r); ctx.bezierCurveTo(r * 0.55, -r, r * 0.35, -r * 0.2, r * 0.85, r * 0.3); ctx.bezierCurveTo(r * 1.0, r * 1.05, -r * 1.0, r * 1.05, -r * 0.85, r * 0.3); ctx.bezierCurveTo(-r * 0.35, -r * 0.2, -r * 0.55, -r, 0, -r); }
  else if (shape === 'drop') { ctx.moveTo(0, -r * 1.05); ctx.bezierCurveTo(r * 0.5, -r * 0.4, r * 0.95, 0, r * 0.9, r * 0.35); ctx.arc(0, r * 0.3, r * 0.9, 0, Math.PI); ctx.bezierCurveTo(-r * 0.95, 0, -r * 0.5, -r * 0.4, 0, -r * 1.05); }
  else if (shape === 'star') { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.55 : r; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } ctx.closePath(); }
  else if (shape === 'spiky') { for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, rr = i % 2 ? r * 0.78 : r; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } ctx.closePath(); }
  else if (shape === 'gem') { ctx.moveTo(0, -r); ctx.lineTo(r * 0.85, -r * 0.35); ctx.lineTo(r * 0.6, r * 0.8); ctx.lineTo(-r * 0.6, r * 0.8); ctx.lineTo(-r * 0.85, -r * 0.35); ctx.closePath(); }
  else if (shape === 'heart') { ctx.moveTo(0, r * 0.9); ctx.bezierCurveTo(-r * 1.3, 0, -r * 0.7, -r * 1.1, 0, -r * 0.45); ctx.bezierCurveTo(r * 0.7, -r * 1.1, r * 1.3, 0, 0, r * 0.9); }
  else if (shape === 'crescent') { ctx.arc(0, 0, r, Math.PI * 0.25, Math.PI * 1.75); ctx.arc(r * 0.45, 0, r * 0.7, Math.PI * 1.6, Math.PI * 0.4, true); ctx.closePath(); }
  else if (shape === 'flame') { ctx.moveTo(0, -r * 1.1); ctx.bezierCurveTo(r * 0.4, -r * 0.5, r * 1.0, -r * 0.2, r * 0.85, r * 0.35); ctx.arc(0, r * 0.3, r * 0.85, 0, Math.PI); ctx.bezierCurveTo(-r * 1.0, -r * 0.1, -r * 0.2, -r * 0.4, 0, -r * 1.1); }
  else ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();
  ctx.save(); ctx.clip();
  // The pattern on the skin.
  ctx.strokeStyle = c2; ctx.fillStyle = c2; ctx.lineWidth = Math.max(1.5, r * 0.1);
  const P = pat;
  if (P === 'swirl' || P === 'coil') { for (let k = 0; k < 2; k++) { ctx.beginPath(); for (let a = 0; a < Math.PI * 4; a += 0.2) { const rr = a / (Math.PI * 4) * r * 0.85; ctx.lineTo(Math.cos(a + k * Math.PI + t) * rr, Math.sin(a + k * Math.PI + t) * rr); } ctx.stroke(); } }
  else if (P === 'dots' || P === 'spots' || P === 'bubbles' || P === 'stars' || P === 'flakes') { for (let i = 0; i < 9; i++) { const a = i * 2.4, rr = (i % 3 + 1) * r * 0.26; ctx.beginPath(); if (P === 'stars' || P === 'flakes') { const sx = Math.cos(a) * rr, sy = Math.sin(a) * rr; ctx.moveTo(sx - r * 0.08, sy); ctx.lineTo(sx + r * 0.08, sy); ctx.moveTo(sx, sy - r * 0.08); ctx.lineTo(sx, sy + r * 0.08); ctx.stroke(); } else { ctx.arc(Math.cos(a) * rr, Math.sin(a) * rr, r * (P === 'bubbles' ? 0.12 : 0.1), 0, Math.PI * 2); P === 'bubbles' ? ctx.stroke() : ctx.fill(); } } }
  else if (P === 'stripes' || P === 'bands' || P === 'segments' || P === 'plates') { for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(-r, i * r * 0.32); ctx.quadraticCurveTo(0, i * r * 0.32 + r * 0.15, r, i * r * 0.32); ctx.stroke(); } }
  else if (P === 'zigzag' || P === 'cracks') { ctx.beginPath(); ctx.moveTo(-r * 0.2, -r); ctx.lineTo(r * 0.15, -r * 0.3); ctx.lineTo(-r * 0.2, 0); ctx.lineTo(r * 0.2, r * 0.5); ctx.lineTo(0, r); ctx.stroke(); if (P === 'cracks') { ctx.beginPath(); ctx.moveTo(-r * 0.2, 0); ctx.lineTo(-r * 0.7, r * 0.2); ctx.stroke(); } }
  else if (P === 'waves' || P === 'veins' || P === 'drips' || P === 'smudge') { for (let i = -2; i <= 2; i++) { ctx.beginPath(); for (let x = -r; x <= r; x += r * 0.2) ctx.lineTo(x, i * r * 0.35 + Math.sin(x / r * 6 + t) * r * 0.08); ctx.stroke(); } }
  else if (P === 'rings' || P === 'clock' || P === 'glow' || P === 'shimmer') { for (let i = 1; i <= 3; i++) { ctx.beginPath(); ctx.arc(0, 0, r * 0.25 * i, 0, Math.PI * 2); ctx.stroke(); } if (P === 'clock') { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -r * 0.6); ctx.moveTo(0, 0); ctx.lineTo(r * 0.4, 0); ctx.stroke(); } }
  else if (P === 'crystal' || P === 'facets' || P === 'hex' || P === 'scales' || P === 'shell' || P === 'feathers' || P === 'fur') { for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { ctx.beginPath(); ctx.arc(i * r * 0.4 + (j % 2) * r * 0.2, j * r * 0.35, r * 0.18, Math.PI, 0); ctx.stroke(); } }
  else if (P === 'spikes' || P === 'fins' || P === 'wings' || P === 'rays' || P === 'tentacles' || P === 'links') { for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + t * 0.2; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.2, Math.sin(a) * r * 0.2); ctx.lineTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9); ctx.stroke(); } }
  else if (P === 'suits' || P === 'coins' || P === 'splats' || P === 'folds' || P === 'shine' || P === 'rivets') { for (let i = 0; i < 5; i++) { const a = i * 1.26; ctx.beginPath(); ctx.arc(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, r * 0.15, 0, Math.PI * 2); ctx.fill(); } }
  ctx.restore();
  // Shine and stem.
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath(); ctx.ellipse(-r * 0.38, -r * 0.42, r * 0.18, r * 0.28, -0.6, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = Math.max(2, r * 0.12);
  ctx.beginPath(); ctx.moveTo(0, -r * 0.9); ctx.quadraticCurveTo(r * 0.1, -r * 1.3, r * 0.3, -r * 1.35); ctx.stroke();
  ctx.fillStyle = '#4ac94a'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(r * 0.32, -r * 1.12, r * 0.3, r * 0.14, -0.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.restore();
}

// Draws a minion (made by a move) of a given look.
export function drawMinion(ctx, e, t, ownerLook) {
  const s = e.size;
  const x = e.x, y = e.y;
  ctx.save();
  ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
  const look = e.look;
  if (look === 'bee' || look === 'bat') {
    const flap = Math.sin(t * 30 + e.bob) * 6;
    ctx.fillStyle = look === 'bee' ? '#ffe04a' : '#2a1a2a';
    ctx.beginPath(); ctx.ellipse(x, y - 20 * s, 22 * s, 16 * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (look === 'bee') { ctx.fillStyle = INK; ctx.fillRect(x - 4 * s, y - 34 * s, 6 * s, 28 * s); ctx.fillRect(x + 8 * s, y - 32 * s, 5 * s, 24 * s); }
    ctx.fillStyle = look === 'bee' ? 'rgba(255,255,255,0.8)' : '#4a2a4a';
    ctx.beginPath(); ctx.ellipse(x - 4 * s, y - 38 * s - flap, 14 * s, 8 * s, -0.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = look === 'bee' ? INK : '#ff3a3a'; ctx.beginPath(); ctx.arc(x + e.face * 12 * s, y - 22 * s, 3 * s, 0, Math.PI * 2); ctx.fill();
  } else if (look === 'tree') {
    ctx.fillStyle = '#6a4a2a'; ctx.fillRect(x - 14 * s, y - 60 * s, 28 * s, 60 * s); ctx.strokeRect(x - 14 * s, y - 60 * s, 28 * s, 60 * s);
    ctx.fillStyle = '#3a9a3a'; ctx.beginPath(); ctx.arc(x, y - 72 * s, 28 * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffe04a'; for (const dx of [-6, 6]) { ctx.beginPath(); ctx.arc(x + dx * s, y - 46 * s, 3 * s, 0, Math.PI * 2); ctx.fill(); }
  } else if (look === 'rhino') {
    ctx.fillStyle = '#8a8a7a'; ctx.beginPath(); ctx.ellipse(x, y - 24 * s, 36 * s, 22 * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f2e8d0'; ctx.beginPath(); ctx.moveTo(x + e.face * 30 * s, y - 30 * s); ctx.lineTo(x + e.face * 52 * s, y - 46 * s); ctx.lineTo(x + e.face * 36 * s, y - 20 * s); ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (look === 'paper') {
    ctx.fillStyle = '#fffaf0';
    for (let i = 0; i < 5; i++) { const px = x - e.face * i * 22 * s, py = y - 30 * s + Math.sin(t * 6 - i) * 8 * s; ctx.beginPath(); ctx.moveTo(px, py - 14 * s); ctx.lineTo(px + e.face * 18 * s, py); ctx.lineTo(px, py + 14 * s); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    ctx.fillStyle = '#e05a5a'; ctx.beginPath(); ctx.arc(x + e.face * 8 * s, y - 32 * s, 3 * s, 0, Math.PI * 2); ctx.fill();
  } else if (look === 'self' || look === 'smoke') {
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = look === 'smoke' ? '#9a9a9a' : (ownerLook?.shirt || '#ffe0a0');
    ctx.beginPath(); ctx.roundRect(x - 14 * s, y - 62 * s, 28 * s, 50 * s, 10); ctx.fill(); ctx.stroke();
    ctx.fillStyle = look === 'smoke' ? '#c9c9c9' : (ownerLook?.skin || '#f2c49a');
    ctx.beginPath(); ctx.arc(x, y - 72 * s, 14 * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillRect(x - 10 * s, y - 14 * s, 6 * s, 14 * s); ctx.fillRect(x + 4 * s, y - 14 * s, 6 * s, 14 * s);
  } else if (look === 'minion') {
    ctx.fillStyle = '#2a3a8a'; ctx.beginPath(); ctx.roundRect(x - 12 * s, y - 58 * s, 24 * s, 40 * s, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f2c49a'; ctx.beginPath(); ctx.arc(x, y - 68 * s, 12 * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f2f2f2'; ctx.fillRect(x - 12 * s, y - 82 * s, 24 * s, 7 * s);
    ctx.fillStyle = '#1a1a1a'; ctx.fillRect(x - 9 * s, y - 18 * s, 6 * s, 18 * s); ctx.fillRect(x + 3 * s, y - 18 * s, 6 * s, 18 * s);
    ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(x + e.face * 5 * s, y - 69 * s, 2 * s, 0, Math.PI * 2); ctx.fill();
  } else {
    // Blobs and golems: clay, mud, snow, ink, jelly.
    const col = { clay: '#c9774a', mud: '#6b4a2a', snow: '#ffffff', ink: '#1a1a3a', jelly: '#3aff9a' }[look] || '#888';
    const wob = Math.sin(t * 8 + e.bob) * 3 * s;
    ctx.fillStyle = look === 'jelly' ? 'rgba(58,255,154,0.75)' : col;
    ctx.beginPath(); ctx.ellipse(x, y - 34 * s, 24 * s + wob, 34 * s - wob, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (look === 'snow') { ctx.beginPath(); ctx.arc(x, y - 78 * s, 16 * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#ff8a1a'; ctx.beginPath(); ctx.moveTo(x, y - 78 * s); ctx.lineTo(x + e.face * 14 * s, y - 76 * s); ctx.lineTo(x, y - 74 * s); ctx.fill(); }
    ctx.fillStyle = look === 'ink' ? '#3ad1ff' : '#ffffff';
    for (const dx of [-7, 7]) { ctx.beginPath(); ctx.arc(x + e.face * 4 * s + dx * s, y - (look === 'snow' ? 82 : 44) * s, 3.5 * s, 0, Math.PI * 2); ctx.fill(); }
  }
  // Health bar.
  if (e.hp < e.maxHp) {
    ctx.fillStyle = '#000000aa'; ctx.fillRect(x - 20, y - e.h - 14, 40, 5);
    ctx.fillStyle = '#ff5a5a'; ctx.fillRect(x - 20, y - e.h - 14, 40 * Math.max(0, e.hp / e.maxHp), 5);
  }
  ctx.restore();
}

// Draws a fighter standing still, for portraits in the menus.
// Returns nothing; draws into ctx at (x, y) feet.
export function drawPortrait(ctx, def, x, y, size, opts = {}) {
  const s = size;
  const pts = [[2, -52], [0, -34], [0, 0], [-10, -18], [-12, -2], [10, -18], [14, -2], [-6, 22], [-8, 44], [7, 22], [9, 44]];
  const p = pts.map(([ox, oy]) => ({ x: x + ox * s, y: y - 44 * s + oy * s }));
  drawFighter(ctx, p, { look: def.look, size: s, face: 1, t: opts.t || 0, awake: opts.awake || null, form: opts.form || null, formColor: opts.formColor, formColor2: opts.formColor2, awakeEyes: !!opts.awake });
}
