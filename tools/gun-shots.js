// Pictures of every weapon you hold, for judging the guns: a flat side view (to hold against the reference sheets in
// art/guns/) and the view as in the game, with the same lights (the lower right of a 1920×1080 screen). Also prints each weapon's draw calls and triangles.
// node tools/gun-shots.js [--tag before] [--plain] [--hands] [--only revolver,rifle]  → test-output/guns/<tag>-<id>-side.png, -game.png
// --plain draws the guns without the finish pictures (as the low graphics setting does). --hands: instead of the side
// view, close views of the hands on the gun from the left, the right and above (-left.png, -right.png, -top.png).
// --close (with --hands): also the hands alone filling the picture, for judging the fingers (-close-left.png ...).
import fs from 'node:fs';
import { chromium } from 'playwright';
import { startServer } from '../server/index.js';
import { renderArgs } from './browser-options.js';

const arg = (name, fallback) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : fallback; };
const TAG = arg('tag', 'guns'), ONLY = arg('only', null)?.split(','), PLAIN = process.argv.includes('--plain'), HANDS = process.argv.includes('--hands'), CLOSE = process.argv.includes('--close');
const OUT = 'test-output/guns'; fs.mkdirSync(OUT, { recursive: true });

// The page: three.js and the game's own view models and view layer, nothing else of the game.
const PAGE = `<!doctype html><html><head><script type="importmap">{"imports":{"three":"/vendor/three/three.module.js"}}</script></head>
<body style="margin:0;background:#000"><script type="module">
import * as THREE from 'three';
import { makeViewModels } from '/js/viewmodel.js';
import { createViewLayer } from '/js/viewlayer.js';
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.append(renderer.domElement);
const models = makeViewModels('#c0392b'), layer = createViewLayer(models, null);
const light = { color: new THREE.Color('#fff0d8'), groundColor: new THREE.Color('#8a6a48') };
const sky = new THREE.Color('#c9b48f');
function count(root) {
  let calls = 0, triangles = 0;
  root.traverse(o => { if (!o.isMesh || !o.visible) return; let up = o, shown = true; while (up && up !== root) { shown &&= up.visible; up = up.parent; } if (!shown) return; calls++; triangles += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
  return { calls, triangles };
}
// A flat picture of the model from one side: 'left' (as the reference sheets), 'right' or 'top'; hands shown or not.
const DIRS = { left: [-3, 0, 0], right: [3, 0, 0], top: [0, 3, 0] };
// close: framed on the hands' skin only.
function ortho(model, dir, withHands, close = false) {
  const hidden = []; if (!withHands) model.traverse(o => { if (/^hand-/.test(o.name) && o.visible) { hidden.push(o); o.visible = false; } });
  const pose = [models.root.position.clone(), models.root.rotation.clone(), models.root.scale.clone()];
  models.root.position.set(0, 0, 0); models.root.rotation.set(0, 0, 0); models.root.scale.setScalar(1); models.root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const inHand = o => { for (let up = o.parent; up; up = up.parent) if (/^hand-/.test(up.name)) return true; return false; };
  model.traverseVisible(o => { if (o.isMesh && !(withHands && o.userData.sleeve) && (!close || inHand(o))) box.expandByObject(o); });
  const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
  const across = dir === 'top' ? size.x : size.y, half = Math.max(size.z / 2 / 2, across / 2) * (close ? 1.15 : 1.08);
  const cam = new THREE.OrthographicCamera(-half * 2, half * 2, half, -half, 0.01, 10);
  cam.position.set(c.x + DIRS[dir][0], c.y + DIRS[dir][1], c.z + DIRS[dir][2]);
  if (dir === 'top') cam.up.set(-1, 0, 0);
  cam.lookAt(c);
  const scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight('#fff0d8', '#8a6a48', 1.9));
  const sun = new THREE.DirectionalLight('#fff4dd', 1.4); sun.position.set(dir === 'right' ? 1 : -1, 1, 0.5); scene.add(sun);
  const parent = models.root.parent; scene.add(models.root);
  renderer.setSize(1200, 600); renderer.setClearColor('#3a3f47'); renderer.clear(); renderer.render(scene, cam);
  const png = renderer.domElement.toDataURL('image/png');
  if (parent) parent.add(models.root); else scene.remove(models.root);
  [models.root.position, models.root.rotation, models.root.scale].forEach((v, i) => v.copy(pose[i]));
  for (const h of hidden) h.visible = true;
  return png;
}
window.shoot = async (id, fancy, hands, close) => {
  layer.setFinish(fancy);
  layer.setWeapon(id);
  for (let i = 0; i < 40; i++) layer.update(0.02, light);         // drawn, settled
  // In the game.
  renderer.setSize(1920, 1080); layer.resize(1920 / 1080);
  renderer.setClearColor(sky); renderer.clear(); layer.draw(renderer);
  const crop = document.createElement('canvas'); crop.width = 1100; crop.height = 620;           // the lower right, where the gun is
  crop.getContext('2d').drawImage(renderer.domElement, 820, 460, 1100, 620, 0, 0, 1100, 620);
  const out = { game: crop.toDataURL('image/png') }, model = models.models[id];
  // From the side, flat, hands hidden: the outline against the reference sheet. With --hands: the hands from the
  // left (the side you see), the right and above, close up.
  if (hands) for (const dir of ['left', 'right', 'top']) out[dir] = ortho(model, dir, true);
  if (hands && close) for (const dir of ['left', 'right', 'top']) out['close-' + dir] = ortho(model, dir, true, true);
  else out.side = ortho(model, 'left', false);
  const handParts = []; model.traverse(o => { if (/^hand-/.test(o.name) && o.visible) handParts.push(o); });
  const all = count(model); for (const h of handParts) h.visible = false; const gun = count(model); for (const h of handParts) h.visible = true;
  return { ...out, all, gun };
};
window.ids = Object.keys(models.models); window.ready = true;
</script></body></html>`;

const srv = await startServer({ port: 0, host: '127.0.0.1', log: () => {} });
const url = `http://127.0.0.1:${srv.port}`;
const browser = await chromium.launch({ headless: true, args: [...renderArgs(process.platform, process.argv.includes('--software')), '--mute-audio'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
const problems = [];
page.on('console', m => { if (m.type() === 'error') problems.push(m.text()); });
page.on('pageerror', e => problems.push(e.message));
await page.route(`${url}/gun-shots.html`, route => route.fulfill({ contentType: 'text/html', body: PAGE }));
try {
  await page.goto(`${url}/gun-shots.html`);
  await page.waitForFunction(() => window.ready);
  const all = ONLY ?? await page.evaluate(() => window.ids);
  await page.evaluate(fancy => window.shoot('revolver', fancy), !PLAIN);   // starts the pictures loading
  await page.waitForTimeout(1500);
  const rows = [];
  for (const id of all) {
    const r = await page.evaluate(([id, fancy, hands, close]) => window.shoot(id, fancy, hands, close), [id, !PLAIN, HANDS, CLOSE]);
    for (const view of Object.keys(r).filter(k => typeof r[k] === 'string')) fs.writeFileSync(`${OUT}/${TAG}-${id}-${view}.png`, Buffer.from(r[view].split(',')[1], 'base64'));
    rows.push({ id, drawCalls: r.all.calls, triangles: r.all.triangles, gunDrawCalls: r.gun.calls, gunTriangles: r.gun.triangles });
  }
  console.table(rows);
  fs.writeFileSync(`${OUT}/${TAG}-counts.json`, JSON.stringify(rows, null, 1) + '\n');
  if (problems.length) console.log('errors:\n' + problems.slice(0, 8).join('\n'));
  console.log(`${all.length * (HANDS ? (CLOSE ? 7 : 4) : 2)} pictures in ${OUT}/`);
} finally { await browser.close(); await srv.close(); }
