import { test, after } from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { chromium } from 'playwright';
import { ingest, parseArgs } from '../tools/ingest-art.js';
import { makeImage, seamScore, makeTileable, flatten, keyOut, matcapRect, coverRect, encodeWithin, checkBudget } from '../tools/art-logic.js';
import { promptPack, statusBoard } from '../tools/art-prompts.js';
import { ASSETS, KEY, TOTAL_BUDGET_KB } from '../art/specs.js';

// A smooth, bumpy picture that does not repeat: waves with a whole number of cycles + 0.37, so the ends never meet.
function smooth(w, h) {
  const img = makeImage(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = 128 + 50 * Math.sin((x / w) * 2 * Math.PI * 3.37) + 40 * Math.cos((y / h) * 2 * Math.PI * 2.37 + x * 0.01) + 20 * Math.sin((x + y) * 0.21);
    const i = (y * w + x) * 4; img.data[i] = v; img.data[i + 1] = v * 0.9; img.data[i + 2] = v * 0.8;
  }
  return img;
}
// The same, but with whole cycles: it repeats perfectly.
function periodic(w, h) {
  const img = makeImage(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = 128 + 60 * Math.sin((x / w) * 2 * Math.PI * 4) + 40 * Math.cos((y / h) * 2 * Math.PI * 3);
    const i = (y * w + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
  }
  return img;
}
const px = (img, x, y) => Array.from(img.data.subarray((y * img.w + x) * 4, (y * img.w + x) * 4 + 4));
const maxDiff = (a, b) => a.data.reduce((m, v, i) => Math.max(m, Math.abs(v - b.data[i])), 0);

test('a picture that repeats scores about 1, one that does not scores high', () => {
  assert.ok(seamScore(periodic(128, 128)) <= 1, String(seamScore(periodic(128, 128))));
  assert.ok(seamScore(smooth(128, 128)) > 3, String(seamScore(smooth(128, 128))));
});

test('making a picture tileable removes the seam and keeps the middle', () => {
  const before = smooth(128, 128), after = makeTileable(before);
  assert.equal(after.w, 128); assert.equal(after.h, 128);
  assert.ok(seamScore(after) < 1.15, String(seamScore(after)));
  assert.deepEqual(px(after, 64, 64), px(before, 64, 64), 'the middle is untouched');
});

test('a picture that already repeats is left as it is', () => {
  const img = periodic(128, 128);
  assert.ok(maxDiff(makeTileable(img), img) <= 1);
});

test('tiling along one axis leaves the other alone', () => {
  const before = smooth(128, 128), after = makeTileable(before, 'x');
  assert.ok(seamScore(after, 'x') < 1.15);
  assert.ok(seamScore(after, 'y') > 3, 'the up-down seam was not asked for');
});

test('flatten takes out a light gradient and keeps the fine detail', () => {
  const img = makeImage(128, 128); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
    const v = 60 + x * 1.2 + (rnd() - 0.5) * 30, i = (y * 128 + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
  }
  const columnMean = (im, x0, x1) => { let s = 0, n = 0; for (let y = 0; y < 128; y++) for (let x = x0; x < x1; x++) { s += im.data[(y * 128 + x) * 4]; n++; } return s / n; };
  const spread = im => { const m = columnMean(im, 0, 128); let s = 0; for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) s += (im.data[(y * 128 + x) * 4] - m) ** 2; return Math.sqrt(s / 16384); };
  const flat = flatten(img);
  assert.ok(columnMean(img, 100, 128) - columnMean(img, 0, 28) > 80, 'the test picture has a gradient');
  assert.ok(Math.abs(columnMean(flat, 100, 128) - columnMean(flat, 0, 28)) < 12, `still a gradient: ${columnMean(flat, 0, 28)} to ${columnMean(flat, 100, 128)}`);
  assert.ok(Math.abs(columnMean(flat, 0, 128) - columnMean(img, 0, 128)) < 6, 'brightness overall is kept');
  assert.ok(spread(flat) > 6, 'the grain is still there');
});

function onGreen(w, h, draw) {
  const img = makeImage(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; [img.data[i], img.data[i + 1], img.data[i + 2]] = draw(x, y) ?? KEY; }
  return img;
}

test('the green is cut out, its glow on the edge is removed, and greenish things stay', () => {
  const img = onGreen(8, 1, x => [KEY, [64, 191, 64], [128, 128, 128], [90, 140, 70], KEY, KEY, KEY, KEY][x]);
  const out = keyOut(img), alpha = x => out.data[x * 4 + 3];
  assert.equal(alpha(0), 0); assert.equal(alpha(2), 255); assert.equal(alpha(3), 255, 'sage green is not the key');
  assert.ok(alpha(1) > 0 && alpha(1) < 255, `an edge pixel is partly see-through: ${alpha(1)}`);
  assert.ok(out.data[4 + 1] <= Math.max(out.data[4], out.data[4 + 2]) + 1, 'no green left on the edge');
  assert.equal(px(out, 3, 0)[1], 140, 'a solid pixel keeps its colour');
});

test('light green haze that is not quite the key is removed, dark leaf green stays', () => {
  const out = keyOut(onGreen(4, 1, x => [[120, 200, 100], [150, 215, 140], [90, 140, 70], [70, 120, 60]][x])), alpha = x => out.data[x * 4 + 3];
  assert.ok(alpha(0) < 40 && alpha(1) < 60, `bright green haze: ${alpha(0)}, ${alpha(1)}`);
  assert.equal(alpha(2), 255, 'sage green'); assert.equal(alpha(3), 255, 'dark leaf green');
});

test('the sphere is found and cropped a little inside its edge', () => {
  const img = onGreen(200, 160, (x, y) => ((x - 70) ** 2 + (y - 90) ** 2 <= 50 ** 2 ? [120, 110, 100] : null));
  const r = matcapRect(img);
  assert.equal(r.w, r.h);
  assert.ok(Math.abs(r.x + r.w / 2 - 70) <= 1 && Math.abs(r.y + r.h / 2 - 90) <= 1, JSON.stringify(r));
  assert.ok(r.w >= 94 && r.w <= 99, `inside the 100 px sphere, got ${r.w}`);
});

test('a picture is cropped from the middle to the shape wanted', () => {
  assert.deepEqual(coverRect(1536, 1024, 2048, 512), { x: 0, y: 320, w: 1536, h: 384 });
  assert.deepEqual(coverRect(1254, 1254, 512, 512), { x: 0, y: 0, w: 1254, h: 1254 });
  assert.deepEqual(coverRect(1000, 500, 100, 100), { x: 250, y: 0, w: 500, h: 500 });
});

test('quality goes down until the file is small enough, and says when it cannot be', async () => {
  const asked = [];
  const fake = async q => { asked.push(q); return { length: q * 2000 }; };
  const ok = await encodeWithin(fake, 90, 150 * 1024 * 0 + 120000);
  assert.ok(ok.bytes.length <= 120000 && ok.quality < 90 && !ok.tooBig, JSON.stringify([ok.quality, asked]));
  const bad = await encodeWithin(async () => ({ length: 999999 }), 90, 1000);
  assert.equal(bad.tooBig, true); assert.ok(bad.quality >= 50, 'it never goes below an ugly level');
});

test('the budget names every file over its limit and the total', () => {
  assert.deepEqual(checkBudget([{ name: 'a', bytes: 100 * 1024, maxKB: 150 }, { name: 'b', bytes: 20 * 1024, maxKB: 40 }], 3072), []);
  const problems = checkBudget([{ name: 'a', bytes: 200 * 1024, maxKB: 150 }, { name: 'b', bytes: 3000 * 1024, maxKB: 4000 }], 3072);
  assert.equal(problems.length, 2); assert.match(problems[0], /a.*200.*150/); assert.match(problems[1], /3\d\d\d.*3072/);
});

test('every asset is fully described, and together they fit the budget', () => {
  for (const [name, a] of Object.entries(ASSETS)) {
    assert.match(name, /^[a-z0-9-]+$/); assert.ok(['tile', 'matcap', 'backdrop', 'swatches'].includes(a.kind), name);
    assert.ok(a.size.length === 2 && a.maxKB > 0 && a.quality >= 50 && a.use, name);
    if (a.kind === 'tile') assert.match(a.prompt, /Seamless/, name);
    if (a.kind !== 'tile') assert.match(a.prompt, /#00FF00/, `${name} needs the green to cut out`);
    assert.ok(a.prompt.length > 200 && !/\n/.test(a.prompt), `${name} must paste as a single line`);
    if (a.kind === 'swatches') assert.equal(a.cells.length, a.grid[0] * a.grid[1], `${name}: a cell for every place on the sheet`);
  }
  assert.ok(Object.values(ASSETS).reduce((s, a) => s + a.maxKB, 0) <= TOTAL_BUDGET_KB);
});

test('the prompt pack names every asset with its file name, size and prompt', () => {
  const text = promptPack(ASSETS);
  for (const [name, a] of Object.entries(ASSETS)) { assert.ok(text.includes(`${name}.png`), name); assert.ok(text.includes(a.prompt), name); }
  assert.match(text, /art\/incoming/);
});

test('the status board shows what is done, by whom, and what is still open', () => {
  const names = Object.keys(ASSETS), manifest = { [names[0]]: { source: 'Gemini', bytes: 12000 }, [names[1]]: { source: null, bytes: 9000 } };
  const text = statusBoard(ASSETS, manifest);
  assert.match(text, new RegExp(`2 of ${names.length} done, ${names.length - 2} open`));
  const row = name => text.split('\n').find(l => l.startsWith(`| ${name} `));
  assert.match(row(names[0]), /done.*Gemini/); assert.match(row(names[1]), /done/); assert.match(row(names[2]), /OPEN/);
  assert.ok(text.includes(`${names[2]}.png`) && !text.includes(`Open: ${names[0]}`), 'the open list names files to make');
  assert.equal(statusBoard(ASSETS, Object.fromEntries(names.map(n => [n, { bytes: 1 }]))).includes('OPEN'), false, 'nothing left open');
});

test('a note on an asset shows on the board, so that a weak picture can be remade', () => {
  const text = statusBoard({ x: { ...ASSETS.planks, note: 'the knots repeat' } }, { x: { source: 'Gemini', bytes: 1 } });
  assert.match(text, /Notes \|/); assert.match(text, /\| the knots repeat \|/); assert.match(text, /remade/);
});

test('assets belong to numbered rounds, listed in order, starting with round one', () => {
  const rounds = Object.values(ASSETS).map(a => a.round);
  assert.ok(rounds.every(r => Number.isInteger(r) && r >= 1), 'every round is a whole number from 1');
  assert.ok(rounds.includes(1) && rounds.includes(2));
  assert.deepEqual(rounds, [...rounds].sort((a, b) => a - b), 'listed in order of rounds');
});

test('the command line takes a folder and a source', () => {
  assert.deepEqual(parseArgs([]), { from: null, source: null });
  assert.deepEqual(parseArgs(['--from', 'art/submissions/anna', '--source', 'Midjourney']), { from: 'art/submissions/anna', source: 'Midjourney' });
  assert.throws(() => parseArgs(['--from']), /--from needs a folder/);
  assert.throws(() => parseArgs(['--sauce', 'x']), /Unknown option --sauce/);
});

// The whole tool on pictures drawn here, in a real browser (skipped where Chromium is not installed).
const browser = await chromium.launch().catch(() => null);
after(() => browser?.close());

test('ingest makes the game files from pictures of any size', { skip: browser ? false : 'Chromium is not installed (npx playwright install chromium)' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'highnoon-art-')), incoming = path.join(dir, 'in'), out = path.join(dir, 'out'), sheet = path.join(dir, 'sheet.png');
  fs.mkdirSync(incoming); const page = await browser.newPage();
  const png = (w, h, paint) => page.evaluate(async ({ w, h, paint }) => {
    const c = new OffscreenCanvas(w, h), g = c.getContext('2d'); new Function('g', 'w', 'h', paint)(g, w, h);
    const raw = new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer()); let s = ''; for (let i = 0; i < raw.length; i += 0x8000) s += String.fromCharCode(...raw.subarray(i, i + 0x8000)); return btoa(s);
  }, { w, h, paint }).then(b64 => Buffer.from(b64, 'base64'));
  const wave = 'const d = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = 120 + 50 * Math.sin(x * 0.09) + 40 * Math.cos(y * 0.07 + x * 0.01) + x * 0.05, i = (y * w + x) * 4; d.data[i] = v; d.data[i + 1] = v * 0.85; d.data[i + 2] = v * 0.7; d.data[i + 3] = 255; } g.putImageData(d, 0, 0);';
  const ball = 'g.fillStyle = "#00ff00"; g.fillRect(0, 0, w, h); const r = g.createRadialGradient(240, 240, 10, 300, 300, 250); r.addColorStop(0, "#f0e8d8"); r.addColorStop(1, "#303030"); g.fillStyle = r; g.beginPath(); g.arc(300, 300, 250, 0, 7); g.fill();';
  const ridge = 'g.fillStyle = "#00ff00"; g.fillRect(0, 0, w, h); g.fillStyle = "#a07860"; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 20) g.lineTo(x, h * 0.45 + 60 * Math.sin(x * 0.011) + 30 * Math.sin(x * 0.037)); g.lineTo(w, h); g.fill(); g.fillStyle = "#e8c89a"; g.fillRect(0, h * 0.75, w, h);';
  fs.writeFileSync(path.join(incoming, 'planks.png'), await png(700, 500, wave));
  fs.writeFileSync(path.join(incoming, 'matcap-steel.png'), await png(600, 600, ball));
  fs.writeFileSync(path.join(incoming, 'backdrop-mesas.png'), await png(1200, 800, ridge));
  fs.writeFileSync(path.join(incoming, 'notes.png'), await png(10, 10, 'g.fillRect(0,0,5,5)'));
  const said = []; const r = await ingest({ incoming, out, sheet, source: 'test', log: m => said.push(m) });

  assert.deepEqual(r.results.map(x => x.name).sort(), ['backdrop-mesas', 'matcap-steel', 'planks']);
  assert.ok(said.some(m => /Skipped notes\.png/.test(m)), 'a picture nobody asked for is named, not used');
  assert.deepEqual(r.problems, []); assert.ok(fs.statSync(sheet).size > 1000, 'the contact sheet is there');
  const manifest = JSON.parse(fs.readFileSync(path.join(out, 'manifest.json'), 'utf8'));
  assert.deepEqual([manifest.planks.w, manifest.planks.h], [512, 512]); assert.deepEqual([manifest['matcap-steel'].w, manifest['matcap-steel'].h], [256, 256]);
  assert.deepEqual([manifest['backdrop-mesas'].w, manifest['backdrop-mesas'].h], [2048, 512]); assert.equal(manifest.planks.source, 'test');
  assert.ok(manifest.planks.seamBefore > 1.2 && manifest.planks.seamAfter < manifest.planks.seamBefore, JSON.stringify(manifest.planks));
  for (const name of Object.keys(manifest)) { const b = fs.readFileSync(path.join(out, `${name}.webp`)); assert.equal(b.subarray(0, 4).toString(), 'RIFF'); assert.equal(b.subarray(8, 12).toString(), 'WEBP'); }

  const look = (name, points) => page.evaluate(async ({ b64, points }) => {
    const bmp = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))])), c = new OffscreenCanvas(bmp.width, bmp.height), g = c.getContext('2d'); g.drawImage(bmp, 0, 0);
    return points.map(([x, y]) => Array.from(g.getImageData(x, y, 1, 1).data));
  }, { b64: fs.readFileSync(path.join(out, `${name}.webp`)).toString('base64'), points });
  const [sky, ground] = await look('backdrop-mesas', [[1000, 10], [1000, 500]]);
  assert.ok(sky[3] < 20, `the green sky is gone (alpha ${sky[3]})`); assert.equal(ground[3], 255);
  for (const [r, g, b] of await look('matcap-steel', [[128, 128], [230, 128], [26, 128], [128, 26], [128, 230]])) assert.ok(!(g > r + 40 && g > b + 40), `green left in the sphere: ${r},${g},${b}`);

  const again = []; assert.deepEqual((await ingest({ incoming: path.join(dir, 'empty'), out, sheet: null, log: m => again.push(m) })).results, []);
  assert.match(again[0], /Nothing to do/);
  fs.rmSync(dir, { recursive: true, force: true });
});
