// What a player can read at a glance: where a sound came from, who is on which side, and text of a size that suits their eyes.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createSoundArcs } from '../public/js/soundarcs.js';
import { TEAM_LOOK, makeCowboy, makeHat, teamColors } from '../public/js/cowboy.js';
import { TEAM_MARKS } from '../shared/constants.js';
import { createHazardView } from '../public/js/hazardview.js';
import { puffPath, turnToward } from '../public/js/logic.js';
import { stages } from '../tools/browser-stages.js';
import * as THREE from 'three';

const ME = [0, 1.6, 0];
test('a shot leaves an arc on the side it came from, which turns with the view and fades away', () => {
  const arcs = createSoundArcs(); arcs.note('shot', [20, 1.6, 0], 0, ME);
  const [right] = arcs.view(10, 0, ME); assert.equal(right.kind, 'shot'); assert.ok(Math.abs(right.angle - Math.PI / 2) < 1e-6, 'east is on the right when I look north');
  assert.ok(Math.abs(arcs.view(10, -Math.PI / 2, ME)[0].angle) < 1e-6, 'and ahead once I turn to it');
  assert.ok(arcs.view(600, 0, ME)[0].opacity < right.opacity); assert.deepEqual(arcs.view(3000, 0, ME), []);
});
test('the nearer the sound, the stronger its arc; steps far away and shots at the end of the map leave none', () => {
  const at = (kind, d) => { const a = createSoundArcs(); a.note(kind, [d, 1.6, 0], 0, ME); return a.view(0, 0, ME)[0]?.opacity ?? 0; };
  assert.ok(at('shot', 8) > at('shot', 30)); assert.ok(at('shot', 30) > 0); assert.equal(at('shot', 70), 0);
  assert.ok(at('step', 4) > 0); assert.equal(at('step', 16), 0); assert.equal(at('shot', 0.2), 0, 'right on top of me it has no direction');
});
test('one gun firing on is one arc, two guns are two, and there are never more than six', () => {
  const arcs = createSoundArcs();
  for (let i = 0; i < 5; i++) arcs.note('shot', [20, 1.6, i * 0.2], i * 100, ME);
  assert.equal(arcs.view(400, 0, ME).length, 1);
  arcs.note('shot', [-20, 1.6, 0], 400, ME); assert.equal(arcs.view(400, 0, ME).length, 2);
  arcs.note('step', [6, 1.6, 0], 400, ME); assert.equal(arcs.view(400, 0, ME).length, 3, 'boots beside a gun are their own arc');
  for (let i = 0; i < 12; i++) arcs.note('shot', [Math.cos(i / 2) * 20, 1.6, Math.sin(i / 2) * 20], 500, ME);
  assert.ok(arcs.view(500, 0, ME).length <= 6);
  arcs.clear(); assert.equal(arcs.view(500, 0, ME).length, 0);
});

const paint = geometry => { const c = geometry.attributes.color, set = new Set(); for (let i = 0; i < c.count; i++) set.add(new THREE.Color(c.getX(i), c.getY(i), c.getZ(i)).getHexString()); return set; };
const bandOf = (team, hat) => new THREE.Color(TEAM_LOOK[team].band).getHexString();
test('every hat has a band in the colour of its side', () => {
  for (const team of ['outlaws', 'lawmen']) for (const hat of [0, 1, 2]) assert.ok(paint(makeHat(team, hat).geometry).has(bandOf(team, hat)), `${team}, hat ${hat}`);
  assert.notEqual(TEAM_LOOK.outlaws.band, TEAM_LOOK.lawmen.band);
});
test('each side has a rim of its own, and the two share one shader', () => {
  const material = team => makeCowboy(team).getObjectByName('body').material, a = material('outlaws'), b = material('lawmen');
  assert.notEqual(a, b); assert.equal(a.customProgramCacheKey(), b.customProgramCacheKey());
  assert.equal(makeCowboy('outlaws', 1, 2).getObjectByName('body').material, a, 'one material for the whole side');
});
// A colour as somebody without green cones sees it: red and green fall together (Viénot, Brettel and Mollon 1999, linear light).
const seen = hex => { const c = new THREE.Color(hex); return [0.29275 * c.r + 0.70725 * c.g - 0.02978 * c.b, -0.02234 * c.r + 0.02234 * c.g + c.b]; };
test('the colour-blind palette keeps the sides apart in light as well as in hue, and can be taken back', () => {
  const before = { ...TEAM_LOOK.outlaws };
  try {
    teamColors(true);
    const [o, l] = [seen(TEAM_LOOK.outlaws.body), seen(TEAM_LOOK.lawmen.body)];
    assert.ok(Math.hypot(o[0] - l[0], o[1] - l[1]) > 0.35, `${o} / ${l}`);
    assert.ok(paint(makeCowboy('outlaws').getObjectByName('body').geometry).has(new THREE.Color(TEAM_LOOK.outlaws.body).getHexString()), 'new cowboys wear it');
  } finally { teamColors(false); }
  assert.deepEqual(TEAM_LOOK.outlaws, before);
  assert.ok(paint(makeCowboy('outlaws').getObjectByName('body').geometry).has(new THREE.Color(before.body).getHexString()));
});
test('each side also has a mark of its own shape', () => { assert.equal(new Set(Object.values(TEAM_MARKS)).size, 2); });

test('smoke that is already in the air keeps the wind it was born with', () => {
  const blow = { wind: 0 }, path = puffPath([0, 1, 0], { rise: 1, blow: 2, wind: blow.wind });
  blow.wind = Math.PI; assert.ok(path(0.5)[0] > 0.9); assert.deepEqual(path(0), [0, 1, 0]);
});
test('the smoke of a standing fire swings round with the wind instead of jumping', () => {
  assert.ok(Math.abs(turnToward(3, -3, 0.1) - 3.1) < 1e-9, 'the short way round'); assert.equal(turnToward(0, 0.05, 0.1), 0.05);
  const view = createHazardView(new THREE.Scene()); view.setWind(0); view.update(1); assert.equal(view.stats().wind, 0, 'the first wind is simply there');
  view.setWind(2); view.update(1.1); assert.ok(view.stats().wind > 0 && view.stats().wind < 0.5);
  for (let t = 1.2; t < 6; t += 0.1) view.update(t); assert.equal(view.stats().wind, 2);
});
test('a stage of the browser check that steers a page lets go of it at the end', () => {
  for (const [name, run] of stages({})) {
    const last = [...run.toString().matchAll(/(?:__shoot\.input|(?<!\.)\bsend)\(\s*([^)\s,]+)/g)].at(-1)?.[1];
    if (last) assert.equal(last, 'null', `${name} ends while still holding ${last}`);
  }
});
test('text size reaches the page as one number', () => {
  const css = fs.readFileSync(new URL('../public/css/style.css', import.meta.url), 'utf8');
  assert.match(css, /zoom:\s*var\(--text/);
});
