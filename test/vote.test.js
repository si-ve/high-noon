// After a match everybody votes for what comes next: the game, the map, or both (the host switches it on in the admin page).
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { createHost } from '../server/host.js';
import { ALL_IN, RESULT_TIME } from '../server/vote.js';
import { createDecoder, createEncoder } from '../shared/wire.js';
import { parseClientMessage } from '../shared/protocol.js';
import { MODES } from '../shared/modes.js';
import { ballotLines, ballotTitle } from '../public/js/logic.js';
import { MAPS } from '../shared/maps.js';
import { newGame } from './helpers.js';

const TICK = 1 / 30, MODE = Object.keys(MODES);
function evening(settings = {}, rng = () => 0) {
  const game = newGame({ freezeTime: 5, roundTime: 120, roundEndTime: 0.1, matchEndTime: 10, roundsToWin: 2 }), said = [], host = createHost(game, { rng, record: (event, f) => said.push([event, f]) }); game.setConfig({ map: 'gulch' });
  const [ann, ben, cy] = ['Ann', 'Ben', 'Cy'].map(n => game.addPlayer(n).player), bot = game.addBot().player;
  assert.equal(host.set({ rotation: 'vote', voteMode: true, ...settings }).ok, true);
  const run = seconds => { for (let i = 0; i < seconds * 30 - 0.5; i++) { game.tick(TICK); host.tick(TICK); } }, seen = () => game.spectatorSnapshot().vote;
  const counts = q => seen().ask.find(a => a.id === q).votes.map(v => v.length);
  return { game, host, ann, ben, cy, bot, run, seen, counts, said };
}
function matchOver(settings, rng) {
  const e = evening(settings, rng); e.game.startMatch(); e.host.tick(TICK); Object.assign(e.game.rounds, { phase: 'matchEnd', timeLeft: 10 }); e.host.tick(TICK);
  return { ...e, over: () => { e.game.stopMatch(); e.host.tick(TICK); return e.game; } };
}

test('at the end of a match the three games and up to three other maps of the list stand for election', () => {
  const { game, seen } = matchOver(), { ask } = seen();
  assert.deepEqual(ask.map(a => a.id), ['mode', 'map']); assert.deepEqual(ask[0].options, MODE); assert.equal(ask[0].now, 0, 'what was just played is marked');
  assert.equal(new Set(ask[1].options).size, 3); assert.ok(ask[1].options.every(id => MAPS[id] && id !== game.map.id)); assert.deepEqual(ask[1].votes, [[], [], []]);
});
test('each question can be left out: only the game, only the map, or neither', () => {
  assert.deepEqual(matchOver({ rotation: 'off' }).seen().ask.map(a => a.id), ['mode']); assert.deepEqual(matchOver({ voteMode: false }).seen().ask.map(a => a.id), ['map']);
  assert.equal(matchOver({ rotation: 'random', voteMode: false }).seen(), null);
  const two = matchOver({ playlist: ['gulch', 'mine'], voteMode: false }); assert.equal(two.seen(), null, 'one other map is no choice'); assert.equal(two.over().map.id, 'mine');
});
test('one vote for every person and question, which may be changed; bots have none; everybody sees who wants what', () => {
  const { game, ann, ben, cy, bot, seen, counts, over } = matchOver(), want = seen().ask[1].options[2];
  for (const [p, q, n] of [[ann, 'map', 0], [ann, 'map', 2], [ben, 'map', 2], [cy, 'map', 1], [bot, 'map', 1], [ann, 'mode', 2], [ben, 'mode', 2]]) game.castVote(p.id, q, n);
  assert.deepEqual(counts('map'), [0, 1, 2]); assert.deepEqual(seen().ask[1].votes[2], [ann.id, ben.id]); assert.deepEqual([seen().voted, seen().voters], [2, 3], 'Cy has answered only one of the two');
  over(); assert.equal(game.map.id, want); assert.equal(game.cfg.mode, 'gungame'); assert.equal(game.vote, null);
});
test('a vote for nothing on the list, or outside the election, does nothing', () => {
  const { game, ann, seen, counts, over } = matchOver(); for (const [q, n] of [['map', -1], ['map', 3], ['mode', 1.5], ['weather', 0]]) game.castVote(ann.id, q, n);
  assert.deepEqual(counts('map'), [0, 0, 0]); assert.deepEqual(counts('mode'), [0, 0, 0]); over(); game.castVote(ann.id, 'map', 0); assert.equal(seen(), null);
});
test('a tie keeps the game that is on, or else is settled by chance; who left or sleeps no longer counts', () => {
  const tie = matchOver({}, () => 0.99); tie.game.castVote(tie.ann.id, 'mode', 0); tie.game.castVote(tie.ben.id, 'mode', 1); tie.game.castVote(tie.ann.id, 'map', 1); tie.game.castVote(tie.ben.id, 'map', 2);
  const [, , c] = tie.seen().ask[1].options; tie.over(); assert.equal(tie.game.cfg.mode, 'dynamite'); assert.equal(tie.game.map.id, c);
  const other = matchOver({}, () => 0.99); other.game.castVote(other.ann.id, 'mode', 1); other.game.castVote(other.ben.id, 'mode', 2); assert.equal(other.over().cfg.mode, 'gungame');
  const none = matchOver(), list = none.seen().ask[1].options; assert.ok(list.includes(none.over().map.id)); assert.equal(none.game.cfg.mode, 'dynamite', 'nobody voted: the same game again');
  const left = matchOver(); left.game.castVote(left.ann.id, 'map', 0); left.game.castVote(left.ben.id, 'map', 1); left.game.castVote(left.cy.id, 'map', 1); left.game.fallAsleep(left.cy.id); left.game.players.delete(left.ben.id); assert.deepEqual(left.counts('map'), [1, 0, 0]);
});
test('there is a quarter of a minute to vote, then everybody sees what won before the next match is set up', () => {
  const { game, ann, run, seen } = matchOver(); game.castVote(ann.id, 'map', 1); const want = seen().ask[1].options[1]; assert.equal(seen().left, 15);
  run(14); assert.equal(game.phase, 'matchEnd', 'the end screen waits for the vote'); assert.equal(seen().ask[1].won, undefined);
  run(1.5); assert.equal(seen().ask[1].won, 1); assert.equal(seen().ask[0].won, 0); game.castVote(ann.id, 'map', 2); assert.equal(seen().ask[1].votes[1].length, 1, 'too late');
  run(RESULT_TIME); assert.equal(game.phase, 'lobby'); assert.equal(game.map.id, want); assert.equal(seen(), null);
});
test('when everybody has answered everything it is over in a moment, which is enough to change your mind', () => {
  const { game, ann, ben, cy, run, seen } = matchOver(); for (const p of [ann, ben, cy]) { game.castVote(p.id, 'map', 0); game.castVote(p.id, 'mode', 1); }
  run(0.1); assert.equal(seen().left, ALL_IN); game.castVote(cy.id, 'mode', 2); run(ALL_IN + 0.1); assert.equal(seen().ask[0].won, 1);
  run(RESULT_TIME); assert.equal(game.cfg.mode, 'deathmatch'); assert.equal(game.phase, 'lobby');
});
test('a paused game does not run out of voting time', () => { const { game, run, seen } = matchOver(); game.setPaused(true); run(30); assert.equal(seen().left, 15); });
test('the host may ask in the warm-up as well: the match does not start by itself meanwhile, and the winner is played', () => {
  const { game, host, ann, ben, run, seen } = evening({ rotation: 'off', voteMode: false, autoStart: 2 }); assert.equal(host.callVote().ok, true); assert.equal(host.callVote().reason, 'already-voting');
  assert.deepEqual(seen().ask.map(a => a.id), ['mode', 'map']); assert.equal(seen().ask[1].options[0], 'gulch', 'nobody has played it yet'); game.castVote(ann.id, 'mode', 1); game.castVote(ben.id, 'map', 2); const want = seen().ask[1].options[2];
  run(14.5); assert.equal(game.phase, 'lobby'); run(RESULT_TIME + 1); assert.deepEqual([game.cfg.mode, game.map.id, game.phase, seen()], ['deathmatch', want, 'lobby', null]);
  run(12); assert.equal(game.phase, 'freeze', 'then the usual countdown'); assert.equal(host.callVote().reason, 'not-in-lobby');
});
test('what the host does meanwhile goes first: a start takes the votes as they are, a map or a game of the host ends the vote', () => {
  const start = evening(); start.host.callVote(); start.game.castVote(start.ann.id, 'mode', 2); assert.equal(start.host.start().ok, true); assert.deepEqual([start.game.phase, start.game.cfg.mode, start.game.vote], ['freeze', 'gungame', null]);
  const own = evening(); own.host.callVote(); own.game.castVote(own.ann.id, 'mode', 2); own.host.config({ mode: 'deathmatch' }); assert.equal(own.game.vote, null); own.run(1); assert.equal(own.game.cfg.mode, 'deathmatch');
  const empty = createHost(newGame()); assert.equal(empty.callVote().reason, 'no-players');
});
test('the log tells what was voted for', () => {
  const { game, ann, over, said } = matchOver(); game.castVote(ann.id, 'mode', 1); over(); assert.deepEqual(said, [['vote', { mode: 'deathmatch', map: game.map.id, voted: 1, people: 3 }]]);
});
test('it goes over the wire whole, and is gone again afterwards', () => {
  const { game, ann, over } = matchOver(), encode = createEncoder(), decode = createDecoder(), sent = () => decode(JSON.parse(encode.text(game.spectatorSnapshot(), new Map()))).vote;
  assert.deepEqual(sent(), game.spectatorSnapshot().vote); game.castVote(ann.id, 'map', 1); assert.deepEqual(sent().ask[1].votes, [[], [ann.id], []]); over(); assert.equal(sent(), null);
});
test('the message carries a question and a number, nothing else', () => {
  const read = (q, n) => parseClientMessage(JSON.stringify({ t: 'vote', q, n }));
  assert.deepEqual(read('map', 1), { t: 'vote', q: 'map', n: 1 }); for (const [q, n] of [['map', -1], ['map', 3], ['mode', 'x'], ['mode', 0.5], ['x', 0], [undefined, 1]]) assert.equal(read(q, n), null);
});

// ---- what people read ----
const names = { 1: 'Ann', 2: 'Ben', 3: 'Cy', 4: 'Di', 5: 'Ed' }, nameOf = id => names[id];
const VOTE = { left: 12, voted: 1, voters: 5, ask: [{ id: 'mode', options: MODE, now: 0, votes: [[], [1, 2, 3, 4, 5], []] }, { id: 'map', options: ['mine', 'creek'], votes: [[2], []] }] };
test('the cards: a number key through all questions, the name, who wants it, and which is yours', () => {
  const [game, map] = ballotLines(VOTE, 2, nameOf);
  assert.equal(game.title, 'Game'); assert.equal(map.title, 'Map'); assert.deepEqual([...game.cards, ...map.cards].map(c => c.key), [1, 2, 3, 4, 5]);
  const tdm = game.cards[1]; assert.deepEqual([tdm.q, tdm.n, tdm.name, tdm.votes, tdm.share, tdm.mine], ['mode', 1, 'Team Deathmatch', 5, 1, true]); assert.equal(tdm.who, 'You, Ann, Cy +2');
  assert.equal(game.cards[0].note, 'as it is now'); assert.equal(game.cards[2].note, MODES.gungame.blurb); assert.equal(map.cards[0].name, MAPS.mine.name); assert.equal(map.cards[1].who, ''); assert.deepEqual(ballotLines(null), []);
});
test('the heading says how long there is, who is still missing, and in the end what is next', () => {
  assert.deepEqual(ballotTitle(VOTE), { text: 'What do we play next?', side: '1 of 5 voted · 12 s', over: false });
  const won = { ...VOTE, left: 3, ask: VOTE.ask.map((a, i) => ({ ...a, won: i })) }; assert.deepEqual(ballotTitle(won), { text: `Next: Dynamite on ${MAPS.creek.name}`, side: '', over: true });
  assert.equal(ballotTitle({ ...won, ask: [won.ask[1]] }).text, `Next: ${MAPS.creek.name}`); assert.equal(ballotLines(won, 2, nameOf)[1].cards[1].won, true); assert.equal(ballotLines(won, 2, nameOf)[1].cards[0].lost, true);
});
