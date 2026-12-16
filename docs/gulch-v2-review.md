# Gulch V2: review of Dusty Gulch, and what was changed

Written on 2026-12-16 against `origin/main` (5d190ba). Part 1 is the review of the map as it was; part 2 (below it) is the rework and the numbers.

How the review was made: `npm run map:report -- gulch` and `--sketch`, `npm run art:tour` (ten first-person pictures, `test-output/tour/v1-*.png`), `npm run map:balance -- gulch 300` for 4 and 3 bots a side, and three throw-away scripts that sample the map on a 1 m grid (walking distances, lines of sight onto the plant spots, what the Gatlings can see) and watch bot rounds (where carriers die, when plants happen, who is run over). A tool change that stays: `map:balance` now also prints train passes, people run over, plants and defuses under a train, and the median round and plant time.

Fixed numbers that everything is measured against: walking 5.5 m/s, horse 10 m/s, plant 3 s, fuse 40 s, defuse 6 s (there is no defuse kit in this game), defuse reach 1.8 m, blast radius 15 m, round 120 s after the 12 s freeze.

# Part 1: the review

## What stands (the map as it was)

80 x 60 m, 164 boxes. Outlaws spawn north (z -27 to -24), Lawmen south (mirror), the rails run along z = 0 from rock (x -26) to rock (x 26) through the Bank hall (x -26 to -12, site A, plant ring r 5 at x -19), the Crossing (x -8 to 8, signal tower at x 0, z -6.5 to -4.5, lamp on top) and the Depot yard (x 12 to 26, site B, ring r 6 at x 19). Three lanes each side, Gatlings on the four blocks at (±11, 4, ±16.5). The train was 16 m long at 14 m/s, first pass 25 s after the round goes live, then every 30 s, lamp 8 s ahead, whistle 4 s ahead.

Walking (nav grid): spawn to Bank 35.5 m (6.4 s), to Depot 34.2 m (6.2 s), to the Crossing 26 m (4.7 s), Bank to Depot 38.0 m (6.9 s). A horse halves these. All rules in `test/map-rules.test.js` hold. Longest line 49.8 m, along the rails 51.2 m.

## a) Visual appearance

| # | Where | Problem | Why it matters |
|---|---|---|---|
| V1 | Bank (-19, -14) and Depot (19, 14) tour spots | The tour looks away from the site: yaw 0 faces north, the Bank is south of that spot. Both pictures show only the back of the lane wagon. | The art review never showed a site. Fixed in `tools/art-tour.js` (Bank yaw pi, Depot yaw 0). |
| V2 | Lane wagons (-22..-18, 0..2.2, -19..-17) and (18..22, 17..19), mid-lane wagons (-5..-1, -16..-14.2), (2..6, -12.5..-10.7) and the freight wagon (-2..2, -11..-8.5) | Wagons are 2.2 m plank slabs, the same rectangle as a house. At 4 m they fill the screen as a blank brown wall (`v1-bank.png`, `v1-depot.png`) and read as a building, not a cart. | Silhouette: the one prop that is meant to be recognised from afar has no wheels, no tongue, no tilt. |
| V3 | Outlaw gate (0, -24) looking south (`v1-street-north.png`) and the Lawmen's (`v1-south-gate.png`) | The mid lane is a funnel of three wagons that ends in a wall; the only thing that tells you where you are is the signal tower (8 m, lamp on top). | Good: one clear landmark (rule 25). Weak: nothing at eye height says "Bank this way, Depot that way" from the gate. |
| V4 | Bank hall, Depot yard | The lamp is only on the Crossing tower at (0, 8, ±5.5). The hall has a roof (3.5 m), so from inside the Bank the lamp is hidden; only the whistle warns. | Rule 28 asks for a sound **and** a sight. At the Bank only the sound works. |
| V5 | The rails (`v1-rails.png`, `v1-crossing.png`) | Reads very well: sleepers, ballast, steel, warm lanterns in the hall, the BANK sign through the door (`v1-saloon.png`). | Keep. The train is the weak part (below). |
| V6 | Train model (`public/js/frontier.js`) | Locomotive, coal car, one wagon: 16 m, about 30% of the 52 m of rails. A toy next to the buildings. | The thing the map is built around should be the biggest object in it. |
| V7 | Colour | North warm timber, south cool stone (rule 8) shows in every picture; the painted art (planks, brick, adobe, rock) reads well and tiles without seams on the large faces. The wagons are the one place the texture is stretched (V2). | Keep. |
| V8 | Roof (`v1-roof.png`, block at (-11, 4, -16.5)) | The Gatling roof looks over the Crossing and the lane; clear prompt, good height. The red roof is a flat slab with nothing to hide behind. | Fine: rule 22 says a roof is exposed. |

## b) Gameplay

Evidence below comes from 300 bot rounds, 4 a side (default seed), unless stated.

| # | Finding | Numbers |
|---|---|---|
| G1 | **The train shuts a lane for 1.1 s.** A point on the rails is blocked for length / speed = 16 / 14 = 1.14 s. A plant takes 3 s, a defuse 6 s. The whole pass from rock to rock is 4.9 s. | Plant hidden for 1 s of 3 s; defuse never. |
| G2 | **The first train comes after the round is decided.** Median round 20 s after it goes live, median plant at 9 s, first train at 25 s. 88% of rounds end by elimination. | 136 trains in 300 rounds; **1 of 107 plants** happened while a train was on the rails; nobody was run over. |
| G3 | **The rails are only an obstacle, not a tool.** The open band z -8..8 is 16 m wide and the rails a 2.2 m strip in it. Same-side rotation (Bank to Depot along either half) never meets the train; only crossing does. With a 1 s pass nobody ever has to wait or choose. | No decision exists: plant, cross or defuse at any time. |
| G4 | **Cross-rail fire is the real danger at the sites** and nothing answers it but a timed wall. A plantable spot (|z| > 1.4) in the ring is seen from on average 161 of 232 walkable cells on the opposite half at the Bank and 137 at the Depot (only a few cells behind the pump house are hidden). | The train would be the cover, if it were there long enough. |
| G5 | **The Bank is hard to plant, the Depot easy.** Plants: Bank 35, Depot 72 (4 a side); with 3 a side 52 / 69. Carrier deaths in 200 rounds: Bank side 141 (lane 42, hall north wing 90, south 9), Depot side 34. | The bots' guard slots also favoured the Bank (with four Lawmen: Bank, Depot, Crossing, **Bank**). Fixed in part 2, **but the split did not move**: the cause is somewhere in the layout of the hall and its approach, not in the guards (open in part 2). |
| G6 | **Timings are right for a 3 s plant and a 6 s defuse**, the map is fair by construction (equal walks), rotation is 38 m (6.9 s) so a read can still arrive in time, and the 15 m blast clears the other site (the Bank's ring is 38 m from the Depot's). | OK. |
| G7 | **Gatlings** each see 69 to 74 of 659 walkable cells (11%) and 6 to 10 ring cells of one site. They dominate the Crossing and a lane, never a site. | OK (rule 22). Not a problem; do not touch. |
| G8 | **Bots on the rails.** A bot due to be run over steps to z = ±2.3, otherwise it ignores the train: it does not wait for it, hide behind it or time a plant. Three bots in 120 rounds were run over after being slid onto the strip by a landing on a head. | Fine for the old train; with a long one the waiting needs checking. |
| G9 | **Win rate** 45% Outlaws with 4 bots, 41% with 3 (seed 12345); over four seeds 43% and 44%. | Slightly Lawmen-favoured, within the guard-slot effect of G5. |

## What the rework has to do

1. Make the train long and slow enough that a plant fits behind it (3 s plus reaction), that a defuse almost does but not quite, and that two passes come inside one fuse.
2. Make the first train arrive while the Outlaws are at the sites (median plant 9 s), with the lamp red while they are still walking.
3. Make the pass sweep: it must reach one site before the other, so which site is cut first is information, and it must alternate fairly.
4. Give the Bank a second warning sight (V4), repair V1, V6, and the guard rotation (G5).
5. Keep the guidelines' lines of sight (the train is not part of the walls), keep 45 to 55% for both teams.

---

# Part 2: the rework

## What changed

| Area | Change |
|---|---|
| The train | 16 m at 14 m/s becomes **44 m at 9 m/s** (`shared/map.js` `train.length`, `train.speed`); the model has a locomotive, coal car, three cars, a flatcar of crates and a red caboose, built to the map's length (`public/js/frontier.js`). A pass now runs rock to rock: it starts when the head leaves the rock and ends when the tail is back in the other. `server/train.js` takes speed and length from the map. |
| The timetable | First train **10 s** after the round goes live (was 25), then every **34 s** (was 30), lamp **7 s** ahead (was 8), whistle 4 s ahead. The first train of a round runs **east on odd rounds, west on even ones** (it used to depend on how many passes the last round happened to see). |
| Warnings | A lamp of its own at each site (the Bank hall's east wall, on top of the Depot's two water tanks) besides the Crossing tower. Everybody gets a banner with the direction ("Train from the west"), not only people near the rails. The tip text in the guide is correct again (it still said "north alley, 3 seconds"). |
| Looks | Wagons have four wheels (`decor.js`, eye only); the art tour looks at the Bank and the Depot again. |
| Bots | The Lawmen's guard posts rotate by round, so with four men the second guard is not always at the Bank. Bots already keep off the rails from the whistle until the tail has gone; that code is unchanged and still right for a long train (see Open). |
| Tools and tests | `map:report` prints the train table below, `map:balance` prints train passes, people run over, and plants and defuses under a train; new tests pin the numbers (`test/map-rules.test.js`, `test/train.test.js`, `test/bots.test.js`, `test/decor.test.js`); the browser stage waits for the long train to leave. |
| Rules | `docs/map-design-guidelines.md` rule 12 now says how long a train has to be and rule 28 puts a lamp at every objective. |

Layout: **no wall moved.** The review found the layout fair by construction and the sight lines inside the rules; the problem was the train. The lamps and wheels are decoration with no collision.

## The numbers

Fixed: walking 5.5 m/s, plant 3 s, fuse 40 s, defuse 6 s (no kit), blast radius 15 m, rails 52 m from rock to rock (x -26 to 26), Bank hall x -26 to -12 (plant ring at x -19), Crossing x -8 to 8, Depot yard x 12 to 26 (ring at x 19). `npm run map:report -- gulch` prints this table.

| | Before | After |
|---|---|---|
| Train length | 16 m | **44 m** |
| Speed | 14 m/s | **9 m/s** |
| A point on the rails is shut for (length / speed) | 1.1 s | **4.9 s** |
| Rock to rock (head out to tail in) | 4.9 s | 10.7 s |
| Lamp red until a lane is clear (Bank / Crossing / Depot, train from the west) | 10.6 / 12.0 / 13.4 s | 12.7 / 14.8 / 16.9 s |
| Whistle | 4 s ahead | 4 s ahead (and the direction) |
| First train after the round goes live | 25 s | **10 s** (lamp red at 3 s) |
| Every | 30 s | **34 s** (4 passes in 120 s) |
| Head must be this far away for a dash across the 2.2 m rails | 7.1 m | 4.6 m |
| Plant / fuse / defuse | 3 / 40 / 6 s | unchanged |

Seconds after the head leaves the rock (train from the west; from the east Bank and Depot swap):

| Lane | Head arrives | Tail leaves (shut for 4.9 s) | In round time, first train | Second train (from the east) |
|---|---|---|---|---|
| Bank (x -19) | 0.8 s | 5.7 s | 10.8 to 15.7 s | 49.0 to 53.9 s |
| Crossing (x 0) | 2.9 s | 7.8 s | 12.9 to 17.8 s | 46.9 to 51.8 s |
| Depot (x 19) | 5.0 s | 9.9 s | 15.0 to 19.9 s | 44.8 to 49.7 s |

Why these values (each is also a test in `test/map-rules.test.js`):

- **4.9 s is plant time plus 1.9 s** (the planter needs about 1.5 s to react to a lamp or a shot), so a plant started as the head arrives is hidden for all of its 3 s from anybody on the other side of the rails.
- **4.9 s is defuse time minus 1.1 s**: a defuse started behind the head is hidden for 4.9 of its 6 s and the last 1.1 s is out in the open. It nearly fits, so it costs something (a smoke, a teammate on the other side, a gamble); a train that hid a whole defuse would make the retake free.
- **First train at 10 s, lamp at 3 s**: the walk to a site is 6.2 to 6.6 s (horse 3.5 s) and the median bot plant is at 9 to 10 s. The lamp is red while the Outlaws walk; the head arrives right after them. Before, the first train came at 25 s, after 88% of rounds were over.
- **34 s with a 10.7 s pass**: the rails are free of the train for 23 s of every 34. A second train always comes inside a 40 s fuse (34 < 40).
- **The sweep:** the train needs 4.2 s to get from the Bank to the Depot, so whichever site it reaches first is shut first and re-opens first. Lamp and banner say which.

## The decisions it creates

A dynamite planted as the head arrives is down at 13.8 s (first site reached) or 18.0 s (second site reached) and blows at 53.8 or 58.0 s. The second train comes from the other side, so the site that was shut first by the first train is shut **last** by the second.

| Plant at | When | Second train shuts it | Last defuse start | Waiting for the clear leaves | Starting behind the head leaves |
|---|---|---|---|---|---|
| The site the first train reaches first (Bank if it comes from the west) | 13.8 s | 49.0 to 53.9 s | 47.8 s | **-0.1 s: too late** | -1.2 s: head not yet there |
| The site it reaches second (Depot) | 18.0 s | 44.8 to 49.7 s | 52.0 s | **8.3 s: enough** | 7.2 s of room |

So (the same numbers, from the other side's chair):

1. **Outlaws: plant at the early or the late site?** The early site is shut first (hidden plant at 10.8 s) but the retake is tight: the Lawmen must be defusing by 47.8 s, before the second train even arrives, so they cannot wait for it. The late site is shut 4 s later (more of the first fight is out in the open) but the second train hits it early (44.8 s) and the Lawmen can defuse hidden or after it.
2. **Plant now, or wait for the head?** The Outlaws reach the sites at about 6.4 s; the lamp has been red since 3 s; the head comes at 10.8 s (early site). Planting at 6.4 s means 4 s of cross-rail fire from Lawmen who arrive at the same time; waiting means standing next to a 44 m wall that is about to arrive.
3. **Lawmen: cross before the train, or hold your side?** The bomb is on the Outlaws' half (z < 0); to defuse you must be within 1.8 m, so you have to cross. After the lamp, crossing is a dash in front of the head (it must be 4.6 m away) or a wait of up to 16.9 s (Depot, lamp to clear). Cross early and you are alone on their side; wait and you may be late.
4. **Defuse into the pass:** at the early site the second train arrives at the end of the fuse, so the defuse must be under way before it; at the late site starting at the head (44.8 s) is hidden for 4.9 of the 6 s.
5. **Cut the opposing rotation:** while the train is at the Crossing (2.9 to 7.8 s), the north and south halves of the 52 m of rails cannot cross, only the ends can: whoever is on the wrong side when the head passes is cut off for up to 5 s. Rotation along your own half is never cut, crossing is.
6. **Run over:** anybody on the rails (|z| < 1.4) when the head arrives dies. A dash in front of the head needs it 4.6 m away. Bots stay off the rails from the whistle to the tail.

## Fairness (`npm run map:balance -- gulch 300 <bots a side>`, default seed 12345; the Bank figures are from before part 3, which fixes them)

| | Outlaws | Lawmen | Plants A / B | Median round | Median plant |
|---|---|---|---|---|---|
| Before, 4 a side | 45% | 55% | 35 / 72 | 20 s | 9 s |
| Before, 3 a side | 41% | 59% | 52 / 69 | n/a | n/a |
| **After, 4 a side** | **45%** | 55% | 38 / 100 | 21 s | 10 s |
| **After, 3 a side** | **48%** | 52% | 47 / 84 | 21 s | 9 s |

Over six seeds of 300 rounds each (1800 rounds a size): **4 a side 45.8%** (seeds 53, 47, 45, 43, 43, 44), **3 a side 48.2%** (45, 50, 53, 49, 43, 49); the old train over four seeds: 43.0% and 44.3%. One 300-round run has a spread of about plus or minus 3 points, so single seeds below 45 are noise.

The train is used now: with 4 a side, **50 of 138 plants (36%) happened with a train on the rails** (1 of 107 before), 319 trains ran in 300 rounds (136 before), and 6 bots were run over (0 before; the three I traced were bots slid onto the strip by landing on another player's head, not bots walking into it). Bots hardly defuse under a train (3 of 51).

Tried and dropped (all over six seeds, 3 and 4 a side): first train at 7 s: Outlaws 42.5% and 42.5%, too hard on the attackers; at 13 s: 48.7% and 44.7%, no better than 10 s; interval 40 s: 44.3% and 49.3%; 50 m at 10 m/s: 46.0% and 48.3%. A 4 m north door for the Bank (like the Depot's gate) moved the Bank's share of plants from 28% to 30% and made a 59 m line of sight (rule 13 allows 52), so the door stays.

## Open

- **The Bank got only 28% of the plants.** Found and fixed in part 3.
- Bots wait at the rail edge when a train is due; they do not hide behind it, time a plant to it or use it to cut a rotation. People will.
- The numbers are tuned against bots. Ten rounds with people (rule 4 of the checklist) will tell if 4.9 s is right.

---

# Part 3: why the Bank was avoided, and the fix

Asked by the user: find the real cause (data, not guesses), try their idea of a Bank on the far side of the train with an overlook, and make both sites playable. `npm run map:sites -- gulch 300 4 [seed]` prints everything below (new tool, `tools/site-report.js`).

## Step 1: the cause

300 bot rounds, 4 a side, seed 12345, the map as it was after part 2:

| Per site, per round the Outlaws plan for it | Bank | Depot |
|---|---|---|
| Rounds planned (the choice is a fair coin: 144 / 156, odd and even rounds 74 / 76 and 70 / 80) | 144 | 156 |
| Carrier reaches the ring alive | **50 (35%)**, at 7.9 s | **123 (79%)**, at 8.2 s |
| Carrier starts a plant | 48 (33%) | 119 (76%) |
| The dynamite goes down in it | 38 (26%) | 100 (64%) |
| Carrier killed on the way / before the ring | 126 / **116** | 93 / 68 |
| Where he dies (4 m cells, x then z) | x -12 to -8, z -4 to 0 (29), x -4 to 0, z -12 to -8 (20), x -8 to -4, z -8 to -4 (17) | x 12 to 16, z -4 to 0 (28), x 12 to 16, z -8 to -4 (17), x 8 to 12, z -8 to -4 (10) |
| Who kills him, from where | Lawmen at x -4 to 0, z **8 to 16** (27 + 22): the south mid lane, 15 to 20 m away | no cluster (11, 8, 8) |
| With | rifle 79, Evans 36, Buffalo 15 | rifle 75, Evans 19, Buffalo 8 |
| Plant spot used | (-19, -3): 31 of 38 | (16, -2): 83 of 100 |
| Outlaws won rounds that went there | 40% | 49% |

- **Not the choice:** it is 50/50, the plan is a coin from the game's random numbers.
- **Not the travel time:** the carrier is in the ring at 7.9 s against 8.2 s; the walk from the spawn centres is 35.5 m against 34.2 m (6.4 s against 6.2 s) for both teams.
- **Not the guards:** four Lawmen on three posts gave the Bank two guards, rotating the extra guard changed the plants from 34 / 97 to 38 / 100 (Bank / Depot). Posts: one man at the Bank, one at the Depot, one in the Crossing (the Crossing man wanders z -3 to 15, so he stands in the south mid lane).
- **Not the Gatlings:** bots never man one (`server/bots.js` has no Gatling code), so they cannot explain bot deaths. For people each Gatling sees 69 to 74 of 659 walkable cells and 6 to 10 ring cells; they dominate the Crossing, not a site.
- **Not the plant spots:** all are reachable, none is inside a box or in a Gatling line; both sites use one or two spots.
- **The cause is the route.** The nav search (`tools/map-analysis.js`) sends three of the four Outlaw spawn rows through the **mid lane, the Crossing and the hall's east arch** (waypoints (-7, -6), (-10, -5), (-11, -2), (-18, -2): 35.2, 39.1 and 41.9 m), and only the westmost row through the lane and the north door (35.7 m). The intended attacker entrance, the north door, is a 2 m gap, 9 m behind a wagon; the arch is the contested opening. The arch was **5 m wide** (z -2.5 to 2.5, the hall's east wall had a gap only on the rails). Every carrier queues in the Crossing and then in a 5 m hole, in sight of the Crossing guard 15 to 20 m away in the south mid lane: 116 of 126 carrier deaths happen before the ring, most of them at the Crossing's west end and the foot of the mid lane. The Depot has no wall on that side, the carriers spread out and the same guard needs 68 deaths to stop them.

Rule 6 (equal walks) held all along and hid this: it measures the path from the spawn centre to the ring, not the width of the places the path squeezes through.

## Step 2: the variants (six seeds of 300 rounds, 3 and 4 a side)

| Variant | Outlaws, 3 a side | Outlaws, 4 a side | Bank share of plants | Plants under a train | Defuses under a train |
|---|---|---|---|---|---|
| Part 2 (arch 5 m) | 48.2% | 45.8% | 33% / 29% | 41% / 43% | 11 of 270 / 10 of 291 |
| **A: east wall open except 1.5 m piers (11 m)** | 49.3% | 50.0% | 45% / 43% | 41% / 49% | 24 of 309 / 10 of 339 |
| **C: arch 8 m (piers 3 m), chosen** | 47.2% | 51.0% | **45% / 42%** | 42% / 49% | 24 of 319 / 18 of 361 |
| B: the Bank's ring moved to the far side of the rails, plant spot there, 9 s defuse at the Bank | 48.3% | 47.3% | 33% / 27% | 30% / 35% | 22 of 278 / 20 of 268 |
| B2: B and C together | 41.3% | 48.7% | 25% / 23% | 33% / 35% | 25 of 280 / 21 of 272 |
| L: the west lane's wagon and crate removed so the way to the north door is straight | n/a | n/a | not run | | rejected: no shorter route from the spawn centre (still 35.5 m) and a 59 m line of sight (the rule allows 52) |

(Each cell: 3 a side / 4 a side where two numbers are given. Seeds 1 to 6; the chosen map's single seeds: 3 a side 42, 45, 46, 48, 50, 52; 4 a side 47, 48, 52, 52, 52, 55.)

**Chosen: C, the Bank's arch on the Crossing is 8 m wide** (`e: [[-4, 0]]` in `shared/map.js`; the hall's east wall keeps 3 m of wall each side of it). On the default seed, 300 rounds: Outlaws **47%** (4 a side) and **48%** (3 a side); plants Bank 72 / Depot 94 (4 a side), 75 / 91 (3 a side), so **the Bank gets 43% and 45%**; the carrier reaches the Bank ring alive in 64% of its plans (35% before; the Depot 71%); the Bank's plants happen under a train in 44 of 72. `npm test`, the map rules (openings 3 and 3, longest line 49.8 m, equal walks 34.6 and 34.2 m) and the browser check pass. Why C and not A: the numbers are the same (45 and 43 against 45 and 42), C keeps a hall with walls and a doorway you can stand next to (rule 7: the Bank is the indoor site), A is a roof on four posts. The lamps in the Bank moved from the east wall to the vault's east face because the wall they hung on is gone.

**Why not B, the user's idea.** Two findings:

1. *Geometry.* To see a head over a 3 m train from a platform 6 m from the rails into a spot 3 m beyond them, the eye must be about 8.2 m up (a platform of about 6.6 m, higher than every roof on the map except the signal tower, which is 8 m). Nothing lower, a balcony or a Gatling roof included, sees over the train: it blocks the line at its far edge. The Bank hall has a roof at 3.5 m, so an overlook cannot see into it either: the idea needs an unroofed Bank and a 6.6 m tower, which is a new map, not a move.
2. *Bots.* Moving the ring to the far side did nothing for the share of plants (33 / 27%, the same as the arch problem it was meant to replace) and a 9 s defuse at the Bank as the Outlaws' reason to come (a plant there is worth more) did not raise the Bank's share either (the win rate stayed 48.3 / 47.3%). Combined with the wide arch the Bank is worse, 25 / 23% (B2). Bots ignore height (they have no roof, tower or Gatling logic), so the overlook itself is not measured at all: only the routes, and the routes say the far side is further, not harder to see. B2 also leaves the Bank with two openings (rule 4 needs three). If the user still wants the Bank as the defenders' tower, it needs people to try it; the cheapest first step is a 6.6 m tower with crate steps at the hall's south-east corner on top of this map, behind a flag.

**What this does for the train.** Unchanged: 4.9 s, the same timetable. With the Bank reachable, plants under a train are 42 / 49% and the retake table of part 2 now applies to both sites in practice (before, almost every plant was at the Depot).

## Rules and tests

- Guidelines: rule 16 now says an opening on the shortest way to a site must not be a funnel; rule 6 is not enough on its own.
- `test/map-rules.test.js`: the Bank's Crossing side is open over at least 8 m.
- New tool: `npm run map:sites`; `plannedSite` is exported from `server/bots.js` for it.
- The smoke bot clients (`tools/bot-client.js`) now wait on their side of the rails while the lamp is red; with a train 10 s into the round they were run over and the smoke match flaked. The arsenal browser stage parks the warm-up train for the same reason (a thrower stands on the rails at x -20).
