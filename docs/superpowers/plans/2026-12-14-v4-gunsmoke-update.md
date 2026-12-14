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
- [ ] **T5 Aim, recoil, recap (11, 12, 15)** `protocol` `aim`; `public/js/recoil.js`; kill event carries `dist`, `killerHp`. Test: `test/gunplay.test.js`.
- [ ] **T6 Pickups and wallbang (13, 14)** `server/drops.js`; `shared/map.js` marks `thin`; `combat.js` halves damage through it. Test: `test/gunplay.test.js`.
- [ ] **T7 Lasso and duel (16, 19)** `server/lasso.js`, `server/duel.js`. Test: `test/frontier.test.js`.
- [ ] **T8 Train and Gatling (17, 18)** `shared/train.js`, `server/train.js`, `server/gatling.js`. Test: `test/frontier.test.js`.
- [ ] **T9 Devil's Mine (20)** `shared/maps.js`, `shared/mine.js`, admin choice, client rebuild, `public/js/decor-mine.js`. Test: `test/maps.test.js`.
- [ ] **T10 QR code (26)** vendored `public/js/vendor/qrcode.js` (MIT), big screen shows it. Check by decoding a screenshot.
- [ ] **T11 Finish** browser-check stages for the new features, guide/README/help texts, smoke, screenshots.
- [ ] **T12 Independent review and one fix pass.**

## Ledger
