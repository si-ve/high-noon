// Frame cost and network smoothness with a full town of 16, on this computer's real graphics chip.
//   npm run perf              the chip the browser picks by itself
//   npm run perf -- low       the power-saving chip (integrated graphics)
//   npm run perf -- high      the fast chip
import { chromium } from 'playwright';
import { startServer } from '../server/index.js';

const WHICH = process.argv[2], SECONDS = Number(process.env.SECONDS) || 20;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const gpu = ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu', ...(WHICH === 'low' ? ['--force_low_power_gpu'] : WHICH === 'high' ? ['--force_high_performance_gpu'] : [])];
const uncapped = ['--disable-frame-rate-limit', '--disable-gpu-vsync'];

// Runs in the page before the game: notes when frames are drawn, when server updates arrive and what blocks the page.
function probe() {
  const p = window.__perf = { on: false, frames: [], snaps: [], long: [], last: 0 };
  const tick = now => { if (p.on && p.last) p.frames.push(now - p.last); p.last = now; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  new PerformanceObserver(list => { if (p.on) for (const e of list.getEntries()) p.long.push(e.duration); }).observe({ entryTypes: ['longtask'] });
  let seen = 0;
  window.WebSocket = class extends WebSocket {
    constructor(...args) {
      super(...args);
      this.addEventListener('message', e => {
        if (!e.data.startsWith('{"t":"snap"')) return;
        const now = performance.now(); if (p.on && seen) p.snaps.push(now - seen); seen = now;
      });
    }
  };
}
const quantile = (list, q) => (list.length ? [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(q * list.length))] : 0);
const mean = list => list.reduce((a, b) => a + b, 0) / (list.length || 1);
const round = v => Math.round(v * 10) / 10;

async function measure(path, flags) {
  const srv = await startServer({ port: 0, host: '127.0.0.1', log: () => {} });
  const browser = await chromium.launch({ headless: true, args: [...gpu, ...flags, '--mute-audio'] });
  try {
    const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    let bytes = 0; page.on('response', async r => { if (r.url().includes('/music/')) return; try { bytes += (await r.body()).length; } catch { /* gone */ } });      // music streams as it plays
    await page.addInitScript(probe);
    await page.addInitScript(() => { if (window.speechSynthesis) window.speechSynthesis.speak = () => {}; });     // measuring is silent
    const player = path === '/';
    for (let i = 0; i < (player ? 15 : 16); i++) srv.game.addBot();
    await page.goto(`http://127.0.0.1:${srv.port}${path}?debug=1&quality=high`);
    if (player) { await page.fill('#name', 'Perf'); await page.click('#join-btn'); await page.waitForFunction(() => window.__shoot.state().connected); }
    const chip = await page.evaluate(() => { const gl = document.createElement('canvas').getContext('webgl2'); return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL); });
    await sleep(3000);                                    // loading and shader building are over
    await page.evaluate(() => { window.__perf.on = true; });
    for (let t = 0; t < SECONDS * 10; t++) {              // the player turns on the spot, so the whole town comes into view
      if (player) await page.evaluate(yaw => window.__shoot.input({ yaw, pitch: -0.05 }), t * 0.07);
      await sleep(100);
    }
    const { frames, snaps, long } = await page.evaluate(() => window.__perf);
    const state = player ? await page.evaluate(() => window.__shoot.state().render) : {};
    if (errors.length) throw new Error(errors.join(' | '));
    return { chip, frames, snaps, long, state, kB: Math.round(bytes / 1024) };
  } finally { await browser.close(); await srv.close(); }
}

let chip = '';
for (const [name, path] of [['player', '/'], ['big screen', '/screen']]) {
  const free = await measure(path, uncapped), paced = await measure(path, []);
  if (chip !== free.chip) console.log('graphics chip:', chip = free.chip);
  console.log(name, JSON.stringify({
    'frame ms (uncapped)': round(mean(free.frames)), 'frame ms p99': round(quantile(free.frames, 0.99)),
    'update gap ms p99': round(quantile(paced.snaps, 0.99)), 'update gap ms max': round(Math.max(0, ...paced.snaps)), updates: paced.snaps.length,
    'long tasks': paced.long.length, 'draw calls': free.state.drawCalls, triangles: free.state.triangles, 'download kB': free.kB,
  }));
}
process.exit(0);
