// Players load the whole game as one small file; without the tool that makes it, or while it fails, as the separate files.
import { test, after } from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { gzipSync } from 'node:zlib';
import { startServer } from '../server/index.js';
import { createBundler } from '../server/bundle.js';

const srv = await startServer({ port: 0, host: '127.0.0.1', log: () => {} }); after(() => srv.close());
const base = `http://127.0.0.1:${srv.port}`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'highnoon-bundle-')); after(() => fs.rmSync(dir, { recursive: true, force: true }));
const pub = path.join(dir, 'public', 'js'); fs.mkdirSync(pub, { recursive: true });

test('every page loads its script as one file, under an address that may be kept for good', async () => {
  for (const [page, name] of [['/', 'main'], ['/screen', 'screen'], ['/check', 'check'], ['/maps', 'mapview']]) {
    const html = await (await fetch(base + page)).text(), scripts = [...html.matchAll(/<script [^>]*src="([^"]+)"|loadGame\("([^"]+)"/g)].map(m => m[1] ?? m[2]), size = Number(/data-size="(\d+)"|loadGame\("[^"]+", (\d+)\)/.exec(html).slice(1).find(Boolean));
    assert.equal(scripts.length, 1); assert.match(scripts[0], new RegExp(`^/v/[0-9a-f]+/public/js/${name}\\.bundle\\.js$`));
    const r = await fetch(base + scripts[0]), body = Buffer.from(await r.arrayBuffer()); assert.equal(r.status, 200); assert.match(r.headers.get('content-type'), /javascript/); assert.match(r.headers.get('cache-control'), /immutable/); assert.match(r.headers.get('content-encoding'), /br|gzip/);
    assert.equal(body.length, size); assert.ok(!/\bfrom\s*["']\.|\bimport\s*["']/.test(body.toString()), 'nothing left to fetch'); assert.ok(gzipSync(body).length < 330_000, `${gzipSync(body).length} bytes`);
  }
});
test('an old or made-up version of the bundle is not kept, and other names are not found', async () => {
  const r = await fetch(base + '/v/000000000000/public/js/main.bundle.js'); assert.equal(r.status, 200); assert.equal(r.headers.get('cache-control'), 'no-cache');
  assert.equal((await fetch(base + '/js/nothing.bundle.js')).status, 404); assert.equal((await fetch(base + '/js/renderer.bundle.js')).status, 404, 'only the pages have one');
});
test('it is made once per version, and again when the files change', async () => {
  const b = createBundler(dir); fs.writeFileSync(path.join(pub, 'main.js'), "import { a } from './a.js'; console.log(a);"); fs.writeFileSync(path.join(pub, 'a.js'), "export const a = 'one';");
  const one = await b('/js/main.js', 'v1'); assert.match(one.toString(), /one/); assert.equal(await b('/js/main.js', 'v1'), one);
  fs.writeFileSync(path.join(pub, 'a.js'), "export const a = 'two';"); assert.match((await b('/js/main.js', 'v2')).toString(), /two/);
});
test('a file that cannot be bundled, or no tool to do it, leaves the separate files', async () => {
  const said = [], b = createBundler(dir, { warn: m => said.push(m) }); fs.writeFileSync(path.join(pub, 'main.js'), 'import {'); assert.equal(await b('/js/main.js', 'v3'), null); assert.equal(await b('/js/main.js', 'v3'), null); assert.equal(said.length, 1, 'said once');
  assert.equal(await createBundler(dir, { load: () => Promise.reject(new Error('not installed')), warn() {} })('/js/main.js', 'v1'), null);
});
