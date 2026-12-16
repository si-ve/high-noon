// "Dusty Gulch V2": the town of map.js with two changes asked for by the host. Only one horse stands for each team, in the open
// inside its court (no horses at the walls and gates, nothing grazing), and the Gatling guns rest pointing at the middle of the map,
// the Crossing, instead of all looking south. The boxes, spawns, sites and train are Gulch's own.
import { MAP } from './map.js';

// One horse a side, between the hay barn and the spawn rows of the court: 3.4 m from the nearest spawn, 5 m from the fence.
const HORSES = [{ x: -6, z: -25.5, yaw: 0 }, { x: -6, z: 25.5, yaw: Math.PI }];

// The hitching rails stood behind the old horses by the court walls; they have nothing to do now.
const rails = b => b.kind === 'prop' && b.max[1] <= 1 && Math.abs(b.min[2] + b.max[2]) / 2 > 28 && b.max[2] - b.min[2] < 0.5 && b.max[0] - b.min[0] === 3;

// A gun rests looking at (0, 0) from its roof: yaw is the direction of travel (-sin, -cos) the renderer uses, pitch down by the drop over the distance.
const GUN_HEIGHT = 0.95;
const towardCentre = ({ x, y, z }) => ({ x, y, z, yaw: Math.atan2(x, z), pitch: -Math.atan2(y + GUN_HEIGHT - 1.2, Math.hypot(x, z)) });

export const GULCH2 = {
  ...MAP,
  id: 'gulch2',
  name: 'Dusty Gulch V2',
  boxes: MAP.boxes.filter(b => !rails(b)),
  ambient: { ...MAP.ambient, horses: HORSES.map(h => [h.x, h.z]), idleHorses: [] },
  horses: HORSES,
  gatlings: MAP.gatlings.map(towardCentre),
};
