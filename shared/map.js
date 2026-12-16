// "Dusty Gulch" – a western town on a railway. The Outlaws come from the north, the Lawmen from the south, and the rails run east
// to west along z = 0, straight through both dynamite sites: the Bank (indoors, west) and the Depot (outdoors, east), with the
// Crossing between them. The north half is authored once and mirrored across z = 0 (warm timber in the north, cool stone in the
// south). Every piece has a job: see docs/superpowers/specs/2026-12-15-gulch-rework-design.md and docs/map-design-guidelines.md.
const boxes = [];
const interiors = [];                 // rooms of the enterable buildings (the renderer lights them up)
const add = (min, max, color, kind) => boxes.push({ min, max, color, kind });

const THEMES = {
  north: { wall: '#8a5a33', trim: '#6b4423', roof: '#4a3320', solid: '#a8452f', solid2: '#d9cfba', crate: '#a07a45', barrel: '#6e4a2a', fence: '#c8a165', trough: '#5c4a38', rock: '#7a6553' },
  south: { wall: '#9a9488', trim: '#6f6a60', roof: '#3d3a36', solid: '#c9b27c', solid2: '#7c8a97', crate: '#b08a50', barrel: '#5a5a5a', fence: '#d9cfba', trough: '#555b61', rock: '#6d6a66' },
};
const KEG = '#8a2a1a';

function half(sign, T) {
  const Z = (a, b) => (sign < 0 ? [a, b] : [-b, -a]);        // z-range authored for the north, mirrored for the south
  const box = (x0, x1, y0, y1, z0, z1, color, kind) => { const [a, b] = Z(z0, z1); add([x0, y0, a], [x1, y1, b], color, kind); };

  // A room with 1 m walls. gaps: doors as ranges along each wall: n (the z0 wall) and s (the z1 wall) by x, w and e by z.
  function room(x0, x1, z0, z1, gaps = {}, H = 3.5) {
    const run = (list, from, to, put) => { let cur = from; for (const [a, b] of [...(list ?? [])].sort((p, q) => p[0] - q[0])) { if (a > cur) put(cur, a); cur = b; } if (cur < to) put(cur, to); };
    run(gaps.n, x0, x1, (a, b) => box(a, b, 0, H, z0, z0 + 1, T.wall, 'building'));
    run(gaps.s, x0, x1, (a, b) => box(a, b, 0, H, z1 - 1, z1, T.wall, 'building'));
    run(gaps.w, z0 + 1, z1 - 1, (a, b) => box(x0, x0 + 1, 0, H, a, b, T.trim, 'building'));
    run(gaps.e, z0 + 1, z1 - 1, (a, b) => box(x1 - 1, x1, 0, H, a, b, T.trim, 'building'));
    box(x0, x1, H, H + 0.5, z0, z1, T.roof, 'roof');
    const [a, b] = Z(z0 + 1, z1 - 1); interiors.push({ min: [x0 + 1, 0, a], max: [x1 - 1, H, b] });
  }
  // The same lane on the west and (mirrored in x) on the east: sx = -1 or +1. The west one leads to the Bank, the east one to the Depot.
  function lane(sx) {
    const X = (a, b) => (sx < 0 ? [a, b] : [-b, -a]);
    const bx = (x0, x1, y0, y1, z0, z1, color, kind) => { const [a, b] = X(x0, x1); box(a, b, y0, y1, z0, z1, color, kind); };
    // The big house along the outer wall (Saloon in the west, Hotel in the east): a room with two doors to the lane
    const [h0, h1] = X(-40, -27);
    room(h0, h1, -29, -8, sx < 0 ? { e: [[-21, -19], [-13, -11]] } : { w: [[-21, -19], [-13, -11]] });
    bx(-37, -31, 0, 0.95, -21.5, -20.5, T.trim, 'cover'); bx(-37, -34, 0, 0.95, -15, -14, T.crate, 'cover'); bx(-31, -30, 0, 1, -12.5, -11.5, T.crate, 'cover');   // bar and crates inside
    // The solid block between the lane and the mid lane (General Store in the west, Sheriff in the east): the lane leads only to its site, and the block carries a Gatling on its roof
    bx(-14, -8, 0, 4, -22, -8, sx < 0 ? T.solid : T.solid2, 'building');
    for (const [x, h] of [[-17.6, 1], [-16.4, 2], [-15.2, 3]]) bx(x, x + 1.2, 0, h, -21, -19.8, T.crate, 'cover');     // crate steps up to the roof
    // Cover in the lane: a wagon in the middle (two fights, rule 14), crates and a trough to cross to
    bx(-22, -18, 0, 2.2, -19, -17, '#7a5a3a', 'prop');
    bx(-26, -25, 0, 1, -26, -25, T.crate, 'cover'); bx(-16.5, -15.5, 0, 1, -13.5, -12.5, T.crate, 'cover');
    bx(-25, -22, 0, 0.95, -12, -11.4, T.trough, 'cover'); bx(-20, -19, 0, 1, -24, -23, T.crate, 'cover');
    bx(-16, -15, 0, 0.9, -10.6, -9.6, KEG, 'keg');                                                                      // a keg at the cut-through
  }
  lane(-1); lane(+1);

  // The court: Outlaws' spawn. A 2.6 m stockade with three gates (west, mid, east): nobody sees out of it down a lane (rule 17)
  box(-14, -2, 0, 2.6, -22.6, -22, T.fence, 'prop'); box(2, 14, 0, 2.6, -22.6, -22, T.fence, 'prop');
  // The west gate is at the north end of its fence, the east gate at the south end, and a hay barn stands in the middle: no line runs from lane to lane through the court
  box(-14.6, -14, 0, 2.6, -27, -22, T.fence, 'prop'); box(14, 14.6, 0, 2.6, -30, -25, T.fence, 'prop'); box(14, 14.6, 0, 2.6, -23, -22, T.fence, 'prop');
  box(-2.5, 2.5, 0, 2.6, -29.5, -25, T.solid, 'building');
  box(-12, -10.5, 0, 1, -24.5, -23.5, T.crate, 'cover'); box(10.5, 12, 0, 1, -29, -28.2, T.crate, 'cover');
  box(-14, -11, 0, 1, -28.5, -28.1, T.fence, 'prop'); box(11, 14, 0, 1, -29.9, -29.5, T.fence, 'prop');   // hitching rails behind the horses (planks: bullets go through)

  // The mid lane: a stagecoach and crates, ending at the Crossing
  box(-5, -1, 0, 2.2, -16, -14.2, '#7a5a3a', 'prop'); box(2, 6, 0, 2.2, -12.5, -10.7, '#7a5a3a', 'prop');
  box(-7, -6, 0, 1, -19, -18, T.crate, 'cover'); box(6, 7, 0, 1, -19, -18, T.crate, 'cover'); box(-0.5, 0.5, 0, 0.95, -20.5, -19.5, T.barrel, 'cover');
  box(-2, 2, 0, 2.2, -11, -8.5, '#7a5a3a', 'prop');                        // the freight wagon at the mouth of the mid lane

  // ---- The Bank (Site A, indoors, x -26 to -12): the rails run through the hall; doors north (the lane), south (the Lawmen's lane), and the arch east: 8 m wide, because the shortest way for the Outlaws runs through the Crossing and a 5 m arch was a funnel (docs/gulch-v2-review.md, part 3) ----
  room(-26, -12, -8, 0, { n: [[-20, -18]], s: [[-26, -12]], w: [[-7, -1]], e: [[-4, 0]] });          // the north half of the hall; the south half is its mirror
  box(-25, -21, 0, 3.5, -7, -3.5, T.solid2, 'building');                                          // the vault
  box(-17, -14, 0, 0.95, -5.5, -4.5, T.trim, 'cover');                                            // the teller's counter
  box(-23.5, -22.5, 0, 1, -2.5, -1.5, T.crate, 'cover');
  // ---- The Depot (Site B, outdoors, x 12 to 26): a yard with a north gate, the water tower, a loading dock and a boxcar on a siding ----
  box(12, 17, 0, 2.2, -8, -7.4, T.fence, 'prop'); box(21, 26, 0, 2.2, -8, -7.4, T.fence, 'prop');   // the yard's board fence, a 4 m gate between
  box(17, 21, 0, 2.2, -4.5, -2.5, T.solid2, 'building');                                          // the pump house: full cover either side of the ring, and it stops the line gate to gate
  for (const x of [16.5, 21.5]) box(x - 0.25, x + 0.25, 0, 5, -4.25, -3.75, '#4a3320', 'prop');       // tower legs, well off the rails
  box(15.5, 22.5, 5, 8, -6, 0, T.trim, 'prop');                                                      // the tank
  box(13, 17, 0, 2.8, -6.2, -4.6, '#7a5a3a', 'prop');                                                // the boxcar on the siding
  box(22, 25, 0, 1, -7, -4.5, T.crate, 'cover');                                                     // the loading dock (a 1 m step)
  box(18, 19, 0, 0.95, -2.5, -1.5, T.trough, 'cover');
  // ---- The rock the rails leave and enter (6 m), closing both ends of the hall and the yard ----
  box(-40, -26, 0, 6, -8, 0, T.rock, 'rock'); box(26, 40, 0, 6, -8, 0, T.rock, 'rock');
  // ---- The Crossing: signal tower (landmark, lamp on top), half cover for the walk across, a keg ----
  box(-1, 1, 0, 8, -6.5, -4.5, T.trim, 'prop');
  box(-9, -6.5, 0, 1, -4, -3, T.crate, 'cover'); box(6.5, 9, 0, 1, -4, -3, T.crate, 'cover');
  box(-5, -3, 0, 0.95, -6.5, -5.8, T.trough, 'cover'); box(3, 5, 0, 0.95, -6.5, -5.8, T.trough, 'cover');
  box(-9.6, -8.6, 0, 0.9, -7, -6, KEG, 'keg');
}

// Perimeter walls (6 m)
add([-41, 0, -31], [-40, 6, 31], '#5c4033', 'wall');
add([40, 0, -31], [41, 6, 31], '#5c4033', 'wall');
add([-41, 0, -31], [41, 6, -30], '#5c4033', 'wall');
add([-41, 0, 30], [41, 6, 31], '#5c4033', 'wall');
half(-1, THEMES.north);
half(+1, THEMES.south);

// Eight spawns in each court, two rows of four
const outlaws = [], lawmen = [];
for (const z of [-27, -24]) for (const x of [-9, -3, 3, 9]) { outlaws.push([x, 0, z]); lawmen.push([x, 0, -z]); }

// Fences and hitching rails are only planks: bullets go through them.
for (const b of boxes) if (b.kind === 'prop' && b.max[1] <= 1.2 && Math.min(b.max[0] - b.min[0], b.max[2] - b.min[2]) <= 0.5) b.thin = true;

export const MAP = {
  id: 'gulch',
  name: 'Dusty Gulch',
  rules: true,
  size: { minX: -40, maxX: 40, minZ: -30, maxZ: 30 },
  // What lives in the town, for the picture and the sound: the piano in the Saloon, horses at the court gates (they neigh from there),
  // and tumbleweeds rolling along corridors that are free of walls: z, and from x to x.
  ambient: { piano: [-33, -18], horses: [[-12.5, -26], [12.5, -26], [-12.5, 26], [12.5, 26]], weeds: [{ z: -23, x0: -13, x1: 13 }, { z: 23, x0: -13, x1: 13 }],
    idleHorses: [[-6, -23, '#6e4023', Math.PI], [6, 23, '#2e1d12', 0]] },    // two more that only graze
  // Wheel ruts for the ground painting: lines of [x, z] along the lanes, left out where the rails cross.
  ruts: [[-1, 4], [1, 4], [-20.2, 8], [-18.8, 8], [18.8, 8], [20.2, 8]].flatMap(([x, edge]) => [[[x, -24], [x, -edge]], [[x, edge], [x, 24]]]),
  boxes,
  interiors,
  spawns: { outlaws, lawmen },
  overview: { pos: [0, 42, 38], yaw: 0, pitch: -0.95 },
  horses: [{ x: -12.5, z: -26, yaw: 0 }, { x: 12.5, z: -26, yaw: 0 }, { x: -12.5, z: 26, yaw: Math.PI }, { x: 12.5, z: 26, yaw: Math.PI }],   // by the court gates (E to ride)
  sites: [{ id: 'A', name: 'Bank', x: -19, z: 0, radius: 5 }, { id: 'B', name: 'Depot', x: 19, z: 0, radius: 6 }],
  duel: [[-5, -2.5], [5, -2.5]],                                                          // the two duellists' marks, in the Crossing beside the rails
  train: { z: 0, halfWidth: 1.1, height: 3, length: 44, speed: 9, span: [-26, 26], timetable: { first: 10, every: 34, lamp: 7, warn: 4 } },   // rails from rock to rock; 44 m of train at 9 m/s shuts a lane for 4.9 s (docs/gulch-v2-review.md)
  // The lamps: on the Crossing's signal tower, on the vault's east face (inside, the hall has a roof) and on top of each water tank (the Depot's yard), so that every site sees the warning
  signals: [{ x: 0, y: 8, z: -5.5 }, { x: 0, y: 8, z: 5.5 }, { x: -20.55, y: 1.6, z: -5 }, { x: -20.55, y: 1.6, z: 5 }, { x: 19, y: 8, z: -3 }, { x: 19, y: 8, z: 3 }],
  gatlings: [{ x: -11, y: 4, z: -16.5 }, { x: 11, y: 4, z: -16.5 }, { x: -11, y: 4, z: 16.5 }, { x: 11, y: 4, z: 16.5 }],   // on the blocks beside the mid lane
};
