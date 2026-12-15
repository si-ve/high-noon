# Fast tests: speed fixes and a "test what changed" command

Status: awaiting approval. Chosen approach: A (speed fixes plus a change-aware runner).

## Why

The full suite takes over 15 minutes (measured 2026-12-14) and does not finish green:

| Step | Today | Cause |
|---|---|---|
| `eslint .` | 19 s | no cache |
| unit tests (503) | 63 s, 9 fail | three process-spawning files (`stop-old-server` ~40 s, `startup` ~13 s, `syntax` ~12 s) run alongside timing-based tests and starve them; without those three, 444 tests pass in 26 s |
| `npm run smoke` | 80 s | two real matches |
| `npm run check:browser` | over 12 min, then fails on timeouts | Chromium draws in software (swiftshader); with the real graphics chip every stage passed in 126 s |

Goal: a short run while working on a change, and a full run that is quick enough to do before every push, without a change ever silently going untested.

## Goals

- `npm run test:changed` runs only what the change can affect, prints what it chose and why, and exits non-zero on any failure.
- The full run drops from 15+ minutes to about 5 and passes reliably.
- A file the runner does not recognise runs everything.

## Non-goals

- No new test framework, no CI setup, no git hook.
- No rewrite of the timing assertions in `server.test.js` and friends. They are only kept apart from the heavy tests.

## Anti-goal

A changed file that selects too little. Every rule below errs toward running more.

## Parts

1. **Browser check uses the graphics chip.** On Windows it launches Chromium with the flags `tools/perf.js` already uses (`--use-angle=d3d11 --enable-gpu`). `--software` (or `CHECK_RENDER=software`) brings back swiftshader. Other systems keep swiftshader (my call: untested there).
2. **Lint cache.** `npm run lint` uses `eslint --cache` (cache file git-ignored). `test:changed` lints only the changed files.
3. **Heavy unit tests run apart.** `stop-old-server.test.js` and `startup.test.js` are marked slow in the runner's config and run in a second pass after the rest, one file at a time. `syntax.test.js` is deleted: lint already parses every browser module and fails on a syntax error (my call).
4. **The runner**, `tools/test.js`, with the selection logic in a pure module `tools/changed.js`:
   - *What changed:* files that differ from the merge base with `main`, plus uncommitted and untracked files. `--wip` limits it to uncommitted files, `--since <ref>` picks another base, `--dry-run` prints the plan only (my call: the default covers the whole branch, because right after a commit "uncommitted only" would be empty).
   - *Unit tests:* a static import graph (static and dynamic imports) from every test file. A changed source file selects every test that reaches it; a changed test file selects itself; `test/helpers.js` selects whoever imports it.
   - *Links the graph cannot see* live in a short table: `server/index.js`, `tools/stop-old-server.js`, `tools/port-holders.js` and `start-server.*` select the two slow files; `public/**` and `shared/**` select `server.test.js` (it serves them).
   - *Smoke:* runs when anything under `server/` or `shared/`, or `tools/bot-client.js` / `tools/smoke.js`, changed.
   - *Browser stages:* a table maps changed files to stages. A `public/` or `server/` file with no row runs all stages. `main.js`, `renderer.js`, `index.html` and the CSS map to all stages, so a change to those still costs the full browser pass (about 2.5 min).
   - *Run everything* when `package.json`, the lockfile, `eslint.config.js`, `shared/constants.js` or the runner itself changed, or when a changed path matches nothing. Only `*.md` and `docs/` select nothing.
   - Order: lint, fast unit tests, slow unit tests, smoke, browser; stop at the first failing step. It prints the plan up front and the time per step at the end.
5. **Browser stages must run alone.** `--only x` already runs `join` plus `x`. Every stage has to pass that way; where one leans on an earlier stage, it gets its own setup (`freshRound()` already exists) or declares what it needs. Acceptance: each stage passes when run by itself.
6. **Scripts and docs.** `npm test` stays lint plus all unit tests (fast pass, then slow pass). New: `test:changed` and `test:all` (`npm test`, then smoke, then browser). README's test section describes all three.

## Tests for the runner

`test/changed.test.js` covers the pure selection: a leaf module selects only its test, a core module selects many, an unknown path selects everything, docs select nothing, the extra-links table, and a test file selects itself.

## Expected times

| Run | Time |
|---|---|
| `test:all` | about 5 min (lint 8 s, fast unit 26 s, slow unit ~60 s, smoke 80 s, browser ~2.5 min) |
| a change to one small client module | seconds, plus the stages that exercise it |
| a change to `server/game.js` | about 25 unit tests, smoke and the full browser pass (it has no narrower rule), around 5 min; a narrower server module such as `server/combos.js` runs one stage |
| a change to `renderer.js` or `main.js` | lint, a few tests and the full browser pass, about 3 min |

## Left to the builder

The exact file-to-stage rows (derive them by reading what each stage exercises); the Windows-only GPU detection; the shape of the plan printout.
