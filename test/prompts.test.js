import { test } from 'node:test'; import assert from 'node:assert/strict';
import { prompts } from '../public/js/prompts.js';
import { MAP } from '../shared/map.js';
import { sitesOf } from '../shared/sites.js';

const gun = MAP.gatlings[0];
const view = (over = {}, me = {}) => ({
  me: { alive: true, team: 'outlaws', weapons: { knife: {}, revolver: {} }, gatling: null, riding: false, ...me },
  bomb: { state: 'carried', carrier: 2, mine: false, progress: 0 }, snap: { drops: [], horses: [], gatlings: MAP.gatlings.map(() => ({ by: null })) },
  body: { x: 0, y: 0, z: 0 }, level: MAP, phase: 'live', nameOf: () => 'Ada', ...over,
});
const at = (x, y, z) => ({ x, y, z });

test('nothing to do: no prompt and no button', () => {
  const r = prompts(view({ body: at(30, 0, 20) })); assert.equal(r.prompt, ''); assert.equal(r.use, '');
});
test('without dynamite in the game nobody is told about planting', () => {
  for (const team of ['outlaws', 'lawmen']) assert.equal(prompts(view({ bomb: { state: 'none', carrier: null, progress: 0 }, body: at(30, 0, 20) }, { team })).objective, '', team);
});
test('the carrier in the ring may plant', () => {
  const r = prompts(view({ bomb: { state: 'carried', mine: true, progress: 0 }, body: at(sitesOf(MAP)[0].x, 0, sitesOf(MAP)[0].z - 3) }));
  assert.equal(r.prompt, 'Hold E to plant (stand still)'); assert.equal(r.use, 'Plant'); assert.match(r.objective, /carry the dynamite/);
});
test('a lawman at the planted dynamite may defuse', () => {
  const r = prompts(view({ bomb: { state: 'planted', x: 0, y: 0, z: 0, progress: 0 } }, { team: 'lawmen' }));
  assert.equal(r.use, 'Defuse'); assert.equal(r.prompt, 'Hold E to defuse (stand still)');
});
test('a loose gun, a free horse, a free Gatling', () => {
  const drop = view({ body: at(30, 0, 20), snap: { drops: [{ x: 30, z: 20, weapon: 'rifle' }], horses: [], gatlings: [] } }, { weapons: { shotgun: {} } });
  assert.equal(prompts(drop).use, 'Take'); assert.match(prompts(drop).prompt, /^E: take the /);
  const horse = view({ body: at(30, 0, 20), snap: { drops: [], horses: [{ x: 30, y: 0, z: 20, by: null }], gatlings: [] } });
  assert.equal(prompts(horse).use, 'Ride');
  const gatling = view({ body: at(gun.x, gun.y, gun.z) });
  assert.equal(prompts(gatling).use, 'Man');
});
test('mounted: get off the horse, leave the Gatling', () => {
  assert.equal(prompts(view({ body: at(30, 0, 20) }, { riding: true })).use, 'Get off');
  const manned = prompts(view({}, { gatling: { cooling: false, rounds: 12 } }));
  assert.equal(manned.use, 'Leave'); assert.equal(manned.prompt, 'Gatling: 12 rounds · E: leave it');
});
test('the dead have no button', () => {
  assert.equal(prompts(view({ bomb: { state: 'carried', mine: true, progress: 0 }, body: at(sitesOf(MAP)[0].x, 0, sitesOf(MAP)[0].z - 3) }, { alive: false, riding: true })).use, '');
});
