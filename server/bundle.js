// The game in one file. A browser that fetches 79 modules one by one is slow over a full Wi-Fi, so the server puts everything a page
// needs into one file of less than half the size, in memory: there is nothing to build by hand, and after a change the next page
// load has it. Names stay as they are, so that an error from somebody's browser can still be read.
// Without esbuild (`npm install` was not run again), or when it fails, the pages load the separate files as before.
import path from 'node:path';

export function createBundler(root, { load = () => import('esbuild'), warn = m => console.warn(m) } = {}) {
  const made = new Map(); let said = false;       // entry -> { version, data: Promise<Buffer | null> }
  async function make(entry) {
    try {
      const { build } = await load();
      const { outputFiles } = await build({ entryPoints: [path.join(root, 'public', entry)], bundle: true, format: 'esm', target: 'es2022', minifySyntax: true, minifyWhitespace: true, legalComments: 'inline', write: false, logLevel: 'silent' });
      return Buffer.from(outputFiles[0].contents);
    } catch (err) {
      if (!said) { said = true; warn(`The pages load as separate files, which takes longer: ${String(err.message).split('\n')[0]}`); }
      return null;
    }
  }
  return (entry, version) => {
    if (made.get(entry)?.version !== version) made.set(entry, { version, data: make(entry) });
    return made.get(entry).data;
  };
}
export const bundleName = entry => entry.replace(/\.js$/, '.bundle.js');
