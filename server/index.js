import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DEFAULT_PORT, TICK_DT } from '../shared/constants.js';
import { Game } from './game.js';
import { createBundler } from './bundle.js';
import { answerShortName, shortUrl } from './shortname.js';
import { createHttpHandler } from './http.js';
import { certProblems, loadTls, redirectPlain, sharePort } from './https.js';
import { attachNet } from './net.js';
import { startLoop } from './loop.js';
import { createLeaderboard } from './leaderboard.js';
import { createConnLog } from './connlog.js';
import { createDeathLog } from './deathlog.js';
import { createMatchLog } from './matchlog.js';
import { createHost } from './host.js';
import { createVersion } from './version.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Best first: the big screen puts the first address into its QR code.
const VIRTUAL = /vethernet|virtualbox|vmware|vmnet|wsl|hyper-v|docker|tailscale|zerotier|vpn|^tap|^u?tun|^wg|^virbr|^br-/i;
const rank = (name, address) => (address.startsWith('169.254.') ? 3 : VIRTUAL.test(name) || address.startsWith('192.168.56.') ? 2 : /^(192\.168|10)\./.test(address) ? 0 : 1);

export function lanUrls(port, interfaces = os.networkInterfaces(), secure = false) {
  const found = [];
  for (const [name, list] of Object.entries(interfaces))
    for (const i of list ?? []) if (i.family === 'IPv4' && !i.internal) found.push({ rank: rank(name, i.address), url: `${secure ? 'https' : 'http'}://${i.address}:${port}` });
  return found.sort((a, b) => a.rank - b.rank).map(f => f.url);
}

export async function startServer({ port = DEFAULT_PORT, host = '0.0.0.0', config = undefined, heartbeatMs = undefined, pingMs = undefined, quietMs = undefined, leaderboardFile = null, connectionLog = null, deathsFile = null, settingsFile = null, tls = null, bundled = true, log = console.log } = {}) {
  const game = new Game({ config });
  const board = createLeaderboard(leaderboardFile);      // tests keep it in memory
  const deaths = createDeathLog(deathsFile); game.onDeath = deaths.note;
  const hosting = createHost(game, { file: settingsFile, record: (event, fields) => record(event, fields) });
  game.skillByToken = token => board.skill(token);
  const record = createConnLog(connectionLog), matches = createMatchLog(game, record, { started: () => net.forgetFrames(), ended: () => net.noteFrames() });
  game.onMatchEnd = (players, winner, rounds) => { matches.won(winner); board.record(players, winner, rounds); };
  const version = createVersion(ROOT), bundle = bundled ? createBundler(ROOT) : null;
  let net, boundPort = port;
  const handler = createHttpHandler({ game, board, deaths, host: hosting, net: { kick: id => net.kick(id), pingOf: id => net.pingOf(id), framesOf: id => net.framesOf(id) }, record, version, bundle, rootDir: ROOT, getPort: () => boundPort, secure: !!tls });
  // With a certificate there are two web servers behind the one port that is listened on.
  const webs = tls ? [http.createServer(redirectPlain(handler)), https.createServer(tls, handler)] : [http.createServer(handler)];
  /** @type {any} */
  const server = tls ? sharePort(...webs) : webs[0];
  net = attachNet(webs, game, { heartbeatMs, pingMs, quietMs, record, version, host: hosting });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, host, resolve); });
  boundPort = server.address().port;

  const stopLoop = startLoop(() => { game.tick(TICK_DT); hosting.tick(TICK_DT); matches.tick(); net.broadcastTick(); }, TICK_DT * 1000, { busy: () => net.connected() });

  log(`High Noon server listening on port ${boundPort}`);
  const close = () => new Promise(resolve => { stopLoop(); net.close(); server.close(() => resolve(undefined)); server.closeAllConnections?.(); });
  return {
    port: boundPort, secure: !!tls, game, net, close,
    // Goodbye first, and a moment for it to arrive. (Scores and settings are saved whenever they change.)
    shutdown: async () => { stopLoop(); net.farewell(); for (let i = 0; i < 10 && net.connected(); i++) await new Promise(r => setTimeout(r, 50)); await close(); },
  };
}
// Ctrl+C, a closed window, a kill: the server says goodbye before it goes. (Windows ends a program killed by force without asking it.)
export function onStopSignal(proc, shutdown) {
  let going = false;
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) proc.on(signal, async () => {
    if (going) return; going = true;
    try { await shutdown(); } catch (err) { console.error('Could not stop cleanly:', err.message); }
    proc.exit(0);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT) || DEFAULT_PORT;
  const tls = loadTls(path.join(ROOT, 'data', 'tls'));
  Promise.resolve().then(() => startServer({ port, leaderboardFile: path.join(ROOT, 'data', 'leaderboard.json'), connectionLog: path.join(ROOT, 'data', 'connections.log'), deathsFile: path.join(ROOT, 'data', 'deaths.jsonl'), settingsFile: path.join(ROOT, 'data', 'settings.json'), bundled: !process.env.SEPARATE_FILES, tls, log: () => {} })).then(s => {
    onStopSignal(process, s.shutdown);
    console.log(`High Noon server running${s.secure ? ' with HTTPS' : ''}. Players join at:`);
    const urls = lanUrls(s.port, undefined, s.secure);
    if (tls) {
      const own = urls.map(u => new URL(u).hostname);
      for (const p of certProblems(tls.cert, own)) console.warn(`WARNING: ${p}. Phones will show a warning page. Run: npm run cert`);
    }
    for (const u of urls.length ? urls : [`http://localhost:${s.port}`]) console.log('  ' + u);
    if (urls.length) { const hush = answerShortName(); process.on('exit', hush); console.log(`  or, on most devices: ${shortUrl(s.port, s.secure)}`); }
    console.log(`Admin: http://localhost:${s.port}/admin`);
    console.log(`Big screen: http://localhost:${s.port}/screen`);
  }).catch(err => {
    const why = err.code === 'EADDRINUSE' ? `port ${port} is already in use. Is the server already running in another window?` : err.message;
    console.error('Could not start server:', why); process.exit(1);
  });
}
