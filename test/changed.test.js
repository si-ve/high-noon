import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseImports, reachingTests, plan, everythingPlan, unitPlan, steps, describe, parseZ, pickBase } from '../tools/changed.js';
import { NETWORK_TESTS, STAGE_ROWS } from '../tools/test-rules.js';
import fs from 'node:fs';
import { stages as mainStages } from '../tools/browser-stages.js';
import { stages as phoneStages } from '../tools/phone-stages.js';

// test/a.test.js -> server/a.js -> shared/c.js <- test/b.test.js; both tests use test/helpers.js
const graph = new Map([
  ['test/a.test.js', ['test/helpers.js', 'server/a.js']],
  ['test/b.test.js', ['test/helpers.js', 'shared/c.js']],
  ['test/server.test.js', []],
  ['test/stop-old-server.test.js', []],
  ['test/startup.test.js', ['server/index.js']],
  ['test/helpers.js', []],
  ['server/a.js', ['shared/c.js']],
  ['server/index.js', []],
  ['shared/c.js', []],
  ['tools/stop-old-server.js', []],
]);
const tests = [...graph.keys()].filter(f => /^test\/.*\.test\.js$/.test(f));
const env = (exists = () => true) => ({ graph, tests, exists });

test('a module only one test reaches selects that test, the smoke match and every browser stage', () => {
  const p = plan(['server/a.js'], env());
  assert.deepEqual(p.fast, ['test/a.test.js']);
  assert.deepEqual(p.slow, []);
  assert.equal(p.smoke, true);
  assert.equal(p.stages, 'all');
  assert.deepEqual(p.lint, ['server/a.js']);
  assert.equal(p.everything, false);
});
test('a module many tests reach selects them all, and the test that serves shared files', () => {
  assert.deepEqual(plan(['shared/c.js'], env()).fast, ['test/a.test.js', 'test/b.test.js', 'test/server.test.js']);
});
test('a test file selects itself and nothing else', () => {
  const p = plan(['test/b.test.js'], env());
  assert.deepEqual(p.fast, ['test/b.test.js']);
  assert.equal(p.smoke, false);
  assert.deepEqual(p.stages, []);
  assert.deepEqual(p.lint, ['test/b.test.js']);
});
test('a helper selects the tests that use it', () => {
  const p = plan(['test/helpers.js'], env());
  assert.deepEqual(p.fast, ['test/a.test.js', 'test/b.test.js']);
  assert.deepEqual(p.stages, []);
});
test('notes and docs select nothing', () => {
  const p = plan(['README.md', 'docs/superpowers/x.md'], env());
  assert.deepEqual([p.fast, p.slow, p.lint, p.stages, p.reasons], [[], [], [], [], []]);
  assert.equal(p.smoke, false);
  assert.equal(p.everything, false);
});
test('a path no rule knows, and files that change how every test runs, select everything and say why', () => {
  for (const file of ['weird.bin', 'package.json', 'package-lock.json', 'eslint.config.js', 'shared/constants.js', 'tools/test.js', 'tools/changed.js', 'tools/test-rules.js']) {
    const p = plan([file], env());
    assert.equal(p.everything, true, file);
    assert.ok(p.reasons.some(r => r.includes(file)), file);
    assert.equal(p.lint, null);
    assert.equal(p.smoke, true);
    assert.equal(p.stages, 'all');
    assert.deepEqual([...p.fast, ...p.slow].sort(), [...tests].sort());
  }
});
test('the scripts and files the slow tests drive select the slow tests', () => {
  for (const file of ['tools/stop-old-server.js', 'start-server.bat', 'start-server.sh', 'start-server.command', 'server/index.js']) {
    const p = plan([file], env());
    assert.deepEqual(p.slow, ['test/startup.test.js', 'test/stop-old-server.test.js'], file);
    assert.ok(!p.fast.includes('test/startup.test.js'));
  }
});
test('the page that names the game is checked by the tests that look for a running server', () => {
  for (const file of ['server/http.js', 'public/index.html']) assert.deepEqual(plan([file], env()).slow, ['test/startup.test.js', 'test/stop-old-server.test.js'], file);
});
test('the touch module also runs the device check page, which imports it', () => {
  assert.ok(plan(['public/js/touch.js'], env()).stages.includes('check-page'));
  assert.ok(!plan(['public/js/touch-controls.js'], env()).stages.includes('check-page'));
});
test('a new file in a folder the game serves runs every browser stage', () => {
  const p = plan(['public/js/brand-new.js'], env());
  assert.equal(p.stages, 'all');
  assert.deepEqual(p.fast, ['test/server.test.js']);
  assert.equal(p.smoke, false);
});
test('a deleted source file selects everything; a deleted test file selects nothing', () => {
  const gone = plan(['server/gone.js'], env(f => f !== 'server/gone.js'));
  assert.equal(gone.everything, true);
  assert.ok(gone.reasons.some(r => r.includes('server/gone.js')));
  const old = plan(['test/old.test.js'], env(f => f !== 'test/old.test.js'));
  assert.equal(old.everything, false);
  assert.deepEqual([old.fast, old.slow, old.lint, old.stages], [[], [], [], []]);
});
test('a file with a row runs only its browser stages, unless another changed file has none', () => {
  assert.deepEqual(plan(['public/js/admin.js'], env()).stages, ['admin-page', 'modes']);
  assert.equal(plan(['public/js/admin.js', 'public/js/hud.js'], env()).stages, 'all');
  const combos = plan(['server/combos.js'], env());
  assert.deepEqual(combos.stages, ['combos']);
  assert.equal(combos.smoke, true);
});
test('the browser tools themselves run every stage but not the smoke match', () => {
  const p = plan(['tools/browser-check.js'], env());
  assert.equal(p.stages, 'all');
  assert.equal(p.smoke, false);
  assert.deepEqual(p.fast, []);
});
test('every stage the rules name is a real stage', () => {
  const real = ['join', ...mainStages({}).map(s => s[0]), ...phoneStages({}).map(s => s[0])];
  for (const [, names] of STAGE_ROWS) for (const n of names) assert.ok(real.includes(n), `no stage ${n}`);
});

test('imports are found in every form', () => {
  const code = [
    "import a from './a.js';", "import { b,\n  c } from '../b.js';", "import './side.js';", "export * from './all.js';", "export { d } from './d.js';",
    "const m = await import('./dyn.js');", "import ws from 'ws';", "import fs from 'node:fs';",
  ].join('\n');
  assert.deepEqual(parseImports(code).sort(), ['../b.js', './a.js', './all.js', './d.js', './dyn.js', './side.js']);
});
test('two modules that import each other do not hang the search, and their dependent test is found', () => {
  const loop = new Map([['test/x.test.js', ['m/one.js']], ['m/one.js', ['m/two.js']], ['m/two.js', ['m/one.js']]]);
  assert.deepEqual([...reachingTests(loop, ['m/two.js'])], ['test/x.test.js']);
});

test('the base is the merge base with origin/main (so unpushed commits on main count), then main, then HEAD', () => {
  const merge = ref => `base-of-${ref}`;
  assert.equal(pickBase(ref => ref === 'main' || ref === 'origin/main', merge), 'base-of-origin/main');
  assert.equal(pickBase(ref => ref === 'main', merge), 'base-of-main');
  assert.equal(pickBase(() => false, merge), 'HEAD');
});
test('when the merge base cannot be worked out the ref itself is the base', () => {
  assert.equal(pickBase(ref => ref === 'origin/main', () => null), 'origin/main');
});
test('git output separated by NUL is split without losing names with spaces', () => {
  assert.deepEqual(parseZ('a.js\0dir/b c.js\0'), ['a.js', 'dir/b c.js']);
  assert.deepEqual(parseZ(''), []);
});

const labels = list => list.map(s => s.label);
test('everything is eight steps in order: lint, the types of server and browser code, unit, network, slow unit, smoke, browser', () => {
  const list = steps(everythingPlan(tests), {});
  assert.deepEqual(labels(list), ['lint', 'types', 'types-browser', 'unit', 'unit-network', 'unit-slow', 'smoke', 'browser']);
  const [lint, types, typesBrowser, unit, network, slow, , browser] = list;
  assert.ok(types.args.includes('tsconfig.json') && typesBrowser.args.includes('tsconfig.browser.json'));
  assert.ok(network.args.includes('test/server.test.js') && !unit.args.includes('test/server.test.js'));
  assert.ok(lint.args.includes('--cache') && lint.args.at(-1) === '.');
  assert.ok(slow.args.includes('--test-concurrency=1'));
  assert.ok(!browser.args.includes('--only'));
});
test('the unit plan has no smoke match and no browser', () => {
  assert.deepEqual(labels(steps(unitPlan(tests), {})), ['lint', 'types', 'types-browser', 'unit', 'unit-network', 'unit-slow']);
});
test('every test that opens real connections is on the list of those that must not fight over the processor', () => {
  const dir = new URL('.', import.meta.url), opens = fs.readdirSync(dir).filter(f => f.endsWith('.test.js') && f !== 'changed.test.js' && /startServer\(|new WebSocket\(/.test(fs.readFileSync(new URL(f, dir), 'utf8')));
  assert.deepEqual(opens.map(f => `test/${f}`).filter(f => !NETWORK_TESTS.includes(f) && !/startup|stop-old/.test(f)), []);
});
test('chosen stages become --only, and --software is passed on', () => {
  const p = { ...unitPlan(tests), lint: [], fast: [], slow: [], stages: ['admin-page', 'calls'] };
  assert.deepEqual(steps(p, {}).map(s => s.args), [['tools/browser-check.js', '--only', 'admin-page,calls']]);
  assert.deepEqual(steps(p, { software: true })[0].args, ['tools/browser-check.js', '--only', 'admin-page,calls', '--software']);
});
test('lint checks only the changed files, and a plan with nothing to do has no steps', () => {
  const p = plan(['test/b.test.js'], env());
  assert.deepEqual(steps(p, {})[0].args.slice(-1), ['test/b.test.js']);
  assert.deepEqual(steps(plan(['README.md'], env()), {}), []);
});
test('the printed plan names the stages and the reason for running everything', () => {
  assert.match(describe(plan(['public/js/admin.js'], env())).join('\n'), /browser.*admin-page/);
  assert.match(describe(plan(['weird.bin'], env())).join('\n'), /weird\.bin/);
});
