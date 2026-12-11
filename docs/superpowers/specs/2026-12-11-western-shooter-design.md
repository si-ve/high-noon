# Western Shooter (CS-like) – MVP Design

## Intent
A simple, Counter-Strike-1.6-style team shooter for a team event. One person runs the server on a laptop in the Wi-Fi; everyone else joins by opening a URL in their browser. Western setting. Fun and low-friction over realism.

## Goals
- 2 teams (Outlaws vs Lawmen), 10–16 players, round-based elimination (no bomb).
- CS-style economy + buy menu during a freeze phase.
- Join with zero install: `http://<server-ip>:3000`.
- Server-authoritative game; runs on an ordinary laptop.

## Non-goals (post-MVP)
Bots, multiple maps, objective/dynamite-plant mode, accounts, persistence, anti-cheat, voice chat, mobile controls, internet play.

## Anti-goals
Needing installs/accounts; complex setup (one `npm start`); the engine/tooling becoming the project.

## Constraints
LAN only. Node 24 available. No external art/audio assets: world built from boxes in code, sounds synthesized with WebAudio. UI in English.

## Approaches considered
1. **Node.js + `ws` WebSocket server (authoritative), Three.js browser client, no build step (chosen).** Server serves static files and runs 30 Hz simulation; clients send inputs, receive snapshots, interpolate. Simple, one process, easy to automate-test with headless clients.
2. Node + Colyseus framework: gives rooms/state sync, but adds abstraction and a learning curve for a single-room game.
3. Peer-to-peer WebRTC: contradicts "game runs on the server", NAT/host complexity.

Chosen: 1. (Decided by me as the how; you asked for browser + 3D + server-hosted.)

## Design
**Stack:** Node server (`express`-free: built-in `http` + `ws`), client ES modules with Three.js served locally (vendored via npm, no CDN, so it works offline on Wi-Fi without internet).

**Simulation (server, 30 Hz tick):** players (position, yaw/pitch, hp, team, money, weapons), simple AABB collision against map boxes with gravity/jump, hitscan weapons with spread, projectile-free dynamite (fuse timer, radius damage), knife melee. Hit detection on server only (no lag compensation in MVP; LAN latency is low).

**Client:** pointer-lock mouselook, WASD, jump, crouch-less. Client sends input commands (with sequence number); local prediction of own movement with reconciliation to server state; other players interpolated ~100 ms. HUD: health, money, ammo, timer, round score, kill feed, crosshair. Buy menu (B or auto on freeze). Spectate teammates when dead. Scoreboard (Tab).

**Weapons (MVP):** Revolver (free, 6 rounds), Lever-action rifle (accurate, mid-price), Double-barrel shotgun (close range, slow reload), Dynamite (grenade-like, cheap), Bowie knife (melee, always carried). Exact stats are the builder's call, tuned for playability.

**Economy:** start $800; kill reward by weapon; round win/loss bonus with loss-streak bonus; cap $16000; items lost on death; survivors keep weapons across rounds.

**Round flow:** Lobby → host starts → [Freeze 10–15 s (buy) → Live (≈2 min) → Round end 5 s] × N (first to 8 wins, configurable) → match end, back to lobby. Team wins by eliminating the other team or by time-out rule (defenders/Lawmen win on timeout). Teams switch nothing mid-match; late joiners spawn next round.

**Map:** one symmetric western town: main street, saloon, bank, stables, water tower, crates/barrels as cover; two spawn zones at opposite ends. Built from box definitions in a data file shared by client (render) and server (collision).

**Lobby/admin:** enter name → auto-balanced team (can swap if balance allows). `/admin` page (only reachable from localhost on the server machine) to start/restart match, kick players, set rounds-to-win. Server prints LAN URL(s) on start.

**Sound:** WebAudio-synthesized shots, reload, hit, footsteps, round start.

**Testing:** unit tests for economy, round state machine, collision, damage; headless bot-client script that connects N WebSocket clients to smoke-test a full match.

## Left to the builder
Weapon numbers, map layout details, visual palette, HUD styling, tick/network tuning, file structure.

## MVP definition of done
`npm install && npm start` on the laptop; 2+ browsers on other devices join via the printed URL; host starts; teams play multiple rounds with buying, shooting, dying, spectating, scoring; match ends and returns to lobby; smoke test passes.
