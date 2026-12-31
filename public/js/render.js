// Draws a fight on the canvas: the arena and its background, platforms,
// hazards, objects, fighters, every move's effect, particles, damage
// numbers, the camera (zoom and shake) and the battle HUD. It only reads the
// Match; it never changes the rules.
import { drawFighter, drawFruit, drawMinion, fxColors, mixColor, FX } from './art.js';
import { J } from './physics.js';
import { moveFor } from './moves.js';
import { WORLD_W, WORLD_H } from './data/arenas.js';
import { COSMETICS } from './data/rewards.js';

const INK = '#1a1420';
const TEAM = ['#ff5a4a', '#4aa8ff', '#5fd068', '#ffcf3a'];

export class Renderer {
  // Makes a renderer for a canvas.
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.parts = [];
    this.texts = [];
    this.cam = { x: 800, y: 450, z: 1 };
    this.shake = 0;
    this.flash = 0;
    this.banner = null;
    this.settings = { shake: true, numbers: true };
    this.hpShown = new Map();
    this.bgCache = null;
  }

  // Makes the canvas match the window size (sharp on high-density screens).
  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = this.cv.clientWidth, h = this.cv.clientHeight;
    if (this.cv.width !== Math.round(w * dpr) || this.cv.height !== Math.round(h * dpr)) {
      this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
      this.bgCache = null;
    }
    this.dpr = dpr; this.w = w; this.h = h;
  }

  // Turns the match's new events into particles, text, shakes and flashes.
  takeEvents(m) {
    for (const e of m.events) {
      const c = fxColors(e.fx);
      switch (e.t) {
        case 'hit': this.burst(e.x, e.y, c, e.big ? 18 : 8, e.big ? 420 : 260, 'spark'); if (e.big) this.ring(e.x, e.y, c[0], 70); this.flashOn(e.big ? 0.12 : 0); break;
        case 'dmg': if (this.settings.numbers) this.texts.push({ x: e.x, y: e.y, s: String(e.n), c: e.c, life: 0.9, max: 0.9, vy: -70, big: e.n >= 90, small: e.small }); break;
        case 'text': this.texts.push({ x: e.x, y: e.y, s: e.s, c: e.c, life: 1.4, max: 1.4, vy: -40, big: true }); break;
        case 'boom': this.burst(e.x, e.y, c, e.big ? 40 : 18, e.big ? 700 : 400, 'spark'); this.ring(e.x, e.y, c[0], e.r); this.burst(e.x, e.y, ['#6b6b6b', '#a0a0a0'], e.big ? 14 : 6, 160, 'smoke'); if (e.big) this.flashOn(0.2); break;
        case 'strike': this.column(e); break;
        case 'shake': if (this.settings.shake) this.shake = Math.max(this.shake, e.a); break;
        case 'ko': this.burst(e.x, e.y, ['#ffffff', '#ffcf3a'], 30, 600, 'star'); this.flashOn(0.3); this.texts.push({ x: e.x, y: e.y - 60, s: 'K.O.!', c: '#ffcf3a', life: 1.6, max: 1.6, vy: -30, big: true, huge: true }); break;
        case 'cast': if (e.s === 4 || (e.s >= 0 && e.mv?.k === 'form')) this.bannerOn(e.mv.n, e.f); this.burst(e.x, e.y, c, 6, 160, 'spark'); break;
        case 'awaken': this.bannerOn('AWAKENING: ' + e.f.fruit.aw.name.toUpperCase(), e.f, true); this.ring(e.x, e.y, e.f.fruit.aw.color, 240); this.burst(e.x, e.y, [e.f.fruit.aw.color, '#ffffff'], 50, 700, 'spark'); this.flashOn(0.4); break;
        case 'crown': this.ring(e.x, e.y, '#ff3a3a', e.r); this.ring(e.x, e.y, '#1a0a0a', e.r * 0.7); this.lightning(e.x, e.y, e.r, '#ff3a3a', 10); this.flashOn(0.25); if (this.settings.shake) this.shake = 16; break;
        case 'crownSpark': this.lightning(e.x, e.y, 60, '#ff3a3a', 3); break;
        case 'nerveOn': this.ring(e.f.x, e.f.y - e.f.h / 2, '#8a9aff', 60); break;
        case 'dodge': this.burst(e.x, e.y, ['#5ae0ff', '#ffffff'], 6, 200, 'spark'); this.texts.push({ x: e.x, y: e.y - 50, s: 'DODGE', c: '#5ae0ff', life: 0.7, max: 0.7, vy: -60 }); break;
        case 'phase': this.burst(e.x, e.y, fxColors(e.fx), 10, 180, 'smoke'); this.texts.push({ x: e.x, y: e.y - 50, s: 'PHASED', c: '#ffffff', life: 0.7, max: 0.7, vy: -60 }); break;
        case 'block': this.burst(e.x, e.y, ['#ffffff', '#9ab0ff'], 8, 200, 'spark'); break;
        case 'counter': this.ring(e.x, e.y, '#ffe04a', 80); break;
        case 'blink': this.burst(e.x, e.y, c, 12, 220, 'spark'); this.ring(e.x, e.y, c[0], 40); break;
        case 'poof': this.burst(e.x, e.y, ['#ffffff', '#c9c9c9'], 10, 160, 'smoke'); break;
        case 'puff': this.burst(e.x, e.y, c, 5, 140, 'spark'); break;
        case 'form': this.ring(e.x, e.y, e.f.fruit.look.c1, 120); this.burst(e.x, e.y, [e.f.fruit.look.c1, e.f.fruit.look.c2], 24, 400, 'spark'); break;
        case 'buff': this.burst(e.f.x, e.f.y - e.f.h / 2, e.heal ? ['#7aff9a', '#ffffff'] : c, 12, 180, e.heal ? 'plus' : 'spark'); break;
        case 'splash': this.burst(e.x, e.y, ['#7fd0ff', '#ffffff'], 24, 500, 'drop'); break;
        case 'break': this.burst(e.x, e.y, e.kind === 'barrel' ? ['#8a5a2a', '#5a3a1a'] : e.kind === 'wall' ? c : ['#c9a06a', '#8a6a3a'], 16, 380, 'chunk'); break;
        case 'launch': this.burst(e.x, e.y, ['#ffffff', '#ffe07a'], 12, 500, 'spark'); break;
        case 'trail': this.parts.push({ x: e.x, y: e.y, vx: 0, vy: -20, life: 0.6, max: 0.6, size: 14, c: fxColors(e.fx)[0], c2: fxColors(e.fx)[1], k: 'smoke' }); break;
        case 'grab': case 'squeeze': this.burst(e.x, e.y, c, 6, 150, 'spark'); break;
        case 'land': if (Math.abs(e.f.vy) > 0 || true) this.burst(e.f.x, e.f.y, ['#ffffff', '#d9c9a9'], 3, 80, 'smoke'); break;
        default: break;
      }
    }
  }

  // Starts a screen flash.
  flashOn(a) { this.flash = Math.max(this.flash, a); }

  // Shows a move's or awakening's name across the screen.
  bannerOn(text, f, awake = false) { this.banner = { text, life: 1.4, max: 1.4, color: awake ? f.fruit.aw.color : TEAM[f.team % 4], fruit: f.fruit }; }

  // Throws out a puff of particles.
  burst(x, y, colors, n, speed, k) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = speed * (0.3 + Math.random() * 0.7);
      this.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (k === 'smoke' ? 60 : 0), life: 0.35 + Math.random() * 0.4, max: 0.75, size: k === 'smoke' ? 10 + Math.random() * 14 : k === 'chunk' ? 5 + Math.random() * 6 : 2 + Math.random() * 4, c: colors[i % colors.length], k, rot: Math.random() * 6 });
    }
  }

  // An expanding ring.
  ring(x, y, c, r) { this.parts.push({ x, y, vx: 0, vy: 0, life: 0.45, max: 0.45, size: r, c, k: 'ring' }); }

  // Jagged lightning lines out from a point.
  lightning(x, y, r, c, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const pts = [[x, y]];
      let px = x, py = y;
      for (let k = 1; k <= 5; k++) { px = x + Math.cos(a) * r * k / 5 + (Math.random() - 0.5) * 20; py = y + Math.sin(a) * r * k / 5 + (Math.random() - 0.5) * 20; pts.push([px, py]); }
      this.parts.push({ x, y, vx: 0, vy: 0, life: 0.25, max: 0.25, size: 3, c, k: 'bolt', pts });
    }
  }

  // The flash of a strike from the sky or the ground.
  column(e) {
    const c = fxColors(e.fx);
    this.parts.push({ x: e.x, y: e.y, vx: 0, vy: 0, life: 0.35, max: 0.35, size: e.r, c: c[0], c2: c[1], k: e.from === 'sky' ? 'skycol' : e.from === 'slash' ? 'slashmark' : 'groundcol', bolt: e.fx === 'bolt' });
    this.burst(e.x, e.y - (e.from === 'slash' ? 0 : 20), c, 16, 400, 'spark');
  }

  // Moves the particles and texts on by dt seconds.
  stepFx(dt) {
    for (const p of this.parts) {
      p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.k === 'spark' || p.k === 'chunk' || p.k === 'drop' || p.k === 'star') { p.vy += 900 * dt; p.vx *= 0.96; }
      if (p.k === 'smoke') { p.vx *= 0.92; p.vy *= 0.92; p.size += 20 * dt; }
    }
    this.parts = this.parts.filter(p => p.life > 0);
    if (this.parts.length > 900) this.parts.splice(0, this.parts.length - 900);
    for (const t of this.texts) { t.life -= dt; t.y += t.vy * dt; t.vy *= 0.95; }
    this.texts = this.texts.filter(t => t.life > 0);
    this.shake *= 0.88;
    this.flash = Math.max(0, this.flash - dt * 1.6);
    if (this.banner && (this.banner.life -= dt) <= 0) this.banner = null;
  }

  // Points the camera at the fighters, zoomed so they all fit.
  aim(m, dt) {
    const alive = m.fighters.filter(f => f.hp > 0 || f.koT < 1.2);
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const f of alive) { x0 = Math.min(x0, f.x); x1 = Math.max(x1, f.x); y0 = Math.min(y0, f.y - f.h); y1 = Math.max(y1, f.y); }
    if (!alive.length) { x0 = 400; x1 = 1200; y0 = 300; y1 = 800; }
    const base = Math.min(this.w / WORLD_W, this.h / WORLD_H);
    const needW = Math.max(700, x1 - x0 + 420), needH = Math.max(420, y1 - y0 + 320);
    let z = Math.min(this.w / (needW * base), this.h / (needH * base));
    z = Math.max(1, Math.min(1.55, z));
    const cx = Math.max(-100, Math.min(WORLD_W + 100, (x0 + x1) / 2));
    const cy = Math.max(200, Math.min(WORLD_H - 120, (y0 + y1) / 2 - 20));
    const k = Math.min(1, dt * 3);
    this.cam.x += (cx - this.cam.x) * k; this.cam.y += (cy - this.cam.y) * k; this.cam.z += (z - this.cam.z) * k;
    this.base = base;
  }

  // Draws one whole frame of the fight. who: which fighters are people (for
  // their ability bars), and hud options.
  draw(m, opts = {}) {
    const ctx = this.ctx;
    const dpr = this.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.drawSky(m);
    const sc = this.base * this.cam.z;
    const sx = (Math.random() - 0.5) * this.shake, sy = (Math.random() - 0.5) * this.shake;
    const ox = this.w / 2 - this.cam.x * sc + sx, oy = this.h / 2 - this.cam.y * sc + sy;
    ctx.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * ox, dpr * oy);
    this.sc = sc; this.ox = ox; this.oy = oy;
    this.drawBackdrop(m);
    this.drawHazardsBack(m);
    this.drawPlatforms(m);
    for (const ob of m.objects) if (!ob.dead) this.drawObject(ob);
    for (const e of m.ents) if (e.type === 'zone' || e.type === 'pull' || e.type === 'trap' || e.type === 'strike' || e.type === 'wall') this.drawEnt(m, e);
    for (const f of m.fighters) this.drawOne(m, f);
    for (const e of m.ents) if (!(e.type === 'zone' || e.type === 'pull' || e.type === 'trap' || e.type === 'strike' || e.type === 'wall')) this.drawEnt(m, e);
    this.drawHazardsFront(m);
    this.drawParts();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (this.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${this.flash})`; ctx.fillRect(0, 0, this.w, this.h); }
    this.drawHud(m, opts);
  }

  // ── The arena ────────────────────────────────────────────────────────

  // The sky behind everything (fills the whole screen).
  drawSky(m) {
    const ctx = this.ctx;
    const [a, b] = m.arena.sky;
    const g = ctx.createLinearGradient(0, 0, 0, this.h);
    g.addColorStop(0, a); g.addColorStop(1, b);
    ctx.fillStyle = g; ctx.fillRect(0, 0, this.w, this.h);
  }

  // The scenery behind the platforms, by the arena's theme.
  drawBackdrop(m) {
    const ctx = this.ctx;
    const th = m.arena.theme;
    const t = m.t;
    const sea = (y, c1, c2) => {
      const g = ctx.createLinearGradient(0, y, 0, 1200); g.addColorStop(0, c1); g.addColorStop(1, c2);
      ctx.fillStyle = g; ctx.fillRect(-800, y, WORLD_W + 1600, 1200);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 3;
      for (let i = 0; i < 6; i++) { ctx.beginPath(); for (let x = -800; x < WORLD_W + 800; x += 40) ctx.lineTo(x, y + 20 + i * 40 + Math.sin(x / 60 + t * 2 + i) * 4); ctx.stroke(); }
    };
    const clouds = (c, n, y0) => { ctx.fillStyle = c; for (let i = 0; i < n; i++) { const x = ((i * 397 + t * 12) % (WORLD_W + 600)) - 300, y = y0 + (i * 53) % 160; for (const [dx, dy, r] of [[0, 0, 40], [40, 10, 32], [-40, 12, 30], [15, -20, 30]]) { ctx.beginPath(); ctx.arc(x + dx, y + dy, r, 0, Math.PI * 2); ctx.fill(); } } };
    const hills = (c, y, amp, seed) => { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(-800, 1200); for (let x = -800; x <= WORLD_W + 800; x += 50) ctx.lineTo(x, y - Math.abs(Math.sin(x / 210 + seed)) * amp - Math.sin(x / 77 + seed) * amp * 0.2); ctx.lineTo(WORLD_W + 800, 1200); ctx.fill(); };
    if (th === 'harbor') {
      ctx.fillStyle = '#fff6c0'; ctx.beginPath(); ctx.arc(1300, 160, 60, 0, Math.PI * 2); ctx.fill();
      clouds('rgba(255,255,255,0.8)', 6, 80);
      hills('#7aa0c0', 640, 120, 1); hills('#5a8a6a', 700, 70, 3);
      // A lighthouse and a moored ship.
      ctx.fillStyle = '#f2f2f2'; ctx.fillRect(80, 420, 50, 260); ctx.fillStyle = '#e0342a'; for (let i = 0; i < 4; i++) ctx.fillRect(80, 440 + i * 60, 50, 22);
      ctx.fillStyle = '#ffe07a'; ctx.fillRect(84, 396, 42, 26);
      ctx.fillStyle = '#5a3a1a'; ctx.beginPath(); ctx.moveTo(1180, 700); ctx.lineTo(1500, 700); ctx.lineTo(1460, 760); ctx.lineTo(1210, 760); ctx.fill();
      ctx.fillStyle = '#3a2a1a'; ctx.fillRect(1330, 470, 10, 230); ctx.fillStyle = '#f2ead0'; ctx.beginPath(); ctx.moveTo(1345, 490); ctx.quadraticCurveTo(1440, 560, 1345, 660); ctx.fill();
      sea(760, '#2f7acf', '#0a2a5a');
    } else if (th === 'fort') {
      clouds('rgba(255,255,255,0.7)', 5, 70);
      ctx.fillStyle = '#8a9aaa'; ctx.fillRect(-800, 380, WORLD_W + 1600, 520);
      ctx.fillStyle = '#7a8a9a'; for (let x = -800; x < WORLD_W + 800; x += 80) ctx.fillRect(x, 350, 50, 40);
      ctx.fillStyle = '#6a7a8a'; for (let y = 400; y < 780; y += 40) for (let x = -800 + (y / 40 % 2) * 40; x < WORLD_W + 800; x += 80) ctx.fillRect(x, y, 76, 3);
      ctx.fillStyle = '#2a4aaa'; ctx.fillRect(780, 140, 8, 220); ctx.fillStyle = '#f2f2f2'; ctx.beginPath(); ctx.moveTo(788, 150); ctx.lineTo(900, 180 + Math.sin(t * 3) * 8); ctx.lineTo(788, 220); ctx.fill();
      ctx.fillStyle = '#2a4aaa'; ctx.beginPath(); ctx.arc(830, 185, 12, 0, Math.PI * 2); ctx.fill();
    } else if (th === 'volcano') {
      ctx.fillStyle = '#5a1a0a'; ctx.beginPath(); ctx.moveTo(300, 900); ctx.lineTo(700, 160); ctx.lineTo(900, 160); ctx.lineTo(1300, 900); ctx.fill();
      ctx.fillStyle = '#ff6a1a'; ctx.beginPath(); ctx.moveTo(700, 160); ctx.quadraticCurveTo(800, 120 + Math.sin(t * 2) * 10, 900, 160); ctx.lineTo(860, 300); ctx.lineTo(740, 300); ctx.fill();
      for (let i = 0; i < 12; i++) { const x = (i * 137 + t * 40) % WORLD_W, y = 900 - ((t * 60 + i * 80) % 900); ctx.fillStyle = `rgba(255,${120 + i * 8},40,0.6)`; ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill(); }
    } else if (th === 'ice') {
      clouds('rgba(255,255,255,0.9)', 5, 60);
      ctx.fillStyle = '#dff4ff'; for (const [x, w, h] of [[-200, 360, 300], [300, 240, 180], [1100, 300, 260], [1500, 360, 340]]) { ctx.beginPath(); ctx.moveTo(x, 760); ctx.lineTo(x + w * 0.3, 760 - h); ctx.lineTo(x + w * 0.6, 760 - h * 0.7); ctx.lineTo(x + w, 760); ctx.fill(); }
      sea(780, '#3a8acf', '#0a3a6a');
      ctx.fillStyle = 'rgba(255,255,255,0.8)'; for (let i = 0; i < 40; i++) { const x = (i * 97 + t * 30) % WORLD_W, y = (i * 131 + t * 60) % 900; ctx.fillRect(x, y, 3, 3); }
    } else if (th === 'sky') {
      clouds('rgba(255,255,255,0.95)', 10, 120);
      clouds('rgba(255,240,250,0.6)', 8, 780);
      ctx.fillStyle = '#e8d8c0'; for (const x of [300, 1300]) { ctx.fillRect(x, 300, 40, 380); ctx.fillRect(x - 15, 290, 70, 20); }
    } else if (th === 'jungle') {
      hills('#1a4a2a', 600, 200, 2); hills('#2a6a3a', 700, 120, 5);
      ctx.fillStyle = '#5a6a4a'; ctx.fillRect(560, 200, 480, 380); ctx.fillStyle = '#4a5a3a'; for (let i = 0; i < 4; i++) ctx.fillRect(600 + i * 110, 260, 50, 300);
      ctx.strokeStyle = '#2a7a2a'; ctx.lineWidth = 6; for (let i = 0; i < 8; i++) { const x = 100 + i * 200; ctx.beginPath(); ctx.moveTo(x, -50); ctx.quadraticCurveTo(x + Math.sin(t + i) * 20, 150, x + 10, 300 + (i % 3) * 60); ctx.stroke(); }
    } else if (th === 'desert') {
      ctx.fillStyle = '#fff6d0'; ctx.beginPath(); ctx.arc(300, 150, 70, 0, Math.PI * 2); ctx.fill();
      hills('#e8b86a', 650, 150, 1); hills('#d9a04a', 720, 80, 4);
      ctx.fillStyle = '#c98a4a'; for (const [x, w, h] of [[200, 120, 160], [1250, 150, 200]]) { ctx.fillRect(x, 780 - h, w, h); ctx.beginPath(); ctx.arc(x + w / 2, 780 - h, w / 2, Math.PI, 0); ctx.fill(); }
      ctx.fillStyle = '#e0342a'; ctx.beginPath(); ctx.moveTo(560, 470); ctx.lineTo(800, 400); ctx.lineTo(1040, 470); ctx.fill();
    } else if (th === 'night') {
      ctx.fillStyle = '#ffffff'; for (let i = 0; i < 60; i++) ctx.fillRect((i * 173) % WORLD_W, (i * 97) % 400, 2, 2);
      ctx.fillStyle = '#fff2c0'; ctx.beginPath(); ctx.arc(1300, 140, 45, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1a1a3a'; for (let i = 0; i < 10; i++) { const x = i * 180 - 50, h = 200 + (i * 37) % 160; ctx.fillRect(x, 790 - h, 150, h); ctx.beginPath(); ctx.moveTo(x - 15, 790 - h); ctx.lineTo(x + 75, 740 - h); ctx.lineTo(x + 165, 790 - h); ctx.fill(); }
      for (let r = 0; r < 2; r++) { ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 2; ctx.beginPath(); for (let x = 0; x <= WORLD_W; x += 40) ctx.lineTo(x, 250 + r * 120 + Math.sin(x / 160) * 30); ctx.stroke();
        for (let x = 40; x < WORLD_W; x += 120) { const y = 250 + r * 120 + Math.sin(x / 160) * 30; ctx.fillStyle = ['#ff5a4a', '#ffcf3a', '#ff7ab0'][(x / 120 + r) % 3 | 0]; ctx.beginPath(); ctx.ellipse(x, y + 18, 13, 17, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = 'rgba(255,230,150,0.25)'; ctx.beginPath(); ctx.arc(x, y + 18, 34, 0, Math.PI * 2); ctx.fill(); } }
    } else if (th === 'prison') {
      ctx.fillStyle = '#2a2222'; ctx.fillRect(-800, 0, WORLD_W + 1600, 900);
      ctx.fillStyle = '#3a3030'; for (let y = 0; y < 900; y += 50) for (let x = -800 + (y / 50 % 2) * 50; x < WORLD_W + 800; x += 100) ctx.fillRect(x, y, 96, 46);
      ctx.fillStyle = '#1a1414'; for (const x of [150, 650, 1150]) { ctx.fillRect(x, 200, 260, 220); ctx.fillStyle = '#5a5a5a'; for (let i = 0; i < 7; i++) ctx.fillRect(x + 10 + i * 38, 200, 6, 220); ctx.fillStyle = '#1a1414'; }
      for (const x of [100, 1500]) { ctx.fillStyle = `rgba(255,140,40,${0.5 + Math.sin(t * 9 + x) * 0.2})`; ctx.beginPath(); ctx.arc(x, 150, 30, 0, Math.PI * 2); ctx.fill(); }
    } else if (th === 'storm') {
      ctx.fillStyle = 'rgba(40,50,60,0.9)'; for (let i = 0; i < 8; i++) { ctx.beginPath(); ctx.arc((i * 260 + t * 20) % (WORLD_W + 400) - 200, 80 + (i % 3) * 40, 120, 0, Math.PI * 2); ctx.fill(); }
      sea(820, '#2a4a5a', '#0a1a2a');
      ctx.fillStyle = '#4a2a1a'; ctx.fillRect(790, 120, 20, 620); ctx.fillStyle = '#d9d0b0'; ctx.beginPath(); ctx.moveTo(810, 150); ctx.quadraticCurveTo(1000 + Math.sin(t * 2) * 20, 250, 810, 330); ctx.fill();
      ctx.strokeStyle = 'rgba(200,220,255,0.35)'; ctx.lineWidth = 2; for (let i = 0; i < 70; i++) { const x = (i * 71 + t * 300) % WORLD_W, y = (i * 113 + t * 900) % 900; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 8, y + 22); ctx.stroke(); }
    } else if (th === 'gears') {
      for (const [x, y, r, sp] of [[200, 300, 140, 0.3], [600, 180, 90, -0.5], [1100, 260, 160, 0.25], [1450, 520, 120, -0.4], [380, 620, 100, 0.6]]) {
        ctx.save(); ctx.translate(x, y); ctx.rotate(t * sp); ctx.fillStyle = 'rgba(140,100,50,0.6)';
        ctx.beginPath(); for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12; const rr = i % 2 ? r : r * 0.85; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } ctx.fill();
        ctx.fillStyle = 'rgba(90,70,40,0.7)'; ctx.beginPath(); ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      }
    } else if (th === 'reef') {
      ctx.fillStyle = 'rgba(255,255,255,0.08)'; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(200 + i * 250, -50); ctx.lineTo(300 + i * 250, -50); ctx.lineTo(150 + i * 250 + Math.sin(t + i) * 30, 900); ctx.lineTo(50 + i * 250, 900); ctx.fill(); }
      ctx.fillStyle = '#ff7a9a'; for (const x of [100, 450, 1150, 1500]) for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.ellipse(x + (i - 2) * 22, 760 - i % 2 * 40, 10, 60 + i * 8, (i - 2) * 0.2, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#f2d0a0'; ctx.fillRect(650, 180, 300, 360); ctx.beginPath(); ctx.arc(800, 180, 150, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2; for (let i = 0; i < 25; i++) { const x = (i * 67) % WORLD_W + Math.sin(t * 2 + i) * 10, y = 900 - ((t * 50 + i * 47) % 900); ctx.beginPath(); ctx.arc(x, y, 3 + i % 4, 0, Math.PI * 2); ctx.stroke(); }
    }
  }

  // Lava and water, drawn behind the fighters.
  drawHazardsBack(m) {
    const ctx = this.ctx;
    for (const h of m.hz) {
      if (h.type === 'water' && m.arena.theme !== 'harbor' && m.arena.theme !== 'ice' && m.arena.theme !== 'storm') {
        ctx.fillStyle = '#2f7acf'; ctx.fillRect(-800, h.y, WORLD_W + 1600, 600);
      }
      if (h.type === 'cannon') {
        ctx.save(); ctx.translate(h.x, h.y); ctx.scale(h.dir, 1);
        ctx.fillStyle = '#2a2a2a'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.roundRect(-30, -14, 60, 28, 8); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#5a3a1a'; ctx.beginPath(); ctx.arc(-14, 16, 12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        const warn = h.every - h.t < 0.8;
        if (warn) { ctx.fillStyle = '#ff3a3a'; ctx.beginPath(); ctx.arc(34, 0, 6 + Math.sin(m.t * 30) * 3, 0, Math.PI * 2); ctx.fill(); }
        ctx.restore();
      }
      if (h.type === 'geyser') {
        ctx.fillStyle = '#3ab0c9'; ctx.beginPath(); ctx.ellipse(h.x, h.y, 40, 10, 0, 0, Math.PI * 2); ctx.fill();
        const phase = h.t % h.every;
        if (phase > 0.6 && phase < 1.1) { ctx.fillStyle = 'rgba(200,250,255,0.6)'; ctx.fillRect(h.x - 30, h.y - 320, 60, 320); }
        else if (phase > h.every - 0.8 || phase < 0.6) { ctx.fillStyle = 'rgba(255,255,255,0.7)'; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(h.x + (i - 1) * 14, h.y - 10 - ((m.t * 80 + i * 10) % 40), 4, 0, Math.PI * 2); ctx.fill(); } }
      }
      if (h.type === 'quicksand') {
        ctx.fillStyle = '#c99a4a'; ctx.beginPath(); ctx.ellipse(h.x + h.w / 2, h.y + 4, h.w / 2, 12, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#a07a3a'; ctx.lineWidth = 2; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(h.x + h.w / 2, h.y + 4, (h.w / 2) * (((m.t * 0.4 + i / 3) % 1)), 8 * (((m.t * 0.4 + i / 3) % 1)), 0, 0, Math.PI * 2); ctx.stroke(); }
      }
    }
  }

  // Lava, spikes and the sea in front (so fighters sink into them).
  drawHazardsFront(m) {
    const ctx = this.ctx;
    for (const h of m.hz) {
      if (h.type === 'lava') {
        const y = m.lavaY;
        const g = ctx.createLinearGradient(0, y, 0, y + 200); g.addColorStop(0, '#ffcf3a'); g.addColorStop(0.15, '#ff5a1a'); g.addColorStop(1, '#7a1a0a');
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-800, 1300);
        for (let x = -800; x <= WORLD_W + 800; x += 40) ctx.lineTo(x, y + Math.sin(x / 50 + m.t * 3) * 6);
        ctx.lineTo(WORLD_W + 800, 1300); ctx.fill();
      }
      if (h.type === 'spikes') {
        ctx.fillStyle = '#c9c9d9'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
        for (let x = h.x; x < h.x + h.w; x += 20) { ctx.beginPath(); ctx.moveTo(x, h.y); ctx.lineTo(x + 10, h.y - 26); ctx.lineTo(x + 20, h.y); ctx.closePath(); ctx.fill(); ctx.stroke(); }
      }
      if (h.type === 'water') {
        ctx.fillStyle = 'rgba(47,122,207,0.55)'; ctx.beginPath(); ctx.moveTo(-800, 1300);
        for (let x = -800; x <= WORLD_W + 800; x += 40) ctx.lineTo(x, h.y + Math.sin(x / 70 + m.t * 2) * 5);
        ctx.lineTo(WORLD_W + 800, 1300); ctx.fill();
      }
      if (h.type === 'wind' && h.dir) {
        ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 3;
        for (let i = 0; i < 18; i++) { const y = (i * 53) % 800 + 50, x = ((m.t * 900 * h.dir + i * 211) % (WORLD_W + 400) + WORLD_W + 400) % (WORLD_W + 400) - 200; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - h.dir * 80, y); ctx.stroke(); }
      }
      if (h.type === 'lightning' && h.every - h.t < 1 && false) { /* the warning is the strike's own marker */ }
    }
  }

  // Every platform, styled to match the arena.
  drawPlatforms(m) {
    const ctx = this.ctx;
    const th = m.arena.theme;
    const style = {
      harbor: ['#a0703a', '#7a5028'], fort: ['#9aa8b8', '#6a7888'], volcano: ['#4a3a3a', '#2a1a1a'], ice: ['#e8f8ff', '#9ad0f0'], sky: ['#f2ead0', '#c9b890'],
      jungle: ['#6a7a4a', '#4a5a2a'], desert: ['#e0b070', '#b08040'], night: ['#7a3a2a', '#4a2018'], prison: ['#5a5050', '#3a3030'], storm: ['#8a5a2a', '#5a3a1a'],
      gears: ['#c9a04a', '#8a6a2a'], reef: ['#ff9aaa', '#c96a7a'],
    }[th] || ['#a0703a', '#7a5028'];
    for (const p of m.plats) {
      if (p.temp) continue;
      ctx.fillStyle = style[0]; ctx.strokeStyle = INK; ctx.lineWidth = 3;
      if (p.type === 'thru') {
        ctx.beginPath(); ctx.roundRect(p.x, p.y, p.w, Math.max(14, p.h), 5); ctx.fill(); ctx.stroke();
        ctx.fillStyle = style[1]; ctx.fillRect(p.x + 4, p.y + 9, p.w - 8, 4);
        if (th === 'harbor' || th === 'storm' || th === 'night') { ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 2; for (let x = p.x + 30; x < p.x + p.w; x += 30) { ctx.beginPath(); ctx.moveTo(x, p.y + 2); ctx.lineTo(x, p.y + 12); ctx.stroke(); } }
      } else {
        ctx.beginPath(); ctx.roundRect(p.x, p.y, p.w, p.h, 6); ctx.fill(); ctx.stroke();
        ctx.fillStyle = style[1]; ctx.fillRect(p.x + 3, p.y + 14, p.w - 6, Math.max(0, p.h - 17));
        ctx.fillStyle = mixColor(style[0], '#ffffff', 0.25); ctx.fillRect(p.x + 3, p.y + 3, p.w - 6, 6);
        if (th === 'jungle') { ctx.fillStyle = '#3a9a3a'; for (let x = p.x; x < p.x + p.w; x += 24) { ctx.beginPath(); ctx.arc(x + 12, p.y + 2, 10, Math.PI, 0); ctx.fill(); } }
        if (th === 'ice') { ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(p.x + 10, p.y + 4, p.w * 0.3, 3); }
        if (th === 'harbor' && p.h > 60) { ctx.fillStyle = '#5a3a1a'; for (let x = p.x + 40; x < p.x + p.w; x += 160) ctx.fillRect(x, p.y + p.h, 22, 200); }
      }
    }
  }

  // A crate, barrel or keg.
  drawObject(ob) {
    const ctx = this.ctx;
    ctx.save(); ctx.translate(ob.x, ob.y - ob.h / 2);
    ctx.strokeStyle = INK; ctx.lineWidth = 3;
    if (ob.type === 'crate') {
      ctx.fillStyle = '#c9a06a'; ctx.fillRect(-ob.w / 2, -ob.h / 2, ob.w, ob.h); ctx.strokeRect(-ob.w / 2, -ob.h / 2, ob.w, ob.h);
      ctx.beginPath(); ctx.moveTo(-ob.w / 2, -ob.h / 2); ctx.lineTo(ob.w / 2, ob.h / 2); ctx.moveTo(ob.w / 2, -ob.h / 2); ctx.lineTo(-ob.w / 2, ob.h / 2); ctx.stroke();
    } else if (ob.type === 'barrel') {
      ctx.rotate(ob.spin);
      ctx.fillStyle = '#8a5a2a'; ctx.beginPath(); ctx.ellipse(0, 0, ob.w / 2, ob.h / 2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#3a3a3a'; ctx.beginPath(); ctx.moveTo(-ob.w / 2 + 3, -ob.h / 4); ctx.lineTo(ob.w / 2 - 3, -ob.h / 4); ctx.moveTo(-ob.w / 2 + 3, ob.h / 4); ctx.lineTo(ob.w / 2 - 3, ob.h / 4); ctx.stroke();
    } else {
      ctx.fillStyle = '#c93a2a'; ctx.beginPath(); ctx.roundRect(-ob.w / 2, -ob.h / 2, ob.w, ob.h, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffe04a'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('!', 0, 2);
      ctx.strokeStyle = '#5a3a1a'; ctx.beginPath(); ctx.moveTo(0, -ob.h / 2); ctx.quadraticCurveTo(8, -ob.h / 2 - 10, 4, -ob.h / 2 - 16); ctx.stroke();
    }
    ctx.restore();
  }

  // ── Fighters ─────────────────────────────────────────────────────────

  // Draws one fighter, with a name tag, statuses and a shadow.
  drawOne(m, f) {
    const ctx = this.ctx;
    const p = f.rd.p;
    // Shadow on the floor.
    const fy = m.floor(f.x, f.y - 10);
    if (fy < 900) { ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(f.x, fy, 22 * f.size * Math.max(0.3, 1 - (fy - f.y) / 400), 6, 0, 0, Math.PI * 2); ctx.fill(); }
    const trail = COSMETICS.find(c => c.id === f.cos.trail)?.color;
    if (trail && (Math.abs(f.vx) > 200 || Math.abs(f.vy) > 300) && Math.random() < 0.6) {
      const c = trail === 'rainbow' ? `hsl(${(m.t * 300) % 360},90%,60%)` : trail;
      this.parts.push({ x: f.x, y: f.y - f.h / 2, vx: 0, vy: 0, life: 0.4, max: 0.4, size: 6, c, k: 'spark' });
    }
    for (const b of f.buffs) if (b.trailFx && Math.random() < 0.5) this.parts.push({ x: f.x, y: f.y - 4, vx: 0, vy: -30, life: 0.5, max: 0.5, size: 8, c: fxColors(b.trailFx)[0], c2: fxColors(b.trailFx)[1], k: 'smoke' });
    const aura = COSMETICS.find(c => c.id === f.cos.aura)?.color;
    const fade = f.buffs.some(b => b.fade) || (f.act?.under);
    const alpha = f.hp <= 0 ? Math.max(0.35, 1 - f.koT * 0.3) : fade ? 0.35 : f.inv > 0 && f.rag <= 0 && Math.floor(m.t * 20) % 2 ? 0.6 : 1;
    const formLook = f.form?.look || null;
    let tint = null;
    if (f.st.burn > 0) tint = '#ff6a1a';
    if (f.st.poison > 0) tint = '#8aff3a';
    if (f.st.slow > 0 && !tint) tint = '#7ab0ff';
    if (f.enrage) tint = '#ff2a2a';
    drawFighter(ctx, p, {
      look: f.def.look, size: f.size, face: f.face, t: m.t, alpha,
      awake: f.awake > 0 ? f.fruit.aw.color : null, aura: f.nerveOn && f.hasCrown && f.nerve.crown >= 4 ? '#ff3a3a' : aura,
      steel: f.nerveOn, keen: f.nerveOn, ko: f.hp <= 0, dizzy: f.st.stun > 0 || f.rag > 0, hurt: f.hurt > 0 || f.rag > 0,
      shout: f.castT > 0 || f.atkT > 0.2, angry: f.nerveOn || f.awake > 0, awakeEyes: f.awake > 0,
      form: formLook, formColor: f.fruit.look.c1, formColor2: f.fruit.look.c2, tint, frozen: f.st.freeze > 0,
    });
    if (f.act?.k === 'dash' && f.act.ball) { ctx.fillStyle = fxColors(f.act.fx)[0] + '88'; ctx.beginPath(); ctx.arc(f.x, f.y - f.h * 0.4, f.h * 0.42, 0, Math.PI * 2); ctx.fill(); }
    if (f.act?.k === 'counter') { ctx.strokeStyle = '#ffe04a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(f.x, f.y - f.h / 2, f.h * 0.6, 0, Math.PI * 2); ctx.stroke(); }
    if (f.guard) { ctx.strokeStyle = 'rgba(150,180,255,0.8)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(f.x + f.face * 10, f.y - f.h / 2, f.h * 0.55, -Math.PI / 2.5, Math.PI / 2.5); ctx.stroke(); }
    if (f.buffs.some(b => b.armor)) { ctx.strokeStyle = 'rgba(255,230,150,0.7)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(f.x, f.y - f.h / 2, f.h * 0.62, 0, Math.PI * 2); ctx.stroke(); }
    // Stun stars.
    if ((f.st.stun > 0 || f.st.freeze > 0) && f.hp > 0) {
      const h = p[J.head];
      for (let i = 0; i < 3; i++) { const a = m.t * 6 + i * 2.1; this.star(h.x + Math.cos(a) * 20, h.y - 22 + Math.sin(a) * 5, 5, f.st.freeze > 0 ? '#bff3ff' : '#ffe04a'); }
    }
    if (f.st.burn > 0 && Math.random() < 0.4) this.parts.push({ x: f.x + (Math.random() - 0.5) * f.w, y: f.y - Math.random() * f.h, vx: 0, vy: -80, life: 0.4, max: 0.4, size: 4, c: '#ff8a1a', k: 'spark' });
    if (f.st.poison > 0 && Math.random() < 0.25) this.parts.push({ x: f.x + (Math.random() - 0.5) * f.w, y: f.y - Math.random() * f.h, vx: 0, vy: -40, life: 0.6, max: 0.6, size: 5, c: '#8aff3a', k: 'bubble' });
    if (f.nerveOn && f.hasCrown && Math.random() < 0.08) this.lightning(f.x, f.y - f.h / 2, 40 * f.size, '#ff3a3a', 1);
    // Name tag above.
    if (f.hp > 0) {
      const tag = f.human ? (f.tag || 'P1') : f.boss ? '' : 'CPU';
      if (tag) {
        ctx.font = 'bold 15px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center';
        const y = f.y - f.h - 30 * f.size - 10;
        ctx.fillStyle = TEAM[f.team % 4]; ctx.strokeStyle = INK; ctx.lineWidth = 4;
        ctx.strokeText(tag, f.x, y); ctx.fillText(tag, f.x, y);
        ctx.beginPath(); ctx.moveTo(f.x - 6, y + 4); ctx.lineTo(f.x + 6, y + 4); ctx.lineTo(f.x, y + 11); ctx.fill();
      }
    }
  }

  // A little star (for stuns and knock-outs).
  star(x, y, r, c) {
    const ctx = this.ctx;
    ctx.fillStyle = c; ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
    ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); ctx.stroke();
  }

  // ── Move effects ─────────────────────────────────────────────────────

  // Draws one thing a move left in the fight.
  drawEnt(m, e) {
    const ctx = this.ctx;
    const [c1, c2, shape] = FX[e.fx] || FX.punch;
    const t = m.t;
    switch (e.type) {
      case 'proj': {
        if (e.delay > 0 && !e.anchor) {
          if (e.fall) { ctx.fillStyle = 'rgba(0,0,0,0.25)'; const fy = m.floor(e.x + 80, 0); ctx.beginPath(); ctx.ellipse(e.x + 80 + e.delay * 100, fy, e.r * (1 - e.delay), 5, 0, 0, Math.PI * 2); ctx.fill(); }
          return;
        }
        if (e.delay > 0) return;
        if (e.shadow) { const fy = m.floor(e.x, e.y); ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(e.x, fy, e.r * 1.2, 6, 0, 0, Math.PI * 2); ctx.fill(); }
        const ang = Math.atan2(e.vy, e.vx);
        this.shape(shape, e.x, e.y, e.r, c1, c2, ang, t, e.slash);
        if (Math.random() < 0.5) this.parts.push({ x: e.x, y: e.y, vx: -e.vx * 0.1, vy: -e.vy * 0.1, life: 0.3, max: 0.3, size: e.r * 0.5, c: c1, k: shape === 'blob' || e.fx === 'smoke' ? 'smoke' : 'spark' });
        break;
      }
      case 'beam': {
        if (e.ax === undefined) return;
        const k = Math.min(1, e.life * 8);
        ctx.save(); ctx.lineCap = 'round';
        if (e.slash) {
          ctx.strokeStyle = c1; ctx.lineWidth = e.w * 0.5 * k;
          ctx.beginPath(); ctx.moveTo(e.ax, e.ay); ctx.quadraticCurveTo((e.ax + e.bx) / 2, (e.ay + e.by) / 2 - 30, e.bx, e.by); ctx.stroke();
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = e.w * 0.15 * k; ctx.stroke();
        } else {
          for (const [w, c, a] of [[e.w * 1.6, c1, 0.3], [e.w, c1, 0.8], [e.w * 0.4, '#ffffff', 1]]) {
            ctx.globalAlpha = a * k; ctx.strokeStyle = e.fx === 'bolt' ? c : c; ctx.lineWidth = w * (1 + Math.sin(t * 40) * 0.08);
            ctx.beginPath(); ctx.moveTo(e.ax, e.ay);
            if (e.fx === 'bolt') { for (let i = 1; i < 8; i++) ctx.lineTo(e.ax + (e.bx - e.ax) * i / 8 + (Math.random() - 0.5) * 20, e.ay + (e.by - e.ay) * i / 8 + (Math.random() - 0.5) * 20); }
            ctx.lineTo(e.bx, e.by); ctx.stroke();
          }
        }
        ctx.restore();
        if (Math.random() < 0.6) { const q = Math.random(); this.parts.push({ x: e.ax + (e.bx - e.ax) * q, y: e.ay + (e.by - e.ay) * q, vx: (Math.random() - 0.5) * 100, vy: (Math.random() - 0.5) * 100, life: 0.3, max: 0.3, size: 4, c: c2, k: 'spark' }); }
        break;
      }
      case 'wave': {
        ctx.save(); ctx.globalAlpha = Math.min(1, e.life * 3);
        const g = ctx.createLinearGradient(e.x, e.y - e.h, e.x, e.y); g.addColorStop(0, c2); g.addColorStop(1, c1);
        ctx.fillStyle = g; ctx.strokeStyle = INK; ctx.lineWidth = 3;
        const by = e.air ? e.y + e.h / 2 : e.y;
        ctx.beginPath(); ctx.moveTo(e.x - e.dir * 50, by);
        ctx.quadraticCurveTo(e.x - e.dir * 20, by - e.h * 1.1, e.x + e.dir * 30, by - e.h * 0.4 + Math.sin(t * 20) * 4);
        ctx.quadraticCurveTo(e.x + e.dir * 20, by - e.h * 0.2, e.x + e.dir * 34, by);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();
        if (Math.random() < 0.7) this.parts.push({ x: e.x, y: (e.air ? e.y : e.y - e.h * Math.random()), vx: -e.dir * 60, vy: -80, life: 0.4, max: 0.4, size: 5, c: c1, k: 'spark' });
        break;
      }
      case 'burst': {
        const k = 1 - Math.max(0, e.delay) / (e.maxDelay || 0.12);
        ctx.strokeStyle = c1; ctx.lineWidth = 4; ctx.globalAlpha = 0.7;
        ctx.beginPath(); ctx.arc(e.x, e.y, e.r * (0.2 + 0.2 * k), 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
        break;
      }
      case 'pull': {
        ctx.save(); ctx.translate(e.x, e.y);
        for (let i = 0; i < 5; i++) {
          ctx.strokeStyle = i % 2 ? c1 : c2; ctx.lineWidth = 4; ctx.globalAlpha = 0.6;
          ctx.beginPath(); for (let a = 0; a < Math.PI * 3; a += 0.25) { const rr = e.r * (1 - a / (Math.PI * 3)); ctx.lineTo(Math.cos(a + t * 5 + i * 1.25) * rr, Math.sin(a + t * 5 + i * 1.25) * rr * 0.8); } ctx.stroke();
        }
        ctx.globalAlpha = 1; ctx.fillStyle = e.fx === 'dark' ? '#0a0010' : c1; ctx.beginPath(); ctx.arc(0, 0, 18 + Math.sin(t * 10) * 4, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        break;
      }
      case 'zone': {
        const bottom = e.y;
        const x = e.x - e.w / 2, y = bottom - e.h;
        ctx.save(); ctx.globalAlpha = 0.28 * Math.min(1, e.life * 2);
        const g = ctx.createLinearGradient(0, y, 0, bottom); g.addColorStop(0, c2); g.addColorStop(1, c1);
        ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(x, y, e.w, e.h, 16); ctx.fill();
        ctx.globalAlpha = 0.6 * Math.min(1, e.life * 2); ctx.strokeStyle = c1; ctx.lineWidth = 3; ctx.setLineDash([12, 8]); ctx.lineDashOffset = -t * 40; ctx.stroke(); ctx.setLineDash([]);
        ctx.restore();
        if (Math.random() < Math.min(1, e.w * e.h / 40000)) this.parts.push({ x: x + Math.random() * e.w, y: y + Math.random() * e.h, vx: 0, vy: e.lift ? -300 : -30, life: 0.6, max: 0.6, size: shape === 'blob' ? 14 : 4, c: Math.random() < 0.5 ? c1 : c2, k: shape === 'blob' ? 'smoke' : 'spark' });
        break;
      }
      case 'strike': {
        const k = 1 - e.delay / (e.maxDelay || 0.5);
        ctx.save();
        ctx.strokeStyle = e.team === -9 ? '#ff3a3a' : c1; ctx.lineWidth = 3; ctx.globalAlpha = 0.5 + Math.sin(t * 30) * 0.3;
        if (e.from === 'slash') { ctx.beginPath(); ctx.arc(e.x, e.y, e.r * k, 0, Math.PI * 2); ctx.stroke(); }
        else {
          ctx.beginPath(); ctx.ellipse(e.x, e.y, e.r, e.r * 0.25, 0, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = (e.team === -9 ? '#ff3a3a' : c1) + '44'; ctx.beginPath(); ctx.ellipse(e.x, e.y, e.r * k, e.r * 0.25 * k, 0, 0, Math.PI * 2); ctx.fill();
          if (e.from === 'sky') { ctx.globalAlpha = 0.15 * k; ctx.fillStyle = c1; ctx.fillRect(e.x - e.r * 0.5, -200, e.r, e.y + 200); }
        }
        ctx.restore();
        break;
      }
      case 'grab': {
        const f = e.owner;
        if (!f || e.tx === undefined) return;
        const hx = f.x + f.face * 26 * f.size, hy = f.y - 58 * f.size;
        ctx.save(); ctx.lineCap = 'round';
        ctx.strokeStyle = INK; ctx.lineWidth = 11;
        ctx.beginPath(); ctx.moveTo(hx, hy); ctx.quadraticCurveTo((hx + e.tx) / 2, (hy + e.ty) / 2 - 20 + Math.sin(t * 20) * 6, e.tx, e.ty); ctx.stroke();
        ctx.strokeStyle = e.fx === 'chain' ? '#9a9aaa' : c1; ctx.lineWidth = 7;
        if (e.fx === 'chain') ctx.setLineDash([8, 4]);
        ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = c2; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(e.tx, e.ty, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.restore();
        break;
      }
      case 'wall': {
        ctx.save();
        ctx.globalAlpha = Math.min(1, e.life * 2) * (['ice', 'glass'].includes(e.fx) ? 0.75 : 1);
        ctx.fillStyle = c1; ctx.strokeStyle = INK; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.roundRect(e.x - e.w / 2, e.y - e.h, e.w, e.h, 6); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = c2; ctx.lineWidth = 2;
        for (let y = e.y - e.h + 16; y < e.y; y += 22) { ctx.beginPath(); ctx.moveTo(e.x - e.w / 2 + 5, y); ctx.lineTo(e.x + e.w / 2 - 5, y + 6); ctx.stroke(); }
        if (e.thorny) { ctx.fillStyle = '#c93a6a'; for (let y = e.y - e.h + 10; y < e.y; y += 20) for (const sx of [-1, 1]) { ctx.beginPath(); ctx.moveTo(e.x + sx * e.w / 2, y); ctx.lineTo(e.x + sx * (e.w / 2 + 10), y + 5); ctx.lineTo(e.x + sx * e.w / 2, y + 10); ctx.fill(); } }
        ctx.restore();
        break;
      }
      case 'orbit': {
        if (e.cx === undefined) return;
        for (let i = 0; i < e.cnt; i++) { const a = e.ang + i * Math.PI * 2 / e.cnt; this.shape(shape, e.cx + Math.cos(a) * e.r, e.cy + Math.sin(a) * e.r * 0.8, e.size, c1, c2, a + Math.PI / 2, t); }
        break;
      }
      case 'minion': drawMinion(ctx, e, t, e.owner?.def.look); break;
      case 'trap': {
        ctx.save(); ctx.globalAlpha = e.arm > 0 ? 0.5 : 0.8 + Math.sin(t * 8) * 0.2;
        ctx.fillStyle = c1; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.ellipse(e.x, e.y - 6, 20, 9, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = c2; ctx.beginPath(); ctx.arc(e.x, e.y - 8, 5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = c1; ctx.globalAlpha = 0.25; ctx.beginPath(); ctx.ellipse(e.x, e.y - 6, e.r * 0.6, e.r * 0.15, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
        break;
      }
      default: break;
    }
  }

  // Draws a projectile shape: orb, shard, bolt, crescent, star, ring, blob,
  // bubble, rock, void, card or coin.
  shape(kind, x, y, r, c1, c2, ang, t, slash) {
    const ctx = this.ctx;
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    if (slash && kind !== 'crescent') kind = 'crescent';
    switch (kind) {
      case 'shard': ctx.fillStyle = c1; ctx.beginPath(); ctx.moveTo(r * 1.6, 0); ctx.lineTo(-r * 0.6, -r * 0.6); ctx.lineTo(-r, 0); ctx.lineTo(-r * 0.6, r * 0.6); ctx.closePath(); ctx.fill(); ctx.stroke(); break;
      case 'bolt': ctx.strokeStyle = c1; ctx.lineWidth = r * 0.6; ctx.beginPath(); ctx.moveTo(-r * 1.5, 0); for (let i = -1; i <= 2; i++) ctx.lineTo(i * r * 0.5, (Math.random() - 0.5) * r * 1.4); ctx.stroke(); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(r * 0.6, 0, r * 0.5, 0, Math.PI * 2); ctx.fill(); break;
      case 'crescent': ctx.fillStyle = c1; ctx.beginPath(); ctx.arc(0, 0, r * 1.3, -Math.PI / 2, Math.PI / 2); ctx.arc(-r * 0.5, 0, r * 1.1, Math.PI / 2, -Math.PI / 2, true); ctx.closePath(); ctx.fill(); ctx.stroke(); break;
      case 'star': ctx.rotate(t * 8); ctx.fillStyle = c1; ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, rr = i % 2 ? r * 0.5 : r * 1.2; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); ctx.stroke(); break;
      case 'ring': ctx.strokeStyle = c1; ctx.lineWidth = r * 0.35; for (let i = 0; i < 3; i++) { ctx.globalAlpha = 1 - i * 0.3; ctx.beginPath(); ctx.arc(-i * r * 0.5, 0, r * (1 - i * 0.2), -1.1, 1.1); ctx.stroke(); } break;
      case 'blob': ctx.fillStyle = c1; ctx.beginPath(); for (let a = 0; a < Math.PI * 2; a += 0.5) { const rr = r * (1 + Math.sin(a * 3 + t * 10) * 0.15); ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = c2; ctx.beginPath(); ctx.arc(-r * 0.3, -r * 0.3, r * 0.3, 0, Math.PI * 2); ctx.fill(); break;
      case 'bubble': ctx.fillStyle = c1 + 'aa'; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = c2; ctx.stroke(); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(-r * 0.35, -r * 0.35, r * 0.25, 0, Math.PI * 2); ctx.fill(); break;
      case 'rock': ctx.rotate(t * 5); ctx.fillStyle = c1; ctx.beginPath(); for (let i = 0; i < 7; i++) { const a = i * Math.PI * 2 / 7, rr = r * (0.8 + (i % 3) * 0.12); ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = c2; ctx.beginPath(); ctx.arc(r * 0.2, r * 0.2, r * 0.25, 0, Math.PI * 2); ctx.fill(); break;
      case 'void': ctx.fillStyle = '#0a0010'; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = c2; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, r * (1.15 + Math.sin(t * 12) * 0.1), 0, Math.PI * 2); ctx.stroke(); break;
      case 'card': ctx.rotate(t * 14); ctx.fillStyle = c1; ctx.fillRect(-r * 0.8, -r * 1.1, r * 1.6, r * 2.2); ctx.strokeRect(-r * 0.8, -r * 1.1, r * 1.6, r * 2.2); ctx.fillStyle = c2; ctx.beginPath(); ctx.arc(0, 0, r * 0.4, 0, Math.PI * 2); ctx.fill(); break;
      case 'coin': ctx.scale(Math.abs(Math.cos(t * 12)) + 0.2, 1); ctx.fillStyle = c1; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.fillStyle = c2; ctx.fillRect(-r * 0.15, -r * 0.5, r * 0.3, r); break;
      default: {
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.5);
        g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, c2); g.addColorStop(0.7, c1); g.addColorStop(1, c1 + '00');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r * 1.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = c1; ctx.beginPath(); ctx.arc(0, 0, r * 0.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = c2; ctx.beginPath(); ctx.arc(-r * 0.2, -r * 0.2, r * 0.35, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }

  // Draws every particle and floating number.
  drawParts() {
    const ctx = this.ctx;
    for (const p of this.parts) {
      const a = Math.max(0, p.life / p.max);
      ctx.globalAlpha = a;
      if (p.k === 'ring') { ctx.strokeStyle = p.c; ctx.lineWidth = 6 * a + 1; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.1 - a * 0.9), 0, Math.PI * 2); ctx.stroke(); }
      else if (p.k === 'smoke') { ctx.fillStyle = p.c; ctx.globalAlpha = a * 0.5; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill(); }
      else if (p.k === 'bolt') { ctx.strokeStyle = p.c; ctx.lineWidth = p.size; ctx.beginPath(); for (const [x, y] of p.pts) ctx.lineTo(x, y); ctx.stroke(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.stroke(); }
      else if (p.k === 'star') this.star(p.x, p.y, p.size * 2, p.c);
      else if (p.k === 'chunk') { ctx.fillStyle = p.c; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot + p.life * 10); ctx.fillRect(-p.size, -p.size / 2, p.size * 2, p.size); ctx.restore(); }
      else if (p.k === 'bubble') { ctx.strokeStyle = p.c; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.stroke(); }
      else if (p.k === 'plus') { ctx.fillStyle = p.c; ctx.fillRect(p.x - p.size, p.y - p.size * 0.3, p.size * 2, p.size * 0.6); ctx.fillRect(p.x - p.size * 0.3, p.y - p.size, p.size * 0.6, p.size * 2); }
      else if (p.k === 'skycol' || p.k === 'groundcol') {
        const w = p.size * (0.4 + a);
        const top = p.k === 'skycol' ? -300 : p.y - p.size * 4;
        const g = ctx.createLinearGradient(p.x - w, 0, p.x + w, 0); g.addColorStop(0, p.c + '00'); g.addColorStop(0.5, '#ffffff'); g.addColorStop(1, p.c + '00');
        ctx.fillStyle = p.c; ctx.fillRect(p.x - w, top, w * 2, p.y - top);
        ctx.fillStyle = g; ctx.fillRect(p.x - w * 0.6, top, w * 1.2, p.y - top);
      } else if (p.k === 'slashmark') { ctx.strokeStyle = p.c; ctx.lineWidth = 8 * a; ctx.beginPath(); ctx.moveTo(p.x - p.size, p.y - p.size * 0.6); ctx.lineTo(p.x + p.size, p.y + p.size * 0.6); ctx.stroke(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3 * a; ctx.stroke(); }
      else { ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
    for (const t of this.texts) {
      const a = Math.min(1, t.life / t.max * 2);
      ctx.globalAlpha = a;
      const size = t.huge ? 54 : t.big ? 30 : t.small ? 15 : 21;
      ctx.font = `900 ${size}px "Trebuchet MS", "Arial Black", sans-serif`; ctx.textAlign = 'center';
      ctx.strokeStyle = INK; ctx.lineWidth = size / 5; ctx.lineJoin = 'round';
      ctx.strokeText(t.s, t.x, t.y); ctx.fillStyle = t.c; ctx.fillText(t.s, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }

  // ── The HUD ──────────────────────────────────────────────────────────

  // Health, energy, awakening, Nerve, fruit, the timer, ability bars and banners.
  drawHud(m, opts) {
    const ctx = this.ctx;
    const W = this.w, H = this.h;
    const small = W < 700 || H < 500;
    const fs = m.fighters.filter(f => !(f.boss && f.team !== 0));
    const panels = Math.min(fs.length, 6);
    const pw = Math.min(small ? 170 : 260, (W - 140) / Math.min(panels, small ? 2 : 4));
    const left = fs.filter(f => f.team === 0), right = fs.filter(f => f.team !== 0);
    const drawSide = (list, isLeft) => list.slice(0, small ? 2 : 3).forEach((f, i) => this.panel(f, isLeft ? 10 : W - pw - 10, 10 + i * (small ? 52 : 70), pw, small, m));
    drawSide(left, true); drawSide(right, false);
    // Timer.
    if (!m.opts.training && !m.opts.endless) {
      const tt = Math.ceil(m.timer);
      ctx.font = `900 ${small ? 26 : 38}px "Trebuchet MS", sans-serif`; ctx.textAlign = 'center';
      ctx.fillStyle = '#1a1420cc'; ctx.beginPath(); ctx.roundRect(W / 2 - 40, 6, 80, small ? 38 : 50, 10); ctx.fill();
      ctx.fillStyle = tt <= 10 ? '#ff5a4a' : '#ffffff'; ctx.fillText(String(tt), W / 2, small ? 36 : 45);
    }
    if (opts.label) {
      ctx.font = `bold ${small ? 13 : 16}px "Trebuchet MS", sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = '#ffffff'; ctx.strokeStyle = INK; ctx.lineWidth = 4;
      const y = m.opts.training || m.opts.endless ? 26 : (small ? 60 : 74);
      ctx.strokeText(opts.label, W / 2, y); ctx.fillText(opts.label, W / 2, y);
    }
    // Boss health bar.
    const boss = m.fighters.find(f => f.boss && f.team !== 0);
    if (boss) {
      const bw = Math.min(W - 40, 700), bx = (W - bw) / 2, by = H - (opts.touch ? 26 : 40);
      ctx.fillStyle = '#1a1420dd'; ctx.beginPath(); ctx.roundRect(bx - 6, by - 26, bw + 12, 42, 8); ctx.fill();
      ctx.fillStyle = '#3a0a0a'; ctx.fillRect(bx, by, bw, 12);
      ctx.fillStyle = boss.enrage ? '#ff2a2a' : '#c93a3a'; ctx.fillRect(bx, by, bw * Math.max(0, boss.hp / boss.maxHp), 12);
      ctx.font = 'bold 15px "Trebuchet MS", sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#ffffff';
      ctx.fillText(`${boss.name}  ·  ${boss.def.title}`, bx, by - 8);
      ctx.textAlign = 'right'; ctx.fillText(`${Math.max(0, Math.ceil(boss.hp))} / ${boss.maxHp}`, bx + bw, by - 8);
    }
    // Ability bars for people playing with keys (phones show the buttons instead).
    if (!opts.touch) for (const f of m.fighters.filter(f => f.human)) this.abilityBar(m, f, f.tag === 'P2' ? W - 10 : 10, H - (boss ? 108 : 70), f.tag === 'P2', small, opts.keys?.[f.tag]);
    // A move's name across the screen.
    if (this.banner) {
      const b = this.banner;
      const k = Math.min(1, (b.max - b.life) * 6) * Math.min(1, b.life * 3);
      const y = H * 0.3;
      ctx.save(); ctx.globalAlpha = k;
      ctx.fillStyle = '#1a1420cc'; ctx.fillRect(0, y - 34, W, 60);
      ctx.fillStyle = b.color; ctx.fillRect(0, y - 34, W, 4); ctx.fillRect(0, y + 22, W, 4);
      ctx.font = `900 ${small ? 24 : 36}px "Trebuchet MS", "Arial Black", sans-serif`; ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = b.color; ctx.lineWidth = 2;
      const x = W / 2 + (1 - k) * 80;
      ctx.fillText(b.text.toUpperCase() + '!', x, y + 8); ctx.strokeText(b.text.toUpperCase() + '!', x, y + 8);
      drawFruit(ctx, b.fruit.look, x - ctx.measureText(b.text + '!!').width / 2 - 30, y - 4, 18, 0);
      ctx.restore();
    }
  }

  // One fighter's panel: portrait, name, health, energy, awakening, Nerve, fruit.
  panel(f, x, y, w, small, m) {
    const ctx = this.ctx;
    const h = small ? 46 : 62;
    const banner = COSMETICS.find(c => c.id === f.cos.banner)?.color || TEAM[f.team % 4];
    ctx.fillStyle = '#1a1420dd'; ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill();
    ctx.fillStyle = f.human ? banner : TEAM[f.team % 4]; ctx.fillRect(x, y + 6, 5, h - 12);
    drawFruit(ctx, f.fruit.look, x + 24, y + h / 2, small ? 13 : 17, m.t);
    const tx = x + (small ? 42 : 48);
    const bw = w - (tx - x) - 10;
    ctx.font = `bold ${small ? 11 : 14}px "Trebuchet MS", sans-serif`; ctx.textAlign = 'left'; ctx.fillStyle = '#ffffff';
    const tag = f.human ? (f.tag || 'P1') : 'CPU';
    ctx.fillText(`${tag} ${f.name}`.slice(0, small ? 18 : 28), tx, y + (small ? 13 : 17));
    // Health with a red "lag" bar that catches up.
    const hp = Math.max(0, f.hp) / f.maxHp;
    const shown = this.hpShown.get(f) ?? hp;
    const lag = shown > hp ? shown - (shown - hp) * 0.04 : hp;
    this.hpShown.set(f, lag);
    const hy = y + (small ? 18 : 23);
    ctx.fillStyle = '#3a1a1a'; ctx.fillRect(tx, hy, bw, small ? 8 : 11);
    ctx.fillStyle = '#ff9a6a'; ctx.fillRect(tx, hy, bw * lag, small ? 8 : 11);
    ctx.fillStyle = hp > 0.5 ? '#5fd068' : hp > 0.25 ? '#ffcf3a' : '#ff4a3a'; ctx.fillRect(tx, hy, bw * hp, small ? 8 : 11);
    if (!small) { ctx.font = 'bold 10px sans-serif'; ctx.fillStyle = '#ffffff'; ctx.textAlign = 'right'; ctx.fillText(String(Math.max(0, Math.ceil(f.hp))), tx + bw - 2, hy + 9); ctx.textAlign = 'left'; }
    // Energy.
    const ey = hy + (small ? 11 : 14);
    ctx.fillStyle = '#1a2a3a'; ctx.fillRect(tx, ey, bw * 0.62, small ? 5 : 7);
    ctx.fillStyle = f.nerveOn ? '#8a9aff' : '#4ac9ff'; ctx.fillRect(tx, ey, bw * 0.62 * f.en / 100, small ? 5 : 7);
    // Awakening meter.
    const ax = tx + bw * 0.66, aw = bw * 0.34;
    ctx.fillStyle = '#2a1a3a'; ctx.fillRect(ax, ey, aw, small ? 5 : 7);
    const full = f.aw >= 100 || f.awake > 0;
    ctx.fillStyle = full ? (Math.floor(m.t * 6) % 2 ? '#ffffff' : f.fruit.aw.color) : '#b25cff';
    ctx.fillRect(ax, ey, aw * (f.awake > 0 ? f.awake / 12 : f.aw / 100), small ? 5 : 7);
    if (!small) {
      // Nerve lights: K S C.
      const ny = ey + 11;
      ctx.font = 'bold 10px sans-serif';
      const lights = [['K', '#5ae0ff', f.nerveOn], ['S', '#8a9aff', f.nerveOn]];
      if (f.hasCrown) lights.push(['C', '#ff4a4a', f.crownCd <= 0]);
      lights.forEach(([l, c, on], i) => { ctx.fillStyle = on ? c : '#4a4a5a'; ctx.beginPath(); ctx.arc(tx + 6 + i * 16, ny + 4, 6, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#1a1420'; ctx.textAlign = 'center'; ctx.fillText(l, tx + 6 + i * 16, ny + 8); });
      ctx.textAlign = 'left'; ctx.fillStyle = '#c9c9d9'; ctx.font = '10px sans-serif';
      ctx.fillText(f.awake > 0 ? 'AWAKENED!' : f.aw >= 100 ? 'AWAKEN READY' : f.fruit.name, tx + 56, ny + 8);
    }
  }

  // A person's five move buttons with their keys and cooldowns.
  abilityBar(m, f, x, y, alignRight, small, keys) {
    const ctx = this.ctx;
    const sz = small ? 38 : 50, gap = 6;
    const total = 5 * sz + 4 * gap;
    const x0 = alignRight ? x - total : x;
    const labels = keys || ['K', 'L', 'U', 'I', 'O'];
    for (let s = 0; s < 5; s++) {
      const mv = moveFor(f, s);
      const bx = x0 + s * (sz + gap);
      const cd = f.cds[s];
      const can = f.en >= mv.cost || m.opts.infiniteEnergy;
      const [c1, c2] = fxColors(mv.fx);
      ctx.fillStyle = '#1a1420dd'; ctx.beginPath(); ctx.roundRect(bx, y, sz, sz, 8); ctx.fill();
      ctx.fillStyle = s === 4 ? '#3a2a10' : '#2a2a3a'; ctx.beginPath(); ctx.roundRect(bx + 3, y + 3, sz - 6, sz - 6, 6); ctx.fill();
      this.icon(mv, bx + sz / 2, y + sz / 2, sz * 0.32, c1, c2, m.t);
      if (cd > 0) {
        const full = mv.cd || 1;
        ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.beginPath(); ctx.moveTo(bx + sz / 2, y + sz / 2);
        ctx.arc(bx + sz / 2, y + sz / 2, sz * 0.6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, cd / full)); ctx.closePath(); ctx.fill();
        ctx.font = `bold ${small ? 13 : 16}px sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = '#ffffff'; ctx.fillText(cd.toFixed(cd < 1 ? 1 : 0), bx + sz / 2, y + sz / 2 + 6);
      } else if (!can) { ctx.fillStyle = 'rgba(30,60,120,0.6)'; ctx.fillRect(bx + 3, y + 3, sz - 6, sz - 6); }
      ctx.strokeStyle = s === 4 ? '#ffcf3a' : cd > 0 ? '#4a4a5a' : '#ffffff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(bx, y, sz, sz, 8); ctx.stroke();
      ctx.font = `bold ${small ? 10 : 11}px sans-serif`; ctx.textAlign = 'left'; ctx.fillStyle = '#ffe07a';
      ctx.fillText(labels[s], bx + 4, y + 12);
    }
    if (!small) {
      ctx.font = 'bold 12px "Trebuchet MS", sans-serif'; ctx.textAlign = alignRight ? 'right' : 'left'; ctx.fillStyle = '#ffffff'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
      const txt = `${f.fruit.name}${f.awake > 0 ? ' · AWAKENED' : ''}`;
      ctx.strokeText(txt, alignRight ? x : x, y - 6); ctx.fillText(txt, alignRight ? x : x, y - 6);
    }
  }

  // A small picture for a move (its kind, in its colours).
  icon(mv, x, y, r, c1, c2, t) {
    const ctx = this.ctx;
    const k = mv.k;
    const sh = { shot: 'orb', beam: 'bolt', dash: 'crescent', slam: 'rock', wave: 'crescent', burst: 'ring', pull: 'void', zone: 'blob', rain: 'star', strike: 'bolt', grab: 'shard', blink: 'star', buff: 'ring', summon: 'blob', wall: 'card', orbit: 'star', hit: 'crescent', spin: 'ring', form: 'star', counter: 'ring', trap: 'coin' }[k] || 'orb';
    this.shape(sh, x, y, r, c1, c2, k === 'slam' || k === 'strike' ? Math.PI / 2 : 0, t * 0.2);
  }
}
