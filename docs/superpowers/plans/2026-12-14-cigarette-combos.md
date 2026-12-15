# Cigarette Combos Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 14 hidden cigarette combinations, each once per player per match, with a short pop-up when one fires.

**Architecture:** `server/combos.js` holds every trigger and number; `smoke()` calls it, and small hooks call it from the blast, the mount, the throw, damage and round end. The browser only shows events the server sends.

**Tech Stack:** Node 20+, `node --test`, plain ES modules, three.js in the browser.

**Spec:** [docs/superpowers/specs/2026-12-14-cigarette-combos-design.md](../specs/2026-12-14-cigarette-combos-design.md)

## Global Constraints

- Once per player per match per combo; used only when it fires; reset at `matchStart`; kept across a rejoin.
- Combos fire only in phases `live` and `roundEnd` (not warm-up, not buy time).
- "Smoking" = `LIT_TIME = 6` seconds after lighting.
- Flame, self-singe and horse throw never take a player below 1 HP. Kegs and thrown sticks can kill.
- All dice use `game.rng()`.
- A pop-up goes only to the player it is for: event field `onlyId` (not `to`, which duel challenges already use).
- No new buttons, no guide or tip text, nothing on the big screen.
- Work on branch `cigarette-combos`; do not push without asking.
- `npm test` (lint + tests) passes after every task.

## Review Focus

- A player leaves or dies while their keg hisses, their pact runs or a stare is pending: the game carries on (Tasks 2, 3, 4).
- A round ends while a keg is hissing: it must not blow in the next round (Task 4).
- A dropped player rejoins: used combos stay used (Task 1).
- A dead smoker must not count as a partner (Task 2).
- A cigarette given to a horse must not set off any other combo (Task 5).

---

## Test conventions (all server tasks)

Tests go in `test/combos.test.js`, using `liveGame`, `place`, `advance`, `TEST_MAP` from [test/helpers.js](../../../test/helpers.js). Start of the file:

```js
const light = (game, p) => { p.nextSmokeAt = 0; game.smoke(p.id); };
const popups = (game, p) => game.events.filter(e => e.type === 'combo' && e.onlyId === p.id).map(e => e.combo);
```

`liveGame` gives `a` (outlaw, at 0,0), `b` (lawman, at 0,-10), and `c`, `d` far away; `rng` returns 0.5. Yaw 0 looks towards -z. Maps with kegs, water or horses are `{ ...TEST_MAP, ... }` with a local copy of `liveGame`'s setup.

---

### Task 1: Core, plus Last Smoke, Smoker's Cough and Soggy

**Files:**
- Create: `shared/combos.js`, `server/combos.js`, `test/combos.test.js`
- Modify: `server/teamwork.js` (`smoke`), `server/game.js` (`spawn`, `removePlayer`, `applyRoundEvents`), `server/player.js` (`createPlayer`), `server/net.js` (event filter)

**Interfaces (produced, used by all later tasks):**
- `shared/combos.js`: `export const COMBO_LINES` with keys `lastSmoke, gotALight, coolGuys, ropeBurn, peacePipe, noSmoking, threeOnAMatch, smokersCough, soggy, firewater, playingItCool, shortFuse, nicotineHorse, stareDown`, values copied from the spec's Pop-up column.
- `server/combos.js`:
  - `export const LIT_TIME = 6`
  - `canFire(game, p, combo): boolean` (phase allowed and not in `p.used`)
  - `fire(game, p, combo): boolean` (marks used, pushes `{ type:'combo', combo, onlyId:p.id }`)
  - `tell(game, p, combo)`: pop-up without using anything up (second messages, affected players)
  - `lightUp(game, p)`: every combo that starts with the player's own cigarette
  - `singe(game, attacker, target, amount, weaponId)`: `applyDamage` of at most `target.hp - 1`
  - `resetRound(p)`: per-round player fields `litUntil, smokes, wet, shortFuse, peace, boozeUntil, gallop`; called from `spawn`
  - `resetCombos(game)`: per-round game state; called where `blownKegs.clear()` is called
  - `armCombos(game)`: at `phase live`, stores `game.startCount = { outlaws, lawmen }` (alive per team)
  - `tickCombos(game)`: called in `tick` next to `tickShowdown`
- `server/net.js`: `export const visibleTo = (events, id, team)` keeps events with no `only` or `only === team`, and no `onlyId` or `onlyId === id`.
- Events: `{ type:'puff', id, only: enemyTeam }` with every non-horse cigarette; `{ type:'cough', id }`; `{ type:'flash', seconds: 2, onlyId }`.
- `p.used = new Set()` in `createPlayer`; cleared at `matchStart`; included in the `departed` record.

**Behaviour:**
- `smoke()` order: cooldown → if `p.wet`: clear it, `tell(soggy)`, return → horse search → if own cigarette and wading (`p.y < 0.3`, `inWater(game.map.boxes.water, ...)`, not riding) and `fire(soggy)`: set `p.wet`, send `smoke` and `puff` events, no calm, no `litUntil`, return → existing calm and `smoke` event → `puff` → `lightUp`.
- `lightUp` sets `p.litUntil` and counts `p.smokes` (only in `live`/`roundEnd`).
- Last Smoke: `p` is the only one alive on their team and `startCount[p.team] >= 2` → `calmUntil = time + 12`, `nextCalmAt = time + CALM_EVERY`, `flash`.
- Smoker's Cough: on `smokes === 3`.

- [ ] **Step 1: Write the failing tests**

```js
test('last one standing: flash and a long steady hand, once a match', () => {
  const { game, a, c } = liveGame(); c.alive = false;
  light(game, a);
  assert.deepEqual(popups(game, a), ['lastSmoke']);
  assert.equal(Math.round(a.calmUntil - game.time), 12);
  assert.ok(game.events.some(e => e.type === 'flash' && e.onlyId === a.id && e.seconds === 2));
  game.events.length = 0; light(game, a);
  assert.deepEqual(popups(game, a), []);
});
test('third cigarette of a round coughs for everyone', () => {
  const { game, a } = liveGame();
  light(game, a); light(game, a); assert.deepEqual(popups(game, a), []);
  light(game, a);
  assert.deepEqual(popups(game, a), ['smokersCough']);
  const cough = game.events.find(e => e.type === 'cough');
  assert.equal(cough.id, a.id); assert.equal(cough.only, undefined);
});
test('enemies get puffs, not the line', () => {
  const { game, a, b } = liveGame(); light(game, a);
  assert.deepEqual(visibleTo(game.events, b.id, b.team).filter(e => ['smoke', 'puff'].includes(e.type)).map(e => e.type), ['puff']);
  assert.deepEqual(visibleTo(game.events, a.id, a.team).filter(e => ['smoke', 'puff'].includes(e.type)).map(e => e.type), ['smoke']);
});
test('nothing in the warm-up or during buy time', () => { /* newGame: add a, light 3 times in 'lobby', then startMatch and light 3 times in 'freeze': popups(game, a) stays [] */ });
test('used combos: kept over a rejoin, gone with the next match', () => { /* addPlayer with token 't'; a.used.add('soggy'); removePlayer; addPlayer(…, 't'): used.has('soggy'). Then stopMatch, startMatch: false */ });
test('wet tobacco: no steady hand, and the next one fizzles', () => {
  // map with boxes.water = [[-3, 3, -3, 3]]
  // first light: popups ['soggy'], a.calmUntil === 0
  // step out of the water, light: popups has 'soggy' again, no 'smoke' event, calmUntil still 0
  // third light: 'smoke' event and calmUntil > game.time
});
```

Write the three commented tests out in full from their comments.

- [ ] **Step 2: Run** `node --test test/combos.test.js`. Expected: FAIL (no module `server/combos.js`).
- [ ] **Step 3: Implement** the files and hooks above.
- [ ] **Step 4: Run** `npm test`. Expected: all pass.
- [ ] **Step 5: Commit** `feat: hidden cigarette combos: core, last smoke, cough, wet tobacco` (include the spec and this plan).

### Task 2: Got a Light, Peace Pipe, Three on a Match

**Files:** Modify `server/combos.js`, `server/game.js` (`applyDamage`); test `test/combos.test.js`

**Interfaces:**
- Produces: `atPeace(game, p, q): boolean`, checked at the top of `applyDamage` (return when true and `attacker` is set). Event `{ type:'reveal', id, seconds: 3, only: enemyTeam }`.
- State: `p.peace = { id, until }`, `game.lights = [{ id, team, at }]`.

**Behaviour:**
- Got a Light: an alive teammate with `litUntil > time` within 2.5 m (flat; height difference < 1.5). Each of the two who still `canFire` gets +15 HP (cap `MAX_HP`); a partner who already used it still counts as the light.
- Peace Pipe: alive enemy, lit, within 4 m, each looking within 30° of the other; both must `canFire`; 6 s.
- Three on a Match: exactly three different teammates lit within the last 5 s; fires for the third.

- [ ] **Step 1: Write the failing tests**

```js
test('two teammates share a light', () => { /* a at 0,0 and c at 2,0, both hp 50; light a, light c → both hp 65, both popups ['gotALight']; again → no change */ });
test('a dead or distant smoker gives no light', () => { /* c at 3,0 → nothing; c at 2,0, lit, then c.alive = false → nothing */ });
test('peace pipe: facing enemies cannot hurt each other for 6 s', () => {
  // a (0,0,yaw 0), b (0,-3,yaw PI); light both → both popups ['peacePipe']
  // game.applyDamage(a, b, 30, false, 'revolver') → b.hp 100; same from b on a
  // game.applyDamage(c, b, 30, …) → b.hp 70        (only the pair is protected)
  // advance(game, 6.1); applyDamage(a, b, 30) → b.hp 40
});
test('no pact with a back turned', () => { /* b yaw 0 → no popups */ });
test('third on a match is shown to the enemy', () => {
  // add a third outlaw e; light a, c, e → popups(game, e) ['threeOnAMatch']
  // reveal event: id e.id, seconds 3, only 'lawmen'
});
test('a partner who left mid-pact breaks nothing', () => { /* make the pact, removePlayer(b.id), advance(game, 1): no throw */ });
```

- [ ] **Step 2: Run** `node --test test/combos.test.js`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement** in `lightUp` and `atPeace`.
- [ ] **Step 4: Run** `npm test`. Expected: pass.
- [ ] **Step 5: Commit** `feat: combos for two and three smokers`.

### Task 3: Rope Burn, Firewater, Playing It Cool, Stare-down

**Files:** Modify `server/combos.js`, `server/whiskey.js` (`finishDrink` sets `boozeUntil = time + TIPSY_TIME`), `server/wanted.js` (`noteKill`, `resetWanted`), `server/game.js` (pay at `roundWon`); test `test/combos.test.js`

**Interfaces:**
- Produces: `payBounties(game)`: alive players with `bountyBonus` get it, then it is 0. `resetWanted` zeroes `bountyBonus`; `noteKill` pays `BOUNTY + (victim.bountyBonus ?? 0)`. Event `{ type:'flame', id }`.
- State: `game.stare = { id, at }`.

**Behaviour:**
- Rope Burn: `p.roped` → null.
- Firewater: `boozeUntil > time`. `rng() < 0.75`: every enemy within 3 m, within 45° of `p.yaw` and not behind a wall (`rayWorld`) is `singe`d for 30 and `tell`ed; `flame` event. Else `p` is `singe`d for 15.
- Playing It Cool: `p.wanted` → `p.bountyBonus = 200`.
- Stare-down: `holdFire(game)` and `p` in `showdown.ids`. Target is the opponent if `rng() < 0.5`, else `p`; `game.stare = { id: target, at: showdown.until }`; `tickCombos` then sets `tipsyUntil = time + 4`. The opponent is `tell`ed if they are the target.

- [ ] **Step 1: Write the failing tests**

```js
test('a cigarette burns through the lasso', () => { /* a.roped = { by: b.id, until: game.time + 1 }; light → a.roped null, popups ['ropeBurn'] */ });
test('firewater: the flame hits the enemy in front, not behind, and never kills', () => {
  // a.boozeUntil = game.time + 4; b at 0,-2; d at 0,2; light a → b.hp 70, d.hp 100
  // fresh game, b.hp = 10 → b.hp 1, alive
});
test('firewater: sometimes it singes the smoker', () => { /* game.rng = () => 0.9 → a.hp 85 */ });
test('playing it cool: 800 for the hunter', () => { /* a.wanted = true; light; money of b before; applyDamage(b, a, 200, …) → bounty event amount 800 */ });
test('playing it cool: 200 extra for surviving', () => { /* a.wanted; light; payBounties → a.money +200, a.bountyBonus 0; second call adds nothing */ });
test('stare-down: the rival sways from DRAW on', () => {
  // game.showdown: { active: true, ids: [a.id, b.id], until: game.time + 3 }; game.rng = () => 0.1
  // light a → b.tipsyUntil 0; advance(game, 3.1) → b.tipsyUntil - game.time > 3; popups(game, b) ['stareDown']
});
test('stare-down with a rival who left', () => { /* light, removePlayer(b.id), advance 3.1: no throw */ });
```

- [ ] **Step 2: Run** `node --test test/combos.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test`. Expected: pass.
- [ ] **Step 5: Commit** `feat: combos with lasso, whiskey, bounty and showdown`.

### Task 4: Cool Guys, No Smoking, Short Fuse

**Files:** Modify `server/combos.js`, `server/bomb.js` (`explode`), `server/game.js` (`tryFire` throw branch, `explode`); test `test/combos.test.js`

**Interfaces:**
- Produces: `walksAway(game, p, bomb): boolean` (`p.litUntil > time`, view more than 90° off the direction to the bundle, and `fire(coolGuys)`); called only when the damage would be > 0.
- Dynamite entries gain `radius` (default `WEAPONS.dynamite.radius`), `fuse`-based `explodeAt`, and `hurtsOwner`.
- State: `game.kegFuses = [{ i, by, at }]`, cleared by `resetCombos`. Event `{ type:'hiss', pos }`.

**Behaviour:**
- No Smoking: intact, unfused keg whose centre is within 2 m flat (height difference < 1.5) → blows 3 s later via `blowKeg(game, i, players.get(by) ?? null)`.
- Short Fuse: `p.current === 'dynamite'` → `p.shortFuse`. Next throw: fuse 1.2 s, radius 8, `hurtsOwner`. Owner damage uses `explosionDamage(pos, weapon, [owner], null)` with attacker `null`.

- [ ] **Step 1: Write the failing tests**

```js
test('cool guys do not look at explosions', () => {
  // game.bomb = planted at 0,0 (state, x, y, z, explodeAt = game.time + 1); a at 0,-3 yaw 0 (back to it), c at 0,3 yaw PI (back to it, not smoking)
  // light a; advance(game, 1.1) → a alive at hp 100, c.hp < 100
});
test('looking at it does not help', () => { /* a yaw PI at 0,-3 → a.hp < 100, 'coolGuys' not used */ });
test('lighting up by a keg sets it off after 3 s', () => { /* keg box at 1,0; light a; advance 2.9 → not blown; advance 0.2 → blown, popups ['noSmoking'] */ });
test('a hissing keg does not survive into the next round', () => { /* light; resetCombos(game); advance 4 → blownKegs empty */ });
test('the keg still blows if the smoker left', () => { /* light; removePlayer(a.id); advance 3.1 → blown, no throw */ });
test('short fuse: earlier, wider, and it can hurt you', () => {
  // a holds dynamite (a.weapons.dynamite = { count: 1 }, a.current = 'dynamite'); light; tryFire
  // the stick: explodeAt - game.time ≈ 1.2, radius 8, hurtsOwner true; a.shortFuse false
  // explode(id, stick) with a standing on it → a.hp < 100
});
test('an ordinary stick is unchanged', () => { /* explodeAt - time ≈ 2.5, owner unhurt */ });
```

- [ ] **Step 2: Run** `node --test test/combos.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test`. Expected: pass.
- [ ] **Step 5: Commit** `feat: combos with dynamite and powder kegs`.

### Task 5: Nicotine Horse

**Files:** Modify `server/combos.js`, `server/teamwork.js`, `server/horses.js` (`toggleHorse`, `free`), `shared/physics.js` (`movePlayer`), `shared/constants.js` (`HOOKED_SPEED = 14`), `server/game.js` (`snapshotFor` adds `gallop`), `public/js/prediction.js` (`reconcile` copies `gallop`); test `test/combos.test.js`

**Interfaces:**
- Produces: `feedHorse(game, p, i)` (counts `h.fed`; on the second, `fire(nicotineHorse)` sets `h.hookedBy = p.id`), `mountHooked(game, p, h): boolean` (true = thrown off, so do not mount).
- Horse state (`fed`, `hookedBy`, `fastFor`) lives on the horse object, which is recreated every round.

**Behaviour:** first mount by the hooked smoker: `rng() < 0.5` → `h.fastFor = p.id`; else `singe` 10 (weapon `horse`) and no mount. `p.gallop` is true while riding a horse with `fastFor === p.id`; `movePlayer` uses `HOOKED_SPEED` then.

- [ ] **Step 1: Write the failing tests**

```js
test('second cigarette hooks the horse; the next ride is fast', () => {
  // horse at 1,0; light a twice → popups ['nicotineHorse']; game.rng = () => 0.1; toggleHorse(game, a)
  // a.riding, a.gallop true, snapshotFor(a.id).me.gallop true; one movePlayer step forward: speed 14
});
test('or it throws you', () => { /* rng 0.9: toggleHorse → a.riding false, a.hp 90; toggleHorse again → riding, gallop false */ });
test('somebody else rides it as usual', () => { /* c mounts the hooked horse: riding, gallop false */ });
test('a cigarette for a horse does nothing else', () => { /* c.alive = false (a is last one), horse by a: light → no 'lastSmoke', a.litUntil 0, smokes 0 */ });
```

- [ ] **Step 2: Run** `node --test test/combos.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement.** `smoke()` calls `feedHorse` for a horse cigarette and never `lightUp`.
- [ ] **Step 4: Run** `npm test`. Expected: pass.
- [ ] **Step 5: Commit** `feat: the hooked horse`.

### Task 6: What the players see and hear

**Files:** Modify `public/index.html`, `public/css/style.css`, `public/css/touch.css`, `public/js/hud.js`, `public/js/main.js`, `public/js/renderer.js`, `public/js/audio.js`, `public/js/minimap.js`, `tools/browser-stages.js`

**Interfaces:**
- `hud.combo(text)`: a line in `#combo` (under `#streak`), stacks, gone after 3.5 s, readable in both HUD styles and on a phone.
- `audio.cough(distance, place)`, `audio.flame(distance, place)`, `audio.hiss(distance, place)`: built from the existing `burst`/`tone` helpers, wrapped in `safe`.
- `renderer.flame(id, own)`: short orange puffs from the mouth forward. `renderer.reveal(id, seconds)`: marker sprite over that player with `depthTest: false`. `renderer.hiss(pos, seconds)`: sparks on the keg.
- `minimap.draw({ ..., enemies })`: when true, also draws the living enemy dots.
- `main.js` `handleEvent`: `combo` → `hud.combo(COMBO_LINES[e.combo])`; `puff` → `renderer.smoke(e.id, false)`; `cough` → `audio.cough` + `renderer.say(e.id, '*KOFF KOFF*')`; `flame`, `hiss`, `reveal` as above; `flash` → `S.flashUntil`, passed to the minimap. The debug `hud` list gains `combo`.

- [ ] **Step 1: Add the browser stage** `combos` after `fire`'s neighbours that need a live round:

```js
['combos', async () => {
  await freshRound();
  const a = await st(A), p = ctx.game.players.get(a.id);
  for (let i = 0; i < 3; i++) { p.nextSmokeAt = 0; ctx.game.smoke(a.id); }
  await until(async () => (await st(A)).hud.combo.includes('KOFF'), 3000, 'cough pop-up');
  check(!(await st(B)).hud.combo.includes('KOFF'), 'B must not see the pop-up of A');
  await A.screenshot({ path: `${OUT}/combo-A.png` });
  await A.evaluate(id => window.__shoot.feed([{ type: 'flash', seconds: 2 }, { type: 'reveal', id, seconds: 3 }, { type: 'flame', id }, { type: 'hiss', pos: [0, 0, 0] }]), (await st(B)).id);
}],
```

- [ ] **Step 2: Run** `npm run check:browser -- --only join,combos`. Expected: FAIL at "cough pop-up".
- [ ] **Step 3: Implement** the interfaces above.
- [ ] **Step 4: Run** `npm run check:browser` and `npm test`. Expected: pass, no page errors. Look at `test-output/combo-A.png`: the pop-up is readable and covers neither crosshair nor health.
- [ ] **Step 5: Run** `npm run smoke`. Expected: the bot match completes.
- [ ] **Step 6: Commit** `feat: pop-ups, sounds and effects for the combos`.
