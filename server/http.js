import fs from 'node:fs';
import path from 'node:path';
import { lanUrls } from './index.js';

export const isLoopback = addr => addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
// A request that came through a tunnel or proxy on this machine looks local but is not: those add forwarding headers.
export const isLocal = req => isLoopback(req.socket.remoteAddress) && !['x-forwarded-for', 'cf-connecting-ip', 'x-real-ip', 'forwarded'].some(h => req.headers[h]);

// A web page open in the host's own browser can send requests to this machine too (a form, or a name that points at 127.0.0.1).
// So the admin also wants a local name in Host, no foreign Origin, and a JSON body, which a plain cross-site form cannot send.
const LOCAL_NAMES = new Set(['localhost', '127.0.0.1', '[::1]']);
export function adminRefusal(req, api) {
  const host = (req.headers.host ?? '').replace(/:\d+$/, '').toLowerCase();
  if (!LOCAL_NAMES.has(host)) return [403, 'Admin is only available under localhost'];
  if (!api) return null;
  const origin = req.headers.origin;
  if (origin !== undefined) { try { if (new URL(origin).host.toLowerCase() !== req.headers.host.toLowerCase()) return [403, 'Foreign origin']; } catch { return [403, 'Foreign origin']; } }
  if (req.method === 'POST' && !/^application\/json\b/i.test(req.headers['content-type'] ?? '')) return [415, 'Send JSON'];
  return null;
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.mp3': 'audio/mpeg', '.webp': 'image/webp' };

export function createHttpHandler({ game, net, board, rootDir, getPort = () => 0, secure = false }) {
  const mounts = [
    ['/shared/', path.join(rootDir, 'shared')],
    ['/vendor/three/', path.join(rootDir, 'node_modules', 'three', 'build')],
    ['/js/', path.join(rootDir, 'public', 'js')],
    ['/css/', path.join(rootDir, 'public', 'css')],
    ['/music/', path.join(rootDir, 'public', 'music')],
    ['/sounds/', path.join(rootDir, 'public', 'sounds')],
    ['/art/', path.join(rootDir, 'public', 'art')],
  ];
  const pub = path.join(rootDir, 'public');
  const send = (res, status, body, type = 'application/json') => {
    res.writeHead(status, { 'content-type': type, 'cache-control': 'no-cache' });
    res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
  };
  // Files are streamed, not read whole. A browser that asks again with the tag it was given gets a bare 304, and a range
  // request (Safari asks for every sound and video that way) gets just that piece.
  const sendFile = (req, res, file) => {
    fs.stat(file, (err, st) => {
      if (err || !st.isFile()) return send(res, 404, 'Not found', 'text/plain');
      const etag = `"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
      const headers = { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache', etag, 'last-modified': st.mtime.toUTCString(), 'accept-ranges': 'bytes' };
      if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); return void res.end(); }
      const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
      let start = 0, end = st.size - 1, status = 200;
      if (range && (range[1] || range[2])) {
        if (range[1] === '') { start = Math.max(0, st.size - Number(range[2])); }                 // the last n bytes
        else { start = Number(range[1]); if (range[2] !== '') end = Math.min(end, Number(range[2])); }
        if (start > end || start >= st.size) { res.writeHead(416, { 'content-range': `bytes */${st.size}` }); return void res.end(); }
        status = 206; headers['content-range'] = `bytes ${start}-${end}/${st.size}`;
      }
      headers['content-length'] = end - start + 1;
      res.writeHead(status, headers);
      if (req.method === 'HEAD') return void res.end();
      const stream = fs.createReadStream(file, { start, end });
      stream.on('error', () => res.destroy());
      stream.pipe(res);
    });
  };
  const readBody = req => new Promise(resolve => {
    let n = 0; const chunks = [];
    req.on('data', c => { n += c.length; if (n > 4096) { req.destroy(); resolve(null); } else chunks.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString() || '{}')); } catch { resolve(null); } });
    req.on('error', () => resolve(null));
  });

  async function admin(req, res, route) {
    if (route === 'state' && req.method === 'GET') {
      const r = game.rounds;
      return send(res, 200, {
        phase: r.phase, round: r.round, score: r.score, roundsToWin: game.cfg.roundsToWin, urls: lanUrls(getPort(), undefined, secure),
        config: { map: game.map.id, roundsToWin: game.cfg.roundsToWin, roundTime: game.cfg.roundTime, freezeTime: game.cfg.freezeTime, bombTime: game.cfg.bombTime, deadCam: game.cfg.deadCam, botSkill: game.cfg.botSkill }, paused: game.paused,
        players: [...game.players.values()].map(p => ({ id: p.id, name: p.name, team: p.team, kills: p.kills, deaths: p.deaths, money: p.money, alive: p.alive, bot: !!p.bot, touch: !!p.touch, away: p.away !== null })),
      });
    }
    if (route === 'leaderboard' && req.method === 'GET') return send(res, 200, board.top());
    if (req.method !== 'POST') return send(res, 404, 'Not found', 'text/plain');
    const body = await readBody(req);
    if (body === null) return send(res, 400, { ok: false, reason: 'bad-request' });
    if (route === 'start') return send(res, 200, game.startMatch());
    if (route === 'stop') { game.stopMatch(); return send(res, 200, { ok: true }); }
    if (route === 'kick') return send(res, 200, { ok: net.kick(body.id) });
    if (route === 'config') return send(res, 200, game.setConfig(body));
    if (route === 'team') return send(res, 200, game.moveToTeam(body.id, body.team));
    if (route === 'shuffle') return send(res, 200, game.shuffleTeams());
    if (route === 'pause') return send(res, 200, game.setPaused(body.on));
    if (route === 'bot-add') { const r = game.addBot(body.team); return send(res, 200, r.ok ? { ok: true, id: r.player.id } : r); }
    if (route === 'bot-remove') return send(res, 200, game.removeBot() ? { ok: true } : { ok: false, reason: 'no-bots' });
    if (route === 'leaderboard-reset') { board.reset(); return send(res, 200, { ok: true }); }
    return send(res, 404, 'Not found', 'text/plain');
  }

  return (req, res) => {
    try {
      let pathname;
      try { pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { return send(res, 404, 'Not found', 'text/plain'); }
      const isAdmin = pathname === '/admin' || pathname === '/screen' || pathname.startsWith('/api/admin/');
      if (isAdmin && !isLocal(req)) return send(res, 403, 'Admin is only available on the server machine', 'text/plain');
      const refusal = isAdmin && adminRefusal(req, pathname.startsWith('/api/admin/'));
      if (refusal) return send(res, refusal[0], refusal[1], 'text/plain');
      if (pathname === '/') return sendFile(req, res, path.join(pub, 'index.html'));
      if (pathname === '/admin') return sendFile(req, res, path.join(pub, 'admin.html'));
      if (pathname === '/screen') return sendFile(req, res, path.join(pub, 'screen.html'));
      if (pathname === '/check') return sendFile(req, res, path.join(pub, 'check.html'));
      if (pathname === '/icon.png' || pathname === '/icon.svg') return sendFile(req, res, path.join(pub, pathname.slice(1)));
      if (pathname === '/api/ping') { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return void res.end('{"ok":true}'); }      // for /check to time
      if (pathname.startsWith('/api/admin/')) return void admin(req, res, pathname.slice('/api/admin/'.length)).catch(() => send(res, 500, 'error', 'text/plain'));
      for (const [prefix, dir] of mounts) {
        if (!pathname.startsWith(prefix)) continue;
        const file = path.resolve(dir, '.' + path.sep + pathname.slice(prefix.length));
        if (!file.startsWith(dir + path.sep)) return send(res, 404, 'Not found', 'text/plain');
        return sendFile(req, res, file);
      }
      return send(res, 404, 'Not found', 'text/plain');
    } catch (err) { console.error('http error', err); try { send(res, 500, 'error', 'text/plain'); } catch {} }
  };
}
