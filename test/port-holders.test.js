import test from 'node:test';
import assert from 'node:assert/strict';
import { unixHolders } from '../tools/port-holders.js';

// Stands in for lsof, ss and ps. A tool that is not listed is "not installed"; a number is its exit status.
const fake = tools => (cmd, args) => {
  const out = tools[cmd];
  if (out === undefined) throw Object.assign(new Error(`spawn ${cmd} ENOENT`), { code: 'ENOENT' });
  const text = typeof out === 'function' ? out(args) : out;
  if (typeof text === 'number') throw Object.assign(new Error(`${cmd} failed`), { status: text });
  return text;
};
const ps = byPid => args => byPid[args[args.indexOf('-p') + 1]] ?? 1;

test('lsof names the processes that listen on the port', () => {
  const found = unixHolders(3000, fake({ lsof: '4711\n4712\n', ps: ps({ 4711: 'node server/index.js\n', 4712: '/usr/bin/python3 -m http.server 3000\n' }) }));
  assert.deepEqual(found, [
    { ProcessId: 4711, Name: 'node', CommandLine: 'node server/index.js' },
    { ProcessId: 4712, Name: 'python3', CommandLine: '/usr/bin/python3 -m http.server 3000' },
  ]);
});

test('without lsof, ss is asked (usual on a plain Linux)', () => {
  const found = unixHolders(3000, fake({
    ss: 'LISTEN 0 511 0.0.0.0:3000 0.0.0.0:* users:(("MainThread",pid=812,fd=18))\n',
    ps: ps({ 812: '/usr/bin/nodejs server/index.js\n' }),
  }));
  assert.deepEqual(found, [{ ProcessId: 812, Name: 'node', CommandLine: '/usr/bin/nodejs server/index.js' }]);
});

test('node is recognised in a folder with a space in its name', () => {
  const [p] = unixHolders(3000, fake({ lsof: '5\n', ps: ps({ 5: '/Users/a/Library/Application Support/fnm/bin/node server/index.js\n' }) }));
  assert.equal(p.Name, 'node');
});

test('a free port has no holders', () => {
  assert.deepEqual(unixHolders(3000, fake({ lsof: 1 })), []);
  assert.deepEqual(unixHolders(3000, fake({ ss: '' })), []);
});

test('with neither tool nothing is found, and nothing breaks', () => {
  assert.deepEqual(unixHolders(3000, fake({})), []);
});

test('a process that has just ended is left out', () => {
  assert.deepEqual(unixHolders(3000, fake({ lsof: '99\n', ps: ps({}) })), []);
});
