---
name: graphics-review
description: Use when the user asks whether the graphics of High Noon are right or coherent, wants models, hats, hands, guns, horses or a map checked for floating, clipping or misplaced parts, mentions a finding by number such as L3, or after a model, pose or map decoration was changed.
---

# Graphics review: does it hang together?

Hats sit, hands hold, feet stand, nothing floats and nothing goes through anything. Numbers find it, close-ups confirm it, a strict list
keeps you honest. A review fixes nothing: the user picks by number.

Earlier findings and their status are in `docs/graphics-review.md`. If the user names a number ("fix L3"), look it up there and go to *Fixing*.

## 1. Numbers first

`npm run looks` (10 seconds) lists parts that touch nothing, hats that do not sit, hands beside the gun, guns through the body, boots in the
ground, and loose things on every map, with place and distance. `-- --only models,wear,maps` for a part of it, `--all` for the whole list.

It sees what pictures hide: a floor covers boots that are too deep, a two-centimetre gap vanishes from the front, and nobody photographs every
corner of a map. It does not see wrong shapes, wrong directions or bad poses. So both steps are needed.

**Known and meant to be so:** signs 3 to 8 cm in front of their wall, pines on the hills beyond the creek's walls, the flags of the bunting.

## 2. Close-ups

| What | Command | Pictures |
|---|---|---|
| Hats, guns in hand, poses, first person, horses, props | `npm run closeups -- --only hats,held --name 0,rifle` | `test-output/closeups/`, one sheet per subject, six labelled views |
| One spot on a map, from up to three sides | `npm run art:tour -- --map mission --still --tag spot --look "0,2.5,-2.3;5,1,8" --away 3` | `test-output/tour/spot-look1a.png` ... |
| A whole map | `npm run art:tour -- --map creek --still --tag creek` | `test-output/tour/` |

- Take a close-up of everything the numbers name, then one sheet of every kind, also where the numbers are silent.
- Open one sheet at a time at full size. An overview picture proves nothing about hands or hats.
- Judge moving things in the pose that moves them most: reloading, crouched and walking, galloping. Most faults are there, not in the standing pose.

## 3. The strict list

You are a strict tester who is paid per fault, not a polite guest. For each sheet write one line per point below: what you see, then pass or
fail. "Looks good" is not an answer. Check every fault in a second view before you count it.

| | Points |
|---|---|
| Head | Does the hat touch the head all round, also from below? Does sky show through or under it? Does the band lie on the crown? Do scarf, star and tail lie on the body? |
| Hands | Do both hands touch what they hold, at the place where one holds it (grip, fore-end, string)? Is there a finger at the trigger? Is the thumb on the right side? |
| Gun | Does it go through chest, arm, leg or horse? Do grip, hammer, trigger and stock point the right way? Is it in the holster and in the hand at once? |
| Body | Are shoulders, elbows, hips and knees closed in every pose? Do the soles touch the ground, neither above nor in it? |
| Horse | Rider in the saddle, feet in the stirrups, reins joined, tail behind it and not through it, hooves on the ground? |
| World | Does everything stand on, hang from or lean on something? Do lamps have a chain that ends somewhere, flames a wick, beams a post? Do two surfaces flicker in the same place? |
| Light | Do shadows start at the feet? Does something glow without a reason? |

**Not a fault of the model:** jagged shadow edges and the bright strip under the brim (the studio's sun), a grey background, parts cut off by the
edge of the picture. If in doubt, look at the same thing in the game with `art:tour`, or measure it.

When a direction or a distance matters, prove it in the code: the sign of a rotation, or two numbers subtracted. The game looks toward -z.

## 4. Save and answer

Save in `docs/graphics-review.md`: date, and each finding with the next free number (L1, L2 ...), where it is, the measured number and its
status. Commit on a branch.

Answer: two sentences on the overall state, then the findings, the most visible in a match first (everybody sees hats all the time, a church
candle hardly ever):

> - **L3 Boots in the ground** (small): Whoever crouches stands 8 to 14 cm deep in the ground. Measured, and visible in every pose with bent knees.

Small means one place in the code, medium means a new shape or pose, large means a new model. Plain words, no file names, and say what is fine
as well. Then **my three** with one reason each, and ask which numbers to fix.

## Fixing

1. Write the test first, with the same tools: `looseParts`, `surfaceGap` and `piecesOf` from `tools/coherence.js` (`test/looks.test.js` has one or
   more for every finding so far).
   Watch it fail with the number from the finding.
2. Fix it, run `npm run looks` and take the same sheet again. Look at all six views: a hat pushed down now cuts into the ears.
3. People far away are drawn from a simpler shape (`setFar`): check that one too. A figure has to stay inside its hit boxes, or shots miss what
   they seem to hit.
4. Set the finding to done in `docs/graphics-review.md`.
