// Every arena in Ragtide Duel, as plain data: its platforms, hazards and the
// things lying around that can be smashed. All places are our own.
//
// The world is 1600 wide and 900 tall, y going down. A platform is
// [x, y, width, height, type]: 'solid' blocks from every side, 'thru' can be
// jumped up through and dropped down from (hold down). Falling below
// fallY sends a fighter back to the top with a little damage.
//
// Hazards (sim.js runs them):
//   water {y}                 the sea below; falling in costs health
//   lava {y, rise, every}     burns and launches anyone who touches it
//   spikes {x, y, w}          hurts and bounces
//   cannon {x, y, dir, every} fires a cannonball now and then
//   lightning {every}         strikes a marked spot
//   wind {every, dur, force}  gusts that push everyone sideways
//   rocks {every}             rocks fall from the sky (with a shadow first)
//   mover {plat, dx, dy, period} moves a platform back and forth
//   geyser {x, y, every}      a jet that launches anyone standing on it
//   rock {force, period}      the ship rocks, sliding everyone gently
//   quicksand {x, y, w}       slows anyone standing in it
// Objects: crate (breaks), barrel (breaks, rolls), keg (explodes when hit).

export const WORLD_W = 1600;
export const WORLD_H = 900;

export const ARENAS = [
  { id: 'harbor', name: 'Gullwing Harbor', blurb: 'Wooden docks over the open sea. Don\'t fall in.',
    theme: 'harbor', sky: ['#7cc8ff', '#d8f0ff'], fallY: 1000,
    plats: [[160, 760, 1280, 140, 'solid'], [260, 590, 260, 18, 'thru'], [1080, 590, 260, 18, 'thru'], [640, 460, 320, 18, 'thru']],
    hazards: [{ type: 'water', y: 840 }],
    objects: [{ type: 'crate', x: 330, y: 760 }, { type: 'barrel', x: 1260, y: 760 }, { type: 'keg', x: 800, y: 460 }, { type: 'crate', x: 1140, y: 760 }],
    spawns: [420, 1180, 640, 960, 300, 1300] },

  { id: 'bastion', name: 'Navy Bastion', blurb: 'A stone fort whose cannons fire at anyone, friend or foe.',
    theme: 'fort', sky: ['#9ab8d8', '#e8eef5'], fallY: 1100, walls: true,
    plats: [[0, 780, 1600, 120, 'solid'], [0, 300, 120, 480, 'solid'], [1480, 300, 120, 480, 'solid'], [300, 600, 300, 20, 'thru'], [1000, 600, 300, 20, 'thru'], [650, 440, 300, 30, 'solid']],
    hazards: [{ type: 'cannon', x: 110, y: 330, dir: 1, every: 6 }, { type: 'cannon', x: 1490, y: 330, dir: -1, every: 6, offset: 3 }],
    objects: [{ type: 'crate', x: 400, y: 780 }, { type: 'crate', x: 1200, y: 780 }, { type: 'keg', x: 700, y: 440 }, { type: 'keg', x: 900, y: 440 }],
    spawns: [420, 1180, 640, 960, 260, 1340] },

  { id: 'caldera', name: 'Cinderpeak Caldera', blurb: 'Islands of rock floating on rising lava. Rocks rain from the sky.',
    theme: 'volcano', sky: ['#3a0a0a', '#ff6a2a'], fallY: 1000,
    plats: [[150, 720, 420, 180, 'solid'], [1030, 720, 420, 180, 'solid'], [640, 620, 320, 40, 'solid'], [380, 470, 220, 18, 'thru'], [1000, 470, 220, 18, 'thru'], [700, 330, 200, 18, 'thru']],
    hazards: [{ type: 'lava', y: 840, rise: 80, every: 14 }, { type: 'rocks', every: 5 }],
    objects: [{ type: 'keg', x: 260, y: 720 }, { type: 'barrel', x: 1340, y: 720 }],
    spawns: [360, 1240, 800, 480, 1110, 800] },

  { id: 'floe', name: 'Rimewater Floe', blurb: 'Slippery ice floes on a freezing sea. Slide carefully.',
    theme: 'ice', sky: ['#a8d8ff', '#f2fbff'], fallY: 1000, fric: 0.25,
    plats: [[120, 740, 560, 160, 'solid'], [920, 740, 560, 160, 'solid'], [700, 800, 200, 30, 'solid'], [300, 560, 240, 18, 'thru'], [1060, 560, 240, 18, 'thru'], [660, 430, 280, 26, 'solid']],
    hazards: [{ type: 'water', y: 830 }],
    objects: [{ type: 'crate', x: 220, y: 740 }, { type: 'crate', x: 1380, y: 740 }],
    spawns: [400, 1200, 800, 800, 260, 1340] },

  { id: 'spire', name: 'Cloudspire Temple', blurb: 'Floating temple stones high above the clouds, swept by wind.',
    theme: 'sky', sky: ['#4a8aff', '#ffe0f0'], fallY: 1050,
    plats: [[420, 700, 760, 40, 'solid'], [180, 540, 200, 18, 'thru'], [1220, 540, 200, 18, 'thru'], [620, 500, 360, 18, 'thru'], [720, 320, 160, 18, 'thru']],
    hazards: [{ type: 'wind', every: 9, dur: 2.5, force: 520 }],
    objects: [{ type: 'barrel', x: 500, y: 700 }, { type: 'barrel', x: 1100, y: 700 }],
    spawns: [560, 1040, 800, 280, 1320, 800] },

  { id: 'ruins', name: 'Verdant Ruins', blurb: 'An overgrown jungle temple full of vines, spikes and falling stones.',
    theme: 'jungle', sky: ['#2a6a3a', '#a8e08a'], fallY: 1100, walls: true,
    plats: [[0, 770, 1600, 130, 'solid'], [180, 600, 240, 18, 'thru'], [1180, 600, 240, 18, 'thru'], [560, 560, 480, 30, 'solid'], [300, 410, 200, 18, 'thru'], [1100, 410, 200, 18, 'thru'], [700, 290, 200, 18, 'thru']],
    hazards: [{ type: 'spikes', x: 720, y: 770, w: 160 }, { type: 'rocks', every: 7 }],
    objects: [{ type: 'crate', x: 120, y: 770 }, { type: 'crate', x: 1480, y: 770 }, { type: 'barrel', x: 640, y: 560 }],
    spawns: [380, 1220, 560, 1040, 200, 1400] },

  { id: 'bazaar', name: 'Sunscald Bazaar', blurb: 'A desert market on the dunes. Sandstorms and sinking sand.',
    theme: 'desert', sky: ['#ffb05a', '#fff0c0'], fallY: 1100, walls: true,
    plats: [[0, 780, 1600, 120, 'solid'], [240, 610, 280, 20, 'thru'], [1080, 610, 280, 20, 'thru'], [620, 480, 360, 20, 'thru']],
    hazards: [{ type: 'quicksand', x: 650, y: 780, w: 300 }, { type: 'wind', every: 11, dur: 3, force: 380 }],
    objects: [{ type: 'barrel', x: 300, y: 780 }, { type: 'barrel', x: 1300, y: 780 }, { type: 'crate', x: 700, y: 480 }, { type: 'keg', x: 900, y: 480 }],
    spawns: [380, 1220, 560, 1040, 200, 1400] },

  { id: 'lanterns', name: 'Lantern Festival Isle', blurb: 'A night festival of rooftops, lanterns and fireworks kegs.',
    theme: 'night', sky: ['#0a0a2a', '#3a2a6a'], fallY: 1100, walls: true,
    plats: [[0, 790, 1600, 110, 'solid'], [100, 640, 260, 18, 'thru'], [450, 560, 260, 18, 'thru'], [890, 560, 260, 18, 'thru'], [1240, 640, 260, 18, 'thru'], [670, 400, 260, 18, 'thru'], [250, 420, 180, 18, 'thru'], [1170, 420, 180, 18, 'thru']],
    hazards: [],
    objects: [{ type: 'keg', x: 230, y: 790 }, { type: 'keg', x: 800, y: 790 }, { type: 'keg', x: 1370, y: 790 }, { type: 'keg', x: 800, y: 400 }, { type: 'crate', x: 520, y: 560 }, { type: 'crate', x: 1080, y: 560 }],
    spawns: [400, 1200, 600, 1000, 200, 1400] },

  { id: 'depths', name: 'Blackhull Depths', blurb: 'The prison deep under a sea fortress, with spike pits between the cells.',
    theme: 'prison', sky: ['#1a1a1a', '#3a2a2a'], fallY: 1100, walls: true,
    plats: [[0, 780, 520, 120, 'solid'], [1080, 780, 520, 120, 'solid'], [520, 860, 560, 40, 'solid'], [600, 640, 400, 30, 'solid'], [200, 560, 220, 18, 'thru'], [1180, 560, 220, 18, 'thru'], [680, 420, 240, 18, 'thru']],
    hazards: [{ type: 'spikes', x: 520, y: 860, w: 560 }],
    objects: [{ type: 'crate', x: 120, y: 780 }, { type: 'crate', x: 1480, y: 780 }, { type: 'barrel', x: 700, y: 640 }],
    spawns: [300, 1300, 800, 450, 1150, 800] },

  { id: 'deck', name: 'Tempest Deck', blurb: 'The deck of a galleon in a thunderstorm. It rocks, and lightning strikes.',
    theme: 'storm', sky: ['#1a2a3a', '#5a6a7a'], fallY: 1000,
    plats: [[200, 740, 1200, 160, 'solid'], [120, 640, 120, 100, 'solid'], [1360, 640, 120, 100, 'solid'], [430, 520, 180, 16, 'thru'], [990, 520, 180, 16, 'thru'], [710, 340, 180, 16, 'thru']],
    hazards: [{ type: 'water', y: 850 }, { type: 'rock', force: 160, period: 8 }, { type: 'lightning', every: 6 }],
    objects: [{ type: 'barrel', x: 360, y: 740 }, { type: 'barrel', x: 1240, y: 740 }, { type: 'keg', x: 800, y: 740 }],
    spawns: [420, 1180, 620, 980, 300, 1300] },

  { id: 'gearwork', name: 'Gearwork Isle', blurb: 'A clockwork island where the platforms never stop moving.',
    theme: 'gears', sky: ['#5a4a3a', '#d9b87a'], fallY: 1050,
    plats: [[300, 740, 1000, 40, 'solid'], [150, 560, 220, 18, 'thru'], [1230, 560, 220, 18, 'thru'], [690, 520, 220, 18, 'thru'], [690, 320, 220, 18, 'thru']],
    hazards: [{ type: 'mover', plat: 1, dx: 0, dy: 160, period: 6 }, { type: 'mover', plat: 2, dx: 0, dy: 160, period: 6, offset: 3 }, { type: 'mover', plat: 4, dx: 360, dy: 0, period: 8 }],
    objects: [{ type: 'crate', x: 400, y: 740 }, { type: 'crate', x: 1200, y: 740 }],
    spawns: [450, 1150, 650, 950, 350, 1250] },

  { id: 'coral', name: 'Coral Palace', blurb: 'A palace on the sea floor. Everyone floats a little, and bubble jets launch you up.',
    theme: 'reef', sky: ['#0a3a6a', '#3ab0c9'], fallY: 1100, walls: true, grav: 0.6,
    plats: [[0, 790, 1600, 110, 'solid'], [180, 600, 220, 18, 'thru'], [1200, 600, 220, 18, 'thru'], [600, 560, 400, 18, 'thru'], [400, 400, 180, 18, 'thru'], [1020, 400, 180, 18, 'thru'], [720, 260, 160, 18, 'thru']],
    hazards: [{ type: 'geyser', x: 120, y: 790, every: 4 }, { type: 'geyser', x: 1480, y: 790, every: 4, offset: 2 }],
    objects: [{ type: 'crate', x: 800, y: 790 }, { type: 'barrel', x: 680, y: 560 }],
    spawns: [400, 1200, 600, 1000, 250, 1350] },
];

// Training uses a plain, safe room.
export const TRAINING_ARENA = { id: 'dojo', name: 'Practice Cove', blurb: 'A quiet beach cove for practising.',
  theme: 'harbor', sky: ['#ffc98a', '#ffe8c9'], fallY: 1100, walls: true,
  plats: [[0, 780, 1600, 120, 'solid'], [300, 600, 260, 18, 'thru'], [1040, 600, 260, 18, 'thru']],
  hazards: [], objects: [{ type: 'crate', x: 200, y: 780 }, { type: 'keg', x: 1400, y: 780 }], spawns: [600, 1000, 400, 1200] };

// Looks an arena up by its id.
export const ARENA_BY_ID = Object.fromEntries([...ARENAS, TRAINING_ARENA].map(a => [a.id, a]));
