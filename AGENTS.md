# Ragtide Duel: notes for coding assistants

Ragtide Duel is a 2D ragdoll fighting game in the browser: floppy pirate fighters with Wildfruit powers, Nerve, awakenings, nine modes, computer players and progress saved in the browser. People should start with `README.md`.

The plan for all TRI_BOI games is in [`PLAN.md`](https://github.com/triboigames/.github-private/blob/main/PLAN.md) in **core**, the organization repo (its GitHub name is `triboigames/.github-private`). Read it before starting anything bigger than a small fix. What's being worked on right now is on the [project board](https://github.com/orgs/triboigames/projects/1). Planning documents go in core's [`plans/`](https://github.com/triboigames/.github-private/tree/main/plans) folder, not in this repo.

## This is a learning project

Tristan is learning to program by making this game. So:

- Say what you are going to change and why, in plain language, before you change it.
- Keep changes small. One idea per change, so each one can be read and understood.
- When asked how to do something, explain it and point to the file and function. Do not write the code unless asked to.

## Rules

- **Every player is treated as under 13.** Never ask for or store an email, real name, age, photo or location. No chat, no online play, no ads, trackers or analytics. The only box a player types in is the Almanac's fruit search, which only filters the list and never leaves the page.
- **The player's account name comes from the accounts service**, through the game's Worker (`/api/player`); the browser never talks to accounts. It's only shown on the title screen. A Premium player's save follows them (`/api/save`, `public/js/cloud.js`).
- **Original work only.** Tristan asked for a game like a famous pirate anime crossed with a famous stick-figure duel game (28 December 2026). Everything here is our own: Wildfruits (Element, Warp, Beast), Nerve (Keen, Steel, Crown), our own fighters, moves, arenas and bosses. Never use that series' or that game's names, characters, fruit names, attack names, places or words. `npm test` fails on the borrowed words it knows (`BANNED` in `tests/run.js`). All art and sound is made by the game's own code (`art.js`, `render.js`, `audio.js`).
- **Rules live in plain modules.** `sim.js`, `moves.js`, `physics.js`, `ai.js`, `modes.js`, `progress.js` and `data/` never touch the page, so `npm test` can play whole fights in Node. Keep the page (`main.js`, `render.js`, `screens.js`, `ui.js`, `input.js`) out of them.
- Plain JavaScript (ES modules) with no framework and no build step, unless Tristan decides otherwise.
- No inline `<script>` or `style="..."` in HTML, including HTML built in JavaScript (the security policy in `public/_headers` forbids them). Build elements with `h()` in `ui.js`; setting `el.style` from JavaScript is fine.
- Every file starts with a comment saying what it is for, and every function has one saying what it does, in plain language. `npm test` checks the files start with one.
- Work on a branch, open a pull request into `dev`, and never merge into `main` unless a person says to. `dev` is the testing copy at https://dev-ragtide.triboigames.workers.dev; a pull request from `dev` into `main` releases.

## Running it

```bash
npm start      # the game and its server at http://localhost:8787 (npx wrangler dev)
npm run serve  # only the files at http://localhost:5173 (no account name)
npm test       # data, every move of every fruit, whole fights and every mode
```

`?debug=1` puts the app and the fight in `window.S` (`S.F.m` is the Match). `?touch=1` forces the phone controls.

## Where things are

- `public/js/data/fruits.js`: every Wildfruit as data (`F(...)`: kind, rarity, look, passives, four moves, ultimate, awakening). A move names a kind (`k`) and its numbers; a count is `cnt` (because `n` is the move's name).
- `public/js/data/fighters.js`: fighting `STYLES`, the 24 `FIGHTERS`, the 5 `BOSSES` (with `mech`). `data/arenas.js`: the 12 arenas (platforms, hazards, objects, spawns) and the practice cove. `data/rewards.js`: achievements, challenges, daily reward, cosmetics, Nerve perks and prices.
- `public/js/physics.js`: the ragdoll (`Ragdoll`), poses (`poseFor`) and platform collisions.
- `public/js/sim.js`: one round (`Match`): moving, jumping, basic attacks, casting, Nerve, awakening, hits and knockback, statuses, hazards, objects and bosses.
- `public/js/moves.js`: what every kind of move does (`castMove`) and the things it leaves in the fight (`stepEntities`).
- `public/js/ai.js`: the computer players, who press the same buttons a person does.
- `public/js/modes.js`: the nine modes (`MODES`) and `Run`, which strings rounds and matches together.
- `public/js/progress.js`: levels, coins, buying, chests, mastery, Nerve training, achievements, daily reward and challenges. `save.js` keeps it in the browser; `cloud.js` sends it to the account.
- `public/js/main.js`: start-up, the fight loop, the dummy, rounds and results. `screens.js`: every menu screen. `ui.js`: `h()`, windows and little canvases. `render.js`: drawing the fight and the HUD. `art.js`: fighters, beast forms, fruits, minions and portraits. `input.js`: keyboard, controllers and touch. `audio.js`: sounds and music.
- `src/worker.js`: `/api/player` and `/api/save`; every other address is a file from `public/`. `src/player.js` and `src/save.js` talk to accounts through the `ACCOUNTS` binding, like Tidebound's.
- `tests/run.js`: the checks `npm test` runs.

## Conventions

- Balance numbers live in `public/js/data/` and at the top of `sim.js`.
- A new fruit is one entry in `FRUITS`; give its moves kinds that already exist. `npm test` casts every move.
- The world is 1600 by 900 game units, y going down; a fighter's (x, y) is their feet. The fight steps in fixed 1/60 s steps.
- Progress is saved under `ragtide.save` (`save.js`). If its shape changes, bump `SAVE_VERSION` and teach `checkSave` in `progress.js` to mend old saves.

## Checking a change

Run `npm test`. Then `npm start`, play the part that changed, open the browser console and look for errors, and try a phone-sized window with `?touch=1`.

## Publishing

Published on 31 December 2026 (Tristan asked for it to be merged and connected). The repo is connected to Cloudflare, so **merging a pull request into `main` publishes** the game at https://ragtide.triboigames.com, and `dev` is the testing copy at https://dev-ragtide.triboigames.workers.dev. The Worker is `ragtide`. Don't merge into `main` or deploy unless a person asks. It goes on the website only when Steve or Tristan asks.
