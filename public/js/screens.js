// Every menu screen: the title, choosing a mode, setting up a fight, the
// fighters, the Wildfruit Almanac, Nerve training, the collection
// (achievements, daily reward, challenges, cosmetics, statistics), settings,
// how to play, the screens between fights and the results. Each screen is
// built fresh from the save with h() from ui.js. app (from main.js) is how a
// screen starts fights, saves and moves to another screen.
import { h, fruitIcon, portrait, standing, toast, modal, bar } from './ui.js';
import { FIGHTERS, STYLES, FIGHTER_BY_ID, BOSSES } from './data/fighters.js';
import { FRUITS, FRUIT_BY_ID, CATEGORIES, RARITIES, PASSIVES } from './data/fruits.js';
import { ARENAS } from './data/arenas.js';
import { ACHIEVEMENTS, COSMETICS, DAILY, NERVE, NERVE_TRAIN_COST, CROWN_UNLOCK, CHEST_COST } from './data/rewards.js';
import { MODES, entryName } from './modes.js';
import { AI_LEVELS } from './ai.js';
import { nerveLevel } from './sim.js';
import {
  xpForLevel, masteryLevel, masteryXpFor, MASTERY_PERKS, dailyReady, claimDaily, todaysChallenges,
  buyFighter, buyFruit, fruitPrice, openChest, useCosmetic, trainNerve, unlockCrown, checkAchievements,
} from './progress.js';
import * as audio from './audio.js';
import { ACTIONS, keysOf, keyName, keyLabels, captureKey } from './input.js';

const RARITY_ORDER = Object.keys(RARITIES);
const KIND_NAMES = {
  shot: 'Projectile', beam: 'Beam', dash: 'Dash', slam: 'Slam', wave: 'Ground wave', burst: 'Burst', pull: 'Pull', zone: 'Area',
  rain: 'Rain', strike: 'Strike', grab: 'Grab', blink: 'Teleport', buff: 'Power-up', summon: 'Summon', wall: 'Wall', orbit: 'Orbit',
  hit: 'Melee', spin: 'Spin', form: 'Transform', counter: 'Counter', trap: 'Trap',
};

// Puts a screen on the page.
function mount(node) {
  const root = document.getElementById('screen');
  root.textContent = '';
  root.append(node);
  root.scrollTop = 0;
}

// The bar across the top of most screens: back, title, coins and level.
function topBar(app, title, back = 'title') {
  const s = app.save;
  return h('header.top',
    h('button.btn.back', { text: '← Back', onclick: () => { audio.ui('tap'); app.go(back); } }),
    h('h1', title),
    h('div.wallet', h('span.coins', '🪙 ' + s.coins.toLocaleString()), h('span.lvl', 'Lv ' + s.level)));
}

// A button that plays the tap sound first.
function btn(text, fn, cls = '') {
  return h('button.btn' + (cls ? '.' + cls : ''), { text, onclick: () => { audio.ui('tap'); fn(); } });
}

// ── Title ──────────────────────────────────────────────────────────────

// The first screen: the game's name, who is playing, and the main menu.
export function title(app) {
  const s = app.save;
  const next = xpForLevel(s.level + 1), cur = xpForLevel(s.level);
  const hero = FIGHTER_BY_ID[s.equip.fighter];
  const fruit = FRUIT_BY_ID[s.equip.fruit];
  const menu = h('nav.menu',
    btn('▶ Play', () => app.go('modes'), 'big gold'),
    btn('Fighters', () => app.go('fighters')),
    btn('Wildfruits', () => app.go('fruits')),
    btn('Nerve', () => app.go('nerve')),
    btn('Collection', () => app.go('collection')),
    btn('How to play', () => app.go('help')),
    btn('Settings', () => app.go('settings')));
  const node = h('div.title',
    h('div.logo', h('span.l1', 'RAGTIDE'), h('span.l2', 'DUEL')),
    h('p.tag', 'Floppy fighters. Wild fruit powers. Total chaos on the high seas.'),
    h('div.hero', standing(hero, 150, 190, { aura: fruit.look.c1 }),
      h('div.heroinfo',
        h('b', hero.name), h('small', hero.title),
        h('div.eq', fruitIcon(fruit, 30), h('span', fruit.name)),
        h('div.lvlrow', h('span', `Level ${s.level}`), bar((s.xp - cur) / Math.max(1, next - cur), '#ffcf3a')),
        h('span.coins', '🪙 ' + s.coins.toLocaleString()))),
    menu,
    app.player ? h('p.playing', 'Playing as ', h('b', app.player.name)) : null,
    h('footer', h('a', { href: 'https://triboigames.com', target: '_blank', rel: 'noopener noreferrer', text: '← TRI_BOI Games' }), ' · ',
      h('a', { href: 'https://triboigames.com/#tip-jar', target: '_blank', rel: 'noopener noreferrer', text: 'Tip jar' })));
  mount(node);
  if (dailyReady(s) && !app.dailyShown) {
    app.dailyShown = true;
    const streak = s.daily.streak;
    modal('Daily reward', h('div.daily', h('p', 'Come back every day for a bigger reward!'),
      h('div.days', DAILY.map((c, i) => h('div.day' + (i === (streak % DAILY.length) ? '.today' : ''), h('small', 'Day ' + (i + 1)), h('b', '🪙' + c))))),
    [{ text: 'Claim', cls: 'gold', fn: () => { const c = claimDaily(s); app.persist(); audio.ui('coin'); toast(`+${c} coins!`, 'good'); app.go('title'); } }]);
  }
}

// ── Modes ──────────────────────────────────────────────────────────────

// The list of ways to play.
export function modes(app) {
  const icons = { duel: '⚔️', versus: '👥', team: '🏴‍☠️', tournament: '🏆', survival: '🌊', bossrush: '💀', random: '🎲', watch: '📺', training: '🎯' };
  mount(h('div.page', topBar(app, 'Choose a mode'),
    h('div.modes', MODES.map(m => h('button.mode', { onclick: () => { audio.ui('tap'); app.setupMode(m.id); app.go('setup'); } },
      h('span.micon', icons[m.id]), h('b', m.name), h('small', m.blurb))))));
}

// ── Setting up a fight ─────────────────────────────────────────────────

// The fight's options: your fighter and fruit, a second player's, the
// computer's, the arena, rounds and difficulty.
export function setup(app) {
  const c = app.setup;
  const mode = MODES.find(m => m.id === c.mode);
  const s = app.save;
  const rows = [];
  const pickRow = (label, who) => {
    const p = c[who];
    const f = p.fighter === 'random' ? null : FIGHTER_BY_ID[p.fighter];
    const fr = p.fruit === 'random' ? null : FRUIT_BY_ID[p.fruit];
    return h('div.pick',
      h('span.plabel', label),
      h('button.choice', { onclick: () => pickFighter(app, who) }, f ? portrait(f, 54) : h('span.rnd', '?'), h('span', f ? f.name : 'Random fighter')),
      c.mode === 'random' ? h('div.choice.off', h('span.rnd', '🎲'), h('span', 'Random fruit each round'))
        : h('button.choice', { onclick: () => pickFruit(app, who) }, fr ? fruitIcon(fr, 44) : h('span.rnd', '?'), h('span', fr ? fr.name : 'Random fruit')));
  };
  if (c.mode === 'watch') { rows.push(pickRow('Left', 'p1'), pickRow('Right', 'opp')); }
  else rows.push(pickRow(c.p2on ? 'Player 1' : 'You', 'p1'));
  const twoAllowed = ['versus', 'team', 'random'].includes(c.mode);
  if (twoAllowed && c.mode !== 'versus') rows.push(h('div.opt', h('span', 'Second player'), toggle(c.p2on, v => { c.p2on = v; app.go('setup'); }, 'On one keyboard')));
  if (c.p2on || c.mode === 'versus') rows.push(pickRow('Player 2', 'p2'));
  if (['duel', 'random'].includes(c.mode) && !c.p2on) rows.push(pickRow('Computer', 'opp'));
  if (c.mode === 'training') {
    rows.push(pickRow('Dummy', 'opp'));
    rows.push(h('div.opt', h('span', 'Dummy does'), seg(['stand', 'walk', 'jump', 'guard', 'cpu'], ['Stand', 'Walk', 'Jump', 'Block', 'Fight back'], c.dummy, v => { c.dummy = v; app.go('setup'); })));
    rows.push(h('div.opt', h('span', 'Endless energy'), toggle(c.infinite, v => { c.infinite = v; })));
    rows.push(h('div.opt', h('span', 'No cooldowns'), toggle(c.noCooldown, v => { c.noCooldown = v; })));
  }
  if (c.mode === 'team') rows.push(h('div.opt', h('span', 'Team size'), seg([2, 3], ['2 vs 2', '3 vs 3'], c.teamSize, v => { c.teamSize = v; app.go('setup'); })));
  if (!['versus', 'training'].includes(c.mode) || (c.mode === 'training' && c.dummy === 'cpu')) {
    rows.push(h('div.opt', h('span', 'Computer'), seg([0, 1, 2, 3], AI_LEVELS, c.cpu, v => { c.cpu = v; s.settings.difficulty = v; app.persist(); app.go('setup'); })));
  }
  if (['duel', 'versus', 'random', 'team', 'watch'].includes(c.mode)) rows.push(h('div.opt', h('span', 'Rounds'), seg([1, 2, 3], ['Best of 1', 'Best of 3', 'Best of 5'], c.rounds, v => { c.rounds = v; app.go('setup'); })));
  if (!['training', 'bossrush'].includes(c.mode)) {
    const ar = c.arena === 'random' ? null : ARENAS.find(a => a.id === c.arena);
    rows.push(h('div.opt', h('span', 'Arena'), h('button.choice.wide', { onclick: () => pickArena(app) }, h('span', ar ? ar.name : '🎲 Random arena'), ar ? h('small', ar.blurb) : null)));
  }
  mount(h('div.page', topBar(app, mode.name, 'modes'),
    h('p.blurb', mode.blurb),
    h('div.setup', rows),
    c.mode === 'versus' || c.p2on ? h('p.hint', 'Player 1: A D move, W or Space jump, J attack, K L U I moves, O ultimate, Left Shift Nerve, P awaken. Player 2: arrows, Up jump, Num1 or , attack, Num2-5 or . / ; \' moves, Num6 or ] ultimate, Num0 or Right Shift Nerve, Enter awaken. Controllers work too.') : null,
    h('div.go', btn('FIGHT!', () => app.start(), 'big gold'))));
}

// An on/off switch.
function toggle(on, fn, label = '') {
  const b = h('button.toggle' + (on ? '.on' : ''), { text: on ? 'On' : 'Off' });
  b.addEventListener('click', () => { audio.ui('tap'); on = !on; b.classList.toggle('on', on); b.textContent = on ? 'On' : 'Off'; fn(on); });
  return label ? h('span.tgl', b, h('small', label)) : b;
}

// A row of buttons where one is chosen.
function seg(values, labels, cur, fn) {
  return h('div.seg', values.map((v, i) => h('button' + (v === cur ? '.on' : ''), { text: labels[i], onclick: () => { audio.ui('tap'); fn(v); } })));
}

// A window to choose a fighter for one side.
function pickFighter(app, who) {
  const s = app.save;
  const c = app.setup;
  const human = who === 'p1' || who === 'p2';
  const list = FIGHTERS.filter(f => !human || s.fighters.includes(f.id) || who === 'p2');
  const grid = h('div.grid.fgrid',
    !human || c.mode === 'watch' ? h('button.cell', { onclick: () => { c[who].fighter = 'random'; close(); app.go('setup'); } }, h('span.rnd', '?'), h('small', 'Random')) : null,
    list.map(f => h('button.cell' + (c[who].fighter === f.id ? '.sel' : ''), { onclick: () => {
      c[who].fighter = f.id;
      if (who === 'p1' && c.mode !== 'watch') { s.equip.fighter = f.id; app.persist(); }
      close(); app.go('setup');
    } }, portrait(f, 60), h('small', f.name))));
  const locked = human && who === 'p1' ? FIGHTERS.length - list.length : 0;
  const close = modal('Choose a fighter', h('div', grid, locked ? h('p.hint', `${locked} more fighters can be unlocked on the Fighters screen.`) : null), [{ text: 'Close' }]);
}

// A window to choose a Wildfruit for one side.
function pickFruit(app, who) {
  const s = app.save;
  const c = app.setup;
  const human = who === 'p1';
  const list = FRUITS.filter(f => !human || s.fruits.includes(f.id) || c.mode === 'watch').sort((a, b) => RARITY_ORDER.indexOf(a.rarity) - RARITY_ORDER.indexOf(b.rarity));
  const grid = h('div.grid.frgrid',
    who !== 'p1' || c.mode === 'watch' ? h('button.cell', { onclick: () => { c[who].fruit = 'random'; close(); app.go('setup'); } }, h('span.rnd', '?'), h('small', 'Random')) : null,
    list.map(f => h('button.cell.r-' + f.rarity + (c[who].fruit === f.id ? '.sel' : ''), { color: RARITIES[f.rarity].color, onclick: () => {
      c[who].fruit = f.id;
      if (who === 'p1' && c.mode !== 'watch') { s.equip.fruit = f.id; app.persist(); }
      close(); app.go('setup');
    } }, fruitIcon(f, 44), h('small', f.name))));
  const close = modal('Choose a Wildfruit', h('div', grid, human ? h('p.hint', 'Get more Wildfruits in the Almanac.') : null), [{ text: 'Close' }]);
}

// A window to choose the arena.
function pickArena(app) {
  const c = app.setup;
  const grid = h('div.grid.agrid',
    h('button.cell.arena', { onclick: () => { c.arena = 'random'; close(); app.go('setup'); } }, h('b', '🎲 Random'), h('small', 'A different arena every round')),
    ARENAS.map(a => h('button.cell.arena' + (c.arena === a.id ? '.sel' : ''), { color: a.sky[0], onclick: () => { c.arena = a.id; close(); app.go('setup'); } }, h('b', a.name), h('small', a.blurb))));
  const close = modal('Choose an arena', grid, [{ text: 'Close' }]);
}

// ── Fighters ───────────────────────────────────────────────────────────

// Every fighter: tap one to read about them, unlock or pick them.
export function fighters(app) {
  const s = app.save;
  mount(h('div.page', topBar(app, `Fighters (${s.fighters.length}/${FIGHTERS.length})`),
    h('div.grid.fgrid.big', FIGHTERS.map(f => {
      const owned = s.fighters.includes(f.id);
      return h('button.cell' + (owned ? '' : '.locked') + (s.equip.fighter === f.id ? '.sel' : ''), { onclick: () => fighterCard(app, f) },
        portrait(f, 72), h('b', f.name), h('small', owned ? STYLES[f.style].name : '🪙 ' + f.cost));
    })),
    h('h3', 'Bosses of Boss Rush'),
    h('div.grid.fgrid', BOSSES.map(b => h('div.cell.boss', portrait(b, 64), h('b', b.name), h('small', b.title))))));
}

// One fighter's details.
function fighterCard(app, f) {
  const s = app.save;
  const owned = s.fighters.includes(f.id);
  const st = STYLES[f.style];
  const fruit = FRUIT_BY_ID[f.fruit];
  const stat = (name, v, max = 1.5) => h('div.stat', h('span', name), bar(v / max, '#4ac9ff'));
  const body = h('div.fcard',
    standing(f, 150, 200),
    h('div',
      h('p.ftitle', f.title), h('p', f.bio),
      h('p', h('b', 'Fighting style: '), `${st.name}. ${st.blurb}`),
      h('p.eq', h('b', 'Favourite fruit: '), fruitIcon(fruit, 26), fruit.name),
      f.crown ? h('p.crown', 'Born with Crown Nerve.') : null,
      stat('Health', f.hp), stat('Speed', f.spd), stat('Jump', f.jump), stat('Power', f.pow), stat('Weight', f.wt, 2), stat('Toughness', f.def)));
  const buttons = owned
    ? [{ text: s.equip.fighter === f.id ? 'Picked' : 'Pick', cls: 'gold', fn: () => { s.equip.fighter = f.id; app.persist(); app.go('fighters'); } }, { text: 'Close' }]
    : [{ text: `Unlock 🪙 ${f.cost}`, cls: 'gold', fn: () => {
      if (buyFighter(s, f.id)) { audio.ui('coin'); app.persist(); toast(`${f.name} joined your crew!`, 'good'); } else { audio.ui('bad'); toast('Not enough coins yet.', 'bad'); }
      app.go('fighters');
    } }, { text: 'Close' }];
  modal(f.name, body, buttons);
}

// ── The Wildfruit Almanac ──────────────────────────────────────────────

// Every Wildfruit, with search, filters, details, preview and buying.
export function fruits(app) {
  const s = app.save;
  const fl = app.fruitFilter || (app.fruitFilter = { q: '', cat: 'all', rar: 'all', owned: 'all' });
  const grid = h('div.grid.frgrid.big');
  const count = h('span.count');
  const draw = () => {
    grid.textContent = '';
    const q = fl.q.trim().toLowerCase();
    const list = FRUITS.filter(f => (fl.cat === 'all' || f.cat === fl.cat) && (fl.rar === 'all' || f.rarity === fl.rar)
      && (fl.owned === 'all' || (fl.owned === 'owned') === s.fruits.includes(f.id))
      && (!q || f.name.toLowerCase().includes(q) || [...f.moves, f.ult].some(m => m.n.toLowerCase().includes(q))))
      .sort((a, b) => RARITY_ORDER.indexOf(a.rarity) - RARITY_ORDER.indexOf(b.rarity) || a.name.localeCompare(b.name));
    count.textContent = `${list.length} shown`;
    for (const f of list) {
      const owned = s.fruits.includes(f.id);
      const ml = masteryLevel(s.mastery[f.id]);
      grid.append(h('button.cell.r-' + f.rarity + (owned ? '' : '.locked') + (s.equip.fruit === f.id ? '.sel' : ''), { color: RARITIES[f.rarity].color, onclick: () => fruitCard(app, f) },
        fruitIcon(f, 54, !owned), h('b', f.name), h('small', RARITIES[f.rarity].name + (owned ? (ml ? ` · M${ml}` : '') : ' · 🪙' + fruitPrice(f.id))), ml >= 10 ? h('span.star', '★') : null));
    }
  };
  // The search box: what's typed only filters this list and never leaves the page.
  const search = h('input.search', { type: 'search', placeholder: 'Search fruits and moves', maxlength: '20', 'aria-label': 'Search fruits', autocomplete: 'off' });
  search.value = fl.q;
  search.addEventListener('input', () => { fl.q = search.value; draw(); });
  const sel = (key, opts) => {
    const el = h('select', opts.map(([v, t]) => h('option', { value: v, text: t })));
    el.value = fl[key];
    el.addEventListener('change', () => { fl[key] = el.value; draw(); });
    return el;
  };
  mount(h('div.page', topBar(app, `Wildfruit Almanac (${s.fruits.length}/${FRUITS.length})`),
    h('div.filters', search,
      sel('cat', [['all', 'All kinds'], ...Object.entries(CATEGORIES).map(([k, v]) => [k, v.name])]),
      sel('rar', [['all', 'All rarities'], ...RARITY_ORDER.map(r => [r, RARITIES[r].name])]),
      sel('owned', [['all', 'Owned and not'], ['owned', 'Owned'], ['locked', 'Not owned']]),
      count,
      btn(`Chest 🪙${CHEST_COST}`, () => {
        const got = openChest(s);
        if (!got) { audio.ui('bad'); toast(s.fruits.length >= FRUITS.length ? 'You own every Wildfruit!' : 'Not enough coins yet.', 'bad'); return; }
        audio.ui('level'); app.persist();
        const f = FRUIT_BY_ID[got];
        modal('You found a Wildfruit!', h('div.chest', fruitIcon(f, 110), h('b', f.name), h('span.rar', { color: RARITIES[f.rarity].color, text: RARITIES[f.rarity].name })), [{ text: 'Look', fn: () => fruitCard(app, f) }, { text: 'OK' }]);
        draw();
      }, 'gold')),
    h('div.cats', Object.entries(CATEGORIES).map(([k, v]) => h('p', h('b', v.name + ': '), v.blurb))),
    grid));
  draw();
}

// Words for one move's numbers.
function moveLine(mv, key) {
  const bits = [KIND_NAMES[mv.k] || mv.k];
  if (mv.dmg) bits.push(`${mv.dmg} damage${mv.cnt > 1 ? ' ×' + mv.cnt : ''}`);
  if (mv.cd) bits.push(`${mv.cd}s cooldown`);
  if (mv.cost) bits.push(`${mv.cost} energy`);
  if (mv.st) bits.push(Object.keys(mv.st).join(', '));
  return h('li', h('kbd', key), h('b', mv.n), h('small', bits.join(' · ')));
}

// One Wildfruit's page: what it does, its moves, mastery and awakening.
function fruitCard(app, f) {
  const s = app.save;
  const owned = s.fruits.includes(f.id);
  const mxp = s.mastery[f.id] || 0;
  const ml = masteryLevel(mxp);
  const hero = FIGHTER_BY_ID[s.equip.fighter];
  const form = f.moves.find(m => m.k === 'form');
  const preview = h('div.preview', standing(hero, 130, 170));
  const showPreview = (mode) => {
    preview.textContent = '';
    const o = mode === 'awake' ? { awake: f.aw.color, aura: f.aw.color, form: f.aw.form?.look || null, formColor: f.look.c1, formColor2: f.look.c2 }
      : mode === 'form' ? { form: form.look, formColor: f.look.c1, formColor2: f.look.c2, aura: f.look.c1 } : {};
    preview.append(standing(hero, 130, 170, o));
  };
  const body = h('div.frcard',
    h('div.frtop', fruitIcon(f, 96, !owned),
      h('div',
        h('p', h('span.rar', { color: RARITIES[f.rarity].color, text: RARITIES[f.rarity].name }), ' · ', CATEGORIES[f.cat].name),
        h('p', f.desc),
        h('ul.passives', f.passive.map(p => h('li', PASSIVES[p] || p))))),
    h('h4', 'Moves'),
    h('ul.moves', f.moves.map((m, i) => moveLine(m, keyLabels('solo')[i])), moveLine(f.ult, keyLabels('solo')[4])),
    h('h4', 'Awakening: ' + f.aw.name),
    h('p', `Fill the purple meter by fighting, then press P (AWK on a phone). For 12 seconds you are stronger, faster and tougher, and every move grows. With mastery 3, your ultimate becomes `, h('b', f.aw.move.n), '.'),
    h('h4', `Mastery ${ml} / 10`),
    bar(ml >= 10 ? 1 : (mxp - masteryXpFor(ml)) / (masteryXpFor(ml + 1) - masteryXpFor(ml)), '#ffcf3a'),
    h('ul.perks', MASTERY_PERKS.map(([lv, t]) => h('li' + (ml >= lv ? '.got' : ''), `${lv}: ${t}`))),
    h('h4', 'Preview'),
    h('div.prevrow', preview, h('div.seg',
      h('button', { text: 'Normal', onclick: () => showPreview('normal') }),
      form ? h('button', { text: form.n, onclick: () => showPreview('form') }) : null,
      h('button', { text: 'Awakened', onclick: () => showPreview('awake') }))));
  const buttons = owned
    ? [{ text: s.equip.fruit === f.id ? 'Equipped' : 'Equip', cls: 'gold', fn: () => { s.equip.fruit = f.id; app.setup.p1.fruit = f.id; app.persist(); audio.ui('ok'); app.go('fruits'); } }, { text: 'Close' }]
    : [{ text: `Buy 🪙 ${fruitPrice(f.id)}`, cls: 'gold', fn: () => {
      if (buyFruit(s, f.id)) { audio.ui('coin'); app.persist(); toast(`You ate the ${f.name}!`, 'good'); } else { audio.ui('bad'); toast('Not enough coins yet.', 'bad'); }
      app.go('fruits');
    } }, { text: 'Close' }];
  modal(f.name, body, buttons);
}

// ── Nerve ──────────────────────────────────────────────────────────────

// The three kinds of Nerve, their levels and training.
export function nerve(app) {
  const s = app.save;
  const card = (kind) => {
    const n = NERVE[kind];
    const xp = s.nerve[kind];
    const lv = nerveLevel(xp);
    const lockd = kind === 'crown' && !s.crown;
    const lo = 60 * (lv - 1) ** 2, hi = 60 * lv ** 2;
    return h('div.ncard' + (lockd ? '.locked' : ''), { color: n.color },
      h('h3', n.name), h('p', n.blurb),
      lockd ? h('p.lock', `Locked. Reach level ${CROWN_UNLOCK.level} and pay 🪙${CROWN_UNLOCK.coins} to awaken it.`) : h('div', h('b', `Level ${lv} / 10`), bar(lv >= 10 ? 1 : (xp - lo) / (hi - lo), n.color)),
      h('ul.perks', n.perks.map(([l, t]) => h('li' + (!lockd && lv >= l ? '.got' : ''), `Level ${l}: ${t}`))),
      lockd ? btn('Awaken Crown Nerve', () => {
        if (unlockCrown(s)) { audio.ui('level'); app.persist(); toast('Crown Nerve awakened!', 'good'); } else { audio.ui('bad'); toast(s.level < CROWN_UNLOCK.level ? `Reach level ${CROWN_UNLOCK.level} first.` : 'Not enough coins yet.', 'bad'); }
        app.go('nerve');
      }, 'gold') : btn(lv >= 10 ? 'Mastered' : `Train 🪙${NERVE_TRAIN_COST}`, () => {
        if (trainNerve(s, kind)) { audio.ui('coin'); app.persist(); } else { audio.ui('bad'); toast(lv >= 10 ? 'Already mastered.' : 'Not enough coins yet.', 'bad'); }
        app.go('nerve');
      }));
  };
  mount(h('div.page', topBar(app, 'Nerve'),
    h('p.blurb', 'Nerve is your fighting spirit, separate from your Wildfruit. Tap Shift (NRV on a phone) to switch Keen and Steel Nerve on or off: they use energy while on. Hold it to let out a Crown burst, if you have Crown Nerve. Using Nerve in fights trains it too.'),
    h('div.ncards', card('keen'), card('steel'), card('crown'))));
}

// ── Collection ─────────────────────────────────────────────────────────

// Achievements, the daily reward and challenges, cosmetics and statistics.
export function collection(app, tab) {
  const s = app.save;
  checkAchievements(s);
  tab = tab || app.colTab || 'ach';
  app.colTab = tab;
  const tabs = h('div.seg.tabs', [['ach', 'Achievements'], ['daily', 'Daily'], ['cos', 'Cosmetics'], ['stats', 'Statistics']].map(([k, t]) => h('button' + (k === tab ? '.on' : ''), { text: t, onclick: () => collection(app, k) })));
  let body;
  if (tab === 'ach') {
    const got = ACHIEVEMENTS.filter(a => s.ach[a.id]).length;
    body = h('div', h('p', `${got} of ${ACHIEVEMENTS.length} earned`), h('div.achs', ACHIEVEMENTS.map(a => h('div.ach' + (s.ach[a.id] ? '.got' : ''), h('b', (s.ach[a.id] ? '🏅 ' : '🔒 ') + a.name), h('small', a.desc), h('span', '🪙' + a.coins)))));
  } else if (tab === 'daily') {
    const ready = dailyReady(s);
    body = h('div',
      h('h3', 'Daily reward'),
      h('p', ready ? 'Today\'s reward is waiting!' : `Taken today. Streak: ${s.daily.streak} day${s.daily.streak === 1 ? '' : 's'}.`),
      ready ? btn('Claim', () => { const c = claimDaily(s); app.persist(); audio.ui('coin'); toast(`+${c} coins!`, 'good'); collection(app, 'daily'); }, 'gold') : null,
      h('h3', 'Today\'s challenges'),
      h('div.achs', todaysChallenges(s).map(c => h('div.ach' + (c.done ? '.got' : ''), h('b', (c.done ? '✅ ' : '') + c.name), bar(Math.min(1, c.prog / c.goal), '#5fd068', `${Math.min(c.prog, c.goal) | 0} / ${c.goal}`), h('span', '🪙' + c.coins)))),
      h('p.hint', 'New challenges every day.'));
    app.persist();
  } else if (tab === 'cos') {
    const kinds = [['trail', 'Trails (behind you when you move fast)'], ['aura', 'Auras (a glow around you)'], ['banner', 'Banners (your colour on the health bar)']];
    body = h('div', kinds.map(([k, t]) => h('div', h('h3', t), h('div.cosms', COSMETICS.filter(c => c.kind === k).map(c => {
      const own = s.cosm.owned.includes(c.id), on = s.cosm[k] === c.id;
      const sw = h('span.swatch' + (c.color === 'rainbow' ? '.rainbow' : ''));
      if (c.color && c.color !== 'rainbow') sw.style.background = c.color;
      return h('button.cosm' + (on ? '.sel' : ''), { onclick: () => {
        if (useCosmetic(s, c.id)) { audio.ui(own ? 'ok' : 'coin'); app.persist(); } else { audio.ui('bad'); toast('Not enough coins yet.', 'bad'); }
        collection(app, 'cos');
      } }, sw, h('b', c.name), h('small', on ? 'Wearing' : own ? 'Wear' : '🪙' + c.price));
    })))));
  } else {
    const st = s.stats;
    const rows = [['Matches', st.matches], ['Wins', st.wins], ['Losses', st.losses], ['Knock-outs', st.kos], ['Damage dealt', st.dmg], ['Awakenings', st.awakens], ['Crown bursts', st.crowns], ['Dodges', st.dodges], ['Tournaments won', st.tourneyWins], ['Best Survival wave', st.survivalBest], ['Bosses beaten', st.bossKills], ['Boss Rush clears', st.bossClears], ['Fighters', `${s.fighters.length} / ${FIGHTERS.length}`], ['Wildfruits', `${s.fruits.length} / ${FRUITS.length}`]];
    body = h('table.stats', rows.map(([k, v]) => h('tr', h('td', k), h('td', typeof v === 'number' ? Math.round(v).toLocaleString() : v))));
  }
  mount(h('div.page', topBar(app, 'Collection'), tabs, body));
}

// ── Settings and help ──────────────────────────────────────────────────

// Sound, music, screen shake, numbers, phone controls, and starting again.
export function settings(app) {
  const st = app.save.settings;
  const row = (label, key, after) => h('div.opt', h('span', label), toggle(st[key], v => { st[key] = v; app.persist(); app.applySettings(); after?.(); }));
  mount(h('div.page', topBar(app, 'Settings'),
    h('div.setup',
      row('Sound effects', 'sound'), row('Music', 'music'), row('Screen shake', 'shake'), row('Damage numbers', 'numbers'), row('Aim moves with the mouse', 'aim'),
      h('div.opt', h('span', 'Phone controls'), seg(['auto', 'on', 'off'], ['Automatic', 'Always', 'Never'], st.touch, v => { st.touch = v; app.persist(); app.applySettings(); app.go('settings'); })),
      h('div.opt', h('span', 'Start again'), btn('Wipe my progress', () => modal('Start again?', 'This deletes all your levels, coins, fighters, fruits and achievements. It can\'t be undone.', [
        { text: 'Yes, wipe it', cls: 'red', fn: () => modal('Are you really sure?', 'Everything will be gone.', [{ text: 'Wipe everything', cls: 'red', fn: () => { app.wipe(); toast('Progress wiped.'); } }, { text: 'Keep it' }]) },
        { text: 'Keep it' }]), 'red'))),
    keysSection(app),
    h('p.hint', 'Your progress is kept in this browser. If you play on a TRI_BOI Premium account, it follows you to your other devices.')));
}

// The Keys part of Settings: every action's key for one player, two
// players' Player 1, or Player 2, with a button to change each one.
function keysSection(app) {
  const st = app.save.settings;
  const who = app.keysTab || 'solo';
  const list = keysOf(who);
  const save = () => { app.persist(); app.applySettings(); app.go('settings'); };
  const change = (k, label) => {
    const close = modal('Press a key', `Press the key you want for ${label}, or click a mouse button inside this box (M1 is the left button, M2 the right). Press Esc to cancel.`, [{ text: 'Cancel', fn: () => captureKey(null) }]);
    captureKey(code => {
      close();
      if (!code) { app.go('settings'); return; }
      const keys = st.keys || (st.keys = {});
      const mine = keys[who] || (keys[who] = {});
      // A key can only do one thing per player: take it off any other action.
      for (const [other] of ACTIONS) {
        if (other === k) continue;
        const cur = mine[other] || [...keysOf(who)[other]];
        if (cur.includes(code)) {
          mine[other] = cur.filter(c => c !== code);
          const name = ACTIONS.find(a => a[0] === other)[1];
          toast(mine[other].length ? `${keyName(code)} was taken off ${name}.` : `${name} has no key now: give it one.`, mine[other].length ? '' : 'bad');
        }
      }
      mine[k] = [code];
      audio.ui('ok');
      save();
    });
  };
  return h('div',
    h('h3', 'Keys'),
    h('p.hint', 'Tap Change, then press the key or mouse button you want. Left click (M1) attacks to start with. Controllers and phone buttons stay the same.'),
    h('div.seg.tabs', [['solo', 'One player'], ['P1', 'Two players: Player 1'], ['P2', 'Two players: Player 2']].map(([v, t]) => h('button' + (v === who ? '.on' : ''), { text: t, onclick: () => { app.keysTab = v; app.go('settings'); } }))),
    h('table.keys.rebind', ACTIONS.map(([k, label]) => h('tr', h('td', label), h('td', list[k].length ? list[k].map(c => h('kbd', keyName(c))) : h('span.nokey', 'No key')), h('td', btn('Change', () => change(k, label)))))),
    btn('Reset these keys', () => { if (st.keys) delete st.keys[who]; audio.ui('ok'); save(); }));
}

// How to play: the controls and the big ideas.
export function help(app) {
  const k = (keys, what) => h('tr', h('td', h('kbd', keys)), h('td', what));
  mount(h('div.page', topBar(app, 'How to play'),
    h('div.help',
      h('h3', 'The idea'),
      h('p', 'Knock your rival\'s health to zero. Fighters are floppy ragdolls: big hits send them flying, tumbling and bouncing off walls. Falling off the arena costs health and puts you back on.'),
      h('h3', 'Keyboard (one player)'),
      h('table.keys', k('A D or ← →', 'Move'), k('W, ↑ or Space', 'Jump (twice for a double jump)'), k('S or ↓', 'Block on the ground; hold with Jump to drop through thin platforms'), k('J or left click (M1)', 'Attack (press again for a combo; hold up for an uppercut, down in the air to stomp)'),
        k('K L U I', 'Your Wildfruit\'s four moves'), k('O', 'Ultimate (needs lots of energy)'), k('Shift', 'Tap: Nerve on or off. Hold: Crown burst'), k('P', 'Awaken when the purple meter is full'), k('Mouse', 'Aim: moves and attacks go towards the cursor (you can turn this off in Settings)'), k('Esc', 'Pause')),
      h('p.hint', 'These are the starting keys. You can change any of them in Settings.'),
      h('h3', 'Two players on one keyboard'),
      h('p', 'Player 1 uses W A S D, Space, J K L U I O, Left Shift and P. Player 2 uses the arrows, the number pad (1 attack, 2 3 4 5 moves, 6 ultimate, 0 Nerve, Enter awaken), or , . / ; \' ] with Right Shift and Enter.'),
      h('h3', 'Controllers'),
      h('p', 'Stick or D-pad to move, A jump, X attack, Y B LB RB moves, RT ultimate, LT Nerve, Back or a stick click to awaken, Start to pause.'),
      h('h3', 'Phone'),
      h('p', 'Drag the stick on the left to move (up aims up). Buttons on the right: HIT, JUMP, 1 to 4, ULT, NRV (Nerve) and AWK (awaken).'),
      h('h3', 'Wildfruits'),
      h('p', 'Every Wildfruit gives four moves, an ultimate, a passive power and an awakening. Element fruits make most plain hits pass through you. Warp fruits do strange tricks. Beast fruits turn you into a hybrid animal. Moves use energy (the blue bar) and have cooldowns. Fruits get stronger with mastery as you fight with them.'),
      h('h3', 'Nerve'),
      h('p', 'Keen Nerve dodges attacks, Steel Nerve hardens you and lets your hits land on Element bodies, and the rare Crown Nerve lets out a burst that stuns weaker foes.'),
      h('h3', 'Coins and unlocks'),
      h('p', 'Every fight earns experience and coins. Spend coins on fighters, Wildfruits, chests, Nerve training and cosmetics. Claim a reward every day and finish daily challenges for more.'))));
}

// ── Between fights and results ─────────────────────────────────────────

// The tournament bracket or the next boss, between matches of a run.
export function between(app, run) {
  let body;
  if (run.mode === 'tournament') {
    const rounds = [...run.results, run.alive];
    body = h('div.bracket', rounds.map((r, i) => h('div.bcol', h('h4', ['Quarter-finals', 'Semi-finals', 'Final', 'Champion'][i] || ''), r.map(idx => {
      const e = run.bracket[idx];
      return h('div.bentry' + (e.you ? '.you' : ''), portrait(FIGHTER_BY_ID[e.id], 34), h('span', entryName(e)), fruitIcon(FRUIT_BY_ID[e.fruit], 22));
    }))));
  } else {
    const boss = BOSSES[run.stage];
    body = h('div.nextboss', portrait(boss, 120), h('b', boss.name), h('p', boss.title), h('p', boss.bio), h('p.hint', 'Your health carries on to the next fight, with a little healed.'));
  }
  mount(h('div.page.between', h('h1', run.mode === 'tournament' ? 'You won! On to the ' + run.stageName() : 'Boss beaten!'), body,
    h('div.go', btn('Next fight', () => app.nextMatch(), 'big gold'), btn('Give up', () => app.quitRun()))));
}

// The end of a run: who won and what was earned.
export function results(app, run, earned) {
  const won = run.won;
  const lines = [];
  if (earned) {
    lines.push(h('li', `+${earned.xp} experience`), h('li', `+${earned.coins} coins`));
    if (earned.levelUp) lines.push(h('li.big', `Level up! You are now level ${earned.levelUp} (+${earned.levelCoins} coins)`));
    if (earned.masteryUp) lines.push(h('li.big', `${FRUIT_BY_ID[run.cfg.p1.fruit]?.name} mastery ${earned.masteryUp}!`));
    for (const a of earned.ach) lines.push(h('li.big', `🏅 ${a.name} (+${a.coins} coins)`));
    for (const c of earned.challenges) lines.push(h('li', `✅ Challenge: ${c.name} (+${c.coins} coins)`));
  }
  const head = run.mode === 'survival' ? `You reached wave ${run.wave}!`
    : run.mode === 'training' ? 'Training over'
      : run.mode === 'watch' ? (run.wins[0] > run.wins[1] ? 'Left side wins!' : run.wins[1] > run.wins[0] ? 'Right side wins!' : 'A draw!')
        : run.mode === 'versus' || (run.cfg.p2 && run.mode !== 'team') ? (run.wins[0] > run.wins[1] ? 'Player 1 wins!' : run.wins[1] > run.wins[0] ? 'Player 2 wins!' : 'A draw!')
          : won ? (run.mode === 'tournament' ? 'CHAMPION!' : run.mode === 'bossrush' ? 'Every boss beaten!' : 'VICTORY!') : 'Defeated...';
  const t = run.totals;
  mount(h('div.page.results',
    h('h1' + (won ? '.win' : ''), head),
    run.mode !== 'survival' && run.mode !== 'training' && run.mode !== 'tournament' && run.mode !== 'bossrush' ? h('p.score', `${run.wins[0]} - ${run.wins[1]}`) : null,
    h('div.rstats', h('span', `💥 ${Math.round(t.dmg)} damage`), h('span', `☠️ ${t.kos} knock-outs`), h('span', `⚡ ${t.ults} ultimates`), h('span', `🌀 ${t.dodges} dodges`)),
    lines.length ? h('ul.earned', lines) : null,
    h('div.go', btn('Play again', () => app.again(), 'big gold'), btn('Change setup', () => app.go('setup')), btn('Menu', () => app.go('title')))));
  if (earned?.levelUp) audio.ui('level');
}
