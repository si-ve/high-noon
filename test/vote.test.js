// After a match everybody votes for the next map (the host switches it on in the admin page).
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { createHost } from '../server/host.js';
import { parseClientMessage } from '../shared/protocol.js';
import { voteLines } from '../public/js/logic.js';
import { MAPS } from '../shared/maps.js';
import { newGame } from './helpers.js';

function matchOver(settings = {}, rng = () => 0) {
  const game = newGame(), host = createHost(game, { rng }); game.setConfig({ map: 'gulch' });
  const [ann, ben, cy] = ['Ann', 'Ben', 'Cy'].map(n => game.addPlayer(n).player), bot = game.addBot().player;
  assert.equal(host.set({ rotation: 'vote', ...settings }).ok, true);
  game.startMatch(); host.tick(0.03); game.rounds.phase = 'matchEnd'; game.rounds.timeLeft = 10; host.tick(0.03);
  const over = () => { game.stopMatch(); host.tick(0.03); return game.map.id; };
  return { game, host, ann, ben, cy, bot, over };
}

test('at the end of a match up to three other maps of the list stand for election', () => {
  const { game } = matchOver();
  assert.equal(game.vote.maps.length, 3); assert.equal(new Set(game.vote.maps).size, 3); assert.ok(game.vote.maps.every(id => MAPS[id] && id !== game.map.id));
  assert.deepEqual(game.spectatorSnapshot().vote, { maps: game.vote.maps, counts: [0, 0, 0] });
});
test('the map with the most votes is next; everybody has one vote and may change it, bots have none', () => {
  const { game, ann, ben, cy, bot, over } = matchOver(), want = game.vote.maps[2];
  game.castVote(ann.id, 0); game.castVote(ann.id, 2); game.castVote(ben.id, 2); game.castVote(cy.id, 1); game.castVote(bot.id, 1); game.castVote(bot.id, 0);
  assert.deepEqual(game.spectatorSnapshot().vote.counts, [0, 1, 2]);
  assert.equal(over(), want); assert.equal(game.vote, null);
});
test('a vote for nothing on the list, or outside the election, does nothing', () => {
  const { game, ann, over } = matchOver(); for (const n of [-1, 3, 1.5]) game.castVote(ann.id, n);
  assert.deepEqual(game.spectatorSnapshot().vote.counts, [0, 0, 0]); over(); game.castVote(ann.id, 0); assert.equal(game.spectatorSnapshot().vote, null);
});
test('a tie, or no votes at all, is settled at random between the first; who left no longer counts', () => {
  const tie = matchOver({}, () => 0.99), [, b, c] = tie.game.vote.maps; tie.game.castVote(tie.ann.id, 1); tie.game.castVote(tie.ben.id, 2); assert.ok([b, c].includes(tie.over()));
  const none = matchOver(), list = none.game.vote.maps; assert.ok(list.includes(none.over()));
  const left = matchOver(), [x] = left.game.vote.maps; left.game.castVote(left.ann.id, 0); left.game.castVote(left.ben.id, 1); left.game.removePlayer(left.ben.id); left.game.players.delete(left.ben.id);
  assert.equal(left.over(), x);
});
test('with other ways of changing maps, or a single other map, nobody is asked', () => {
  assert.equal(matchOver({ rotation: 'random' }).game.vote, null);
  const two = matchOver({ playlist: ['gulch', 'mine'] }); assert.equal(two.game.vote, null); assert.ok(['gulch', 'mine'].includes(two.over()));
});
test('the message carries a number from 0 to 2, nothing else', () => {
  const read = n => parseClientMessage(JSON.stringify({ t: 'vote', n }));
  assert.deepEqual(read(1), { t: 'vote', n: 1 }); for (const n of [-1, 3, 'x', 0.5, undefined]) assert.equal(read(n), null);
});
test('the lines people read: number, name, votes, and which is theirs', () => {
  assert.deepEqual(voteLines({ maps: ['mine', 'creek'], counts: [2, 1] }, 1), [{ n: 0, name: MAPS.mine.name, votes: 2, mine: false }, { n: 1, name: MAPS.creek.name, votes: 1, mine: true }]);
  assert.deepEqual(voteLines(null), []);
});
