// Which checks a set of changed files needs. Pure apart from loadGraph, so tools/test.js and test/changed.test.js share it.
// A Plan is { everything, reasons, lint, fast, slow, smoke, stages }: lint is a list of files (null = the whole project),
// fast and slow are unit test files, stages is a list of browser stage names or 'all'.
import fs from 'node:fs';
import path from 'node:path';
import { ALL_STAGES_PATHS, EXTRA_LINKS, IGNORED, NETWORK_TESTS, RUN_ALL, SLOW_TESTS, SMOKE_PATHS, STAGE_ROWS } from './test-rules.js';

const IS_TEST = /^test\/.*\.test\.js$/;
const STATIC = /\b(?:import|export)\s+(?:[^'"()]*?\sfrom\s+)?['"](\.{1,2}\/[^'"]+)['"]/g;
const DYNAMIC = /\bimport\s*\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g;

// The relative modules a source file pulls in (a mention inside a comment or a string only selects a few tests too many).
export function parseImports(code) {
  return [...[...code.matchAll(STATIC)], ...[...code.matchAll(DYNAMIC)]].map(m => m[1]);
}

// file -> the files it imports, for the folders that hold code. Paths are relative to root, with "/".
export function loadGraph(root) {
  const graph = new Map();
  for (const dir of ['test', 'server', 'shared', 'public/js', 'tools']) {
    if (!fs.existsSync(path.join(root, dir))) continue;
    for (const name of fs.readdirSync(path.join(root, dir)).filter(f => f.endsWith('.js'))) {
      const file = `${dir}/${name}`;
      const imports = parseImports(fs.readFileSync(path.join(root, file), 'utf8'))
        .map(spec => path.posix.normalize(path.posix.join(path.posix.dirname(file), spec)))
        .filter(p => fs.existsSync(path.join(root, p)));
      graph.set(file, imports);
    }
  }
  return graph;
}

// Every test file that is one of `files` or imports one of them, however indirectly.
export function reachingTests(graph, files) {
  const importers = new Map();
  for (const [file, imports] of graph) for (const i of imports) (importers.get(i) ?? importers.set(i, []).get(i)).push(file);
  const seen = new Set(files), queue = [...files];
  while (queue.length) for (const up of importers.get(queue.pop()) ?? []) if (!seen.has(up)) { seen.add(up); queue.push(up); }
  return new Set([...seen].filter(f => IS_TEST.test(f)));
}

const split = tests => ({ fast: tests.filter(t => !SLOW_TESTS.includes(t)).sort(), slow: tests.filter(t => SLOW_TESTS.includes(t)).sort() });
export const everythingPlan = tests => ({ everything: true, reasons: [], lint: null, ...split(tests), smoke: true, stages: 'all' });
export const unitPlan = tests => ({ everything: false, reasons: [], lint: null, ...split(tests), smoke: false, stages: [] });

export function plan(changed, { graph, tests, exists }) {
  const picked = new Set(), stages = new Set(), lint = [], reasons = [];
  let smoke = false, allStages = false;
  for (const file of [...new Set(changed)].sort()) {
    if (IGNORED.some(r => r.test(file))) continue;
    if (RUN_ALL.includes(file)) { reasons.push(`${file} changes how every test runs`); continue; }
    if (!exists(file)) {
      if (!IS_TEST.test(file)) reasons.push(`${file} was deleted, so what depended on it cannot be known`);
      continue;
    }
    if (file.endsWith('.js')) lint.push(file);
    let known = false;
    for (const t of reachingTests(graph, [file])) { picked.add(t); known = true; }
    for (const [re, linked] of EXTRA_LINKS) if (re.test(file)) { known = true; for (const t of linked) if (tests.includes(t)) picked.add(t); }
    if (SMOKE_PATHS.some(re => re.test(file))) { smoke = true; known = true; }
    const rows = STAGE_ROWS.filter(([re]) => re.test(file));
    if (rows.length) { for (const [, names] of rows) names.forEach(n => stages.add(n)); known = true; }
    else if (ALL_STAGES_PATHS.some(re => re.test(file))) { allStages = true; known = true; }
    if (!known) reasons.push(`${file} matches no rule`);
  }
  if (reasons.length) return { ...everythingPlan(tests), reasons };
  return { everything: false, reasons, lint, ...split([...picked]), smoke, stages: allStages ? 'all' : [...stages].sort() };
}

// The commands to run, in order, each for node itself. An empty list means nothing needs running.
export function steps(p, { software = false } = {}) {
  const list = [];
  const eslint = ['node_modules/eslint/bin/eslint.js', '--cache', '--cache-location', 'node_modules/.cache/eslint/'];
  if (p.lint === null) list.push({ label: 'lint', args: [...eslint, '.'] });
  else if (p.lint.length) list.push({ label: 'lint', args: [...eslint, ...p.lint] });
  if (p.lint === null || p.lint.some(f => /^(shared|server|public\/js)\//.test(f))) for (const [label, project] of [['types', 'tsconfig.json'], ['types-browser', 'tsconfig.browser.json']]) list.push({ label, args: ['node_modules/typescript/bin/tsc', '-p', project] });
  const [network, fast] = [true, false].map(on => p.fast.filter(t => NETWORK_TESTS.includes(t) === on));
  if (fast.length) list.push({ label: 'unit', args: ['--test', ...fast] });
  if (network.length) list.push({ label: 'unit-network', args: ['--test', '--test-concurrency=3', ...network] });
  if (p.slow.length) list.push({ label: 'unit-slow', args: ['--test', '--test-concurrency=1', ...p.slow] });
  if (p.smoke) list.push({ label: 'smoke', args: ['tools/smoke.js'] });
  if (p.stages === 'all' || p.stages.length) {
    list.push({ label: 'browser', args: ['tools/browser-check.js', ...(p.stages === 'all' ? [] : ['--only', p.stages.join(',')]), ...(software ? ['--software'] : [])] });
  }
  return list;
}

export function describe(p) {
  const lines = [];
  if (p.reasons.length) lines.push('Running everything:', ...p.reasons.map(r => `  - ${r}`));
  lines.push(`lint:    ${p.lint === null ? 'the whole project' : p.lint.length ? `${p.lint.length} file(s)` : 'none'}`);
  lines.push(`unit:    ${p.fast.length} test file(s), then ${p.slow.length} slow one(s)`);
  lines.push(`smoke:   ${p.smoke ? 'yes' : 'no'}`);
  lines.push(`browser: ${p.stages === 'all' ? 'all stages' : p.stages.length ? `stages ${p.stages.join(', ')} (and what they need)` : 'no stages'}`);
  return lines;
}

export const parseZ = output => output.split('\0').filter(Boolean);

// The commit "what changed" is measured from: where this branch left main. origin/main comes first: on main itself the
// merge base with the local main is HEAD, which would hide every commit that is not pushed yet.
export function pickBase(has, mergeBase) {
  for (const ref of ['origin/main', 'main']) if (has(ref)) return mergeBase(ref) ?? ref;
  return 'HEAD';
}
