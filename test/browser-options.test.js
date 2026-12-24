import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forgivable, renderArgs, selectStages, splitStages, leftOver } from '../tools/browser-options.js';
import { stages as mainStages } from '../tools/browser-stages.js';
import { stages as phoneStages } from '../tools/phone-stages.js';

test('on Windows the browser draws with the graphics chip', () => {
  const args = renderArgs('win32', false);
  assert.ok(args.includes('--use-angle=d3d11') && args.includes('--enable-gpu'));
  assert.ok(!args.some(a => a.includes('swiftshader')));
});
test('software drawing is kept for --software and for other systems', () => {
  for (const args of [renderArgs('win32', true), renderArgs('linux', false), renderArgs('darwin', false)]) {
    assert.ok(args.includes('--use-angle=swiftshader') && args.includes('--enable-unsafe-swiftshader'));
  }
});
test('every way of drawing ignores the GPU blocklist', () => {
  for (const args of [renderArgs('win32', false), renderArgs('win32', true), renderArgs('linux', false)]) assert.ok(args.includes('--ignore-gpu-blocklist'));
});

const fn = () => {};
const names = list => list.map(s => s[0]).join(',');
const sample = () => [['join', fn], ['a', fn], ['b', fn, { needs: ['a'] }], ['c', fn]];
test('a stage brings along what it needs, in the original order', () => {
  assert.equal(names(selectStages(sample(), ['b'])), 'join,a,b');
});
test('without a selection every stage runs', () => {
  assert.equal(names(selectStages(sample(), undefined)), 'join,a,b,c');
});
test('an unknown stage name is refused with the list of real ones', () => {
  assert.throws(() => selectStages(sample(), ['zzz']), /no such stage: zzz; there are: join, a, b, c/);
});
test('a need on a missing stage is refused', () => {
  assert.throws(() => selectStages([['join', fn], ['a', fn, { needs: ['nope'] }]], ['a']), /stage a needs unknown stage nope/);
});
test('stages that need each other do not hang the selection', () => {
  const loop = [['join', fn], ['a', fn, { needs: ['b'] }], ['b', fn, { needs: ['a'] }]];
  assert.equal(names(selectStages(loop, ['a'])), 'join,a,b');
});
test('every need of the real stages is a stage that comes earlier', () => {
  const all = [['join', fn], ...mainStages({}), ...phoneStages({})];
  all.forEach(([name, , options], i) => {
    for (const need of options?.needs ?? []) assert.ok(all.slice(0, i).some(s => s[0] === need), `${name} needs ${need}, which is not an earlier stage`);
  });
});

const chained = () => [['join', fn], ['a', fn], ['b', fn, { needs: ['a'] }], ['c', fn], ['d', fn], ['e', fn, { needs: ['b'] }]];
test('the stages are shared out over several runs: what needs each other stays together, every stage runs once, join in all of them', () => {
  const groups = splitStages(chained(), 2, { a: 5, b: 5, e: 5, c: 9, d: 4 });
  assert.deepEqual(groups, [['a', 'b', 'e'], ['c', 'd']]);
  assert.deepEqual(splitStages(chained(), 9, {}).flat().sort(), ['a', 'b', 'c', 'd', 'e']);
  assert.ok(splitStages(chained(), 9, {}).every(g => g.length), 'no empty run');
});
test('one stage that needs two others brings them into the same run', () => {
  assert.deepEqual(splitStages([['join', fn], ['a', fn], ['b', fn], ['c', fn, { needs: ['a', 'b'] }]], 3, {}), [['a', 'b', 'c']]);
});

test('a run that failed beside others is repeated by itself from the stage that failed; a fault outside the stages repeats all of it', () => {
  assert.deepEqual(leftOver(['a', 'b', 'c'], ['a'], 'b'), ['b', 'c']);
  assert.deepEqual(leftOver(['a', 'b', 'c'], ['a', 'b', 'c'], 'console-errors'), ['a', 'b', 'c']);
  assert.deepEqual(leftOver(['a', 'b'], [], null), ['a', 'b'], 'the browser did not even start');
});
test('a second try is for what the load can cause, not for an error in the page', () => {
  assert.equal(forgivable('BROWSER FAIL: readable: 48 of 50 frames'), true);
  assert.equal(forgivable("BROWSER FAIL: console-errors: A pageerror: Cannot read properties of undefined (reading 'span')"), false);
});
