// Do the models and maps hang together? In numbers: parts that touch nothing, hats that do not sit, hands beside the gun, guns through the body, boots
// in the ground. What it lists is worth a look, not always a mistake: see it with npm run closeups or npm run art:tour -- --look. npm run looks [-- --only models,wear,maps] [--all]
const pen = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : pen()), set: () => true, apply: () => pen() });
globalThis.document = /** @type {any} */ ({ createElement: () => ({ getContext: () => pen(), width: 0, height: 0 }) });       // signs are painted on a canvas: not needed here
const THREE = await import('three'), { looseParts, piecesOf, surfaceGap } = await import('./coherence.js'), { MAPS } = await import('../shared/maps.js'), { WEAPONS } = await import('../shared/weapons.js');
const { HAT_NAMES, makeCowboy, makeHat, POSES, walk } = await import('../public/js/cowboy.js'), { HORSE_COATS, makeHorse } = await import('../public/js/horse.js'), { buildGatling, buildTrain } = await import('../public/js/frontier.js');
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
  const figure = makeCowboy('outlaws'), body = piecesOf(figure.getObjectByName('body')), back = Math.max(...body.filter(p => p.box.max.y > 1.3 && p.box.min.y < 1).map(p => p.box.max.z));
  HAT_NAMES.forEach((n, i) => console.log(`  hat ${n}: its surface comes no closer to the head than ${cm(surfaceGap(piecesOf(makeHat('outlaws', i)), body.filter(p => p.box.min.y > 1.42)))}`));
  for (const id of Object.keys(WEAPONS)) {
    const held = piecesOf(makeCowboy('outlaws', 0, 0, id).getObjectByName('held')), two = WEAPONS[id].slot === 1 || id === 'bow', pose = POSES[two ? 'two' : id === 'colts' ? 'twin' : 'one'], HAND = 0.05, out = Math.max(...held.map(p => p.box.max.z)) - back;
    const beside = h => { const b = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(...h), new THREE.Vector3()), c = new THREE.Vector3(...h); return surfaceGap([{ box: b, tris: [new THREE.Triangle(c, c, c)] }], held) - HAND; };
    console.log(`  ${id}: ${[['right', pose.right[2]], ...(two || id === 'colts' ? [['left', pose.left[2]]] : [])].map(([n, h]) => { const d = beside(h); return `${n} hand ${d > 0.004 ? `${cm(d)} BESIDE it` : 'on it'}`; }).join(', ')}${out > 0 ? `, sticks ${cm(out)} OUT OF THE BACK` : ''}`);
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
    const decor = (DECOR[map.id] ?? buildDecor)(map), walls = new THREE.Group(); decor.updateMatrixWorld(true);
    for (const o of [...decor.children]) if (Math.max(...new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()).toArray()) > 200 || o.name === 'sun') decor.remove(o);       // sky and horizon
    for (const b of map.boxes) { const size = b.max.map((v, i) => v - b.min[i]), m = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2])); m.position.set(b.min[0] + size[0] / 2, b.min[1] + size[1] / 2, b.min[2] + size[2] / 2); walls.add(m); }
    const xs = map.boxes.flatMap(b => [b.min[0], b.max[0]]), zs = map.boxes.flatMap(b => [b.min[2], b.max[2]]), inside = p => p.at[0] > Math.min(...xs) && p.at[0] < Math.max(...xs) && p.at[2] > Math.min(...zs) && p.at[2] < Math.max(...zs);
    const loose = looseParts(piecesOf(decor), { floor: 0, solids: piecesOf(walls) }); report(map.id, loose.filter(inside)); if (loose.some(p => !inside(p))) console.log(`    (${loose.filter(p => !inside(p)).length} more beyond the walls)`);
  }
}
