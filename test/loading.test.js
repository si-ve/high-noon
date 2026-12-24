// Getting the game into a browser quickly, and saying so when the server goes away.
import { test, after } from 'node:test'; import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import WebSocket from 'ws';
import { onStopSignal, startServer } from '../server/index.js';
import { createVersion, moduleList } from '../server/version.js';
import { createDecoder } from '../shared/wire.js';
import { createReconnect } from '../public/js/reconnect.js';
import { awayText, reconnectText } from '../public/js/logic.js';
import { waitFor } from './wait.js';

const srv = await startServer({ port: 0, host: '127.0.0.1', bundled: false, log: () => {} }); after(() => srv.close());
const base = `http://127.0.0.1:${srv.port}`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'highnoon-load-')); after(() => fs.rmSync(dir, { recursive: true, force: true }));

test('the join screen says which version this is, and the changelog begins with it', async () => {
  const page = await (await fetch(base + '/')).text(), [, release, build] = /id="version">Version (\d+) &middot; ([0-9a-f]{12})</.exec(page) ?? [];
  const { version } = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(release, version.split('.')[0]); assert.ok(page.includes(`name="version" content="${build}"`));
  assert.match(fs.readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8'), new RegExp(`^# Changelog\\s[^#]*## Version ${release}\\b`));
});

test('the page asks for every module at once, each under an address that may be kept for good', async () => {
  const page = await (await fetch(base + '/')).text(), version = /name="version" content="([0-9a-f]+)"/.exec(page)[1];
  assert.ok(!/%[A-Z]+%/.test(page), 'nothing left to fill in');
  const preloads = [...page.matchAll(/<link rel="modulepreload" href="([^"]+)" data-size="(\d+)">/g)].map(m => ({ url: m[1], size: Number(m[2]) }));
  assert.ok(preloads.length > 40, `${preloads.length} modules`);
  for (const part of ['/public/js/main.js', '/public/js/renderer.js', '/shared/map.js', '/vendor/three/three.module.js', '/vendor/three/three.core.js']) assert.ok(preloads.some(p => p.url === `/v/${version}${part}`), part);
  for (const { url, size } of preloads) {
    const r = await fetch(base + url), body = await r.arrayBuffer(); assert.equal(r.status, 200, url); assert.equal(body.byteLength, size, url);
    assert.match(r.headers.get('cache-control'), /max-age=31536000.*immutable/, url);
  }
  // As the browser sees it: every import, followed from its own address, is one of these.
  for (const { url } of preloads) for (const [, to] of (await (await fetch(base + url)).text()).matchAll(/^\s*(?:import|export)\s[^'"]*?from '(\.[^']+)'/gm)) { const at = new URL(to, base + url).pathname; assert.ok(preloads.some(p => p.url === at), `${url} imports ${at}`); }
  for (const [, url] of page.matchAll(/(?:href|src)="(\/v\/[^"]+)"/g)) assert.equal((await fetch(base + url)).status, 200, url);
  assert.match(page, new RegExp(`"three":"/v/${version}/vendor/three/three.module.js"`), 'one three.js, not two');
});
test('the page itself, plain addresses and the files of another version are asked for again every time', async () => {
  for (const url of ['/', '/js/main.js', '/v/000000000000/public/js/main.js', '/screen', '/check']) { const r = await fetch(base + url); assert.equal(r.status, 200, url); assert.equal(r.headers.get('cache-control'), 'no-cache', url); }
  assert.equal((await fetch(base + '/v/000000000000/public/js/..%2f..%2fpackage.json')).status, 404); assert.equal((await fetch(base + '/v/000000000000/admin')).status, 404); assert.equal((await fetch(base + '/v/zz')).status, 404);
});
test('the version follows a file that is changed while the server runs, a sound or picture too', () => {
  for (const d of ['public/js', 'public/sounds', 'shared']) fs.mkdirSync(path.join(dir, d), { recursive: true });
  fs.writeFileSync(path.join(dir, 'public/js/main.js'), "import { b } from './b.js';\nimport '../../shared/c.js';"); fs.writeFileSync(path.join(dir, 'public/js/b.js'), "export { d } from './d.js'; export const b = 1;"); fs.writeFileSync(path.join(dir, 'public/js/d.js'), "import { b } from './b.js'; export const d = 2;");
  fs.writeFileSync(path.join(dir, 'shared/c.js'), '1'); fs.writeFileSync(path.join(dir, 'public/js/unused.js'), '1'); fs.writeFileSync(path.join(dir, 'public/sounds/a.mp3'), 'one');
  const version = createVersion(dir), first = version(); assert.match(first, /^[0-9a-f]{12}$/); assert.equal(version(), first);
  fs.writeFileSync(path.join(dir, 'public/sounds/a.mp3'), 'three'); const second = version(); assert.notEqual(second, first);
  fs.writeFileSync(path.join(dir, 'shared/c.js'), '22'); assert.notEqual(version(), second);
  assert.deepEqual(moduleList(dir, '/js/main.js').map(m => m.url), ['/js/main.js', '/js/b.js', '/js/d.js', '/shared/c.js'], 'what main.js needs, and only that');
});

test('a server that is stopped says goodbye to players and the big screen before it goes', async () => {
  const s = await startServer({ port: 0, host: '127.0.0.1', log: () => {} }), got = [];
  const open = hello => new Promise(resolve => { const ws = new WebSocket(`ws://127.0.0.1:${s.port}`), log = { msgs: [], code: null }; got.push(log); ws.on('open', () => ws.send(JSON.stringify(hello))); ws.on('message', d => { log.msgs.push(JSON.parse(d.toString()).t); resolve(); }); ws.on('close', c => { log.code = c; }); });
  await open({ t: 'join', name: 'Ann' }); await open({ t: 'watch' });
  const t = Date.now(); await s.shutdown(); assert.ok(Date.now() - t < 2000, 'and does not take long');
  await waitFor(() => got.every(g => g.code !== null)); for (const g of got) { assert.equal(g.msgs.at(-1), 'bye'); assert.equal(g.code, 1012); }
  await assert.rejects(fetch(`http://127.0.0.1:${s.port}/`));
});
test('Ctrl+C, a closed window and a kill all stop it that way, once', async () => {
  const proc = new EventEmitter(), log = []; proc.exit = c => log.push('exit ' + c);
  onStopSignal(proc, async () => { log.push('bye'); });
  proc.emit('SIGINT'); proc.emit('SIGTERM'); await waitFor(() => log.length === 2); assert.deepEqual(log, ['bye', 'exit 0']);
  for (const s of ['SIGHUP', 'SIGBREAK']) { const p = new EventEmitter(), l = []; p.exit = c => l.push(c); onStopSignal(p, async () => { throw new Error('stuck'); }); p.emit(s); await waitFor(() => l.length === 1, { what: s }); }
});

test('while it reconnects the page counts the tries, and says how long you were away', async () => {
  const tries = []; let fails = 2;
  const r = createReconnect({ connect: async () => { if (fails-- > 0) throw new Error('down'); return {}; }, onLost() {}, onTry: n => tries.push(n), onBack() {}, onGiveUp() {}, finalText: 'x', wait: async () => {} });
  await r.start(); assert.deepEqual(tries, [1, 2, 3]);
  assert.equal(reconnectText(0), 'Connection lost – trying to get back…'); assert.equal(reconnectText(3), 'Reconnecting… (try 3)'); assert.equal(reconnectText(3, { stopping: true }), 'The server is restarting – back in a moment (try 3)');
  assert.equal(awayText(1.4), ''); assert.equal(awayText(12.2), 'You were away 12 s'); assert.equal(awayText(125), 'You were away 2 min');
});

test('reading a snapshot copies only what has changed', () => {
  const read = createDecoder(), horses = [{ x: 1 }], one = read({ t: 'snap', P: [], me: { hp: 100, weapons: { knife: {} } }, horses, tick: 1 }), two = read({ t: 'snap', P: [], me: { hp: 90 }, tick: 2 });
  assert.deepEqual([one.tick, two.tick, one.me.hp, two.me.hp], [1, 2, 100, 90], 'the older one stays as it was');
  assert.equal(two.horses, one.horses, 'the same horses, not a copy'); assert.equal(two.me.weapons, one.me.weapons);
});
