import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from '../server/index.js';
import { judge } from '../public/js/check-logic.js';

const good = { webgl2: true, fps: 60, ping: 8 };

test('a device that draws, keeps up and answers quickly is ready', () => {
  const v = judge(good);
  assert.equal(v.ready, true);
  assert.equal(v.lines.length, 3);
  assert.ok(v.lines.every(l => l.ok), JSON.stringify(v.lines));
});
test('each thing that would spoil the match is named, with what to do', () => {
  for (const [what, result, hint] of [
    ['no 3D', { ...good, webgl2: false, fps: null }, /Chrome|browser/i],
    ['slow', { ...good, fps: 17 }, /Low|charger|tabs/],
    ['far away', { ...good, ping: 250 }, /Wi-Fi/],
    ['no answer', { ...good, ping: null }, /Wi-Fi/],
  ]) {
    const v = judge(result);
    assert.equal(v.ready, false, what);
    assert.match(v.lines.filter(l => !l.ok).map(l => l.text).join(' '), hint, what);
  }
});
test('a frame rate that could not be measured is not called good', () => {
  assert.equal(judge({ ...good, fps: null }).ready, false);
});

test('the page is served to everybody on the network, and there is something to time', async () => {
  const srv = await startServer({ port: 0, host: '127.0.0.1', log: () => {} });
  try {
    const page = await fetch(`http://127.0.0.1:${srv.port}/check`);
    assert.equal(page.status, 200); assert.match(await page.text(), /js\/check\.(bundle\.)?js/);
    const ping = await fetch(`http://127.0.0.1:${srv.port}/api/ping`);
    assert.equal(ping.status, 200); assert.equal(ping.headers.get('cache-control'), 'no-store');
  } finally { await srv.close(); }
});
