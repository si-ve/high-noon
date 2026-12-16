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
| G5 | **The Bank is hard to plant, the Depot easy.** Plants: Bank 35, Depot 72 (4 a side); with 3 a side 52 / 69. Carrier deaths in 200 rounds: Bank side 141 (lane 42, hall north wing 90, south 9), Depot side 34. | Part of the cause is the bots: with four Lawmen the guard slots go Bank, Depot, Crossing, **Bank**, so the Bank always has two guards. The layout is mirrored in x, so the rest is the Bank's open hall (V4, G4). |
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
