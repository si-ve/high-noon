# Smoking from the Fork Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bring back to the browser game what the Godot fork (high-noon-internal) does better with smoking: the fixes its code review found in Burning Habit, a cigarette you can see in first and third person, and a voice per smoker.

**Architecture:** Server rules stay in `server/cigarette.js`, `server/blaze.js` and `server/bots.js`; what the player sees and hears lives in `public/js` (`renderer.js`, `viewmodel.js`/`viewlayer.js`, `cowboy.js`, `hazardview.js`, `audio.js`), with small pure helpers in `public/js/logic.js` so they can be unit tested. No new snapshot fields are needed except where a task says so.

**Tech Stack:** Node ESM, `node:test`, three.js, WebAudio. Checks: `npm test`, `npm run smoke`, `node tools/browser-check.js --only <stages>`.

**Spec:** `docs/superpowers/specs/2026-12-18-burning-habit-design.md` (the feature), plus the fork's review fixes in mailwwd/high-noon-internal commit 04b6f76 ("fix: Burning Habit review") and its smoking visuals (`scripts/player.gd` view_cig, `scripts/actor.gd` cig, `scripts/sfx.gd` voice).

## How this list was chosen

Compared on 2026-12-19, fork `origin/main` 6bc8d51 against this repo's `feature/smoker-voice` (PR #4).

| From the fork | Here today | In this plan |
|---|---|---|
| Fire only while guns may fire (not in buy time, not in a showdown's countdown) | Fire breath hurts and sets alight in buy time; a burning bottle held into buy time cannot be thrown and bursts in the hand; kegs fuse in a showdown countdown | Task 1 |
| Lighting up is not cancelled by damage over time | Any damage, a burn tick too, drops the cigarette before it is lit | Task 2 |
| Smoke drifts with the round's wind, so players can read it | The server sends `wind`, the client never uses it: smoke rises straight, fire spreads downwind unseen | Task 3 |
| Heavy-smoker bots keep 60 health; burning bottles only at 4–16 m | Heavy bots smoke down to price + 10 health; a bottle about to burst is thrown whatever is in front | Task 4 |
| A cigarette at the bottom of your view, its ember flares when the Dead Calm shot is ready | Only grey puffs in front of you, and a HUD line | Task 5 |
| The cigarette in the corner of every smoker's mouth while it burns, smoking all the time | Horses have one; cowboys puff for 4 s after lighting, then nothing | Task 6 |
| One voice per gunfighter: each speaks a little higher or lower | Every smoker sounds the same | Task 7 |

Checked and left out:
- **Bow with a burning bottle:** the bow here is an ordinary one-shot gun without a draw; the throw already wins.
- **Scorch marks carried into the next round:** here the mark goes with its fire patch.
- **The fork's other takes of the line** (Anna via macOS `say`, Finnish and Spanish voices, four ElevenLabs takes): they belong to the fork's owner (mailwwd), the ElevenLabs ones made under their account. Not without their OK and a licence check; the user also chose Christoph alone.
- **Hold Q for a wheel of things to use:** not about smoking, a UI change of its own.
- **The jaw moving while a line is spoken:** the cowboys here have no jaw.

## Global Constraints

- The browser game is still played on phones: every new mesh or effect must fit the medium quality preset; no new point lights.
- Python edits on Windows: keep each file's line endings; compare `git diff --stat` with `git diff --stat --ignore-cr-at-eol` before committing.
- Fire may start, spread, burst or hurt only when `PHASE_RULES[game.phase].fire && !holdFire(game)`.
- `DYING_HP` (25), `LIGHT_TIME` (0.8 s), `SMOKE_TIME`, `KNOCK_AT` (20) stay as they are in `shared/constants.js` / `server/cigarette.js`.
- The voice stays Christoph (`public/sounds/smoke-*.mp3`); Task 7 only changes playback rate.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; ask the user before pushing.

## Review Focus

1. **A cigarette lit at the end of buy time:** the 0.8 s light-up straddles freeze → live. Breath and kegs must follow the phase at the moment it is lit, not when Z was pressed (Task 1).
2. **Burning while lighting up:** standing in a fire patch, a burn tick every second must not cancel the light-up, but a 20+ hit from a gun still must (Task 2).
3. **Wind on the minimap and in the smoke must agree with where fire actually jumps:** the same angle convention as `spotFor` (`[cos w, 0, sin w]` is downwind) (Task 3).
4. **A bot cornered with a bottle about to burst and an enemy 2 m ahead:** it must not throw it into both of them (Task 4).
5. **Many smokers on a phone:** 10 cowboys smoking at once must not add more than ~40 live puffs (Task 6).

---

### Task 1: Fire only while guns may fire

**Files:**
- Modify: `server/blaze.js` (export `fireOk`; use it in the four places `PHASE_RULES[game.phase].fire` is checked today: `ignite` line 48, `ember` lines 89 and 91, the keg check in `tickBlaze` line 105)
- Modify: `server/cigarette.js` (`lightNow`, `rules`, `drinkPressed`, `tickCigarettes`)
- Test: `test/burning-habit.test.js`

**Interfaces:**
- Produces: `fireOk(game) -> boolean` in `server/blaze.js` = `PHASE_RULES[game.phase].fire && !holdFire(game)` (`holdFire` is already exported by `server/showdown.js`, see `server/game.js:304`).

- [ ] **Step 1: Write the failing tests**

```js
test('no fire in buy time: no breath, no bottle, and a bottle held into it goes back to whiskey', () => {
  const { game, a, b } = onDeck(); place(b, 0, 1.5, 0);
  game.phase = 'freeze';
  Object.assign(a, { tipsyUntil: game.time + 5, hp: 100 }); const hpB = b.hp;
  lit(game, a);
  assert.ok(!game.drainEvents().some(e => e.type === 'flame'), 'no breath in buy time');
  assert.equal(b.hp, hpB); assert.ok(!(b.burnUntil > game.time));
  a.whiskey = 1; assert.equal(drinkPressed(game, a), false); assert.equal(a.whiskey, 1, 'no bottle made');
});
test('a burning bottle held when guns stop is corked again, not burst', () => {
  const { game, a } = onDeck();
  a.whiskey = 1; lit(game, a); drinkPressed(game, a);
  game.phase = 'freeze'; advance(game, 0.1);
  assert.equal(a.molotovUntil, 0); assert.equal(a.whiskey, 1); assert.ok(!(a.burnUntil > game.time));
});
test('no fire in a showdown countdown either', () => { /* arm a showdown the way test/showdown.test.js does, then the same three checks */ });
```

- [ ] **Step 2: Run them to make sure they fail**

Run: `node --test --test-name-pattern="buy time|corked|countdown" test/burning-habit.test.js`
Expected: FAIL (a flame event in buy time; whiskey 0).

- [ ] **Step 3: Implement**

`lightNow`: breath only when `fireOk(game)`. `rules`: the rope still burns through; short fuse and keg fuses only when `fireOk`. `drinkPressed`: `return false` when `!fireOk(game)` (Z/whiskey then does its usual thing). `tickCigarettes`: a held bottle (`molotovUntil > 0`) when `!fireOk` → `molotovUntil = 0; whiskey++`. In `blaze.js` replace the four `PHASE_RULES[game.phase].fire` checks with `fireOk(game)`.

- [ ] **Step 4: Run the tests, then `npm test`**

Expected: PASS; `ALL PASSED`.

- [ ] **Step 5: Commit** `fix: fire only while guns may fire (breath, bottles and kegs wait for buy time and showdowns to end)`

### Task 2: Burning does not stop you lighting up

**Files:**
- Modify: `server/cigarette.js` (`hit`), `server/game.js:358` (pass the weapon id)
- Test: `test/burning-habit.test.js`

**Interfaces:**
- Produces: `hit(game, p, damage, attacker, weaponId)`; `TICKS = new Set(['fire', 'firebottle'])` in `server/cigarette.js`: damage from these neither cancels lighting nor knocks the cigarette out.

- [ ] **Step 1: Write the failing test**

```js
test('a burn tick does not cancel lighting up; a real hit does', () => {
  const { game, a, b } = onDeck();
  press(game, a);                                   // Z: lighting starts (press from server/cigarette.js)
  game.applyDamage(null, a, 4, false, 'fire', [a.x, a.y, a.z]);
  assert.ok(a.lightUntil > 0, 'still lighting after a burn tick');
  game.applyDamage(b, a, 30, false, 'revolver');
  assert.equal(a.lightUntil, 0, 'a gunshot drops it');
});
```

- [ ] **Step 2: Run it to make sure it fails.** Expected: FAIL at "still lighting".
- [ ] **Step 3: Implement** `hit` returns at once for `TICKS.has(weaponId)`; `game.js` passes `weaponId` through.
- [ ] **Step 4: `npm test`.** Expected: `ALL PASSED`.
- [ ] **Step 5: Commit** `fix: burning no longer cancels lighting up; only a real hit does`

### Task 3: Smoke drifts with the wind

**Files:**
- Modify: `public/js/logic.js` (pure helper), `public/js/renderer.js` (`setWind`, `puffSmokers`), `public/js/hazardview.js` (smoke puffs of fire patches and Smoke Pots), `public/js/main.js` (pass `S.snap.wind` each frame)
- Test: `test/views.test.js`, `test/burning-habit.test.js`

**Interfaces:**
- Consumes: `snap.wind` (radians, already sent by `server/views.js`).
- Produces: `windDrift(angle, f, strength) -> [dx, dz]` in `logic.js` = `[Math.cos(angle) * strength * f, Math.sin(angle) * strength * f]`; `renderer.setWind(angle)`; `hazardView.setWind(angle)`.

- [ ] **Step 1: Write the failing tests**

```js
test('smoke drifts downwind, the way fire jumps', async () => {
  const { windDrift } = await import('../public/js/logic.js');
  const { spotFor } = await import('../server/blaze.js');
  for (const w of [0, Math.PI / 2, 2.4]) {
    const [dx, dz] = windDrift(w, 1, 1);
    assert.ok(Math.abs(dx - Math.cos(w)) < 1e-9 && Math.abs(dz - Math.sin(w)) < 1e-9);
  }
  // spotFor(game, from, angle, dist) moves along [cos angle, 0, sin angle]: the same convention (read in blaze.js)
});
```

- [ ] **Step 2: Run it to make sure it fails.** Expected: FAIL, `windDrift` is not a function.
- [ ] **Step 3: Implement** puffs: `drift` becomes `windDrift(wind, f, 0.9)` plus the existing ±0.15 jitter; hazard smoke puffs offset by `windDrift(wind, rise, 1.2)`; flames lean by a quarter of that. `main.js` calls `renderer.setWind(S.snap.wind ?? 0)` where it already passes the snapshot.
- [ ] **Step 4: `npm test`, then `node tools/browser-check.js --only combos`.** Expected: pass; the combos screenshot shows smoke leaning.
- [ ] **Step 5: Commit** `feat: smoke and fire lean with the round's wind, so you can read where fire will run`

### Task 4: Smoker bots that stay in the fight

**Files:**
- Modify: `server/bots.js` (`lightUp`, the bottle handling in `thinkBot` and `aim`)
- Test: `test/burning-habit.test.js`

**Interfaces:**
- Produces: `HEAVY_FLOOR = 60`, `BOTTLE_MIN = 4` in `server/bots.js`.

- [ ] **Step 1: Write the failing tests**

```js
test('a heavy smoker keeps 60 health: it does not light up when the price would take it below', () => {
  // heavy bot (smokerOf === 'heavy'), habitN 6 (price 10): hp 65 -> no lighting; hp 80 -> lights up
});
test('a bot never throws its burning bottle into somebody 2 m ahead', () => {
  // bot with molotovUntil = time + 0.5, an enemy 2 m straight ahead: after thinkBot, |yaw - yaw to enemy| > PI / 2
});
```

- [ ] **Step 2: Run them to make sure they fail.**
- [ ] **Step 3: Implement** `lightUp`: heavy smokers light up only if `p.hp - cost >= HEAVY_FLOOR`; below it, with whiskey, they drink first (the normal drink, not a bottle: only when not smoking). `thinkBot`: the forced throw before bursting turns away (`yaw + PI`) from any player within `BOTTLE_MIN` in front (60° cone); `aim` lobs only at targets `BOTTLE_MIN`–16 m.
- [ ] **Step 4: `npm test`, then `npm run smoke`.** Expected: `ALL PASSED`; `smoke` PASS.
- [ ] **Step 5: Commit** `fix: heavy-smoker bots keep 60 health and never throw a burning bottle point-blank`

### Task 5: Your cigarette in view, the ember flares for Dead Calm

**Files:**
- Modify: `public/js/viewmodel.js` (a cigarette part), `public/js/viewlayer.js` (`setState` takes `cigarette`), `public/js/main.js` (the `setViewState` call at about line 396), `public/js/logic.js` (pure helper), `public/js/renderer.js` (`stats()` reports it)
- Test: `test/views.test.js`, `tools/browser-stages.js` (`combos` stage)

**Interfaces:**
- Produces: `emberGlow(flare, t) -> number` in `logic.js`: 1 when not flaring; 2.2–3 flickering (`2.6 + 0.4 * Math.sin(t * 18)`) when flaring. View state field `cigarette: { lit: me.smoke > 0, flare: !!me.deadCalm }`. `renderer.stats().viewCigarette` = `'off' | 'lit' | 'flare'`.

- [ ] **Step 1: Write the failing tests**

```js
test('the ember: steady while it burns, flaring when the Dead Calm shot is ready', async () => {
  const { emberGlow } = await import('../public/js/logic.js');
  assert.equal(emberGlow(false, 3), 1);
  for (const t of [0, 0.1, 0.7]) { const g = emberGlow(true, t); assert.ok(g >= 2.2 && g <= 3, String(g)); }
});
```
In the `combos` browser stage, after Z: `viewCigarette === 'lit'`; once `me.deadCalm`: `'flare'`.

- [ ] **Step 2: Run them to make sure they fail.**
- [ ] **Step 3: Implement** the fork's placement as a start: bottom right of the view, a little in front (`position 0.045, -0.105, -0.26`, `rotation 0.25, -0.35, 0` in the fork's camera space; adjust to this camera), paper, filter and an ember ball whose emissive intensity is `emberGlow`. Hidden while aiming down sights and with no cigarette.
- [ ] **Step 4: `npm test`, `node tools/browser-check.js --only combos`.**
- [ ] **Step 5: Commit** `feat: your cigarette at the bottom of the view; its ember flares when the Dead Calm shot is ready`

### Task 6: The cigarette in every smoker's mouth, smoking while it burns

**Files:**
- Modify: `public/js/cowboy.js` (a cigarette at the right corner of the mouth, hidden by default), `public/js/renderer.js` (show it while the snapshot player has `smoking`; puffs from its tip every 0.5 s while lit, replacing the 4 s burst for others; `stats().cigarettes` = how many are shown)
- Test: `tools/browser-stages.js` (`combos` stage, a second player)

**Interfaces:**
- Consumes: snapshot `players[i].smoking` (already sent).
- Produces: `CIGARETTE_MOUTH` tip position constant in `cowboy.js` (the fork puts it at the right corner of the mouth, a little down and outward; the horse version is `horse.js:113`).

- [ ] **Step 1:** Add to the `combos` stage: player B lights up; in A's renderer `stats().cigarettes === 1` while B smokes and `0` after; live puffs stay under 40 with 10 smokers (Review Focus 5: spawn 8 bots smoking, read `stats().effects`).
- [ ] **Step 2:** Run the stage; expected FAIL (`cigarettes` undefined).
- [ ] **Step 3: Implement** like the horse's (`horse.js:113`, `renderer.js:273`): baked parts, one per cowboy, `visible` from `smoking`; puffs every 0.5 s (0.8 s at the low quality preset).
- [ ] **Step 4:** `npm test`, `node tools/browser-check.js --only combos`.
- [ ] **Step 5: Commit** `feat: smokers have the cigarette in the corner of the mouth, smoking while it burns`

### Task 7: One voice per smoker

**Files:**
- Modify: `public/js/audio.js` (`clip` takes `rate`; `smoke(text, { …, pitch })`), `public/js/events.js` (pass the smoker's id), `public/js/logic.js` (pure helper)
- Test: `test/views.test.js`

**Interfaces:**
- Produces: `voicePitch(id) -> number` in `logic.js` = `[1, 0.94, 1.06][id % 3]` (the fork's `[1.0, 0.95, 1.05]` idea); `audio.smoke(text, { low, distance, place, pitch })` plays the line and the saying at `playbackRate = pitch`. The drag and crackle are not pitched.

- [ ] **Step 1: Write the failing test**

```js
test('each smoker keeps his own pitch of Christoph', async () => {
  const { voicePitch } = await import('../public/js/logic.js');
  assert.equal(voicePitch(7), voicePitch(7)); assert.deepEqual([3, 4, 5].map(voicePitch), [1, 0.94, 1.06]);
});
```

- [ ] **Step 2: Run it to make sure it fails.**
- [ ] **Step 3: Implement** `clip(name, { delay, gain, out, rate = 1 })` sets `src.playbackRate.value = rate` and returns `buf.duration / rate`.
- [ ] **Step 4: `npm test`; in a browser, two smokers sound different.**
- [ ] **Step 5: Commit** `feat: every smoker keeps his own pitch of the voice`

---

## After the tasks

- Run all of it: `npm test`, `npm run smoke`, `node tools/browser-check.js` (all stages).
- Play it on a phone: the wind is readable, 10 smokers stay smooth.
- Ask the user before pushing; one PR to main.
