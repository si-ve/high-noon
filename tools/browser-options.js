// Pieces of tools/browser-check.js that can be tested without a browser.

// Windows draws with the graphics chip, which is several times quicker than the software drawing the check used to use
// (a full run took 12+ minutes in software and about two on the chip). --software, and every other system, keep swiftshader.
export function renderArgs(platform, software) {
  const chip = platform === 'win32' && !software;
  return [...(chip ? ['--use-angle=d3d11', '--enable-gpu'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--use-gl=angle']), '--ignore-gpu-blocklist'];
}

// Stages are [name, fn, { needs: [names] }?]. With a selection, the join stage, the chosen stages and everything they
// need (and what that needs) run, in the order the stages are listed.
export function selectStages(stages, only) {
  const names = stages.map(s => s[0]);
  if (!only) return stages;
  const unknown = only.filter(n => !names.includes(n));
  if (unknown.length) throw new Error(`no such stage: ${unknown}; there are: ${names.join(', ')}`);
  const wanted = new Set(['join']);
  const add = name => {
    if (wanted.has(name)) return;
    wanted.add(name);
    for (const need of stages.find(s => s[0] === name)[2]?.needs ?? []) {
      if (!names.includes(need)) throw new Error(`stage ${name} needs unknown stage ${need}`);
      add(need);
    }
  };
  only.forEach(add);
  return stages.filter(s => wanted.has(s[0]));
}

// The stages shared out over `jobs` runs side by side: stages that need each other (directly or through others) stay together, the
// longest chains are dealt first, each to the run with the least to do. seconds: { name: how long it took last time }.
export function splitStages(stages, jobs, seconds = {}) {
  const rest = stages.filter(s => s[0] !== 'join'), chain = new Map(rest.map(([name]) => [name, [name]]));
  for (const [name, , options] of rest) for (const need of options?.needs ?? []) {
    const [own, other] = [chain.get(name), chain.get(need)];
    if (!other || own === other) continue;
    other.push(...own); for (const n of own) chain.set(n, other);
  }
  const cost = names => names.reduce((sum, n) => sum + (seconds[n] ?? 5), 0), order = rest.map(s => s[0]);
  const runs = Array.from({ length: jobs }, () => []);
  for (const names of [...new Set(chain.values())].sort((a, b) => cost(b) - cost(a))) runs.reduce((least, r) => (cost(r) < cost(least) ? r : least)).push(...names);
  return runs.filter(r => r.length).map(r => r.sort((a, b) => order.indexOf(a) - order.indexOf(b)));
}
// A page that threw an error is a fault, however rarely it happens: a second try would only hide it. Everything else may be the load.
export const forgivable = line => !/\bpageerror\b/.test(line);
// What of a run is still to be shown to work after it failed: the stage that failed and those behind it.
export const leftOver = (names, done, failed) => (names.includes(failed) ? names.filter(n => !done.includes(n)) : names);
