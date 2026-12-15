# Dusty Gulch rework Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (inline) to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Two dynamite sites (Bank, Depot) on a railway that runs through both, a train on a round-synced timetable, a rebuilt Dusty Gulch that follows the new map guidelines, and checks that enforce them.

**Architecture:** The map stays a list of boxes in `shared/map.js` (north half authored, mirrored across z = 0). `map.sites` is a list (a helper falls back to `map.site` for the other maps). The server's bomb, bot and train code read the list and a per-round timetable. The client draws the rings, the lamp and the minimap from the same data. A new `tools/map-analysis.js` measures a map (path lengths, openings, sightlines); `test/map-rules.test.js` and `tools/map-report.js` use it.

**Tech Stack:** Node 24, ES modules, node:test, Three.js (client), Playwright browser stages.

**Spec:** `docs/superpowers/specs/2026-12-15-gulch-rework-design.md` (rules: `docs/map-design-guidelines.md`)

## Global Constraints

- Map size stays `{ minX: -40, maxX: 40, minZ: -30, maxZ: 30 }`; 8 spawns per team; spawn y = 0; no obstacle top between 0.05 and 0.85 m (existing test).
- Outlaws spawn in the north (z < 0), Lawmen in the south, so the existing "x < -25" assertions move.
- Plant 3 s, fuse 40 s, defuse 6 s, rewards unchanged; `BOMB_RADIUS` 15.
- Train: rails z = 0, 16 m long, lethal and bullet-stopping as today; first pass 25 s after the round goes live, then every 30 s, alternating direction; lamp red 8 s ahead, whistle 4 s ahead.
- Devil's Mine and Nugget Creek behave as before (`map.site`, the old train rules if they have one).
- Commit messages end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. Nothing is pushed without the user's say-so.

## Review Focus

- A map with a single `site` (the other two maps) must still plant, bot and draw as before.
- A planted bomb is never on the rails; a bomb planted in ring A is defused only in ring A's range.
- The train's timetable resets every round, and a pause or lobby never starts a pass.
- Bots on the rails when a pass is due step off; no bot walks through the lethal rails during a pass.
- Both spawns are equally far (nav path) from each site, and no spawn sees the enemy spawn.

---

### Task 1: Map analysis and the rules check

**Files:**
- Create: `tools/map-analysis.js`, `tools/map-report.js`, `test/map-analysis.test.js`, `test/map-rules.test.js`
- Modify: `package.json` (script `map:report`)

**Interfaces:**
- Produces: `analyse(map)` returning `{ pathLength(from, to) /* metres along the nav grid, Infinity if none */, openings(site) /* number of distinct gaps into the ring's surroundings */, longestLine(box = whole map) /* metres */, seesEachOther(a, b) }`; helper `spawnCentre(map, team)`.

- [ ] **Step 1:** In `test/map-analysis.test.js`, write tests on tiny synthetic maps: `pathLength` equals the straight distance in an open field and goes around a wall; `openings` counts 3 for a ring in a room with three doors; `longestLine` of an open 20 m yard is about 20.
- [ ] **Step 2:** Run `node --test test/map-analysis.test.js`; Expected: FAIL (module missing).
- [ ] **Step 3:** Implement `tools/map-analysis.js` on top of `server/navmap.js` (`createNav`) and `shared/raycast.js` (`rayWorld`); openings by flood fill on the 0.5 m nav grid from the ring's edge outward to 14 m, counting separate connected passages where the ring's surroundings meet the rest of the map.
- [ ] **Step 4:** Run the same tests; Expected: PASS.
- [ ] **Step 5:** Write `test/map-rules.test.js` that runs these checks for every map in `MAPS` that has `rules: true` (only Gulch will): equal path length from each team's spawn centre to each site (within 1 m); path length spawn to nearest site opening in 28 to 36 m, site-to-site in 40 to 52 m (own side's road); every site has exactly 3 openings; longest line of sight at most 32 m, except the rails line (80 m, listed); no spawn sees the enemy spawn centre; the rails are clear of every spawn and horse start; all spawns connected; no spawn inside a box.
- [ ] **Step 6:** Run `node --test test/map-rules.test.js`; Expected: PASS vacuously for now (no map has `rules: true`; a sanity test asserts that Gulch is meant to opt in and is not yet).
- [ ] **Step 7:** Write `tools/map-report.js` (prints the numbers for a map id; `npm run map:report -- gulch`) and add the script.
- [ ] **Step 8:** Commit `feat: map analysis, the rules check and the map report`.

### Task 2: Two sites in the dynamite code

**Files:**
- Modify: `shared/maps.js`, `shared/constants.js`, `server/bomb.js`, `server/drops.js`, `server/horses.js`, `server/game.js` (event, view), `public/js/prompts.js`, `public/js/minimap.js`, `public/js/main.js`, `public/js/screen.js`
- Test: `test/sites.test.js` (new), existing `test/bomb.test.js` / `test/game-sim.test.js` stay green

**Interfaces:**
- Produces: `sitesOf(map) -> Site[]` in `shared/maps.js`; `siteAt(map, x, z) -> Site | null` (inside any ring); bomb state gets `site` (the id, or null); event `{ type: 'planted', site: 'A', name: 'Bank' }`; the snapshot's bomb view carries `site`.

- [ ] **Step 1:** Write `test/sites.test.js`: `sitesOf` returns the list for a map with `sites` and `[site]` for one with `site`; a carrier standing in ring B plants there and the bomb records `site: 'B'`; planting is refused on the rails (a player on `z` within the rails' half width plus 0.3); a defuser in ring A cannot defuse a bomb planted in B; the blast with radius 15 does not hurt a player 16 m away; a single-site map still plants as before.
- [ ] **Step 2:** Run it; Expected: FAIL.
- [ ] **Step 3:** Add `sitesOf`/`siteAt`; change `inSite` in `server/bomb.js`, the two `site` users in `drops.js` and `horses.js`, and the client `prompts.js` to use `siteAt`; set `BOMB_RADIUS` to 15; record the site in the bomb state and the `planted` event; the minimap draws every ring with its letter; the HUD/announcer says "The dynamite is at the BANK!" (client `main.js` and big screen `screen.js` feed).
- [ ] **Step 4:** Run `node --test test/sites.test.js test/bomb.test.js test/game-sim.test.js`; Expected: PASS.
- [ ] **Step 5:** Commit `feat: a map can have several dynamite sites; the planted one is announced`.

### Task 3: The train keeps time

**Files:**
- Modify: `server/train.js`, `server/game.js` (reset each round), `public/js/decor.js` (lamp mesh), `public/js/renderer.js`, `public/js/main.js`, `shared/map.js` is Task 4
- Test: `test/train.test.js` (new or extended)

**Interfaces:**
- Produces: `createTrain()` unchanged shape plus `{ roundStart, passes }`; `trainSchedule(game)`; view gains `lamp: 'green' | 'red'` and `heading: 1 | -1` while a pass is due; constants `TRAIN_FIRST = 25`, `TRAIN_EVERY = 30`, `TRAIN_LAMP = 8`, `TRAIN_WARN = 4`.

- [ ] **Step 1:** Write tests: with a fake game, the first pass starts 25 s after the phase turns `live`; the next one 30 s after the first begins; directions alternate; the lamp is red from 8 s before and green after; the whistle event comes 4 s before; no pass starts in the lobby, in freeze, paused or in round end; a new round resets the clock; a player on the rails during a pass dies (existing behaviour) and one a metre off lives.
- [ ] **Step 2:** Run; Expected: FAIL.
- [ ] **Step 3:** Implement the timetable on the round clock (`game.time` minus the time `live` began); keep `solidBoxes`, `trainView`, `trainDue`; the signal lamp: a small emissive box on the signal tower in `decor.js` (the map's `signal` position) toggled from the snapshot's `lamp`.
- [ ] **Step 4:** Run the tests; Expected: PASS (plus `test/frontier.test.js` train parts adjusted for the new timing).
- [ ] **Step 5:** Commit `feat: the train runs on a timetable tied to the round, with a signal lamp`.

### Task 4: The new town

**Files:**
- Modify: `shared/map.js` (rewrite), `test/map.test.js`, `shared/maps.js` (`rules: true` for Gulch)
- Create: `tools/gulch-sketch.mjs` (optional, prints a top-down picture of the boxes for checking)

**Interfaces:**
- Produces: `MAP` with `id: 'gulch'`, `rules: true`, `sites: [{ id: 'A', name: 'Bank', x: -19, z: 0, radius: 5 }, { id: 'B', name: 'Depot', x: 19, z: 0, radius: 6 }]`, `train: { z: 0, halfWidth: 1.1, height: 3, length: 16 }`, `signal: { x, z }`, `spawns` (outlaws north, lawmen south), `horses`, `gatlings`, `duel`, `overview`.

- [ ] **Step 1:** Update `test/map.test.js` for the new orientation (outlaw spawn z below -22, lawmen above 22) and run it together with `test/map-rules.test.js`; Expected: FAIL (the old map).
- [ ] **Step 2:** Author the north half (`half(sign)` mirrored across z): courts, three lanes, Saloon and Sheriff, Stables/Blacksmith side yards, the Bank's north wing, the Depot yard's north fence, the Crossing's wagons, trough and well, cover alternating along the rails; then the shared pieces on the rails (Bank hall roof and arches, Depot platform and boxcar, water tower with legs clear of the train, signal tower). Keep to the zone table in the spec.
- [ ] **Step 3:** Run `node tools/map-report.js gulch`; iterate on the numbers until `test/map-rules.test.js` passes (equal paths, 28 to 36 m, 40 to 52 m, 3 openings, sightlines).
- [ ] **Step 4:** Run `npm test`; fix every test that used Gulch coordinates (find them by running); keep each fix to coordinates, not behaviour.
- [ ] **Step 5:** Commit `feat: Dusty Gulch rebuilt as two sites on the railway`.

### Task 5: Picture and sound

**Files:**
- Modify: `public/js/decor.js` (facades, signs, lanterns, rings for every site, signal tower, rails over the new route), `public/js/minimap.js`, `public/js/ground.js` if it paints ruts, `public/js/check.js` if it names the map, `tools/browser-stages.js` and `tools/phone-stages.js` (coordinates), `docs`

- [ ] **Step 1:** Re-place the facades and signs on the new buildings (Saloon, Sheriff, Hotel, General Store, Stables, Blacksmith, Bank, Depot), rings for both sites, lanterns inside the Bank, and the signal tower with its lamp.
- [ ] **Step 2:** Update browser stages that used old coordinates (frontier: Gatling, train, duel; western; arsenal; combos).
- [ ] **Step 3:** Run `node tools/browser-check.js --only render,western,frontier,arsenal,phone-play`; look at the screenshots of the Bank, the Depot, the Crossing and the signal; Expected: BROWSER PASS and a town that reads at a glance.
- [ ] **Step 4:** Commit `feat: the new town drawn: signs, rings, signal tower, minimap`.

### Task 6: Bots

**Files:**
- Modify: `server/bots.js`; Test: `test/bots.test.js`

- [ ] **Step 1:** Tests: a bot carrier picks one of the sites and stays with it for the round; Lawmen bots split between sites at the start and all go to the planted site after the plant; a bot on the rails with a pass due within 6 s steps off; on a one-site map the old behaviour holds.
- [ ] **Step 2:** Run; Expected: FAIL.
- [ ] **Step 3:** Implement (site choice by the game's seeded rng; defenders by alternating index; reuse the existing rails avoidance with the new rails).
- [ ] **Step 4:** Run `node --test test/bots.test.js` and `npm run smoke`; Expected: PASS and a finished match.
- [ ] **Step 5:** Commit `feat: bots choose and defend both sites and keep off the rails`.

### Task 7: Balance run, docs and the full check

**Files:**
- Modify: `README.md`, `docs/map-design-guidelines.md` (rails exception), `docs/host-checklist.md` if it names the town's layout
- Create: `tools/map-balance.js` (many quick bot rounds, win rate per site and overall)

- [ ] **Step 1:** Write `tools/map-balance.js` (uses the smoke/bot client machinery or the in-process `Game` with bots for N rounds; prints Outlaw win rate and plants per site); run 100 rounds; Expected: a win rate between 35% and 65% and both sites planted in at least 30% of the plants; if not, adjust the map (Task 4) and rerun.
- [ ] **Step 2:** Update the README (the dynamite sites, the railway and train rules, the Gulch description, the map report script) and the guidelines (the rails exception).
- [ ] **Step 3:** Run `node tools/test.js all`; Expected: ALL PASSED.
- [ ] **Step 4:** Commit `docs: the two sites and the timetable; balance report`; tell the user the results and ask before pushing.
