// "Nugget Creek" – gold-rush country, twice as long and twice as wide as the town. Two stockade forts face each other
// across a creek that winds through the middle; the claim everybody wants lies on an island in it. Three bridges cross
// the water; wading is possible everywhere but slow. The west half is authored once and turned half a circle for the east.
const boxes = [];
const interiors = [];
const water = [];                     // [x0, x1, z0, z1]: where you wade
const add = (min, max, color, kind) => boxes.push({ min, max, color, kind });
// One box for the west and its twin for the east (turned about the middle). A colour pair gives each side its own.
function both(x0, x1, y0, y1, z0, z1, color, kind) {
  const [west, east] = Array.isArray(color) ? color : [color, color];
  add([x0, y0, z0], [x1, y1, z1], west, kind); add([-x1, y0, -z1], [-x0, y1, -z0], east, kind);
}

const STOCKADE = ['#7a5230', '#6f6a5e'];                    // fresh timber in the west, weathered grey in the east
const ROCK = ['#7a6553', '#6d6a66'];
const PLANK = '#9a7648', CRATE = '#a07a45', CANVAS = '#d9cdb0', CART = '#4a4d55', KEG = '#8a2a1a', BARREL = '#5e4a30', WAGON = '#6b4a2a';

// Cliffs all round (6 m)
add([-81, 0, -61], [-80, 6, 61], '#5d5146', 'rock'); add([80, 0, -61], [81, 6, 61], '#5d5146', 'rock');
add([-81, 0, -61], [81, 6, -60], '#5d5146', 'rock'); add([-81, 0, 60], [81, 6, 61], '#5d5146', 'rock');

// ---- the fort: a stockade against the cliff, a gate towards the creek, a side gate north and south ----
for (const [z0, z1] of [[18, 19], [-19, -18]]) { both(-80, -68, 0, 5, z0, z1, STOCKADE, 'wall'); both(-65, -54, 0, 5, z0, z1, STOCKADE, 'wall'); }
both(-55, -54, 0, 5, -19, -2.5, STOCKADE, 'wall'); both(-55, -54, 0, 5, 2.5, 19, STOCKADE, 'wall');
both(-55, -54, 3.6, 5, -2.5, 2.5, STOCKADE, 'wall');                                        // the beam over the gate
both(-58, -55, 3.6, 4, -18, 18, PLANK, 'roof');                                             // the walk behind the stockade
both(-63.4, -61.6, 0, 1, 14.5, 18, PLANK, 'cover'); both(-61.6, -59.8, 0, 2, 14.5, 18, PLANK, 'cover'); both(-59.8, -58, 0, 3, 14.5, 18, PLANK, 'cover');   // steps up to it
both(-79.9, -75, 0, 7, -4, 4, STOCKADE, 'wall');                                            // the blockhouse
both(-73, -69, 0, 2.2, -16.5, -13, CANVAS, 'cover');                                        // a tent in the yard
both(-60, -59, 0, 1.1, 5, 6.2, CRATE, 'cover'); both(-60.2, -59.2, 0, 1.1, -7.4, -6.2, CRATE, 'cover'); both(-63, -62.1, 0, 1, -1, -0.1, BARREL, 'cover');

// ---- the diggings between fort and creek ----
both(-50, -34, 0, 6, -52, -38, ROCK, 'rock');                                               // the hill with the mine in it
both(-44, -39, 0, 3.2, -13, -8, ROCK, 'rock'); both(-27, -22, 0, 2.8, 9, 14, ROCK, 'rock'); both(-18, -15, 0, 2.2, -8, -5, ROCK, 'rock');
both(-30, -26, 0, 2.6, 36, 40, ROCK, 'rock'); both(-47, -43, 0, 2.4, 28, 32, ROCK, 'rock'); both(-23, -20.5, 0, 1.8, -17, -14.5, ROCK, 'rock');
both(-26, -15, 0, 6, -35, -26, '#6e4a2a', 'wall');                                          // the stamp mill
both(-38, -32, 0, 4, 20, 26, '#8a5a33', 'wall');                                            // the assay office
both(-46, -43, 0, 2, 14, 17.5, CANVAS, 'cover'); both(-36, -33, 0, 2, -24, -20.5, CANVAS, 'cover'); both(-30, -27, 0, 2, 3.5, 7, CANVAS, 'cover');   // tents
both(-38, -34.5, 0, 1.5, -1.2, 0.8, WAGON, 'cover');                                        // a wagon on the track to the island
both(-13.6, -12.8, 0, 0.7, 12, 22, PLANK, 'cover'); both(-17, -16.2, 0, 0.7, -22, -14, PLANK, 'cover');   // sluice boxes on the bank
both(-21, -20, 0, 1, 1.5, 2.5, CRATE, 'cover'); both(-33.5, -32, 0, 1.1, -37.4, -36.4, CART, 'cover'); both(-29, -27.5, 0, 1.1, -36.8, -35.8, CART, 'cover');
both(-41, -40, 0, 1, 24, 25, CRATE, 'cover'); both(-19.6, -18.7, 0, 1, 20, 20.9, BARREL, 'cover'); both(-50, -49, 0, 1, -22, -21, CRATE, 'cover');
both(-12.6, -11.7, 0, 0.9, -4.4, -3.5, KEG, 'keg'); both(-14.4, -13.5, 0, 0.9, -25.4, -24.5, KEG, 'keg'); both(-31.4, -30.5, 0, 0.9, 26.4, 27.3, KEG, 'keg');
both(-52, -44, 0, 1, -30.2, -30, PLANK, 'prop'); both(-52, -46, 0, 1, 36, 36.2, PLANK, 'prop');             // claim fences

// ---- the creek: an S through the middle, wider round the island ----
const bend = z => 6 * Math.sin(z * Math.PI / 60), reach = z => 7 + 5 * Math.exp(-((z / 14) ** 2));
const BRIDGES = [[-44, -40], [-2, 2], [40, 44]], ISLAND = 8;
for (let z = -60; z < 60; z += 1) {
  const mid = z + 0.5, cx = bend(mid), hw = reach(mid);
  if (BRIDGES.some(([a, b]) => mid > a && mid < b)) continue;
  if (Math.abs(mid) < ISLAND) { water.push([cx - hw, -ISLAND, z, z + 1], [ISLAND, cx + hw, z, z + 1]); continue; }
  water.push([cx - hw, cx + hw, z, z + 1]);
}
// Bridge rails (planks: bullets go through). The decks themselves are level with the banks.
both(-13, -8, 0, 1, -2.2, -2, PLANK, 'prop'); both(-13, -8, 0, 1, 2, 2.2, PLANK, 'prop');
both(-13, 3.5, 0, 1, -44.2, -44, PLANK, 'prop'); both(-13, 3.5, 0, 1, -40, -39.8, PLANK, 'prop');
// The island: two boulders and what was dug out so far
both(3.6, 5.6, 0, 1.7, 3.2, 5.2, ROCK, 'rock'); both(-6.4, -5.4, 0, 1, 4.6, 5.6, CRATE, 'cover');

const outlaws = [], lawmen = [];
for (const x of [-70, -66]) for (const z of [-10, -5, 5, 10]) { outlaws.push([x, 0, z]); lawmen.push([-x, 0, -z]); }

for (const b of boxes) if (b.kind === 'prop' && b.max[1] <= 1.2 && Math.min(b.max[0] - b.min[0], b.max[2] - b.min[2]) <= 0.5) b.thin = true;
Object.assign(boxes, { water });                  // movement looks here (shared/physics.js), so server and browser wade alike

export const CREEK = {
  id: 'creek',
  name: 'Nugget Creek',
  size: { minX: -80, maxX: 80, minZ: -60, maxZ: 60 },
  ambient: { weeds: [-26, -4, 3, 22, -18].map(z => ({ z, x0: -80, x1: 80 })) },       // tumbleweeds across the plain
  ruts: [-2.4, -1.0, 4.6, 6.0].map(z => [[-30, z], [30, z]]),          // wheel ruts down the street, for the ground painting
  boxes,
  interiors,
  water, bridges: BRIDGES, creek: { bend, reach, island: ISLAND },
  spawns: { outlaws, lawmen },
  overview: { pos: [0, 84, 78], yaw: 0, pitch: -0.95 },
  horses: [{ x: -50, z: -7, yaw: -Math.PI / 2 }, { x: -50, z: 7, yaw: -Math.PI / 2 }, { x: 50, z: 7, yaw: Math.PI / 2 }, { x: 50, z: -7, yaw: Math.PI / 2 }],
  gatlings: [{ x: -56.5, y: 4, z: 8 }, { x: 56.5, y: 4, z: -8 }],   // on the walk of each fort
  lanes: [-42, 42],                     // the outer bridges (z): the ways round for bots
  site: { x: 0, z: 0, radius: 7 },      // the claim on the island
  duel: [[-40, -3.5], [-28, -3.5]],
};
