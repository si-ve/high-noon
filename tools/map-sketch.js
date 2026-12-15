// A top-down picture of a map in the terminal: one character per metre. npm run map:report -- gulch --sketch
import { mapById } from '../shared/maps.js';

export function sketch(map) {
  const { minX, maxX, minZ, maxZ } = map.size, rows = [];
  const mark = (x, z) => {
    let top = -1, kind = '';
    for (const b of map.boxes) {
      if (b.kind === 'roof' || b.min[1] > 1.8) continue;
      if (x > b.min[0] && x < b.max[0] && z > b.min[2] && z < b.max[2] && b.max[1] > top) { top = b.max[1]; kind = b.kind; }
    }
    if (top < 0) return '.';
    if (kind === 'keg') return 'k';
    if (kind === 'rock') return 'R';
    return top < 1.5 ? ',' : top < 3 ? '=' : '#';
  };
  for (let z = minZ + 0.5; z < maxZ; z += 1) {
    let row = '';
    for (let x = minX + 0.5; x < maxX; x += 1) {
      let c = mark(x, z);
      if (c === '.' && map.train && Math.abs(z - map.train.z) < map.train.halfWidth) c = '~';
      for (const s of map.sites ?? []) if (Math.abs(Math.hypot(x - s.x, z - s.z) - s.radius) < 0.5 && c === '.') c = 'o';
      for (const side of ['outlaws', 'lawmen']) for (const sp of map.spawns[side]) if (Math.abs(sp[0] - x) <= 0.5 && Math.abs(sp[2] - z) <= 0.5) c = side === 'outlaws' ? 'O' : 'L';
      row += c;
    }
    rows.push(row);
  }
  return rows.join('\n');
}
if (process.argv[1]?.endsWith('map-sketch.js')) console.log(sketch(mapById(process.argv[2] ?? 'gulch')));
