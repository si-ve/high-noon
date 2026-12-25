# High Noon

A Counter-Strike-1.6-style team shooter in a western town, for team events. One laptop runs the game server; everyone else joins in the browser over the Wi-Fi. Nothing to install for players.

- Two teams: **Outlaws** vs **Lawmen**, 3D first-person, four low-poly maps: the town "Dusty Gulch", the diggings "Devil's Mine", the large "Nugget Creek" and the small mission town "San Perdido".
- Outlaws try to blow up one of the dynamite sites (in town: the Bank or the Depot, both on the railway), Lawmen try to stop them. CS-style money and buy menu, up to 16 players.
- Western extras: showdowns, duels, wanted posters, whiskey, powder kegs, fanning the hammer, a lasso, horses to ride, a steam train and Gatling guns. Bots fill empty seats, and a big screen shows the match to the room.

## Host quick start

For the day itself there is a one-page [host checklist](docs/host-checklist.md).

1. Install [Node.js](https://nodejs.org) 20 or newer (24 is tested).
2. Start the server from this folder. The first start (and the first after an update that changed the libraries) downloads them, so it needs internet; eslint, TypeScript and Playwright, which only the tests use, come with it.
   - **Windows:** double-click `start-server.bat`.
   - **Mac:** double-click `start-server.command`.
   - **Linux:** run `./start-server.sh` in a terminal.
3. The console prints the join addresses. Most devices also find the game at the short address `http://highnoon.local:3000` (the numbers always work; some guest networks and older Androids do not know such names). For example:

   ```
   High Noon server running. Players join at:
     http://192.168.178.21:3000
   Admin: http://localhost:3000/admin
   Big screen: http://localhost:3000/screen
   ```

**Mac and Linux notes**

- If the folder was copied there (USB stick, zip) rather than cloned with git, the scripts may not be allowed to run yet: `chmod +x start-server.sh start-server.command` once.
- If macOS refuses to open `start-server.command` because it is from an unidentified developer, allow it under System Settings → Privacy & Security.
- Allow incoming connections when macOS asks. On Linux with a firewall, open the port, e.g. `sudo ufw allow 3000/tcp`.

## How players join

Everyone on the **same Wi-Fi** opens the printed address (e.g. `http://192.168.178.21:3000`) in Chrome, Edge or Firefox on a laptop, types a name, picks a hat and a bandana colour and clicks **Ride in**. A mouse is strongly recommended. Phones and tablets can play too: scan the QR code on the big screen (see Playing on a phone).

## Playing on a phone

**Getting in, step by step**

1. Join the **same Wi-Fi** as the host (not a guest network, see Troubleshooting the Wi-Fi).
2. Scan the **QR code** on the big screen or the admin page with the camera, or type the printed address (e.g. `http://192.168.178.21:3000`) into the browser: Chrome on Android, Safari on iPhone.
3. Type a name, pick a hat and a bandana colour and tap **Ride in**. Turn the phone **sideways**; it only plays that way.
4. On an iPhone, now add the game to the home screen for full screen (next section).

Not sure the phone is up to it? Open the address with `/check` behind it first.

### Full screen

- **Android (Chrome):** nothing to do. The game goes full screen when you ride in.
- **iPhone (Safari):** Safari cannot hide its bars on its own, and they take a quarter of the height. A page opened from the home screen has none:
  1. Open the game address in **Safari** (that is what Share needs).
  2. Tap the **Share** button (the square with the arrow up).
  3. Scroll down the list and tap **Add to Home Screen**, then **Add**.
  4. Close Safari and start the game from the new **High Noon icon** on the home screen. Ride in as usual.
- The icon remembers the host's address. If the host's address changes (another Wi-Fi, another laptop, a new `https://` certificate), the old icon no longer finds the game: add it again, and add it on the Wi-Fi you actually play on.
- The join screen shows this tip by itself on an iPhone that is still inside Safari.

**Controls**

Hold the phone **sideways**. The layout follows what PUBG Mobile players know:

| Where | Action |
|---|---|
| Left thumb | joystick, in any direction and as fast as you push: a light push walks without a sound, a full push runs, dragging far up and letting go keeps running until you touch it again |
| Swipe anywhere else | look around |
| (nothing) | the gun fires by itself while the crosshair is on an enemy you can see |
| 🔥 (big, right; a second one on the left) | shoot yourself, and throw; drag it to follow a target while shooting |
| 🎯 | sights on / off |
| ⤒ ⤓ ↻ | jump, crouch (on / off), reload |
| 🤝 | give your long gun to the teammate you look at, or throw it down |
| 💥 (revolver) | fan the hammer |
| The button with a word (PLANT, DEFUSE, RIDE, TAKE, MAN, ...) | what E does; hold it to plant or defuse |
| Bottom bar | tap a weapon to switch |
| 🛒 🚬 ➰ 🥃 | shop, smoke, lasso, whiskey |
| ☰ | scores, guide and settings (look speed, button size, aim assist, firing by itself); tap it again to close them |
| ⚔ 🕊 | duel (warm-up), free camera (when dead; the joystick flies) |

- **Firing by itself** helps because the thumb that aims cannot press the trigger as well. It never turns your view, does not see through smoke or walls, holds back where your gun would mostly miss and while nobody can hurt you after standing up again (a shot ends that), and leaves throwing, the knife, the Gatling, duels and showdowns to you. Settings switches it off.
- **Aim assist** goes along with an enemy near the crosshair: while your thumb is moving, the view takes over part of their movement, and the rest is up to you. While the thumb rests it never turns, it does not look for enemies, and it ends at walls, at smoke and in the dark. Settings has three levels: off, mid (40 % of their movement) and high (50 %). It is measured to be fair to the mice in the match: see `npm run fairness` below.
- **Is my device up to it?** Open the address with `/check` behind it (also linked on the join screen): it measures 3D, the frame rate and the way to the host, and plays a shot so you hear whether sound works.
- **Fair teams:** the players on phones are spread evenly over both teams (and marked 📱 on the scoreboard), unless they pick a side themselves.
- **Full screen:** see above. Android does it by itself, an iPhone needs Share → Add to Home Screen.
- **Screen lock:** the game asks the phone to stay awake (over plain HTTP with a silent video, since browsers allow the proper way only over HTTPS; not every phone honours it). If it locked anyway, unlock it: the game reconnects by itself. A phone that says nothing for 30 seconds counts as asleep (💤 on the scoreboard): nobody can shoot it, a bot may take its place, and it is back when somebody looks at it.
- No tilt aiming: browsers only allow it over HTTPS (see below).

## HTTPS (optional)

Browsers keep some things for secure pages (tilt, microphone, offline storage, WebGPU). The game does not use any of them yet; HTTPS is the step before that.

1. `npm run cert` makes a certificate for this machine's addresses in `data/tls/`. It needs OpenSSL (on Windows it comes with Git).
2. Start the server again. The join addresses now begin with `https://`; an address typed without it is sent on. Admin and big screen stay at `http://localhost:…`.

- **Every device shows a warning once**, because nobody vouches for a home-made certificate (Chrome: Advanced → Proceed). Try your phones before the event, iPhones above all.
- Run `npm run cert` again when the host's address changes. To go back to plain HTTP, delete `data/tls/`.
- A certificate from a public authority can be used instead: put it there as `cert.pem` and `key.pem`. The printed addresses still show the IP address, not your domain.
- Players' saved settings belong to the `http://` address and start fresh under `https://`.

## Controls

| Input | Action |
|---|---|
| WASD | move |
| Mouse | aim (click the game once to capture the mouse) |
| Left click | fire / throw |
| Space | jump |
| Shift (hold) | sneak: slow, no footstep sound |
| F | crouch (again or a jump: stand up): slow and silent, a smaller target, and you can hide behind low cover |
| E | hold: plant / defuse the dynamite (stand still); tap: swap for a gun on the ground, man or leave a Gatling, get on or off a horse |
| C (hold, or tap to keep) | aim down the sights (any gun); a tap keeps them up until the next tap, handy on a trackpad |
| Right mouse | aim down the sights (hold); with the revolver: fan the hammer |
| X | throw your lasso |
| G | give your long gun to the teammate you look at, or throw it down; warm-up: challenge the player you look at to a duel |
| Mouse wheel | switch weapon |
| R | reload |
| 1–4 | weapon slots (1 long gun, 2 sidearm, 3 knife, 4 throwable or trap) |
| Q | drink your whiskey |
| B | the store (freeze time and warm-up): press the number of a shelf, then of the thing on it, or click it; 0 goes back or closes. Choose something you just bought again to undo it: you get the full price back |
| Z | smoke a cigarette; again: flick it (see Western features) |
| F | fly around while dead |
| H | guide card with the western features |
| Tab (hold) | scoreboard |
| M | switch team: in the lobby, and in buy time if the other side is two people short or has a bot to swap with |
| F8 | switch the HUD style (western / minimal) |
| F9 | show or hide the frame rate (top right) |
| P | host the evening from inside the game (only in the browser on the server's own machine) |
| 1–6 | on the ballot after a match: vote for a game and a map |
| O or Esc | settings: mouse sensitivity, effects and music volume, announcer, English subtitles for the German smoker, graphics (Auto, High, Medium or Low), a frame rate limit, glow and film colours (off unless you want it; costs speed), frame rate, HUD style, and your own keys (Esc also releases the mouse) |

Dead players spectate their teammates until the next round; click to switch the watched player, or press F to fly. First-time players get short tips on screen, once per browser.

**Warm-up:** while the lobby waits for the host, everyone can move, shoot and take any gun for free. Whoever is shot is back at once, somewhere random in town (teammates still cannot hurt each other). None of it counts.

**Dropped out?** The page reconnects by itself. During a match your cowboy stays where he was for 15 seconds, marked "reconnecting…" on the scoreboard; come back in time and you play on. He can be shot meanwhile, and he drops the dynamite if he carries it. Later than that you still get your team, money and score back (and your smoking habit and your bounty), and ride again next round.

**Loading:** the join button counts up while the files arrive; the browser keeps them, so the next visit is quick. When the host stops the server, the page says so and waits for it to come back.

**Slow connection?** The scoreboard shows everybody's ping, and a note appears when yours stays above 250 ms.

**Kill cam:** a moment after you die you see your last two seconds through the eyes of whoever got you. A click ends it. It can be turned off in the settings, and it is off when the host does not let dead players fly around.

## Admin page (host only)

Open `http://localhost:3000/admin` **on the host machine**. Other devices get an error. From there you can:

- start, stop, pause and resume the match,
- pick a match length (**Quick**, **Standard**, **Long**) or set rounds to win, round time, buy time and the dynamite fuse,
- choose whether dead players may fly around (turn it off if people in one room call out what they see),
- choose the game: **Dynamite** (rounds), **Team Deathmatch** (the side with the kills first, you stand up again) or **Gun Game** (every kill gives you the next gun of the ladder),
- choose whether every fourth round is dark (lanterns and muzzle flashes are what gives people away then),
- choose whether the piñata comes down in Team Deathmatch and Gun Game,
- choose the map (lobby only): **Dusty Gulch**, **Devil's Mine**, **Nugget Creek** (large, for many) or **San Perdido** (small, for four to eight),
- scan the QR code of the join address with a phone,
- add and remove bots and set how good they are (easy, normal, hard),
- shuffle the teams, even them out by how well people play (**Balance teams**, from the kills and deaths of this match or the hall of fame) or move a single player to the other team (lobby only),
- let the evening run by itself: start when enough people are there (10 seconds' warning), fill each side with bots up to a number, even out the sides before each match, and change the map after each match, in order, at random or **by vote** (three maps on the result screen, one vote per person), from the maps you tick, each with its own rounds to win. The players can vote on the game as well. **Game night** switches all of it on with one click, **Let everybody vote now** asks in the warm-up,
- see all players with their ping and how smoothly the game runs on their device (frames per second and the worst moment), and kick someone,
- see the all-time list and reset it.

**Playing yourself?** In the game, on the server's own machine, **P** opens a small host menu: start or stop, pause, next map, vote, even out the teams, game night. No need to leave for the admin page.

The settings are remembered in `data/settings.json` for the next start. **Somebody keeps dropping out?** `data/connections.log` has a line for every join, drop (with the reason and the last ping) and error a player's browser reported, for every match (when, where, which game, how many people) and for how smoothly each device ran. It holds player names and stays on the host.

## Big screen (host only)

Open `http://localhost:3000/screen` on the host machine and put it on a projector. It circles over the town with names, score, timer and kill feed, and cuts to kills, to the planted dynamite and to duels; in the lobby it shows the join address (also as a QR code) and the hall of fame, and after a match the awards. It never shows who carries the dynamite, but it does show where everyone is, so let it face the audience, not the players. Click the page once to turn its sound on (browsers insist on that click).

## Bots

**Add bot** on the admin page puts a computer player on the smaller team (their names end in "bot"). They walk, shoot what they see, buy guns they can afford (and sometimes a lasso or something to throw), cannot see through smoke, hear shots, steps and hissing dynamite and go and look, sometimes crouch to shoot, walk out of fire, fetch horses for long ways, go round by different routes, plant and defuse. A person joining a full game takes a bot's place, bots hold their fire in the warm-up, and they carry the dynamite only if no person can. The hard ones aim for the head at close range. Each has a character, shown on the admin page: rusher, careful, flanker, sneak or gunhand.

## Rules

### Half-time

- In a match of four or more rounds to win, the sides swap after the round before the halfway point (after round 7 when it is first to 8). Everybody changes team, the scores and losing streaks go with the people, and the money and guns are reset. Short matches have no half-time.

### The dynamite

- At the start of each round one random Outlaw carries the dynamite bundle. Only the Outlaws know who.
- The carrier stands still inside a **red ring** and holds **E** for 3 s to plant it. Dusty Gulch has two: the **Bank** (indoors, west) and the **Depot** (outdoors, east); the carrier chooses. The railway runs straight through both rings, but nobody can plant on the rails themselves. Both teams are told where it was planted, and the minimap shows it.
- A planted bundle blows after **40 s**. A Lawman stands next to it and holds **E** for 6 s to defuse it.
- **Explosion:** the Outlaws win the round, and everybody within 15 m of the bundle gets hurt or killed, both teams. **Defused:** the Lawmen win.
- If the carrier dies, the bundle drops and another Outlaw picks it up by walking over it.
- If the carrier does not touch mouse or keyboard for 15 s (walked off, other window), the bundle goes to another Outlaw.
- If the Lawmen are all shot while it is planted, it still blows up before the next round starts, so run.
- Planting and defusing each pay $300.

### Western features

- **Showdown:** when a round comes down to one against one (both teams started with at least two), the bell tolls, nobody can shoot for 3 s, then **DRAW!** Surviving it for the win pays $500 extra. The two see each other on the minimap.
- **Wanted:** three kills without dying put a star over your head for everyone to see. Whoever gets you collects $600.
- **Whiskey:** $300, hold one. **Q** drinks it (1.5 s, no shooting): +50 health, then your view sways for 4 s.
- **Powder kegs:** the red barrels. One hit or a nearby explosion blows them up: radius 5 m, up to 80 damage to **both** teams. Back next round.
- **Fanning:** right-click with the revolver empties the cylinder very fast and very wild.
- **Accuracy:** running and jumping spread your shots; standing or sneaking is accurate. The crosshair shows it. Aiming down the sights (C) halves the spread of most guns. Every shot kicks the view up; it settles back unless you pull down yourself.
- **Loose guns:** a dead player's long gun stays on the ground with its rounds. Walk over it to take it if you carry none; **E** swaps. It is gone with the next round.
- **Planks:** fences and hitching rails only halve a bullet's damage.
- **Lasso:** $400, one throw. **X** catches an enemy within 12 m and drags them towards you for 0.8 s; they cannot shoot.
- **Duel (warm-up only):** look at another player and press **G**; when they press G back, both are placed face to face with revolver and knife. Shoot after **DRAW!** — either mouse button before that loses, and there is no shopping during a duel.
- **Gatling guns (Dusty Gulch):** four, on the roofs of the blocks beside the middle lane (General Store, Sheriff, Stables, Blacksmith); crate steps in the side lanes lead up. **E** mans it: 40 rounds, then 4 s of cooling.
- **Steam train (town only, Gulch V2):** a 44 m train (locomotive, coal car, three cars, a flatcar of crates and a red caboose) at 9 m/s, rock to rock along the rails through the Bank, the Crossing and the Depot. It runs on a timetable tied to the round: the first time **10 s** after the round goes live, then every **34 s**, alternately west to east and east to west (the first one of a round runs east on odd rounds and west on even ones). The signal lamps (the Crossing tower, the Bank hall, the water tanks of the Depot) turn red 7 s ahead, the whistle sounds 4 s ahead and the banner says which way it runs. It stops bullets, runs over whoever stands on the rails, and **shuts any point of the rails for 4.9 s**: long enough to plant behind it (3 s), not long enough to defuse (6 s). It sweeps: coming from the west it shuts the Bank first, then the Crossing, then the Depot. The numbers and why they were chosen: [docs/gulch-v2-review.md](docs/gulch-v2-review.md).
- **Horses:** saddled and waiting near both camps. **E** mounts: much faster, a higher jump, and you sit higher. E again gets off and leaves the horse where it stands. A saddle is no shooting rest, a gallop into an enemy does 40 damage, and a horse stops bullets like a crate. A doorway too low for a rider puts you back on your feet; planting and defusing are done on foot. A new round puts the horses back.
- **Cigarette (Burning Habit):** **Z** lights one: 0.8 s with the gun lowered, and your cowboy says "Erstma ene roochen", takes a deep drag and says one of 55 things only a smoker would (ten others when he is nearly dead; English subtitles can be turned off in the settings) (your team hears it, the enemy sees the smoke). It burns 10 s with a steadier hand, and after 3 s the next shot is a **Dead Calm** shot: dead on, and harder once you are hooked. **Z** again flicks the butt. A hit of 20 or more knocks it out of your mouth. Next to a horse, the horse gets it; in water it fizzles.
  - **The habit:** the first two are free, then each costs **5, 10, then 15 health** (it can kill you; an enemy who hurt you in the last 5 s gets that kill) and steadies more. Without one your hands shake (Smoker, Hooked, Chain smoker), the hooked cough loudly, and a chain smoker may drop hot ash. 20 s without one is one step down; a new round is two. The 🚬 button shows the price.
  - **Fire:** fire lights what burns. Wood catches and spreads by itself, mostly with the wind (the arrow on the minimap), at most 24 patches; burnt wood stays charred for the round. People catch fire for 4 s (5 every 0.5 s) and set the wood they run over alight. A keg near a flame hisses 3 s and blows. Fire hurts everyone, your team too; water and a **Smoke Pot** put it out, and nothing catches in buy time.
  - **Whiskey and fire:** smoking, the whiskey key makes a **burning bottle**: throw it (fire) within 3 s or it bursts in your hand. Tipsy, lighting up breathes fire: 25 and alight to whoever is in front within 3 m, and one time in three you catch fire too. Lighting up also burns through a lasso and shortens the fuse of the dynamite in your hand.
  - **Bots smoke too:** every other bot is a heavy smoker (lights up whenever it is not fighting and fights with burning bottles), the others are careful (only the free ones, and a Smoke Pot onto fire nearby).
- **Nugget Creek:** twice as long and twice as wide as the town, two forts with a Gatling each, a creek you can wade (slowly) or cross on three bridges, and the claim to fight for on the island.
- **San Perdido:** the small map (56 × 60 m): a mission town with the Church (indoors) and the Market (outdoors) as sites, the Plaza with its bell tower between them, and a flat roof in each half that you climb over crates from the middle lane. No train, no Gatling, one horse a side.
- **The Almighty Piñata (Team Deathmatch and Gun Game):** it comes down on neutral ground after about a minute, with a mark on the minimap. Only the **knife** breaks it, in three to five strokes. Whoever strikes last is **MEGA** for 30 s: 200 armor, five times the damage, light feet and, in Team Deathmatch, the best guns. Then they blow up (enemies within 9 m, no point lost), and so they do if somebody shoots them before. The next one comes 90 to 150 s later.
- **Hearing:** shots and steps come from their side, bullets whizz past, wood, sand and stone sound different, an announcer calls the big moments, and when you are badly hurt your heart pounds.

### Match end

After each round the **hand of the round** is named. Awards go to the Sharpshooter (share of shots that hit, from 15 shots on), Deadeye (headshots), Demolition expert (plants and defuses), Gunslinger (kills), Boot Hill regular (deaths) and Powder monkey (keg kills). A win counts by the share of the rounds you were there for. Wins, kills, deaths and headshots of all matches are kept by name in `data/leaderboard.json` on the host.

### Rounds and money

- Round flow: lobby → host starts → **freeze (12 s, buy)** → **live (2 min)** → round end (5 s) → … First team to **8 round wins** takes the match (configurable in the admin page), then everyone returns to the lobby.
- A round ends when a team is eliminated, or with the explosion or the defuse. If time runs out before the dynamite is planted, the **Lawmen** win. Once it is planted, killing all Outlaws is not enough: the Lawmen still have to defuse.
- Money: start $800, max $16000. Round win +$3250. Round loss +$1400, rising by $500 per loss in a row (max $3400). Kill reward depends on the weapon used (below).
- Survivors keep their weapons into the next round. If you die, you lose everything you bought.
- Players who join mid-round watch until the next freeze time.

| Weapon | Slot | Price | Damage | Notes | Kill reward |
|---|---|---|---|---|---|
| Cavalry Carbine | 1 | $1500 | 34 | 10 rounds; as true from the saddle as on foot | $300 |
| Double-Barrel Shotgun | 1 | $1800 | 14 × 9 pellets | close range, 2 shots; weaker beyond 10 m | $900 |
| Lever-Action Rifle | 1 | $2700 | 50 | accurate, long range, scope | $300 |
| Evans Repeater | 1 | $3100 | 25 | 28 rounds, fired fast, slow to load | $300 |
| Buffalo Rifle | 1 | $4500 | 110 | single shot, only good through the scope | $150 |
| Revolver | 2 | free | 30 | 6 rounds, starter weapon, fans | $300 |
| Sawed-Off | 2 | $600 | 13 × 8 pellets | arm's length only | $600 |
| Walker .44 | 2 | $700 | 40 | a head shot kills | $300 |
| Hunting Bow | 2 | $800 | 55 | silent: no flash, no tracer | $600 |
| Twin Colts | 2 | $1000 | 26 | 12 rounds, fast and loose | $300 |
| Bowie Knife | 3 | free | 55 | melee | $1500 |
| Dynamite | 4 | $300 | up to 100 | thrown, explodes after 2.5 s, 6 m radius | $300 |
| Smoke Pot | 4 | $300 | – | a cloud nobody sees through, 12 s | – |
| Bear Trap | 4 | $350 | 20 | holds an enemy fast for 2.5 s; enemies see it only from 4 m (8 m sneaking) | $300 |
| Fire Bottle | 4 | $500 | 10 per 0.5 s | burns friend and foe for 6 s | $300 |
| Whiskey | – | $300 | heals 50 | drink with Q | – |
| Lasso | – | $400 | – | one throw, drags an enemy to you | – |

Headshots do double damage (the Walker two and a half times). No friendly fire, except from powder kegs, the big explosion and the fire bottle. You carry one long gun, one sidearm and one thing from slot 4; a paid sidearm replaces the free revolver.

With something to throw in your hand, a dotted line shows where it flies and a ring how far it reaches; with the bear trap, the ring shows where it will be set.

## Troubleshooting the Wi-Fi

- **A laptop or phone stutters:** with graphics on **Auto** it lowers itself after a few seconds. To force it, press **O** (phone: ☰, Settings) and choose **Low**, or limit the frame rate to 30.
- **Windows Firewall:** when Node.js asks for network access on first start, allow it for **Private networks**. If you missed the prompt, allow "Node.js JavaScript Runtime" for Private networks in Windows Defender Firewall settings.
- Set the Wi-Fi network profile on the host laptop to **Private** (Settings → Network → your Wi-Fi → Network profile type).
- **Guest Wi-Fi** networks often isolate devices from each other, so players cannot reach the host. Use the normal company network or turn on the host laptop's mobile hotspot.
- Everybody must be on the same network as the host.
- Running a start script while a server is running asks what to do: Enter restarts it, S + Enter stops it (no answer restarts it after 5 s). `start-server.bat stop` (or `./start-server.sh stop`) stops it without asking. A match in progress is lost either way. If another program holds port 3000: on Windows `set PORT=3001` then `npm start`, on Mac and Linux `PORT=3001 ./start-server.sh`, and use the new port in the addresses.

## Development

There is no build step. The server puts each page's script into one small file when it starts and after every change (`server/bundle.js`); names stay readable. To debug the separate files instead, start it with the environment variable `SEPARATE_FILES=1`.

- `npm test`: a lint for names that do not exist, are declared twice or are left unused (cached, so repeats are quick), a type check (TypeScript reads the plain JavaScript; `tsconfig.json` for the server, `tsconfig.browser.json` for the browser, nothing is compiled), then the unit and integration tests; the few that start real processes run last, one at a time.
- `npm run test:changed`: only what your changes can affect. It looks at the files that differ from where the branch left `main` (plus new files), picks the unit tests that import them, the smoke match for server or shared code, and the browser stages that exercise them, and prints that plan first. A file no rule knows runs everything. `-- --wip` looks only at what is not committed yet, `-- --since <commit>` at another starting point, `-- --dry-run` prints the plan without running it. The rules are in `tools/test-rules.js`.
- `npm run test:all`: everything: `npm test`, then the smoke match, then the browser check. Run it before pushing.
- `npm run smoke`: headless 6-bot full match against a real server.
- `npm run map:report -- gulch`: how a map measures against the guidelines in `docs/map-design-guidelines.md` (path lengths, ways into the sites, longest lines of sight). `npm run map:balance -- gulch 300` plays that many rounds of bots against bots and prints the win rate and where the dynamite goes; a fair map stays between 35 % and 65 % for each side.
- `http://localhost:3000/maps` (host only, also linked on the admin page): every map from above. Click a point to see what is in sight from there; the violet squares are where people died in matches on this machine (`data/deaths.jsonl`, without names). `npm run map:balance -- gulch 100 4 --deaths` adds the deaths of 100 rounds of bots.
- `npm run vectors` (and `/vectors` in Claude Code): the numbers behind the nine areas in `docs/vectors.md` in which the game keeps improving.
- `npm run looks` (and `/graphics-review` in Claude Code): what floats, does not sit or goes through something, measured on every model and map. `npm run closeups` takes pictures of every model from six sides, `npm run art:tour -- --map mission --look "0,2.5,-2.3"` of a spot on a map. Findings are in `docs/graphics-review.md`.
- `npm run shots -- --compare main`: the same tour through every map with this version and another one, side by side in `test-output/compare/index.html`, the biggest change first. A picture in which nothing changed differs by up to 0.1 %.
- `npm run balance` (add `-- --trials 1000`): a shooting range that fires the guns at standing targets and complains if one gun makes another pointless. Run it after changing a weapon.
- `npm run fairness` (add `-- --trials 2000`): duels between a thumb on the glass and an equally good hand on a mouse, in the real game with the real help for phones. It complains if the phone does better than the mouse, if the help is not worth having, and if somebody can win without aiming. Run it after changing that help, a weapon or the way people move. The rules and the last results are in `docs/superpowers/specs/2026-12-25-follow-aim-design.md`.
- `npm run soak -- 10`: 16 players over real connections for ten minutes; prints bandwidth, the spacing of updates, processor and memory use a minute at a time.
- `npm run perf` (add `-- low` or `-- high` to pick the graphics chip): frame times and the arrival of server updates with 16 players. Run it before and after changing the graphics.
- `npm run check:browser`: real Chromium pages play through the features, the big screen included; screenshots land in `test-output/` (needs `npx playwright install chromium` once). It is silent; add `-- --sound` to hear it, or `-- --only western,hosting` to run single stages (with the stages they need). On Windows it draws with the graphics chip, which is several times faster; `-- --software` draws in software instead. On the graphics chip the stages are shared out over three runs side by side (`-- --jobs 1`: one after the other); a stage that fails there is tried once more by itself, and the last line says so.

### Art from image generators

The game draws everything in the browser; pictures are an optional extra on top (surface textures, a mountain horizon, metal and wood for the guns), kept under 3 MB all together. Friends with an image generator can help: see [art/CONTRIBUTING.md](art/CONTRIBUTING.md) for how, [art/STATUS.md](art/STATUS.md) for what is still open and [art/PROMPTS.md](art/PROMPTS.md) for the prompts. `art/specs.js` is the one list they all come from.

`npm run art` takes the pictures in `art/incoming/` (or `-- --from <folder>`, `-- --source "ChatGPT"` records the generator), crops and scales them, flattens the light, makes tiles repeat, cuts out the green, shrinks them to the budget and writes WebP files and `manifest.json` to `public/art/`, plus a contact sheet in `test-output/art-sheet.png` to look at. `npm run art:docs` rewrites the prompt pack and the status board. AI-made pictures are probably not protected by copyright, and the repository is public, so anyone may reuse them.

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
- [ ] Bots can be added, play, and be removed.
- [ ] The big screen runs on the projector.
- [ ] Sound plays.
- [ ] Movement and aiming feel smooth.

## Music

"Wild West Music" by Umplix, released into the public domain (CC0): <https://opengameart.org/node/134201>. See `public/music/CREDITS.md`. It plays on the join screen, in the lobby, during buy time and at round end, and is served by your own server, so no internet is needed.

## Known limitations

Lag compensation reaches back 0.3 s at most, decorations (porches, cacti, horses) can be walked through (rideable horses stop bullets, not people), phones play landscape only and without tilt aiming, somebody with a doctored browser could see enemies through walls (every position is sent to everybody).
