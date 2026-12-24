import { test } from 'node:test'; import assert from 'node:assert/strict';
import { SHORT_NAME, answer, shortUrl } from '../server/shortname.js';

// A question as phones send it: a header, then name, type, class.
const query = (name, { type = 1, cls = 1, flags = 0, count = 1 } = {}) => {
  const head = Buffer.alloc(12); head.writeUInt16BE(0x1234, 0); head.writeUInt16BE(flags, 2); head.writeUInt16BE(count, 4);
  const labels = name.split('.').map(l => Buffer.concat([Buffer.from([l.length]), Buffer.from(l)])), end = Buffer.alloc(5); end.writeUInt16BE(type, 1); end.writeUInt16BE(cls, 3);
  return Buffer.concat([head, ...labels, end]);
};
test('who asks for highnoon.local is told the address of this machine', () => {
  const r = answer(query(SHORT_NAME), '192.168.2.120'); assert.equal(r.readUInt16BE(2), 0x8400, 'an answer, and it is ours to give'); assert.equal(r.readUInt16BE(6), 1);
  assert.deepEqual([...r.subarray(-4)], [192, 168, 2, 120]); assert.equal(r.readUInt16BE(r.length - 6), 4);
  assert.ok(answer(query('HighNoon.LOCAL'), '10.0.0.1'), 'capitals do not matter'); assert.ok(answer(query(SHORT_NAME, { type: 255 }), '10.0.0.1'), 'any kind of record'); assert.ok(answer(query(SHORT_NAME, { cls: 0x8001 }), '10.0.0.1'), 'asking for an answer to itself alone');
});
test('everything else on the network is none of our business', () => {
  for (const q of [query('printer.local'), query('highnoon.local.example'), query(SHORT_NAME, { type: 28 }), query(SHORT_NAME, { flags: 0x8400 }), Buffer.alloc(3), Buffer.alloc(0), Buffer.concat([query(SHORT_NAME).subarray(0, 14)]), Buffer.from('ffffffffffffffffffffffffffffffff', 'hex')]) assert.equal(answer(q, '10.0.0.1'), null);
  const loop = query('x.local'); loop.writeUInt16BE(0xc00c, 12); assert.equal(answer(loop, '10.0.0.1'), null, 'a name that points at itself');
});
test('the short address carries the port only when it is needed', () => {
  assert.equal(shortUrl(3000), 'http://highnoon.local:3000'); assert.equal(shortUrl(80), 'http://highnoon.local'); assert.equal(shortUrl(443, true), 'https://highnoon.local');
});
