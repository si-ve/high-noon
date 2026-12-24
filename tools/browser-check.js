// End-to-end browser check: starts a server, drives two real Chromium pages, saves screenshots to test-output/.
import fs from 'node:fs';
import { chromium } from 'playwright';
import { startServer } from '../server/index.js';
import { renderArgs, selectStages } from './browser-options.js';

const OUT = 'test-output';
fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const errors = [];
let stage = 'setup';
const fail = reason => { console.log(`BROWSER FAIL: ${stage}: ${reason}`); process.exitCode = 1; };
const check = (cond, msg) => { if (!cond) throw new Error(msg); };
// The waits are written for a quick picture. The software renderer used here takes a quarter of a second a frame with
// several pages open, so each gets three times as long (a wait still ends as soon as its condition holds).
const PATIENCE = 3;
async function until(fn, timeout = 8000, what = 'condition') {
  const end = Date.now() + timeout * PATIENCE; let v;
  while (Date.now() < end) { v = await fn(); if (v) return v; await sleep(50); }
  throw new Error('timeout waiting for ' + what);
}
// Read the game only after it has drawn a frame: with several pages a frame takes long, and what is on screen lags behind.
const st = page => page.evaluate(() => new Promise(resolve => {
  const read = () => resolve(window.__shoot.state());
  setTimeout(read, 5000);                        // a page that draws nothing (hidden) still answers
  requestAnimationFrame(() => requestAnimationFrame(read));
}));
// Silent unless asked: nobody wants a saloon piano in a meeting. --sound turns the speakers on, --only a,b picks stages
// (with the stages they need). The graphics chip draws on Windows; --software (or CHECK_RENDER=software) draws in software.
const SOUND = process.argv.includes('--sound');
const SOFTWARE = process.argv.includes('--software') || process.env.CHECK_RENDER === 'software';
const only = process.argv.find((a, i) => process.argv[i - 1] === '--only')?.split(',');

const srv = await startServer({ port: 0, host: '127.0.0.1', log: () => {}, config: { freezeTime: 3, roundTime: 60, roundsToWin: 2 } });
const url = `http://127.0.0.1:${srv.port}`;
const admin = async (path, body) => (await fetch(`${url}/api/admin/${path}`, body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
const browser = await chromium.launch({ headless: true, args: [...renderArgs(process.platform, SOFTWARE), '--autoplay-policy=no-user-gesture-required', ...(SOUND ? [] : ['--mute-audio'])] });
if (!SOUND) {                                     // the announcer speaks through the system, which muting does not reach
  const open = browser.newContext.bind(browser);
  browser.newContext = async options => {
    const context = await open(options);
    await context.addInitScript(() => { if (window.speechSynthesis) window.speechSynthesis.speak = () => {}; });
    return context;
  };
}
async function newPage(name) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') errors.push(`${name} console: ${m.text()}`); });
  page.on('pageerror', e => errors.push(`${name} pageerror: ${e.message}`));
  await page.goto(`${url}/?debug=1&quality=high`);
  return page;
}

// A phone: small, held sideways, dense pixels, and a finger for a pointer.
async function newPhone(name, path = '/?debug=1&quality=medium', options = {}) {
  const context = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, ...options });
  const page = await context.newPage();
  page.on('console', m => { if (m.type() === 'error') errors.push(`${name} console: ${m.text()}`); });
  page.on('pageerror', e => errors.push(`${name} pageerror: ${e.message}`));
  await page.goto(url + path, { timeout: 90000 });        // the pages opened before are drawing in software
  if (path.startsWith('/?') || path === '/') await page.waitForSelector('#join-btn:enabled', { timeout: 90000 });      // the game is fetched after the page has loaded
  return page;
}

try {
  const stages = [];
  const A = await newPage('A'), B = await newPage('B');
  const ctx = { A, B, url, admin, until, st, sleep, check, OUT, game: srv.game, net: srv.net, newPhone };

  stages.push(['join', async () => {
    await A.fill('#name', 'Alice'); await A.click('#join-btn');
    await B.fill('#name', 'Bob'); await B.dblclick('#join-btn');       // people double-click
    await until(async () => (await st(A)).connected && (await st(B)).connected, 5000, 'both connected');
    const a = await st(A), b = await st(B);
    check(a.team !== b.team, `teams should differ: ${a.team} vs ${b.team}`);
    const s = await admin('state'); check(s.players.length === 2, 'admin should list 2 players');
    await A.keyboard.press('KeyM');
    await until(async () => /unbalanced/i.test((await st(A)).hud.center), 2000, 'the answer to the team switch');
    const a2 = await st(A); check(a2.team === a.team, 'unbalanced switch must be rejected');
    check(/unbalanced/i.test(a2.hud.center), 'center should say unbalanced, got: ' + a2.hud.center);
    await A.click('#team-switch');                       // the button must not keep the focus: Space is jump
    check(await A.evaluate(() => document.activeElement?.id !== 'team-switch'), 'the clicked team button keeps the focus');
  }]);

  // later tasks append stages here
  for (const mod of ['./browser-stages.js', './phone-stages.js']) {
    try { const m = await import(mod); stages.push(...m.stages(ctx)); } catch (e) { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e; }
  }
  for (const [name, fn] of selectStages(stages, only)) {
    stage = name; await fn(); console.log('  stage ok:', name);
  }
  stage = 'console-errors';
  check(errors.length === 0, errors.join(' | '));
  console.log('BROWSER PASS');
} catch (e) { fail(e.message); }
finally { await browser.close(); await srv.close(); process.exit(process.exitCode ?? 0); }
