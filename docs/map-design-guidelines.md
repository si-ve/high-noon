# Map design guidelines

The blueprint for every High Noon map. A map is good when each piece of it has a job you can name. Dusty Gulch is the first map built to these rules (reworked as Gulch V2 around the train: [review and numbers](gulch-v2-review.md)); Devil's Mine and Nugget Creek were made before them and are not checked against them yet.

The rules come from competitive-shooter level design (Counter-Strike above all) and are fitted to our numbers: 5.5 m/s walking, 10 m/s on a horse, a 120 s round, 8 players a side, a 3 s plant, a 40 s fuse and a 6 s defuse.

## Where the rules come from

- [Analyzing Level Layouts to Improve Level Design in Competitive FPS](https://www.gamedeveloper.com/design/analyzing-level-layouts-to-improve-level-design-in-competitive-fps): Dust II as three lanes and two sites with two entrances each, the "line of scrimmage", and "less is more".
- [The Level Design Book, map balance](https://book.leveldesignbook.com/process/combat/balance): three to four chokepoints, one per lane; no one position covers all of them; several sightlines to a landmark; round corners keep sightlines open; a counter needs three options; aim for about a 50% win rate; symmetry types.
- [The dos and don'ts of Counter-Strike level design](https://steamcommunity.com/sharedfiles/filedetails/?id=1110438811) (Steam guide): the time to rotate between sites is the number to get right; cover must work after the plant too. Only a search summary of it was available, as Steam blocked the page.
- Valve has no public design documentation, so none is used. The rest is the common practice of the genre, tuned to our numbers by playtesting. A rule marked **(ours)** is our own choice and not from the sources.

## The rules

### 1. Structure first, looks last
1. A map is a **layout** before it is a place. Draw it as lanes, chokepoints and sites on one page; only then add buildings and props.
2. **Three lanes** between the spawns and the objectives. Fewer is a corridor, more cannot be held by eight players.
3. **Three to four chokepoints** in all, roughly one per lane. No single position may look into all of them.
4. Every **objective site has exactly three openings**: one the attackers use, one the defenders use, one shared and contested.
5. **Less is more.** When a path, a prop or a building has no job, remove it.

### 2. Symmetry and fairness
6. Maps are **mirror-symmetric** across the line between the two spawns, because sides never swap. Walking distance from each spawn to each site is identical by construction.
7. A tie is not enough. The two sites must **feel different** (one indoors and close, one outdoors and far-seeing) so that the choice of site is a real choice. **(ours)**
8. **Colour tells sides.** Each half has its own palette, so a player always knows whose ground they stand on.

### 3. Time and distance
9. Spawn to the plant spot: **30 to 42 m** (5.5 to 7.5 s on foot).
10. **Rotation** from one site to the other, the shortest way: **36 to 52 m** (6.5 to 9.5 s). Long enough that a guess matters, short enough that a correct read can still arrive before the 6 s defuse is lost.
11. A horse makes each distance about half as long, so horses start **behind the spawn exits**, where a fast run is a decision and not a free shortcut. **(ours)**
12. **A timed hazard (the train) is part of the layout.** It must be learnable: a fixed schedule, a warning you can hear and see, and a clear rule for what it does to each route. And it has to be **long enough to matter**: tune it against the objective's own clocks: a point on its line shut for `length / speed` seconds, which must be at least the plant time plus 1.5 s (a plant fits behind it) and less than the defuse time, by no more than 1.5 s (a defuse almost fits; the end of it is out in the open). The first train must show its lamp while the attackers are still walking and arrive when they are there; a second one must come before a dynamite from the first can blow. The numbers for Dusty Gulch are in [the Gulch V2 review](gulch-v2-review.md).

### 4. Sightlines
13. **Vary them by area**: close rooms (up to 10 m), mid-range yards (12 to 20 m), and a few long lines (32 to 52 m) that reward rifles. Long lines are rare: under 1% of all lines of sight from all standing places. Along the rails (up to 56 m) it is allowed, because they are deadly at train time.
14. **Break every long line** with something at about two thirds of its length, so that the lane is two fights and not a shooting gallery.
15. **Give every landmark at least two sightlines** from different places, so it can be taken from more than one side.
16. **No blind T-junctions.** Round corners where a line should stay open (an angled wall or a cut corner); a hard corner only where a surprise is wanted. **No funnels on the shortest way**: look at the path the nav search really takes to each site (`npm run map:sites`), and make every opening on it at least 8 m wide, or give it a way round. Equal walking distances (rule 6) do not show a 5 m hole that every attacker must pass in sight of a guard.
17. **No spawn can see the enemy spawn**, and **a spawn exit may not look down the long lane**.

### 5. Cover
18. **Half cover** (about 1 m) is for crossing open ground and trading shots; **full cover** (2 m or more) is for hiding. Both are needed, in the right places, never as an even scatter ("no cover boxes").
19. **Err on the side of too little.** The guns, smoke, traps and the horse already supply cover.
20. **Cover must work on both sides of the plant.** Before the plant it serves the attackers walking in; after it, the defenders coming back to defuse. Check each site from the defuse spot.
21. **Test every hiding spot:** can someone sneak up on it? Does it see every approach at once? Is there cover next to it? Does it have height? A spot that fails all four is a camping spot; change it.

### 6. Height
22. Height is a **tool with a price**: a roof (the Gatling) must be reachable, and exposed to a second lane. It never covers a whole site.
23. A drop is at most **2.5 m** **(ours)** (the player can jump 7 m/s at gravity 20, about 1.2 m up); steps are crate-height, **1 m**.

### 7. Readability
24. Every area has a **name and a purpose** on the map card (Boot Hill Road, the Crossing, ...). If you cannot name it, it should not exist. **(ours)**
25. **Landmarks, not signs.** A player must be able to say where they are by looking at a tower, a bank front or a water tank.
26. **Light shows the way**: warm light on the road to the objective, dark in dead ends. Interiors are lit (they already are).

### 8. Information
27. **Both teams hear where the dynamite is planted**, and the minimap shows the site.
28. **Timed events warn twice**: a sound and a sight (a train: the whistle and a signal lamp). The sight must be visible **at the objective**, not only from the middle: every site has a lamp of its own.

## Checks that run by themselves

Rules that a computer can check run in `test/map-rules.test.js` for every map that opts in, so a new map cannot break the blueprint quietly:

| Rule | Check |
|---|---|
| 6 | The two spawn groups have the same path length to every site (nav search) |
| 4 | Flood fill from each site finds exactly three openings |
| 9, 10 | Path lengths are inside the bands above |
| 13, 14 | Longest straight line of sight at most 52 m (56 m along the rails), and under 1% of all lines longer than 32 m |
| 17 | No sight between spawn centres, and no sight from any spawn point down a lane |
| 23 | No drop above 2.5 m, no step above 1 m on the walkable route |
| 12 | The train's rails stay clear of every spawn and the horses' starting points |
| 12, 28 | The train shuts a lane for plant time + 1.5 s up to defuse time; the first lamp and head come while the attackers walk; a second train comes inside the fuse; the early site is the tight retake, the late one the relaxed one; every site has a lamp |
| all | Everything is reachable, no spawn is inside a box, the map is closed |

The first run also prints a **map report** (`npm run map:report -- gulch`): path lengths, rotation time, longest sightlines. Judging balance still takes playing it; **the aim is a win rate close to 50% over many rounds**. `npm run map:balance -- gulch 300` plays that many rounds of bots against bots and prints the win rate and the share of plants per site (Dusty Gulch V2: Outlaws 47% to 49% over four seeds, see the review for the plants per site and the train numbers). It also prints how many trains ran, how many people were run over, and how many plants and defuses happened while one was on the rails.

## Checklist for a new map

1. One page: lanes, chokepoints, sites, spawns, the timed hazard. Check rules 1 to 12 on paper.
2. The table "every element and its job" (see the Gulch design for the form).
3. Block it out in boxes. Run the checks and the report.
4. Play it with bots, then with people, over ten rounds. Move one thing, then play again.
5. Only then decoration and colour.
