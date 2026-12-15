import { test } from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs';
import { MAPS } from '../shared/maps.js';
import { surfaceOf } from '../public/js/surfaces.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../public/art/manifest.json', import.meta.url)));
const solid = map => map.boxes.filter(b => b.kind !== 'keg');

test('every surface the game asks for is a tile that exists in public/art', () => {
  for (const map of Object.values(MAPS)) for (const b of solid(map)) {
    const s = surfaceOf(b); if (!s) continue;
    assert.ok(manifest[s.tile]?.kind === 'tile', `${map.id}: ${b.kind} ${b.color} wants "${s.tile}"`);
    assert.ok(s.metres > 0 && s.metres < 10, `${map.id}: ${s.tile} repeats every ${s.metres} m`);
  }
});

// The gaps list: a box without a surface keeps the old procedural look. Dusty Gulch, the map built for the art, has none.
test('no box of Dusty Gulch is left without a painted surface', () => {
  const bare = solid(MAPS.gulch).filter(b => !surfaceOf(b)).map(b => `${b.kind} ${b.color}`);
  assert.deepEqual([...new Set(bare)], []);
});

test('the warm and the cool half keep different colours under the same tile', () => {
  assert.equal(surfaceOf({ kind: 'building', color: '#6b4423' }).tile, 'planks');       // north: wood
  assert.equal(surfaceOf({ kind: 'building', color: '#6f6a60' }).tile, 'stone-blocks');  // south: stone
  assert.equal(surfaceOf({ kind: 'rock', color: '#123456' }).tile, 'rock');              // a colour nobody listed falls back to the kind
});
