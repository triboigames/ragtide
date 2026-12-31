// Keys, controllers and the phone's touch controls, turned into the fight's
// buttons (left, right, up, down, jump, atk, a1-a4, ult, nerve, awaken) for
// Player 1 and Player 2.
const held = new Set();
let onPause = null;

// Player 1's keys when playing alone (both WASD and the arrows work).
const SOLO = {
  left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'],
  jump: ['Space', 'KeyW', 'ArrowUp'], atk: ['KeyJ', 'Mouse0'], a1: ['KeyK'], a2: ['KeyL'], a3: ['KeyU'], a4: ['KeyI'], ult: ['KeyO'],
  nerve: ['ShiftLeft', 'ShiftRight'], awaken: ['KeyP'],
};
// Player 1's keys with two people on one keyboard.
const P1 = {
  left: ['KeyA'], right: ['KeyD'], up: ['KeyW'], down: ['KeyS'], jump: ['Space', 'KeyW'],
  atk: ['KeyJ', 'Mouse0'], a1: ['KeyK'], a2: ['KeyL'], a3: ['KeyU'], a4: ['KeyI'], ult: ['KeyO'], nerve: ['ShiftLeft'], awaken: ['KeyP'],
};
// Player 2's keys: the arrows and the number pad (or the keys by Enter).
const P2 = {
  left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'], jump: ['ArrowUp'],
  atk: ['Numpad1', 'Comma'], a1: ['Numpad2', 'Period'], a2: ['Numpad3', 'Slash'], a3: ['Numpad4', 'Semicolon'], a4: ['Numpad5', 'Quote'],
  ult: ['Numpad6', 'BracketRight'], nerve: ['Numpad0', 'ShiftRight'], awaken: ['NumpadEnter', 'Enter'],
};

// The keys each layout starts with, and the keys in use now (changed on
// the Settings screen with setKeys).
const DEFAULTS = { solo: SOLO, P1, P2 };
let maps = copyMaps(DEFAULTS);

// The actions a player can give a key to, in the order Settings lists them.
export const ACTIONS = [
  ['left', 'Move left'], ['right', 'Move right'], ['up', 'Aim up'], ['down', 'Block / aim down'], ['jump', 'Jump'],
  ['atk', 'Attack'], ['a1', 'Move 1'], ['a2', 'Move 2'], ['a3', 'Move 3'], ['a4', 'Move 4'], ['ult', 'Ultimate'],
  ['nerve', 'Nerve'], ['awaken', 'Awaken'],
];

// A deep copy of a set of layouts.
function copyMaps(src) {
  const out = {};
  for (const who in src) { out[who] = {}; for (const k in src[who]) out[who][k] = [...src[who][k]]; }
  return out;
}

// Uses the player's own keys (from the save), on top of the defaults.
// custom: {solo: {jump: ['Space'], ...}, P1: {...}, P2: {...}}; an empty
// list means no key; anything missing or not a key name keeps its default.
export function setKeys(custom) {
  maps = copyMaps(DEFAULTS);
  for (const who in maps) {
    for (const [k] of ACTIONS) {
      const list = custom?.[who]?.[k];
      if (Array.isArray(list) && list.every(c => typeof c === 'string' && /^[A-Za-z0-9]{1,24}$/.test(c))) maps[who][k] = list.slice(0, 3);
    }
  }
}

// The keys in use now for one layout ('solo', 'P1' or 'P2').
export function keysOf(who) { return maps[who]; }

// The starting keys for one layout.
export function defaultKeysOf(who) { return copyMaps(DEFAULTS)[who]; }

// A short name for a key, for the screen (KeyJ is J, ArrowUp is ↑).
export function keyName(code) {
  const names = { Space: 'Space', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ShiftLeft: 'L-Shift', ShiftRight: 'R-Shift',
    ControlLeft: 'L-Ctrl', ControlRight: 'R-Ctrl', AltLeft: 'L-Alt', AltRight: 'R-Alt', Enter: 'Enter', NumpadEnter: 'Num Enter', Comma: ',', Period: '.',
    Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`', Tab: 'Tab', Backspace: 'Back' };
  if (names[code]) return names[code];
  if (code === 'Mouse0') return 'M1';
  if (code === 'Mouse2') return 'M2';
  if (code === 'Mouse1') return 'M3';
  if (code.startsWith('Mouse')) return 'M' + (Number(code.slice(5)) + 1);
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'Num' + code.slice(6);
  return code;
}

// The names shown on the ability bar (moves 1-4 and the ultimate) for a layout.
export function keyLabels(who) {
  return ['a1', 'a2', 'a3', 'a4', 'ult'].map(k => (maps[who][k][0] ? keyName(maps[who][k][0]) : '-'));
}

let capture = null;
// Waits for the next key press and gives its name to done (Escape cancels with null).
export function captureKey(done) { capture = done; }

// Keys the browser shouldn't act on itself (scrolling) during a fight.
const BLOCK = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Slash', 'Quote']);

// Starts listening to the keyboard and controllers. pause() is called on
// Escape or a controller's Start button.
export function startInput(pause) {
  onPause = pause;
  addEventListener('keydown', e => {
    if (capture) {
      e.preventDefault();
      const done = capture; capture = null;
      done(e.code === 'Escape' ? null : e.code);
      return;
    }
    if (e.code === 'Escape') { onPause?.(); return; }
    held.add(e.code);
    if (fighting && BLOCK.has(e.code)) e.preventDefault();
  });
  addEventListener('keyup', e => held.delete(e.code));
  // Mouse buttons count as keys too: Mouse0 is the left button (M1),
  // Mouse2 the right (M2), Mouse1 the wheel (M3). Only real mice, not fingers.
  addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse') return;
    mouse = { x: e.clientX, y: e.clientY };
    const code = 'Mouse' + e.button;
    if (capture) {
      // Clicking a button in the window (like Cancel) isn't a choice of key.
      if (e.target.closest('button')) return;
      e.preventDefault();
      const done = capture; capture = null;
      done(code);
      return;
    }
    if (fighting) held.add(code);
  });
  addEventListener('pointerup', e => { if (e.pointerType === 'mouse') held.delete('Mouse' + e.button); });
  // Where the mouse is, for aiming moves at the cursor.
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse') mouse = { x: e.clientX, y: e.clientY }; });
  // No right-click menu over the fight, so M2 can be used.
  addEventListener('contextmenu', e => { if (fighting || capture) e.preventDefault(); });
  addEventListener('blur', () => held.clear());
}

let fighting = false;
let mouse = null;

// Where the mouse is on the page ({x, y}), or null if it hasn't moved yet.
export function mouseAt() { return mouse; }

// Says whether a fight is on (so arrow keys and Space don't scroll the page).
export function setFighting(on) { fighting = on; if (!on) { touch.clear(); for (const c of [...held]) if (c.startsWith('Mouse')) held.delete(c); } }

// The buttons held by one player right now. who: 'solo', 'P1' or 'P2'.
export function readPlayer(who, padIndex) {
  const map = maps[who === 'P2' || who === 'P1' ? who : 'solo'];
  const out = {};
  for (const k in map) out[k] = map[k].some(c => held.has(c));
  const pad = readPad(padIndex);
  if (pad) for (const k in pad) out[k] = out[k] || pad[k];
  if (who !== 'P2') for (const k of touch) out[k] = true;
  if (who !== 'P2' && stick.active) {
    if (stick.dx < -0.35) out.left = true;
    if (stick.dx > 0.35) out.right = true;
    if (stick.dy < -0.55) out.up = true;
    if (stick.dy > 0.55) out.down = true;
  }
  return out;
}

let padPause = false;
// A controller's buttons as fight buttons, or null if none is plugged in.
function readPad(i) {
  if (i === undefined || i === null || !navigator.getGamepads) return null;
  const p = navigator.getGamepads()[i];
  if (!p) return null;
  const b = n => !!p.buttons[n]?.pressed;
  const ax = p.axes[0] || 0, ay = p.axes[1] || 0;
  if (b(9) && !padPause) onPause?.();
  padPause = b(9);
  return {
    left: ax < -0.4 || b(14), right: ax > 0.4 || b(15), up: ay < -0.6 || b(12), down: ay > 0.6 || b(13),
    jump: b(0), atk: b(2), a1: b(3), a2: b(1), a3: b(4), a4: b(5), ult: b(7), nerve: b(6), awaken: b(8) || b(10) || b(11),
  };
}

// How many controllers are plugged in.
export function padCount() {
  if (!navigator.getGamepads) return 0;
  return [...navigator.getGamepads()].filter(Boolean).length;
}

// ── Touch controls ─────────────────────────────────────────────────────

const touch = new Set();
const stick = { active: false, id: null, x0: 0, y0: 0, dx: 0, dy: 0 };
let touchEls = {};

// True on phones and tablets (or with ?touch=1 in the address).
export function isTouch() {
  return new URLSearchParams(location.search).has('touch') || matchMedia('(pointer: coarse)').matches;
}

// Builds the joystick and buttons inside a container element.
export function buildTouch(root) {
  root.textContent = '';
  touchEls = {};
  const pad = document.createElement('div'); pad.className = 'stick';
  const knob = document.createElement('div'); knob.className = 'knob'; pad.append(knob);
  root.append(pad);
  pad.addEventListener('pointerdown', e => {
    e.preventDefault(); pad.setPointerCapture(e.pointerId);
    const r = pad.getBoundingClientRect();
    Object.assign(stick, { active: true, id: e.pointerId, x0: r.left + r.width / 2, y0: r.top + r.height / 2 });
    moveStick(e, knob, r.width / 2);
  });
  pad.addEventListener('pointermove', e => { if (stick.active && e.pointerId === stick.id) moveStick(e, knob, pad.clientWidth / 2); });
  const end = e => { if (e.pointerId !== stick.id) return; stick.active = false; stick.dx = stick.dy = 0; knob.style.transform = ''; };
  pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);

  const box = document.createElement('div'); box.className = 'tbtns';
  const list = [['atk', 'HIT', 'big'], ['jump', 'JUMP', 'big'], ['a1', '1'], ['a2', '2'], ['a3', '3'], ['a4', '4'], ['ult', 'ULT', 'ult'], ['nerve', 'NRV', 'nrv'], ['awaken', 'AWK', 'awk']];
  for (const [k, label, cls] of list) {
    const b = document.createElement('button');
    b.className = 'tbtn t-' + k + (cls ? ' ' + cls : '');
    b.dataset.k = k;
    const span = document.createElement('span'); span.textContent = label; b.append(span);
    const cd = document.createElement('i'); b.append(cd);
    b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); touch.add(k); b.classList.add('on'); });
    const up = () => { touch.delete(k); b.classList.remove('on'); };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
    box.append(b);
    touchEls[k] = { b, span, cd };
  }
  const pause = document.createElement('button'); pause.className = 'tpause'; pause.textContent = 'II';
  pause.addEventListener('click', () => onPause?.());
  root.append(box, pause);
}

// Moves the joystick's knob to follow a finger.
function moveStick(e, knob, rad) {
  let dx = e.clientX - stick.x0, dy = e.clientY - stick.y0;
  const d = Math.hypot(dx, dy);
  if (d > rad) { dx *= rad / d; dy *= rad / d; }
  stick.dx = dx / rad; stick.dy = dy / rad;
  knob.style.transform = `translate(${dx}px, ${dy}px)`;
}

// Shows cooldowns and readiness on the touch buttons, and names the moves.
export function updateTouch(f, moveNames, cds, ready) {
  if (!touchEls.a1) return;
  const slots = ['a1', 'a2', 'a3', 'a4', 'ult'];
  slots.forEach((k, s) => {
    const el = touchEls[k];
    el.cd.textContent = cds[s] > 0 ? cds[s].toFixed(cds[s] < 1 ? 1 : 0) : '';
    el.b.classList.toggle('cool', cds[s] > 0);
    if (el.span.textContent !== moveNames[s]) el.span.textContent = moveNames[s];
  });
  touchEls.awaken.b.classList.toggle('ready', ready.awaken);
  touchEls.nerve.b.classList.toggle('lit', ready.nerve);
}
