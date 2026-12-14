# High Noon

A Counter-Strike-1.6-style team shooter in a western town, for team events. One laptop runs the game server; everyone else joins in the browser over the Wi-Fi. Nothing to install for players.

- Two teams: **Outlaws** vs **Lawmen**, 3D first-person, low-poly town "Dusty Gulch".
- Outlaws try to blow up the middle of town with dynamite, Lawmen try to stop them. CS-style money and buy menu, up to 16 players.

## Host quick start

1. Install [Node.js](https://nodejs.org) 20 or newer (24 is tested).
2. In this folder, double-click `start-server.bat`, or run `npm install && npm start`.
3. The console prints the join addresses, for example:

   ```
   High Noon server running. Players join at:
     http://192.168.178.21:3000
   Admin: http://localhost:3000/admin
   ```

## How players join

Everyone on the **same Wi-Fi** opens the printed address (e.g. `http://192.168.178.21:3000`) in Chrome, Edge or Firefox on a laptop, types a name and clicks **Ride in**. A mouse is strongly recommended. Phones and tablets are not supported.

## Controls

| Input | Action |
|---|---|
| WASD | move |
| Mouse | aim (click the game once to capture the mouse) |
| Left click | fire / throw |
| Space | jump |
| Shift (hold) | sneak: slow, no footstep sound |
| E (hold) | plant / defuse the dynamite (stand still) |
| Right mouse (hold) | zoom with the rifle |
| Mouse wheel | switch weapon |
| R | reload |
| 1–4 | weapon slots (1 rifle/shotgun, 2 revolver, 3 knife, 4 dynamite) |
| B | buy menu (freeze time only), then 1–3 to buy, 0 to close |
| Tab (hold) | scoreboard |
| M | switch team (lobby only, if teams stay balanced) |
| O or Esc | settings: mouse sensitivity, effects and music volume (Esc also releases the mouse) |

Dead players spectate their teammates until the next round; click to switch the watched player.

## Admin page (host only)

Open `http://localhost:3000/admin` **on the host machine**. Other devices get an error. From there you can:

- start or stop the match,
- set rounds to win, round time, buy time and the dynamite fuse,
- shuffle the teams or move a single player to the other team (lobby only),
- see all players and kick someone.

## Rules

### The dynamite

- At the start of each round one random Outlaw carries the dynamite bundle. Only the Outlaws know who.
- The carrier stands still inside the **red ring** in the middle of town and holds **E** for 3 s to plant it.
- A planted bundle blows after **40 s**. A Lawman stands next to it and holds **E** for 6 s to defuse it.
- **Explosion:** the Outlaws win the round, and everybody near the middle gets hurt or killed, both teams. **Defused:** the Lawmen win.
- If the carrier dies, the bundle drops and another Outlaw picks it up by walking over it.
- If the carrier does not touch mouse or keyboard for 15 s (walked off, other window), the bundle goes to another Outlaw.
- If the Lawmen are all shot while it is planted, it still blows up before the next round starts, so run.
- Planting and defusing each pay $300.

### Rounds and money

- Round flow: lobby → host starts → **freeze (12 s, buy)** → **live (2 min)** → round end (5 s) → … First team to **8 round wins** takes the match (configurable in the admin page), then everyone returns to the lobby.
- A round ends when a team is eliminated, or with the explosion or the defuse. If time runs out before the dynamite is planted, the **Lawmen** win. Once it is planted, killing all Outlaws is not enough: the Lawmen still have to defuse.
- Money: start $800, max $16000. Round win +$3250. Round loss +$1400, rising by $500 per loss in a row (max $3400). Kill reward depends on the weapon used (below).
- Survivors keep their weapons into the next round. If you die, you lose everything you bought.
- Players who join mid-round watch until the next freeze time.

| Weapon | Slot | Price | Damage | Notes | Kill reward |
|---|---|---|---|---|---|
| Revolver | 2 | free | 30 | 6 rounds, starter weapon | $300 |
| Bowie Knife | 3 | free | 55 | melee | $1500 |
| Lever-Action Rifle | 1 | $2700 | 45 | accurate, long range | $300 |
| Double-Barrel Shotgun | 1 | $1800 | 14 × 9 pellets | close range, 2 shots | $900 |
| Dynamite | 4 | $300 | up to 100 | thrown, explodes after 2.5 s, 6 m radius | $300 |

Headshots do double damage. No friendly fire.

## Troubleshooting the Wi-Fi

- **Windows Firewall:** when Node.js asks for network access on first start, allow it for **Private networks**. If you missed the prompt, allow "Node.js JavaScript Runtime" for Private networks in Windows Defender Firewall settings.
- Set the Wi-Fi network profile on the host laptop to **Private** (Settings → Network → your Wi-Fi → Network profile type).
- **Guest Wi-Fi** networks often isolate devices from each other, so players cannot reach the host. Use the normal company network or turn on the host laptop's mobile hotspot.
- Everybody must be on the same network as the host.
- Double-clicking `start-server.bat` while a server is running asks what to do: Enter restarts it, S + Enter stops it (no answer restarts it after 5 s). `start-server.bat stop` stops it without asking. A match in progress is lost either way. If another program holds port 3000: `set PORT=3001` then `npm start`, and use the new port in the addresses.

## Development

- `npm test`: unit and integration tests.
- `npm run smoke`: headless 6-bot full match against a real server.
- `npm run check:browser`: two real Chromium pages join, buy, move and shoot; screenshots land in `test-output/` (needs `npx playwright install chromium` once).

## Playtest checklist (do this with 2+ real devices)

- [ ] Two or more devices join via the printed address.
- [ ] Teams are balanced automatically.
- [ ] Host starts the match from the admin page.
- [ ] Buy menu opens in freeze time and purchases work.
- [ ] Shots hit and kill, kill feed and money update.
- [ ] Dead players spectate.
- [ ] The round ends and the next one starts.
- [ ] An Outlaw can plant the dynamite, a Lawman can defuse it, and it explodes if nobody does.
- [ ] Menu music plays and is silent during the fight.
- [ ] The match ends and everyone returns to the lobby.
- [ ] Kicking a player works.
- [ ] Sound plays.
- [ ] Movement and aiming feel smooth.

## Music

"Wild West Music" by Umplix, released into the public domain (CC0): <https://opengameart.org/node/134201>. See `public/music/CREDITS.md`. It plays on the join screen, in the lobby, during buy time and at round end, and is served by your own server, so no internet is needed.

## Known limitations

No lag compensation (fine on a LAN), no bots, one map, no crouching, decorations (porches, cacti, horses) can be walked through, no mobile controls.
