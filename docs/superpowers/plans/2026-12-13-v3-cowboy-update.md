# High Noon v3 "Cowboy update": plan and ledger

**Goal (user):** an attractive western CS-like shooter with a cowboy feel, including 3–4 refreshing western features.
**Execution:** native, in this session, without check-ins. One fresh reviewer at the end. Branch `v3`; do not merge without asking (the user's server runs from the main folder).
**Gates per phase:** `npm test`, `npm run check:browser`, look at the screenshots; commit. Final also `npm run smoke`.
**Constraints:** offline (no CDN, no downloads at runtime), no build step, server authoritative, plays on ordinary laptops (lobby draw calls <= 80, one point light), everything new on the server has a test that failed first.

## Phase 1 — fair and satisfying shooting
- [x] T1 Lag compensation: input carries `at` (server time of what is on screen); server keeps 1 s of positions and rewinds targets, at most 0.3 s.
- [x] A1 Spread grows when running or airborne; sneaking and standing are accurate; crosshair shows it.
- [x] A2 Fan the hammer: `alt` with the revolver fires the rest of the cylinder every 0.12 s, wide spread.
- [x] T5 End screen can be closed (button, Enter, Esc); wheel has a cooldown and steps from a local slot.

## Phase 2 — western features
- [x] B1 Showdown: one against one (both teams started with >= 2, nothing planted): bell, 3 s no firing, "DRAW!", survivor's team gets +$500 each duellist win; opponent shown on the minimap.
- [x] B2 Wanted: 3 kills without dying puts a bounty on a player: banner, star over the head for everyone, +$600 to whoever kills them.
- [x] B3 Whiskey: buy $300 (hold one), Q drinks (1.5 s, no shooting), +50 HP, then 4 s of swaying view.
- [x] B4 Powder kegs: solid barrels at fixed spots; one hit or an explosion nearby blows them (radius 5, up to 80, both teams, credit to who set it off); back next round.

## Phase 3 — waiting and hosting
- [ ] T2 Lobby warm-up: shooting allowed, free buying, respawn after 3 s; nothing counts.
- [ ] T4 Dead players can fly around (F); host switch `deadCam` (default on).
- [ ] D5 Rejoin during a match restores team, money, kills, deaths (client token, not name).
- [ ] E1 Host can pause and resume.
- [ ] E4 Presets on the admin page: quick, standard, long.

## Phase 4 — cowboy vibe
- [ ] C1 Cowboys with bandana, vest, holster, spurs; legs swing when walking.
- [ ] C2 Tumbleweeds, drifting dust, circling vultures.
- [ ] C3 Time of day by round: morning, high noon, sunset, dusk.
- [ ] C4 Wood-and-leather HUD, revolver cylinder as ammo display.
- [ ] C5 Wind, saloon piano, spur jingle, wooden floor steps, horse neigh (all synthesized).
- [ ] A3 Bullet holes and splinters on walls (cleared each round).
- [ ] A4 Bodies fall and stay until next round; hats fly off (farther on a headshot, with a ding).
- [ ] A5 Kill marker and streak call-outs.

## Phase 5 — comfort and teamwork
- [ ] D1 Pick hat (3) and bandana colour (5) on the join screen.
- [ ] D2 First-time tips (remembered in the browser).
- [ ] D3 Ping (Z or middle click): team-only marker in the world and on the minimap.
- [ ] D4 Shouts: V then 1–4, team only.
- [ ] B5 Guide card (H) explaining the western features and controls.

## Phase 6 — event tools
- [ ] E2 Match-end awards.
- [ ] E3 Big screen at `/screen` (host machine only): orbiting camera, scores, kill feed; never learns who carries the dynamite.
- [ ] E5 Leaderboard over all matches, saved to `data/leaderboard.json`, on `/screen` and admin, resettable.

## Phase 7 — bots
- [ ] T3 Host adds/removes bots; they walk a waypoint graph, play the objective, shoot what they can see with human-like delay and error, make room for people when full.

## Phase 8 — finish
- [ ] README, smoke, one fresh reviewer, one fix pass.

## Rulings made while building
(add as `- <decision> — <why> — <cost if wrong>`)
