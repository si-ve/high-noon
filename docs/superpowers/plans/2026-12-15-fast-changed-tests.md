# Fast tests: speed fixes and `test:changed` Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the full suite finish in about 5 minutes and add `npm run test:changed`, which runs only what the changes can affect.

**Architecture:** A pure module (`tools/changed.js`) turns a list of changed files into a plan (lint files, unit tests, smoke, browser stages) using a static import graph plus a small rules table (`tools/test-rules.js`). A thin runner (`tools/test.js`) asks git what changed, prints the plan and runs the steps. The browser check gets the real graphics chip and stages that declare what they need, so any stage can run alone.

**Tech Stack:** Node 24 (`node:test`, ESM, no new dependencies), ESLint 10, Playwright/Chromium, git.

**Spec:** `docs/superpowers/specs/2026-12-15-fast-changed-tests-design.md`

## Global Constraints

- Work in a git worktree on a new branch `fast-tests` created from the current HEAD, not in the main folder: the main folder holds unrelated uncommitted work (including `tools/browser-stages.js`). Use `superpowers:using-git-worktrees`; `.worktrees/` is already git-ignored and ESLint-ignored; run `npm ci` in the worktree.
- Commits are local only. Never push (ask first).
- No new dependencies; Node >= 20 syntax; ESM (`"type": "module"`); code must also run on Mac/Linux.
- Chromium on Windows: `--use-angle=d3d11 --enable-gpu` (plus the existing `--ignore-gpu-blocklist`). Other systems keep the swiftshader flags. `--software` or `CHECK_RENDER=software` forces swiftshader.
- Slow unit tests: `test/stop-old-server.test.js`, `test/startup.test.js`. They run in a second pass, `--test-concurrency=1`. `test/syntax.test.js` is deleted.
- "Changed" = files differing from `git merge-base HEAD main` (falling back to `origin/main`, then `HEAD`), plus untracked files. `--wip` = base `HEAD`; `--since <ref>`; `--dry-run` prints the plan only.
- Run everything when: `package.json`, `package-lock.json`, `eslint.config.js`, `shared/constants.js`, `tools/test.js`, `tools/changed.js`, `tools/test-rules.js` changed, or a changed path matches no rule. Only `*.md` and `docs/**` select nothing.
- Step order: lint, fast unit, slow unit, smoke, browser; stop at the first failing step; print the plan first and the seconds per step last.
- `npm test` = lint + all unit tests (fast pass, then slow pass). New scripts `test:changed`, `test:all`.

## Review Focus

- A brand-new file under `public/`, `server/` or `shared/` that no test imports and no rule names: must run every browser stage, never nothing (Task 3).
- A deleted source file: must run everything (its importers cannot be found); a deleted test file selects nothing (Task 3).
- A clean tree, or only docs changed: must print "nothing to run" and exit 0, not run the full suite (Tasks 3, 4).
- Import forms and cycles: side-effect `import './x.js'`, `export * from`, dynamic `import('./x.js')`, and two modules importing each other must not hang or hide a dependent test (Task 3).
- A checkout with no local `main` (fresh clone): falls back to `origin/main`, then `HEAD`, instead of failing (Task 3).

---

### Task 1: Browser check uses the graphics chip; stages can declare `needs`

**Files:**
- Create: `tools/browser-options.js`
- Create: `test/browser-options.test.js`
- Modify: `tools/browser-check.js` (the `chromium.launch` args, the `--only` handling and the stage loop)

**Interfaces:**
- Produces: `renderArgs(platform: string, software: boolean): string[]`
- Produces: `selectStages(stages: Array<[string, Function, { needs?: string[] }?]>, only?: string[]): typeof stages`. With no `only` it returns every stage. Otherwise it returns `join`, every stage in `only` and everything those need (transitively), in the original array order. It throws `no such stage: <names>; there are: <all names>` for an unknown name in `only`, and `stage <a> needs unknown stage <b>` for a bad `needs`. Cyclic `needs` must terminate.

- [ ] **Step 1: Write the failing tests** in `test/browser-options.test.js`:
  - `renderArgs('win32', false)` contains `--use-angle=d3d11` and `--enable-gpu`, not `swiftshader`.
  - `renderArgs('win32', true)` and `renderArgs('linux', false)` contain `--use-angle=swiftshader` and `--enable-unsafe-swiftshader`; all variants contain `--ignore-gpu-blocklist`.
  - `selectStages` on stages `join, a, b(needs a), c`: `only=['b']` yields names `join,a,b`; `only=undefined` yields all four; `only=['zzz']` throws /no such stage: zzz/; a need on a missing stage throws /needs unknown stage/; a↔b cyclic needs return without hanging.
  - Using the real stages (`stages({})` from `tools/browser-stages.js` and `tools/phone-stages.js`, concatenated after a `join` entry): every declared need names a stage that appears earlier in the list.
- [ ] **Step 2: Run** `node --test test/browser-options.test.js`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement `tools/browser-options.js`** with the two functions above (the swiftshader list is the one in `tools/browser-check.js` today).
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Wire it into `tools/browser-check.js`:** `const SOFTWARE = process.argv.includes('--software') || process.env.CHECK_RENDER === 'software'`; launch with `[...renderArgs(process.platform, SOFTWARE), '--autoplay-policy=no-user-gesture-required', ...mute]`; replace the "no such stage" check and the `stages.filter(...)` in the loop with `selectStages(stages, only)` (keep the error reported through the existing `fail`).
- [ ] **Step 6: Verify.** Run `node tools/browser-check.js --only render`. Expected: `stage ok: join`, `stage ok: render`, `BROWSER PASS`, in under 25 s. Run it again with `--software`. Expected: also passes (slower).
- [ ] **Step 7: Commit** `git add tools/browser-options.js test/browser-options.test.js tools/browser-check.js && git commit -m "feat: browser check uses the graphics chip and supports stage needs"`

---

### Task 2: Every browser stage passes when run alone

**Files:**
- Modify: `tools/browser-stages.js`, `tools/phone-stages.js`

**Interfaces:**
- Consumes: the optional third tuple element `{ needs: string[] }` and `selectStages` from Task 1.
- Produces: stage names unchanged. Declared needs: `move`→`buy`; `fire`→`move`; `dead-view`→`move`; `objective`→`dead-view`; `match-end`→`objective`; `big-screen`→`match-end`; `phone-play`→`phone-join`; `phone-ride`→`phone-play`; `phone-screens`→`phone-join`.

- [ ] **Step 1: Add the `needs`** above as a third tuple element, `['move', async () => {...}, { needs: ['buy'] }]`. Do not change the order of stages or what any stage does: a full run must behave as before.
- [ ] **Step 2: Make `calls` self-sufficient:** where it looks up Carol, create her with `game.addPlayer('Carol').player` when she is absent (the `objective` stage normally adds her).
- [ ] **Step 3: Run each stage alone** (about 10 to 15 minutes; run it in the background):
  ```bash
  for s in $(node --input-type=module -e "const a=await import('./tools/browser-stages.js'),p=await import('./tools/phone-stages.js');console.log([...a.stages({}),...p.stages({})].map(s=>s[0]).join(' '))"); do echo "== $s"; node tools/browser-check.js --only $s 2>&1 | tail -1; done
  ```
  Expected: every `==` line is followed by `BROWSER PASS`. For a stage that fails alone, give it a setup of its own (`freshRound()` exists) or a `needs` entry; the likely suspects are `frontier`, `hosting`, `phone-ride` and `settings`. Re-run only the failed ones until all pass.
- [ ] **Step 4: Run the full check** `node tools/browser-check.js`. Expected: `BROWSER PASS` in about 2.5 minutes.
- [ ] **Step 5: Run** `node --test test/browser-options.test.js`. Expected: PASS (the needs-order test now has real data).
- [ ] **Step 6: Commit** `git add tools/browser-stages.js tools/phone-stages.js && git commit -m "test: every browser stage can run alone"`

---

### Task 3: Selection logic and rules

**Files:**
- Create: `tools/test-rules.js` (data only)
- Create: `tools/changed.js`
- Create: `test/changed.test.js`

**Interfaces:**
- Produces from `tools/test-rules.js`: `SLOW_TESTS: string[]`, `RUN_ALL: string[]` (exact paths), `EXTRA_LINKS: Array<[RegExp, string[]]>` (path → tests it selects), `SMOKE_PATHS: RegExp[]`, `STAGE_ROWS: Array<[RegExp, string[]]>` (path → browser stages), `ALL_STAGES_PATHS: RegExp[]`, `IGNORED: RegExp[]`.
- Produces from `tools/changed.js`:
  - `type Plan = { everything: boolean, reasons: string[], lint: string[] | null, fast: string[], slow: string[], smoke: boolean, stages: string[] | 'all' }` (`lint: null` = the whole project; paths are repo-relative with `/`).
  - `parseImports(code: string): string[]` relative specifiers only: `import … from`, `export … from`, `import './x.js'`, `import('./x.js')` with a literal.
  - `loadGraph(root: string): Map<string, string[]>` file → files it imports, over `test/ server/ shared/ public/js/ tools/`.
  - `reachingTests(graph: Map<string, string[]>, files: string[]): Set<string>` every `test/*.test.js` that is, or transitively imports, one of `files`. Must terminate on cycles.
  - `plan(changed: string[], env: { graph: Map<string, string[]>, tests: string[], exists(path: string): boolean }): Plan`
  - `everythingPlan(tests: string[]): Plan`, `unitPlan(tests: string[]): Plan` (lint all, fast and slow, no smoke, no stages)
  - `steps(plan: Plan, opts: { software?: boolean }): Array<{ label: string, args: string[] }>`; `args` are for `process.execPath`
  - `describe(plan: Plan): string[]` the lines printed before running
  - `parseZ(output: string): string[]` splits `git … -z` output on NUL, dropping empties
  - `pickBase(has: (ref: string) => boolean, mergeBase: (ref: string) => string | null): string` merge base with `main`, else with `origin/main`, else `'HEAD'`

**Initial rules data.**
- `SLOW_TESTS`: the two files in the constraints.
- `RUN_ALL`: the exact paths in the constraints.
- `EXTRA_LINKS`: `server/index.js`, `tools/stop-old-server.js`, `tools/port-holders.js`, `start-server.(bat|sh|command)` → both slow tests; `^(public|shared)/` → `test/server.test.js`.
- `SMOKE_PATHS`: `^(server|shared)/`, `^tools/(bot-client|smoke)\.js$`.
- `ALL_STAGES_PATHS`: `^(public|server|shared)/` (the default for a file with no row), `^tools/(browser-check|browser-options|browser-stages|phone-stages)\.js$`.
- `IGNORED`: `\.md$`, `^docs/`.
- `STAGE_ROWS`: `public/(admin.html|js/admin.js)` → `admin-page`; `public/(screen.html|js/screen.js|css/screen.css)` and `server/leaderboard.js` → `big-screen`; `public/(check.html|css/check.css|js/check.js|js/check-logic.js)` → `check-page`; `public/js/(touch|touch-controls).js` and `public/css/touch.css` → `phone-join`, `phone-play`, `phone-ride`, `phone-screens`; `public/js/calls.js` → `calls`; `public/js/buymenu.js` → `buy`, `hosting`, `phone-join`; `server/combos.js` → `combos`; `server/horses.js`, `public/js/horse.js` → `phone-ride`; `server/bomb.js` → `objective`, `match-end`, `explosion`; `server/(whiskey|wanted|kegs).js` → `western`; `server/(lasso|duel|gatling|train|drops).js`, `public/js/(frontier|decor-mine|decor-creek).js` → `frontier`. A changed path with a row gets only that row's stages; if any changed path in the set has no row but matches `ALL_STAGES_PATHS`, the result is `'all'`.

- [ ] **Step 1: Write the failing tests** in `test/changed.test.js` against a small fake graph (`test/a.test.js` → `server/a.js` → `shared/c.js`; `test/b.test.js` → `shared/c.js`; both import `test/helpers.js`; plus the two real slow test names as nodes) with `exists = () => true`:
  - `plan(['server/a.js'])`: fast `['test/a.test.js']`, `smoke` true, `stages` `'all'`, lint `['server/a.js']`, not `everything`.
  - `plan(['shared/c.js'])`: both tests.
  - `plan(['test/b.test.js'])`: fast `['test/b.test.js']`, smoke false, stages `[]`.
  - `plan(['test/helpers.js'])`: both tests.
  - `plan(['README.md', 'docs/x.md'])`: no lint, no tests, no smoke, `stages` `[]`, `reasons` empty.
  - `plan(['weird.bin'])`, `plan(['package.json'])`, `plan(['shared/constants.js'])`: `everything` true with a reason naming the file.
  - `plan(['tools/stop-old-server.js'])`: `slow` has both slow tests.
  - Review Focus: `plan(['public/js/brand-new.js'])` (not in the graph) → `stages` `'all'`; a deleted source file (`exists` false, `server/gone.js`) → `everything`; a deleted `test/old.test.js` → nothing selected, not `everything`.
  - Stage rows: `['public/js/admin.js']` → `['admin-page']`; `['public/js/admin.js', 'public/js/hud.js']` → `'all'`; `['server/combos.js']` → `['combos']` and `smoke` true.
  - `parseImports` finds all four import forms; `reachingTests` terminates on a two-file cycle and still finds the test that imports the cycle.
  - `pickBase`: has `main` → merge base of `main`; no `main` but `origin/main` → that; neither → `'HEAD'`. `parseZ('a\0b c\0')` → `['a', 'b c']`.
  - `steps`: `everythingPlan` gives labels `lint, unit, unit-slow, smoke, browser` in that order, lint args end with `.` and include `--cache`, slow args include `--test-concurrency=1`, browser args have no `--only`; `stages: ['admin-page']` gives `--only admin-page`; `software: true` adds `--software`; an empty plan gives `[]`.
  - Every stage named in `STAGE_ROWS` exists in the real stage list (same loading as Task 1).
- [ ] **Step 2: Run** `node --test test/changed.test.js`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** `tools/test-rules.js` (the data above) and `tools/changed.js`. `plan` applies, per changed path in order: ignored → skip; `RUN_ALL` → everything; deleted `test/*.test.js` → skip; deleted anything else → everything; otherwise collect tests from `reachingTests` plus `EXTRA_LINKS`, smoke from `SMOKE_PATHS`, stages from `STAGE_ROWS` or `'all'`; a path that contributed nothing and is not under `public/ server/ shared/` → everything. Slow tests go into `slow`, the rest into `fast`; lint lists only existing `.js` files, or `null` when everything. `loadGraph` resolves specifiers against the importer and keeps only files that exist. `describe` prints: how many files changed, then one line each for lint, unit (fast and slow counts), smoke yes/no, browser stages (names or "all"), plus the reasons when `everything`.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Run** `npx eslint tools test`. Expected: no output.
- [ ] **Step 6: Commit** `git add tools/test-rules.js tools/changed.js test/changed.test.js && git commit -m "feat: pick the tests a change can affect"`

---

### Task 4: The runner, scripts, lint cache and docs

**Files:**
- Create: `tools/test.js`
- Delete: `test/syntax.test.js`
- Modify: `package.json` (scripts), `README.md` (the Development section), `docs/superpowers/specs/2026-12-15-fast-changed-tests-design.md` (expected-times table)

**Interfaces:**
- Consumes: everything from Task 3, `selectStages`' `--only` and `--software` from Task 1.
- Produces: `node tools/test.js <changed|unit|all> [--wip] [--since <ref>] [--dry-run] [--software]`.

- [ ] **Step 1: Implement `tools/test.js`.** Mode `changed`: choose the base (`--since`, else `HEAD` for `--wip`, else `pickBase` using `git rev-parse --verify --quiet` and `git merge-base`), list files with `git diff --name-only -z --no-renames <base>` plus `git ls-files -z --others --exclude-standard`, and call `plan(...)`. Mode `unit`: `unitPlan`. Mode `all`: `everythingPlan`. Test files come from a listing of `test/*.test.js`. Print `describe(plan)`; if `steps` is empty print `Nothing to run: no change affects a test.` and exit 0; with `--dry-run` stop there. Otherwise run each step with `spawnSync(process.execPath, args, { stdio: 'inherit', cwd: root })`, timing it; on the first non-zero exit print `FAILED: <label>` and exit with that code; at the end print `label: seconds` lines and `ALL PASSED`.
- [ ] **Step 2: Scripts.** In `package.json`: `"lint": "eslint . --cache --cache-location node_modules/.cache/eslint/"`, `"test": "node tools/test.js unit"`, `"test:changed": "node tools/test.js changed"`, `"test:all": "node tools/test.js all"`. Delete `test/syntax.test.js` (lint parses every browser module).
- [ ] **Step 3: Verify the dry runs.** In the worktree, with a clean tree: `node tools/test.js changed --wip --dry-run`. Expected: `Nothing to run`, exit 0. Append a blank line to `public/js/admin.js` and run it again. Expected: lint `public/js/admin.js`, no unit tests, smoke no, browser `admin-page`. Then `node tools/test.js changed --wip` and expect `ALL PASSED` in under a minute. Revert the blank line.
- [ ] **Step 4: Verify the full runs.** `npm test` (expected: lint, then fast pass, then slow pass, `ALL PASSED`, about 1.5 minutes, no failing tests). Then `npm run test:all` (expected: `ALL PASSED`, about 5 minutes). Record the per-step seconds.
- [ ] **Step 5: Docs.** README Development section: describe `npm test`, `npm run test:changed` (with `--wip`, `--since`, `--dry-run`), `npm run test:all`, and that `check:browser` uses the graphics chip on Windows and takes `--software`. In the design doc's expected-times table, correct the `server/game.js` row: it has no narrower browser rule, so it runs about 25 unit tests, smoke and the full browser pass (about 5 minutes); narrower server modules such as `server/combos.js` run one stage.
- [ ] **Step 6: Commit** `git add tools/test.js package.json README.md docs && git rm test/syntax.test.js && git commit -m "feat: test:changed runner, lint cache, slow tests apart"`

---

## Self-review

- **Spec coverage:** GPU flags and `--software` (Task 1); lint cache and changed-only lint (Tasks 3, 4); slow pass and `syntax.test.js` removal (Task 4); runner with base, `--wip`, `--since`, `--dry-run`, ordering, timings (Tasks 3, 4); import graph, extra links, smoke rule, stage rows, run-everything list, docs-only (Task 3); stages that run alone (Task 2); scripts and README (Task 4); tests for the selection (Task 3). Left to the builder as the spec says: exact stage rows beyond the initial table, plan printout wording.
- **One correction to the spec:** its expected-times table gave `server/game.js` about 2 minutes, but its own rule ("a file with no row runs all stages") makes it about 5. Task 4 fixes the table.
- **Types:** `Plan`, `steps`, `describe`, `pickBase`, `parseZ`, `selectStages` and `renderArgs` are named the same wherever they are used.
