# Event readiness: 30 improvements, in order

**Instruction (2026-12-14):** "After the checks are done continue implementing in your proposed order until we run
into usage limit."

**Rules:** test first; one commit per item; tick the box here in the same commit. Work on branch `mobile`
(worktree `.worktrees/mobile`). Pushed and merged to `main` with approval: v6, then the mobile version with the
items ticked on 2026-12-14. Later work stays local until the user says so.

## Before this list
- [x] v6: full browser check, perf, screenshots; pushed, pull request #1, `main` fast-forwarded to it
- [x] Mobile controls built

## 1. Before the event
- [x] 22 Browser check silent by default (mute audio, stub the speech voice, `--sound`), `--only <stage>`, stable waits
- [x] 1 Run the emulated-phone stages, look at the screenshots, fix
- [x] 21 ESLint (`no-undef`, `no-redeclare`, `no-unused-vars`) as part of `npm test`
- [x] 11 Snapshots from ~3.8 KB to under 1 KB (integers, short keys, only changes, `perMessageDeflate`); test fails above 1.2 KB
- [x] 12 Even server ticks: coarse wait, then precise; `npm run perf` p99 update gap at most 40 ms (was 50-64)
- [x] 15 `tools/soak.js`: 16 bot clients over WebSockets, 10 minutes; bandwidth, tick spacing, memory
- [x] 16 Quality presets Low/Medium/High, automatic step-down from measured frame time, FPS cap
- [x] 6 Balance teams by device (`touch` on join, phones split evenly, mark them on the scoreboard)
- [x] 27 `/check` page: 3D, frame rate, ping, sound button, green/red verdict
- [x] 28 `docs/host-checklist.md`, one printable page
- [ ] 2 Real-device checklist in the README (the test itself needs people with an iPhone and an Android)

## 2. Then
- [ ] 4 Footsteps and shots shown as arcs round the crosshair (on by default for touch)
- [ ] 3 Analog joystick: `move: [x, z]` in the input message and shared physics
- [ ] 13 Reconnect on its own for 10 s with the saved token; interpolation delay follows jitter
- [ ] 14 Admin page shows each player's ping and frame rate
- [ ] 7 "Balance by skill" (kill/death, this match or hall of fame; 1-2-2-1)
- [ ] 8 Practice range: targets, a 60-second checklist, standing bots
- [ ] 23 GitHub Action (`npm test`, smoke) and `CONTRIBUTING.md`
- [ ] 26 Match presets (quick, standard, long) with expected duration
- [ ] 29 Server version on join, page reloads on mismatch; `CHANGELOG.md`
- [ ] 17 Coarse cowboys beyond 25 m
- [ ] 18 Team-coloured hat band and rim light at a distance
- [ ] 24 Split `main.js` (events, view, ambient sounds) and `renderer.js`

## 3. Later
- [ ] 5 Free-look button, button layout editor, vibration
- [ ] 9 Crouching
- [ ] 10 Kill cam
- [ ] 19 Sound on the big screen
- [ ] 20 Shape-based team markers, subtitles, text size
- [ ] 25 `npm run shots -- --compare main`
- [ ] 30 HTTPS mode (first find out whether tilt and wake lock then work on real phones)

## Notes
- 12: at the socket, 99 % of updates arrive within 36.5 ms (old loop: 62 ms), 16 players. `npm run perf` reads 38-44 ms, which includes the browser's own frame timing, so its 40 ms target is met only in some runs. The waiting out costs about 25 % of one core instead of 18 %.
- 15: ten minutes, 16 players: 99 % of updates within 39 ms in every minute, 0.4 Mbit/s in all, server at about 35 % of one core, memory 107 MB rising to 186 MB in the first five minutes and then flat.
