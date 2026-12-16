// npm run art [-- --source "ChatGPT"] [--from art/submissions/<friend>]
// Takes the pictures in art/incoming/ (named after the assets in art/specs.js, see art/PROMPTS.md) and makes the files
// the game loads: cropped, scaled, tiles flattened and made to repeat, the green cut out, shrunk to the budget, as WebP
// in public/art/. Then a contact sheet in test-output/art-sheet.png to look at before anything is used.
// Chromium (already needed for the browser check) decodes, scales and encodes; everything else is in art-logic.js.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { ASSETS, TOTAL_BUDGET_KB, nameOf } from '../art/specs.js';
import { SEAM_LIMIT, atlas, checkBudget, coverRect, detail, encodeWithin, flatten, gridRects, keyOut, makeTileable, matcapRect, seamScore, turn } from './art-logic.js';
import { writeDocs } from './art-prompts.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PICTURE = /\.(png|jpe?g|webp)$/i;

// What the browser does for us. Pixels travel as base64.
export const codec = page => ({
  decode: bytes => page.evaluate(async b64 => {
    const raw = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    window.bmp = await createImageBitmap(new Blob([raw])); return { w: window.bmp.width, h: window.bmp.height };
  }, bytes.toString('base64')),
  // The part `rect` of the picture, scaled to w×h (halved step by step: one big jump would skip pixels).
  crop: (rect, w, h) => page.evaluate(({ rect, w, h }) => {
    let from = window.bmp, sx = rect.x, sy = rect.y, sw = rect.w, sh = rect.h;
    while (sw / 2 >= w && sh / 2 >= h) {
      const c = new OffscreenCanvas(Math.floor(sw / 2), Math.floor(sh / 2)), g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
      g.drawImage(from, sx, sy, sw, sh, 0, 0, c.width, c.height); from = c; sx = sy = 0; sw = c.width; sh = c.height;
    }
    const c = new OffscreenCanvas(w, h), g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
    g.drawImage(from, sx, sy, sw, sh, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data; let s = '';
    for (let i = 0; i < d.length; i += 0x8000) s += String.fromCharCode(...d.subarray(i, i + 0x8000));
    return btoa(s);
  }, { rect, w, h }).then(b64 => ({ w, h, data: new Uint8ClampedArray(Buffer.from(b64, 'base64')) })),
  encode: (img, quality) => page.evaluate(async ({ b64, w, h, quality }) => {
    const c = new OffscreenCanvas(w, h), g = c.getContext('2d');
    g.putImageData(new ImageData(Uint8ClampedArray.from(atob(b64), ch => ch.charCodeAt(0)), w, h), 0, 0);
    const blob = await c.convertToBlob({ type: 'image/webp', quality: quality / 100 }), raw = new Uint8Array(await blob.arrayBuffer()); let s = '';
    for (let i = 0; i < raw.length; i += 0x8000) s += String.fromCharCode(...raw.subarray(i, i + 0x8000));
    return btoa(s);
  }, { b64: Buffer.from(img.data.buffer, img.data.byteOffset, img.data.byteLength).toString('base64'), w: img.w, h: img.h, quality }).then(b64 => Buffer.from(b64, 'base64')),
});

async function prepare(kind, spec, source, c) {
  const [dw, dh] = spec.size, notes = [];
  if (kind === 'matcap') {                                  // find the sphere on a small copy, then cut it out of the full picture
    const k = Math.min(1, 512 / Math.max(source.w, source.h)), small = await c.crop({ x: 0, y: 0, w: source.w, h: source.h }, Math.round(source.w * k), Math.round(source.h * k));
    const r = matcapRect(small);
    return { img: await c.crop({ x: Math.round(r.x / k), y: Math.round(r.y / k), w: Math.round(r.w / k), h: Math.round(r.h / k) }, dw, dh), seamBefore: null, seamAfter: null, notes };
  }
  if (kind === 'swatches') {                                // each cell from well inside its border, made to repeat, kept as a pattern
    const [cols, rows] = spec.grid, cw = dw / cols, ch = dh / rows, cells = [];
    let before = 0, after = 0;
    for (const [i, rect] of gridRects(source.w, source.h, cols, rows, spec.inset).entries()) {
      const [, strength, quarter, tint] = spec.cells[i];
      let cell = flatten(await c.crop(rect, cw, ch)); before = Math.max(before, seamScore(cell));
      cell = makeTileable(cell, 'xy', SEAM_LIMIT); after = Math.max(after, seamScore(cell));
      cells.push(detail(quarter ? turn(cell) : cell, strength, tint));
    }
    if (after > SEAM_LIMIT) notes.push(`a cell still shows a seam (${after.toFixed(1)}): look at the sheet`);
    return { img: atlas(cells, cols), seamBefore: before, seamAfter: after, notes };
  }
  const rect = coverRect(source.w, source.h, dw, dh);
  if (rect.w < dw || rect.h < dh) notes.push(`the picture is small (${rect.w}×${rect.h} used for ${dw}×${dh}); a bigger one will look sharper`);
  let img = await c.crop(rect, dw, dh), seamBefore = null, seamAfter = null;
  if (kind === 'tile') {
    img = flatten(img); seamBefore = seamScore(img); img = makeTileable(img, 'xy', SEAM_LIMIT); seamAfter = seamScore(img);
  } else {                                                  // backdrop: it only has to wrap around, left to right
    seamBefore = seamScore(img, 'x'); img = keyOut(makeTileable(img, 'x', SEAM_LIMIT)); seamAfter = seamScore(img, 'x');
  }
  if (seamAfter > SEAM_LIMIT) notes.push(`still shows a seam (${seamAfter.toFixed(1)}): look at the sheet, or ask the generator again`);
  return { img, seamBefore, seamAfter, notes };
}

export async function ingest({ incoming = path.join(root, 'art', 'incoming'), out = path.join(root, 'public', 'art'), sheet = path.join(root, 'test-output', 'art-sheet.png'), source = null, log = console.log } = {}) {
  fs.mkdirSync(incoming, { recursive: true });
  const files = fs.readdirSync(incoming).filter(f => PICTURE.test(f) && !f.startsWith('_')).sort();
  const known = files.filter(f => ASSETS[nameOf(f)]);
  for (const f of files) if (!ASSETS[nameOf(f)]) log(`Skipped ${f}: no asset of that name (see art/PROMPTS.md)`);
  if (!known.length) { log(`Nothing to do. Put pictures named like the assets in ${incoming} (see art/PROMPTS.md).`); return { problems: [], results: [] }; }
  fs.mkdirSync(out, { recursive: true });
  const manifestFile = path.join(out, 'manifest.json');
  const manifest = fs.existsSync(manifestFile) ? JSON.parse(fs.readFileSync(manifestFile, 'utf8')) : {};
  const browser = await chromium.launch(), page = await browser.newPage(), c = codec(page), results = [];
  try {
    for (const f of known) {
      const name = nameOf(f), spec = ASSETS[name], original = fs.readFileSync(path.join(incoming, f));
      const src = await c.decode(original), { img, seamBefore, seamAfter, notes } = await prepare(spec.kind, spec, src, c);
      const done = await encodeWithin(q => c.encode(img, q), spec.quality, spec.maxKB * 1024);
      if (done.tooBig) notes.push(`${Math.round(done.bytes.length / 1024)} KB is over the ${spec.maxKB} KB limit even at quality ${done.quality}`);
      fs.writeFileSync(path.join(out, `${name}.webp`), done.bytes);
      manifest[name] = { kind: spec.kind, w: img.w, h: img.h, bytes: done.bytes.length, quality: done.quality, seamBefore: seamBefore && +seamBefore.toFixed(2), seamAfter: seamAfter && +seamAfter.toFixed(2),
        source, original: `${f} sha256:${crypto.createHash('sha256').update(original).digest('hex').slice(0, 12)}`, made: new Date().toISOString().slice(0, 10) };
      results.push({ name, kind: spec.kind, kb: Math.round(done.bytes.length / 1024), quality: done.quality, seamBefore, seamAfter, notes });
      log(`${name.padEnd(15)} ${spec.kind.padEnd(8)} ${String(Math.round(done.bytes.length / 1024)).padStart(4)} KB  q${done.quality}` + (seamBefore === null ? '' : `  seam ${seamBefore.toFixed(1)} -> ${seamAfter.toFixed(1)}`) + notes.map(n => `\n    ! ${n}`).join(''));
    }
    fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 1) + '\n');
    const all = Object.keys(manifest).filter(n => ASSETS[n]).map(n => ({ name: n, bytes: manifest[n].bytes, maxKB: ASSETS[n].maxKB }));
    const problems = checkBudget(all, TOTAL_BUDGET_KB);
    for (const p of problems) log('! ' + p);
    log(`${all.length} assets in ${out}, ${Math.round(all.reduce((s, a) => s + a.bytes, 0) / 1024)} KB of ${TOTAL_BUDGET_KB} KB`);
    if (sheet) await contactSheet(page, out, manifest, sheet, log);
    return { problems, results };
  } finally { await browser.close(); }
}

// Every asset as it will be used: tiles repeated 3×3 (a seam shows), spheres on dark, the backdrop against a sky.
async function contactSheet(page, dir, manifest, file, log) {
  const card = (name, m) => {
    const uri = `data:image/webp;base64,${fs.readFileSync(path.join(dir, `${name}.webp`)).toString('base64')}`;
    const view = m.kind === 'tile' ? `<div class="tile" style="background-image:url(${uri})"></div>`
      : m.kind === 'swatches' ? `<div class="tile" style="background-image:url(${uri});background-size:384px"></div>`
      : m.kind === 'matcap' ? `<div class="ball"><img src="${uri}"></div>` : `<div class="sky"><img src="${uri}"></div>`;
    return `<figure class="${m.kind}">${view}<figcaption>${name}<br>${Math.round(m.bytes / 1024)} KB${m.seamAfter == null ? '' : `, seam ${m.seamAfter}`}</figcaption></figure>`;
  };
  const names = Object.keys(manifest).filter(n => ASSETS[n] && fs.existsSync(path.join(dir, `${n}.webp`))).sort();
  await page.setViewportSize({ width: 1300, height: 900 });
  await page.setContent(`<style>body{margin:0;padding:12px;background:#222;color:#ddd;font:12px sans-serif;display:flex;flex-wrap:wrap;gap:12px}figure{margin:0}
    .tile{width:384px;height:384px;background-size:128px}.ball{width:384px;height:200px;background:#1a1a1a;display:grid;place-items:center}.ball img{width:180px;height:180px;border-radius:50%}
    .backdrop{width:1270px}.sky{width:1270px;background:linear-gradient(#6fa8d6,#e8b27a);height:320px;display:flex;align-items:flex-end}.sky img{width:100%}</style>${names.map(n => card(n, manifest[n])).join('')}`);
  await page.waitForTimeout(300);
  fs.mkdirSync(path.dirname(file), { recursive: true }); await page.screenshot({ path: file, fullPage: true });
  log(`Contact sheet: ${file}`);
}

export function parseArgs(argv) {
  const out = { from: null, source: null };
  for (let i = 0; i < argv.length; i++) {
    const key = { '--from': 'from', '--source': 'source' }[argv[i]];
    if (!key) throw new Error(`Unknown option ${argv[i]} (use --from <folder> and --source <name of the generator>)`);
    if (!argv[i + 1] || argv[i + 1].startsWith('--')) throw new Error(`${argv[i]} needs ${key === 'from' ? 'a folder' : 'a name'}`);
    out[key] = argv[++i];
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  Promise.resolve().then(() => parseArgs(process.argv.slice(2))).then(({ from, source }) => ingest({ source, ...(from && { incoming: path.resolve(from) }) }))
    .then(r => { writeDocs(); if (r.problems.length) process.exit(1); }).catch(err => { console.error(err.message); process.exit(1); });
}
