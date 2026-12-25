// The help on a phone stays fair to whoever plays with a mouse. Change the help, a gun or the way people move, and this says what it did.
// `npm run fairness` says it in detail; the rules (F1 to F8) are in docs/superpowers/specs/2026-12-25-follow-aim-design.md.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { createAutoFire } from '../public/js/autofire.js';
import { complaints, corner, createWorld, measure, overall, winRates } from '../tools/fairness.js';

const m = measure({ trials: 60, kinds: ['thumb'] });
test('a phone never beats a mouse in hands that are just as good, and its help is worth having', () => {
  assert.deepEqual(complaints(m), []);
});
test('the made-up people fit the first game night, when a phone had 0.59 kills for each death and a computer 1.75', () => {
  const won = overall(m.night.thumb); assert.ok(won > 0.15 && won < 0.32, `a phone won ${won}`);
});
test('two mice in equally good hands are even, and a better hand wins', () => {
  const world = createWorld(), even = overall(winRates(world, { hand: 'mouse' }, { hand: 'mouse' }, 60)), better = overall(winRates(world, { hand: 'mouse', skill: 'strong' }, { hand: 'mouse' }, 60));
  assert.ok(Math.abs(even - 0.5) < 0.08, `even: ${even}`); assert.ok(better > 0.6, `better: ${better}`);
});
test('a gun that fires by itself after 60 ms holds a corner better than a mouse, one that waits 150 ms does not', () => {
  const world = createWorld(), mouse = corner(world, { mouse: true, trials: 200 }), quick = corner(world, { fires: () => createAutoFire(60), trials: 200 }), usual = corner(world, { trials: 200 });
  assert.ok(quick > mouse + 0.1 && usual < mouse, `mouse ${mouse}, after 60 ms ${quick}, as it is ${usual}`);
});
test('every rule complains when it is broken, and only then', () => {
  const flat = v => [v, v, v, v, v], phone = rates => ({ phone: { thumb: { mid: { average: rates } } } });
  const fair = { trials: 1000, ...phone(flat(0.4)), lazy: { mid: { rests: flat(0.03), shakes: flat(0.1) } }, skill: { mid: flat(0.7) }, corner: { phone: 0.1, mouse: 0.7 } };
  const broken = change => complaints({ ...fair, ...change }).map(text => text.slice(0, 2));
  assert.deepEqual(broken({}), []);
  assert.deepEqual(broken(phone(flat(0.54))), ['F1'], 'more than half of all duels');
  assert.deepEqual(broken(phone([0.2, 0.3, 0.4, 0.4, 0.65])), ['F1'], 'too many at a single distance');
  assert.deepEqual(broken(phone(flat(0.25))), ['F2'], 'help that does not help');
  assert.deepEqual(broken({ lazy: { mid: { rests: flat(0.2), shakes: flat(0.1) } } }), ['F3'], 'a thumb that rests');
  assert.deepEqual(broken({ skill: { mid: flat(0.5) } }), ['F4'], 'skill that does not count');
  assert.deepEqual(broken({ corner: { phone: 0.9, mouse: 0.7 } }), ['F5'], 'a corner held better than with a mouse');
  assert.deepEqual(broken({ lazy: { mid: { rests: flat(0.03), shakes: flat(0.25) } } }), ['F8'], 'a thumb that only shakes');
});
