// What helps a phone on bad Wi-Fi, and the host who wants to know what happened: the connection log, the measured ping, the
// version check, error reports from the browsers, and compressed files.
import { test, after } from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs'; import http from 'node:http'; import os from 'node:os'; import path from 'node:path'; import zlib from 'node:zlib';
import WebSocket from 'ws';
import { createConnLog, MAX_LOG_BYTES } from '../server/connlog.js';
import { clientVersion } from '../server/version.js';
import { startServer } from '../server/index.js';
import { createReporter } from '../public/js/report.js';
import { waitFor } from './wait.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'highnoon-conn-')); after(() => fs.rmSync(dir, { recursive: true, force: true }));
const file = path.join(dir, 'data', 'connections.log'), lines = () => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim().split('\n') : []);
const srv = await startServer({ port: 0, host: '127.0.0.1', heartbeatMs: 200, pingMs: 50, connectionLog: file, config: { freezeTime: 0.1, roundTime: 60 }, log: () => {} }); after(() => srv.close());
const base = `http://127.0.0.1:${srv.port}`;
const join = (name, { delay = 0, ...opts } = {}) => new Promise(resolve => {
  const ws = new WebSocket(`ws://127.0.0.1:${srv.port}`, { ...opts, ...(delay && { autoPong: false }) }), msgs = [];
  if (delay) ws.on('ping', data => setTimeout(() => ws.pong(data), delay));
  ws.on('message', d => { const m = JSON.parse(d.toString()); msgs.push(m); if (m.t === 'welcome') resolve({ ws, msgs, welcome: m }); });
  ws.on('open', () => ws.send(JSON.stringify({ t: 'join', name, token: `token-of-${name}`, touch: true }))); ws.on('error', () => {});
});
const get = (url, headers = {}) => new Promise((resolve, reject) => http.get(base + url, { headers }, res => { const c = []; res.on('data', d => c.push(d)); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(c) })); }).on('error', reject));

test('the log has one line per event, with the time, and starts a new file before it grows without end', () => {
  const f = path.join(dir, 'x', 'c.log'), log = createConnLog(f, { now: () => new Date('2026-12-23T12:00:00Z') });
  log('join', { id: 3, name: 'Eve\nl "x"', touch: true, code: undefined });
  assert.equal(fs.readFileSync(f, 'utf8'), '2026-12-23T12:00:00.000Z join id=3 name="Eve l \\"x\\"" touch=true\n');
  fs.writeFileSync(f, 'x'.repeat(MAX_LOG_BYTES)); log('drop', { id: 3 }); assert.equal(fs.readFileSync(f, 'utf8').split('\n').length, 2); assert.ok(fs.existsSync(f + '.old'));
  createConnLog(null)('join', { id: 1 });                                  // without a file: nothing to do, nothing breaks
});
test('join, drop with its code, rejoin, a dead connection, a kick: each leaves a line', async () => {
  const a = await join('Ann'); const id = a.welcome.id; await waitFor(() => lines().some(l => l.includes(` join id=${id} name="Ann" device=phone`)), { what: 'the join line' });
  a.ws.close(4999); await waitFor(() => lines().some(l => l.includes(` drop id=${id}`) && l.includes('code=4999') && /after=\d+s silent=/.test(l)), { what: 'the drop line' });
  const b = await join('Ann'); b.ws.terminate(); await waitFor(() => lines().some(l => l.includes(` drop id=${b.welcome.id}`) && l.includes('code=1006')));
  const ghost = await join('Ghost', { autoPong: false }); await waitFor(() => lines().some(l => l.includes(`heartbeat-lost id=${ghost.welcome.id}`)), { what: 'the heartbeat line' });
  const k = await join('Kim'); srv.net.kick(k.welcome.id); await waitFor(() => lines().some(l => l.includes(` kick id=${k.welcome.id}`)));
  const c = await join('Cat'), d = await join('Dan'); srv.game.startMatch(); await waitFor(() => srv.game.phase === 'live');
  c.ws.terminate(); await waitFor(() => srv.game.players.get(c.welcome.id)?.away !== null); const c2 = await join('Cat');
  await waitFor(() => lines().some(l => l.includes(` rejoin id=${c.welcome.id}`)), { what: 'the rejoin line' });
  srv.game.stopMatch(); c2.ws.close(); d.ws.close(); await waitFor(() => srv.game.players.size === 0);
});
test('the ping is measured and told to everybody, and to the host', async () => {
  const fast = await join('Fast'), slow = await join('Slow', { delay: 120 });
  await waitFor(() => { const m = fast.msgs.findLast(x => x.t === 'pings'); return m && m.ms[slow.welcome.id] >= 100 && m.ms[fast.welcome.id] < 100; }, { what: 'both pings' });
  const st = JSON.parse((await get('/api/admin/state')).body), row = n => st.players.find(p => p.name === n);
  assert.ok(row('Slow').ping >= 100 && row('Slow').ping < 400, `slow: ${row('Slow').ping}`); assert.ok(row('Fast').ping < 100);
  fast.ws.close(); slow.ws.close(); await waitFor(() => srv.game.players.size === 0);
});
test('how smoothly it runs on a device reaches the host page, and the log when the match is over or the device is gone (F2)', async () => {
  const a = await join('Flo'), b = await join('Sam'), row = async n => JSON.parse((await get('/api/admin/state')).body).players.find(p => p.name === n), say = (fps, low) => a.ws.send(JSON.stringify({ t: 'fps', fps, low, quality: 'medium' }));
  assert.equal((await row('Flo')).frames, null, 'nothing known yet'); say(9, 2); await waitFor(async () => (await row('Flo')).frames !== null);
  srv.game.startMatch(); await waitFor(() => srv.game.phase === 'live'); for (const [f, l] of [[50, 30], [20, 10], [52, 28]]) say(f, l); await waitFor(async () => (await row('Flo')).frames.fps === 52, { what: 'the newest number' });
  assert.deepEqual((await row('Flo')).frames, { fps: 52, low: 28, quality: 'medium' });
  srv.game.stopMatch(); await waitFor(() => lines().some(l => l.includes(` frames id=${a.welcome.id} name="Flo" device=phone fps=50 low=28 worst=20 quality=medium`)), { what: 'the line of the match, without the warm-up' });
  assert.equal(lines().some(l => l.includes(` frames id=${b.welcome.id}`)), false, 'nobody guesses for the others'); const i = lines().findLastIndex(l => / match-start /.test(l)); assert.ok(i >= 0 && lines().slice(i).some(l => /match-end map=\w+ mode=dynamite winner=nobody/.test(l)));
  say(33, 12); await waitFor(async () => (await row('Flo')).frames.fps === 33); a.ws.close(); await waitFor(() => lines().some(l => l.includes(` drop id=${a.welcome.id}`) && l.includes('fps=33')), { what: 'the drop line' }); b.ws.close(); await waitFor(() => srv.game.players.size === 0);
});
test('the version is the same in the page and in the welcome, and changes with any file the browser loads', async () => {
  const page = (await get('/')).body.toString(), v = /<meta name="version" content="([0-9a-f]{8,})">/.exec(page)?.[1]; assert.ok(v, 'the page says its version');
  const a = await join('Vera'); assert.equal(a.welcome.version, v); a.ws.close();
  const root = path.join(dir, 'root'); fs.mkdirSync(path.join(root, 'public', 'js'), { recursive: true }); fs.mkdirSync(path.join(root, 'shared'));
  fs.writeFileSync(path.join(root, 'public', 'js', 'a.js'), 'one'); const one = clientVersion(root); assert.equal(clientVersion(root), one);
  fs.writeFileSync(path.join(root, 'public', 'js', 'a.js'), 'two'); assert.notEqual(clientVersion(root), one);
});
test('text files go out compressed to a browser that can, whole to one that cannot, and the tag still saves a second download', async () => {
  const url = '/vendor/three/three.core.js', plain = await get(url), gz = await get(url, { 'accept-encoding': 'gzip, deflate' }), br = await get(url, { 'accept-encoding': 'gzip, deflate, br' });
  assert.equal(plain.headers['content-encoding'], undefined); assert.equal(gz.headers['content-encoding'], 'gzip'); assert.equal(br.headers['content-encoding'], 'br');
  assert.ok(gz.body.length < plain.body.length * 0.35, `${gz.body.length} of ${plain.body.length}`); assert.equal(Number(gz.headers['content-length']), gz.body.length); assert.match(gz.headers.vary, /accept-encoding/i);
  assert.ok(zlib.gunzipSync(gz.body).equals(plain.body)); assert.ok(zlib.brotliDecompressSync(br.body).equals(plain.body));
  assert.equal((await get(url, { 'accept-encoding': 'gzip', 'if-none-match': gz.headers.etag })).status, 304);
  const sound = await get('/sounds/smoke-line.mp3', { 'accept-encoding': 'gzip' }); assert.equal(sound.headers['content-encoding'], undefined, 'sound is packed already');
  const part = await get(url, { 'accept-encoding': 'gzip', range: 'bytes=0-9' }); assert.equal(part.status, 206); assert.equal(part.headers['content-encoding'], undefined);
  assert.match(zlib.gunzipSync((await get('/', { 'accept-encoding': 'gzip' })).body).toString(), /name="version" content="[0-9a-f]+"/);
});
test('an error on a phone ends up in the log, tidied and only so many a minute', async () => {
  const send = (body, type = 'application/json') => fetch(base + '/api/client-error', { method: 'POST', headers: { 'content-type': type }, body: JSON.stringify(body) }).then(r => r.status);
  assert.equal(await send({ message: 'x is not a function\nINJECTED', where: 'main.js:3:9', agent: 'Android', version: 'abc' }), 200);
  const l = await waitFor(() => lines().find(x => x.includes(' browser-error ')), { what: 'the error line' });
  assert.match(l, /message="x is not a function INJECTED" where="main\.js:3:9"/); assert.ok(!lines().some(x => x.startsWith('INJECTED')));
  assert.equal(await send({ message: 'x' }, 'text/plain'), 415); assert.equal(await send({ message: 5 }), 400);
  const got = []; for (let i = 0; i < 40; i++) got.push(await send({ message: 'again ' + i })); assert.ok(got.includes(429)); assert.ok(lines().filter(x => x.includes(' browser-error ')).length <= 30);
});
test('the browser reports each error once and stops after a few', () => {
  const sent = [], r = createReporter({ send: e => sent.push(e), agent: 'Phone', version: 'v1' });
  r.report(new TypeError('boom')); r.report(new TypeError('boom')); assert.equal(sent.length, 1); assert.equal(sent[0].message, 'TypeError: boom'); assert.equal(sent[0].agent, 'Phone'); assert.ok(sent[0].stack.length <= 600);
  r.report('just words'); r.report(undefined); for (let i = 0; i < 20; i++) r.report(new Error('n' + i)); assert.equal(sent.length, 8);
});
