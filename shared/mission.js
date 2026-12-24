// "San Perdido" – a mission town in the south, for four to eight people: 56 x 60 m instead of the town's 80 x 60, no train and no
// Gatling. The Outlaws come from the north, the Lawmen from the south. The dynamite goes to the Church (indoors, west) or the
// Market (outdoors, east), with the Plaza and its bell tower between them. The north half is authored once and mirrored across
// z = 0 (red clay in the north, whitewash in the south). It follows docs/map-design-guidelines.md (`rules: true`).
import { halfBuilder } from './map-parts.js';

const boxes = [], interiors = [];
const add = (min, max, color, kind) => boxes.push({ min, max, color, kind });
const THEMES = {
  north: { wall: '#c98f5f', trim: '#b5784c', roof: '#a8553a', solid: '#d6a273', stone: '#a08a70', crate: '#a07a45', cloth: '#a8323a' },
  south: { wall: '#ece2cc', trim: '#cfc4ac', roof: '#8a4a36', solid: '#e3d6b8', stone: '#9a9488', crate: '#b08a50', cloth: '#2f6f73' },
};
const KEG = '#8a2a1a', WOOD = '#6b4423';

function half(sign, T) {
  const { box, room } = halfBuilder({ boxes, interiors }, sign, T);

  // ---- The court: eight spawns behind a clay wall with a gate to each lane; a well house in the middle stops the line from gate to gate
  box(-12, -2, 0, 2.6, -22.6, -22, T.wall, 'building'); box(2, 12, 0, 2.6, -22.6, -22, T.wall, 'building');
  box(-12.6, -12, 0, 2.6, -26.5, -22, T.wall, 'building'); box(12, 12.6, 0, 2.6, -30, -25.5, T.wall, 'building'); box(12, 12.6, 0, 2.6, -23, -22, T.wall, 'building');
  box(-2.5, 2.5, 0, 3, -29.5, -25, T.stone, 'building');
  box(-10.5, -9.5, 0, 1, -30, -29, T.crate, 'cover'); box(10.4, 11.6, 0, 1, -24, -23, T.crate, 'cover');

  // ---- West lane: the priest's house (a room with two doors) and the way to the church door ----
  room(-28, -19.5, -22, -11, { e: [[-20.5, -18.5], [-14, -12]] });
  box(-26, -23, 0, 0.95, -17.5, -16.7, WOOD, 'cover'); box(-22.5, -21.5, 0, 1, -16.5, -15.5, T.crate, 'cover');
  box(-28, -23, 0, 5, -30, -26, T.solid, 'building');                                               // the corner house
  box(-19.4, -16, 0, 2.2, -16.6, -14.8, '#7a5a3a', 'prop');                                         // a wagon before the church door: nobody shoots through the nave from lane to lane
  box(-16, -15, 0, 1, -12, -11, T.crate, 'cover'); box(-18, -17, 0, 1, -26, -25, T.crate, 'cover');

  // ---- The blocks between the lanes ----
  box(-12, -5.5, 0, 4.5, -20, -8, T.solid, 'building');                                             // the west lane leads only to the church
  // East: the terrace, a flat roof to stand on, reached over crates from the mid lane; a parapet towards the market. South of it a 3 m alley joins the mid lane and the market gate
  box(5.5, 12, 0, 2.4, -20, -11, T.solid, 'building', { terrace: true });
  box(5.5, 12, 2.4, 3.3, -11.5, -11, T.trim, 'building'); box(11.5, 12, 2.4, 3.3, -16, -11.5, T.trim, 'building');
  box(8, 9.5, 2.4, 5, -17, -15, T.stone, 'building');                                           // the chimney house: cover on the roof
  box(4.3, 5.5, 0, 0.8, -19.6, -18.2, T.crate, 'cover', { step: true }); box(4.3, 5.5, 0, 1.6, -18.2, -16.8, T.crate, 'cover', { step: true });

  // ---- Mid lane: a hay cart and a trough before the Plaza ----
  box(-3.5, 0.5, 0, 2.2, -16.5, -14.8, '#7a5a3a', 'prop'); box(0.5, 1.7, 0, 0.95, -11.5, -10.3, T.stone, 'cover');
  box(-5.4, -4.4, 0, 0.9, -10.4, -9.4, KEG, 'keg');

  // ---- East lane: the corral wall and the way to the market gate ----
  box(20.5, 28, 0, 4, -22, -7.4, T.wall, 'building');
  box(23, 28, 0, 5, -30, -26.5, T.stone, 'building');
  box(14, 16, 0, 2.2, -19.5, -16.5, '#7a5a3a', 'prop'); box(18.8, 19.8, 0, 1, -14, -13, T.crate, 'cover'); box(17, 18.2, 0, 1, -26, -25, T.crate, 'cover');

  // ---- The Church (Site A, indoors): the north half of the nave; the south half is its mirror ----
  room(-27, -11, -8, 0, { n: [[-19, -16.5]], s: [[-27, -11]], e: [[-4, 0]] }, 4.5);
  box(-28, -27, 0, 5, -11, 0, T.solid, 'building');
  box(-25.8, -24, 0, 1.1, -1.4, 0, T.stone, 'cover');                                               // the altar
  for (const x of [-22, -15]) box(x, x + 0.8, 0, 4.5, -4.8, -4, T.trim, 'building');                   // two pillars a side
  box(-20.8, -17.4, 0, 0.95, -6.2, -5.6, WOOD, 'cover'); box(-14, -13.2, 0, 0.95, -6.8, -4.8, WOOD, 'cover');   // pews

  // ---- The Market (Site B, outdoors): a walled yard with a north gate, two stalls and a fountain ----
  box(11, 17, 0, 2.4, -8, -7.4, T.wall, 'building'); 
  box(11, 11.6, 0, 2.4, -7.4, -4, T.wall, 'building');
  box(26, 28, 0, 5, -7.4, 0, T.solid, 'building');
  box(17, 20.5, 0, 2.2, -4.6, -3.2, T.crate, 'cover');                                              // the big stall in the middle: full cover, and it stops the line gate to gate
  box(22.6, 25, 0, 1, -6.6, -5.4, WOOD, 'cover'); box(13, 15, 0, 1, -6.4, -5.4, WOOD, 'cover');
  box(22.8, 23.8, 0, 0.9, -2.2, -1.2, T.stone, 'cover');

  // ---- The Plaza: a porch wall at the mouth of the mid lane (out to the left or to the right), short walls towards both sites ----
  box(-3, 3, 0, 2.6, -8.6, -8, T.wall, 'building');
  box(8, 9, 0, 2.6, -6, -3.2, T.wall, 'building'); box(-9, -8, 0, 2.6, -7, -4.4, T.wall, 'building');
  box(-7.5, -5.5, 0, 0.95, -4.4, -3.6, T.stone, 'cover'); box(5.5, 7.5, 0, 0.95, -4.4, -3.6, T.stone, 'cover');
}

// The outer wall (6 m)
add([-29, 0, -31], [-28, 6, 31], '#d9b48a', 'wall'); add([28, 0, -31], [29, 6, 31], '#d9b48a', 'wall');
add([-29, 0, -31], [29, 6, -30], '#d9b48a', 'wall'); add([-29, 0, 30], [29, 6, 31], '#d9b48a', 'wall');
half(-1, THEMES.north); half(+1, THEMES.south);
add([-2, 0, -2], [2, 9, 2], '#ece2cc', 'building');                                                 // the bell tower: seen from everywhere, and the end of every line across the Plaza

const outlaws = [], lawmen = [];
for (const z of [-27, -24]) for (const x of [-8, -4, 4, 8]) { outlaws.push([x, 0, z]); lawmen.push([x, 0, -z]); }

export const MISSION = {
  id: 'mission',
  name: 'San Perdido',
  rules: true,
  size: { minX: -28, maxX: 28, minZ: -30, maxZ: 30 },
  ambient: { weeds: [{ z: -24, x0: 14, x1: 27 }, { z: 24, x0: 14, x1: 27 }] },
  ruts: [-1, 1].flatMap(s => [[[-0.8, s * 21], [2.6, s * 14], [3, s * 6]], [[0.8, s * 21], [4, s * 14], [4.4, s * 6]], [[17.6, s * 24], [17.6, s * 9]], [[19, s * 24], [19, s * 9]]]),
  boxes,
  interiors,
  spawns: { outlaws, lawmen },
  overview: { pos: [0, 38, 36], yaw: 0, pitch: -0.95 },
  horses: [{ x: 10.5, z: -28, yaw: 0 }, { x: 10.5, z: 28, yaw: Math.PI }],
  sites: [{ id: 'A', name: 'Church', x: -19, z: 0, radius: 5 }, { id: 'B', name: 'Market', x: 19, z: 0, radius: 5.5 }],
  duel: [[-5, -6], [5, -6]],
};
