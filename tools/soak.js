// A full house for a long while: the server in its own process, 16 players over real WebSockets, match after match.
// npm run soak [-- minutes [players]]. Prints a line a minute and fails on lost players, uneven updates or growing memory.
import { fork } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { startServer } from '../server/index.js';
import { createBot } from './bot-client.js';
import { summarize, verdict } from './soak-report.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));

if (process.argv[2] === 'serve') {
  const srv = await startServer({ port: 0, host: '127.0.0.1', log: () => {}, config: { freezeTime: 3, roundTime: 60 } });
  let cpu = process.cpuUsage(), at = performance.now();
  process.on('message', () => {
    const used = process.cpuUsage(cpu), now = performance.now();
    process.send({ rssMB: process.memoryUsage().rss / 1e6, cpu: (used.user + used.system) / 10 / (now - at) });     // percent of one core
    cpu = process.cpuUsage(); at = now;
  });
  process.on('disconnect', () => process.exit(0));
  process.send({ port: srv.port });
} else {
  const minutes = Number(process.argv[2]) || 10, count = Number(process.argv[3]) || 16;
  const server = fork(fileURLToPath(import.meta.url), ['serve']);
  const answer = () => new Promise((resolve, reject) => {
    const ended = code => reject(new Error(`the server ended (${code})`));
    server.once('exit', ended); server.once('message', m => { server.off('exit', ended); resolve(m); });
  });
  const url = `http://127.0.0.1:${(await answer()).port}`;

  const bots = [];
  let gaps = [], recording = false;
  for (let i = 0; i < count; i++) {
    const bot = await createBot(url, `Soak ${i + 1}`);
    let last = 0;
    bot.onSnap = () => { const now = performance.now(); if (recording && last) gaps.push(now - last); last = now; };
    bots.push(bot);
  }
  const startIfIdle = async () => { if (bots[0].last?.phase === 'lobby') await fetch(url + '/api/admin/start', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }); };
  await sleep(500); await startIfIdle();
  await sleep(2000);                                                  // joining is over
  const received = () => bots.reduce((n, b) => n + b.bytes(), 0);

  const report = [];
  console.log(`${count} players for ${minutes} min`);
  recording = true;
  server.send('stats'); await answer();                              // the server's clock starts now
  for (let done = 0; done < minutes - 1e-9;) {
    const seconds = Math.min(60, (minutes - done) * 60), from = received();
    gaps = [];
    for (let t = 0; t < seconds; t += 1) { await sleep(Math.min(1, seconds - t) * 1000); await startIfIdle(); }
    done += seconds / 60;
    server.send('stats'); const stats = await answer();
    const line = summarize({ gaps, bytes: received() - from, ...stats, bots: bots.filter(b => b.open()).length, expected: count, seconds });
    report.push(line);
    console.log(`minute ${done.toFixed(1)}`, JSON.stringify(line), `kills ${bots[0].events.filter(e => e.type === 'kill').length}`);
  }
  recording = false;
  bots.forEach(b => b.close()); server.disconnect();
  const bad = verdict(report);
  console.log(bad.length ? 'SOAK FAIL: ' + bad.join('; ') : 'SOAK PASS');
  process.exit(bad.length ? 1 : 0);
}
