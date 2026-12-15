import { test, after } from 'node:test'; import assert from 'node:assert/strict';
import { X509Certificate } from 'node:crypto';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import https from 'node:https'; import net from 'node:net';
import WebSocket from 'ws';
import { startServer, lanUrls } from '../server/index.js';
import { certProblems, loadTls, redirectPlain } from '../server/https.js';
import { findOpenssl, makeCert } from '../tools/make-cert.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'highnoon-tls-'));
after(() => fs.rmSync(dir, { recursive: true, force: true }));
const noOpenssl = findOpenssl() ? false : 'OpenSSL is not installed';
let made = null;
const cert = () => made ??= (makeCert(path.join(dir, 'made'), ['192.168.178.20']), loadTls(path.join(dir, 'made')));

const get = (port, url) => new Promise((resolve, reject) => {
  https.get({ host: '127.0.0.1', port, path: url, rejectUnauthorized: false, agent: false }, res => {
    let body = ''; res.on('data', c => body += c); res.on('end', () => resolve({ status: res.statusCode, body }));
  }).on('error', reject);
});
const join = url => new Promise((resolve, reject) => {
  const ws = new WebSocket(url, { rejectUnauthorized: false });
  ws.on('message', d => { const m = JSON.parse(d.toString()); if (m.t === 'welcome') { resolve(m); ws.close(); } });
  ws.on('open', () => ws.send(JSON.stringify({ t: 'join', name: 'Alice' })));
  ws.on('error', reject);
});

test('no certificate files: HTTPS stays off', () => {
  assert.equal(loadTls(path.join(dir, 'nothing')), null);
});

test('half a certificate is an error that names the missing file', () => {
  const half = path.join(dir, 'half'); fs.mkdirSync(half); fs.writeFileSync(path.join(half, 'cert.pem'), 'x');
  assert.throws(() => loadTls(half), /key\.pem/);
});

test('the made certificate is valid for the LAN address and localhost', { skip: noOpenssl }, () => {
  const x = new X509Certificate(cert().cert);
  assert.equal(x.checkIP('192.168.178.20'), '192.168.178.20');
  assert.equal(x.checkIP('127.0.0.1'), '127.0.0.1');
  assert.equal(x.checkHost('localhost'), 'localhost');
  assert.equal(x.ca, false);
  const days = (new Date(x.validTo) - new Date(x.validFrom)) / 864e5;
  assert.ok(days <= 398, `browsers refuse longer ones, got ${days}`);
});

test('the tool remakes its own certificate but never overwrites one from elsewhere', { skip: noOpenssl }, () => {
  const own = path.join(dir, 'remade');
  makeCert(own, ['10.0.0.5']); makeCert(own, ['10.0.0.6']);
  assert.ok(new X509Certificate(loadTls(own).cert).checkIP('10.0.0.6'));
  const bought = path.join(dir, 'bought'); fs.mkdirSync(bought); fs.writeFileSync(path.join(bought, 'cert.pem'), 'not ours');
  assert.throws(() => makeCert(bought, ['10.0.0.5']), /not made by this tool/);
  assert.equal(fs.readFileSync(path.join(bought, 'cert.pem'), 'utf8'), 'not ours');
});

test('with a certificate the same port serves HTTPS, WSS and plain HTTP for the host', { skip: noOpenssl }, async () => {
  const srv = await startServer({ port: 0, host: '127.0.0.1', tls: cert(), log: () => {} });
  try {
    const page = await get(srv.port, '/');
    assert.equal(page.status, 200); assert.match(page.body, /<title>High Noon<\/title>/);
    assert.ok((await join(`wss://127.0.0.1:${srv.port}`)).id !== undefined);
    assert.equal((await fetch(`http://127.0.0.1:${srv.port}/`)).status, 200);
    assert.ok((await join(`ws://127.0.0.1:${srv.port}`)).id !== undefined);
    const state = await (await fetch(`http://127.0.0.1:${srv.port}/api/admin/state`)).json();
    for (const u of state.urls) assert.match(u, /^https:\/\//);
  } finally { await srv.close(); }
});

test('closing does not wait for a connection that never says anything', { skip: noOpenssl }, async () => {
  const srv = await startServer({ port: 0, host: '127.0.0.1', tls: cert(), log: () => {} });
  const silent = net.connect(srv.port, '127.0.0.1'); silent.on('error', () => {});
  await new Promise(r => silent.once('connect', r));
  const late = new Promise((_, reject) => setTimeout(() => reject(new Error('close hangs')), 2000).unref());
  await Promise.race([srv.close(), late]);
  silent.destroy();
});

function plainRequest(remoteAddress, headers) {
  const res = { writeHead(status, h) { this.status = status; this.headers = h; }, end() {} };
  let served = false;
  redirectPlain(() => { served = true; })({ socket: { remoteAddress }, headers, url: '/check?x=1' }, res);
  return { res, served };
}

test('plain HTTP from another device is sent to HTTPS', () => {
  const { res, served } = plainRequest('192.168.178.33', { host: '192.168.178.20:3000' });
  assert.equal(served, false); assert.equal(res.status, 307, 'a permanent redirect would outlive the certificate');
  assert.equal(res.headers.location, 'https://192.168.178.20:3000/check?x=1');
});

test('plain HTTP from the host machine is served, also when a tunnel forwards it', () => {
  assert.equal(plainRequest('127.0.0.1', { host: 'localhost:3000' }).served, true);
  assert.equal(plainRequest('::1', { host: 'x.trycloudflare.com', 'x-forwarded-for': '1.2.3.4' }).served, true);
});

test('a plain request without a usable host name is refused, not redirected', () => {
  for (const headers of [{}, { host: 'a b' }, { host: 'evil.example/path' }]) {
    const { res, served } = plainRequest('192.168.178.33', headers);
    assert.equal(served, false); assert.equal(res.status, 400);
  }
});

test('join addresses start with https when the server is secure', () => {
  const urls = lanUrls(3000, { WLAN: [{ family: 'IPv4', internal: false, address: '192.168.178.20' }] }, true);
  assert.deepEqual(urls, ['https://192.168.178.20:3000']);
});

test('a certificate that expired, is about to, or misses a current address is reported', { skip: noOpenssl }, () => {
  const pem = cert().cert, day = 864e5;
  assert.deepEqual(certProblems(pem, ['192.168.178.20']), []);
  assert.match(certProblems(pem, ['192.168.178.20', '10.1.1.1']).join(), /does not cover 10\.1\.1\.1/);
  const valid = new Date(new X509Certificate(pem).validTo);
  assert.match(certProblems(pem, [], new Date(valid - 3 * day)).join(), /expires in 3 days/);
  assert.match(certProblems(pem, [], new Date(+valid + day)).join(), /expired on/);
  assert.match(certProblems('garbage', []).join(), /cannot be read/);
});
