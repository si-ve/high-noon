import { test } from 'node:test'; import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// Several browser modules (the renderer among them) need a real page to run, so no test imports them.
// This at least makes sure that the browser can read every one of them.
const dir = fileURLToPath(new URL('../public/js/', import.meta.url));
for (const file of readdirSync(dir).filter(f => f.endsWith('.js'))) {
  test(`${file} parses`, () => {
    assert.doesNotThrow(() => execFileSync(process.execPath, ['--check', path.join(dir, file)], { stdio: 'pipe' }));
  });
}
