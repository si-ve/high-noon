import { test } from 'node:test'; import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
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
