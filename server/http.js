import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import zlib from 'node:zlib';
import { lanUrls } from './index.js';
import { SHORT_NAME, shortUrl } from './shortname.js';
import { personaOf } from './persona.js';
import { bundleName } from './bundle.js';
import { moduleList } from './version.js';

export const isLoopback = addr => addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
// A request that came through a tunnel or proxy on this machine looks local but is not: those add forwarding headers.
const FORWARDED = ['x-forwarded-for', 'cf-connecting-ip', 'x-real-ip', 'forwarded'];
export const isLocal = req => isLoopback(req.socket.remoteAddress) && !FORWARDED.some(h => req.headers[h]);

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

// Who may host from inside the game: the page in a browser on this very machine, whichever of its addresses was opened. A connection
// to oneself has the same address at both ends, which nobody else on the Wi-Fi can have. As with the admin page, the name must be
// one of this machine's own, and the page must have come from here.
const bare = address => String(address ?? '').replace(/^::ffff:/, '');
export function mayHost(req) {
  const { remoteAddress, localAddress } = req.socket, name = (req.headers.host ?? '').replace(/:\d+$/, '').toLowerCase(), { origin } = req.headers;
  if (FORWARDED.some(h => req.headers[h]) || !(isLoopback(remoteAddress) || (remoteAddress && bare(remoteAddress) === bare(localAddress)))) return false;
  if (!LOCAL_NAMES.has(name) && name !== bare(localAddress) && name !== SHORT_NAME) return false;
  if (origin === undefined) return true;                // not a browser
  try { return new URL(origin).host.toLowerCase() === req.headers.host.toLowerCase(); } catch { return false; }
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.mp3': 'audio/mpeg', '.webp': 'image/webp', '.webm': 'video/webm' };

// What is worth packing. (Pictures and sound are packed already.) A browser takes brotli only over HTTPS or on localhost, so a phone
// on the Wi-Fi gets gzip.
const PACKED = new Set(['.js', '.css', '.html', '.svg', '.json']);
const PACK = {
  br: promisify((data, done) => zlib.brotliCompress(data, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 7, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: data.length } }, done)),
  gzip: promisify((data, done) => zlib.gzip(data, { level: 9 }, done)),
};
const packingFor = (req, file) => {
  if (!PACKED.has(path.extname(file)) || req.headers.range) return null;
  const takes = (req.headers['accept-encoding'] ?? '').split(',').map(s => s.trim()).filter(s => !/;\s*q=0(\.0*)?$/.test(s)).map(s => s.split(';')[0]);
  return takes.includes('br') ? 'br' : takes.includes('gzip') ? 'gzip' : null;
};
const MAX_ERRORS_A_MINUTE = 30;

// The number people can say ("we play version 11"); the long one next to it changes with every file.
const RELEASE = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version.split('.')[0];

export function createHttpHandler({ game, net, board, deaths = null, host = null, rootDir, getPort = () => 0, secure = false, record = (..._) => {}, version = () => String(), bundle = null }) {
  const packed = new Map();                       // file + packing -> { tag, data: Promise<Buffer> }: each file is packed once, until it changes
  // A page gets the version into its addresses, and a list of the modules its script needs. `current`: the version last handed
  // out; only files asked for under that one are true to their address, and may be kept.
  let current = null;
  const addressOf = (v, url) => `/v/${v}${/^\/(shared|vendor)\//.test(url) ? '' : '/public'}${url}`;
  const fillIn = (entry, v, whole) => data => Buffer.from((whole ? data.toString('utf8').replace(`/public${entry}"`, `/public${bundleName(entry)}"`) : data.toString('utf8')).replace('%PRELOAD%', () => (whole ? (entry === '/js/main.js' ? [] : [{ url: bundleName(entry), size: whole.length }]) : moduleList(rootDir, entry)).map(m => `<link rel="modulepreload" href="${addressOf(v, m.url)}" data-size="${m.size}">`).join('\n')).replace('%SIZE%', whole?.length ?? 0).replace('%RELEASE%', RELEASE).replaceAll('%VERSION%', v));
  async function pack(file, packing, tag, change) {
    return packOnce(`${packing}:${file}`, tag, () => fs.promises.readFile(file).then(d => (change ? change(d) : d)).then(d => (packing ? PACK[packing](d) : d)));
  }
  function packOnce(key, tag, make) {
    const have = packed.get(key); if (have?.tag === tag) return have.data;
    const data = make(); packed.set(key, { tag, data }); data.catch(() => packed.delete(key));
    return data;
  }
  let errorsSince = 0, errorCount = 0;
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
  const sendFile = (req, res, file, { change = null, tag = '', keep = false } = {}) => {
    fs.stat(file, (err, st) => {
      if (err || !st.isFile()) return send(res, 404, 'Not found', 'text/plain');
      const packing = packingFor(req, file), etag = `"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}${tag}${packing ? '-' + packing : ''}"`;
      const headers = { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'cache-control': keep ? 'public, max-age=31536000, immutable' : 'no-cache', etag, 'last-modified': st.mtime.toUTCString(), 'accept-ranges': 'bytes', ...(PACKED.has(path.extname(file)) && { vary: 'accept-encoding' }) };
      if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); return void res.end(); }
      if (packing || change) return void pack(file, packing, etag, change).then(data => {
        res.writeHead(200, { ...headers, ...(packing && { 'content-encoding': packing }), 'content-length': data.length }); res.end(req.method === 'HEAD' ? undefined : data);
      }).catch(() => { if (!res.headersSent) send(res, 500, 'error', 'text/plain'); });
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
  const PAGES = { '/': ['index.html', '/js/main.js'], '/screen': ['screen.html', '/js/screen.js'], '/check': ['check.html', '/js/check.js'], '/maps': ['mapview.html', '/js/mapview.js'] };
  const bundles = new Map(Object.values(PAGES).map(([, entry]) => [bundleName(entry), entry]));
  async function sendPage(req, res, [name, entry]) {
    const v = version(), whole = await bundle?.(entry, v); current = v;
    sendFile(req, res, path.join(pub, name), { change: fillIn(entry, v, whole), tag: `-${v}${whole ? 'b' : ''}` });
  }
  async function sendBundle(req, res, entry, asked) {
    const v = version(), whole = await bundle?.(entry, v); if (!whole) return send(res, 404, 'Not found', 'text/plain');
    const packing = packingFor(req, entry), body = packing ? await packOnce(`${packing}:bundle:${entry}`, v, () => PACK[packing](whole)) : whole;
    res.writeHead(200, { 'content-type': TYPES['.js'], 'cache-control': asked === v ? 'public, max-age=31536000, immutable' : 'no-cache', vary: 'accept-encoding', ...(packing && { 'content-encoding': packing }), 'content-length': body.length });
    res.end(req.method === 'HEAD' ? undefined : body);
  }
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
        phase: r.phase, round: r.round, score: r.score, roundsToWin: game.cfg.roundsToWin, urls: lanUrls(getPort(), undefined, secure), short: shortUrl(getPort(), secure),
        config: { map: game.map.id, roundsToWin: game.cfg.roundsToWin, roundTime: game.cfg.roundTime, freezeTime: game.cfg.freezeTime, bombTime: game.cfg.bombTime, deadCam: game.cfg.deadCam, nightRounds: game.cfg.nightRounds, pinata: game.cfg.pinata, botSkill: game.cfg.botSkill, mode: game.cfg.mode, killsToWin: game.cfg.killsToWin, matchTime: game.cfg.matchTime }, host: host ? { ...host.settings, night: host.night(), voting: !!game.vote } : null, paused: game.paused,
        players: [...game.players.values()].map(p => ({ id: p.id, name: p.name, team: p.team, kills: p.kills, deaths: p.deaths, money: p.money, alive: p.alive, bot: !!p.bot, ...(p.bot && { kind: personaOf(p).name }), touch: !!p.touch, away: p.away !== null, asleep: p.asleep, ping: net.pingOf?.(p.id) ?? null, frames: net.framesOf?.(p.id) ?? null })),
      });
    }
    if (route === 'leaderboard' && req.method === 'GET') return send(res, 200, board.top());
    if (route === 'deaths' && req.method === 'GET') return send(res, 200, deaths?.of(new URL(req.url, 'http://x').searchParams.get('map')) ?? []);
    if (req.method !== 'POST') return send(res, 404, 'Not found', 'text/plain');
    const body = await readBody(req);
    if (body === null) return send(res, 400, { ok: false, reason: 'bad-request' });
    if (route === 'start') return send(res, 200, (host ? host.start() : game.startMatch()));
    if (route === 'stop') { game.stopMatch(); return send(res, 200, { ok: true }); }
    if (route === 'kick') return send(res, 200, { ok: net.kick(body.id) });
    if (route === 'config') return send(res, 200, (host?.config ?? (c => game.setConfig(c)))(body));
    if (route === 'host' && host) return send(res, 200, host.set(body));
    if (['next', 'vote', 'night'].includes(route) && host) return send(res, 200, host.command(route));
    if (route === 'team') return send(res, 200, game.moveToTeam(body.id, body.team));
    if (route === 'shuffle') return send(res, 200, game.shuffleTeams());
    if (route === 'balance') return send(res, 200, host ? host.command('balance') : game.balanceTeams());
    if (route === 'pause') return send(res, 200, game.setPaused(body.on));
    if (route === 'bot-add') { const r = game.addBot(body.team); return send(res, 200, r.ok ? { ok: true, id: r.player.id } : r); }
    if (route === 'bot-remove') return send(res, 200, game.removeBot() ? { ok: true } : { ok: false, reason: 'no-bots' });
    if (route === 'leaderboard-reset') { board.reset(); return send(res, 200, { ok: true }); }
    return send(res, 404, 'Not found', 'text/plain');
  }

  // An error in somebody's browser. Anybody on the network may send one, so: JSON only, short, and only so many a minute.
  async function clientError(req, res) {
    if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) return send(res, 415, 'Send JSON', 'text/plain');
    if (Date.now() - errorsSince > 60000) { errorsSince = Date.now(); errorCount = 0; }
    const e = await readBody(req);
    if (typeof e?.message !== 'string') return send(res, 400, { ok: false });
    if (++errorCount > MAX_ERRORS_A_MINUTE) return send(res, 429, { ok: false });
    const text = k => (typeof e[k] === 'string' && e[k] ? e[k] : undefined);
    record('browser-error', { message: e.message, where: text('where'), stack: text('stack'), agent: text('agent'), version: text('version') });
    send(res, 200, { ok: true });
  }

  return (req, res) => {
    try {
      let pathname;
      try { pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { return send(res, 404, 'Not found', 'text/plain'); }
      const isAdmin = pathname === '/admin' || pathname === '/screen' || pathname === '/maps' || pathname.startsWith('/api/admin/');
      if (isAdmin && !isLocal(req)) return send(res, 403, 'Admin is only available on the server machine', 'text/plain');
      const refusal = isAdmin && adminRefusal(req, pathname.startsWith('/api/admin/'));
      if (refusal) return send(res, refusal[0], refusal[1], 'text/plain');
      if (Object.hasOwn(PAGES, pathname)) return void sendPage(req, res, PAGES[pathname]).catch(() => send(res, 500, 'error', 'text/plain'));
      if (pathname === '/api/client-error' && req.method === 'POST') return void clientError(req, res).catch(() => send(res, 500, 'error', 'text/plain'));
      if (pathname === '/admin') return sendFile(req, res, path.join(pub, 'admin.html'));
      if (pathname === '/awake.webm' || pathname === '/icon.png' || pathname === '/icon.svg') return sendFile(req, res, path.join(pub, pathname.slice(1)));
      if (pathname === '/api/ping') { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return void res.end('{"ok":true}'); }      // for /check to time
      if (pathname.startsWith('/api/admin/')) return void admin(req, res, pathname.slice('/api/admin/'.length)).catch(() => send(res, 500, 'error', 'text/plain'));
      const [, asked, rest] = /^\/v\/([0-9a-f]+)(?:\/public)?(\/.*)$/.exec(pathname) ?? [null, null, pathname];      // /v/<version>/public/js/main.js
      if (bundles.has(rest)) return void sendBundle(req, res, bundles.get(rest), asked).catch(() => send(res, 500, 'error', 'text/plain'));
      for (const [prefix, dir] of mounts) {
        if (!rest.startsWith(prefix)) continue;
        const file = path.resolve(dir, '.' + path.sep + rest.slice(prefix.length));
        if (!file.startsWith(dir + path.sep)) return send(res, 404, 'Not found', 'text/plain');
        return sendFile(req, res, file, { keep: asked !== null && asked === current });
      }
      return send(res, 404, 'Not found', 'text/plain');
    } catch (err) { console.error('http error', err); try { send(res, 500, 'error', 'text/plain'); } catch {} }
  };
}
