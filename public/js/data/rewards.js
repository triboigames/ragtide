// Everything a player can earn: achievements, daily challenges, the daily
// reward, cosmetics, and the prices of Nerve training. Plain data; the rules
// that use it are in progress.js.

// Achievements. check(stats, save) is true once it's earned; coins are paid once.
export const ACHIEVEMENTS = [
  { id: 'first_win', name: 'First Victory', desc: 'Win your first match.', coins: 100, check: s => s.wins >= 1 },
  { id: 'wins10', name: 'Rising Pirate', desc: 'Win 10 matches.', coins: 300, check: s => s.wins >= 10 },
  { id: 'wins50', name: 'Terror of the Seas', desc: 'Win 50 matches.', coins: 1000, check: s => s.wins >= 50 },
  { id: 'kos100', name: 'Hundred Knockouts', desc: 'Knock out 100 fighters.', coins: 800, check: s => s.kos >= 100 },
  { id: 'dmg10k', name: 'Heavy Hitter', desc: 'Deal 10,000 damage in total.', coins: 400, check: s => s.dmg >= 10000 },
  { id: 'dmg100k', name: 'Walking Storm', desc: 'Deal 100,000 damage in total.', coins: 1500, check: s => s.dmg >= 100000 },
  { id: 'awaken1', name: 'True Power', desc: 'Awaken a Wildfruit.', coins: 150, check: s => s.awakens >= 1 },
  { id: 'awaken25', name: 'Always Awake', desc: 'Awaken 25 times.', coins: 600, check: s => s.awakens >= 25 },
  { id: 'crown1', name: 'Born to Rule', desc: 'Let out a Crown Nerve burst.', coins: 200, check: s => s.crowns >= 1 },
  { id: 'dodge50', name: 'Untouchable', desc: 'Dodge 50 attacks.', coins: 400, check: s => s.dodges >= 50 },
  { id: 'tourney', name: 'Champion', desc: 'Win a Tournament.', coins: 600, check: s => s.tourneyWins >= 1 },
  { id: 'tourney5', name: 'Grand Champion', desc: 'Win 5 Tournaments.', coins: 1500, check: s => s.tourneyWins >= 5 },
  { id: 'surv5', name: 'Survivor', desc: 'Reach wave 5 in Survival.', coins: 300, check: s => s.survivalBest >= 5 },
  { id: 'surv15', name: 'Last Pirate Standing', desc: 'Reach wave 15 in Survival.', coins: 1200, check: s => s.survivalBest >= 15 },
  { id: 'boss1', name: 'Giant Slayer', desc: 'Beat a boss in Boss Rush.', coins: 400, check: s => s.bossKills >= 1 },
  { id: 'bossall', name: 'Legend of the Seas', desc: 'Clear the whole Boss Rush.', coins: 2500, check: s => s.bossClears >= 1 },
  { id: 'team', name: 'Crewmates', desc: 'Win a Team Battle.', coins: 250, check: s => s.teamWins >= 1 },
  { id: 'random', name: 'Lucky Bite', desc: 'Win a Fruit Randomizer match.', coins: 250, check: s => s.randomWins >= 1 },
  { id: 'fruits10', name: 'Collector', desc: 'Own 10 Wildfruits.', coins: 400, check: (s, sv) => sv.fruits.length >= 10 },
  { id: 'fruits30', name: 'Fruit Hoarder', desc: 'Own 30 Wildfruits.', coins: 1500, check: (s, sv) => sv.fruits.length >= 30 },
  { id: 'fruitsall', name: 'Living Almanac', desc: 'Own every Wildfruit.', coins: 5000, check: (s, sv, n) => sv.fruits.length >= n.fruits },
  { id: 'fighters10', name: 'Full Crew', desc: 'Unlock 10 fighters.', coins: 600, check: (s, sv) => sv.fighters.length >= 10 },
  { id: 'mastery10', name: 'Fruit Master', desc: 'Reach mastery 10 with a Wildfruit.', coins: 1000, check: (s, sv) => Object.values(sv.mastery).some(x => x >= 3000) },
  { id: 'perfect', name: 'Not a Scratch', desc: 'Win a match without losing any health.', coins: 500, check: s => s.perfects >= 1 },
  { id: 'level10', name: 'Seasoned', desc: 'Reach player level 10.', coins: 500, check: (s, sv) => sv.level >= 10 },
  { id: 'level25', name: 'Old Salt', desc: 'Reach player level 25.', coins: 1500, check: (s, sv) => sv.level >= 25 },
];

// Daily challenges: three are picked each day. key is the number in a
// match's result that counts towards it, goal how much is needed.
export const CHALLENGES = [
  { id: 'win3', name: 'Win 3 matches', key: 'won', goal: 3, coins: 200 },
  { id: 'ko8', name: 'Knock out 8 fighters', key: 'kos', goal: 8, coins: 200 },
  { id: 'dmg3k', name: 'Deal 3,000 damage', key: 'dmg', goal: 3000, coins: 200 },
  { id: 'element2', name: 'Win 2 matches with an Element fruit', key: 'wonElement', goal: 2, coins: 250 },
  { id: 'beast2', name: 'Win 2 matches with a Beast fruit', key: 'wonBeast', goal: 2, coins: 250 },
  { id: 'warp2', name: 'Win 2 matches with a Warp fruit', key: 'wonWarp', goal: 2, coins: 250 },
  { id: 'awaken3', name: 'Awaken 3 times', key: 'awakens', goal: 3, coins: 250 },
  { id: 'ult10', name: 'Use 10 ultimates', key: 'ults', goal: 10, coins: 200 },
  { id: 'nerve60', name: 'Keep Nerve on for 60 seconds', key: 'nerveT', goal: 60, coins: 200 },
  { id: 'surv4', name: 'Reach wave 4 in Survival', key: 'wave', goal: 4, max: true, coins: 300 },
  { id: 'tour1', name: 'Win a Tournament', key: 'tourneyWon', goal: 1, coins: 400 },
  { id: 'boss1', name: 'Beat a Boss Rush boss', key: 'bossKills', goal: 1, coins: 350 },
];

// The daily reward for each day of a streak (it starts again after day 7).
export const DAILY = [100, 150, 200, 250, 300, 400, 800];

// Cosmetics: trails behind your fighter, auras, and banner colours on the HUD.
export const COSMETICS = [
  { id: 'trail_none', kind: 'trail', name: 'No Trail', price: 0, color: null },
  { id: 'trail_sea', kind: 'trail', name: 'Sea Spray', price: 400, color: '#7fd0ff' },
  { id: 'trail_ember', kind: 'trail', name: 'Ember Sparks', price: 500, color: '#ff8a3a' },
  { id: 'trail_gold', kind: 'trail', name: 'Gold Dust', price: 900, color: '#ffd24a' },
  { id: 'trail_void', kind: 'trail', name: 'Void Wisps', price: 1200, color: '#a05aff' },
  { id: 'trail_rainbow', kind: 'trail', name: 'Rainbow Wake', price: 2000, color: 'rainbow' },
  { id: 'aura_none', kind: 'aura', name: 'No Aura', price: 0, color: null },
  { id: 'aura_tide', kind: 'aura', name: 'Tide Glow', price: 600, color: '#3ab0ff' },
  { id: 'aura_rose', kind: 'aura', name: 'Rose Glow', price: 600, color: '#ff5a9a' },
  { id: 'aura_sun', kind: 'aura', name: 'Sun Glow', price: 1000, color: '#ffe04a' },
  { id: 'aura_shadow', kind: 'aura', name: 'Shadow Glow', price: 1400, color: '#5a2a8a' },
  { id: 'banner_red', kind: 'banner', name: 'Red Banner', price: 0, color: '#c93a3a' },
  { id: 'banner_blue', kind: 'banner', name: 'Navy Banner', price: 300, color: '#2a4aaa' },
  { id: 'banner_green', kind: 'banner', name: 'Jade Banner', price: 300, color: '#2a8a5a' },
  { id: 'banner_gold', kind: 'banner', name: 'Gold Banner', price: 800, color: '#c9982a' },
  { id: 'banner_black', kind: 'banner', name: 'Black Flag', price: 1200, color: '#1a1a1a' },
];

// Nerve: what each kind does, and what each level unlocks.
export const NERVE = {
  keen: { name: 'Keen Nerve', color: '#5ae0ff', blurb: 'Sense attacks before they land.',
    perks: [[1, 'Dodge some attacks while Nerve is on.'], [4, 'Dodging slows the world for a moment.'], [7, 'Future sight: dodge more, and slip behind the attacker to hit back.']] },
  steel: { name: 'Steel Nerve', color: '#8a9aff', blurb: 'Harden your will into armour and force.',
    perks: [[1, 'More damage and less damage taken. Your hits land on Element bodies.'], [4, 'Your last combo hit sends out a shockwave.'], [7, 'Inner strike: even more damage.']] },
  crown: { name: 'Crown Nerve', color: '#ff4a4a', blurb: 'The rare will of a ruler. Hold the Nerve key to let it out.',
    perks: [[1, 'A shockwave that stuns weaker foes.'], [4, 'Crown coating: your punches crackle and knock harder.'], [7, 'A much bigger, stronger shockwave.']] },
};

// What it costs to train Nerve with coins (adds experience), and to awaken Crown Nerve.
export const NERVE_TRAIN_COST = 250;
export const NERVE_TRAIN_XP = 120;
export const CROWN_UNLOCK = { level: 12, coins: 3000 };

// What a Wildfruit chest costs: it gives a random fruit you don't own yet.
export const CHEST_COST = 900;
