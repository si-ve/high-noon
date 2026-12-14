import { test } from 'node:test'; import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import http from 'node:http';
import net from 'node:net';
import fs from 'node:fs';
import { startServer } from '../server/index.js';

test('a second server on a busy port says so in one line instead of crashing', async () => {
  const first = await startServer({ port: 0, host: '0.0.0.0', log: () => {} });
  try {
    const run = spawnSync(process.execPath, ['server/index.js'], { env: { ...process.env, PORT: String(first.port) }, encoding: 'utf8', timeout: 10000 });
    assert.equal(run.status, 1);
    assert.match(run.stderr, /Could not start server: port \d+ is already in use/);
    assert.doesNotMatch(run.stderr, /Unhandled|\n\s+at /);
  } finally { await first.close(); }
});
test('the launcher calls npm, so that its window stays open to show the error', () => {
  const bat = fs.readFileSync('start-server.bat', 'utf8');
  assert.match(bat, /^call npm start\r?$/m);
  assert.match(bat, /^pause\r?$/m);
});

// Mac and Linux. A carriage return or a missing "#!" line would stop these scripts from starting there.
for (const file of ['start-server.sh', 'start-server.command']) test(`${file} can be run on Mac and Linux`, () => {
  const text = fs.readFileSync(file, 'utf8');
  assert.match(text, /^#!\/bin\/sh\n/);
  assert.doesNotMatch(text, /\r/);
  assert.match(execFileSync('git', ['ls-files', '-s', file], { encoding: 'utf8' }), /^100755 /);
});

const sh = { skip: spawnSync('sh', ['-c', 'exit 0']).error && 'no sh on this computer', timeout: 60_000 };
async function launch(t, script, port, args = []) {
  const child = spawn('sh', [script, ...args], { env: { ...process.env, PORT: String(port) } });
  t.after(() => child.kill());
  let out = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', d => { out += d; });
  child.stdin.end();
  const [status] = await once(child, 'close');
  return { status, out };
}

for (const script of ['start-server.sh', 'start-server.command']) test(`"${script} stop" starts no server`, sh, async t => {
  const probe = net.createServer().listen(0, '0.0.0.0');
  await once(probe, 'listening');
  const { port } = probe.address();
  probe.close(); await once(probe, 'close');
  const { status, out } = await launch(t, script, port, ['stop']);
  assert.match(out, /No server is running/);
  assert.doesNotMatch(out, /High Noon server running/);
  assert.equal(status, 0);
});

test('start-server.sh goes on to start the server, and says why it cannot', sh, async t => {
  const other = http.createServer((q, r) => r.end('something else')).listen(0, '0.0.0.0');
  await once(other, 'listening');
  t.after(() => { other.closeAllConnections(); other.close(); });
  const { out } = await launch(t, 'start-server.sh', other.address().port);
  assert.match(out, /another program/);
  assert.match(out, /Could not start server: port \d+ is already in use/);
});
