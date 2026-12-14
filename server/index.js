import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import { DEFAULT_PORT, TICK_DT, TICK_RATE } from '../shared/constants.js';
import { Game } from './game.js';
import { createHttpHandler } from './http.js';
import { attachNet } from './net.js';
import { createLeaderboard } from './leaderboard.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Best first: the big screen puts the first address into its QR code.
const VIRTUAL = /vethernet|virtualbox|vmware|vmnet|wsl|hyper-v|docker|tailscale|zerotier|vpn|^tap|^u?tun|^wg|^virbr|^br-/i;
const rank = (name, address) => (address.startsWith('169.254.') ? 3 : VIRTUAL.test(name) || address.startsWith('192.168.56.') ? 2 : /^(192\.168|10)\./.test(address) ? 0 : 1);

export function lanUrls(port, interfaces = os.networkInterfaces()) {
  const found = [];
  for (const [name, list] of Object.entries(interfaces))
    for (const i of list ?? []) if (i.family === 'IPv4' && !i.internal) found.push({ rank: rank(name, i.address), url: `http://${i.address}:${port}` });
  return found.sort((a, b) => a.rank - b.rank).map(f => f.url);
}

export async function startServer({ port = DEFAULT_PORT, host = '0.0.0.0', config, heartbeatMs, leaderboardFile = null, log = console.log } = {}) {
  const game = new Game({ config });
  const board = createLeaderboard(leaderboardFile);      // tests keep it in memory
  game.onMatchEnd = (players, winner) => board.record(players, winner);
  let net, boundPort = port;
  const handler = createHttpHandler({ game, board, net: { kick: id => net.kick(id) }, rootDir: ROOT, getPort: () => boundPort });
  const server = http.createServer(handler);
  net = attachNet(server, game, { heartbeatMs });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, host, resolve); });
  boundPort = server.address().port;

  let last = performance.now(), acc = 0;
  const timer = setInterval(() => {
    const now = performance.now(); acc += (now - last) / 1000; last = now;
    let steps = 0;
    while (acc >= TICK_DT && steps < 5) {
      try { game.tick(TICK_DT); net.broadcastTick(); } catch (err) { console.error('tick error', err); }
      acc -= TICK_DT; steps++;
    }
    if (steps === 5) acc = 0;
  }, 1000 / TICK_RATE / 2);

  log(`High Noon server listening on port ${boundPort}`);
  return {
    port: boundPort, game, net,
    close: () => new Promise(resolve => { clearInterval(timer); net.close(); server.close(() => resolve()); server.closeAllConnections?.(); }),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT) || DEFAULT_PORT;
  startServer({ port, leaderboardFile: path.join(ROOT, 'data', 'leaderboard.json'), log: () => {} }).then(s => {
    console.log('High Noon server running. Players join at:');
    const urls = lanUrls(s.port);
    for (const u of urls.length ? urls : [`http://localhost:${s.port}`]) console.log('  ' + u);
    console.log(`Admin: http://localhost:${s.port}/admin`);
    console.log(`Big screen: http://localhost:${s.port}/screen`);
  }).catch(err => {
    const why = err.code === 'EADDRINUSE' ? `port ${port} is already in use. Is the server already running in another window?` : err.message;
    console.error('Could not start server:', why); process.exit(1);
  });
}
