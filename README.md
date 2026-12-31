# Ragtide Duel

A floppy ragdoll fighting game in the browser by TRI_BOI Games. Pirates with wild fruit powers knock each other flying across twelve arenas. Original game: every character, fruit, move, arena, picture and sound is our own and made by the game's code.

## What's in it

- **24 fighters** with their own looks, stats and fighting styles (Brawler, Blade, Kicker, Gunner, Staff, Grappler, Dancer, Giant), plus **5 bosses** for Boss Rush.
- **63 Wildfruits** in three kinds (Element, Warp, Beast) and six rarities (Common to Mythical). Each has four moves, an ultimate, a passive power and an awakening: **378 abilities**, built from 21 kinds of move (projectiles, beams, dashes, slams, waves, pulls, zones, rain, strikes, grabs, teleports, summons, walls, orbits, counters, traps, beast forms...).
- **Nerve**, a fighting spirit separate from fruits: Keen (dodge), Steel (armour, hits Element bodies) and the rare Crown (a burst that stuns).
- **Awakening**: fill the meter, press P, and grow stronger for 12 seconds.
- **Ragdoll physics**: big hits send fighters tumbling, bouncing off walls and floors.
- **12 arenas** with hazards (water, lava, spikes, cannons, lightning, wind, falling rocks, moving platforms, geysers, quicksand) and breakable crates, barrels and kegs, plus a practice cove.
- **9 modes**: Classic Duel, Local Versus (two on one keyboard), Team Battle (2v2 or 3v3), Tournament, Survival, Boss Rush, Fruit Randomizer, AI Battle (watch) and Training.
- **Computer players** at Easy, Normal, Hard and Expert.
- **Progress** kept in the browser: levels, coins, unlocking fighters and fruits, fruit chests, fruit mastery (10 levels), Nerve training, 26 achievements, a daily reward with streaks, daily challenges and cosmetics (trails, auras, banners). A TRI_BOI Premium player's progress follows them to other devices.
- **Wildfruit Almanac**: search, filter by kind, rarity and owned, read every move, preview the awakened look and beast form, see mastery, equip and buy.
- **Controls** for keyboard (one or two players), controllers and phones (joystick and buttons).

## Controls

| | Player 1 | Player 2 (two-player) |
|---|---|---|
| Move | A D (or arrows when alone) | ← → |
| Jump | W or Space | ↑ |
| Block / drop through | S | ↓ |
| Attack | J or left click (M1) | Num1 or , |
| Moves | K L U I | Num2-5 or . / ; ' |
| Ultimate | O | Num6 or ] |
| Nerve (tap / hold) | Shift | Num0 or Right Shift |
| Awaken | P | Enter |

With a mouse, moves and attacks aim at the cursor (Player 1 only; turn it off in Settings with "Aim moves with the mouse").

Esc pauses. Controllers: stick to move, A jump, X attack, Y B LB RB moves, RT ultimate, LT Nerve, Back awaken, Start pause.

## Running it

```bash
npm start      # the game and its server at http://localhost:8787 (npx wrangler dev)
npm run serve  # only the files at http://localhost:5173 (no account name or cloud saves)
npm test       # data checks, every move of every fruit, whole computer fights in every mode
```

`?debug=1` puts the game in `window.S`; `?touch=1` forces the phone controls.

## Where to play

https://ragtide.triboigames.com (testing copy: https://dev-ragtide.triboigames.workers.dev).

## Not finished

- Cloud saves need `ragtide` added to the accounts service's list of games.
- Two controllers at once and real phones haven't been tried on real devices yet.
- No online play: everything is on one device.
