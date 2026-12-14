// "Dusty Gulch" – a symmetric western town built from boxes.
// West half is authored once and mirrored across x=0 with a different colour theme (saloon <-> bank).
const boxes = [];
const interiors = [];                 // rooms of the enterable buildings (the renderer lights them up)
const add = (min, max, color, kind) => boxes.push({ min, max, color, kind });

const THEMES = {
  west: { wall: '#8a5a33', trim: '#6b4423', roof: '#4a3320', solid: '#a8452f', solid2: '#d9cfba', crate: '#a07a45', barrel: '#6e4a2a', fence: '#c8a165', trough: '#5c4a38' },
  east: { wall: '#9a9488', trim: '#6f6a60', roof: '#3d3a36', solid: '#c9b27c', solid2: '#7c8a97', crate: '#b08a50', barrel: '#5a5a5a', fence: '#d9cfba', trough: '#555b61' },
};

function half(sign, T) {
  const X = (a, b) => (sign < 0 ? [a, b] : [-b, -a]);        // x-range authored for the west side, mirrored for east
  const box = (x0, x1, y0, y1, z0, z1, color, kind) => { const [a, b] = X(x0, x1); add([a, y0, z0], [b, y1, z1], color, kind); };

  // Hollow building with door gaps. doors: [{wall:'N'|'S', a, b}] (x-range of the 2 m gap)
  function hollow(x0, x1, z0, z1, doors) {
    const H = 3.5, t = 1;
    const wallRuns = (wall, zA, zB) => {
      const gaps = doors.filter(d => d.wall === wall).sort((p, q) => p.a - q.a);
      let cur = x0;
      for (const g of gaps) { if (g.a > cur) box(cur, g.a, 0, H, zA, zB, T.wall, 'building'); cur = g.b; }
      if (cur < x1) box(cur, x1, 0, H, zA, zB, T.wall, 'building');
    };
    wallRuns('N', z0, z0 + t);                              // z0 side
    wallRuns('S', z1 - t, z1);                              // z1 side
    box(x0, x0 + t, 0, H, z0 + t, z1 - t, T.trim, 'building');
    box(x1 - t, x1, 0, H, z0 + t, z1 - t, T.trim, 'building');
    box(x0, x1, H, H + 0.5, z0, z1, T.roof, 'roof');
    const [a, b] = X(x0 + t, x1 - t);
    interiors.push({ min: [a, 0, z0 + t], max: [b, H, z1 - t] });
  }

  // North row (z -24..-10): hollow saloon/bank with doors to the street (z=-10 side) and the back alley
  hollow(-26, -14, -24, -10, [{ wall: 'S', a: -21, b: -19 }, { wall: 'N', a: -21, b: -19 }]);
  box(-24, -17, 0, 1, -20, -19, T.trim, 'cover');          // bar counter
  box(-25, -24, 0, 1, -16, -15, T.crate, 'cover');
  box(-10, -3, 0, 4, -22, -10, T.solid, 'building');       // general store
  // South row (z 10..24): hollow church/vault + solid stables
  hollow(-26, -14, 10, 24, [{ wall: 'N', a: -21, b: -19 }, { wall: 'S', a: -21, b: -19 }]);
  box(-24, -23, 0, 1, 14, 15, T.crate, 'cover'); box(-17, -16, 0, 1, 18, 19, T.crate, 'cover');
  box(-10, -3, 0, 4, 10, 20, T.solid2, 'building');        // stables

  // Street cover
  box(-14, -13, 0, 1, -4, -3, T.crate, 'cover'); box(-14, -13, 0, 1, 3, 4, T.crate, 'cover');
  box(-13, -12, 0, 1, -4, -3, T.crate, 'cover');
  box(-9, -8, 0, 0.9, -1, 0, '#8a2a1a', 'keg'); box(-9, -8, 0, 0.9, 1, 2, T.barrel, 'cover');
  box(-8, -5, 0, 0.9, -8, -7, T.trough, 'cover'); box(-8, -5, 0, 0.9, 7, 8, T.trough, 'cover');
  box(-6, -5, 0, 1, 3, 4, T.crate, 'cover'); box(-6, -5, 0, 1, -4, -3, T.crate, 'cover');
  // Alley cover
  // (the north alley keeps its cover against the houses: the train runs along its far side)
  box(-8, -7, 0, 0.9, 26, 27, '#8a2a1a', 'keg');
  box(-2, -1, 0, 1, -25, -24, T.crate, 'cover'); box(-2, -1, 0, 1, 27, 28, T.crate, 'cover');
  box(-13, -12, 0, 0.9, -25, -24, '#8a2a1a', 'keg'); box(-13, -12, 0, 1, 26, 27, T.crate, 'cover');
  // Crate steps behind the north house, up to the roof with the Gatling gun
  for (const [x, h] of [[-9.6, 1], [-8.4, 2], [-7.2, 3]]) box(x, x + 1.2, 0, h, -23.2, -22, T.crate, 'cover');
  // Spawn-side fences and corral
  box(-38, -29, 0, 1, -14, -13.8, T.fence, 'prop'); box(-38, -29, 0, 1, 13.8, 14, T.fence, 'prop');
  box(-30, -29.8, 0, 1, -20, -14, T.fence, 'prop'); box(-30, -29.8, 0, 1, 14, 20, T.fence, 'prop');
  box(-36, -35, 0, 1, -10, -9, T.crate, 'cover'); box(-36, -35, 0, 1, 9, 10, T.crate, 'cover');
  box(-27, -26.5, 0, 1, -4, 4, T.fence, 'prop');            // hitching rail near the street mouth (gaps remain)
}

// Perimeter walls (6 m)
add([-41, 0, -31], [-40, 6, 31], '#5c4033', 'wall');
add([40, 0, -31], [41, 6, 31], '#5c4033', 'wall');
add([-41, 0, -31], [41, 6, -30], '#5c4033', 'wall');
add([-41, 0, 30], [41, 6, 31], '#5c4033', 'wall');
half(-1, THEMES.west);
half(+1, THEMES.east);
// Centre: wagon blocker and water tower
add([-3, 0, -1.5], [3, 2.2, 1.5], '#7a5a3a', 'prop');
add([-3, 2.2, -1.5], [3, 3.2, 1.5], '#d9cfba', 'prop');   // wagon canopy (floating above head height)
for (const sx of [-1, 1]) for (const sz of [-1, 1]) add([sx * 2.5 - 0.25, 0, sz * 4 - 0.25], [sx * 2.5 + 0.25, 5, sz * 4 + 0.25], '#4a3320', 'prop');
add([-3, 5, -6], [3, 8, 6], '#6b4423', 'prop');

const outlaws = [], lawmen = [];
for (const x of [-34, -31]) for (const z of [-6, -2, 2, 6]) { outlaws.push([x, 0, z]); lawmen.push([-x, 0, z]); }

// Fences and hitching rails are only planks: bullets go through them.
for (const b of boxes) if (b.kind === 'prop' && b.max[1] <= 1.2 && Math.min(b.max[0] - b.min[0], b.max[2] - b.min[2]) <= 0.5) b.thin = true;

export const MAP = {
  id: 'gulch',
  name: 'Dusty Gulch',
  size: { minX: -40, maxX: 40, minZ: -30, maxZ: 30 },
  boxes,
  interiors,
  spawns: { outlaws, lawmen },
  overview: { pos: [0, 42, 38], yaw: 0, pitch: -0.95 },
  horses: [{ x: -28, z: -9, yaw: -Math.PI / 2 }, { x: -28, z: 9, yaw: -Math.PI / 2 }, { x: 28, z: -9, yaw: Math.PI / 2 }, { x: 28, z: 9, yaw: Math.PI / 2 }],   // saddled and waiting near both camps (E to ride)
  site: { x: 0, z: 0, radius: 7 },   // where the dynamite bundle can be planted (under the water tower)
  duel: [[-23, -5.5], [-11, -5.5]],                                  // the two duellists' marks
  train: { z: -27.5, halfWidth: 1.1, height: 3, length: 16 },       // rails through the north back alley
  gatlings: [{ x: -6.5, y: 4, z: -11 }, { x: 6.5, y: 4, z: -11 }],   // on the roofs of the two north houses
};
