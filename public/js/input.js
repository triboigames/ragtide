// Keys, controllers and the phone's touch controls, turned into the fight's
// buttons (left, right, up, down, jump, atk, a1-a4, ult, nerve, awaken) for
// Player 1 and Player 2.
const held = new Set();
let onPause = null;

// Player 1's keys when playing alone (both WASD and the arrows work).
const SOLO = {
  left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'],
  jump: ['Space', 'KeyW', 'ArrowUp'], atk: ['KeyJ'], a1: ['KeyK'], a2: ['KeyL'], a3: ['KeyU'], a4: ['KeyI'], ult: ['KeyO'],
  nerve: ['ShiftLeft', 'ShiftRight'], awaken: ['KeyP'],
};
// Player 1's keys with two people on one keyboard.
const P1 = {
  left: ['KeyA'], right: ['KeyD'], up: ['KeyW'], down: ['KeyS'], jump: ['Space', 'KeyW'],
  atk: ['KeyJ'], a1: ['KeyK'], a2: ['KeyL'], a3: ['KeyU'], a4: ['KeyI'], ult: ['KeyO'], nerve: ['ShiftLeft'], awaken: ['KeyP'],
};
// Player 2's keys: the arrows and the number pad (or the keys by Enter).
const P2 = {
  left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'], jump: ['ArrowUp'],
  atk: ['Numpad1', 'Comma'], a1: ['Numpad2', 'Period'], a2: ['Numpad3', 'Slash'], a3: ['Numpad4', 'Semicolon'], a4: ['Numpad5', 'Quote'],
  ult: ['Numpad6', 'BracketRight'], nerve: ['Numpad0', 'ShiftRight'], awaken: ['NumpadEnter', 'Enter'],
};

// The key names shown on the ability bar for each player.
export const KEY_LABELS = {
  P1: ['K', 'L', 'U', 'I', 'O'],
  P2: ['.', '/', ';', "'", ']'],
};

// Keys the browser shouldn't act on itself (scrolling) during a fight.
const BLOCK = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Slash', 'Quote']);

// Starts listening to the keyboard and controllers. pause() is called on
// Escape or a controller's Start button.
export function startInput(pause) {
  onPause = pause;
  addEventListener('keydown', e => {
    if (e.code === 'Escape') { onPause?.(); return; }
    held.add(e.code);
    if (fighting && BLOCK.has(e.code)) e.preventDefault();
  });
  addEventListener('keyup', e => held.delete(e.code));
  addEventListener('blur', () => held.clear());
}

let fighting = false;
// Says whether a fight is on (so arrow keys and Space don't scroll the page).
export function setFighting(on) { fighting = on; if (!on) touch.clear(); }

// The buttons held by one player right now. who: 'solo', 'P1' or 'P2'.
export function readPlayer(who, padIndex) {
  const map = who === 'P2' ? P2 : who === 'P1' ? P1 : SOLO;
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
