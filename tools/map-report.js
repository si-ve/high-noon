// Prints how a map measures against the guidelines: npm run map:report -- gulch
import { mapById, sitesOf } from '../shared/maps.js';
import { longestLine, openings, seesEachOther, spawnCentre, trainWindows, walkLength } from './map-analysis.js';
import { BOMB_RADIUS, BOMB_TIME, DEFUSE_TIME, PLANT_TIME } from '../shared/constants.js';

const map = mapById(process.argv[2] ?? 'gulch'), sites = sitesOf(map), f = n => (n === Infinity ? 'no way' : `${n.toFixed(1)} m`);
const secs = n => (n === Infinity ? '' : ` (${(n / 5.5).toFixed(1)} s on foot, ${(n / 10).toFixed(1)} s on a horse)`);
console.log(`${map.name} [${map.id}]  rules: ${map.rules ? 'yes' : 'not checked'}  boxes: ${map.boxes.length}`);
for (const team of ['outlaws', 'lawmen']) for (const s of sites) { const d = walkLength(map, spawnCentre(map, team), [s.x, s.z]); console.log(`  ${team} spawn -> ${s.name}: ${f(d)}${secs(d)}`); }
if (sites.length > 1) { const d = walkLength(map, [sites[0].x, sites[0].z], [sites[1].x, sites[1].z]); console.log(`  ${sites[0].name} <-> ${sites[1].name}: ${f(d)}${secs(d)}`); }
for (const s of sites) console.log(`  ways into ${s.name}: ${openings(map, s)}`);
const line = longestLine(map); console.log(`  longest line: ${f(line.max)} from x ${line.at?.[0]}, z ${line.at?.[1]}, heading ${line.at?.[2]} deg; along the rails: ${f(line.rails)}; lines over 32 m: ${(line.longShare * 100).toFixed(2)}%`);
const [a, b] = ['outlaws', 'lawmen'].map(t => spawnCentre(map, t)); console.log(`  spawns see each other: ${seesEachOther(map, a, b) ? 'YES' : 'no'}`);
if (map.train?.timetable) {
  const w = trainWindows(map), plan = map.train.timetable, t = n => n.toFixed(1).padStart(5);
  console.log(`  train: ${w.length} m at ${w.speed} m/s; a point on the rails is shut for ${w.shut.toFixed(1)} s (plant ${PLANT_TIME} s, defuse ${DEFUSE_TIME} s, fuse ${BOMB_TIME} s, blast ${BOMB_RADIUS} m); rock to rock ${w.pass.toFixed(1)} s; a dash across needs the head ${w.crossGap.toFixed(1)} m away`);
  console.log(`  timetable: first ${plan.first} s after the round goes live, every ${plan.every} s (${w.passes} passes in 120 s), lamp ${plan.lamp} s ahead, whistle ${plan.warn} s ahead; seconds after the head leaves the rock (a train from the west; from the east the lanes swap):`);
  for (const l of w.lanes) console.log(`    ${l.name.padEnd(9)} x ${String(l.x).padStart(4)}: shut from ${t(l.from)} to ${t(l.to)} s, clear ${t(l.fromLamp)} s after the lamp went red`);
}
