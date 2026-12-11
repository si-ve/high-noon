# High Noon

A Counter-Strike-1.6-style team shooter in a western town, for team events. One laptop runs the game server; everyone else joins in the browser over the Wi-Fi. Nothing to install for players.

- Two teams: **Outlaws** vs **Lawmen**, 3D first-person, low-poly town "Dusty Gulch".
- Elimination rounds (no bomb), CS-style money and buy menu, up to 16 players.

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
| R | reload |
| 1–4 | weapon slots (1 rifle/shotgun, 2 revolver, 3 knife, 4 dynamite) |
| B | buy menu (freeze time only), then 1–3 to buy, 0 to close |
| Tab (hold) | scoreboard |
| M | switch team (lobby only, if teams stay balanced) |
| Esc | release the mouse |

Dead players spectate their teammates until the next round; click to switch the watched player.

## Admin page (host only)

Open `http://localhost:3000/admin` **on the host machine**. Other devices get an error. From there you can start or stop the match, set the number of rounds to win, see all players and kick someone.

## Rules

- Round flow: lobby → host starts → **freeze (12 s, buy)** → **live (2 min)** → round end (5 s) → … First team to **8 round wins** takes the match (configurable in the admin page), then everyone returns to the lobby.
- A round ends when a whole team is eliminated. If time runs out, the **Lawmen** win.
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
- If port 3000 is busy: `set PORT=3001` then `npm start`, and use the new port in the addresses.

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
- [ ] The match ends and everyone returns to the lobby.
- [ ] Kicking a player works.
- [ ] Sound plays.
- [ ] Movement and aiming feel smooth.

## Known limitations / ideas after the MVP

No lag compensation (fine on a LAN), no bots, one map, no objective mode (plant dynamite at the bank), no mobile controls.
