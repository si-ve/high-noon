// End-to-end browser check: starts a server, drives two real Chromium pages, saves screenshots to test-output/. The stages are shared
// out over three such runs side by side (--jobs 1: all in one, one after the other).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { startServer } from '../server/index.js';
import { forgivable, renderArgs, leftOver, selectStages, splitStages } from './browser-options.js';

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
const arg = name => process.argv.find((a, i) => process.argv[i - 1] === '--' + name);
const only = arg('only')?.split(',');
const stageLists = async ctx => { const lists = []; for (const mod of ['./browser-stages.js', './phone-stages.js']) lists.push(...(await import(mod)).stages(ctx)); return lists; };

// Several runs side by side, each a process with a server and a browser of its own. How long a stage took is remembered, to share them out evenly.
const TIMES = 'node_modules/.cache/browser-times.json', JOBS = Number(arg('jobs') ?? (SOFTWARE || process.platform !== 'win32' ? 1 : 3));
// Three browsers at once are a load; on a busy machine a page can even lose its connection. What fails is therefore tried once more by itself.
async function sideBySide(groups, seconds) {
  const run = (names, label) => new Promise(resolve => {
    const done = []; let failed = null, crashed = false;
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url), '--jobs', '1', '--only', names.join(','), ...(SOUND ? ['--sound'] : []), ...(SOFTWARE ? ['--software'] : [])], { stdio: ['ignore', 'pipe', 'inherit'] });
    let text = '';
    child.stdout.setEncoding('utf8').on('data', part => {
      text += part; const lines = text.split('\n'); text = lines.pop();
      for (const line of lines) { const [, name, took] = /stage ok: (\S+) \(([\d.]+) s\)/.exec(line) ?? []; if (name) { seconds[name] = Number(took); done.push(name); } failed ??= /BROWSER FAIL: ([\w-]+):/.exec(line)?.[1] ?? null; if (/BROWSER FAIL/.test(line) && !forgivable(line)) crashed = true; console.log(`${label} ${line.trimEnd()}`); }
    });
    child.on('close', code => resolve({ ok: code === 0, names, left: leftOver(names, done, failed), failed, ...(crashed && { lost: `${failed} (an error in a page)` }) }));
  });
  const results = await Promise.all(groups.map((names, n) => run(names, n + 1))), again = [];
  for (const r of results.filter(r => !r.ok && !('lost' in r))) { console.log(`once more, alone: ${r.left.join(', ')}`); const second = await run(r.left, 'alone'); if (second.ok) again.push(r.failed); else r.lost = `${second.failed ?? 'a run that did not start'} (twice)`; }
  try { fs.mkdirSync('node_modules/.cache', { recursive: true }); fs.writeFileSync(TIMES, JSON.stringify(seconds)); } catch {}
  const lost = results.filter(r => 'lost' in r);
  console.log(lost.length ? `BROWSER FAIL: ${lost.map(r => r.lost).join(', ')}` : `BROWSER PASS (${groups.length} runs side by side${again.length ? `; only when alone: ${again.join(', ')}` : ''})`); return lost.length ? 1 : 0;
}
if (JOBS > 1) {
  let seconds = {}; try { seconds = JSON.parse(fs.readFileSync(TIMES, 'utf8')); } catch {}
  const groups = splitStages(selectStages([['join'], ...await stageLists({})], only), JOBS, seconds);
  if (groups.length > 1) process.exit(await sideBySide(groups, seconds));
}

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

  stages.push(...await stageLists(ctx));
  for (const [name, fn] of selectStages(stages, only)) {
    const began = Date.now(); stage = name; await fn(); console.log('  stage ok:', name, `(${((Date.now() - began) / 1000).toFixed(1)} s)`);
  }
  stage = 'console-errors';
  check(errors.length === 0, errors.join(' | '));
  console.log('BROWSER PASS');
} catch (e) { fail(e.message); }
finally { await browser.close(); await srv.close(); process.exit(process.exitCode ?? 0); }
