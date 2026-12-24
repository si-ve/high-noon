// What the page does with the events of a snapshot (public/js/events.js), with stand-ins for picture and sound.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { createEventHandler } from '../public/js/events.js';
import { MAPS } from '../shared/maps.js';

test('a train whistle that arrives after the change to a map without a railway is ignored', () => {
  const heard = [], said = [], page = level => createEventHandler({ level, announcerView: () => ({ team: null, myId: 1, phase: 'lobby', teams: new Map(), alive: new Set() }), S: { id: 1, snap: { me: { alive: true }, players: [] } }, hud: { center: t => said.push(t) }, audio: { steam: d => heard.push(d) }, predictor: { body: { z: 30 } }, dist: () => 5, heard: () => undefined });
  page(MAPS.gulch)({ type: 'trainWhistle', dir: 1 }); assert.equal(heard.length, 1); assert.match(said[0], /Train from the west/);
  page(MAPS.mission)({ type: 'trainWhistle', dir: 1 }); assert.equal(heard.length, 1); assert.equal(said.length, 1);
});
