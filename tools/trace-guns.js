// node tools/trace-guns.js [--only rifle,revolver] [--measure] [--write]
// Traces side outlines out of the gun reference sheets in art/guns/incoming/ (not in git; see art/guns/README.md) and
// prints them as [z, y] lists in metres for plate() in public/js/viewmodel.js. Each outline is scaled so that the gun in
// the picture is as long as the gun in the game is now (muzzle to butt, measured from the built model) and lifted so
// that the tops of the barrels meet. Also draws test-output/guns/trace-<sheet>.png: what each pixel was taken for
// (wood orange, brass yellow, steel blue, light white) with the traced outlines on top, to check by eye.
// --write puts the outlines into public/js/gunshapes.js, which viewmodel.js builds the guns from.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import * as THREE from 'three';
import { codec } from './ingest-art.js';
import { components, fillHoles, formatOutline, groupPieces, keepRect, largest, materialMask, materialOf, simplifyTo, smooth, solidMask, tidy, close, toGun, traceOutline } from './trace-logic.js';
import { makeViewModels } from '../public/js/viewmodel.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const INCOMING = path.join(root, 'art', 'guns', 'incoming'), OUT = path.join(root, 'test-output', 'guns');

// What to trace. pick: the gun's place on its sheet in reading order. anchor: where the muzzle and the butt of the gun
// in the game are, and the top of its barrel near the muzzle (as measureModel() found them on the hand-built guns; kept
// here so that the outlines do not move once the traced parts are in). Each part, in the game's metres:
//   kinds   the materials it is made of (see materialOf), all of them if left out
//   keep    { z: [from, to], y: [from, to] }: only this box of the gun
//   cut     boxes to take out (a moving part that is built on its own, a barrel that stays round)
//   holes   'keep' leaves holes open; normally they are closed (the window round a cylinder)
//   close   how many pixels wide a bite into the edge of a material may be and still be closed (default 3)
// A part whose name starts with _ is only drawn on the check picture (the whole silhouette, to compare). also: more
// sources for the same gun, each with its own sheet, pick, anchor and parts.
const REVOLVER = { muzzle: -0.3265, butt: 0.1648, top: 0.0574 };
export const TRACES = {
  revolver: {
    sheet: 'revolvers', pick: 0, anchor: REVOLVER, parts: {
      _whole: {},
      frame: { keep: { z: [-0.088, 1] }, cut: [{ z: [0.037, 1], y: [0.1, 0.035] }, { z: [-0.03, 0.045], y: [-0.035, -1] }] },
      grip: { kinds: ['wood'], cut: [{ z: [0.04, 0.11], y: [1, -0.015] }] },
    },
  },
  // The colts, the carbine and the buffalo rifle are built from the revolver and the rifle above (the game makes them
  // from those); their own outlines are only drawn on the check pictures, to compare.
  colts: { sheet: 'revolvers', pick: 1, anchor: REVOLVER, parts: { _whole: {}, _grip: { kinds: ['light'], keep: { z: [0.03, 1] } } } },
  walker: {
    sheet: 'revolvers', pick: 2, anchor: { muzzle: -0.4135, butt: 0.1648, top: 0.0619 }, parts: {
      _whole: {},
      // From the lug under the barrel back; the open top over the cylinder, the hammer and the guard are cut away.
      frame: { keep: { z: [-0.2, 1] }, cut: [{ z: [-0.093, 0.005], y: [1, -0.0195] }, { z: [0.035, 1], y: [1, 0.03] }, { z: [-0.045, 0.032], y: [-0.04, -1] }] },
      grip: { kinds: ['wood'] },
    },
  },
  rifle: {
    sheet: 'rifles', pick: 0, anchor: { muzzle: -0.6905, butt: 0.4524, top: 0.0572 }, parts: {
      _whole: {}, stock: { kinds: ['wood'], keep: { z: [0, 1] } }, receiver: { kinds: ['brass'], keep: { z: [-0.25, 0.25] }, close: 7 }, butt: { kinds: ['steel'], keep: { z: [0.42, 1] } },
    },
  },
  carbine: { sheet: 'rifles', pick: 1, anchor: { muzzle: -0.5662, butt: 0.3710, top: 0.0572 }, parts: { _whole: {}, _stock: { kinds: ['wood'], keep: { z: [0, 1] } }, _receiver: { kinds: ['brass'], keep: { z: [-0.25, 0.25] } } } },
  // The plain-brass Evans of the second sheet (the engraved one reads as steel in places). Magazine, fore-end and
  // bands stay round in the game; _foreEnd and _magazine only show where the painting has them.
  evans: {
    sheet: 'evans-shotgun', pick: 0, anchor: { muzzle: -0.6905, butt: 0.4524, top: 0.0572 }, parts: {
      _whole: {}, stock: { kinds: ['wood'], keep: { z: [0, 1] }, close: 7, floor: 2.5 }, receiver: { kinds: ['brass'], keep: { z: [-0.25, 0.14] }, close: 11, floor: 3.5 }, butt: { kinds: ['brass'], keep: { z: [0.4, 1] } },
      _foreEnd: { kinds: ['wood'], keep: { z: [-1, -0.05] } }, _magazine: { kinds: ['brass'], keep: { z: [-1, -0.2] } },
    },
  },
  buffalo: { sheet: 'rifles', pick: 3, anchor: { muzzle: -0.8740, butt: 0.4524, top: 0.0630 }, parts: { _whole: {}, _stock: { kinds: ['wood'], keep: { z: [0, 1] } } } },
  // The stock is the whole outline behind the receiver: the wood wraps round the lock plates there. The fore-end comes
  // from the second sheet (its coach gun has a long one under the barrels); its stock is too slim at this length.
  shotgun: {
    sheet: 'shotguns', pick: 0, anchor: { muzzle: -0.5540, butt: 0.4680, top: 0.0660 }, parts: { _whole: {}, stock: { keep: { z: [0.09, 0.45], y: [0.055, -1] }, cut: [{ z: [0.09, 0.15], y: [-0.022, -1] }] }, butt: { kinds: ['steel'], keep: { z: [0.43, 1] } } },
    also: [{ sheet: 'evans-shotgun', pick: 3, anchor: { muzzle: -0.5540, butt: 0.4680, top: 0.0660 }, parts: { _whole2: {}, foreEnd: { kinds: ['wood'], keep: { z: [-1, 0.03] }, close: 5, floor: 2.5 } } }],
  },
  // Tried and not used: the sawed-off is painted half again as big as the coach gun, so at its length in the game the
  // traced pistol grip came out small and swept back, worse than the built one. Only drawn on the check picture.
  sawedoff: { sheet: 'shotguns', pick: 1, anchor: { muzzle: -0.2950, butt: 0.1900, top: 0.0670 }, parts: { _whole: {}, _stock: { kinds: ['wood'], keep: { z: [-0.05, 1] } } } },
  // Tried and not used: the traced Bowie blade (tip to guard) is all straight runs with a step at the guard; the built
  // one with its curved clip point looks better.
  knife: { sheet: 'shotguns', pick: 3, anchor: { muzzle: -0.34, butt: 0.229, top: 0.0412 }, parts: { _whole: {}, _blade: { kinds: ['steel', 'light'], keep: { z: [-1, 0.018] } } } },
};

// The gun in the game, hands left out: front and back, and the height of the top of the barrel near the muzzle.
export function measureModel(id) {
  const vm = makeViewModels('#000000'), model = vm.models[id], meshes = [], box = new THREE.Box3();
  model.updateMatrixWorld(true);
  model.traverse(o => {
    if (!o.isMesh) return;
    for (let up = o; up && up !== model; up = up.parent) if (/^hand-/.test(up.name)) return;
    meshes.push(o); box.expandByObject(o);
  });
  const muzzle = box.min.z, butt = box.max.z, length = butt - muzzle, ray = new THREE.Raycaster(), tops = [];
  // Straight down onto the gun at a few places: the highest hit at each.
  for (const f of sample()) {
    let best = null;
    for (const x of [-0.03, -0.015, 0, 0.015, 0.03]) {
      ray.set(new THREE.Vector3(x, 1, muzzle + f * length), new THREE.Vector3(0, -1, 0));
      const hit = ray.intersectObjects(meshes, false)[0]; if (hit) best = Math.max(best ?? -1, hit.point.y);
    }
    if (best !== null) tops.push([f, best]);
  }
  return { muzzle, butt, top: median(tops.map(t => t[1])) };
}
// The barrel near the muzzle, past the front sight: 6 to 16 per cent of the length.
const sample = () => Array.from({ length: 11 }, (_, i) => 0.06 + i * 0.01);
const median = list => { const s = [...list].sort((a, b) => a - b); return s[s.length >> 1]; };

// The pixels of one gun: its pieces, inside its box.
function gunMask(sheet, gun) {
  const { w, h } = sheet.img, m = new Uint8Array(w * h);
  for (let i = 0; i < m.length; i++) if (gun.ids.includes(sheet.labels[i])) m[i] = 1;
  return m;
}
// Metres to pixels for a box: the inverse of toGun.
const toPixels = (box, px, m) => {
  const s = (px.butt - px.muzzle) / (m.butt - m.muzzle), z = box.z ?? [-9, 9], y = box.y ?? [9, -9];
  const xs = z.map(v => px.muzzle + (v - m.muzzle) * s), ys = y.map(v => px.top - (v - m.top) * s);
  return { x0: Math.round(Math.min(...xs)), x1: Math.round(Math.max(...xs)), y0: Math.round(Math.min(...ys)), y1: Math.round(Math.max(...ys)) };
};
function tracePart(sheet, gun, part, px, m) {
  const { w, h } = sheet.img;
  let mask = gunMask(sheet, gun);
  if (part.kinds) mask = close(tidy(materialMask(sheet.img, mask, part.kinds), w, h), w, h, part.close ?? 3);       // painted edges are noisy, screws bite in
  if (part.keep) mask = keepRect(mask, w, h, toPixels(part.keep, px, m));
  for (const box of part.cut ?? []) { const r = toPixels(box, px, m); for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) if (x >= 0 && y >= 0 && x < w && y < h) mask[y * w + x] = 0; }
  mask = largest(mask, w, h);
  if (part.holes !== 'keep') mask = fillHoles(mask, w, h);
  return simplifyTo(smooth(traceOutline(mask, w, h)), part.min ?? 40, part.max ?? 90, part.floor ?? 1.5);
}
// The top of the barrel in the picture, measured as on the model.
function pictureTop(sheet, gun) {
  const { w } = sheet.img, m = gunMask(sheet, gun), len = gun.x1 - gun.x0, tops = [];
  for (const f of sample()) {
    const x = Math.round(gun.x0 + f * len);
    for (let y = gun.y0; y <= gun.y1; y++) if (m[y * w + x]) { tops.push(y); break; }
  }
  return median(tops);
}

async function loadSheet(c, name) {
  const bytes = fs.readFileSync(path.join(INCOMING, `${name}.jpg`)), size = await c.decode(bytes);
  const img = await c.crop({ x: 0, y: 0, w: size.w, h: size.h }, size.w, size.h), mask = solidMask(img);
  const { labels, list } = components(mask, img.w, img.h);
  return { name, img, mask, labels, guns: groupPieces(list, 2000) };
}

// The sheet as the tracer saw it, with the outlines drawn in.
async function drawCheck(page, sheet, outlines) {
  const { w, h, data } = sheet.img, colours = { wood: [230, 120, 30], brass: [240, 220, 40], steel: [60, 110, 220], light: [250, 250, 250] }, px = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const c = sheet.mask[i] ? colours[materialOf(data[i * 4], data[i * 4 + 1], data[i * 4 + 2])] : [20, 20, 20];
    px.set([c[0], c[1], c[2], 255], i * 4);
  }
  const png = await page.evaluate(({ b64, w, h, outlines, boxes }) => {
    const c = new OffscreenCanvas(w, h), g = c.getContext('2d');
    g.putImageData(new ImageData(Uint8ClampedArray.from(atob(b64), ch => ch.charCodeAt(0)), w, h), 0, 0);
    g.lineWidth = 1.5; g.font = 'bold 18px sans-serif';
    for (const [i, b] of boxes.entries()) { g.strokeStyle = '#888'; g.strokeRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); g.fillStyle = '#fff'; g.fillText(String(i), b.x0, b.y0 - 4); }
    for (const o of outlines) { g.strokeStyle = o.colour; g.beginPath(); o.pts.forEach(([x, y], i) => (i ? g.lineTo(x + 0.5, y + 0.5) : g.moveTo(x + 0.5, y + 0.5))); g.closePath(); g.stroke(); }
    return c.convertToBlob({ type: 'image/png' }).then(b => b.arrayBuffer()).then(a => { const u = new Uint8Array(a); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); });
  }, { b64: Buffer.from(px.buffer).toString('base64'), w, h, outlines, boxes: sheet.guns.map(g => ({ x0: g.x0, y0: g.y0, x1: g.x1, y1: g.y1 })) });
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, `trace-${sheet.name}.png`), Buffer.from(png, 'base64'));
}

const SHAPES = path.join(root, 'public', 'js', 'gunshapes.js');
// The module the game reads: every gun's parts, the ones not traced this time kept as they were.
async function writeShapes(result, log) {
  const old = fs.existsSync(SHAPES) ? (await import(`${pathToFileURL(SHAPES).href}?${Date.now()}`)).SHAPES : {};
  const all = { ...old };
  for (const [id, parts] of Object.entries(result)) {
    all[id] = Object.fromEntries(Object.entries(parts).filter(([name]) => !name.startsWith('_')));
    if (!Object.keys(all[id]).length) delete all[id];
  }
  const body = Object.entries(all).map(([id, parts]) => `  ${id}: {\n${Object.entries(parts).map(([name, pts]) => `    ${name}: ${formatOutline(pts)},`).join('\n')}\n  },`).join('\n');
  fs.writeFileSync(SHAPES, `// Side outlines of the guns, [z, y] in metres (-z is the muzzle), traced out of painted reference sheets by
// tools/trace-guns.js (\`node tools/trace-guns.js --write\`; do not edit by hand). viewmodel.js extrudes them with plate().
export const SHAPES = {
${body}
};
`);
  log(`Wrote ${SHAPES}`);
}

export async function trace({ only = null, write = false, log = console.log } = {}) {
  const browser = await chromium.launch(), page = await browser.newPage(), c = codec(page), sheets = new Map(), drawn = new Map(), result = {};
  const COLOURS = ['#ff3b3b', '#00e5ff', '#ff00ff', '#7dff4a'];
  try {
    for (const [id, t] of Object.entries(TRACES)) {
      if (only && !only.includes(id)) continue;
      const sources = [t, ...(t.also ?? [])];
      const missing = sources.find(u => !fs.existsSync(path.join(INCOMING, `${u.sheet}.jpg`)));
      if (missing) { log(`${id}: no ${missing.sheet}.jpg in ${INCOMING}`); continue; }
      result[id] = {};
      for (const u of sources) {
        if (!sheets.has(u.sheet)) { sheets.set(u.sheet, await loadSheet(c, u.sheet)); drawn.set(u.sheet, []); }
        const sheet = sheets.get(u.sheet), gun = sheet.guns[u.pick], model = u.anchor ?? measureModel(id);
        const px = { muzzle: gun.x0 - 0.5, butt: gun.x1 + 0.5, top: pictureTop(sheet, gun) - 0.5 };
        const s = (model.butt - model.muzzle) / (px.butt - px.muzzle);
        log(`\n// ${id}: ${u.sheet} #${u.pick}, ${gun.x1 - gun.x0 + 1} px long = ${(model.butt - model.muzzle).toFixed(3)} m. z = ${model.muzzle.toFixed(4)} + (x - ${px.muzzle}) * ${s.toFixed(6)}, y = ${model.top.toFixed(4)} - (y - ${px.top}) * ${s.toFixed(6)}`);
        for (const [i, [name, part]] of Object.entries(u.parts).entries()) {
          const pts = tracePart(sheet, gun, part, px, model);
          drawn.get(u.sheet).push({ pts, colour: COLOURS[i % COLOURS.length] });
          result[id][name] = toGun(pts, px, model);
          log(`const ${name} = ${formatOutline(result[id][name])};   // ${pts.length} points`);
        }
      }
    }
    for (const sheet of sheets.values()) await drawCheck(page, sheet, drawn.get(sheet.name));
    log(`\nChecks drawn in ${OUT}/trace-<sheet>.png`);
    if (write) await writeShapes(result, log);
    return result;
  } finally { await browser.close(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const i = process.argv.indexOf('--only');
  if (process.argv.includes('--measure')) {                     // where the guns in the game are now
    for (const id of Object.keys(TRACES)) console.log(id, JSON.stringify(measureModel(id), (k, v) => (typeof v === 'number' ? +v.toFixed(4) : v)));
    process.exit(0);
  }
  trace({ only: i > 0 ? process.argv[i + 1].split(',') : null, write: process.argv.includes('--write') }).catch(err => { console.error(err); process.exit(1); });
}
