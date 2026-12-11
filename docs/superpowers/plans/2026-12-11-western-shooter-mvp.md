# High Noon – Western Shooter MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A browser-based, CS-1.6-style 3D first-person team shooter in a western setting. One laptop runs the server on the Wi-Fi, and up to 16 players join by URL.

**Architecture:** A single Node.js process serves the static client and runs a server-authoritative 30 Hz simulation over WebSockets (JSON). The client is plain ES modules plus Three.js, with no build step. It sends input commands, predicts its own movement with the *same* shared physics module the server uses, and interpolates other players. Game rules (lobby, economy, rounds, combat) are pure modules with unit tests. A headless bot smoke test and a Playwright browser check act as end-to-end gates.

**Tech Stack:** Node ≥ 20 (24 installed), `ws`, `three`, `node:test`; dev-only: `playwright` (Chromium).

**Spec:** `docs/superpowers/specs/2026-12-11-western-shooter-design.md`

## Global Constraints

- Runs offline on a LAN. No CDN or external fonts/assets. Three.js is served from `node_modules/three/build/` at `/vendor/three/`.
- Start the server with exactly `npm install && npm start`. Players open `http://<server-ip>:3000`.
- Server-authoritative: the client never decides hits, damage, money or round results.
- Teams: `outlaws` (display "Outlaws") and `lawmen` (display "Lawmen"). UI text is English.
- Max 16 players. No bots in the game. No friendly fire.
- Elimination rounds without a bomb. Lawmen win on timeout. First to 8 round wins by default (configurable).
- CS-style economy: start $800, cap $16000, items lost on death, survivors keep weapons.
- World built from boxes in code. All sounds synthesized with WebAudio, with no audio files.
- The admin page and admin API answer only loopback requests (`127.0.0.1`, `::1`, `::ffff:127.0.0.1`). Everything else gets 403.
- All values in `shared/constants.js` and `shared/weapons.js` (Task 1) are the single source of truth. No magic numbers elsewhere.
- Coordinates: y is up, units are metres. Yaw 0 looks toward −Z and positive yaw turns left. `viewDir(yaw,pitch) = [-sin(yaw)cos(pitch), sin(pitch), -cos(yaw)cos(pitch)]`.

## Review Focus

1. **A player disconnects mid-round, including the last alive player of a team.** The round resolves for the other team and the server keeps running. Test in Task 11.
2. **A player joins during a running match.** They are auto-assigned a team, spectate until the next freeze phase and get $800. Test in Task 11.
3. **Malformed or hostile messages** (bad JSON, unknown type, Infinity yaw, 5 KB payload, input before join). These are dropped silently and the sender and others keep playing. Tests in Tasks 9 and 12.
4. **Input flood or input silence** (a hidden tab stops sending, or a hacked client sends 100 inputs per tick). The queue is capped, at most 3 inputs are applied per tick, and a silent player still falls under gravity. Test in Task 10.
5. **A 17th player, an empty name or a duplicate name.** The 17th player is rejected with "server-full". Names are sanitized, default to "Cowboy" and are made unique. Tests in Tasks 5 and 11.

---

## Checkpoints & Autonomous Operation Protocol

This section tells an autonomous executor when to verify, how to verify, and when to stop.

### Progress log
After every task, append one entry to `docs/superpowers/progress.md`:
`## Task N – <name> – DONE|BLOCKED` with the test count (`# pass N`), any decision made that the plan left open, and any deviations. Tick the task's checkboxes in this plan. Commit both with the task. After a context reset or compaction, resume by reading this plan and `progress.md`, then continue at the first unchecked task.

### Per-task check (every task)
1. Run the task's own tests. They must be green.
2. Run the full regression with `npm test`. The output must end with `# fail 0`.
3. Commit with the message given in the task.

### Milestone gates (blocking: do not start the next milestone until the gate is green)

| Gate | After | Command(s) | Pass criteria |
|---|---|---|---|
| **G0 Environment** | before Task 1 | `node -v`, `npm -v`, `git --version`, `node -e "require('net').createServer().listen(3000,()=>process.exit(0)).on('error',()=>process.exit(1))"` | Node ≥ 20, git present, port 3000 free (if it isn't, note it in the progress log and use `PORT=3001` for manual runs) |
| **G1 Foundations** | Task 4 | `npm test` | `# fail 0`. Physics, raycast and map tests are present. The map flood-fill test passes. |
| **G2 Rules** | Task 8 | `npm test` | `# fail 0`. Lobby, economy, rounds and combat tests are present. |
| **G3 Server playable headless** | Task 13 | `npm test` then `npm run smoke` | Smoke prints `SMOKE PASS` and exits 0 within 120 s. Phases seen: lobby→freeze→live→roundEnd→…→matchEnd→lobby. At least one buy succeeded. No uncaught exceptions. Also run `npm start` for 5 s and confirm it prints at least one `http://<ipv4>:3000` line. |
| **G4 Client playable** | Task 18 | `npm test`, `npm run smoke`, `npm run check:browser` | Browser check prints `BROWSER PASS`. **Visual review:** open every PNG in `test-output/` with the Read tool and confirm the Visual Checklist below. Record the verdict in the progress log. |
| **G5 Release** | Task 19 | all of the above, then superpowers:requesting-code-review on the whole branch | All green. Fix the review's important findings and re-run G4. Then use superpowers:finishing-a-development-branch. |
| **H1 Human playtest** (not blocking) | after G5 | the checklist in README "Playtest checklist" | Done by the user on 2+ real devices on the Wi-Fi. The executor stops here and reports. |

**Visual Checklist (G4):** sky and sandy ground are visible (not a black or blank canvas). At least 3 distinct building masses are in view. The crosshair is centred. Health is bottom-left, and ammo and money are bottom-right. The round timer and score are top-centre. In `freeze-A.png` the buy menu lists Rifle $2700, Shotgun $1800 and Dynamite $300. In `live-A.png` the kill feed (top-right) shows one entry. Text is legible on the background.

### Failure protocol
- A red test or gate means using superpowers:systematic-debugging. Find the root cause before fixing.
- Allow at most **3 fix attempts per distinct failure**. After that, set the task to BLOCKED in `progress.md` with the evidence, then **stop and report** to the user.
- Never weaken, skip or delete a test to make it pass. If a test contradicts the spec, stop and report the conflict instead.
- Flaky timing tests should be fixed by making the code deterministic (injected `rng`, explicit `dt`), not by adding sleeps.

### Stop-and-ask conditions (the only reasons to interrupt the user)
- `npm install` fails because there's no network or the registry is unreachable.
- `npx playwright install chromium` fails. In that case finish Tasks 14–18 code anyway, mark G4 browser check BLOCKED, then stop.
- Something requires changing a decision in the spec (for example, adding lag compensation or changing the round rules).
- A gate stays red after the failure protocol.

---

## File Structure

```
package.json, .gitignore, README.md, start-server.bat
shared/                       (imported by server AND browser – pure, no Node/DOM APIs)
  constants.js                all tunables, PHASE_RULES
  weapons.js                  WEAPONS table, BUYABLE, weaponBySlot
  physics.js                  viewDir, yawToward, playerAabb, overlapsAny, movePlayer
  raycast.js                  rayAabb, rayWorld, rayPlayer
  map.js                      MAP: boxes, spawns, overview camera
  protocol.js                 MSG names, parseClientMessage
server/
  index.js                    startServer, lanUrls, main entry (tick loop)
  http.js                     static files, admin API, isLoopback
  net.js                      WebSocket sessions ↔ Game
  game.js                     Game class (simulation + match orchestration)
  player.js                   player entity + loadout/ammo helpers
  lobby.js                    names, team balance, capacity
  economy.js                  money rules, tryBuy
  rounds.js                   round state machine
  combat.js                   hitscan, melee, explosions, dynamite projectile
public/
  index.html, admin.html, css/style.css
  js/main.js                  client bootstrap + game loop
  js/net.js                   WebSocket client
  js/renderer.js              Three.js scene, map, player models, effects, viewmodel
  js/input.js                 pointer lock, keyboard/mouse → input samples
  js/prediction.js            local prediction + reconciliation (pure)
  js/interpolation.js         remote player snapshot interpolation (pure)
  js/spectate.js              spectate target selection (pure)
  js/hud.js, js/buymenu.js    DOM HUD, scoreboard, kill feed, CS-1.6 number-key buy menu
  js/audio.js                 WebAudio synthesized sounds
  js/admin.js                 admin page logic
  js/debug.js                 window.__shoot hooks (only with ?debug=1)
test/                         node:test unit/integration tests, helpers.js
tools/
  bot-client.js, smoke.js     headless bots + full-match smoke test
  browser-check.js            Playwright 2-browser check + screenshots → test-output/
docs/superpowers/progress.md  execution log
```

Client modules import shared code with relative paths (`../../shared/physics.js`). In the browser `/js/x.js` resolves `../../shared/` to `/shared/`, and in Node it resolves to the repo `shared/` folder. This is why the pure client modules are unit-testable with `node:test`.

---

## Milestone 1 – Foundations

### Task 1: Scaffold, constants, weapon table

**Files:**
- Create: `package.json`, `.gitignore`, `shared/constants.js`, `shared/weapons.js`, `docs/superpowers/progress.md`
- Test: `test/weapons.test.js`

**Interfaces:**
- Produces: `shared/constants.js` exports (exact names/values):
  `TICK_RATE=30, TICK_DT=1/30, MAX_PLAYERS=16, NAME_MAX_LEN=16, DEFAULT_NAME='Cowboy'`,
  `PLAYER_HALF_WIDTH=0.3, PLAYER_HEIGHT=1.8, EYE_HEIGHT=1.6, HEAD_BOTTOM=1.45, HEAD_HALF_WIDTH=0.2`,
  `WALK_SPEED=5.5, JUMP_VELOCITY=7.0, GRAVITY=20, PITCH_LIMIT=1.5, MAX_HP=100, HEADSHOT_MULTIPLIER=2`,
  `FREEZE_TIME=12, ROUND_TIME=120, ROUND_END_TIME=5, MATCH_END_TIME=10, ROUNDS_TO_WIN=8`,
  `START_MONEY=800, MAX_MONEY=16000, WIN_REWARD=3250, LOSS_BASE=1400, LOSS_STEP=500, LOSS_MAX=3400`,
  `INPUT_QUEUE_MAX=8, MAX_INPUTS_PER_TICK=3, INTERP_DELAY_MS=70, DEFAULT_PORT=3000, MAX_MESSAGE_BYTES=2048`,
  `TEAMS=['outlaws','lawmen'], TEAM_NAMES={outlaws:'Outlaws', lawmen:'Lawmen'}`,
  `PHASE_RULES = { lobby:{move:true,fire:false,buy:false}, freeze:{move:false,fire:false,buy:true}, live:{move:true,fire:true,buy:false}, roundEnd:{move:true,fire:true,buy:false}, matchEnd:{move:false,fire:false,buy:false} }`
- Produces: `shared/weapons.js`: `WEAPONS` (keyed by id), `BUYABLE=['rifle','shotgun','dynamite']`, `weaponBySlot(slot:number, ownedIds:string[]) -> string|null`. Weapon fields: `{id,name,slot,kind:'hitscan'|'melee'|'throw',price,killReward,damage,interval,range, mag?,reserve?,reloadTime?,spread?,pellets?, fuse?,radius?,throwSpeed?,maxCarry?}`. Values:

| id | name | slot | kind | price | killReward | damage | interval s | range | mag/reserve | reload s | spread rad | other |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| rifle | Lever-Action Rifle | 1 | hitscan | 2700 | 300 | 45 | 0.75 | 150 | 8/32 | 3.0 | 0.003 | pellets 1 |
| shotgun | Double-Barrel Shotgun | 1 | hitscan | 1800 | 900 | 14 | 0.3 | 30 | 2/24 | 2.6 | 0.06 | pellets 9 |
| revolver | Revolver | 2 | hitscan | 0 | 300 | 30 | 0.35 | 80 | 6/36 | 2.2 | 0.012 | pellets 1 |
| knife | Bowie Knife | 3 | melee | 0 | 1500 | 55 | 0.6 | 2.0 | – | – | – | |
| dynamite | Dynamite | 4 | throw | 300 | 300 | 100 | 1.0 | – | – | – | – | fuse 2.5, radius 6, throwSpeed 14, maxCarry 1 |

- [ ] **Step 1: Scaffold.** Run `git init -b main`, commit the existing `docs/`, then `git checkout -b mvp`. Create `package.json` with `"type":"module"`, `"engines":{"node":">=20"}`, the scripts `start: node server/index.js`, `test: node --test "test/**/*.test.js"`, `smoke: node tools/smoke.js` and `check:browser: node tools/browser-check.js`. Run `npm install ws three` and `npm install -D playwright`. Create `.gitignore` with `node_modules/` and `test-output/`. Create `progress.md` with a header.
- [ ] **Step 2: Write the failing test** `test/weapons.test.js`:

```js
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { WEAPONS, BUYABLE, weaponBySlot } from '../shared/weapons.js';
import { PHASE_RULES, TICK_DT } from '../shared/constants.js';
test('five MVP weapons', () => assert.deepEqual(Object.keys(WEAPONS).sort(), ['dynamite','knife','revolver','rifle','shotgun']));
test('starters are free, buyables cost money', () => {
  assert.equal(WEAPONS.revolver.price, 0); assert.equal(WEAPONS.knife.price, 0);
  assert.deepEqual(BUYABLE, ['rifle','shotgun','dynamite']);
  assert.deepEqual(BUYABLE.map(id => WEAPONS[id].price), [2700, 1800, 300]);
});
test('rifle and shotgun share slot 1', () => assert.equal(WEAPONS.rifle.slot, WEAPONS.shotgun.slot));
test('weaponBySlot picks the owned weapon in a slot', () => {
  assert.equal(weaponBySlot(1, ['knife','revolver','shotgun']), 'shotgun');
  assert.equal(weaponBySlot(1, ['knife','revolver']), null);
});
test('constants sanity', () => { assert.equal(TICK_DT, 1/30); assert.equal(PHASE_RULES.freeze.buy, true); assert.equal(PHASE_RULES.freeze.move, false); });
```

- [ ] **Step 3:** Run `node --test test/weapons.test.js`. Expected: FAIL (module not found).
- [ ] **Step 4:** Implement `shared/constants.js` and `shared/weapons.js` using the values above.
- [ ] **Step 5:** Run `npm test`. Expected: `# fail 0`.
- [ ] **Step 6:** Commit with `feat: project scaffold, constants and weapon table`.

### Task 2: View math and raycasting

**Files:** Create: `shared/raycast.js`, and `shared/physics.js` (view helpers only, extended in Task 3). Test: `test/raycast.test.js`

**Interfaces:**
- Produces (physics.js): `viewDir(yaw, pitch) -> [x,y,z]` (unit vector), `yawToward(fromX, fromZ, toX, toZ) -> number` (= `Math.atan2(-(toX-fromX), -(toZ-fromZ))`).
- Produces (raycast.js): `rayAabb(origin:[3], dir:[3], min:[3], max:[3]) -> number` (entry distance t ≥ 0; 0 if origin is inside; `Infinity` on a miss). `rayWorld(origin, dir, boxes:{min,max}[], maxDist) -> number` (nearest t, or `maxDist`). `rayPlayer(origin, dir, p:{x,y,z}) -> {t:number, headshot:boolean} | null`. The head box is `[x±0.2, y+1.45..y+1.8, z±0.2]` and the body box is `[x±0.3, y..y+1.45, z±0.3]`. The nearer hit wins.

- [ ] **Step 1: Write failing tests:**

```js
test('viewDir yaw 0 → -Z, yaw PI/2 → -X, pitch PI/2 → +Y', ...)        // approx within 1e-9
test('yawToward: +X target gives -PI/2; -Z target gives 0', ...)
test('rayAabb hits box ahead at 5', () => assert.equal(rayAabb([0,1,0],[0,0,-1],[-1,0,-6],[1,2,-5]), 5));
test('rayAabb misses box behind', () => assert.equal(rayAabb([0,1,0],[0,0,-1],[-1,0,5],[1,2,6]), Infinity));
test('rayAabb from inside is 0', ...)
test('rayAabb handles axis-parallel rays (dir component 0) without NaN', ...)
test('rayWorld returns nearest box and caps at maxDist', ...)   // two boxes at 5 and 8 → 5; none → maxDist
test('rayPlayer head at eye height', () => { const h = rayPlayer([0,1.7,0],[0,0,-1],{x:0,y:0,z:-10}); assert.equal(h.headshot, true); assert.ok(Math.abs(h.t-9.8)<1e-9); });
test('rayPlayer body at chest height', ...)   // origin y 1.0 → headshot false
test('rayPlayer miss beside player returns null', ...)
```

- [ ] **Step 2:** Run `node --test test/raycast.test.js` and confirm it FAILs.
- [ ] **Step 3:** Implement. `rayAabb` uses the slab method, treating a zero dir component as ±Infinity inverse with origin-inside-slab checks.
- [ ] **Step 4:** Run `npm test` and confirm it PASSes.
- [ ] **Step 5:** Commit with `feat: view math and raycasting`.

### Task 3: Player movement physics (shared by server and client prediction)

**Files:** Modify: `shared/physics.js`. Test: `test/physics.test.js`

**Interfaces:**
- Consumes: constants (WALK_SPEED, JUMP_VELOCITY, GRAVITY, PLAYER_HALF_WIDTH, PLAYER_HEIGHT).
- Produces: `playerAabb(x,y,z) -> {min:[3], max:[3]}`, `overlapsAny(min, max, boxes) -> boolean` (strict overlap; touching faces do not count), and `movePlayer(body:{x,y,z,vx,vy,vz,onGround}, keys:{f,b,l,r,j:boolean}, yaw:number, dt:number, boxes) -> void` (mutates body).
- Algorithm: wish = forward·(f−b) + right·(r−l), where forward=(−sin yaw,0,−cos yaw) and right=(cos yaw,0,−sin yaw). Normalize the wish and scale by WALK_SPEED, setting vx/vz directly (full air control). If `j && onGround`, set vy=JUMP_VELOCITY. Then `vy -= GRAVITY*dt`. Move **axis by axis (x, then z, then y)**. After each axis, if `overlapsAny`, snap to the touching face of the offending box (±1e-4) and zero that velocity component. Landing on y (ground y=0 or a box top) sets `onGround=true` and `vy=0`. Otherwise `onGround=false`. y never goes below 0. Must be deterministic, using no `Math.random` or time.

- [ ] **Step 1: Write failing tests** (helper `body()` = all zeros with onGround true, and `K(o)` = keys false with overrides):

```js
test('forward at yaw 0 moves -Z by WALK_SPEED*dt', ...)        // z ≈ -5.5/30, x 0
test('diagonal speed is normalized to WALK_SPEED', ...)        // hypot(vx,vz) ≈ 5.5
test('no keys → x/z unchanged', ...)
test('jump: airborne next tick, back on ground within 1 s, apex ≈ 1.225 m', ...)
test('wall stops player at face: box z∈[-2,-1] → z settles at -0.7 ±0.01 after 30 forward ticks', ...)
test('falling onto 1 m crate lands at y=1 with onGround', ...)
test('forward+jump from 0.5 m away climbs a 1 m crate', ...)   // after 30 ticks y ≈ 1
test('deterministic: two bodies with same 60 inputs end bit-identical', ...)
test('overlapsAny: touching faces are not overlap', ...)
```

- [ ] **Step 2:** Run it and confirm it FAILs. **Step 3:** Implement. **Step 4:** Run `npm test` and confirm it PASSes.
- [ ] **Step 5:** Commit with `feat: shared deterministic movement physics`.

### Task 4: Western town map

**Files:** Create: `shared/map.js`. Test: `test/map.test.js`

**Interfaces:**
- Produces: `MAP = { name:'Dusty Gulch', size:{minX:-40,maxX:40,minZ:-30,maxZ:30}, boxes:[{min:[3],max:[3],color:'#rrggbb',kind:'wall'|'building'|'cover'|'roof'|'prop'}], spawns:{outlaws:[[x,0,z]×8], lawmen:[[x,0,z]×8]}, overview:{pos:[3], yaw, pitch} }`.
- Layout (the builder fills in coordinates): perimeter walls 6 m high enclosing the size. Outlaws spawn on the west (x < −25) and Lawmen on the east (x > 25). The main street runs along x (z ∈ [−6, 6]) with a central blocker (water tower base and wagon) that breaks spawn-to-spawn line of sight. North and south back alleys give 3 routes. Buildings: Saloon, Bank, Sheriff's Office, General Store, Stables, Church, and the Water Tower in the centre (legs as thin boxes plus a tank on top). Cover: crates (1.0 m, climbable), barrels (0.9 m), troughs and fences. Saloon and Bank are enterable via 2 m-wide door gaps. The layout is mirror-symmetric about x=0 in shape, with distinct colours per building (wood browns, faded reds and whites). **Rule:** no obstacle top between 0.05 m and 0.85 m (no step-up exists). Anything a player should climb is 0.9–1.1 m tall.

- [ ] **Step 1: Write failing tests:**

```js
test('boxes are well-formed (min < max on every axis)', ...)
test('8 spawns per team, outlaws x < -25, lawmen x > 25, all y = 0', ...)
test('no spawn overlaps a box (playerAabb at spawn)', ...)
test('no obstacle top between 0.05 and 0.85 m', ...)
test('spawns are connected: 4-neighbour flood fill on a 1 m grid of free player cells reaches every lawmen spawn from outlaws[0]', ...)
test('no line of sight between spawn centroids at eye height (rayWorld < distance)', ...)
test('enclosed: 16 horizontal rays from (0,1.6,0) all hit a box within 60 m', ...)
```

- [ ] **Step 2:** Run it and confirm it FAILs. **Step 3:** Implement `MAP`. **Step 4:** Run `npm test` and confirm it PASSes.
- [ ] **Step 5:** Commit with `feat: Dusty Gulch western town map`.

> **▶ GATE G1** (see the Checkpoints section). Log it in `progress.md`.

---

## Milestone 2 – Game rules (pure)

### Task 5: Lobby rules

**Files:** Create: `server/lobby.js`. Test: `test/lobby.test.js`

**Interfaces:**
- Produces: `sanitizeName(raw:any) -> string` (keeps Unicode letters/digits, space and `-_.'!`; collapses spaces; trims; cuts to NAME_MAX_LEN; falls back to DEFAULT_NAME). `uniqueName(name, taken:string[]) -> string` (`'Doc'`→`'Doc (2)'`→`'Doc (3)'`; truncates the base so the result is ≤ NAME_MAX_LEN). `pickTeam(counts:{outlaws,lawmen}) -> team` (smaller team; on a tie, outlaws). `canSwitch(counts, from, to) -> boolean` (from≠to and the resulting |diff| ≤ 1). `isFull(count) -> boolean` (count ≥ MAX_PLAYERS).

- [ ] **Step 1: Write failing tests:**

```js
test('sanitizeName trims, strips markup chars, caps length, defaults', () => {
  assert.equal(sanitizeName('  Wyatt  '), 'Wyatt'); assert.equal(sanitizeName('<b>Doc</b>'), 'bDocb');
  assert.equal(sanitizeName(''), 'Cowboy'); assert.equal(sanitizeName(null), 'Cowboy');
  assert.equal(sanitizeName('x'.repeat(40)).length, 16); assert.equal(sanitizeName('Jürgen Ölmann'), 'Jürgen Ölmann');
});
test('uniqueName appends counters', ...)          // values above, plus a 16-char base gets truncated
test('pickTeam balances, tie → outlaws', ...)
test('canSwitch only if balance stays within 1', ...)   // {2,1} o→l true; {1,2} o→l false; same team false
test('isFull at 16', ...)
```

- [ ] **Step 2:** Run it and confirm it FAILs. **Step 3:** Implement. **Step 4:** Run `npm test` and confirm it PASSes. **Step 5:** Commit with `feat: lobby rules`.

### Task 6: Player entity and economy

**Files:** Create: `server/player.js`, `server/economy.js`. Test: `test/player.test.js`, `test/economy.test.js`

**Interfaces:**
- Produces (player.js): `createPlayer(id:number, name:string, team:string) -> Player` with fields `{id,name,team,alive:false,hp:0,x:0,y:0,z:0,vx:0,vy:0,vz:0,onGround:true,yaw:0,pitch:0,money:START_MONEY,weapons:{},current:'revolver',reloadUntil:0,nextFireAt:0,kills:0,deaths:0,inputQueue:[],lastSeq:0,keys:{f,b,l,r,j:false}}`. Here `weapons[id]` is `{mag,reserve}` for guns, `{}` for the knife and `{count}` for dynamite. Also: `resetLoadout(p)` (knife + full revolver, current revolver), `refillAmmo(p)`, `giveWeapon(p, id)` (removes other weapons in the same slot, full ammo or count 1, sets current), `switchToSlot(p, slot) -> boolean` (only to an owned weapon; cancels reload by setting reloadUntil=0), `startReload(p, now) -> boolean` (false if not a gun, mag full, reserve 0, or already reloading), `finishReload(p, now)` (when now ≥ reloadUntil > 0, moves min(need, reserve)), `consumeAmmo(p) -> boolean`.
- Produces (economy.js): `lossBonus(streak) -> number` (= min(LOSS_BASE + LOSS_STEP·(streak−1), LOSS_MAX), with streak ≥ 1). `roundPayout(won, lossStreak) -> number`. `addMoney(p, amount) -> number` (clamped to [0, MAX_MONEY]). `tryBuy(p, itemId, phase) -> {ok:true} | {ok:false, reason:'unknown-item'|'not-buy-time'|'not-alive'|'already-owned'|'no-money'}` (checks in that order; on success deducts the price and calls `giveWeapon`). Dynamite counts as owned when count ≥ maxCarry.

- [ ] **Step 1: Write failing tests:**

```js
// player.test.js
test('resetLoadout gives knife + revolver 6/36, current revolver', ...)
test('giveWeapon rifle replaces shotgun (same slot) and selects it', ...)
test('switchToSlot ignores unowned slot, cancels reload', ...)
test('reload: 2/36 → after reloadTime 6/32; reserve 3 with mag 0 → 3/0', ...)
test('startReload false when mag full, reserve 0, or knife', ...)
// economy.test.js
test('lossBonus 1→1400, 2→1900, 3→2400, 5→3400, 9→3400', ...)
test('roundPayout winner 3250, loser uses lossBonus', ...)
test('addMoney caps at 16000 and floors at 0', ...)
test('tryBuy reasons in order', ...)   // unknown, live phase, dead, owned rifle, 800 money for rifle
test('tryBuy dynamite in freeze: 800 → 500 and dynamite count 1; second buy already-owned', ...)
```

- [ ] **Step 2:** Run it and confirm it FAILs. **Step 3:** Implement. **Step 4:** Run `npm test` and confirm it PASSes. **Step 5:** Commit with `feat: player loadout and economy`.

### Task 7: Round state machine

**Files:** Create: `server/rounds.js`. Test: `test/rounds.test.js`

**Interfaces:**
- Produces: `createRoundState(cfg:{roundsToWin,freezeTime,roundTime,roundEndTime,matchEndTime}) -> RoundState` = `{phase:'lobby', timeLeft:0, round:0, score:{outlaws:0,lawmen:0}, lossStreak:{outlaws:0,lawmen:0}, contested:false, cfg}`.
- `startMatch(s) -> Event[]` returns `[{type:'matchStart'},{type:'phase',phase:'freeze',round:1}]` and resets score and streaks.
- `stopMatch(s) -> Event[]` returns `[{type:'phase',phase:'lobby',round:0}]`.
- `tickRound(s, dt, alive:{outlaws:number, lawmen:number}) -> Event[]`. Events:
  - `{type:'phase',phase,round}`
  - `{type:'roundWon',team,reason:'elimination'|'timeout'}`
  - `{type:'matchWon',team}`
- Rules:
  - **freeze → live.** When freeze time runs out the phase becomes live, and `contested` is set to whether both teams have players alive at that moment.
  - **Elimination win** (live phase, contested rounds only). If one team has nobody alive and the other team does, the team still standing wins. If both teams are wiped out together, Lawmen win.
  - **Timeout.** When the live timer runs out, Lawmen win.
  - **Round win.** The winner's score goes up by 1. The winner's loss streak resets to 0 and the loser's goes up by 1. The phase becomes roundEnd.
  - **After roundEnd.** If the winner has reached `roundsToWin`, emit matchWon and the phase becomes matchEnd. Otherwise round+1 starts with a freeze phase.
  - **After matchEnd.** The phase becomes lobby.

- [ ] **Step 1: Write failing tests** (cfg freeze 1, round 10, end 1, matchEnd 2, roundsToWin 2):

```js
test('startMatch → freeze round 1; after 1 s → live', ...)
test('elimination: lawmen alive 0 → outlaws win, streaks {outlaws:0,lawmen:1}', ...)
test('simultaneous wipe → lawmen win', ...)
test('timeout → lawmen win reason timeout', ...)
test('uncontested round (no lawmen at live start) never ends by elimination, only timeout', ...)
test('roundEnd → next freeze round 2; second win → matchWon then lobby after matchEndTime', ...)
test('stopMatch from live returns to lobby', ...)
test('tickRound in lobby emits nothing', ...)
```

- [ ] **Step 2:** Run it and confirm it FAILs. **Step 3:** Implement. **Step 4:** Run `npm test` and confirm it PASSes. **Step 5:** Commit with `feat: round state machine`.

### Task 8: Combat

**Files:** Create: `server/combat.js`. Test: `test/combat.test.js`

**Interfaces:**
- Consumes: `rayWorld`, `rayPlayer`, `viewDir`, `overlapsAny`, `WEAPONS`, `HEADSHOT_MULTIPLIER`.
- Produces:
  - `spreadDir(yaw, pitch, spread, rng) -> [3]`. This is `viewDir(yaw+(rng()*2−1)*spread, pitch+(rng()*2−1)*spread)`, so rng=()=>0.5 gives exactly zero spread.
  - `fireHitscan({origin, yaw, pitch, weapon, shooter:{id,team}, players:Player[], boxes, rng}) -> {hits:[{targetId,damage,headshot}], ends:[[3]]}`. One ray per pellet, blocked by walls, limited to range, skipping teammates and the dead. Damage is summed per target. `headshot` is true if any pellet hit the head, and each pellet's damage is ×HEADSHOT_MULTIPLIER on the head. `ends` holds one point per pellet (wall hit, player hit or range end).
  - `fireMelee({...same}) -> same shape`. A single ray with no spread.
  - `explosionDamage(pos:[3], weapon, players, throwerTeam) -> [{targetId,damage}]`. Enemies only, measured to the player centre (y+0.9), damage = `round(damage·(1−d/radius))`, only entries > 0.
  - `stepDynamite(d:{x,y,z,vx,vy,vz,stuck}, dt, boxes) -> void`. Gravity applies. If the next position is below y=0.05 or inside a box, keep the previous position and set `stuck=true` with zero velocity.

- [ ] **Step 1: Write failing tests** (rng = () => 0.5; shooter eye at [0,1.6,0] facing −Z; enemy at z=−10):

```js
test('revolver body shot (pitch aimed at y=1.0) → 30 damage, not headshot', ...)
test('revolver head shot (pitch 0) → 60, headshot', ...)
test('wall between blocks hit; end point lies on the wall face', ...)
test('teammate in front is ignored and enemy behind is hit', ...)
test('revolver cannot hit at 85 m; rifle can', ...)
test('shotgun at 5 m: 9 pellets → single hit entry with 126 damage, 9 ends', ...)
test('dead players are not hit', ...)
test('knife hits at 1.5 m, misses at 3 m', ...)
test('explosionDamage: d=0 → 100, d=3 → 50, d=7 → none, teammates none', ...)
test('stepDynamite falls and sticks on ground; sticks at wall', ...)
```

- [ ] **Step 2:** Run it and confirm it FAILs. **Step 3:** Implement. **Step 4:** Run `npm test` and confirm it PASSes. **Step 5:** Commit with `feat: combat (hitscan, melee, dynamite)`.

> **▶ GATE G2.** Log it in `progress.md`.

---

## Milestone 3 – Server

### Task 9: Protocol and message validation

**Files:** Create: `shared/protocol.js`. Test: `test/protocol.test.js`

**Interfaces:**
- Produces: `MSG = {JOIN:'join', INPUT:'input', BUY:'buy', TEAM:'team', WELCOME:'welcome', REJECT:'reject', SNAP:'snap', ROSTER:'roster', BUY_RESULT:'buyResult', TEAM_RESULT:'teamResult'}`.
- `parseClientMessage(raw:string|Buffer) -> ClientMsg | null`, where ClientMsg is one of:
  - `{t:'join', name:string}`
  - `{t:'input', seq:int≥0, keys:{f,b,l,r,j:boolean}, yaw:number, pitch:number, fire:boolean, reload:boolean, slot:0|1|2|3|4}`
  - `{t:'buy', item}` where `item ∈ BUYABLE`
  - `{t:'team', team}` where `team ∈ TEAMS`
- Validation:
  - Over MAX_MESSAGE_BYTES → null.
  - Invalid JSON → null.
  - Unknown `t` → null.
  - Non-finite yaw or pitch → null.
  - Pitch is clamped to ±PITCH_LIMIT and yaw is wrapped to (−π, π].
  - Missing keys and booleans become false. Keys are coerced with `=== true`.
  - A slot outside 0–4 becomes 0.

- [ ] **Step 1: Write failing tests:**

```js
test('valid input round-trips with coercion', ...)
test('bad JSON, unknown type, oversize (3000 bytes) → null', ...)
test('yaw 1e999 (Infinity after parse) → null', ...)
test('pitch 3 clamped to 1.5; yaw 7 wrapped into (-PI, PI]', ...)
test('buy with item "cannon" → null; team "sheriffs" → null', ...)
test('missing keys object → all false; slot 9 → 0', ...)
```

- [ ] **Step 2:** Run it and confirm it FAILs. **Step 3:** Implement. **Step 4:** Run `npm test` and confirm it PASSes. **Step 5:** Commit with `feat: protocol validation`.

### Task 10: Game – simulation core

**Files:** Create: `server/game.js`, `test/helpers.js`. Test: `test/game-sim.test.js`

**Interfaces:**
- Consumes: Tasks 1–9.
- Produces `class Game`. Task 11 adds the remaining methods.
  - `constructor({config?: Partial<{roundsToWin,freezeTime,roundTime,roundEndTime,matchEndTime}>, map = MAP, rng = Math.random} = {})`
  - Fields: `time` (s), `rounds` (RoundState), `players: Map<number, Player>`, `dynamites: Map<number, {id,owner,team,x,y,z,vx,vy,vz,stuck,explodeAt}>`.
  - `addPlayer(name) -> {ok:true, player} | {ok:false, reason:'server-full'}`. This sanitizes the name, makes it unique and picks the team. In the lobby the player spawns alive. During a match they are dead until the next freeze.
  - `removePlayer(id)`
  - `queueInput(id, cmd: InputCmd)`. Pushes to `inputQueue`. If the queue exceeds INPUT_QUEUE_MAX, the oldest entries are dropped.
  - `tick(dt = TICK_DT)`, in this order:
    1. Per player, dequeue ≤ MAX_INPUTS_PER_TICK commands. Each command sets yaw/pitch, switches slot if `slot>0`, moves by TICK_DT if `PHASE_RULES[phase].move` and the player is alive (otherwise zero keys), handles reload, handles fire if `PHASE_RULES[phase].fire`, and sets `lastSeq`. A player with no inputs this tick moves with zero keys (gravity only).
    2. Finish reloads.
    3. Step dynamites and explode the due ones.
    4. Run `tickRound` with alive counts and apply its events (Task 11).
    5. `time += dt`.
  - Firing: needs `time ≥ nextFireAt`. Guns need `consumeAmmo`; with an empty mag the fire triggers `startReload` instead. Throwing creates a dynamite at the eye position with velocity `viewDir·throwSpeed` and `explodeAt = time + fuse`, and decrements count (removing the weapon at 0 and switching to the revolver). Damage reduces hp. At hp ≤ 0 the victim becomes `alive=false` and `deaths+1`, the killer gets `kills+1` and `addMoney(killReward)`, and a kill event is emitted.
  - Internal events, collected for `drainEvents()` (Task 11):
    - `{type:'shot', id, weapon, from:[3], ends:[[3]]}`
    - `{type:'throw', id}`
    - `{type:'hit', attacker, target, damage, headshot}`
    - `{type:'kill', killer, victim, weapon, headshot}`
    - `{type:'explode', pos:[3]}`
    - `{type:'reload', id}`
- `test/helpers.js` exports:
  - `TEST_MAP`: a 60×60 m perimeter, one wall box `min[-1,0,4] max[1,3,5]`, outlaws spawns at x=−10 and lawmen spawns at x=+10.
  - `cmd(seq, overrides) -> InputCmd`
  - `place(p, x, z, yaw=0, pitch=0)`
  - `advance(game, seconds)`
  - `liveGame(config?) -> {game, a, b}`: two players (a=outlaws, b=lawmen), match started, advanced into live, with `rng:()=>0.5` and freezeTime 0.1.

- [ ] **Step 1: Write failing tests:**

```js
test('lobby join spawns alive at own team spawn with 100 hp and knife+revolver', ...)
test('freeze: movement ignored, yaw/pitch applied', ...)
test('live: revolver body shot from 10 m → b.hp 70, shot + hit events', ...)   // place a (0,0) facing b (0,-10), pitch aimed at y=1.0
test('fire interval respected: two fire inputs in same tick → one shot', ...)
test('4 revolver body shots 0.4 s apart kill: b dead, a.kills 1, a.money 1100, kill event', ...)
test('empty mag + fire starts reload; ammo 6/30 after 2.2 s', ...)
test('dynamite: thrown at pitch -1.2 explodes after 2.5 s, enemy 2 m away damaged, thrower undamaged, dynamite removed from loadout', ...)
test('input flood: 20 queued → queue capped at 8, ≤3 processed per tick, lastSeq advances accordingly', ...)  // Review Focus 4
test('silent player in the air falls to ground over ticks', ...)                                            // Review Focus 4
test('dead player inputs do not move them', ...)
```

- [ ] **Step 2:** Run it and confirm it FAILs. **Step 3:** Implement. **Step 4:** Run `npm test` and confirm it PASSes. **Step 5:** Commit with `feat: game simulation core`.

### Task 11: Game – match flow, buying, roster, snapshots

**Files:** Modify: `server/game.js`. Test: `test/game-flow.test.js`

**Interfaces:**
- Produces (added to Game):
  - `startMatch() -> {ok, reason?:'not-in-lobby'|'no-players'}`. Resets money to START_MONEY, loadouts and kills/deaths.
  - `stopMatch()`.
  - `setRoundsToWin(n) -> {ok, reason?:'invalid'}`. n is an integer from 1 to 30.
  - `buy(id, item) -> {ok, reason?}`, which delegates to `tryBuy`.
  - `switchTeam(id, team) -> {ok, reason?:'not-in-lobby'|'unbalanced'}`.
  - `drainEvents() -> Event[]`. Includes the round events from Task 7.
  - `rosterDirty: boolean`. Set on join, leave, team change, kill and match start, and cleared by `roster()`.
  - `roster() -> [{id,name,team,kills,deaths,alive}]`.
  - `snapshotFor(id) -> Snapshot`:

```
{ t:'snap', tick, time, ack:lastSeq, phase, timeLeft, round, score, roundsToWin,
  players:[{id,team,alive,x,y,z,yaw,pitch,weapon,moving}],
  dyn:[{id,x,y,z}],
  me:{id,alive,hp,money,current,weapons,reloading:boolean,x,y,z,vx,vy,vz,onGround} }
```

  Net adds `ev` later.
- Applying round events:
  - **phase freeze.** Respawn everyone at their team's spawns (index order): alive, hp MAX_HP. Players who were dead get `resetLoadout`, and everyone gets `refillAmmo`. Clear dynamites.
  - **roundWon.** Pay `roundPayout` to every player by team, using `rounds.lossStreak`.
  - **matchStart.** Reset as above.
  - **phase lobby.** Respawn everyone alive.
- `removePlayer` during live counts as that player no longer being alive, so the next tick's `tickRound` resolves elimination.

- [ ] **Step 1: Write failing tests** (with `liveGame` or a fresh `Game({config:{freezeTime:0.1,roundTime:30,roundEndTime:0.1,matchEndTime:0.1,roundsToWin:2}, map:TEST_MAP, rng:()=>0.5})`):

```js
test('startMatch fails with no players / outside lobby', ...)
test('buy dynamite in freeze: money 500; buy in live: not-buy-time', ...)
test('killing the only lawman wins the round: a.money 800+300+3250=4350, b.money 800+1400=2200', ...)
test('next freeze: survivor keeps dynamite, dead player who bought dynamite loses it and has knife+revolver', ...)
test('second round win → matchWon outlaws → phase lobby after matchEndTime', ...)
test('late joiner during live: dead, money 800, team auto-balanced; alive at next freeze', ...)          // Review Focus 2
test('disconnect of last alive lawman during live → outlaws win next tick, no throw', ...)               // Review Focus 1
test('17th addPlayer → server-full; duplicate names become "Doc (2)"; empty → "Cowboy"', ...)          // Review Focus 5
test('switchTeam: allowed in lobby if balanced, rejected during match', ...)
test('snapshotFor shape: me.money, me.weapons, players length, ack = last seq', ...)
test('drainEvents returns events once; rosterDirty set by kill', ...)
```

- [ ] **Step 2:** Run it and confirm it FAILs. **Step 3:** Implement. **Step 4:** Run `npm test` and confirm it PASSes. **Step 5:** Commit with `feat: match flow, buying, roster and snapshots`.

### Task 12: HTTP, WebSocket and server entry point

**Files:** Create: `server/http.js`, `server/net.js`, `server/index.js`, `public/index.html` (placeholder containing the import map, completed in Task 14). Test: `test/server.test.js`

**Interfaces:**
- Produces:
  - `isLoopback(addr:string) -> boolean`.
  - `createHttpHandler({game, net, rootDir}) -> (req,res)`:
    - `/` → `public/index.html`
    - `/js/*`, `/css/*` → `public/...`
    - `/shared/*` → `shared/`
    - `/vendor/three/*` → `node_modules/three/build/`
    - `/admin` → `public/admin.html` (loopback only)
    - `/api/admin/state` (GET) → `{phase, round, score, roundsToWin, players:[{id,name,team,kills,deaths,money,alive}]}`
    - `/api/admin/start|stop` (POST)
    - `/api/admin/kick` (POST `{id}`)
    - `/api/admin/config` (POST `{roundsToWin}`)
    - Every `/api/admin/*` and `/admin` route answers 403 when not loopback.
    - Static paths are resolved and must stay inside their root, otherwise 404.
    - Content types: html, js (`text/javascript`), css, png, svg.
  - `attachNet(httpServer, game) -> {broadcastTick(), kick(id):boolean, close()}`:
    - Messages before `join` are ignored except `join`. A socket without a join within 10 s is closed.
    - On join it sends `{t:'welcome', id, team, name, roundsToWin}`, or on rejection `{t:'reject', reason}` and then closes.
    - `buy` and `team` reply with `buyResult`/`teamResult`.
    - On close it calls `game.removePlayer`.
    - `broadcastTick()`: `ev = game.drainEvents()`. If `rosterDirty`, it sends `{t:'roster', players}` to all. It sends each player `{...game.snapshotFor(id), ev}`, skipping a socket whose `bufferedAmount > 256*1024`.
    - Every handler is wrapped in try/catch and logs the error, never crashing.
  - `startServer({port=DEFAULT_PORT, host='0.0.0.0', config, log=console.log} = {}) -> Promise<{port, game, net, close():Promise<void>}>`. Uses a fixed-step loop: `setInterval(…, 1000/TICK_RATE/2)` with a `performance.now()` accumulator, calling `game.tick(TICK_DT)` then `net.broadcastTick()` per step (max 5 steps per wake).
  - `lanUrls(port) -> string[]`: `http://<ipv4>:<port>` for every non-internal IPv4.
  - When run directly (`process.argv[1]` is this file) it reads `PORT` env and logs `High Noon server running. Players join at:` followed by each URL, and `Admin: http://localhost:<port>/admin`.

- [ ] **Step 1: Write failing tests** (`startServer({port:0, config:{freezeTime:0.2}})`, global `fetch`, and the `ws` client):

```js
test('isLoopback', ...)   // '127.0.0.1','::1','::ffff:127.0.0.1' true; '192.168.1.5' false
test('GET / → 200 html containing importmap; GET /vendor/three/three.module.js → 200 text/javascript', ...)
test('GET /shared/physics.js → 200; GET /js/..%2f..%2fpackage.json → 404', ...)
test('ws join → welcome with id and team, then ≥ 10 snaps within 600 ms', ...)
test('garbage and 5 KB messages are ignored; client still receives snaps', ...)                 // Review Focus 3
test('input before join is ignored; join afterwards works', ...)                                // Review Focus 3
test('admin: POST /api/admin/start → ok; state.phase becomes freeze', ...)
test('kick closes socket and removes player from game', ...)
test('closing socket removes player', ...)
test('lanUrls returns http URLs with port', ...)
```

- [ ] **Step 2:** Run it and confirm it FAILs. **Step 3:** Implement. **Step 4:** Run `npm test` and confirm it PASSes.
- [ ] **Step 5:** Run `npm start` for about 5 s (background), check that the URL lines are printed, then stop it.
- [ ] **Step 6:** Commit with `feat: http/ws server and entry point`.

### Task 13: Headless bots and full-match smoke test

**Files:** Create: `tools/bot-client.js`, `tools/smoke.js`

**Interfaces:**
- Produces: `createBot(url, name) -> Promise<{id, team, last:Snapshot|null, phases:string[], events:Event[], send(msg), close()}>`. Each received snap drives the behaviour:
  - In freeze, buy `shotgun` if money ≥ 1800, else `dynamite` if money ≥ 300.
  - In live, pick the nearest alive enemy, set `yaw = yawToward(...)` and pitch toward the enemy's chest, hold `f`, and `fire` when within 30 m. Use `j` every 2 s to unstick.
  - Send one input per snap with an incrementing seq.
- `tools/smoke.js` steps:
  1. Run `startServer({port:0, config:{roundsToWin:2, freezeTime:1, roundTime:25, roundEndTime:1, matchEndTime:2}})` and set `process.on('uncaughtException')` to fail.
  2. Connect 6 bots and POST `/api/admin/start`.
  3. Wait until any bot has seen `matchEnd` followed by `lobby`, with a 120 s timeout.
  4. Assert:
     - Every phase in [lobby, freeze, live, roundEnd, matchEnd] was seen.
     - The final score has a team at 2.
     - ≥ 1 `buyResult ok`.
     - The number of snapshots received per bot ≥ 30·elapsed·0.8 (the tick rate is holding).
  5. Print a JSON summary (rounds, kills, buys, duration), print `SMOKE PASS` or `SMOKE FAIL: <reason>`, and exit 0 or 1.
  - Kills = 0 only prints a WARN (the geometry may block the bots) and does not fail.

- [ ] **Step 1:** Implement both files.
- [ ] **Step 2:** Run `npm run smoke`. Expected: `SMOKE PASS`, exit 0.
- [ ] **Step 3:** Commit with `test: headless bot smoke test for a full match`.

> **▶ GATE G3.** Log the smoke summary JSON in `progress.md`.

---

## Milestone 4 – Browser client

Client tasks verify through `tools/browser-check.js`, which grows one stage per task. Pure client modules are unit-tested in Node. The check always:
1. Starts its own server with `startServer({port:0, config:{freezeTime:3, roundTime:60, roundsToWin:2}})`.
2. Launches Chromium headless with `['--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']`.
3. Opens pages A and B at `/?debug=1`, viewport 1280×720.
4. Collects `console.error` and `pageerror` events. Any of them is a failure.
5. Saves screenshots to `test-output/`.
6. Prints `BROWSER PASS` or `BROWSER FAIL: <stage>: <reason>`.

The first run needs `npx playwright install chromium` (a stop-and-ask condition if it fails).

**Debug hook contract** (`public/js/debug.js`, only installed with `?debug=1`):
- `window.__shoot.state()` returns:
  `{connected, id, team, phase, me, predicted:{x,y,z}, render:{remotePlayers, effects}, hud:{health, money, ammo, timer, score, center}, buyMenuOpen, killFeed:string[]}`.
  The `hud.*` values are the exact `textContent` of the HUD elements.
- `__shoot.join(name)` performs the same join as the form.
- `__shoot.input(partial|null)` sets a scripted input override (`{keys, yaw, pitch, fire, reload, slot}`) that is merged on every sample. Passing null clears it.
- `__shoot.key(code)` dispatches into the same handler as real keydown (for example `'KeyB'`, `'Digit3'`, `'Tab'`).
- `__shoot.feed(events)` runs events through the client's event handler.

### Task 14: Client shell – join screen, network client, admin page, debug hooks

**Files:** Create/modify: `public/index.html`, `public/css/style.css`, `public/js/main.js`, `public/js/net.js`, `public/js/debug.js`, `public/admin.html`, `public/js/admin.js`, `tools/browser-check.js`

**Interfaces:**
- Produces: `connect(name) -> Promise<{id, team, name, send(obj), on(type, fn), close()}>` (WebSocket to `ws://${location.host}`; rejects on `reject` with the reason).
- `index.html` contains:
  - The import map `{"imports":{"three":"/vendor/three/three.module.js"}}`.
  - `<canvas id="game">`.
  - `#join` overlay: the title "HIGH NOON", `<input id="name" maxlength="16">`, a `<button id="join-btn">Ride in</button>` and `#join-error`.
  - The `#hud` root.
  - `<script type="module" src="/js/main.js">`.
- Style: wood and parchment palette (`#3b2416`, `#c8a165`, `#f3e3c3`, `#8b1e1e`) with a Georgia/serif bold font.
- After joining, the overlay hides and `#center` shows `"Waiting for the host to start the match"` in the lobby.
- Team switch: a `#team-switch` button ("Switch to Lawmen" or "Switch to Outlaws") is visible only in the lobby phase, and the M key does the same. It sends `{t:'team', team}`. On `teamResult` ok, the client updates its team. On failure `#center` shows "Teams would be unbalanced" for 2 s.
- The admin page:
  - Polls `/api/admin/state` every 1 s.
  - Shows the phase, round and score, and a player table with Kick buttons.
  - Has Start match / Stop match buttons and a "Rounds to win" number input with a Save button.
  - Shows the LAN URLs. Add `lanUrls` to the state response for this.
- browser-check **stage `join`:** A and B join as "Alice" and "Bob". Both `state().connected` are true, their teams differ, there are no console errors, and admin `/api/admin/state` lists 2 players. A then presses `key('KeyM')`, which is rejected because 0 vs 2 would be unbalanced, so `state().team` is unchanged.

- [ ] **Step 1:** Implement.
- [ ] **Step 2:** Run `npx playwright install chromium` (first time), then `npm run check:browser`. Expected: stage join passes, `BROWSER PASS`.
- [ ] **Step 3:** Run `npm test` and confirm `# fail 0`.
- [ ] **Step 4:** Commit with `feat: client shell, join flow, admin page, debug hooks`.

### Task 15: Renderer and remote-player interpolation

**Files:** Create: `public/js/renderer.js`, `public/js/interpolation.js`. Modify: `public/js/main.js`, `tools/browser-check.js`. Test: `test/interpolation.test.js`

**Interfaces:**
- Produces `createInterpolator(delayMs = INTERP_DELAY_MS) -> {push(serverTimeMs, players, clientNowMs), sample(clientNowMs) -> Map<id, {x,y,z,yaw,pitch,alive,team,weapon,moving}>}`:
  - The offset is `clientNow − serverTime`, smoothed (EMA 0.1).
  - The render time is `clientNow − offset − delay`.
  - It lerps positions between the two buffered snaps around the render time, and lerps yaw along the shortest arc.
  - Beyond the newest snap it holds the newest snap (no extrapolation).
  - It keeps 1 s of snaps.
  - A player missing from a snap is dropped from the result.
- Produces `createRenderer(canvas) -> {buildMap(map), syncPlayers(list, localId), syncDynamites(list), setCamera(x,y,z,yaw,pitch), setViewModel(weaponId|null), tracer(from,to), muzzleFlash(), explosion(pos), render(dt), resize(), stats() -> {remotePlayers, effects}}`:
  - **Scene:** sky colour `#e8b27a` with fog (60–140 m), a sandy ground plane, a hemisphere light plus a directional "sun" light, and map boxes as `MeshLambertMaterial` coloured by `box.color` (one material per colour).
  - **Players:** low-poly figures, built once per id. Body and head boxes, a hat (brim and crown), team colours (Outlaws: black hat and red bandana-coloured body; Lawmen: tan hat, blue body and a gold star box), and a held-weapon box. Dead players are hidden. Yaw rotates the figure.
  - **Camera:** `rotation.order='YXZ'`.
- `main.js`: a `requestAnimationFrame` loop. Snapshots go to `interpolator.push`, and every frame calls `syncPlayers(sample(now))`, then `setCamera` at the local player's eye (from the snapshot for now), then `render`.
- browser-check **stage `render`:** after 1 s, A shows `render.remotePlayers === 1`, and A saves the screenshot `lobby-A.png`.

- [ ] **Step 1: Write failing tests:**

```js
test('sample halfway between two snaps lerps position', ...)
test('yaw lerps across ±PI the short way', ...)
test('after newest snap holds last position (no extrapolation)', ...)
test('player absent in newest snap is dropped', ...)
```

- [ ] **Step 2:** Run it and confirm it FAILs. **Step 3:** Implement the interpolator, renderer and main loop. **Step 4:** Run `npm test` and `npm run check:browser` and confirm both PASS.
- [ ] **Step 5:** Read `test-output/lobby-A.png` (Read tool). The town, sky and ground must be visible. If the canvas is black or blank, debug before committing.
- [ ] **Step 6:** Commit with `feat: three.js renderer and snapshot interpolation`.

### Task 16: Input and client-side prediction

**Files:** Create: `public/js/input.js`, `public/js/prediction.js`. Modify: `public/js/main.js`, `tools/browser-check.js`. Test: `test/prediction.test.js`

**Interfaces:**
- Produces `createPredictor() -> {body, pending:InputCmd[], apply(cmd, {boxes, canMove}), reconcile(me, ack, {boxes, canMove})}`:
  - `apply` pushes the command and runs `movePlayer(body, canMove ? cmd.keys : zeroKeys, cmd.yaw, TICK_DT, boxes)`.
  - `reconcile` drops pending entries with `seq ≤ ack`, sets body to the server values `{x,y,z,vx,vy,vz,onGround}` and replays the rest.
- Produces `createInput(canvas) -> {sample() -> {keys, yaw, pitch, fire, reload, slot}, yaw, pitch, locked():boolean, onKey(fn), setOverride(partial|null)}`:
  - Clicking the canvas requests pointer lock.
  - Mouse sensitivity is 0.0022 rad/px and pitch is clamped.
  - Bindings: WASD and Space map to keys. R is reload. Mouse button 0 is fire, and only counts while locked or while an override is active. Digits 1–4 select slots. Number keys are routed to the buy menu first when it is open.
  - `onKey` forwards KeyB, Tab and Escape to listeners.
  - `slot` is reported once per press and is 0 otherwise.
- `main.js`: a fixed 30 Hz accumulator inside rAF. Each step builds a cmd (`seq++`), sends it and calls `predictor.apply`. On a snap it calls `predictor.reconcile(me, ack, {canMove: PHASE_RULES[phase].move && me.alive})`. The camera sits at the predicted body (lerped between the last two steps by the accumulator alpha) plus EYE_HEIGHT, using the live mouse yaw/pitch.
- browser-check **stage `move`:**
  1. The admin starts the match and both pages wait for `phase==='live'`.
  2. A uses `input({keys:{f:true}})` for 1 s, then `input(null)`, then waits 500 ms.
  3. A's server position (`me`) has moved ≥ 3 m from the live-start position.
  4. `|predicted − me| < 0.3` on x and z.

- [ ] **Step 1: Write failing tests:**

```js
test('apply 10 forward cmds equals 10 direct movePlayer steps', ...)
test('reconcile with server state at ack 5 replays 6..10 → same result as no correction', ...)
test('server correction (+1 m x at ack 5) shifts final predicted x by +1', ...)
test('pending trimmed to seq > ack', ...)
test('canMove false → body only falls, no horizontal motion', ...)
```

- [ ] **Step 2:** Run it and confirm it FAILs. **Step 3:** Implement. **Step 4:** Run `npm test` and `npm run check:browser` and confirm both PASS.
- [ ] **Step 5:** Commit with `feat: input handling and client-side prediction`.

### Task 17: HUD, buy menu, scoreboard, kill feed, spectating

**Files:** Create: `public/js/hud.js`, `public/js/buymenu.js`, `public/js/spectate.js`. Modify: `public/js/main.js`, `public/index.html`, `public/css/style.css`, `tools/browser-check.js`. Test: `test/spectate.test.js`

**Interfaces:**
- Produces `chooseSpectateTarget(players, myTeam, localId, preferredId|null) -> playerId|null` (pure). It keeps `preferredId` if that player is alive. Otherwise it picks the first alive teammate by id, then the first alive anyone, then null (overview camera). Also `nextTarget(players, myTeam, localId, currentId) -> id|null`, which cycles alive teammates.
- Produces `createHud(root) -> {update(view), addKill(text), centerMessage(text, seconds), showScoreboard(visible, roster, score)}`. Element ids, whose `textContent` the debug hook reads:
  - `#hp` → `"♥ 100"`
  - `#ammo` → `"6 / 36"` (`"—"` for the knife, `"x1"` for dynamite)
  - `#money` → `"$800"`
  - `#timer` → `"1:45"`
  - `#score` → `"Outlaws 0 – 0 Lawmen"`
  - `#center`
  - `#killfeed` (max 5 entries, 5 s each, entry text `"Alice [Revolver] Bob"` plus ` ✶` for headshots)
  - `#crosshair`
  - `#scoreboard` (shown on Tab: Name, Kills, Deaths, alive marker, grouped by team)
  - `#spectating` → `"Spectating Bob – click for next"`
- Produces `createBuyMenu(root, {onBuy}) -> {open(), close(), toggle(), isOpen(), update(money, phase), handleDigit(n) -> boolean}`. It is a CS-1.6-style panel `#buymenu` with lines `"1  Lever-Action Rifle  $2700"`, `"2  Double-Barrel Shotgun  $1800"`, `"3  Dynamite  $300"` and `"0  Close"`. Unaffordable lines are greyed out. It opens automatically when the phase becomes freeze, closes when the phase leaves freeze, and toggles with B. A digit sends `{t:'buy', item}`. On `buyResult` failure, `centerMessage` shows the reason in readable English.
- Centre messages:
  - "Buy time! Press B" on freeze.
  - "Draw!" on live.
  - "Outlaws win the round!" or "Lawmen win the round!" on roundWon, plus ` (time ran out)` for a timeout.
  - "OUTLAWS WIN THE MATCH" or "LAWMEN WIN THE MATCH" on matchWon.
  - "You are dead – next round soon" on own death.
- Spectating: when `me.alive` is false and the phase is not lobby, the camera follows the target's interpolated eye position. A click cycles to the next target, and with no target the camera uses `MAP.overview`.
- browser-check:
  - **Stage `buy`** (runs during the freeze before `move`): A has `buyMenuOpen === true`. `key('Digit3')` makes `hud.money === '$500'` within 1 s. Screenshot `freeze-A.png`.
  - **Stage `feed`** (after `move`): `feed([{type:'kill', killer:A.id, victim:B.id, weapon:'revolver', headshot:true}])` gives `killFeed.length === 1`, and the entry contains "Alice" and "Bob". Screenshot `live-A.png`.

- [ ] **Step 1: Write failing tests** for `chooseSpectateTarget` and `nextTarget`, covering the preferred player alive or dead, no teammates alive, nobody alive → null, and cycle wrap-around.
- [ ] **Step 2:** Run it and confirm it FAILs. **Step 3:** Implement. **Step 4:** Run `npm test` and `npm run check:browser` and confirm both PASS.
- [ ] **Step 5:** Read `freeze-A.png` and `live-A.png` and check them against the Visual Checklist. Fix layout problems before committing.
- [ ] **Step 6:** Commit with `feat: HUD, buy menu, scoreboard, kill feed, spectating`.

### Task 18: Effects and synthesized audio

**Files:** Create: `public/js/audio.js`. Modify: `public/js/main.js`, `public/js/renderer.js`, `tools/browser-check.js`

**Interfaces:**
- Produces `createAudio() -> {unlock(), shot(weaponId, distance), hit(headshot), reload(), footstep(distance), explosion(distance), roundStart(), roundEnd(won)}`, all WebAudio-synthesized:
  - **Shots:** a noise burst through a lowpass filter, envelope 30–250 ms, plus a low sine thump. Each weapon gets a different filter, length and gain (shotgun heaviest, revolver a crack, rifle sharp and long). Volume is `1/(1+distance/15)`.
  - **Hit:** a short high tick, plus a "ding" for a headshot.
  - **Footstep:** a soft filtered noise tick.
  - **Explosion:** a long low noise rumble.
  - **roundStart:** a two-note bugle (square wave).
  - **roundEnd:** a rising triad for a win, falling for a loss.
  - `unlock()` resumes the context and is called on the join click.
- Event wiring in `main.js`:
  - `shot`: own shot → `muzzleFlash`, plus `tracer(from, end)` for each end and the sound.
  - `hit`: if attacker is me, a hit marker on the crosshair (150 ms) and the sound.
  - `kill`: added to the kill feed.
  - `explode`: `explosion(pos)` and the sound.
  - `reload`: if mine, the sound.
  - `phase`: the centre messages and the round sounds.
  - Footsteps: remote players with `moving` and alive play every 0.4 s, scaled by distance.
- Effects live 100 ms (tracer, flash) or 600 ms (explosion) and are counted in `stats().effects`.
- `setViewModel(current)` shows a simple box gun or knife at the lower right of the view, with a recoil kick on own shots.
- browser-check **stage `fire`** (after `move`): A uses `input({fire:true})` for 400 ms, then `input(null)`. Within 1 s A's `hud.ammo` starts with `"5 /"` or lower, and `render.effects ≥ 1` was observed at least once (polled every 50 ms). There are no console errors.

- [ ] **Step 1:** Implement.
- [ ] **Step 2:** Run `npm test`, `npm run smoke` and `npm run check:browser`, and confirm all PASS.
- [ ] **Step 3:** Commit with `feat: effects and synthesized audio`.

> **▶ GATE G4.** Read every PNG in `test-output/` against the Visual Checklist and record the verdict in `progress.md`.

---

## Milestone 5 – Release

### Task 19: README, launcher, final verification

**Files:** Create: `README.md`, `start-server.bat`. Modify: `docs/superpowers/progress.md`

- [ ] **Step 1:** Write `start-server.bat` with `@echo off`, `cd /d %~dp0`, `if not exist node_modules call npm install` and `npm start`, followed by `pause`.
- [ ] **Step 2:** Write `README.md` with these sections:
  - **Host quick start:** install Node, then double-click `start-server.bat` or run `npm install && npm start`.
  - **How players join:** use a URL printed in the console, in Chrome, Edge or Firefox on a laptop. A mouse is recommended.
  - **Controls:**

    | Input | Action |
    |---|---|
    | WASD | move |
    | Mouse | aim |
    | Left click | fire / throw |
    | Space | jump |
    | R | reload |
    | 1–4 | weapon slots |
    | B | buy menu (freeze time) |
    | Tab | scoreboard |
    | Esc | release mouse |

  - **Admin page:** `http://localhost:3000/admin`, on the host machine only. Start or stop a match, set rounds to win and kick players.
  - **Rules summary:** rounds, economy numbers and weapon table.
  - **Troubleshooting LAN:**
    - Allow Node.js in the Windows Defender Firewall prompt **for Private networks**.
    - Set the Wi-Fi network profile to *Private*.
    - Guest Wi-Fi networks often isolate clients, so use a normal network or the host's mobile hotspot.
    - Every device must be on the same network.
    - Port in use → `set PORT=3001`.
  - **Playtest checklist** (H1):
    - 2+ devices join.
    - Teams are balanced.
    - Host starts the match.
    - Buy in freeze.
    - Shots hit and kill.
    - Kill feed and money update.
    - Dead players spectate.
    - The round ends and the next one starts.
    - The match ends and returns to the lobby.
    - Kicking works.
    - Sound plays.
    - FPS feels smooth.
  - **Known limitations and post-MVP ideas:** lag compensation, bots, more maps, dynamite-plant mode, mobile controls.
- [ ] **Step 3:** Run the complete G5 sequence: `npm test`, `npm run smoke`, `npm run check:browser`, the visual review, and a manual `npm start` that prints URLs. All must be green.
- [ ] **Step 4:** Commit with `docs: README, launcher and playtest checklist`.
- [ ] **Step 5:** Run superpowers:requesting-code-review on branch `mvp` against `main`. Fix the important findings, re-run G4 and commit.
- [ ] **Step 6:** Run superpowers:finishing-a-development-branch. Then **stop** and report to the user: what was built, the gate results, screenshot paths, how to start the server, and the H1 playtest checklist.

> **▶ GATE G5**, then **H1** (human playtest, done by the user).
