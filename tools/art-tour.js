// A fixed tour of Dusty Gulch for judging the art: one pass through the town in first person, a screenshot per spot.
// node tools/art-tour.js [--tag before] [--quality high|low] [--map gulch] [--out folder] [--root folder of another version] [--still]  → test-output/tour/<tag>-<spot>.png
// Close-ups of single spots from up to three sides instead: --look "x,y,z;x,y,z" [--away 2.6] [--zoom 2.5]  → <tag>-look<number><a|b|c>.png
import fs from 'node:fs';
import { chromium } from 'playwright';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { renderArgs } from './browser-options.js';
import { viewpoints } from './coherence.js';
import { mapById } from '../shared/maps.js';

const arg = (name, fallback) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : fallback; };
const TAG = arg('tag', 'tour'), QUALITY = arg('quality', 'high'), MAP = arg('map', 'gulch');
const OUT = arg('out', 'test-output/tour'); fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

// [name, x, y, z, yaw, pitch]. yaw 0 looks toward -z (north), a quarter turn left is +yaw.
const SPOTS = {
  gulch: [
    ['street-north', 0, 0, -24, 3.1416, -0.05],       // the Outlaws' gate, looking south down the street
    ['crossing', 0, 0, 6, 0, -0.03],                   // the Crossing and the railway, looking north
    ['rails', -24, 0, 1.6, -1.5708, -0.04],            // along the rails to the east
    ['bank', -19, 0, -14, 3.1416, 0.0],                // the Bank from the north court (yaw pi faces south, towards z = 0)
    ['depot', 19, 0, 14, 0, 0.0],                      // the Depot yard from the south court
    ['saloon', -34, 0, -16, -1.5708, 0.0],             // a big house from its door
    ['roof', -11, 5.2, -16.5, -1.5708, -0.25],         // up on a block roof
    ['south-gate', 0, 0, 24, 0, -0.05],                // the Lawmen's gate, looking north
    ['edge', 36, 0, 0, -1.5708, 0.05],                 // the edge of town: wall, horizon, mesas
    ['sky', -10, 0, 0, 0.8, 0.6],                      // sky and the roofs from the street
  ],
  mine: [['gate', -34, 0, 0, -1.5708, 0], ['middle', -10, 0, 0, -1.5708, 0], ['far', 20, 0, -8, -1.5708, -0.05], ['back', 34, 0, 4, 1.5708, 0]],
  creek: [['bank', -66, 0, 0, -1.5708, -0.02], ['water', -20, 0, 0, -1.5708, -0.1], ['island', -6, 0, 12, -1.5708, 0], ['east', 62, 0, 4, 1.5708, 0.0], ['hills', 0, 0, -50, 3.1416, 0.05]],
  mission: [['court', 0, 0, -23.5, 3.1416, 0.05], ['plaza', -4, 0, -6.5, 3.8, 0.12], ['church', -13, 0, 2.5, 1.35, 0.02], ['church-door', -17, 0, -13, 3.1416, 0.05], ['market', 13, 0, 2, -1.3, 0], ['terrace', 7, 2.4, -18.5, 3.5, -0.1], ['house', -21, 0, -13, 1.1, 0], ['south', 3, 0, 21, 0.2, 0.05], ['lane', 14, 0, -25, 3.3, 0]],
};
// Gulch V2 is the same town; two more spots show what it changes: the lone horse in the north court and a Gatling at rest, pointing at the middle.
SPOTS.gulch2 = [...SPOTS.gulch, ['horse', -2, 0, -23.2, 0.55, -0.05], ['gatling', -11, 5.2, -12.6, 0, -0.12]];

const LOOK = arg('look', ''), ZOOM = Number(arg('zoom', LOOK ? '2.5' : '1')), WIDE = 1280, HIGH = 720;
if (LOOK) SPOTS[MAP] = LOOK.split(';').flatMap((at, n) => viewpoints(at.split(',').map(Number), mapById(MAP).boxes, { away: Number(arg('away', '2.6')) }).map((v, i) => [`look${n + 1}${'abc'[i]}`, v.x, 0, v.z, v.yaw, v.pitch]));
const seeded = () => { let n = 7; Math.random = () => (n = (n * 16807) % 2147483647) / 2147483647; }; seeded();          // the same picture every time, as far as possible (wind, clouds)
const { startServer } = await import(pathToFileURL(path.resolve(arg('root', '.'), 'server', 'index.js')).href);
const srv = await startServer({ port: 0, host: '127.0.0.1', log: () => {}, config: { freezeTime: 1, roundTime: 600, roundsToWin: 9 } });
const url = `http://127.0.0.1:${srv.port}`;
const browser = await chromium.launch({ headless: true, args: [...renderArgs(process.platform, process.argv.includes('--software')), '--mute-audio'] });
const page = await (await browser.newContext({ viewport: { width: WIDE, height: HIGH }, deviceScaleFactor: LOOK ? 2 : 1 })).newPage();
await page.addInitScript(seeded);
const problems = [];
page.on('console', m => { if (m.type() === 'error') problems.push(m.text()); });
page.on('pageerror', e => problems.push(e.message));
try {
  await fetch(`${url}/api/admin/config`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ map: MAP }) });
  await page.goto(`${url}/?debug=1&quality=${QUALITY}${process.argv.includes("--touch") ? "&touch=1" : ""}`);
  await page.fill('#name', 'Tourist'); await page.click('#join-btn');
  const state = () => page.evaluate(() => window.__shoot.state());
  for (let i = 0; i < 100 && !(await state()).connected; i++) await sleep(100);                  // a match without anybody in it does not start
  if (process.argv.includes('--still')) await page.addStyleTag({ content: '#hud, #vignette { visibility: hidden !important; }' });
  await fetch(`${url}/api/admin/start`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  for (let i = 0; i < 100 && (await state()).phase !== 'live'; i++) await sleep(150);
  if ((await state()).phase !== 'live') throw new Error('the match did not start');
  const me = () => [...srv.game.players.values()][0];
  if (srv.game.train) Object.assign(srv.game.train, { phase: srv.game.phase, warned: false, next: srv.game.time + 3600 });          // no train in the picture (and no whistle banner)
  await sleep(2500);                                                        // the textures arrive
  for (const [name, x, y, z, yaw, pitch] of SPOTS[MAP]) {
    Object.assign(me(), { x, y, z, vx: 0, vy: 0, vz: 0, onGround: y === 0 });
    await page.evaluate(([yaw, pitch]) => window.__shoot.input({ yaw, pitch }), [yaw, pitch]);
    await sleep(900);
    await page.screenshot({ path: `${OUT}/${TAG}-${name}.png`, clip: { x: WIDE / 2 * (1 - 1 / ZOOM), y: HIGH / 2 * (1 - 1 / ZOOM), width: WIDE / ZOOM, height: HIGH / ZOOM } });
  }
  const s = await state();
  console.log(`tour done: ${SPOTS[MAP].length} pictures in ${OUT}/, draw calls ${s.render?.drawCalls}, errors ${problems.length}`);
  if (problems.length) console.log(problems.slice(0, 5).join('\n'));
} finally { await browser.close(); await srv.close(); process.exit(0); }
