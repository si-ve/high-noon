// The player's side of a shaky connection: keeping a phone awake, noticing an old page, saying that the line is slow.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { createWakeKeeper } from '../public/js/wakelock.js';
import { outdated } from '../public/js/reconnect.js';
import { connectionNote, SLOW_PING_MS } from '../public/js/logic.js';
const tick = () => new Promise(r => setImmediate(r));

function phone({ lock = true, refuse = false } = {}) {
  const log = [], listeners = {};
  const doc = { hidden: false, addEventListener: (t, fn) => { listeners[t] = fn; } };
  const nav = lock ? { wakeLock: { request: async kind => { log.push('lock ' + kind); if (refuse) throw new Error('low battery'); const s = { released: false, release: async () => { s.released = true; log.push('unlock'); } }; phone.last = s; return s; } } } : {};
  const video = { play: async () => { log.push('play'); }, pause: () => log.push('pause') };
  return { log, doc, keeper: createWakeKeeper({ nav, doc, makeVideo: () => { log.push('video'); return video; } }), show: hidden => { doc.hidden = hidden; listeners.visibilitychange?.(); } };
}
test('over HTTPS the screen is locked awake, once, and again after the phone took it back', async () => {
  const p = phone(); p.keeper.keep(); await tick(); p.keeper.keep(); await tick(); assert.deepEqual(p.log, ['lock screen']);
  phone.last.released = true; p.show(true); await tick(); assert.equal(p.log.length, 1, 'not while hidden'); p.show(false); await tick(); assert.deepEqual(p.log, ['lock screen', 'lock screen']);
  p.keeper.release(); await tick(); assert.equal(p.log.at(-1), 'unlock'); phone.last.released = true; p.show(false); await tick(); assert.equal(p.log.at(-1), 'unlock', 'nothing after letting go');
});
test('over plain HTTP, or when the lock is refused, a silent video keeps the screen on', async () => {
  const p = phone({ lock: false }); p.keeper.keep(); await tick(); assert.deepEqual(p.log, ['video', 'play']);
  p.show(true); p.show(false); await tick(); assert.deepEqual(p.log, ['video', 'play', 'play'], 'the same video, playing again'); p.keeper.release(); assert.equal(p.log.at(-1), 'pause');
  const q = phone({ refuse: true }); q.keeper.keep(); await tick(); assert.deepEqual(q.log, ['lock screen', 'video', 'play']);
});
test('a page is out of date when the server says another version, and is loaded again only once for it', () => {
  assert.equal(outdated('aaa', 'aaa', null), false); assert.equal(outdated('aaa', 'bbb', null), true); assert.equal(outdated('aaa', 'bbb', 'bbb'), false, 'no endless reloading');
  assert.equal(outdated('aaa', 'ccc', 'bbb'), true); assert.equal(outdated('', 'bbb', null), false); assert.equal(outdated('aaa', undefined, null), false);
});
test('the connection note: nothing on a good line, the ping on a slow one, and silence beats both', () => {
  assert.equal(connectionNote({ silentMs: 100, ping: 40 }), null); assert.equal(connectionNote({ silentMs: 100, ping: undefined }), null);
  assert.deepEqual(connectionNote({ silentMs: 100, ping: SLOW_PING_MS + 70 }), { slow: true, text: `Slow connection: ${SLOW_PING_MS + 70} ms` });
  assert.deepEqual(connectionNote({ silentMs: 4000, ping: 900 }), { slow: false, text: 'Connection lost – trying to get back…' });
});
