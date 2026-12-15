// npm test | npm run test:changed | npm run test:all
//   node tools/test.js unit                       lint and every unit test (the heavy ones in a pass of their own)
//   node tools/test.js changed [--wip] [--since <ref>] [--dry-run]
//                                                 only what the changed files can affect (see tools/changed.js)
//   node tools/test.js all                        unit, then the smoke match, then the browser check
// "Changed" is everything that differs from where this branch left main, plus new files; --wip means only what is not
// committed yet. Add --software to draw the browser check in software, --dry-run to print the plan and stop.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, everythingPlan, loadGraph, parseZ, pickBase, plan, steps, unitPlan } from './changed.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [mode, ...flags] = process.argv.slice(2);
const flag = name => flags.includes(name);
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
const tests = fs.readdirSync(path.join(root, 'test')).filter(f => f.endsWith('.test.js')).map(f => `test/${f}`);

let chosen;
if (mode === 'unit') chosen = unitPlan(tests);
else if (mode === 'all') chosen = everythingPlan(tests);
else if (mode === 'changed') {
  const since = flags[flags.indexOf('--since') + 1];
  const has = ref => { try { git('rev-parse', '--verify', '--quiet', ref); return true; } catch { return false; } };
  const mergeBase = ref => { try { return git('merge-base', 'HEAD', ref).trim(); } catch { return null; } };
  const base = flag('--since') ? since : flag('--wip') ? 'HEAD' : pickBase(has, mergeBase);
  if (!base || !has(base)) { console.error(`--since needs a commit or branch that exists (got ${since})`); process.exit(2); }
  const changed = [...new Set([...parseZ(git('diff', '--name-only', '-z', '--no-renames', base)), ...parseZ(git('ls-files', '-z', '--others', '--exclude-standard'))])];
  console.log(`${changed.length} file(s) changed since ${base === 'HEAD' ? 'the last commit' : base.slice(0, 8)}`);
  chosen = plan(changed, { graph: loadGraph(root), tests, exists: f => fs.existsSync(path.join(root, f)) });
} else { console.error('usage: node tools/test.js <unit|changed|all> [--wip] [--since <ref>] [--dry-run] [--software]'); process.exit(2); }

const todo = steps(chosen, { software: flag('--software') });
console.log(describe(chosen).join('\n'));
if (!todo.length) { console.log('Nothing to run: no change affects a test.'); process.exit(0); }
if (flag('--dry-run')) process.exit(0);

const took = [];
for (const step of todo) {
  console.log(`\n=== ${step.label}`);
  const start = Date.now();
  const { status } = spawnSync(process.execPath, step.args, { stdio: 'inherit', cwd: root });
  took.push(`${step.label}: ${Math.round((Date.now() - start) / 1000)} s`);
  if (status !== 0) { console.log(`\nFAILED: ${step.label} (${took.join(', ')})`); process.exit(status ?? 1); }
}
console.log(`\nALL PASSED (${took.join(', ')})`);
