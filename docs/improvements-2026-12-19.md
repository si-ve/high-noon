# High Noon: 100 things to improve (2026-12-19)

From a read of the code on `main` (69f683c), the open points of the event-readiness list, the minor findings of the last
review, and what the Godot fork already has. Bugs are confirmed in the code; everything else is a proposal.

**Effort:** S = an hour or two, M = about a day, L = several days.

**Done (2026-12-23, branch `feature/top-20`):** 1, 2, 3, 4, 7, 16, 21, 23, 24, 46, 63, 64, 65, 66, 68, 69, 79, 98, 100.
**82 is researched, not settled:** no Microsoft terms were found that cover publishing audio made with Edge's read-aloud
service. The texts below describe the state before this work.

**Done (2026-12-23, branch `feature/next-30`):** 5, 9, 14, 17, 18, 22, 25, 26, 27, 28, 29, 30, 32, 34, 39, 42, 43, 51, 53, 57, 61,
62, 67, 70, 71, 72, 83, 86, 97, and the smoking habit that stopped wearing off after buy time (not in the list).
**Dropped:** 76, there is no CI/CD available; all checks run locally. **35** already existed (three levels of aim assist).

**Done (2026-12-24, branch `feature/next-list`):** 6, 8, 11, 12, 13, 15, 20, 31, 33, 37, 40, 41 (Team Deathmatch and Gun Game), 44 (San
Perdido), 47, 48, 50, 52, 54, 55, 56, 58, 59, 60, 73, 74, 75, 77, 78, 80 (CC0 recordings), 84, 87, 88, 89, 90, 91, 93, 94, 95, 96, 99.
**Left out on purpose:** 38, 45, 85, 92 (not wanted); 82 and with it 81 (the voice); 49 (54 does it better: going back up and down
was found worse than staying); 19 (a home-made certificate warns every guest, so HTTPS stays a choice) and 36, which needs it;
10 (the kill cam shows the killer's last seconds from what your own browser was sent, and hiding enemies would take that away;
it would also mean writing the snapshot once per player instead of once for all).
**Seen on the way, still open:** bots attack worse than they defend (24 to 41 % of rounds won by the Outlaws, aim 35 to 65 %),
and on San Perdido they hardly ever use the church side.

## Start here: the ten that matter most for a game night

| # | What | Why first |
|---|---|---|
| 63 | A short drop mid-round costs the whole round | Every Android hiccup today killed the player |
| 1 | Keep phones awake | A dimmed screen is the most common cause of those drops |
| 2 | Measure and show ping | Today nobody can tell a bad connection from a bad aim |
| 3 | A connection log on the server | Today's drops had to be traced with a script I wrote on the spot |
| 21 | Built-in map rotation and auto-start | What you asked for today, done by hand |
| 46 | Show burning players to everybody | The new fire is invisible on other people |
| 23 | Team switching between rounds | One person leaving makes the rest of the match lopsided |
| 64 | Reloading the page wipes your habit and bounty | An easy exploit, once someone finds it |
| 82 | Check the voice's licence | The sayings are in a public repo |
| 4 | Compress the game files | Every phone downloads 2 MB of three.js uncompressed |

---

## Network (1–20)

1. **Keep phones awake.** [S] Nothing stops a phone's screen from dimming while its player is dead or in buy time; Chrome then
   sleeps and the server drops it. Use the Wake Lock API (needs HTTPS), and over plain HTTP a muted looping video, which
   does the same job.
2. **Measure ping and show it.** [S] No round-trip time is measured anywhere (the `ping` message is the team marker). Add a
   ping/pong every 2 s; show it on the scoreboard, in the admin player list (event list #14) and in the connection bar.
3. **A connection log on the server.** [S] The server prints nothing about joins, drops, close codes or heartbeat kills
   (`server/index.js` passes `log: () => {}`). Write `data/connections.log` with one line per event.
4. **Compress the game files.** [S] `three.core.js` (1.47 MB) and `three.module.js` (0.66 MB) go out uncompressed to every
   phone (`server/http.js` streams the raw file). Gzipped they are about 0.5 MB. Compress once at startup.
5. **Cache files properly.** [S] Every file is sent `no-cache`, so a page load asks again for each of the 56 modules. Give
   files a version in the URL and a long cache time, and list them as `modulepreload` in `index.html` (none today).
6. **Bundle the phone client.** [M] The 56 modules load one import at a time, which is slow over phone Wi-Fi. A build step
   (for example esbuild) gives one file, while development keeps the separate files.
7. **Version check on join.** [S] After a server update, a phone with the old page keeps running old code against the new
   server (event list #29). Send the version in `welcome` and reload when it differs.
8. **Encode the shared world once per tick.** [M] `createEncoder` (`shared/wire.js`) rounds and stringifies every part of the
   world (clouds, horses, train, …) again for each connection. With 16 players that's 16 times the same work.
9. **Fire growth resends the whole cloud list.** [S] A wood fire grows for 3 s, and each 0.1 m step resends the whole
   `clouds` array (up to 24 patches) to everyone. Send start and end sizes and let the client animate the growth. Then
   re-measure bandwidth with fire and 16 players (`npm run soak`), since the 1.2 KB limit predates Burning Habit.
10. **Don't send enemies nobody can see.** [L] Every snapshot carries every enemy's exact position (`server/views.js`), so
    anyone with the browser's developer tools has a wallhack. Low priority among colleagues, but it would also cut bytes.
11. **Clamp lag compensation to the real ping.** [S] The server trusts the client's view time up to 300 ms back
    (`server/lagcomp.js`), so a modified client could always claim the full 300 ms. Once ping is known (#2), clamp to it.
12. **Stop sending the dead `puff` event.** [S] The server still sends it to the other team on every light-up
    (`server/combos.js:48`); the client ignores it (`public/js/events.js:29`).
13. **Fewer copies per snapshot on the server.** [S] `snapshotFor` deep-copies `me.weapons` with
    `JSON.parse(JSON.stringify())` for every player on every tick, although the encoder only sends changes anyway.
14. **Fewer copies per snapshot on the phone.** [S] The decoder `structuredClone`s the whole world state 30 times a second
    (`createDecoder`), which causes garbage-collection stutter on phones. Clone only the parts that changed.
15. **Compact input messages.** [M] Each input is a JSON object with a nested keys object, about 150 bytes, 30 times a
    second. A bitfield cuts the upload about five times, which helps on weak phone uplinks.
16. **A more tolerant heartbeat.** [S] One missed 5 s ping gets a socket terminated (`server/net.js`), including a dozing
    phone that would have recovered. Allow two misses, together with #63, so a kill doesn't cost the round.
17. **Clearer reconnect feedback.** [S] Show "Reconnecting… (try 3)" while trying, and "You were away 12 s" once back,
    instead of the single "Connection lost" line.
18. **Warn before a server restart.** [S] There is no SIGINT/SIGTERM handling. On shutdown, tell everyone "Server restarting,
    back in a moment", save, and let phones rejoin on their own.
19. **HTTPS by default, with an easy trust step.** [M] The HTTPS mode exists (`server/https.js`, `npm run cert`) but is
    opt-in. HTTPS unlocks wake lock (#1) and makes full screen more reliable. Make it the default and print the
    one-time trust steps per phone type.
20. **A short address instead of an IP.** [M] Players type `http://192.168.x.y:3000` or scan the QR code. An mDNS name such
    as `highnoon.local` is easier to tell people.

## Game design (21–45)

21. **Built-in map rotation and auto-start.** [M] What I scripted by hand today: a playlist in the admin page, a random or
    fixed order, auto-start when N humans have joined, and a set number of rounds per map.
22. **Map vote at the end of a match.** [M] The fork has one (`vote.gd`, `hud_vote.gd`). Three choices, ten seconds.
23. **Team switching between rounds.** [M] Switching sides only works in the lobby (`server/membership.js` answers
    `not-in-lobby`). When someone leaves, a 4-v-2 lasts until the match ends. Allow a switch to the smaller side in buy
    time, or auto-balance at round start.
24. **Bots fill empty seats.** [S] Let the host set a team size, and add or remove bots as people come and go.
25. **Undo a purchase.** [S] A wrong buy can't be taken back (`server/economy.js`). Give a full refund within the same buy time.
26. **Drop a gun for a teammate.** [S] Long guns only fall when their owner dies (`server/drops.js`). Buying a rifle for a
    broke teammate is a classic teamwork moment.
27. **Hide enemy bear traps.** [S] Every trap is sent to and drawn for everyone (`trapsView`, `hazardview.js`), so enemies
    just walk round them. Show your own team's traps, and enemy traps only up close or while sneaking.
28. **A wind vane on the minimap.** [S] Fire spreads downwind, but only drifting smoke tells you which way that is.
29. **Bots hear.** [M] Bots react only to what they see or to whoever shot them (`server/bots.js` `spot`). Gunfire,
    footsteps and the hiss of a fuse could draw them, as in the fork's brain.
30. **Hard bots go for heads.** [S] Bots always aim at chest height (`aim`, +1.15 m), so they never score a headshot.
31. **Bot personalities from the fork.** [L] The fork has careful, sneaking, flanking and rushing bots (`persona.gd`,
    `tactics.gd`). Here only the smoking style differs between bots.
32. **Crouching.** [M] Sneaking only slows you down; it doesn't make you smaller. Crouching behind a crate is the cover
    play that's missing (event list #9).
33. **Kill cam.** [L] A 3 s replay from the killer's point of view explains every death, including the lag-compensated
    ones (event list #10; the fork has `killcam.gd`).
34. **Analog movement on phones.** [M] The thumbstick is turned into four keys (`movePlayer` reads f/b/l/r), so a phone
    player can't walk slowly or at an angle other than 45° (event list #3).
35. **Light aim assist for touch.** [M] Phones play against mice. A little slowdown over enemies, for touch players only.
36. **Optional tilt aiming on phones.** [M] There is no gyroscope support. Many mobile shooters offer it for fine aim.
37. **Direction arcs for shots and footsteps.** [S] For phone players without headphones (event list #4).
38. **A practice range.** [M] Targets and a 60-second checklist, so newcomers learn before the first match (event list #8).
39. **The hall of fame counts rounds played.** [S] A win goes to whoever is on the winning team at the end, even someone who
    joined for the last round (`server/leaderboard.js`). Credit wins by share of rounds played.
40. **Balance teams by skill.** [M] Use kills per death from the hall of fame (event list #7).
41. **A second mode.** [L] Only the dynamite objective exists. Team deathmatch or capture the flag (the fork has a flag mode)
    suits short sessions and newcomers.
42. **Round MVP on the big screen.** [S] Awards come only at the end of the match (`server/awards.js`). A short "Round MVP"
    card after each round keeps the room watching.
43. **Something for the dead to do.** [S] One map ping per round from the spectator view keeps dead players involved
    without giving too much away.
44. **More maps, and more different ones.** [L] Three of the four maps are the same 80 × 60 m; only the Creek is bigger. The
    fork has Gorge, Junction and Lode.
45. **Push-to-talk team voice.** [L] The fork has voice chat (`voice_chat.gd`). WebRTC within the LAN would do here.

## Graphics (46–62)

46. **Show burning players to everybody.** [S] The snapshot carries `burning` (`shared/wire.js`, bit 64), but nothing draws
    it. Only the burning player sees a text. Put flames and smoke on the cowboy.
47. **Simpler cowboys far away.** [M] Every cowboy is drawn in full detail at any distance (event list #17).
48. **Team colours readable at a distance.** [S] A team-coloured hat band and a faint rim light (event list #18).
49. **Let auto quality step back up.** [S] `quality.js` only ever steps down. One stutter during the first fire leaves a
    player on medium for the rest of the session. Step up again between rounds when there's headroom.
50. **Player shadows near the camera.** [M] The sun's shadow map is static (`autoUpdate = false`), so cowboys only get blob
    shadows. On high, a small shadow area around the camera would ground them.
51. **Impacts by material.** [S] Every bullet hole throws wood splinters, on sand, stone and metal too (`bulletHole` in
    `renderer.js`). The impact sound already depends on the material (`events.js`). Add dust on sand, sparks on metal
    and chips on stone.
52. **Instanced impact particles.** [S] Each splinter is a new mesh, so one shotgun blast makes 27 of them. One instanced
    mesh would draw them all in a single call.
53. **Cheaper fire on phones.** [S] Up to 16 fire patches are drawn in full detail. Use a lighter flame on low and medium
    and on phones.
54. **Dynamic resolution.** [M] Lower the render resolution a little during a heavy fight instead of dropping a whole
    preset (the fork has `dynres.gd`).
55. **More ways to fall.** [M] Every dead cowboy tips over the same way (`fall` in `renderer.js`). Fall by hit direction,
    or to the knees after a body shot (the fork has `gore_falls.gd`).
56. **A dusk round with lanterns.** [M] The light moods exist (morning, noon, sunset, dusk). Make dusk a gameplay variant:
    darker streets, lit windows, and muzzle flashes that give you away.
57. **The big screen follows the action.** [M] The camera only circles the map (`public/js/screen.js`). Cut to the latest
    kill, the planted dynamite or a duel.
58. **Colour-blind-safe teams and shape markers.** [S] Teams are told apart by colour alone (event list #20).
59. **Splashes in the Creek.** [S] Wading makes no splash, ripple or wake; only the slowdown tells you you're in water.
60. **More looks.** [M] Three hats and five scarf colours (`HATS = 3`). The fork has a wardrobe.
61. **Hit flinch.** [S] A cowboy who gets hit shows no reaction; only the hit marker says the shot landed. A short flinch
    on the model is clearer feedback for the shooter.
62. **Loading progress on join.** [S] There is no loading screen. On a slow phone the page sits blank while three.js, the
    art and the sounds load.

## Bugs (63–75)

63. **A short drop mid-round costs the whole round.** [M] A closed connection removes the player at once. On rejoin a new
    player is made with `alive: false` (`server/player.js`) and only spawned in the lobby or buy time
    (`server/membership.js` `addPlayer`). The cowboy vanishes in front of the enemy, and the player sits out the round
    even though they were alive. Keep the cowboy in place for about 15 s, and on rejoin hand back the same one with its
    position and health.
64. **Reloading the page wipes your habit and your bounty.** [S] What is kept for a rejoin (`removePlayer`) includes
    money, kills and guns, but not `habitN`, `wanted`, `streak` or `bountyBonus`. A Chain smoker or a Wanted man can
    reload to start clean.
65. **The lasso and duel challenges reach through Smoke Pot clouds.** [S] `lookedAt` (`server/aim.js`) checks walls only.
    Bots already can't see through smoke (`smoked` in `hazards.js`); the lasso should follow the same rule.
66. **On the Creek the big screen only shows the middle.** [S] The camera circles at a fixed 27 × 20 m
    (`screen.js` `frame`), which suits the 80 × 60 m maps. The Creek is 160 × 120 m, so most of its action is off screen.
    Size the circle to the map.
67. **Two cowboys on one spawn when a side has more than 8.** [S] Each map has 8 spawn points per side and the index wraps
    (`spawn`, `% list.length`). The host can move people until a side has 9 or more.
68. **The lobby keeps the last match's score.** [S] `stopMatch` and the return to the lobby leave `score` as it was. The
    admin state read 3:6 at round 0 today, so anything showing the score in the lobby shows the old one.
69. **Changing "rounds to win" mid-match can skip or repeat half-time.** [S] The admin may change it at any time
    (`setConfig`), and the side swap is tested against the current value (`rounds.js`, `s.round - 1 === roundsToWin - 1`).
    Lock it during a match, or move the half-time with it.
70. **A burning bottle held from round end into buy time loses its whiskey.** [S] Found in the last review.
71. **A held bottle can burst in the one tick after a showdown arms.** [S] Found in the last review.
72. **A heavy bot can drink plain whiskey in a showdown countdown** and be tipsy at the draw. [S] Found in the last review.
73. **Cigarette smoke already in the air jumps when the wind turns mid-round.** [S] Found in the last review.
74. **The browser check's combos stage leaves an input override set**, which can make later stages flaky. [S] Found in
    the last review.
75. **The wind test never calls `spotFor`**, the function that picks where fire jumps, so it doesn't prove that fire
    follows the wind. [S] Found in the last review.

## Other (76–100)

76. **Continuous integration on GitHub.** [S] There is no `.github` folder. Run `npm test` and the bot match on every
    pull request (event list #23).
77. **A changelog and a visible version.** [S] No `CHANGELOG.md`. Show the version in a corner of the join screen, which
    also helps #7.
78. **A real-device checklist.** [S] Today's Android drops show why it's needed (event list #2): screen timeout, battery
    saver, "stay connected to Wi-Fi without internet".
79. **Load the voice clips on demand.** [S] All 67 clips are fetched and decoded at once (`loadClips` in `audio.js`). That's
    roughly 30–40 MB of decoded audio in a phone's memory. Load the next two or three from the shuffle bag instead.
80. **Recorded gunshots.** [M] Shots are synthesized here. The fork uses CC0 recordings (The Free Firearm Sound Library),
    with a near and a far take for each gun.
81. **Announcer lines.** [S] "Dynamite planted", "Round to the Outlaws" and the like, in the same voice as the smoker. The
    fork has a recording tool for this (`make_announcer.py`).
82. **Check the voice's licence.** [S] The sayings come from Microsoft's Edge read-aloud service, and they already sit in
    a public repo. Confirm the terms allow that, or replace them with a human recording.
83. **Subtitles for the German lines.** [S] Show each saying with an English translation. Non-German colleagues get the
    joke, and the hard of hearing get the line.
84. **A text size setting.** [S] HUD text is fixed (event list #20).
85. **A German interface.** [M] The voice is German, the menus are English. A language setting would suit the audience.
86. **Sound on the big screen.** [S] It's silent (event list #19). Shots, the train and the announcer would fill the room.
87. **Split the biggest client files.** [M] `renderer.js` (633 dense lines), `viewmodel.js` (594) and `main.js` (479) are
    hard to change safely (event list #24).
88. **A faster browser check.** [M] The 33 stages run one after another and take minutes. Run independent stages in
    parallel pages.
89. **Screenshot comparison.** [M] `npm run shots -- --compare main` to see graphics changes at a glance (event list #25).
90. **Remove leftover folders.** [S] `.worktrees/` and `../shoot-smoking` are merged leftovers. The latter's
    `node_modules` is a link to the main folder's, so remove the link first.
91. **A top-down map viewer.** [M] Maps are written as code (`shared/creek.js` and others). A simple overhead view of boxes,
    spawns, sites and sight lines would make map work faster.
92. **Match recording.** [L] Save the snapshots of a match to a file. That gives replays, highlight reels for the big screen,
    and the base for a kill cam (#33).
93. **Kill heatmaps per map.** [M] Log where people die. The fork's `botlog.gd` does this kind of analysis for map balance.
94. **Type checks.** [M] Run `tsc --checkJs` over JSDoc types. In 9,500 dense lines, a misspelled field between server and
    client is easy to miss. The `smoking` flag that never reached clients was a missing field of this kind.
95. **Update the event-readiness list.** [S] Several of its open items are done by now: reconnect (#13), match presets
    (#26) and HTTPS mode (#30). An index of what's built and what's open would help the next session.
96. **A personal summary on the phone after a match.** [M] Your kills, deaths, best streak and longest shot. Today the end
    screen shows only the team result and the awards.
97. **Track accuracy.** [S] Only kills and headshots are counted. Shots fired against hits gives an honest "Sharpshooter"
    award and a stat people love.
98. **Phones report their errors.** [S] A `window.onerror` that posts to the server log. The phones' problems today were
    invisible from the laptop.
99. **Update the host checklist.** [S] Add today's phone lessons to `docs/host-checklist.md`: screen timeout off, battery
    saver off, and reload once after an update.
100. **Remember the settings.** [S] Rounds, round time, map and bots go back to the defaults on every server restart. Save
     them to `data/`.
