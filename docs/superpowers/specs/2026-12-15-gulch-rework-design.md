# Dusty Gulch rework: two sites, a train that keeps time

Status: **design for approval, nothing built.** Rules referred to by number are in [the map design guidelines](../../map-design-guidelines.md).

## Why

Today the town is a mirrored street with one plant ring in the middle. Both teams walk the same 31 m to it, so planting is a straight rush and the plant is never a choice. The train runs along an alley at the edge, away from everything. It is a surprise that hurts people, and it has nothing to do with the dynamite.

The rework keeps the size (80 by 60 m), the look (boxes, western town) and the cast (Saloon, Bank, General Store, Sheriff, Stables, Blacksmith, Hotel, Gatlings, horses, kegs) and rearranges them so that:

- the Outlaws have a real decision, **which site**, and the Lawmen have a real guess;
- the **train** is the town's clock and the door between the two sites;
- every building sits where it is because of what it does.

## Goals, non-goals, anti-goals

Goals: two dynamite sites that feel different; three lanes; a train that decides rotations; every element with a named job; guidelines that later maps follow; the checks that enforce them.

Non-goals: a bigger map, new weapons, new game modes, changing Devil's Mine or Nugget Creek (they keep their single ring), new art style.

Anti-goals: a map that plays like a shooting gallery; a train that kills players at spawn or by surprise; a site that favours one team; bots that cannot play it.

## Approaches

Decided with you: **B, two sites**, over A (one site, three lanes) and C (the train carries the dynamite).

How to build the layout, which is my call:
- *Redraw by hand each half and mirror it* (as today): cheapest, and the mirror gives rule 6 for free. **Chosen.**
- Generate from a graph: too much machinery for a 80 by 60 m map.

## The plan

North is up (z negative), west is the Outlaws' side, east the Lawmen's. The west half is authored once and mirrored, with warm wood on the west and cool stone on the east (rule 8).

```
 x:   -40   -31 -26        -13   -8      +8   +13         +26 +31   +40
 z
-30   +-----------------------------------------------------------------+  6 m wall
      |     :   BOOT HILL ROAD ........ long lane, broken by a wagon  .. |
      | OUT : \__ north gate                    +-----------+          |
      | LAW |   |  SALOON   |  cross  | A: BANK |  cross  | SHERIFF |   |
-18   | COURT   |  (CQB)    |  alley  | vault,  |  alley  |         |   |
      |         +-----------+  (x=13) | indoor  |  (x=13) +---------+   |
      |  ##  <-- Portal rock          +----+--+----+                    |
  -6  |  ##     the train comes out of    the CROSSING                  |
   0  |  ##  ~~~~~~~~ rails along z = 0 ~~~~~~~~~~~~~~~~~~ ~~~~~~~~~~~~  |
  +6  |  ##     the Crossing: signal tower, wagons, trough               |
      |                               +----+--+----+                    |
+18   | COURT   |  STABLES  |  cross  | B: DEPOT|  cross  | HOTEL   |   |
      |   __/   |           |  alley  | water   |  alley  |         |   |
      | south gate  ......  | tower,  | yard    |                     |
+30   |     :   SMITH ROAD ........ long lane ...........             |
      +-----------------------------------------------------------------+
```

The picture is a sketch; coordinates below are the contract.

### Zones, each with its job

| Zone | Where (west half) | Job (guideline) |
|---|---|---|
| **Court** | x -39 to -31, z -9 to 9 | Spawn, 8 points. Fenced. Two gates at the north and south corners of the inner fence. **No middle gate**: spawns never see each other or the lanes' ends (rules 17, 11). |
| **Portal rock** | x -31 to -26, z -9 to 9 | A 6 m rock between court and town. Hides the train's tunnel mouth (it opens east onto the rails). Closes the court off from the middle. |
| **Boot Hill Road** (north lane) | z -29 to -19, from the court's north gate to the Bank | The long lane (about 30 m to the Bank's west door). A hay wagon at x -16 splits it into two fights (rule 14). Rifles want it; the Saloon's windows watch it. |
| **Smith Road** (south lane) | z 19 to 29, mirror in z | The same, but straight and open to the Depot yard: rifles on both sides, with the Blacksmith's forge as the only full cover (rule 13). |
| **Saloon** | x -26 to -14, z -18 to -8 | Enterable. Close quarters (up to 10 m). Doors: lane side and cross-alley side. A flank for the north lane and a place to take a breath before the cross-alley. |
| **Stables** | x -26 to -14, z 8 to 18 | Solid, one side covered porch. Horses start at its yard, behind the court's south gate, so a rider's fast run is a decision (rule 11). |
| **Cross-alleys** | x -15 to -11 (and +11 to +15), z -19 to -5 and 5 to 19 | 4 m wide, the only way between lane and street other than the Crossing. They give flank and rotation routes. Crate steps against the Saloon/Sheriff lead to the Gatling roof. |
| **A: the Bank** | x -8 to 8, z -26 to -14 | **Site A, indoors.** A hollow bank with a vault at the back. West door (attackers), east door (defenders), south door onto the Crossing (contested). Plant at the vault door at (0, -22), ring radius 5. Close fights: shotgun, bow, dynamite. |
| **B: the Depot** | x -8 to 8, z 14 to 26 | **Site B, outdoors.** A rail yard with the **water tower** (plant under it at (0, 19), ring radius 6), a loading platform (1 m step), a parked boxcar on a siding as long cover. Openings: west yard gate, east yard gate, north onto the Crossing. Long sightlines: rifles and fire bottles. |
| **The Crossing** | x -8 to 8, z -8 to 8 | The middle. The rails cross it. A signal tower (landmark, rule 25), two wagons and a trough as half cover, a well as the only full cover. It joins the two sites and both cross-alleys. **Whoever holds it chooses the rotation.** |
| **Rails** | z = 0, x -26 to 26 | Portal to portal. See the train below. |
| **General Store, Sheriff, Blacksmith, Hotel** | Behind the lanes on the far side of the cross-alleys | The General Store and Hotel are solid blocks that **close the lanes' sides**, so no line of sight crosses the town corner to corner. The Sheriff's office and the Saloon carry the two Gatlings on their roofs, over the cross-alleys (they cover the Crossing but not the sites). |
| **Gatlings** | roofs of Saloon and Sheriff, at the cross-alley mouths | A roof with a price: you reach it by crate steps in the open alley, and the other lane sees it. Covers the Crossing, never a site (rule 22). |
| **Horses** | Four, two at each court's gate side | Fast route to the lanes and the cross-alleys. Not to the Crossing: the rock hides it from the court. |
| **Duel marks** | In the Crossing, 12 m apart on the rails' sides | Warm-up duels now happen on the town's centre stage. |

Boxes are of the same kind and number as now (about the same count), and the same low-poly style. The enterable buildings keep their lit interiors.

### The dynamite

- **Two sites.** `map.sites = [{ id: 'A', name: 'Bank', x, z, radius }, { id: 'B', name: 'Depot', ... }]`. Devil's Mine and Nugget Creek keep `map.site`; one helper returns the list for any map.
- The carrier may plant in **either** ring. Planting, the hold-E rule, the 3 s plant, the 40 s fuse, the 6 s defuse and the rewards are unchanged.
- **Both teams are told where**: the planted site is announced ("The dynamite is at the BANK!"), shown on the minimap, and spoken by the announcer. The ring of the planted site stays lit; the other one fades.
- **Blast radius** drops from 18 m to **12 m** so one blast does not reach the other site and the Crossing from 19 m away. It is still a lot. Tune by playing.
- The carrier's prompt names the site ("Hold E to plant at the Bank").

### The train

- **Rails** run along z = 0 from the west portal to the east portal. The train comes out of one rock, crosses the town and goes into the other. It is 12 m long and lethal on the rails, and stops bullets, as today.
- **A timetable, tied to the round.** The first train comes **30 s after the round goes live** and then every **35 s** (so three a round). Not random: you learn it.
- **Two warnings** (rule 28): a lamp on the signal tower turns red **8 s** ahead and the whistle blows **4 s** ahead.
- **What it does**, about 5 s a pass: it **cuts the town in two**. Nobody crosses the Crossing, shots across the rails are blocked, and the sites on either side lose their link. An Outlaw team that plants at B right as the train crosses leaves the Lawmen at A without a way to B except the long way round through their own court (about 60 m, 11 s).
- The cost to the Outlaws: the train cuts them off from the middle as well, and whoever stands on the rails dies.
- **Portals are not exits.** The court's wall has no door onto the rails.
- Both teams have the same position relative to the rails, so a pass is neutral and only the timing matters.

### Bots

They already read the map from its boxes, so walking works. What needs to change:
- The carrier bot **picks a site at random** each round and walks to it; the other Outlaw bots follow the carrier as now.
- Lawmen bots **split between the sites** at the start (alternating by player order), go to the planted one after the plant, and hold the Crossing in the meantime.
- Bots wait out the train: they do not step on the rails with a pass due within 6 s.

## What has to change in the code

| Where | Change |
|---|---|
| `shared/map.js` | New layout (about 130 boxes, west half authored, mirrored); `sites`, `train` with `from` and `to`, new Gatling, duel and horse positions |
| `shared/maps.js` | `sitesOf(map)` returning `map.sites ?? [map.site]` |
| `server/bomb.js`, `drops.js`, `horses.js` | Plant and "in site" checks against the list; the planted site is remembered in the bomb state |
| `server/train.js` | Round-synced timetable, `from`/`to` range, lamp phase in the state |
| `server/bots.js` | Sites, split defence, the train |
| Protocol and `public/js` | The planted site's name, the lamp, the minimap (two rings with letters), the prompt, rings painted in `decor.js`, signs, the signal tower; the announcer line |
| `test/map.test.js`, `test/frontier.test.js`, browser stages using Gulch coordinates | Updated for the new coordinates |
| `test/map-rules.test.js`, `tools/map-report.js` | New: the checks from the guidelines |
| `docs/map-design-guidelines.md`, `README.md` | The guidelines are in; the README gets the new rules for the dynamite and the train |

## Risks and how we find out

- **Balance cannot be proven by code.** The checks guarantee symmetry and timing; whether the two sites are about equal needs play. Bot matches (smoke runs of many rounds) show the Outlaw win rate per site; I will run about 100 and report it, and then still ask you to play it.
- **The train's schedule** is a new rule for everyone. The timings are numbers at the top of `server/train.js`.
- **Tests with fixed coordinates** (Gatling, train alley, duel) must move with the layout; it is a known, bounded job.

## Left to the builder (my calls)

The exact box coordinates, the prop placement, the colours, and the sign names, within the zone table above.

## Open for you

1. Is the **Bank (indoors) and Depot (outdoors)** pairing right, or do you want different places for the sites?
2. Is the **train cutting the middle** (and the 30 s / 35 s schedule) what you meant by "interesting how the train works"?
3. OK to **cut the blast radius to 12 m**?
