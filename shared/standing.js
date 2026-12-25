// The boxes of a map that are still there: a powder keg that has blown is gone, and nobody should bump into it.
// `blown` holds the indices among the map's kegs (in map order). The answer keeps the water and the edge of the box list, and the
// same list comes back while the same kegs are gone, so callers can ask every frame.
// The steam train while it passes, as a box: a wall that moves. `line` is the map's rails, x the middle of the train.
export const trainBox = (line, x) => ({ min: [x - line.length / 2, 0, line.z - line.halfWidth], max: [x + line.length / 2, line.height, line.z + line.halfWidth], kind: 'train' });

const last = new WeakMap();                       // boxes -> { key, out }

export function standingBoxes(boxes, blown) {
  if (!blown.length) return boxes;
  const key = blown.join(), seen = last.get(boxes);
  if (seen?.key === key) return seen.out;
  let keg = -1;
  const out = boxes.filter(b => b.kind !== 'keg' || !blown.includes(++keg));
  out.water = boxes.water; out.size = boxes.size;
  last.set(boxes, { key, out });
  return out;
}
