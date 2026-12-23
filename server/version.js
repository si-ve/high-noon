// The version of what the browser loads: a hash over those files. The page carries it and the welcome repeats it, so a phone that
// still has yesterday's page open notices that it no longer fits the server, and loads itself again.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const PART = /\.(js|css|html)$/;
function files(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))
    .flatMap(e => (e.isDirectory() ? files(path.join(dir, e.name)) : PART.test(e.name) ? [path.join(dir, e.name)] : []));
}
export function clientVersion(root) {
  const hash = createHash('sha256');
  for (const dir of ['public', 'shared']) for (const f of files(path.join(root, dir))) hash.update(path.relative(root, f).replaceAll('\\', '/')).update('\0').update(fs.readFileSync(f)).update('\0');
  return hash.digest('hex').slice(0, 12);
}
