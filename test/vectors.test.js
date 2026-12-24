// The numbers for the review of the nine areas (tools/vectors.js).
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { evening, gunfight, parseLog, report } from '../tools/vectors.js';

const LOG = `2026-12-23T15:00:00.000Z join id=1 name="Ann" device=phone
2026-12-23T15:01:00.000Z browser-error message="Script error." where=":0:0" agent="iPhone Ann"
2026-12-23T15:02:00.000Z join id=2 name="Ben" device=computer
2026-12-23T15:06:00.000Z match-start map=gulch mode=dynamite goal=8 phones=1 computers=1 bots=0
2026-12-23T15:16:00.000Z match-end map=gulch mode=dynamite winner=outlaws score=8:5 rounds=13 after=600s phones=1 computers=1 bots=0
2026-12-23T15:16:00.000Z frames id=1 name="Ann" device=phone fps=41 low=22 worst=18 quality=medium
2026-12-23T15:16:00.000Z frames id=2 name="Ben" device=computer fps=60 low=55 worst=58 quality=high
2026-12-23T15:18:00.000Z match-start map=mine mode=gungame goal=11 phones=1 computers=1 bots=0
2026-12-23T15:19:30.000Z match-end map=mine mode=gungame winner=nobody after=90s phones=1 computers=1 bots=0
2026-12-23T15:20:00.000Z drop id=1 name="Ann" code=1006 after=1200s silent=69s ping=9 phase=live
2026-12-23T15:20:05.000Z rejoin id=1 name="Ann" device=phone
2026-12-23T15:30:00.000Z drop id=1 name="Ann" code=1001 after=595s silent=0s ping=11 phase=lobby
2026-12-23T15:31:00.000Z drop id=2 name="Ben" code=1001 after=1740s silent=0s ping=5 phase=lobby
half a line
2027-01-05T18:00:00.000Z join id=1 name="Cleo" device=computer
`;
test('the log is read into evenings, and a drop knows the device it was on', () => {
  const events = parseLog(LOG); assert.equal(events.length, 14);
  assert.deepEqual(events.filter(e => e.event === 'drop').map(e => [e.device, e.code]), [['phone', 1006], ['phone', 1001], ['computer', 1001]]);
  const nights = evening(events); assert.equal(nights.length, 2);
  assert.deepEqual([nights[0].phones, nights[0].computers, nights[0].lost, nights[0].lostPhones, nights[0].minutes, nights[0].back], [1, 1, 1, 1, 31, 1]);
  assert.deepEqual(nights[0].quiet, [69], 'a phone that said nothing for a minute before it was gone');
});
test('the matches of an evening: how long until the first, what was played, and how smoothly', () => {
  const [night] = evening(parseLog(LOG)); assert.equal(night.firstMatch, 6, 'minutes from the first guest to the first match');
  assert.deepEqual(night.matches.map(m => [m.map, m.mode, m.minutes, m.finished]), [['gulch', 'dynamite', 10, true], ['mine', 'gungame', 2, false]]);
  assert.deepEqual(night.frames, { phone: { fps: 41, low: 22, devices: 1 }, computer: { fps: 60, low: 55, devices: 1 } });
  const text = report({ log: LOG.split('half a line')[0], board: [], deaths: [] });
  assert.match(text, /2 matches: gulch 1, mine 1; dynamite 1, gungame 1; 1 stopped early/); assert.match(text, /first match after 6 min/); assert.match(text, /phones 41 \(slow moments 22\), computers 60 \(slow moments 55\)/);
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
