# v4 "Gunsmoke" update – plan and ledger

**Goal:** items 1–26 of the list agreed on 2026-12-14 (27–30 are left out).
**Branch:** `v4` (on top of `v3`). Not merged without a yes.
**Constraints:** Node 20+, no build step, no downloaded art or sound (shapes and synthesis only), runs on ordinary laptops
(draw calls ≤ 80 in the lobby, at most 1 point light), server authoritative, files keep their CRLF endings.
**Method:** per task: failing test first, implement, `npm test`, screenshot for anything visual, commit. One independent review at the end.

## Design decisions (rulings)
- R1 Keys: **C** aims down the sights (all guns). Right mouse keeps its job: fan (revolver), zoom (rifle), and now aim (shotgun).
- R2 Aiming halves the spread of revolver and shotgun (server side, `cmd.aim`).
- R3 Recoil moves the real view up and settles back; pulling the mouse down counts as compensation.
- R4 Only rifle and shotgun are dropped on death. Walk over one to take it if you have no primary gun; **E** swaps. Gone at the next round, after 20 s in the lobby.
- R5 Thin wood = fences and hitching rails. A shot through them does half damage.
- R6 Lasso: shop item $400 (free in warm-up), one throw, key **X**, 12 m, drags 0.8 s, the caught player cannot shoot.
- R7 Duel: warm-up only. Look at somebody and press **G**, they press **G** to accept. Early shot loses.
- R8 Gatling: one on each tall building's roof (both sides, so it is fair), reached by crate steps. **E** mans it. 40 rounds, then 4 s cooling.
- R9 Train: runs through the north back alley, whistle 3 s ahead, kills whoever stands on the rails, stops bullets.
- R10 Second map "Devil's Mine": the host picks the map on the admin page while in the lobby. No train or Gatling there.
- R11 Shadows are real shadow maps plus a plank texture; one setting switches both off.
- R12 Announcer uses the browser's built-in voice; setting to switch it off.

## Tasks
- [x] **T1 Hands and gun models (1–5)** `public/js/viewmodel.js`: `makeViewModels(sleeveColor)` → `{root, models, muzzle}`; every model has named parts
      (`hand-right`; `hand-left` where two-handed; revolver `cylinder`, `hammer`; rifle `lever`; shotgun `barrels`; knife `blade`; dynamite `fuse`). Test: `test/viewmodel.test.js`.
- [x] **T2 Animation (6–8)** `public/js/gunanim.js` (pure): `createGunAnim()` `.shot(weapon)`, `.update(dt, {weapon, reloading, moving, yawRate, pitchRate})` → pose.
      Ejected brass, smoke and flame flash in the renderer. Test: `test/gunanim.test.js`.
- [x] **T3 Other cowboys, shadows, wood (9–10)** `cowboy.js`: two-part arms, held weapon follows `p.weapon`. `merge.js`: world UVs. Setting `fancy`. Test: `test/cowboy.test.js`.
- [x] **T4 Sound (21–25)** `public/js/soundscape.js` (pure): `locate(yaw, from, to)`, `nearMiss(from, end, head)`, `materialAt(point, boxes)`,
      `announce(event, view)`, `lowHealth(hp)`; `audio.js` gets panning, whiz, impacts, voice, heartbeat. Test: `test/soundscape.test.js`.
- [x] **T5 Aim, recoil, recap (11, 12, 15)** `protocol` `aim`; `public/js/recoil.js`; kill event carries `dist`, `killerHp`. Test: `test/gunplay.test.js`.
- [x] **T6 Pickups and wallbang (13, 14)** `server/drops.js`; `shared/map.js` marks `thin`; `combat.js` halves damage through it. Test: `test/gunplay.test.js`.
- [x] **T7 Lasso and duel (16, 19)** `server/lasso.js`, `server/duel.js`. Test: `test/frontier.test.js`.
- [x] **T8 Train and Gatling (17, 18)** `shared/train.js`, `server/train.js`, `server/gatling.js`. Test: `test/frontier.test.js`.
- [x] **T9 Devil's Mine (20)** `shared/maps.js`, `shared/mine.js`, admin choice, client rebuild, `public/js/decor-mine.js`. Test: `test/maps.test.js`.
- [x] **T10 QR code (26)** vendored `public/js/vendor/qrcode.js` (MIT), big screen shows it. Check by decoding a screenshot.
- [x] **T11 Finish** browser-check stages for the new features, guide/README/help texts, smoke, screenshots.
- [x] **T12 Independent review and one fix pass.**

## Ledger
- Ruling R13: the train lives in `server/train.js` with its rails in the map data (no `shared/train.js`) — only the server needs the logic. Cost if wrong: none for players.
- Ruling R14: only bullets and blades are stopped by the train; dynamite and blasts ignore it — a stick on a moving train would hang in the air. Cost: a throw can pass through it.
- Ruling R15: the general store and sheriff lost their false fronts and the north alley's cover moved against the houses (one crate removed) — otherwise the Gatlings see nothing and crates stand on the rails. Cost: the town looks a little different on that side.
- Ruling R16: the train warning on screen shows only to players near the rails (everyone hears the whistle) — a kill-feed line every 45 s is clutter. Cost: a deaf or muted player elsewhere gets no notice.
- Ruling R17: the Gatling is not in the weapon table; it has its own entry (`GATLING`) — it cannot be bought, carried or dropped.
- Ruling R18: the town keeps its long sightline from spawn to spawn along the street's edge (it has had it since v1); the new mine has none.
- Ruling R19: the address with a real network card comes first and goes into the QR code; virtual adapters come last. Cost if wrong: the code points at an unreachable address, the text list still shows all.
- Final review (fresh reviewer): no Critical; 1 Important; 8 Minor. Re-graded by effect: review minors 1–6 and 8 entered the one fix pass.
- Final: fixed duel rule bypasses (right mouse, held trigger, shop, Gatling; plus picking up a gun mid-duel) — five tests in test/frontier.test.js RED→GREEN.
- Final: fixed challenge spam, lasso during pause, team change during a duel, mid-air lasso hang, E swapping guns while defusing/planting, floating dropped guns — tests RED→GREEN.
- Final: fixed drawing cost with 16 players (251 → 144 draw calls; v3: 106) — shadow map painted once per map, soft spot under players; test/cowboy.test.js RED→GREEN; suite 306/306.
- Final: minor (deferred): the server believes the client's `aim` flag, so a modified client gets half spread without zooming.
- Final: Ruling: walking over a gun switches to it (R4); one duel at a time — design. Cost if wrong: small.
- Final: Ruling: the train does not kill outside warm-up and live rounds, stops shots whenever it is there, and is drawn about 0.7 m ahead of other players (network delay) — nobody spawns on the rails. Cost: rare oddities at round end.
- Final: Ruling: lasso and duel aim look through the train; a lasso wipes plant/defuse progress; recoil is client-only; the west Gatling can see the far spawn from 39 m (mirrored); Gatling rounds are shared and warm-up lassos unlimited. Cost: balance only.
- Final: Ruling: bots north of the rails cross them to escape; leftover recoil after respawn; double announcer lines; no revolver brass on firing — cosmetic or very rare.
