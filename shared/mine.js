// "Devil's Mine" – an abandoned diggings: an open pit in the middle, a timbered tunnel on either side and crosscuts
// between them. Built from boxes like Dusty Gulch; the west half is authored once and mirrored across x=0.
const boxes = [];
const interiors = [];                 // the roofed tunnels (lit by the renderer)
const add = (min, max, color, kind) => boxes.push({ min, max, color, kind });

const ROCK = { west: '#7a6553', east: '#6d6a66' };          // warm and cold stone, so you know which side you are on
const TIMBER = '#5a3a20', PLANK = '#9a7648', CRATE = '#a07a45', CART = '#4a4d55', KEG = '#8a2a1a', BARREL = '#5e4a30';

function half(sign, rock) {
  const X = (a, b) => (sign < 0 ? [a, b] : [-b, -a]);
  const box = (x0, x1, y0, y1, z0, z1, color, kind) => { const [a, b] = X(x0, x1); add([a, y0, z0], [b, y1, z1], color, kind); };

  // Ledges along the outer walls, and the ribs between the tunnels and the pit (with a crosscut through each)
  for (const [z0, z1] of [[-30, -22], [22, 30]]) box(-28, -8, 0, 5, z0, z1, rock, 'rock');
  for (const [z0, z1] of [[-14, -7], [7, 14]]) { box(-28, -19, 0, 4, z0, z1, rock, 'rock'); box(-16, -8, 0, 4, z0, z1, rock, 'rock'); }
  // Timbered roofs over the tunnels, with posts at both mouths
  for (const [z0, z1] of [[-22, -14], [14, 22]]) {
    box(-25, -11, 3.2, 3.6, z0, z1, TIMBER, 'roof');
    for (const x of [-25, -11.3]) for (const z of [z0, z1 - 0.3]) box(x, x + 0.3, 0, 3.2, z, z + 0.3, TIMBER, 'prop');
    const [a, b] = X(-25, -11);
    interiors.push({ min: [a, 0, z0], max: [b, 3.2, z1] });
  }
  // Rock spurs from the ribs into the pit, so no shot goes from one end to the other
  for (const [z0, z1] of [[-7, -4.5], [4.5, 7]]) box(-10, -9, 0, 2.4, z0, z1, rock, 'rock');
  // Ore carts, crates and powder left behind
  box(-21.5, -20, 0, 1.1, -19, -18, CART, 'cover'); box(-14, -13, 0, 1, -17, -16, CRATE, 'cover');
  box(-20, -18.5, 0, 1.1, 17, 18, CART, 'cover'); box(-14, -13, 0, 1, 20, 21, CRATE, 'cover');
  box(-14, -12.5, 0, 1.1, -4, -3, CART, 'cover'); box(-14, -12.5, 0, 1.1, 3, 4, CART, 'cover');
  box(-9, -8, 0, 0.9, -1, 0, KEG, 'keg'); box(-9, -8, 0, 0.9, 1, 2, BARREL, 'cover');
  box(-18, -17, 0, 1, 2, 3, CRATE, 'cover'); box(-22, -20, 0, 1.4, -2, 0, rock, 'rock');
  box(-7, -6, 0, 1, -27, -26, CRATE, 'cover'); box(-6, -5, 0, 0.9, 26, 27, KEG, 'keg'); box(-2, -1, 0, 0.9, -25, -24, KEG, 'keg');
  // Spawn side: plank barricades (bullets go through), crates and the great boulder
  box(-30, -29.8, 0, 1, -20, -10, PLANK, 'prop'); box(-30, -29.8, 0, 1, 10, 20, PLANK, 'prop');
  box(-36, -35, 0, 1, -10, -9, CRATE, 'cover'); box(-36, -35, 0, 1, 9, 10, CRATE, 'cover');
  box(-28, -26.5, 0, 2.4, -3.5, 3.5, rock, 'rock');
}

// Perimeter walls (6 m)
add([-41, 0, -31], [-40, 6, 31], '#4a3d33', 'wall');
add([40, 0, -31], [41, 6, 31], '#4a3d33', 'wall');
add([-41, 0, -31], [41, 6, -30], '#4a3d33', 'wall');
add([-41, 0, 30], [41, 6, 31], '#4a3d33', 'wall');
half(-1, ROCK.west);
half(+1, ROCK.east);
// Centre: the old crusher under its headframe, and two rock pillars splitting the far passages
add([-3, 0, -1.5], [3, 2.2, 1.5], '#6e4a2a', 'cover');
for (const sx of [-1, 1]) for (const sz of [-1, 1]) add([sx * 2.5 - 0.25, 0, sz * 4 - 0.25], [sx * 2.5 + 0.25, 5, sz * 4 + 0.25], TIMBER, 'prop');
add([-3, 5, -4.5], [3, 5.6, 4.5], TIMBER, 'prop');
add([-4, 0, -22], [4, 4, -15], '#73645a', 'rock');
add([-4, 0, 15], [4, 4, 22], '#73645a', 'rock');

const outlaws = [], lawmen = [];
for (const x of [-34, -31]) for (const z of [-6, -2, 2, 6]) { outlaws.push([x, 0, z]); lawmen.push([-x, 0, z]); }

// Plank barricades are only planks: bullets go through them.
for (const b of boxes) if (b.kind === 'prop' && b.max[1] <= 1.2 && Math.min(b.max[0] - b.min[0], b.max[2] - b.min[2]) <= 0.5) b.thin = true;

export const MINE = {
  id: 'mine',
  name: "Devil's Mine",
  size: { minX: -40, maxX: 40, minZ: -30, maxZ: 30 },
  boxes,
  interiors,
  spawns: { outlaws, lawmen },
  overview: { pos: [0, 42, 38], yaw: 0, pitch: -0.95 },
  horses: [{ x: -33, z: -12, yaw: -Math.PI / 2 }, { x: -33, z: 12, yaw: -Math.PI / 2 }, { x: 33, z: -12, yaw: Math.PI / 2 }, { x: 33, z: 12, yaw: Math.PI / 2 }],   // saddled and waiting near both camps (E to ride)
  site: { x: 0, z: 0, radius: 7 },
  duel: [[-23, -5], [-11, -5]],
};
