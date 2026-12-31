// Starts the game and runs it: the save, who is playing, the screens, and
// the fight loop (fixed 1/60 s steps, the computer's and players' buttons,
// the practice dummy, rounds, waves and the rewards at the end).
import { Match, DT, PLAYER_HP, BOSS_HP } from './sim.js';
import { Ragdoll } from './physics.js';
import { think } from './ai.js';
import { moveFor } from './moves.js';
import { Run, MODES } from './modes.js';
import { Renderer } from './render.js';
import { FIGHTER_BY_ID } from './data/fighters.js';
import { FRUIT_BY_ID } from './data/fruits.js';
import { recordMatch, masteryLevel, nerveLevels } from './progress.js';
import { loadSave, storeSave, wipeSave } from './save.js';
import { startCloud } from './cloud.js';
import { startInput, readPlayer, setFighting, isTouch, buildTouch, updateTouch, keyLabels, setKeys, padCount, mouseAt } from './input.js';
import { h } from './ui.js';
import * as audio from './audio.js';
import * as screens from './screens.js';

const canvas = document.getElementById('game');
const R = new Renderer(canvas);

// Everything the screens need: the save, who is playing, and what to do.
const app = {
  save: loadSave(),
  player: null,
  setup: null,
  run: null,
  dailyShown: false,

  // Shows a screen by name.
  go(name, arg) {
    stopFight();
    document.body.classList.remove('fighting');
    audio.music(app.save.settings.music, 0);
    (screens[name] || screens.title)(app, arg);
  },

  // Keeps the save (in this browser, and on the account if Premium).
  persist() { storeSave(app.save); },

  // Starts over from a fresh save.
  wipe() { app.save = wipeSave(); app.setupMode('duel'); app.go('title'); },

  // Turns sound, music, shake and number settings into action.
  applySettings() {
    const st = app.save.settings;
    audio.setVolume(st.sound ? 0.7 : 0, st.music ? 0.4 : 0);
    R.settings.shake = st.shake; R.settings.numbers = st.numbers;
    setKeys(st.keys);
  },

  // Gets the setup screen ready for a mode, from the player's picks.
  setupMode(mode) {
    const s = app.save;
    const prev = app.setup || {};
    app.setup = {
      mode,
      p1: { fighter: s.equip.fighter, fruit: s.equip.fruit },
      p2: prev.p2 || { fighter: 'vela', fruit: 'ember' },
      opp: prev.opp || { fighter: 'random', fruit: 'random' },
      p2on: mode === 'versus' ? true : (prev.p2on && ['team', 'random'].includes(mode)) || false,
      arena: prev.arena || 'random', rounds: prev.rounds || 2, teamSize: prev.teamSize || 2,
      cpu: s.settings.difficulty ?? 1, dummy: prev.dummy || 'stand', infinite: prev.infinite ?? true, noCooldown: prev.noCooldown ?? true,
    };
    if (mode === 'watch') app.setup.p1 = { fighter: 'random', fruit: 'random' };
  },

  // Starts a run of the mode set up on the setup screen.
  start() {
    const c = app.setup;
    const cfg = { ...c, p2: c.p2on || c.mode === 'versus' ? c.p2 : null, opp: { ...c.opp, cpu: c.cpu }, seed: Date.now() };
    app.run = new Run(cfg, spec);
    app.nextMatch();
  },

  // The same run again.
  again() { if (app.run) { app.run = new Run({ ...app.run.cfg, seed: Date.now() }, spec); app.nextMatch(); } else app.go('title'); },

  // Starts the run's next match.
  nextMatch() { startMatch(app.run.nextMatch()); },

  // Leaves a run without rewards.
  quitRun() { app.run = null; app.go('title'); },
};

// Builds one fighter for a Match. who: 'p1', 'p2', 'dummy' or a computer level.
function spec(fighterId, fruitId, who) {
  const def = FIGHTER_BY_ID[fighterId] || FIGHTER_BY_ID.kip;
  const fruit = FRUIT_BY_ID[fruitId] ? fruitId : def.fruit;
  const s = app.save;
  const two = !!app.run?.cfg.p2 || app.setup?.mode === 'versus' || app.setup?.p2on;
  if (who === 'p1') {
    return { def, fruit, human: true, tag: 'P1', hpMul: PLAYER_HP, mastery: masteryLevel(s.mastery[fruit]), nerve: nerveLevels(s), crown: s.crown, cosmetics: { trail: s.cosm.trail, aura: s.cosm.aura, banner: s.cosm.banner }, pad: 0, keys: two ? 'P1' : 'solo' };
  }
  if (who === 'p2') return { def, fruit, human: true, tag: 'P2', hpMul: PLAYER_HP, mastery: 3, nerve: { keen: 3, steel: 3, crown: 3 }, cosmetics: { banner: 'banner_blue' }, pad: 1, keys: 'P2' };
  if (who === 'dummy') return { def, fruit, cpu: null, mastery: 0 };
  const lv = Math.max(0, Math.min(3, who | 0));
  return { def, fruit, cpu: lv, mastery: lv * 2, nerve: { keen: 1 + lv, steel: 1 + lv, crown: 1 + lv }, hpMul: def.boss ? BOSS_HP : 1 };
}

// ── The fight ──────────────────────────────────────────────────────────

const F = { m: null, phase: 'off', t: 0, acc: 0, last: 0, raf: 0, paused: false, slow: 0, specs: [], label: '' };

// Starts one match from a Run's options.
function startMatch(opts) {
  const run = app.run;
  F.specs = opts.fighters;
  F.m = new Match({ ...opts, timer: 99 });
  F.m.fighters.forEach((f, i) => { f.keys = opts.fighters[i]?.keys; f.pad = opts.fighters[i]?.pad; });
  F.phase = 'intro'; F.t = 0; F.acc = 0; F.paused = false; F.slow = 0;
  F.label = `${MODES.find(m => m.id === run.mode).name} · ${run.stageName()}`;
  R.parts = []; R.texts = []; R.banner = null; R.hpShown = new Map();
  document.getElementById('screen').textContent = '';
  document.body.classList.add('fighting');
  const touchOn = useTouch();
  document.body.classList.toggle('touch', touchOn);
  document.body.classList.toggle('aiming', !!app.save.settings.aim && !touchOn);
  if (touchOn) buildTouch(document.getElementById('touch'));
  setFighting(true);
  audio.music(app.save.settings.music, 1);
  F.last = performance.now();
  cancelAnimationFrame(F.raf);
  F.raf = requestAnimationFrame(frame);
}

// True if the phone controls should show.
function useTouch() {
  const t = app.save.settings.touch;
  return t === 'on' || (t === 'auto' && isTouch());
}

// Stops the fight loop (going back to the menus).
function stopFight() {
  cancelAnimationFrame(F.raf);
  F.phase = 'off';
  setFighting(false);
  document.body.classList.remove('touch');
  document.getElementById('touch').textContent = '';
  closePause();
}

// One frame of the page: steps the fight as many times as the time passed
// needs, then draws it.
function frame(now) {
  F.raf = requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - F.last) / 1000);
  F.last = now;
  const m = F.m;
  if (!m) return;
  R.resize();
  if (!F.paused) {
    F.t += dt;
    const speed = F.slow > 0 ? 0.35 : m.over ? 0.5 : 1;
    F.slow = Math.max(0, F.slow - dt);
    F.acc += dt * speed;
    let steps = 0;
    while (F.acc >= DT && steps < 6) { F.acc -= DT; steps++; tick(m); }
    R.stepFx(dt * speed);
    R.aim(m, dt);
  }
  R.draw(m, { touch: document.body.classList.contains('touch'), keys: { P1: keyLabels(F.m.fighters.find(f => f.tag === 'P1')?.keys || 'solo'), P2: keyLabels('P2') }, label: F.label });
  drawOverlay();
  const me = m.fighters.find(f => f.human && f.tag === 'P1');
  if (me && document.body.classList.contains('touch')) {
    updateTouch(me, [0, 1, 2, 3, 4].map(s => shortName(moveFor(me, s).n, s)), me.cds, { awaken: me.aw >= 100 && me.awake <= 0, nerve: me.nerveOn });
  }
}

// A move's name made short enough for a phone button.
function shortName(n, s) {
  if (s === 4) return 'ULT';
  const w = n.split(' ')[0];
  return w.length > 7 ? w.slice(0, 6) + '.' : w;
}

// One fixed step of the fight.
function tick(m) {
  if (F.phase === 'intro') {
    if (F.t > 1.6) { F.phase = 'fight'; R.texts.push({ x: R.cam.x, y: R.cam.y - 80, s: 'FIGHT!', c: '#ffcf3a', life: 1, max: 1, vy: -20, big: true, huge: true }); audio.play({ t: 'end' }); }
    m.step([]);
    m.timer = 99;
    consume(m);
    return;
  }
  const inputs = m.fighters.map(f => inputFor(m, f));
  m.step(inputs);
  const msg = app.run.tick(m);
  if (msg) { R.bannerOn(msg, m.fighters[0]); }
  if (app.run.mode === 'training') keepTraining(m);
  consume(m);
  if (m.over) {
    if (F.phase !== 'end') { F.phase = 'end'; F.endT = F.t; }
    if (F.t - F.endT > 2.6) roundDone(m);
  }
}

// Plays and shows everything that happened this step, then forgets it.
function consume(m) {
  R.takeEvents(m);
  for (const e of m.events) {
    audio.play(e);
    if (e.t === 'dodge' && e.slow) F.slow = 0.45;
  }
  m.events.length = 0;
}

// The buttons fighter f holds this step.
function inputFor(m, f) {
  if (f.human) {
    const inp = readPlayer(f.keys || 'solo', f.pad < padCount() ? f.pad : null);
    if (f.keys !== 'P2') inp.aim = cursorInArena();
    return inp;
  }
  if (f.dummy && f.cpu === null) return dummyInput(m, f);
  return think(m, f);
}

// The place in the arena under the mouse, or null when aiming with the mouse
// is turned off, the phone controls are on, or no mouse has moved.
function cursorInArena() {
  const p = mouseAt();
  if (!p || !app.save.settings.aim || useTouch() || !R.sc) return null;
  const r = canvas.getBoundingClientRect();
  return { x: (p.x - r.left - R.ox) / R.sc, y: (p.y - r.top - R.oy) / R.sc };
}

// What the practice dummy does, by the chosen behaviour.
function dummyInput(m, f) {
  const k = {};
  const t = m.t;
  if (f.dummy === 'walk') { if (Math.floor(t / 1.5) % 2) k.left = true; else k.right = true; }
  if (f.dummy === 'jump' && Math.floor(t * 60) % 80 === 0) k.jump = true;
  if (f.dummy === 'guard') k.down = true;
  return k;
}

// In Training, the dummy gets back up and both stay topped up.
function keepTraining(m) {
  for (const f of m.fighters) {
    if (f.team === 0 && f.hp < f.maxHp * 0.3) f.hp = f.maxHp;
    if (f.team !== 0 && f.hp <= 0) {
      f.respawnT = (f.respawnT || 0) + DT;
      if (f.respawnT > 1.6) {
        const x = m.arena.spawns[1];
        Object.assign(f, { hp: f.maxHp, ko: false, koT: 0, rag: 0, x, y: 200, vx: 0, vy: 0, respawnT: 0, inv: 1, anim: 'idle', st: { burn: 0, freeze: 0, slow: 0, poison: 0, stun: 0, shrink: 0 } });
        f.rd = new Ragdoll(x, 200, f.size);
      }
    }
  }
}

// A round has finished: on to the next round, the next match, or the results.
function roundDone(m) {
  const run = app.run;
  const next = run.roundOver(m);
  if (next === 'round') {
    const card = h('div.roundcard', h('b', m.winTeam === 0 ? (run.cfg.p2 && run.mode !== 'team' ? 'Player 1 takes the round!' : run.mode === 'watch' ? 'Left side takes the round!' : 'You take the round!') : m.winTeam === 1 ? (run.cfg.p2 && run.mode !== 'team' ? 'Player 2 takes the round!' : run.mode === 'watch' ? 'Right side takes the round!' : 'They take the round!') : 'Draw!'), h('span', `${run.wins[0]} - ${run.wins[1]}`));
    flash(card);
    startMatch(run.nextMatch());
    return;
  }
  stopFight();
  document.body.classList.remove('fighting');
  audio.music(app.save.settings.music, 0);
  if (next === 'match') { screens.between(app, run); return; }
  let earned = null;
  if (run.mode !== 'watch') {
    earned = recordMatch(app.save, run.result());
    app.persist();
  }
  screens.results(app, run, earned);
}

// Shows a card in the middle of the screen for a moment.
function flash(node) {
  const box = document.getElementById('flash');
  box.textContent = '';
  box.append(node);
  box.classList.remove('hidden');
  clearTimeout(flash.t);
  flash.t = setTimeout(() => box.classList.add('hidden'), 1500);
}

// "READY" before a round starts.
function drawOverlay() {
  if (F.phase !== 'intro') return;
  const ctx = R.ctx;
  const k = Math.min(1, F.t * 3);
  ctx.save();
  ctx.globalAlpha = k;
  ctx.font = `900 ${Math.min(90, R.w / 8)}px "Trebuchet MS", "Arial Black", sans-serif`;
  ctx.textAlign = 'center';
  ctx.lineWidth = 10; ctx.strokeStyle = '#1a1420'; ctx.fillStyle = '#ffffff';
  const txt = F.t < 0.9 ? app.run.stageName().toUpperCase() : 'READY...';
  ctx.strokeText(txt, R.w / 2, R.h * 0.42); ctx.fillText(txt, R.w / 2, R.h * 0.42);
  ctx.restore();
}

// ── Pausing ────────────────────────────────────────────────────────────

// Pauses or unpauses the fight (Esc, Start, or the phone's pause button).
function togglePause() {
  if (F.phase === 'off') {
    const m = document.getElementById('modal');
    if (!m.classList.contains('hidden')) { m.classList.add('hidden'); m.textContent = ''; }
    return;
  }
  if (F.paused) { closePause(); return; }
  F.paused = true;
  const me = F.m.fighters.find(f => f.human) || F.m.fighters[0];
  const moves = h('ul.moves', [0, 1, 2, 3, 4].map(s => { const mv = moveFor(me, s); return h('li', h('kbd', keyLabels(me.keys || 'solo')[s]), h('b', mv.n), h('small', `${mv.cd || 0}s · ${mv.cost || 0} energy`)); }));
  const box = document.getElementById('pause');
  box.textContent = '';
  box.append(h('div.card',
    h('h2', 'Paused'),
    h('p', `${me.name} · ${me.fruit.name}`), moves,
    h('div.mbtns',
      h('button.btn.gold', { text: 'Resume', onclick: closePause }),
      h('button.btn', { text: 'Restart', onclick: () => { closePause(); app.again(); } }),
      h('button.btn', { text: 'Quit', onclick: () => { closePause(); app.quitRun(); } }))));
  box.classList.remove('hidden');
}

// Closes the pause window and carries on.
function closePause() {
  F.paused = false;
  F.last = performance.now();
  const box = document.getElementById('pause');
  box.classList.add('hidden');
  box.textContent = '';
}

// Pauses when the page is hidden (another tab, or the phone locked).
document.addEventListener('visibilitychange', () => { if (document.hidden && F.phase !== 'off' && !F.paused) togglePause(); });

// ── Starting up ────────────────────────────────────────────────────────

// Starts everything: input, sound on the first tap, the account name, the title.
async function boot() {
  startInput(togglePause);
  const wake = () => { audio.unlock(); app.applySettings(); audio.music(app.save.settings.music, F.phase === 'off' ? 0 : 1); };
  addEventListener('pointerdown', wake, { once: false });
  addEventListener('keydown', wake, { once: false });
  app.applySettings();
  app.setupMode('duel');
  document.getElementById('screen').append(h('p.loading', 'Loading...'));
  app.player = await startCloud();
  app.save = loadSave();
  app.setupMode('duel');
  app.go('title');
  if (new URLSearchParams(location.search).has('debug')) window.S = { app, F };
  addEventListener('resize', () => R.resize());
}

boot();

// Keeps the page's height right on phones (the address bar comes and goes).
function fitHeight() { document.documentElement.style.setProperty('--vh', innerHeight * 0.01 + 'px'); }
fitHeight();
addEventListener('resize', fitHeight);
