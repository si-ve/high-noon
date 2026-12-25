# Aim assist that follows (E4)

**Request (2026-12-24):** review the aim help on phones, compare four other systems with it, look at what other shooters do. Chosen:
Follow, with the faults fixed and a quicker trigger. "Yes implement it and test it for fairness."

**Outcome (2026-12-25):** built, and fair by the rules below. The test overruled three things that were planned: the quicker trigger, the
stronger following and the slowdown. See "What measuring changed".

**Why:** on the one game night in the log, phones had 0.59 kills for each death and computers 1.75. The old help slows the view next to an
enemy in every direction. Whoever runs across at 10 m needs a swipe of 106 px a second without the help and 235 with it, so it works against
the thumb just when it is needed. The gun that fires by itself never fired at somebody running across: the crosshair is on them for 109 ms,
and it waited 150.

**Goal:** a phone keeps up with a mouse of the same skill, and never does better. **Not a goal:** the phone aims by itself; other rules or
another protocol for phones; bending bullets; new buttons.

## Approaches

| | How | Why not |
|---|---|---|
| **Follow** (chosen) | the view goes along with part of an enemy's movement while the thumb is moving | |
| Snap | the sights button swings the view to the nearest enemy | helps to find, not to follow; tapping it over and over becomes the best tactic |
| Bending bullets | a near miss is turned into a hit | unfair to whoever is shot; perhaps later, weakly |
| Lock-on | tap an enemy, the view stays on them | with the gun that fires by itself, the phone would play alone |

## Rules

1. **Follow.** While an enemy is within a metre of the crosshair and the thumb is moving, the view takes over a share of their movement as seen
   from the player: Mid 40 %, High 50 %. The way the thumb goes does not matter, because following somebody means turning back all the time. All
   of the help needs a thumb that goes at least a fifth as fast as the enemy; a slower one gets less, one that rests gets nothing.
2. **No slowdown,** neither towards the enemy nor away from them.
3. **Two enemies cross:** it stays with the one it was following until they leave the zone.
4. **Fires by itself** after 150 ms on an enemy, as before. A gap of up to 100 ms does not start the wait again, but nothing is fired into the gap.
   It holds its fire while the player cannot be hurt after standing up, because a shot ends that; their own thumb still may.
5. **It knows what the player can see, no more:** a chest or a head in sight, not through walls or smoke, and in a dark round no farther
   than the computer players see (24 m).
6. **For fingers only.** `?touch=1` on a computer must not give a mouse the help.

## Fair means (written down before anything was measured)

| | Must hold |
|---|---|
| F1 | Against a mouse of the same skill a phone wins at most half of the duels: at Mid and at High, for weak, average and strong hands. At no single distance more than 55 %. |
| F2 | The help is worth having: an average thumb at Mid wins at least 35 % (about 24 % on game night, before the gun fired by itself). |
| F3 | With the thumb at rest the view never turns, and such a player wins less than 10 %. |
| F4 | Skill still counts: with the help a strong thumb beats an average one at least 60 % of the time. |
| F5 | Holding a corner with the crosshair still, a phone hits a runner no more often than an average mouse. |
| F6 | Behind a wall, in smoke or in the dark an enemy changes nothing: the same swipes turn the view the same way with and without them. |
| F7 | A mouse gets no help on any page. |
| F8 | Added while measuring: shaking the thumb is not aiming. Somebody who aims for a second and then only shakes wins at most 15 % (when the view does not go along: 9 %). |

F1 to F5 and F8 are checked by `npm run fairness` and `test/fairness.test.js`, F3, F6 and F7 also by `test/aimassist.test.js`, `test/input.test.js`
and the browser stage `phone-follow`.

**How it is measured:** duels in the real game (`npm run fairness`), with the game's own movement, spread, damage and tick rate and with the
help's own code. The people are made up: eyes that are late, hands that shake, the thumb more than the mouse. The mouse points as well as in
studies (3.8 bits a second). For the thumb there are two guesses: **thumb**, the best one that still fits the game night, and **clumsy**, two
thirds of a mouse at pointing. The truth is probably in between.

## Results

Duels won against an equally good mouse, in %, 2,000 for each distance (3, 8, 15, 30 and 50 m, weighted by how often a fight happens there).

| | thumb: weak | average | strong | clumsy: weak | average | strong |
|---|---|---|---|---|---|---|
| Version 11 before this (slowdown, fires after 150 ms) | 32 | 21 | 14 | 25 | 15 | 9 |
| Off: no slowdown, no following | 36 | 35 | 28 | 23 | 18 | 17 |
| **Mid** | 45 | 41 | 31 | 28 | 24 | 21 |
| **High** | 48 | 43 | 34 | 31 | 26 | 22 |

- **F1** holds: at most 48 %, and 52 % at a single distance (weak thumb, High, 3 m). **F2:** 41 %, up from 23 % with the help of the game night.
- **F3:** a thumb that rests wins 4 %. **F8:** one that only shakes 12 to 13 %. **F4:** a strong thumb beats an average one 67 to 68 % of the time.
- **F5:** with the crosshair held still at a corner a phone hits none of the runners by itself, an average mouse 69 %. Holding a corner therefore stays
  the weak spot of a phone: there its player has to press 🔥.
- **Where the gain comes from:** for a good thumb mostly from dropping the slowdown (21 to 35), then from following (35 to 41). For a clumsy one it is
  the other way round (15 to 18, then to 24).

## What measuring changed

| Planned | Built | Why |
|---|---|---|
| Fires after 60 ms | 150 ms, as before | At 60 ms a phone hit 96 % of the runners at a corner without moving a thumb, a mouse 65 %, and weak thumbs won 56 % of their duels at Mid and 66 % at High. Every 33 ms less are worth about five points. |
| Follows 60 % (Mid) and 80 % (High) | 40 % and 50 % | At 60 % a weak thumb wins 53 % in all and 59 % at one distance. |
| Slower when the swipe leads away from the enemy | no slowdown | It is a way around aiming: shaking the thumb was enough to keep the crosshair on a dodging enemy 87 to 94 % of the time (High), better than an average mouse (68 %). With following alone it is 15 to 16 %, without help 12 to 13 %. |
| Helps only when the thumb goes the same way as the enemy | whichever way it goes | People notice a turn late, so the help was gone just when somebody turned back. |

## Limits

- The people are made up, and set by a single evening with few players. The numbers say "about"; the order of the rows is worth more than the
  numbers in them. Real phones have the last word: `docs/device-checklist.md`, and proposal E3 (phones and computers counted apart).
- Clumsy thumbs still win only about a quarter of their duels. Stronger help would lift them, but would put good thumbs ahead of the mouse.
- If phones still fall behind, bending bullets weakly (about half a degree) comes next. It has to keep the same rules.
