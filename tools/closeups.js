// The models of the game one at a time on a grey floor, close up and from several sides, with what they hold and wear: for judging whether hats
// sit, hands hold and feet stand. npm run closeups [-- --only hats,held] [--name rifle,bow] [--size 520]  → test-output/closeups/<subject>.png, one sheet each
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { startServer } from '../server/index.js';
import { renderArgs } from './browser-options.js';

const arg = (name, fallback) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : fallback; };
const OUT = arg('out', 'test-output/closeups'), ONLY = arg('only', '').split(',').filter(Boolean), NAME = arg('name', '').split(',').filter(Boolean), SIZE = Number(arg('size', '520'));
fs.mkdirSync(OUT, { recursive: true });

const srv = await startServer({ port: 0, host: '127.0.0.1', log: () => {} });
const browser = await chromium.launch({ headless: true, args: [...renderArgs(process.platform, process.argv.includes('--software')), '--mute-audio'] });
const page = await (await browser.newContext({ viewport: { width: 800, height: 600 } })).newPage(), problems = [];
page.on('pageerror', e => problems.push(e.message)); page.on('console', m => { if (m.type() === 'error') problems.push(m.text()); });
try {
  await page.goto(`http://127.0.0.1:${srv.port}/check`);          // any page with the import map for three
  const names = await page.evaluate(async size => { const { createStudio } = await import('/js/studio.js'); window['studio'] = createStudio(size); return window['studio'].subjects(); }, SIZE);
  const wanted = names.filter(n => (!ONLY.length || ONLY.includes(n.split(':')[0])) && (!NAME.length || NAME.includes(n.split(':')[1])));
  for (const name of wanted) {
    const url = await page.evaluate(n => window['studio'].sheet(n), name);
    fs.writeFileSync(path.join(OUT, name.replace(':', '-') + '.png'), Buffer.from(url.split(',')[1], 'base64'));
  }
  console.log(`closeups done: ${wanted.length} sheets in ${OUT}/, errors ${problems.length}`);
  if (problems.length) console.log([...new Set(problems)].slice(0, 5).join('\n'));
} finally { await browser.close(); await srv.close(); process.exit(problems.length ? 1 : 0); }
