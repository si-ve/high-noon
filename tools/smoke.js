import { startServer } from '../server/index.js';
import { createBot } from './bot-client.js';

const fail = reason => { console.log('SMOKE FAIL: ' + reason); process.exit(1); };
process.on('uncaughtException', e => fail('uncaught exception: ' + (e.stack || e)));
process.on('unhandledRejection', e => fail('unhandled rejection: ' + (e.stack || e)));

const srv = await startServer({ port: 0, host: '127.0.0.1', log: () => {}, config: { roundsToWin: 2, freezeTime: 1, roundTime: 25, roundEndTime: 1, matchEndTime: 2, bombTime: 18 } });
const url = `http://127.0.0.1:${srv.port}`;
const bots = [];
for (let i = 0; i < 6; i++) bots.push(await createBot(url, 'Bot' + (i + 1)));
const t0 = Date.now();
const started = await (await fetch(url + '/api/admin/start', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).json();
if (!started.ok) fail('start refused: ' + JSON.stringify(started));

const phases = new Set(); let finalScore = null, sawMatchEnd = false, done = false;
const deadline = Date.now() + 120000;
while (!done && Date.now() < deadline) {
  await new Promise(r => setTimeout(r, 200));
  const l = bots[0].last; if (!l) continue;
  phases.add(l.phase);
  if (l.phase === 'matchEnd') { sawMatchEnd = true; finalScore = l.score; }
  if (sawMatchEnd && l.phase === 'lobby') done = true;
}
const elapsed = (Date.now() - t0) / 1000;
if (!done) fail(`match did not complete in 120 s (phases seen: ${[...phases]}, last ${bots[0].last?.phase}, score ${JSON.stringify(bots[0].last?.score)})`);
for (const p of ['lobby', 'freeze', 'live', 'roundEnd', 'matchEnd']) if (!phases.has(p) && !bots[0].phases.includes(p)) fail('phase never seen: ' + p);
if (!finalScore || Math.max(finalScore.outlaws, finalScore.lawmen) !== 2) fail('final score has no team at 2: ' + JSON.stringify(finalScore));
const buys = bots.reduce((n, b) => n + b.buys.filter(x => x.ok).length, 0);
if (buys < 1) fail('no successful buy');
const kills = bots[0].events.filter(e => e.type === 'kill').length;
const minSnaps = 30 * elapsed * 0.8;
for (const b of bots) if (b.snaps < minSnaps) fail(`bot ${b.id} got ${b.snaps} snaps < ${Math.round(minSnaps)} in ${elapsed.toFixed(1)}s (tick rate not holding)`);
if (kills === 0) console.log('WARN: no kills happened (bots may be blocked by map geometry)');
console.log(JSON.stringify({ rounds: finalScore.outlaws + finalScore.lawmen, finalScore, kills, buys, seconds: +elapsed.toFixed(1), snapsPerBot: bots.map(b => b.snaps) }));

// Second match, nobody shoots: the carrier has to walk in and plant; first the Lawmen defuse, then they let it blow.
const seen = type => bots[0].events.some(e => e.type === type);
const until = async (cond, label) => {
  const end = Date.now() + 60000;
  while (!cond()) { if (Date.now() > end) fail('timeout waiting for ' + label + ' (bomb ' + JSON.stringify(bots[0].last?.bomb) + ')'); await new Promise(r => setTimeout(r, 100)); }
};
bots.forEach(b => { b.peaceful = true; });
bots[0].events.length = 0;
const again = await (await fetch(url + '/api/admin/start', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).json();
if (!again.ok) fail('second start refused: ' + JSON.stringify(again));
await until(() => seen('planted'), 'the plant');
await until(() => seen('defused'), 'the defuse');
bots.forEach(b => { b.noDefuse = true; });
await until(() => seen('bombExplode'), 'the explosion');
await until(() => bots[0].events.some(e => e.type === 'roundWon' && e.reason === 'explosion'), 'the explosion round result');
console.log('objective: planted, defused and exploded over the network');
bots.forEach(b => b.close()); await srv.close();
console.log('SMOKE PASS'); process.exit(0);
