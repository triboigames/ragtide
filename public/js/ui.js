// Small helpers for building the menus: making elements (h), little
// canvases with a fighter or a fruit drawn on them, pop-up windows and
// short messages. No inline styles or scripts: everything is built here.
import { drawFruit, drawPortrait } from './art.js';

// Makes an element. tag is 'div.class1.class2' or 'button#id.cls'; props
// sets text, attributes, dataset and on* listeners; kids are added inside.
export function h(tag, props, ...kids) {
  const [head, ...classes] = tag.split('.');
  const [name, id] = head.split('#');
  const el = document.createElement(name || 'div');
  if (id) el.id = id;
  if (classes.length) el.className = classes.join(' ');
  if (props !== null && props !== undefined && (typeof props !== 'object' || props instanceof Node || Array.isArray(props))) { kids.unshift(props); props = null; }
  if (props) {
    for (const k in props) {
      const v = props[k];
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'text') el.textContent = v;
      else if (k === 'cls') el.className += ' ' + v;
      else if (k === 'data') Object.assign(el.dataset, v);
      else if (k === 'color') el.style.setProperty('--c', v);
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid === null || kid === undefined || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

// A little canvas sized for sharp drawing on any screen. draw(ctx, w, h) paints it.
export function canvasOf(w, hgt, draw, cls = '') {
  const c = document.createElement('canvas');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  c.width = w * dpr; c.height = hgt * dpr;
  c.style.width = w + 'px'; c.style.height = hgt + 'px';
  if (cls) c.className = cls;
  const ctx = c.getContext('2d');
  ctx.scale(dpr, dpr);
  draw(ctx, w, hgt);
  return c;
}

// A fruit's picture.
export function fruitIcon(fruit, size = 48, locked = false) {
  return canvasOf(size, size, ctx => {
    if (locked) ctx.globalAlpha = 0.35;
    drawFruit(ctx, fruit.look, size / 2, size / 2 + 2, size * 0.36, 0);
  }, 'ficon');
}

// A fighter's head-and-shoulders picture.
export function portrait(def, size = 64, opts = {}) {
  return canvasOf(size, size, ctx => {
    const s = size / 52;
    drawPortrait(ctx, def, size / 2, size * 0.36 + 96 * s, s, opts);
  }, 'portrait');
}

// A whole fighter standing (or in a beast form, or awakened), for menus.
export function standing(def, w = 140, hgt = 180, opts = {}) {
  return canvasOf(w, hgt, ctx => {
    const s = (hgt - 30) / 118;
    if (opts.aura) { ctx.fillStyle = opts.aura + '44'; ctx.beginPath(); ctx.ellipse(w / 2, hgt / 2 + 6, w * 0.4, hgt * 0.45, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(w / 2, hgt - 8, 34 * s, 6, 0, 0, Math.PI * 2); ctx.fill();
    drawPortrait(ctx, def, w / 2, hgt - 10, s, opts);
  }, 'standing');
}

// A short message that floats up and fades.
export function toast(text, kind = '') {
  const box = document.getElementById('toasts');
  const el = h('div.toast' + (kind ? '.' + kind : ''), text);
  box.append(el);
  setTimeout(() => el.classList.add('gone'), 2200);
  setTimeout(() => el.remove(), 2800);
}

// A pop-up window over everything. Returns a function that closes it.
export function modal(title, body, buttons = [{ text: 'OK' }]) {
  const root = document.getElementById('modal');
  root.textContent = '';
  const close = () => { root.classList.add('hidden'); root.textContent = ''; };
  const card = h('div.card',
    h('h2', title),
    h('div.mbody', body),
    h('div.mbtns', buttons.map(b => h('button.btn' + (b.cls ? '.' + b.cls : ''), { text: b.text, onclick: () => { close(); b.fn?.(); } }))));
  root.append(card);
  root.classList.remove('hidden');
  return close;
}

// A bar that fills from 0 to 1.
export function bar(frac, color, label = '') {
  const fill = h('i');
  fill.style.width = Math.round(Math.max(0, Math.min(1, frac)) * 100) + '%';
  if (color) fill.style.background = color;
  return h('div.bar', fill, label ? h('span', label) : null);
}
