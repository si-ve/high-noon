// One button for the whole evening (H3), and hosting from inside the game for whoever plays on the server's laptop (H2).
import { test } from 'node:test'; import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { AUTO_START_DELAY, createHost } from '../server/host.js';
import { RESULT_TIME } from '../server/vote.js';
import { mayHost } from '../server/http.js';
import { startServer } from '../server/index.js';
import { parseClientMessage } from '../shared/protocol.js';
import { hostLines } from '../public/js/hostmenu.js';
import { newGame } from './helpers.js';
import { waitFor } from './wait.js';

const TICK = 1 / 30, NAMES = ['Ann', 'Ben', 'Cy', 'Di', 'Ed', 'Flo', 'Gus', 'Hal', 'Ida'];
function town(people = 3) {
  const game = newGame({ freezeTime: 0.2, roundTime: 60, roundEndTime: 0.1, matchEndTime: 1, roundsToWin: 9 }), host = createHost(game, { rng: () => 0 }); game.setConfig({ map: 'gulch' });
  const all = NAMES.slice(0, people).map(n => game.addPlayer(n).player);
  return { game, host, all, run: seconds => { for (let i = 0; i < seconds * 30 - 0.5; i++) { game.tick(TICK); host.tick(TICK); } } };
}
test('one button switches everything on that lets the evening run by itself, and off again', () => {
  const { host } = town(9); assert.equal(host.night(), false); assert.equal(host.command('night').ok, true); assert.equal(host.night(), true);
  const { rotation, voteMode, evenTeams, botFill, autoStart } = host.settings; assert.deepEqual({ rotation, voteMode, evenTeams, botFill, autoStart }, { rotation: 'vote', voteMode: true, evenTeams: true, botFill: 4, autoStart: 6 }, 'it starts when two thirds of those who are there now are there');
  host.command('night'); assert.equal(host.night(), false); assert.deepEqual([host.settings.rotation, host.settings.autoStart, host.settings.botFill], ['off', 0, 0]);
  const alone = town(1); alone.host.command('night'); assert.equal(alone.host.settings.autoStart, 2); const own = town(4); own.host.set({ botFill: 2 }); own.host.command('night'); assert.equal(own.host.settings.botFill, 2, 'what the host had chosen stays');
});
test('the whole evening after one click: a vote, the countdown, the match, the next vote, the next match', () => {
  const { game, host, all, run } = town(4); host.command('night'); run(0.1);
  assert.deepEqual(game.vote.questions.map(q => q.id), ['mode', 'map'], 'the first match is voted on as well'); assert.equal(game.vote.questions[1].options[0], 'gulch');
  for (const p of all) { game.castVote(p.id, 'mode', 1); game.castVote(p.id, 'map', 1); } const first = game.vote.questions[1].options[1];
  run(3 + RESULT_TIME + AUTO_START_DELAY + 1); assert.notEqual(game.phase, 'lobby'); assert.deepEqual([game.cfg.mode, game.map.id], ['deathmatch', first]); assert.deepEqual(game.teamCounts(), { outlaws: 4, lawmen: 4 }, 'filled up with bots');
  Object.assign(game.rounds, { phase: 'matchEnd', timeLeft: 1 }); run(0.1); assert.ok(game.vote, 'and the next one'); run(15 + RESULT_TIME + 1.2); assert.equal(game.phase, 'lobby'); run(1); assert.equal(game.vote, null, 'not asked twice'); run(AUTO_START_DELAY); assert.notEqual(game.phase, 'lobby');
});
test('after a match the sides are evened out by how good everybody was, and those who had to move are told', () => {
  const { game, host, all, run } = town(4); host.set({ evenTeams: true }); all.forEach((p, i) => { p.team = i < 2 ? 'outlaws' : 'lawmen'; p.token = `t${i}`; }); game.skillByToken = t => ({ t0: 3, t1: 2.8, t2: 0.5, t3: 0.4 })[t];
  game.startMatch(); run(0.1); game.stopMatch(); game.drainEvents(); run(0.1);
  assert.notEqual(all[0].team, all[1].team, 'the two best no longer together'); const told = game.drainEvents().filter(e => e.type === 'moved'); assert.ok(told.length >= 2 && told.every(e => e.why === 'even'));
  const as = town(4); as.all.forEach((p, i) => { p.team = i < 2 ? 'outlaws' : 'lawmen'; }); as.game.startMatch(); as.run(0.1); as.game.stopMatch(); as.run(0.1); assert.equal(as.all[0].team, as.all[1].team, 'only when the host wants it');
});
test('the next map at once: in the warm-up, or out of a running match', () => {
  const { game, host, run } = town(2); host.set({ playlist: ['gulch', 'mine', 'creek'] }); assert.equal(host.command('next').ok, true); assert.equal(game.map.id, 'mine');
  game.startMatch(); run(1); host.command('next'); assert.deepEqual([game.phase, game.map.id], ['lobby', 'creek']); run(0.5); assert.equal(game.map.id, 'creek', 'one step, not two');
});
test('the other things a host does during the evening', () => {
  const { game, host, run } = town(2); assert.equal(host.command('start').ok, true); run(0.5); host.command('pause'); assert.equal(game.paused, true); host.command('pause'); assert.equal(game.paused, false);
  host.command('stop'); assert.equal(game.phase, 'lobby'); assert.equal(host.command('balance').ok, true); assert.equal(host.command('vote').ok, true); assert.equal(host.command('sell').reason, 'invalid');
});

// ---- who the host is ----
const req = ({ remote = '127.0.0.1', local = '127.0.0.1', host = 'localhost:3000', origin = `http://${host}`, ...headers } = {}) => ({ socket: { remoteAddress: remote, localAddress: local }, headers: { host, origin, ...headers } });
test('the host is whoever sits at the server, by whichever address the page was opened, and nobody else', () => {
  const lan = '192.168.1.20', at = `${lan}:3000`;
  assert.equal(mayHost(req()), true); assert.equal(mayHost(req({ remote: '::1', local: '::1', host: '[::1]:3000' })), true);
  assert.equal(mayHost(req({ remote: lan, local: lan, host: at })), true, 'the laptop itself, by its address on the Wi-Fi'); assert.equal(mayHost(req({ remote: `::ffff:${lan}`, local: `::ffff:${lan}`, host: 'highnoon.local:3000' })), true);
  assert.equal(mayHost(req({ remote: '192.168.1.33', local: lan, host: at })), false, 'a phone'); assert.equal(mayHost(req({ remote: '192.168.1.33', local: lan, host: 'localhost:3000' })), false);
});
test('a web page that happens to be open on the laptop cannot host', () => {
  assert.equal(mayHost(req({ origin: 'https://evil.example' })), false); assert.equal(mayHost(req({ host: 'evil.example:3000' })), false, 'a name that was pointed at this machine');
  assert.equal(mayHost(req({ origin: 'null' })), false); assert.equal(mayHost(req({ 'x-forwarded-for': '8.8.8.8' })), false, 'through a tunnel');
});
test('over the network: the page is told that it may host, and its commands are done; a guest’s are not', async () => {
  const srv = await startServer({ port: 0, host: '127.0.0.1', log: () => {} });
  const join = (name, headers) => new Promise(resolve => {
    const ws = new WebSocket(`ws://127.0.0.1:${srv.port}`, { headers }), msgs = []; ws.on('error', () => {});
    ws.on('message', d => { const m = JSON.parse(d.toString()); msgs.push(m); if (m.t === 'welcome') resolve({ ws, msgs, welcome: m, say: what => ws.send(JSON.stringify({ t: 'host', do: what })) }); }); ws.on('open', () => ws.send(JSON.stringify({ t: 'join', name })));
  });
  try {
    const guest = await join('Guest', { origin: 'https://evil.example' }), host = await join('Host', {}); assert.equal('host' in guest.welcome, false); assert.deepEqual(host.welcome.host, { night: false });
    guest.say('start'); host.say('night'); await waitFor(() => host.msgs.some(m => m.t === 'hostResult')); assert.deepEqual(host.msgs.find(m => m.t === 'hostResult'), { t: 'hostResult', do: 'night', ok: true, night: true });
    assert.equal(srv.game.phase, 'lobby'); assert.equal(guest.msgs.some(m => m.t === 'hostResult'), false); host.say('night'); host.say('start'); await waitFor(() => srv.game.phase !== 'lobby');
  } finally { await srv.close(); }
});
test('only known commands get through', () => {
  const read = what => parseClientMessage(JSON.stringify({ t: 'host', do: what })); assert.deepEqual(read('pause'), { t: 'host', do: 'pause' }); for (const bad of ['kick', '', undefined, 3, 'constructor']) assert.equal(read(bad), null);
});

// ---- the menu ----
const texts = state => hostLines({ phase: 'lobby', paused: false, voting: false, night: false, armed: null, ...state }).map(l => `${l.key} ${l.do} ${l.text}`);
test('the menu shows what can be done now; ending a match asks once more', () => {
  assert.deepEqual(texts({}), ['1 start Start the match', '2 next Next map', '3 vote Let everybody vote', '4 balance Even out the sides', '5 night Game night: everything by itself']);
  assert.deepEqual(texts({ phase: 'live' }), ['1 pause Pause', '2 stop End the match', '3 next End it and go to the next map', '5 night Game night: everything by itself']);
  assert.equal(texts({ phase: 'live', paused: true })[0], '1 pause Go on'); assert.equal(texts({ phase: 'live', armed: 'stop' })[1], '2 stop Really? 2 again'); assert.equal(texts({ night: true }).at(-1), '5 night Game night is on: switch it off');
  assert.equal(texts({ voting: true }).some(t => t.includes('vote')), false);
});
