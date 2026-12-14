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
- [x] T2 Lobby warm-up: shooting allowed, free buying, respawn after 3 s; nothing counts.
- [x] T4 Dead players can fly around (F); host switch `deadCam` (default on).
- [x] D5 Rejoin during a match restores team, money, kills, deaths (client token, not name).
- [x] E1 Host can pause and resume.
- [x] E4 Presets on the admin page: quick, standard, long.

## Phase 4 — cowboy vibe
- [x] C1 Cowboys with bandana, vest, holster, spurs; legs swing when walking.
- [x] C2 Tumbleweeds, drifting dust, circling vultures.
- [x] C3 Time of day by round: morning, high noon, sunset, dusk.
- [x] C4 Wood-and-leather HUD, revolver cylinder as ammo display.
- [x] C5 Wind, saloon piano, spur jingle, wooden floor steps, horse neigh (all synthesized).
- [x] A3 Bullet holes and splinters on walls (cleared each round).
- [x] A4 Bodies fall and stay until next round; hats fly off (farther on a headshot, with a ding).
- [x] A5 Kill marker and streak call-outs.

## Phase 5 — comfort and teamwork
- [x] D1 Pick hat (3) and bandana colour (5) on the join screen.
- [x] D2 First-time tips (remembered in the browser).
- [x] D3 Ping (Z or middle click): team-only marker in the world and on the minimap.
- [x] D4 Shouts: V then 1–4, team only.
- [x] B5 Guide card (H) explaining the western features and controls.

## Phase 6 — event tools
- [x] E2 Match-end awards.
- [x] E3 Big screen at `/screen` (host machine only): orbiting camera, scores, kill feed; never learns who carries the dynamite.
- [x] E5 Leaderboard over all matches, saved to `data/leaderboard.json`, on `/screen` and admin, resettable.

## Phase 7 — bots
- [x] T3 Host adds/removes bots; they walk a waypoint graph, play the objective, shoot what they can see with human-like delay and error, make room for people when full.

## Phase 8 — finish
- [x] README, smoke, one fresh reviewer, one fix pass.

## Rulings made while building
(add as `- <decision> — <why> — <cost if wrong>`)

- Lag compensation rewinds at most 0.3 s — a larger rewind gets people shot long after reaching cover — very laggy players have to lead their shots.
- Showdown needs at least two players per team at round start and nothing planted — otherwise every 1v1 game is a showdown — small games never see it.
- A player holds one whiskey, $300 — one heal per round is enough — too weak or too strong is a number to tune.
- Lobby shop is free and lobby kills pay no bounty — warm-up must not change the match — none known.
- Rejoin is recognised by a token in the browser, not by name — a name is easy to take over — another PC or browser starts fresh.
- The feed names whoever shot the keg; kills by the big explosion show no killer — there is none — none.
- D1 (hat and bandana) was built with phase 4 — it belongs to the character models — none.
- Spurs jingle for your own steps only — with 16 players it is just noise — others cannot be heard by their spurs.
- The lobby is always at high noon — the hour follows the round number — none.
- Esc closes the settings before the result screen — the panel lies on top — none.
- The browser check's western and vibe stages start their own match — they depended on the previous one still running and failed on a slower machine — a longer check.
- Ping also listens to the KeyY position — on a German keyboard the key labelled Z sits there — a US player's Y also pings.
- The dead can neither ping nor shout — it would give away enemy positions — none.
- A ping marks a wall or the ground, not a player — marking enemies through the crosshair would be too strong — you mark the spot behind them.
- Tips show once per browser and there is no button to replay them — they are for first-timers — clearing the browser storage brings them back.
- The big screen shows every player's position, like a spectator stream — that is what an audience screen is for — players who can see the projector learn where the enemy is, so it should face the audience.
- The big screen is silent — browsers need a click before sound and the players' laptops already play it — the room hears no gunfire from the projector.
- The leaderboard is keyed by name, ignoring case — there are no accounts — two people using the same name on different days share a row.
- The end screen's "best gunslinger" line became the awards list — "Gunslinger" says the same — none.
- Bots walk on a half-metre grid built from the map boxes instead of hand-placed waypoints — nothing to author or to get wrong when the map changes — one grid of about 19,000 cells in memory.
- A person gets the dynamite whenever an active one is on the outlaws; bots carry it only otherwise — the objective is the fun part — bots rarely plant when people play with them.
- Bots do not fight in the warm-up — being shot while testing controls is annoying — the warm-up has no target practice against them.
- Bots see only ahead (about 160°), close by, or whoever hit them, and react after 0.35–0.7 s with some aiming error — fair opponents — they may feel easy to practised players.
- A joining person takes a bot's place when the town is full; the match stops when the last person leaves — bots are fillers — none.
- Bots are left off the leaderboard but can win awards — the list is about people — an award may go to a bot.

## Final review (one fresh reviewer, one fix pass)

No Critical findings. Fixed, each with a test that failed first (`test/review.test.js`, browser check `join`): snapshot buffer after a pause or server restart; double click on "Ride in"; match lost when everybody drops; rejoin while the old connection lingers; wanted star after the match; fanning firing by itself; guns kept after a buy-time rejoin; dynamite going to a bot after watching while dead; shuffle and team switch with bots; team button keeping the focus.

- The match waits 90 s when every person has dropped, then ends — a Wi-Fi hiccup must not wipe the score — a host who wants it over presses Stop.
- A rejoin takes over the old seat only if the old connection does not answer within 1 s — a second window of the same browser stays its own player — a rejoin is one second slower then.

Deferred minors:
- A kicked player sees "Connection lost – press F5" and can return with their score.
- Esc does not close the buy menu (0 or B does).
- Dying in the middle of a drink briefly shows 50 health on the dead player.

Not judged, to check on real hardware: Wi-Fi load with 16 players (about 1.7 MB/s in total), frame rate on the players' laptops, mouse capture and Esc behaviour. In bot-only games the Lawmen win most rounds and bots rarely plant (tuning).

