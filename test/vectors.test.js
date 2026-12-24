// The numbers for the review of the nine areas (tools/vectors.js).
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { evening, gunfight, parseLog, report } from '../tools/vectors.js';

const LOG = `2026-12-23T15:00:00.000Z join id=1 name="Ann" device=phone
2026-12-23T15:01:00.000Z browser-error message="Script error." where=":0:0" agent="iPhone Ann"
2026-12-23T15:02:00.000Z join id=2 name="Ben" device=computer
2026-12-23T15:20:00.000Z drop id=1 name="Ann" code=1006 after=1200s silent=69s ping=9 phase=live
2026-12-23T15:20:05.000Z rejoin id=1 name="Ann" device=phone
2026-12-23T15:30:00.000Z drop id=1 name="Ann" code=1001 after=595s silent=0s ping=11 phase=lobby
2026-12-23T15:31:00.000Z drop id=2 name="Ben" code=1001 after=1740s silent=0s ping=5 phase=lobby
half a line
2027-01-05T18:00:00.000Z join id=1 name="Cleo" device=computer
`;
test('the log is read into evenings, and a drop knows the device it was on', () => {
  const events = parseLog(LOG); assert.equal(events.length, 8);
  assert.deepEqual(events.filter(e => e.event === 'drop').map(e => [e.device, e.code]), [['phone', 1006], ['phone', 1001], ['computer', 1001]]);
  const nights = evening(events); assert.equal(nights.length, 2);
  assert.deepEqual([nights[0].phones, nights[0].computers, nights[0].lost, nights[0].lostPhones, nights[0].minutes, nights[0].back], [1, 1, 1, 1, 31, 1]);
  assert.deepEqual(nights[0].quiet, [69], 'a phone that said nothing for a minute before it was gone');
});
test('deaths tell which guns decide and from how far', () => {
  const far = z => ({ at: [0, 0, 0], from: [0, 0, z], weapon: 'rifle' });
  assert.deepEqual(gunfight([far(10), far(20), far(30), { at: [0, 0, 0], weapon: 'train' }]), ['deaths written down: 4; by weapon: rifle 75 %, train 25 %', 'distance of a kill: half within 20 m']);
  assert.deepEqual(gunfight([]), ['no deaths written down yet']);
});
test('the report has all nine areas, works without any data, and names nobody', () => {
  const full = report({ log: LOG, board: [{ name: 'Ann', matches: 3, kills: 9, deaths: 3, headshots: 4 }], deaths: [] }), empty = report({ log: '', board: [], deaths: [] });
  for (const text of [full, empty]) assert.deepEqual([...text.matchAll(/^([A-I]) /gm)].map(m => m[1]).join(''), 'ABCDEFGHI');
  assert.ok(!/Ann|Ben|Cleo/.test(full)); assert.match(full, /phones 0, computers 1/, 'the last night');
  assert.match(full, /on a phone: 3\.00 \(1 people, 3 matches played\)/);
});
