# Dusty Gulch rework: two sites on the railway, a train that cuts through them

Status: **approved by the user on 2026-12-15** with these answers: yes to the Bank (indoors) and Depot (outdoors); the train must **cut through the bomb sites so that travelling gets hard**; blast radius **15 m**. The layout below follows from that third answer and is my call. Rules referred to by number are in [the map design guidelines](../../map-design-guidelines.md).

## Why

Today the town is a mirrored street with one plant ring in the middle. Both teams walk the same 31 m to it, so planting is a straight rush and the plant is never a choice. The train runs along an alley at the edge, away from everything.

The rework keeps the size (80 by 60 m), the look (boxes, western town) and the cast (Saloon, Bank, General Store, Sheriff, Stables, Blacksmith, Hotel, Gatlings, horses, kegs) and rearranges them so that:

- the Outlaws have a real decision, **which site**, and the Lawmen have a real guess;
- **the railway is the front line**: it runs through both sites and the middle, so the train decides who may cross, who may rotate and who may defuse;
- every building sits where it is because of what it does.

## Goals, non-goals, anti-goals

Goals: two dynamite sites that feel different; three lanes; a train that makes travelling hard at the sites; every element with a named job; guidelines that later maps follow; checks that enforce them.

Non-goals: a bigger map, new weapons, new game modes, changing Devil's Mine or Nugget Creek (they keep their single ring), a new art style.

Anti-goals: a shooting gallery; a train that kills at spawn or by surprise; a site that favours one team; bots that cannot play it.

## The idea in one picture

The map is turned a quarter: the **spawns are north (Outlaws) and south (Lawmen)**, and the **railway runs east to west along the middle line z = 0**, so the line of scrimmage *is* the rails. The two sites sit on it, with the Crossing between them. To reach the other side you must cross the rails, and the train closes them. The map is mirrored across the rails, not across the middle of the width, so each site is symmetrical and fair by construction (rule 6).

```
 x:  -40   -30       -12  -8        +8  +12       +30   +40
 z
-30  +-----------------------------------------------------+   6 m wall
     |            OUTLAW COURT  (8 spawns, 3 gates)        |
-24  |  stockade    g1          g2           g3   stockade |
     |   horses  W LANE      MID LANE       E LANE  horses |
-20  |      +---------+   +------------+   +---------+     |
     |      | SALOON  |   |   WAGONS   |   | SHERIFF |     |
-12  |      +---------+   |    well    |   +---------+     |
     |   +----BANK-----+ +-----------+ +---DEPOT YARD---+  |
 -8  |   |  north wing | |           | |  north fence    |  |
  0  |==<|=== A: hall =|=|  CROSSING |=|= B: water tower |>===  rails z=0
  +8 |   |  south wing | |  (signal) | |  south fence    |  |
     |   +-------------+ +-----------+ +-----------------+  |
+12  |      +---------+   +------------+   +---------+     |
     |      | HOTEL   |   |   WAGONS   |   | STORE   |     |
+20  |  stockade    g1          g2           g3   stockade |
+30  |            LAWMAN COURT  (mirror of the north)       |
     +-----------------------------------------------------+
```

The sketch shows zones, not exact boxes; the table below is the contract and the checks decide the rest.

### Zones, each with its job

| Zone | Where | Job (guideline) |
|---|---|---|
| **Courts** | z -29 to -23 (Outlaws), z 23 to 29 (Lawmen); x -14 to 14; 8 spawn points each | Spawns, fenced, with **three gates** at the south (north) side, one for each lane. Spawns never see each other or the end of a lane (rule 17). Horses start at the court's outer corners so that a fast run is a decision (rule 11). |
| **West lane / Mid lane / East lane** | N–S corridors between the court and the rails, x -30 to -13, -8 to 8, 13 to 30 | The three lanes (rule 2). The west lane leads to the Bank's north door, the east lane to the Depot's yard fence, the mid lane to the Crossing. Each is about 14 m: **the walk from the spawn to a site is 28 to 36 m with the turns** (rule 9). |
| **Saloon / Sheriff** (north), **Hotel / General Store** (south) | Between the lanes, x ±(13 to 30) and z ±(12 to 20) | Solid blocks and one enterable room each. They **close the lanes' sides** so no line crosses the town diagonally (rule 14), and their roofs carry the Gatlings (see below). |
| **A: the Bank** | x -26 to -12, z -8 to 8 | **Site A, indoors.** A hollow hall with the rails running through it end to end. The rails split it into a north wing (Outlaws' door) and a south wing (Lawmen's door); the third opening is the rail archway on the Crossing side. Plant ring radius 5, centre (-19, 0), but **not on the rails**. Close fights: shotgun, bow, dynamite (rule 13). |
| **B: the Depot** | x 12 to 26, z -8 to 8 | **Site B, outdoors.** A rail yard with the **water tower** (plant under it at (19, 0), radius 6), a loading platform (1 m step) and a parked boxcar on a siding as long cover. Open to the north and south fences, so sightlines are long: rifles and fire bottles. Third opening: the rails toward the Crossing. |
| **The Crossing** | x -8 to 8, z -8 to 8 | The middle. The rails run through it, with a signal tower (the landmark and the lamp), two wagons and a trough as half cover, a well as full cover. It joins the lanes and both sites. **Whoever holds the Crossing chooses the rotation.** |
| **The rails** | z = 0, from the west rock to the east rock (x -34 to 34) | The railway through everything. A planted bomb never sits on it, and a player on it dies at a train pass (see below). |
| **Rotation** | Site to site | Along your own side's road in front of the buildings (48 m, 9 s), or straight along the rails (lethal at a train pass), or over the Crossing. |
| **Blacksmith, Stables** | In the lanes' side yards | Full cover that **breaks the lane** at two thirds, and the places the horses start. |
| **Gatlings** | Saloon and Sheriff roofs, facing the Crossing | A roof with a price: crate steps in the open lane, seen by the other lane. Covers the Crossing but never a site (rule 22). |
| **Duel marks** | In the Crossing, on both sides of the rails | Warm-up duels happen in the town's centre. |

The rails are the **single long line** of the map (rule 13): about 60 m from rock to rock. It is allowed because it is lethal at pass times, and because the half cover along it (alternating sides) stops anyone from sniping the whole line from a safe spot. The check lists it as an exception.

The count and kinds of boxes stay about as they are now; the enterable buildings keep their lit interiors; the west half of each pair is warm wood and the east cool stone as today, now split across the rails (north warm, south cool): the colour tells whose ground it is (rule 8).

### The dynamite

- **Two sites.** `map.sites = [{ id: 'A', name: 'Bank', x, z, radius }, { id: 'B', name: 'Depot', ... }]`. Devil's Mine and Nugget Creek keep `map.site`; one helper returns the list for any map.
- The carrier may plant in **either** ring, **not on the rails** (the prompt does not appear there). Planting (hold E, 3 s), the 40 s fuse, the 6 s defuse and the rewards are unchanged.
- **Both teams are told where**: the planted site's name is announced ("The dynamite is at the BANK!"), shown on the minimap, and spoken. The planted ring stays lit; the other one fades.
- **Blast radius 15 m** (was 18).
- The carrier's prompt names the site ("Hold E to plant at the Bank").

### The train

- **Rails** along z = 0, from the west rock to the east rock, straight through the Bank hall, the Crossing and the Depot yard. The train comes out of one rock, crosses everything and goes into the other. It is **lethal on the rails** and **stops bullets**, as today; it is 16 m long.
- **It cuts through the sites.** While it passes the Bank (or the Depot), the north and south wings are separated, nobody crosses the rails, shots across are blocked, and a defuser or planter has to be off the rails to live. The pass takes about 7 s from rock to rock and a place on the line is blocked for about 2 s.
- **A timetable, tied to the round.** The first train comes **25 s after the round goes live**, then every **30 s** (three or four a round), **alternating** between east-bound and west-bound, so each site is hit first equally often. It is not random: you learn it.
- **Two warnings** (rule 28): a lamp on the signal tower turns red **8 s** ahead (and shows the direction) and the whistle blows **4 s** ahead from the rock it comes out of.
- **What it does to the game:** a planted bomb can be defended across the rails only between passes; a retake across the line is timed to the train; a carrier who plants just before a pass is safe from the other side for the pass. It cuts both teams equally.
- **Bots** wait off the rails when a pass is due within 6 s (the code is there today for the alley).

### Bots

They already read the map from its boxes, so walking works. Needed:
- The carrier bot **picks a site at random** each round and walks to it; the other Outlaw bots follow the carrier as now.
- Lawmen bots **split between the sites** at the start, go to the planted one after the plant, and hold the Crossing in the meantime.
- Bots keep off the rails near a train pass.

## What has to change in the code

| Where | Change |
|---|---|
| `shared/map.js` | The new layout (mirrored across z = 0, north authored); `sites`; `train` with a range; new Gatling, duel, horse and spawn positions |
| `shared/maps.js` | `sitesOf(map)` returning `map.sites ?? [map.site]` |
| `shared/constants.js` | `BOMB_RADIUS` 15 |
| `server/bomb.js`, `drops.js`, `horses.js`, `warmup.js` | Plant and "in site" checks against the list; the planted site is remembered in the bomb state; no plant on the rails |
| `server/train.js` | A timetable tied to the round (first at 25 s, every 30 s, alternating), the lamp phase in the state |
| `server/bots.js` | Sites, split defence, the train |
| `public/js` | The planted site's name, the lamp, the minimap (two rings with letters and the rails), the prompt, the rings in `decor.js`, signs and the signal tower, the announcer line |
| Tests and browser stages that use Gulch coordinates | Updated to the new coordinates |
| `test/map-rules.test.js`, `tools/map-report.js` | New: the checks from the guidelines |
| `docs/map-design-guidelines.md`, `README.md` | The guidelines are in; the README gets the dynamite and train rules |

## Risks and how we find out

- **Balance cannot be proven by code.** The checks guarantee symmetry and timing; whether the two sites are about equal needs play. Bot matches show the Outlaw win rate per site; I will run about 100 rounds and report, and ask you to play it.
- **The train's timetable** is a new rule for everyone; the numbers are at the top of `server/train.js`.
- **Rotating the map a quarter turn** touches things that assumed Outlaws in the west (spawn direction, tests); they are found by the test suite.
- **A 60 m rail line** is longer than the guidelines allow elsewhere; it is the one allowed exception, watched in the report.

## Left to the builder (my calls)

The exact box coordinates, the props, the colours, the sign names; the timetable numbers (25 s, 30 s); the train's length (kept at 16 m).
