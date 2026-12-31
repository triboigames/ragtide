// Every fighter in Ragtide Duel, and the bosses of Boss Rush, as plain data.
// All of them are our own pirates, navy officers and sea folk.
//
// Stats (1 is average): hp is health, spd running speed, jump jump height,
// pow damage, wt weight (heavier is harder to knock away), def how much less
// damage they take, size how big they are. style is how their basic attack
// works (see STYLES). crown means they are born with Crown Nerve.
// look is how they are drawn by render.js.

// How each fighting style's three-hit basic combo works: reach (how far in
// front), r (hit size), dmg per hit, kb on the last hit, and speed (hits per
// second). gun styles fire a shot on the last hit.
export const STYLES = {
  brawler: { name: 'Brawler', reach: 52, r: 30, dmg: [28, 30, 46], kb: [160, 180, 560], rate: 3.2, blurb: 'Quick punches, a big finishing hook.' },
  blade: { name: 'Blade', reach: 74, r: 36, dmg: [32, 34, 52], kb: [170, 190, 600], rate: 2.8, slash: true, blurb: 'Long sword swings that hit hard.' },
  kicker: { name: 'Kicker', reach: 66, r: 32, dmg: [26, 30, 50], kb: [160, 200, 640], rate: 3, ang: 55, blurb: 'Fast kicks, the last one launches upward.' },
  gunner: { name: 'Gunner', reach: 46, r: 28, dmg: [24, 24, 40], kb: [150, 150, 380], rate: 3, gun: true, blurb: 'Two jabs, then a pistol shot.' },
  staff: { name: 'Staff', reach: 92, r: 30, dmg: [26, 28, 44], kb: [170, 180, 560], rate: 2.8, blurb: 'A long staff that keeps foes away.' },
  grappler: { name: 'Grappler', reach: 48, r: 34, dmg: [30, 32, 40], kb: [150, 150, 820], rate: 2.6, throwLast: true, blurb: 'Grabs and throws on the last hit.' },
  dancer: { name: 'Dancer', reach: 56, r: 30, dmg: [20, 22, 24, 40], kb: [120, 120, 140, 520], rate: 4.2, blurb: 'Four lightning-fast spinning hits.' },
  giant: { name: 'Giant', reach: 70, r: 44, dmg: [40, 44, 64], kb: [220, 240, 720], rate: 2.1, blurb: 'Slow, heavy swings that crush.' },
};

// Builds one fighter entry.
function P(id, name, title, style, stats, look, fruit, cost, bio, extra = {}) {
  return { id, name, title, style, ...stats, look, fruit, cost, bio, ...extra };
}

// Shortcut for stats.
const S = (hp, spd, jump, pow, wt, def, size = 1) => ({ hp, spd, jump, pow, wt, def, size });

export const FIGHTERS = [
  P('kip', 'Kip Larkspur', 'Rookie of the Rolling Waves', 'brawler', S(1, 1.05, 1.05, 1, 1, 1),
    { skin: '#f2c49a', hair: '#2a1a10', hairStyle: 'spiky', hat: 'bandana', hatColor: '#e0342a', shirt: '#2a6adf', pants: '#e8d6a8', scarf: '#e0342a', eyes: '#2a1a10' },
    'pogo', 0, 'A cheerful rookie who wants the biggest bounty on every sea. Never stays down for long.'),
  P('vela', 'Vela Storn', 'Weather Reader', 'staff', S(0.9, 1.1, 1.05, 0.95, 0.85, 0.95),
    { skin: '#f6d2b8', hair: '#ff8a3a', hairStyle: 'long', hat: 'none', shirt: '#3ac9a0', pants: '#2a3a5a', eyes: '#2a6a3a' },
    'volt', 0, 'Can smell a storm three islands away. Fights with a brass weather staff.'),
  P('bram', 'Bram Ironjaw', 'The Harbour Wall', 'giant', S(1.35, 0.85, 0.85, 1.15, 1.5, 1.1, 1.25),
    { skin: '#c98a5a', hair: '#6a6a6a', hairStyle: 'bald', hat: 'none', beard: '#6a6a6a', shirt: '#7a4a2a', pants: '#3a3a3a', eyes: '#1a1a1a' },
    'granite', 0, 'Once held a sinking pier up for a whole night. Hits like a falling mast.'),
  P('saba', 'Saba Quill', 'Twin-Blade Wanderer', 'blade', S(1, 1.05, 1, 1.1, 0.95, 1),
    { skin: '#8a5a3a', hair: '#1a1a1a', hairStyle: 'ponytail', hat: 'none', shirt: '#1a1a2a', pants: '#5a1a2a', scarf: '#d9d9d9', eyes: '#6a3a1a' },
    'ember', 0, 'Travels from island to island looking for a worthy duel. Her two cutlasses never miss.'),
  P('otto', 'Otto Fenwick', 'Crack Shot', 'gunner', S(0.9, 1.05, 1, 1, 0.9, 0.95),
    { skin: '#f2d2b0', hair: '#c9a04a', hairStyle: 'curly', hat: 'tricorn', hatColor: '#3a2a1a', shirt: '#e8e8d0', pants: '#4a3a2a', eyes: '#3a5a9a' },
    'fizz', 0, 'Tells tall tales about every shot he ever made. Most of them are true.'),
  P('pip', 'Pip Marrow', 'Cabin Kid', 'dancer', S(0.8, 1.25, 1.2, 0.85, 0.7, 0.9, 0.85),
    { skin: '#ffe0c0', hair: '#5ad0ff', hairStyle: 'messy', hat: 'beanie', hatColor: '#ffcf3a', shirt: '#ff7ab0', pants: '#3a3a8a', eyes: '#1a1a1a' },
    'puff', 0, 'The smallest sailor on the ship and the hardest to catch.'),

  P('dorian', 'Dorian Vex', 'Navy Captain', 'blade', S(1.1, 1, 1, 1.05, 1.05, 1.05),
    { skin: '#e8c0a0', hair: '#d9d9d9', hairStyle: 'slick', hat: 'captain', hatColor: '#f2f2f2', shirt: '#2a3a8a', pants: '#f2f2f2', coat: '#f2f2f2', eyes: '#3a3a3a' },
    'frost', 800, 'A strict Navy captain who follows every rule except the one about mercy.'),
  P('mags', 'Mags Hollow', 'Scrap Queen', 'grappler', S(1.1, 0.95, 0.95, 1.1, 1.15, 1.05),
    { skin: '#d09a6a', hair: '#3a1a1a', hairStyle: 'bun', hat: 'goggles', shirt: '#8a6a3a', pants: '#3a4a3a', eyes: '#4a2a1a' },
    'lode', 900, 'Builds ships out of junk and throws anything that is not nailed down.'),
  P('jun', 'Jun Kestrel', 'Sky Pirate', 'kicker', S(0.95, 1.15, 1.2, 1, 0.85, 0.95),
    { skin: '#f2d0a8', hair: '#1a1a1a', hairStyle: 'spiky', hat: 'goggles', shirt: '#3a8ad9', pants: '#f2f2f2', scarf: '#ffcf3a', eyes: '#1a1a1a' },
    'gale', 900, 'Sails a flying sloop and kicks like a hurricane.'),
  P('oona', 'Oona Reefsong', 'Coral Singer', 'staff', S(1, 1, 1.05, 1, 1, 1),
    { skin: '#7ad0c9', hair: '#2a5aaf', hairStyle: 'long', hat: 'shell', shirt: '#ff8a9a', pants: '#2a8a8a', eyes: '#ffcf3a' },
    'tide', 1000, 'A singer from under the reef. Her songs calm the sea, and her staff does not.'),
  P('grub', 'Grubb Barnacle', 'Bilge Brawler', 'brawler', S(1.2, 0.9, 0.9, 1.05, 1.25, 1.05, 1.1),
    { skin: '#a0c98a', hair: '#3a5a2a', hairStyle: 'mohawk', hat: 'none', beard: '#3a5a2a', shirt: '#5a3a1a', pants: '#2a2a2a', eyes: '#c9c93a' },
    'mire', 700, 'Lives in the bilge of a ship nobody has seen in years. Smells like it.'),
  P('lux', 'Luxa Brightwater', 'Lighthouse Keeper', 'gunner', S(0.95, 1.1, 1.05, 1, 0.9, 1),
    { skin: '#f6e0c8', hair: '#fff2a0', hairStyle: 'bob', hat: 'none', shirt: '#ffcf3a', pants: '#2a2a5a', eyes: '#3a8ad9' },
    'glow', 1400, 'Keeps the brightest lighthouse on the Crown Reef, and fires flares at troublemakers.'),
  P('morrow', 'Morrow Duskhand', 'Shadow Smuggler', 'dancer', S(0.95, 1.15, 1.05, 1.05, 0.9, 0.95),
    { skin: '#c9b0d9', hair: '#2a1a3a', hairStyle: 'long', hat: 'hood', hatColor: '#2a1a3a', shirt: '#3a2a4a', pants: '#1a1a1a', eyes: '#c93aff' },
    'gloom', 1800, 'Moves cargo nobody should ask about. Disappears when you look away.', { crown: true }),
  P('hask', 'Hask Varro', 'Iron Admiral', 'giant', S(1.3, 0.9, 0.9, 1.2, 1.4, 1.15, 1.2),
    { skin: '#d9b08a', hair: '#4a4a4a', hairStyle: 'short', hat: 'captain', hatColor: '#1a2a5a', beard: '#4a4a4a', shirt: '#1a2a5a', pants: '#1a2a5a', coat: '#f2f2f2', eyes: '#1a1a1a' },
    'anchor', 1600, 'An admiral so strict that even the sea waits for his orders.', { crown: true }),
  P('fen', 'Fennick Thorn', 'Island Herbalist', 'staff', S(1, 1, 1, 0.95, 1, 1),
    { skin: '#e0b890', hair: '#3a8a2a', hairStyle: 'messy', hat: 'leaf', shirt: '#6a4a2a', pants: '#3a5a2a', eyes: '#3a8a2a' },
    'thorn', 900, 'Grows medicine on the deck of his ship, and thorns for anyone who steps on it.'),
  P('roxie', 'Roxie Blastwick', 'Powder Monkey', 'gunner', S(0.95, 1.1, 1.05, 1.05, 0.9, 0.95, 0.95),
    { skin: '#f2c8a0', hair: '#ff3a3a', hairStyle: 'pigtails', hat: 'none', shirt: '#2a2a2a', pants: '#8a5a2a', scarf: '#ffcf3a', eyes: '#1a1a1a' },
    'cannon', 1000, 'Loves the sound of a cannon more than anything. Always a little bit singed.'),
  P('tamsin', 'Tamsin Wrack', 'Storm Duelist', 'blade', S(1, 1.1, 1.05, 1.1, 0.95, 1),
    { skin: '#e8c8a8', hair: '#d9d9ff', hairStyle: 'short', hat: 'tricorn', hatColor: '#3a3a8a', shirt: '#f2f2f2', pants: '#3a3a8a', coat: '#3a3a8a', eyes: '#3a3a8a' },
    'rift', 2200, 'Duels on ship masts in thunderstorms for fun.', { crown: true }),
  P('boone', 'Boone Gallow', 'Bounty Hunter', 'grappler', S(1.1, 1, 1, 1.05, 1.1, 1.05),
    { skin: '#8a5a3a', hair: '#1a1a1a', hairStyle: 'short', hat: 'wide', hatColor: '#5a3a1a', beard: '#1a1a1a', shirt: '#8a2a2a', pants: '#3a2a1a', eyes: '#1a1a1a' },
    'chain', 1200, 'Has caught a hundred pirates and only lost one. He is still looking.'),
  P('nell', 'Nell Saltmarsh', 'Ship\'s Doctor', 'kicker', S(1, 1.05, 1.05, 0.95, 0.95, 1),
    { skin: '#f6d8c0', hair: '#5a2a1a', hairStyle: 'bun', hat: 'none', shirt: '#f2f2f2', pants: '#3a8a8a', coat: '#f2f2f2', eyes: '#3a5a2a' },
    'clock', 2400, 'Patches up her crew in seconds. Some say she borrows the seconds from somewhere.'),
  P('ruk', 'Ruk Stonebelly', 'Mountain Pirate', 'giant', S(1.4, 0.8, 0.85, 1.2, 1.5, 1.1, 1.35),
    { skin: '#b08a6a', hair: '#c9c9c9', hairStyle: 'bald', hat: 'horns', beard: '#c9c9c9', shirt: '#4a3a2a', pants: '#2a2a2a', eyes: '#1a1a1a' },
    'behemoth', 2600, 'A giant from the mountain islands who sails in a ship carved from one tree.', { crown: true }),
  P('isla', 'Isla Vane', 'Masked Thief', 'dancer', S(0.9, 1.2, 1.15, 1, 0.8, 0.95),
    { skin: '#f2d0b0', hair: '#1a1a1a', hairStyle: 'bob', hat: 'mask', shirt: '#8a1a3a', pants: '#1a1a1a', eyes: '#1a1a1a' },
    'mirage', 1500, 'Steals from the rich, the poor, and especially the Navy.'),
  P('corwin', 'Corwin Blackmast', 'Ghost Ship Captain', 'blade', S(1.15, 0.95, 1, 1.15, 1.1, 1.05, 1.1),
    { skin: '#b0c0c9', hair: '#2a2a2a', hairStyle: 'long', hat: 'tricorn', hatColor: '#1a1a1a', beard: '#2a2a2a', shirt: '#2a2a3a', pants: '#1a1a1a', coat: '#3a1a1a', eyes: '#ff3a3a', patch: true },
    'kraken', 3000, 'Captain of a ship that sank a hundred years ago and keeps sailing.', { crown: true }),
  P('suki', 'Suki Mariko', 'Kite Fighter', 'kicker', S(0.9, 1.15, 1.2, 1, 0.85, 0.95, 0.95),
    { skin: '#f6dcc0', hair: '#1a1a3a', hairStyle: 'pigtails', hat: 'none', shirt: '#ff5a5a', pants: '#f2f2f2', scarf: '#ffcf3a', eyes: '#1a1a3a' },
    'paper', 1100, 'Flies kites in storms and fights with folded paper sharp as steel.'),
  P('drake', 'Drake Emberly', 'Dragon Hunter', 'brawler', S(1.15, 1, 1, 1.1, 1.1, 1.05, 1.05),
    { skin: '#d9a07a', hair: '#ff5a1a', hairStyle: 'spiky', hat: 'none', shirt: '#2a5a2a', pants: '#3a2a1a', scarf: '#ff5a1a', eyes: '#ff9a1a', scar: true },
    'wyvern', 2800, 'Hunted a wyvern for ten years, then ate a fruit that turned him into one.'),
];

// The bosses of Boss Rush: huge, tough, and with their own tricks (mech).
// mech: armor (big hits only make them flinch), summon (calls minions),
// enrage (faster and stronger under half health), hazard (makes the arena dangerous).
export const BOSSES = [
  P('b_gullet', 'Mother Gullet', 'Queen of the Feast Isles', 'giant', S(5, 0.75, 0.8, 1.2, 3, 1.1, 2),
    { skin: '#f2b090', hair: '#ff7ab0', hairStyle: 'bun', hat: 'crown', shirt: '#ff5a9a', pants: '#ffcf3a', eyes: '#1a1a1a' },
    'jelly', 0, 'A giant queen who eats whole ships for breakfast.', { boss: true, mech: ['armor', 'summon'] }),
  P('b_varro', 'Grand Admiral Varro', 'Fist of the Navy', 'giant', S(5.5, 0.85, 0.9, 1.25, 3, 1.15, 1.8),
    { skin: '#d9b08a', hair: '#4a4a4a', hairStyle: 'short', hat: 'captain', hatColor: '#1a2a5a', beard: '#4a4a4a', shirt: '#1a2a5a', pants: '#1a2a5a', coat: '#f2f2f2', eyes: '#1a1a1a' },
    'anchor', 0, 'The Navy\'s strongest admiral, with a fortress of cannons behind him.', { boss: true, mech: ['armor', 'hazard'], crown: true }),
  P('b_drowned', 'The Drowned King', 'Ruler of the Sunken Fleet', 'blade', S(6, 0.9, 1, 1.25, 3, 1.15, 1.9),
    { skin: '#7ab0a0', hair: '#2a4a3a', hairStyle: 'long', hat: 'crown', beard: '#2a4a3a', shirt: '#2a3a3a', pants: '#1a2a2a', coat: '#3a5a4a', eyes: '#3affd0' },
    'tide', 0, 'A king who drowned with his whole fleet and came back angrier.', { boss: true, mech: ['armor', 'enrage', 'summon'] }),
  P('b_storm', 'Storm Emperor Kael', 'Master of the Endless Gale', 'staff', S(6, 1, 1.1, 1.3, 2.5, 1.15, 1.7),
    { skin: '#e0c8b0', hair: '#f2f2ff', hairStyle: 'long', hat: 'crown', beard: '#f2f2ff', shirt: '#2a2a6a', pants: '#2a2a6a', coat: '#ffcf3a', eyes: '#fff04a' },
    'thunderbird', 0, 'An emperor who rules the skies above every sea.', { boss: true, mech: ['armor', 'enrage', 'hazard'], crown: true }),
  P('b_abyss', 'Abyssal Leviathan Nox', 'The Thing Below', 'giant', S(7, 0.9, 1, 1.35, 3.5, 1.2, 2.2),
    { skin: '#3a2a4a', hair: '#8a3aff', hairStyle: 'spiky', hat: 'horns', shirt: '#1a1a2a', pants: '#1a1a2a', eyes: '#ff3af0' },
    'gloom', 0, 'Nobody knows what Nox is. Nobody who found out came back.', { boss: true, mech: ['armor', 'enrage', 'summon', 'hazard'], crown: true }),
];

// Looks a fighter (or boss) up by its id.
export const FIGHTER_BY_ID = Object.fromEntries([...FIGHTERS, ...BOSSES].map(f => [f.id, f]));

// The fighters a brand-new player can use straight away (cost 0).
export const STARTER_FIGHTERS = FIGHTERS.filter(f => f.cost === 0).map(f => f.id);

// The names CPU opponents go by when they aren't a named fighter's own.
export const CPU_TAGS = ['CPU'];
