import { test } from 'node:test'; import assert from 'node:assert/strict';
import { recordPositions, rewound } from '../server/lagcomp.js';
import { rosterOf, snapshotFor, spectatorSnapshot, worldSnapshot } from '../server/views.js';
import { keyRemap } from '../public/js/overlays.js';
import { MAX_REWIND } from '../shared/constants.js';
import { newGame, place } from './helpers.js';

test('rewound: a shot looks at where the target was, between two remembered positions', () => {
  const g = newGame(), a = g.addPlayer('A').player, b = g.addPlayer('B').player;
  place(b, 0, 0); g.time = 10; recordPositions(g);
  place(b, 4, 0); g.time = 10.2; recordPositions(g);
  g.time = 10.2;
  const at = viewTime => rewound(g, viewTime).find(p => p.id === b.id);
  assert.equal(at(10.1).x, 2, 'halfway');
  assert.equal(at(10.2).x, 4, 'no rewind for a shot of the present');
  assert.equal(at(Number.NaN).x, 4, 'nonsense means the present');
  assert.ok(a);
});

test('rewound: never further back than MAX_REWIND, whatever the client claims', () => {
  const g = newGame(), b = g.addPlayer('B').player;
  for (let k = 0; k <= 20; k++) { g.time = k * 0.1; place(b, k, 0); recordPositions(g); }
  g.time = 2.0;
  const x = rewound(g, 0).find(p => p.id === b.id).x;
  assert.ok(Math.abs(x - (2.0 - MAX_REWIND) * 10) < 1e-6, `looked back to x=${x}`);
});

test('the roster tells names, scores and money; the snapshot rows tell only what everybody may see', () => {
  const g = newGame(), a = g.addPlayer('Ann', 'secret-token').player; g.addPlayer('Ben');
  const row = rosterOf(g).find(r => r.name === 'Ann');
  assert.deepEqual(Object.keys(row).sort(), ['alive', 'deaths', 'defuses', 'id', 'kills', 'money', 'name', 'plants', 'team']);
  const world = worldSnapshot(g);
  assert.ok(world.players.every(p => !('money' in p) && !('hp' in p) && !('token' in p) && !('name' in p)));
  assert.ok(!JSON.stringify(world).includes('secret-token'));
  assert.equal(snapshotFor(g, a.id).me.money, a.money);
  assert.equal(snapshotFor(g, 9999), null);
});

test('the big screen never learns who carries the dynamite, nor does it get a "me"', () => {
  const g = newGame(); g.addPlayer('Ann'); g.addPlayer('Ben');
  const view = spectatorSnapshot(g);
  assert.equal(view.me, undefined);
  assert.ok(!('carrier' in (view.bomb ?? {})) || view.bomb.carrier == null);
});

test('keyRemap: a key moved to another action stands for the default key of that action, a key given away means nothing', () => {
  assert.deepEqual(keyRemap({}), {});
  const map = keyRemap({ forward: 'ArrowUp' });
  assert.equal(map.ArrowUp, 'KeyW');
  assert.equal(map.KeyW, 'Unbound');
});
