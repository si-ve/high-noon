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
