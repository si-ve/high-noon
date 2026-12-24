// What a change did to the picture: the same tour through every map with this version and another one, side by side.
// npm run shots -- --compare main [--map gulch,mission] [--quality high|low]  → test-output/compare/index.html
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { difference, SAME, summary } from './picture-diff.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, fallback) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : fallback; };
const REF = arg('compare', 'main'), QUALITY = arg('quality', 'high'), OUT = path.join(ROOT, 'test-output', 'compare'), OTHER = path.join(OUT, 'version');
const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();

// The link to node_modules goes first, on its own: nothing may ever delete through it.
function tidy() { const link = path.join(OTHER, 'node_modules'); if (fs.lstatSync(link, { throwIfNoEntry: false })?.isSymbolicLink()) fs.unlinkSync(link); fs.rmSync(OTHER, { recursive: true, force: true }); }
function unpack(commit) {
  tidy(); fs.mkdirSync(OTHER, { recursive: true });
  execFileSync('git', ['archive', '--format=tar', '-o', path.join(OUT, 'version.tar'), commit], { cwd: ROOT });
  execFileSync('tar', ['-xf', '../version.tar'], { cwd: OTHER }); fs.rmSync(path.join(OUT, 'version.tar'));
  fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(OTHER, 'node_modules'), 'junction');
}
const tour = (root, side, map) => new Promise((resolve, reject) => {
  const p = spawn(process.execPath, ['tools/art-tour.js', '--root', root, '--out', path.join(OUT, side), '--map', map, '--tag', map, '--quality', QUALITY, '--still'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit'] });
  let said = ''; p.stdout.on('data', d => { said += d; }); p.on('exit', code => (code === 0 && /tour done/.test(said) ? resolve(undefined) : reject(new Error(`the tour of ${map} (${side}) failed: ${said}`))));
});
const mapsOf = async root => Object.keys((await import(pathToFileURL(path.join(root, 'shared', 'maps.js')).href)).MAPS);

const commit = git('rev-parse', '--verify', `${REF}^{commit}`);
for (const side of ['before', 'after']) fs.rmSync(path.join(OUT, side), { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
try {
  unpack(commit);
  const [had, has] = [await mapsOf(OTHER), await mapsOf(ROOT)], wanted = arg('map', null)?.split(',') ?? [...new Set([...has, ...had])];
  for (const map of wanted) {
    console.log(`${map} ...`);
    await Promise.all([had.includes(map) && tour(OTHER, 'before', map), has.includes(map) && tour(ROOT, 'after', map)]);
  }
} finally { tidy(); }

const list = side => (fs.existsSync(path.join(OUT, side)) ? fs.readdirSync(path.join(OUT, side)).filter(f => f.endsWith('.png')) : []);
const before = list('before'), after = list('after'), browser = await chromium.launch(), page = await browser.newPage(), shots = [];
await page.addScriptTag({ content: `window.difference = ${difference.toString()}` });
for (const file of [...new Set([...after, ...before])]) {
  const name = file.replace('.png', '');
  if (!before.includes(file) || !after.includes(file)) { shots.push({ name, only: before.includes(file) ? 'before' : 'after' }); continue; }
  const data = side => `data:image/png;base64,${fs.readFileSync(path.join(OUT, side, file)).toString('base64')}`;
  const { share, marks } = await page.evaluate(async urls => {
    const [a, b] = await Promise.all(urls.map(async url => { const i = new Image(); i.src = url; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return { c, g, d: g.getImageData(0, 0, c.width, c.height).data }; }));
    const d = window['difference'](a.d, b.d, b.c.width, b.c.height), g = b.g;          // the new picture, darkened, with the changed blocks lit
    g.fillStyle = '#000a'; g.fillRect(0, 0, b.c.width, b.c.height); d.blocks.forEach((n, i) => { if (n) { g.fillStyle = `rgba(255, 190, 40, ${Math.min(0.9, 0.25 + n / 120)})`; g.fillRect(i % d.across * d.block, Math.floor(i / d.across) * d.block, d.block, d.block); } });
    return { share: d.share, marks: b.c.toDataURL('image/png') };
  }, [data('before'), data('after')]);
  fs.mkdirSync(path.join(OUT, 'marks'), { recursive: true }); fs.writeFileSync(path.join(OUT, 'marks', file), Buffer.from(marks.split(',')[1], 'base64'));
  shots.push({ name, share });
}
await browser.close();

const lines = summary(shots), short = commit.slice(0, 7), safe = s => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const image = (side, name, has) => (has ? `<a href="${side}/${name}.png"><img loading="lazy" src="${side}/${name}.png" alt="${side}"></a>` : '<span></span>');
fs.writeFileSync(path.join(OUT, 'index.html'), `<!doctype html><meta charset="utf-8"><title>Pictures against ${safe(REF)}</title>
<style>body{font:15px sans-serif;background:#222;color:#eee;margin:16px}.r{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:0 0 18px}img{width:100%;display:block}h2{font-size:15px;margin:0 0 4px}</style>
<h1>${safe(REF)} (${short}) and this version</h1><p>Left: ${safe(REF)}. Middle: now. Right: what changed. Up to ${SAME * 100} % changes by itself: clouds, birds, people and smoke move.</p>
${lines.map(l => { const name = l.slice(18), s = shots.find(x => x.name === name); return `<h2>${safe(l)}</h2><div class="r">${image('before', name, s.only !== 'after')}${image('after', name, s.only !== 'before')}${image('marks', name, !s.only)}</div>`; }).join('\n')}`);
console.log(`\nAgainst ${REF} (${short}):\n${lines.map(l => '  ' + l).join('\n')}\n\nSide by side: ${path.join(OUT, 'index.html')}`);
