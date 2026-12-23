// The version of what the browser loads: a hash over those files. The page carries it and the welcome repeats it, so a phone that
// still has yesterday's page open notices that it no longer fits the server, and loads itself again. It is also part of the
// address of every file (/v/<version>/public/js/main.js, laid out as on the disk, so that '../../shared/' leads where it should), so a
// browser may keep the files for good: another version, another address.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const slashes = f => f.replaceAll('\\', '/');
const files = dir => (fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }) : []).sort((a, b) => (a.name < b.name ? -1 : 1))
  .flatMap(e => (e.isDirectory() ? files(path.join(dir, e.name)) : [path.join(dir, e.name)]));
const THREE = ['three.module.js', 'three.core.js'];

// Returns a function that tells the version of the files as they are now. A file is read again only when its size or time changed.
export function createVersion(root) {
  const known = new Map();                        // file -> { stamp, hash }
  const hashOf = f => {
    const st = fs.statSync(f), stamp = `${st.size}-${st.mtimeMs}`, have = known.get(f);
    if (have?.stamp === stamp) return have.hash;
    const hash = createHash('sha256').update(fs.readFileSync(f)).digest(); known.set(f, { stamp, hash }); return hash;
  };
  return () => {
    const all = createHash('sha256'), three = THREE.map(n => path.join(root, 'node_modules', 'three', 'build', n)).filter(f => fs.existsSync(f));
    for (const f of [...files(path.join(root, 'public')), ...files(path.join(root, 'shared')), ...three]) all.update(slashes(path.relative(root, f))).update('\0').update(hashOf(f));
    return all.digest('hex').slice(0, 12);
  };
}
export const clientVersion = root => createVersion(root)();

// Every module a script needs, itself first, with its size: so that the page can ask for all of them at once instead of finding
// them one import at a time.
const IMPORT = /^\s*(?:import|export)\s*(?:[^'";]*?\sfrom\s*)?['"]([^'"]+)['"]/gm;
export function moduleList(root, entry) {
  const found = new Map(), onDisk = url => (url.startsWith('/vendor/three/') ? path.join(root, 'node_modules', 'three', 'build', url.slice(14)) : path.join(root, url.startsWith('/shared/') ? '' : 'public', url));
  (function visit(url) {
    if (found.has(url)) return;
    let text; try { text = fs.readFileSync(onDisk(url)); } catch { return; }
    found.set(url, { url, size: text.length });
    for (const [, to] of text.toString('utf8').matchAll(IMPORT)) if (to === 'three' || to.startsWith('.')) visit(to === 'three' ? '/vendor/three/three.module.js' : path.posix.join(path.posix.dirname(url), to));
  })(entry);
  return [...found.values()];
}
