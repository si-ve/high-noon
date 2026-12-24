# High Noon – host checklist

## The day before (20 minutes, needs internet once)

- [ ] [Node.js](https://nodejs.org) 20 or newer is installed on the host laptop.
- [ ] Start the server once (`start-server.bat`, `start-server.command` or `./start-server.sh`), so that it downloads what it needs. When the system asks, **allow network access** (Windows: Private networks).
- [ ] Join from one other laptop **and** one phone over the Wi-Fi you will use. Guest networks often block this; if so, use the laptop's own hotspot.
- [ ] Play one short match (admin page → **Quick**, **Add bot** a few times, **Start match**).

## In the room

- [ ] Host laptop on its **charger**, and set to never sleep while plugged in.
- [ ] Wi-Fi profile **Private**. Close video calls, downloads, cloud sync.
- [ ] Projector or TV shows `http://localhost:3000/screen`, facing the audience and not the players. It shows everybody's position.
- [ ] Spare mice. Players without one are at a disadvantage.
- [ ] Sound: players use headphones, or the room gets loud.

## 15 minutes before

- [ ] Start the server. Open `http://localhost:3000/admin` (only works on the host laptop).
- [ ] Guests scan the QR code on the big screen or on the admin page, or type the address the server printed. `http://highnoon.local:3000` is easier to say out loud and works on most devices; the numbers work on all.
- [ ] Unsure about a device? Open the address with `/check` behind it: it says whether it is ready.
- [ ] Phones are held sideways. iPhone: Share → Add to Home Screen gives full screen. That icon keeps the laptop's address, so add it on the Wi-Fi you play on.
- [ ] Every phone, once (most drops come from these): screen timeout **10 minutes or more**, battery saver **off**, and when Android says the Wi-Fi has no internet, tap **stay connected** (and "don't ask again").
- [ ] After an update of the game: everybody loads the page again once. A page that is still open does it by itself when it reconnects.
- [ ] Everybody rides in and tries the warm-up: **B** (phone: 🛒) gives free guns, **H** (phone: ☰, Guide) explains. Phones: the gun fires by itself once the crosshair is on an enemy.

## Running the evening

**The easy way:** click **Game night** on the admin page. When enough people are there a vote comes up (which game, which map), bots fill the sides, and the next match follows by itself. If you play on the host laptop, **P** in the game opens the same things: start, pause, next map, vote.

**By hand (admin page):**

1. Pick the game (**Dynamite**, **Team Deathmatch**, **Gun Game**), the map and the length (**Quick**, **Standard**, **Long**). San Perdido is for four to eight people, Nugget Creek for many.
2. **Shuffle teams** if old hands sit together, or **Balance teams** once a match has shown who is good. Add bots until the teams are full enough.
3. **Start match**. **Pause** for the pizza. **Stop match** goes back to the warm-up.
4. After the match the big screen shows the awards; start the next one when the room is ready.

## When something goes wrong

| Problem | What to do |
|---|---|
| Nobody can reach the address | Same Wi-Fi? Firewall allowed? Guest network? Try the laptop's hotspot. |
| One device cannot | Open `/check` on it. Try another browser. |
| It stutters for one player | The FPS column on the admin page shows whose device struggles. There: Settings (**O**, phone: ☰): Graphics **Low**, frame rate limit 30. Charger in. |
| It stutters for everybody | Host on charger? Close programs on the host. Move closer to the router. |
| A phone drops out again and again | Screen timeout, battery saver, and the "no internet" question of Android (see above). Then mobile data off, and closer to the router. `data/connections.log` says when and why each connection ended. |
| Somebody cannot tell the sides apart, or cannot read the text | Settings: **Team colours** orange and blue, **Text size** large. Without headphones: **Show where shots and footsteps come from** (on by default on phones). |
| Somebody is marked 💤 | Their phone is dark or in another app. They look at the game and are back; until then nobody can shoot them. |
| A player dropped out | They open the address again with the same browser and keep team, money and score. |
| The server window was closed | Start it again; players reload. A running match is lost. |
| Port 3000 is taken | By an old High Noon server: the start script offers to restart it. By another program: see *Troubleshooting* in the README. |

## Afterwards

- [ ] Stop the server (`start-server.bat stop` or `./start-server.sh stop`).
- [ ] The all-time list is kept in `data/leaderboard.json`, and what was played in `data/connections.log` (`npm run vectors` sums it up).
