import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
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
// `answer` is what gets typed when the script asks; `code` 3 tells start-server.bat not to start a server.
async function stopOld(port, { args = [], answer = '' } = {}) {
  const child = spawn(process.execPath, ['tools/stop-old-server.js', ...args], { cwd: ROOT, env: { ...process.env, PORT: String(port) } });
  let stdout = '';
  child.stdout.on('data', d => { stdout += d; });
  child.stdin.end(answer);
  const [code] = await once(child, 'close');
  return { code, stdout };
}

// A High Noon server is running; the script must stop it.
async function stops(t, how) {
  const port = await freePort();
  const old = await startNode(t, ROOT, port);
  const gone = once(old, 'exit');
  const result = await stopOld(port, how);
  assert.match(result.stdout, /Stopped the server/);
  assert.equal(await isFree(port), true);
  await gone;
  return result;
}

test('a server that is still running is restarted unless told otherwise', windows, async t => {
  const { code, stdout } = await stops(t);
  assert.match(stdout, /already running/);
  assert.equal(code, 0);
});

test('answering S stops the server and starts no new one', windows, async t => {
  assert.equal((await stops(t, { answer: 's\n' })).code, 3);
});

test('"start-server.bat stop" ends the server without asking', windows, async t => {
  const { code, stdout } = await stops(t, { args: ['stop'] });
  assert.doesNotMatch(stdout, /already running/);
  assert.equal(code, 3);
});

test('"stop" with no server running just says so', windows, async () => {
  const { code, stdout } = await stopOld(await freePort(), { args: ['stop'] });
  assert.match(stdout, /No server is running/);
  assert.equal(code, 3);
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
  const { code, stdout } = await stopOld(port);
  assert.match(stdout, /another program/);
  assert.equal(code, 0);
  assert.equal((await stopOld(port, { args: ['stop'] })).code, 3);
  assert.equal(other.exitCode, null);
  assert.equal(await isFree(port), false);
});

test('nothing is said when the port is free', windows, async () => {
  const { code, stdout } = await stopOld(await freePort());
  assert.equal(stdout, '');
  assert.equal(code, 0);
});
