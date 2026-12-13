# High Noon v2 – Dynamite objective, polish, music

Builds on `2026-12-11-western-shooter-design.md`. Approved by the user's request "do all of this" plus two answers (2026-12-13).

## Decisions taken by the user
- **Objective:** Outlaws plant a dynamite bundle in the middle of the map; Lawmen defuse; otherwise it explodes (big).
- **Music:** menu, lobby, buy time and round end only; fades out during the fight.
- Also: everything on the feature list, chunkier shooting sounds, open western music.

## Change to v1 constraints
Audio *files* are allowed for music only (CC0, stored in `public/music/`, still offline). Sound effects stay synthesized.

## Objective rules (builder's numbers)
- At each freeze one random living Outlaw gets the bundle. Carrier dies/leaves → it drops; any Outlaw walking over it (1.2 m) picks it up. Lawmen are not told who carries it.
- Plant site: circle radius 7 m at the map centre (under the water tower). Hold **E** 3 s, standing still.
- Planted: 40 s fuse replaces the round timer. Defuse: a Lawman within 1.8 m holds **E** 6 s, standing still. Releasing, moving or dying resets progress.
- Explodes → Outlaws win; blast radius 18 m, up to 200 damage, hits **both** teams. Defused → Lawmen win.
- All Lawmen dead → Outlaws win. All Outlaws dead with bundle planted → round goes on until defused/explosion. No plant before time runs out → Lawmen win.
- Planter +$300, defuser +$300.

## Feature list
Spectator view fix · own-team badge · damage flash, hit direction, pain sound · teammate name tags · killed-by · match-end screen with stats and MVP · settings (sensitivity, effects volume, music volume) · heartbeat against ghost players · muzzle flash · reload animation · weapon name and inventory bar · "Round N · first to M" · rifle zoom (right mouse) · quiet walk (Shift; crouch is not included, it would change hitboxes) · scroll-wheel weapon switch · minimap · western look (signs, windows, doors, awnings, lanterns, cacti, horses, mesas, sky, brighter light) · host controls (shuffle teams, move player, round/buy/fuse time) · how-to-play box on the join screen.

## Non-goals
Decorations have no collision. No bots, no new maps, no lag compensation.

## Tasks
1. Spectated player's model hidden.
2. Server: objective (dynamite.js, rounds, game, protocol `use`), quiet walk.
3. Server: host controls, heartbeat.
4. Client: objective UI, explosion, E key.
5. Client: feedback + HUD (badge, damage, name tags, killed-by, round label, weapon bar, match end, minimap).
6. Client: controls (settings, zoom, walk, wheel), muzzle flash, reload animation, how-to-play.
7. Western look.
8. Audio: chunky shots, explosion, fuse; music.
9. Bots/smoke/browser check for the objective, screenshots, README.
10. One fresh reviewer, one fix pass.

Each server task is test-first (`npm test`); gates: `npm test`, `npm run smoke`, `npm run check:browser`, screenshot review.

## Added after the final review

- A carrier without any key or mouse input for 15 s hands the bundle to another active Outlaw; the round start also prefers active Outlaws.
- A bundle still planted when the round is already decided explodes during the round-end pause.
- Static scenery and player models are baked into single meshes and there is one point light, so ordinary laptops keep up. Room brightness is baked into the surfaces instead of coming from lantern lights.
