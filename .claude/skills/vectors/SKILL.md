---
name: vectors
description: Use when the user asks what to improve or build next in High Noon, wants a project review or new ideas per area, or mentions the vectors, the nine areas, or a proposal by letter and number such as E2.
---

# Vectors: review the project, propose what comes next

The game improves in nine fixed areas, A to I. A review measures them, looks at the project, and proposes three things for each.
It builds nothing: the user picks by number.

The areas, all proposals so far and the numbers of earlier reviews are in `docs/vectors.md`.

## If the user names a number

"Build E2", "drop F1", "what was H3?": look it up in `docs/vectors.md`. Set its status (chosen, done, or dropped with the reason) and do
what was asked. Do not run a review.

## A review

If the user names areas ("only E and F"), review those. Otherwise all nine.

1. **Read** `docs/vectors.md`, the top of `docs/improvements-2026-12-19.md` (what was left out on purpose stays out) and `git log` since the
   last review.
2. **Measure** with `npm run vectors`; for C and D add `-- --play 60` (a few minutes). Compare with the last review.
3. **Look** at each area yourself:

| | Where to look |
|---|---|
| A | `/maps` by weapon and distance, `shared/weapons.js`, `npm run balance`; what do people die of, and which gun does nobody use? |
| B | `server/modes.js`, `economy.js`, `habit.js`: does every rule earn its place in the guide card? |
| C | `/maps` (where people die, and where never), `npm run map:report`, `docs/map-design-guidelines.md` |
| D | `server/bots.js`, `persona.js`: watch some rounds on the big screen; why do attackers lose? |
| E | the pictures `test-output/phone*.png` after `node tools/browser-check.js --only phone-iphone,phone-screens`, `public/js/touch.js` |
| F | `data/connections.log` (who was silent, which code), `npm run soak -- 5 16` with nothing else running, `npm run perf` |
| G | `npm run looks` and the open findings in `docs/graphics-review.md`, `npm run shots -- --compare <last review>`, the pictures of `npm run art:tour`, `public/sounds/CREDITS.md` |
| H | the way from the start script to the first match, `public/admin.html`, `public/js/screen.js`, `docs/host-checklist.md` |
| I | the longest files, anything written twice, tests that failed once and passed on the second try |

4. **Propose exactly three per area.** An open proposal that is still among the best three keeps its number. A new one gets the next number
   that was never used in that area. Something dropped comes back only if its reason no longer holds.
5. **Save** in `docs/vectors.md`: date and main numbers under Reviews, new proposals under Proposals. The repository is public: counts only,
   no names of players. Commit on a branch.
6. **Answer** in the form below.

A good proposal follows from something you measured or saw, is one step that can be finished, and changes something a player or the host
would notice (in I: something the next change would notice). Mix the sizes: at least one small one per area. If there is too little data
for a claim, say so, and make collecting it the proposal.

## The answer

First two or three sentences: what the review shows, and what changed since the last one. Then each area like this (the numbers here are invented):

> ### F Connection and speed
> 12 connections lost on the last night, 9 of them on phones.
>
> - **F4 Phones reconnect faster** (small): Today a phone waits three seconds before it tries again. *Because* 9 of 12 losses were phones that
>   came back by themselves. *Better when* they are back within a second.
> - **F5 …** (medium, needs a real phone): …
> - **F6 …** (large): …

- Size: small (one feature or less), medium (a day's work for a person), large (a version of its own).
- "needs a real phone", "needs a game night" or "needs a decision" where that is so.
- Plain words, no file names, at most three short sentences per proposal.

At the end, **My three**: the numbers you would start with, across the areas you reviewed, with one reason each. Then ask which numbers to build.
