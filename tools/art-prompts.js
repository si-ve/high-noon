// Writes art/PROMPTS.md (what to paste into an image generator for each asset) and art/STATUS.md (what is done and
// what is still open). Run: npm run art:docs. `npm run art` does it again after every ingest.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ASSETS, TOTAL_BUDGET_KB } from '../art/specs.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GROUPS = [['tile', 'Surface textures', 'Square pictures that repeat. They are multiplied over the colours the town already has, so they are kept calm and mid-toned.'],
  ['matcap', 'Metal, wood and paint for the guns and props', 'A lit ball. The game paints a gun with it, so it looks like steel or wood without any lights.'],
  ['backdrop', 'The horizon', 'A wide strip of distant land that goes around the map. The green is cut out by the tool.'],
  ['swatches', 'Finishes for the guns in your hands', 'A grid of small material samples on one sheet. The tool cuts the cells apart, makes each repeat, and keeps only its pattern, which the game lays over the colours of the guns.']];

const doneText = m => (m ? `done${m.source ? ` (${m.source})` : ''}` : 'open');

export function promptPack(assets, manifest = null) {
  const out = ['# Art prompts', '',
    'Generated from `art/specs.js` by `npm run art:docs`: change the specs, not this file. What is still open is in [STATUS.md](STATUS.md); how to help is in [CONTRIBUTING.md](CONTRIBUTING.md).', '',
    '1. Paste one prompt into an image generator (ChatGPT, Gemini, Midjourney, ...), a new chat for each asset.',
    '2. Save the picture as the file name shown. Any size and format (PNG, JPG, WebP) is fine; bigger is better.',
    '3. Put the files in `art/incoming/` (then `npm run art`) or, to hand them in, in `art/submissions/<your name>/`.',
    '4. Look at `test-output/art-sheet.png` (written by `npm run art`) before anything is used.', '',
    `Budget: ${TOTAL_BUDGET_KB} KB for everything together. If a picture comes out wrong, ask again; the style is in every prompt so the set stays consistent.`, ''];
  for (const [kind, title, note] of GROUPS) {
    out.push(`## ${title}`, '', note, '');
    for (const [name, a] of Object.entries(assets).filter(([, a]) => a.kind === kind)) {
      out.push(`### ${name}.png`, '', `Round ${a.round}. Used for: ${a.use}. Ends up ${a.size[0]}×${a.size[1]}, at most ${a.maxKB} KB.${manifest ? ` Status: ${doneText(manifest[name])}.` : ''}`, '', '```', a.prompt, '```', '');
    }
  }
  return out.join('\n');
}

export function statusBoard(assets, manifest = {}) {
  const names = Object.keys(assets), open = names.filter(n => !manifest[n]);
  const out = ['# Art status', '',
    'Written by `npm run art:docs` from `art/specs.js` and `public/art/manifest.json`. An asset is done when its file is in `public/art/`. A done asset with a note can be remade: send a better picture under the same name.', '',
    `**${names.length - open.length} of ${names.length} done, ${open.length} open.**`, ''];
  if (open.length) {
    for (const round of [...new Set(open.map(n => assets[n].round))].sort()) out.push(`Open, round ${round}: ${open.filter(n => assets[n].round === round).map(n => `\`${n}.png\``).join(', ')}`, '');
    out.push('Prompts for all of them: [PROMPTS.md](PROMPTS.md). To take some, open an issue called "Art: name, name" so two people do not make the same ones.', '');
  } else out.push('Everything on the list is made. Ideas for more are welcome as issues.', '');
  out.push('| Asset | Kind | Round | Status | Made with | Used for | Notes |', '|---|---|---|---|---|---|---|');
  for (const n of names) {
    const a = assets[n], m = manifest[n];
    out.push(`| ${n} | ${a.kind} | ${a.round} | ${m ? 'done' : 'OPEN'} | ${m ? m.source ?? 'unknown' : ''} | ${a.use} | ${a.note ?? ''} |`);
  }
  return out.join('\n');
}

export function writeDocs(dir = root) {
  const manifestFile = path.join(dir, 'public', 'art', 'manifest.json');
  const manifest = fs.existsSync(manifestFile) ? JSON.parse(fs.readFileSync(manifestFile, 'utf8')) : {};
  fs.mkdirSync(path.join(dir, 'art'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'art', 'PROMPTS.md'), promptPack(ASSETS, manifest) + '\n');
  fs.writeFileSync(path.join(dir, 'art', 'STATUS.md'), statusBoard(ASSETS, manifest) + '\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) { writeDocs(); console.log('Wrote art/PROMPTS.md and art/STATUS.md'); }
