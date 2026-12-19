import { test, after } from 'node:test'; import assert from 'node:assert/strict';
import { DYING, DYING_SAYINGS, SAYINGS, SIGHS } from '../public/js/audio.js';
import fs from 'node:fs';
import WebSocket from 'ws';
import { startServer, lanUrls } from '../server/index.js';
import http from 'node:http';
import { createHttpHandler, isLoopback } from '../server/http.js';
import { createDecoder } from '../shared/wire.js';

const srv = await startServer({ port: 0, host: '127.0.0.1', config: { freezeTime: 0.2, roundTime: 30 }, log: () => {} });
after(() => srv.close());
const base = `http://127.0.0.1:${srv.port}`;
import { waitFor } from './wait.js';
const sleep = ms => new Promise(r => setTimeout(r, ms));
function client() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${srv.port}`); const msgs = [];
    ws.on('message', d => msgs.push(JSON.parse(d.toString())));
    ws.on('open', () => resolve({ ws, msgs, closed: new Promise(r => ws.on('close', r)), of: t => msgs.filter(m => m.t === t) }));
    ws.on('error', reject);
  });
}
const post = (path, body) => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) }).then(r => r.json());

test('isLoopback', () => {
  for (const a of ['127.0.0.1', '::1', '::ffff:127.0.0.1']) assert.equal(isLoopback(a), true);
  assert.equal(isLoopback('192.168.1.5'), false); assert.equal(isLoopback(undefined), false);
});
test('static: / has importmap, three module served as javascript', async () => {
  const r = await fetch(base + '/'); assert.equal(r.status, 200); assert.match(await r.text(), /importmap/);
  const t = await fetch(base + '/vendor/three/three.module.js'); assert.equal(t.status, 200); assert.match(t.headers.get('content-type'), /javascript/);
});
test('static: the home screen icon the page links to is really served', async () => {
  for (const [file, type] of [['/icon.png', 'image/png'], ['/icon.svg', 'image/svg+xml']]) {
    const r = await fetch(base + file); assert.equal(r.status, 200, file); assert.equal(r.headers.get('content-type'), type);
  }
});
test('static: /shared works, traversal is blocked', async () => {
  assert.equal((await fetch(base + '/shared/physics.js')).status, 200);
  assert.equal((await fetch(base + '/js/..%2f..%2fpackage.json')).status, 404);
  assert.equal((await fetch(base + '/shared/%2e%2e/package.json')).status, 404);
  assert.equal((await fetch(base + '/nope')).status, 404);
});
test('admin routes reject non-loopback with 403', async () => {
  const h = createHttpHandler({ game: srv.game, net: srv.net, rootDir: process.cwd() });
  for (const [url, method] of [['/admin', 'GET'], ['/api/admin/state', 'GET'], ['/api/admin/start', 'POST']]) {
    let status = 0; const res = { writeHead: s => { status = s; }, end() {}, setHeader() {} };
    h({ url, method, socket: { remoteAddress: '192.168.1.5' }, headers: {}, on() {}, destroy() {} }, res); assert.equal(status, 403, url);
  }
});
test('ws join → welcome, then ≥ 10 snaps within 600 ms', async () => {
  const c = await client(); c.ws.send(JSON.stringify({ t: 'join', name: 'Alice' })); await sleep(600);
  const w = c.of('welcome')[0]; assert.ok(w && Number.isInteger(w.id)); assert.equal(w.name, 'Alice'); assert.ok(['outlaws', 'lawmen'].includes(w.team));
  assert.ok(c.of('snap').length >= 10, 'snaps ' + c.of('snap').length); assert.ok(c.of('roster').length >= 1);
  c.ws.close();
});
test('garbage and 5 KB messages are ignored; client still receives snaps', async () => {
  const c = await client(); c.ws.send(JSON.stringify({ t: 'join', name: 'G' }));
  c.ws.send('not json'); c.ws.send('x'.repeat(5000)); c.ws.send(JSON.stringify({ t: 'input', seq: 1, yaw: 'NaN', pitch: 0 })); c.ws.send(JSON.stringify({ t: 'zzz' }));
  await sleep(300); const n = c.of('snap').length; await sleep(300);
  assert.ok(c.of('snap').length > n); assert.equal(c.ws.readyState, WebSocket.OPEN); c.ws.close();
});
test('input before join is ignored; join afterwards works', async () => {
  const c = await client(); c.ws.send(JSON.stringify({ t: 'input', seq: 1, keys: { f: true }, yaw: 0, pitch: 0 })); c.ws.send(JSON.stringify({ t: 'buy', item: 'rifle' }));
  await sleep(150); assert.equal(c.msgs.length, 0);
  c.ws.send(JSON.stringify({ t: 'join', name: 'Late' })); await waitFor(() => c.of('welcome').length, { what: 'the welcome' }); assert.equal(c.of('welcome').length, 1); c.ws.close();
});
test('admin: start match → freeze; buy works; kick closes socket; leaving removes player', async () => {
  const c = await client(); c.ws.send(JSON.stringify({ t: 'join', name: 'K' })); await waitFor(() => c.of('welcome').length, { what: 'the welcome' });
  let st = await (await fetch(base + '/api/admin/state')).json(); assert.equal(st.phase, 'lobby');
  assert.equal((await post('/api/admin/config', { roundsToWin: 3 })).ok, true);
  assert.equal((await post('/api/admin/start')).ok, true);
  c.ws.send(JSON.stringify({ t: 'buy', item: 'dynamite' })); await waitFor(() => c.of('buyResult').length, { what: 'the buy answer' });
  assert.equal(c.of('buyResult')[0].ok, true);
  st = await (await fetch(base + '/api/admin/state')).json(); assert.equal(st.roundsToWin, 3); assert.ok(st.players.length >= 1);
  const me = st.players.find(p => p.name === 'K'); assert.equal((await post('/api/admin/kick', { id: me.id })).ok, true);
  await c.closed; st = await (await fetch(base + '/api/admin/state')).json(); assert.equal(st.players.find(p => p.name === 'K'), undefined);
  await post('/api/admin/stop');
});
test('closing the socket removes the player', async () => {
  const c = await client(); c.ws.send(JSON.stringify({ t: 'join', name: 'Bye' })); await waitFor(() => c.of('welcome').length, { what: 'the welcome' });
  c.ws.close();
  await waitFor(async () => !(await (await fetch(base + '/api/admin/state')).json()).players.some(p => p.name === 'Bye'), { what: 'the player to be removed' });
});
test('lanUrls returns http URLs with port', () => { for (const u of lanUrls(3000)) assert.match(u, /^http:\/\/\d+\.\d+\.\d+\.\d+:3000$/); });
test('static: the painted art is served as images and cannot be escaped from', async () => {
  const r = await fetch(base + '/art/gravel.webp'); assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'image/webp');
  assert.equal((await fetch(base + '/art/manifest.json')).status, 200);
  assert.equal((await fetch(base + '/art/..%2f..%2fpackage.json')).status, 404);
});
test('static: music is served as audio', async () => {
  const r = await fetch(base + '/music/cowboys.mp3'); assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'audio/mpeg');
  assert.equal((await fetch(base + '/music/..%2f..%2fpackage.json')).status, 404);
  const lines = f => fs.readFileSync(new URL(`../tools/${f}`, import.meta.url), 'utf8').split('\n').filter(l => l.trim() && !l.startsWith('#'));
  assert.equal(lines('smoke-sayings.txt').length, SAYINGS, 'every saying in tools/smoke-sayings.txt is played, and no more');
  assert.equal(lines('smoke-sayings-dying.txt').length, DYING_SAYINGS, 'every one in tools/smoke-sayings-dying.txt too');
  for (const name of ['smoke-line', 'smoke-horse', ...SIGHS, ...DYING]) { const c = await fetch(base + `/sounds/${name}.mp3`); assert.equal(c.status, 200, name); assert.equal(c.headers.get('content-type'), 'audio/mpeg'); }   // the smoker's voice
});
test('snapshots travel compressed and in the short wire format', async () => {
  const c = await client(); c.ws.send(JSON.stringify({ t: 'join', name: 'Wire' })); await waitFor(() => c.of('snap').length > 3, { what: 'a few snapshots' });
  assert.match(String(c.ws.extensions), /permessage-deflate/);
  const raw = c.of('snap'); assert.ok(raw.length > 3);
  assert.ok(Array.isArray(raw[0].P) && raw[0].players === undefined, 'players as rows');
  assert.equal(raw[1].map, undefined, 'the map is not repeated');
  const decode = createDecoder(), last = raw.map(decode).at(-1);
  assert.ok(last.players.some(p => p.alive !== undefined) && last.map && last.me.weapons.revolver);
  c.ws.close();
});

test('admin: a web page in the host\'s browser cannot drive it (foreign host, foreign origin, form posts)', async () => {
  const send = (headers, method = 'POST', path = '/api/admin/pause') => new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: srv.port, path, method, headers }, res => { res.resume(); res.on('end', () => resolve(res.statusCode)); });
    req.on('error', reject); req.end(method === 'POST' ? '{"on":false}' : undefined);
  });
  assert.equal(await send({ host: `evil.example:${srv.port}`, 'content-type': 'application/json' }), 403, 'a name that rebinds to this machine');
  assert.equal(await send({ origin: 'http://evil.example', 'content-type': 'application/json' }), 403, 'a page from elsewhere');
  assert.equal(await send({ 'content-type': 'text/plain' }), 415, 'a form post');
  assert.equal(await send({ host: `evil.example:${srv.port}` }, 'GET', '/admin'), 403, 'the admin page itself');
  assert.equal(await send({ origin: `http://127.0.0.1:${srv.port}`, 'content-type': 'application/json' }), 200, 'the admin page\'s own request');
  assert.equal(await send({ host: `localhost:${srv.port}`, 'content-type': 'application/json' }), 200, 'by the name localhost');
});

test('kick: the player is sent away with a reason, loses their place, and cannot come straight back', async () => {
  const c = await client(); c.ws.send(JSON.stringify({ t: 'join', name: 'Rowdy', token: 'kick-me-1' }));
  await waitFor(() => c.of('welcome').length, { what: 'the welcome' });
  const id = c.of('welcome')[0].id;
  const closed = new Promise(r => c.ws.on('close', code => r(code)));
  assert.equal((await post('/api/admin/kick', { id })).ok, true);
  assert.equal(await closed, 4000);
  const again = await client(); again.ws.send(JSON.stringify({ t: 'join', name: 'Rowdy', token: 'kick-me-1' }));
  await waitFor(() => again.of('reject').length, { what: 'the refusal' });
  assert.equal(again.of('reject')[0]?.reason, 'kicked');
  await post('/api/admin/stop', {}); again.ws.close();
});

test('static: files carry a tag (a second ask gets 304) and answer range requests, as Safari wants for sound', async () => {
  const first = await fetch(base + '/art/manifest.json'); const etag = first.headers.get('etag');
  assert.ok(etag, 'an ETag'); assert.equal(first.headers.get('accept-ranges'), 'bytes'); await first.arrayBuffer();
  const again = await fetch(base + '/art/manifest.json', { headers: { 'if-none-match': etag } });
  assert.equal(again.status, 304); assert.equal((await again.arrayBuffer()).byteLength, 0);
  const whole = Buffer.from(await (await fetch(base + '/music/cowboys.mp3')).arrayBuffer());
  const part = await fetch(base + '/music/cowboys.mp3', { headers: { range: 'bytes=10-19' } });
  assert.equal(part.status, 206); assert.equal(part.headers.get('content-range'), `bytes 10-19/${whole.length}`);
  assert.deepEqual(Buffer.from(await part.arrayBuffer()), whole.subarray(10, 20));
  const tail = await fetch(base + '/music/cowboys.mp3', { headers: { range: 'bytes=-5' } });
  assert.deepEqual(Buffer.from(await tail.arrayBuffer()), whole.subarray(whole.length - 5));
  assert.equal((await fetch(base + '/music/cowboys.mp3', { headers: { range: `bytes=${whole.length + 5}-` } })).status, 416);
});
