import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFile } from 'node:child_process';
import { once } from 'node:events';
import { promisify } from 'node:util';
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const run = promisify(execFile);
const windows = { skip: process.platform !== 'win32' && 'start-server.bat is Windows only', timeout: 30_000 };

// Every test uses a spare port, so a server running on 3000 is never touched.
const listen = port => new Promise((resolve, reject) => {
  const s = net.createServer().once('error', reject);
  s.listen(port, '0.0.0.0', () => resolve(s));
});
const close = s => new Promise(resolve => s.close(resolve));
async function freePort() {
  const s = await listen(0), { port } = s.address();
  await close(s);
  return port;
}
const isFree = port => listen(port).then(close).then(() => true, () => false);

async function startNode(t, cwd, port) {
  const child = spawn(process.execPath, ['server/index.js'], { cwd, env: { ...process.env, PORT: String(port) } });
  t.after(() => child.kill());
  await once(child.stdout, 'data');
  return child;
}
const stopOld = port => run(process.execPath, ['tools/stop-old-server.js'], { cwd: ROOT, env: { ...process.env, PORT: String(port) } });

test('a server that is still running is stopped', windows, async t => {
  const port = await freePort();
  const old = await startNode(t, ROOT, port);
  const gone = once(old, 'exit');
  const { stdout } = await stopOld(port);
  assert.match(stdout, /Stopped the server/);
  assert.equal(await isFree(port), true);
  await gone;
});

test('another program on the port is left running', windows, async t => {
  // Same command line as ours, but it is not this game.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'other-'));
  let other;
  // The server must be gone before its folder can be removed.
  t.after(async () => {
    if (other && other.exitCode === null && other.signalCode === null) { const gone = once(other, 'exit'); other.kill(); await gone; }
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10 });
  });
  fs.mkdirSync(path.join(dir, 'server'));
  fs.writeFileSync(path.join(dir, 'server', 'index.js'),
    "require('node:http').createServer((q, r) => r.end('something else')).listen(Number(process.env.PORT), '0.0.0.0', () => console.log('up'));\n");
  const port = await freePort();
  other = await startNode(t, dir, port);
  const { stdout } = await stopOld(port);
  assert.match(stdout, /another program/);
  assert.equal(other.exitCode, null);
  assert.equal(await isFree(port), false);
});

test('nothing is said when the port is free', windows, async () => {
  const { stdout } = await stopOld(await freePort());
  assert.equal(stdout, '');
});
