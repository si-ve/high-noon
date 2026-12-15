import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderArgs, selectStages } from '../tools/browser-options.js';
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
