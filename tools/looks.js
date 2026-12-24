// Do the models and maps hang together? In numbers: parts that touch nothing, hats that do not sit, hands beside the gun, guns through the body, boots
// in the ground. What it lists is worth a look, not always a mistake: see it with npm run closeups or npm run art:tour -- --look. npm run looks [-- --only models,wear,maps] [--all]
const pen = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : pen()), set: () => true, apply: () => pen() });
globalThis.document = /** @type {any} */ ({ createElement: () => ({ getContext: () => pen(), width: 0, height: 0 }) });       // signs are painted on a canvas: not needed here
const { distance, looseOnMap, looseParts, piecesOf, pointPiece, surfaceGap } = await import('./coherence.js'), { MAPS } = await import('../shared/maps.js'), { WEAPONS } = await import('../shared/weapons.js');
const { gripsOf, HAT_NAMES, makeCowboy, makeHat, walk } = await import('../public/js/cowboy.js'), { HORSE_COATS, makeHorse } = await import('../public/js/horse.js'), { buildGatling, buildTrain } = await import('../public/js/frontier.js');
const { buildDecor } = await import('../public/js/decor.js'), { buildMineDecor } = await import('../public/js/decor-mine.js'), { buildCreekDecor } = await import('../public/js/decor-creek.js'), { buildMissionDecor } = await import('../public/js/decor-mission.js');

const at = process.argv.indexOf('--only'), ONLY = at > 0 ? process.argv[at + 1].split(',') : ['models', 'wear', 'maps'], ALL = process.argv.includes('--all'), MOST = 12;
const cm = m => `${(m * 100).toFixed(1)} cm`, where = v => v.map(x => x.toFixed(2)).join(' ');
function report(name, loose) {
  if (!loose.length) return console.log(`  ${name}: nothing loose`);
  console.log(`  ${name}: ${loose.length} loose`);
  for (const l of ALL ? loose : loose.slice(0, MOST)) console.log(`    ${cm(l.gap)} from anything, at ${where(l.at)}, ${l.size.map(s => s.toFixed(2)).join(' x ')} m${l.name ? `, ${l.name}` : ''}`);
  if (!ALL && loose.length > MOST) console.log(`    ... and ${loose.length - MOST} more (--all)`);
}

if (ONLY.includes('models')) {
  console.log('PARTS THAT TOUCH NOTHING (metres: right, up, back)');
  HAT_NAMES.forEach((n, i) => report(`hat ${n}`, looseParts(piecesOf(makeHat('outlaws', i)))));
  for (const id of Object.keys(WEAPONS)) report(`${id} in the hands`, looseParts(piecesOf(makeCowboy('outlaws', 0, 0, id).getObjectByName('held'))));
  for (const team of ['outlaws', 'lawmen']) report(`${team}, body and arms`, looseParts(piecesOf(makeCowboy(team)).filter(p => p.name !== 'held')));
  report('horse', looseParts(piecesOf(makeHorse(HORSE_COATS[0])))); report('gatling', looseParts(piecesOf(buildGatling()))); report('train', looseParts(piecesOf(/** @type {any} */ (buildTrain({ halfWidth: 1.4, height: 3.2, length: 44 })).group ?? buildTrain({ halfWidth: 1.4, height: 3.2, length: 44 }))));
}
if (ONLY.includes('wear')) {
  console.log('WORN, HELD AND STOOD ON');
  const figure = makeCowboy('outlaws'), body = piecesOf(figure.getObjectByName('body'));
  HAT_NAMES.forEach((n, i) => console.log(`  hat ${n}: its surface comes no closer to the head than ${cm(surfaceGap(piecesOf(makeHat('outlaws', i)), body.filter(p => p.box.min.y > 1.42)))}`));
  for (const id of Object.keys(WEAPONS)) {
    const held = piecesOf(makeCowboy('outlaws', 0, 0, id).getObjectByName('held')), HAND = 0.012;      // a finger's thickness
    const through = held.filter(h => body.some(b => h.box.intersectsBox(b.box) && distance(h, b) === 0)).length;
    console.log(`  ${id}: ${gripsOf(id).map(({ side, at, reach }) => { const d = surfaceGap([pointPiece(at)], held) - reach - HAND; return `${side} hand ${d > 0.004 ? `${cm(d)} BESIDE it` : 'on it'}`; }).join(', ')}${through ? `, ${through} of its parts go THROUGH THE BODY` : ''}`);
  }
  for (const [n, moving, state] of /** @type {[string, boolean, object][]} */ ([['standing', false, {}], ['walking', true, {}], ['crouched', false, { low: true }], ['crouched, walking', true, { low: true }]])) {
    const c = makeCowboy('outlaws'); let low = Infinity, high = -Infinity;
    for (let i = 0; i < 90; i++) { walk(c, moving, 1 + i / 30, state); if (i < 50) continue; const sole = Math.min(...piecesOf(c.getObjectByName('legs')).map(p => p.box.min.y)); low = Math.min(low, sole); high = Math.max(high, sole); }
    console.log(`  boots, ${n}: the lower one is between ${cm(low)} and ${cm(high)} above the ground`);
  }
}
if (ONLY.includes('maps')) {
  console.log('LOOSE THINGS ON THE MAPS (metres: east, up, south)');
  const DECOR = { mine: buildMineDecor, creek: buildCreekDecor, mission: buildMissionDecor };
  for (const map of Object.values(MAPS)) {
    const { inside, beyond } = looseOnMap(map, (DECOR[map.id] ?? buildDecor)(map)); report(map.id, inside); if (beyond.length) console.log(`    (${beyond.length} more beyond the walls)`);
  }
}
