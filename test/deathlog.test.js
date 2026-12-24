// Where people die, kept for the map viewer (/maps): one line per death, no names.
import { test, after } from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { Game } from '../server/game.js';
import { createDeathLog, MAX_DEATH_BYTES } from '../server/deathlog.js';
import { startServer } from '../server/index.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'highnoon-deaths-')); after(() => fs.rmSync(dir, { recursive: true, force: true }));
const who = (team, x, z, more = {}) => ({ name: 'Ann', token: 'secret', team, x, y: 0, z, ...more });

test('a death is kept with its place, the place it came from, the weapon and the side, and without a name', () => {
  const file = path.join(dir, 'sub', 'deaths.jsonl'), log = createDeathLog(file);
  log.note('gulch', who('outlaws', 1.234, -5.678), who('lawmen', 10, 2.04, { bot: true }), 'rifle');
  log.note('mine', who('lawmen', 0, 0, { bot: true }), null, 'train');
  assert.deepEqual(createDeathLog(file).of('gulch'), [{ map: 'gulch', team: 'outlaws', at: [1.2, 0, -5.7], from: [10, 0, 2], weapon: 'rifle' }], 'read back by another start of the server');
  assert.deepEqual(log.of('mine'), [{ map: 'mine', team: 'lawmen', at: [0, 0, 0], weapon: 'train', bot: true }]);
  assert.ok(!/Ann|secret/.test(fs.readFileSync(file, 'utf8')));
});
test('without a file the deaths stay in memory, and a damaged line costs only itself', () => {
  const log = createDeathLog(null); log.note('gulch', who('outlaws', 1, 1), null, 'knife'); assert.equal(log.of('gulch').length, 1); assert.deepEqual(log.of('creek'), []);
  const file = path.join(dir, 'damaged.jsonl'); createDeathLog(file).note('gulch', who('outlaws', 1, 1), null, 'knife');
  fs.appendFileSync(file, '{"map":"gul\nnull\n{"map":"gulch"}\n'); createDeathLog(file).note('gulch', who('outlaws', 2, 1), null, 'knife');
  assert.deepEqual(createDeathLog(file).of('gulch').map(d => d.at[0]), [1, 2]);
});
test('a full file makes room by keeping only one older one', () => {
  const file = path.join(dir, 'full.jsonl'), log = createDeathLog(file); log.note('gulch', who('outlaws', 1, 1), null, 'knife');
  fs.appendFileSync(file, ' '.repeat(MAX_DEATH_BYTES) + '\n'); log.note('gulch', who('outlaws', 2, 1), null, 'knife');
  assert.ok(fs.statSync(file).size < 500); assert.deepEqual(log.of('gulch').map(d => d.at[0]), [1, 2], 'both files count');
});
test('the game reports the deaths of a match, not those of the warm-up', () => {
  const game = new Game({ config: { freezeTime: 0.1 } }), seen = []; game.onDeath = (...d) => seen.push(d);
  const a = game.addPlayer('A').player, b = game.addPlayer('B').player; game.applyDamage(a, b, 999, false, 'rifle'); assert.equal(seen.length, 0);
  game.startMatch(); for (let i = 0; i < 30; i++) game.tick(1 / 30);
  game.applyDamage(a, b, 999, false, 'rifle');
  assert.deepEqual(seen.map(([map, victim, killer, weapon]) => [map, victim.id, killer.id, weapon]), [['gulch', b.id, a.id, 'rifle']]);
});
test('the page and its data are for the host\'s own machine', async () => {
  const srv = await startServer({ port: 0, host: '127.0.0.1', log: () => {} }); after(() => srv.close());
  const get = (url, headers = {}) => fetch(`http://127.0.0.1:${srv.port}${url}`, { headers });
  srv.game.onDeath('creek', who('outlaws', 3, 4), null, 'knife');
  assert.equal((await (await get('/api/admin/deaths?map=creek')).json())[0].at[0], 3); assert.deepEqual(await (await get('/api/admin/deaths')).json(), []);
  assert.match(await (await get('/maps')).text(), /mapview\.bundle\.js/);
  for (const url of ['/maps', '/api/admin/deaths?map=creek']) assert.equal((await get(url, { 'x-forwarded-for': '10.0.0.9' })).status, 403, url);
});
