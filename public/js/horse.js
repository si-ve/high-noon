// A horse to ride, modelled from rounded parts: body, four jointed-looking legs and a tail that move. Gallops with its rider, stretches in a jump, swishes its tail at rest.
import * as THREE from 'three';
import { bakeParts, part } from './merge.js';

export const HORSE_COATS = ['#7a4a2a', '#2e1d12', '#b08a5c', '#d8d2c4'];
const DARK = '#1c120a', LEATHER = '#4a2a16', STRAP = '#2a160a', HIP = 0.86;
const UP = new THREE.Vector3(0, 1, 0);
let coarse = false;                                         // while building the far-away version: fewer segments per part
// Rounded shapes instead of boxes: an ellipsoid, and a tapered limb between two points (round the x axis it can be flattened).
function ell(rx, ry, rz, color, x, y, z, tilt = 0) {
  const m = part(new THREE.SphereGeometry(1, coarse ? 7 : 14, coarse ? 5 : 10), color, x, y, z); m.scale.set(rx, ry, rz); m.rotation.x = tilt; return m;
}
function limb(from, to, r0, r1, color, flat = 1) {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), d = b.clone().sub(a);
  const m = part(new THREE.CylinderGeometry(r1, r0, d.length(), coarse ? 5 : 10), color, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  m.quaternion.setFromUnitVectors(UP, d.normalize()); m.scale.x = flat; return m;
}
const ball = (r, color, x, y, z) => ell(r, r, r, color, x, y, z);
// A band round the barrel (axis along the horse); `arc` leaves it open underneath, as a blanket.
function band(rx, ry, length, color, y, z, arc = Math.PI * 2) {
  const m = part(new THREE.CylinderGeometry(1, 1, 1, 16, 1, true, Math.PI - arc / 2, arc), color, 0, y, z);
  m.rotation.x = Math.PI / 2; m.scale.set(rx, length, ry); return m;
}
const mirrored = build => [-1, 1].flatMap(build);

export const STIRRUP = [0.3805, 1.134, -0.27];              // where a rider's boot stands (walk() in cowboy.js, HORSE_SEAT up), on either side
const REIN_Y = 1.55;                                         // where the two halves of the reins meet, on the neck

function headParts(c, blaze) {
  const mane = [];
  for (let i = 0; i < 8; i++) { const f = i / 7; mane.push(ell(0.035, 0.1, 0.085, DARK, 0, 2.17 - f * 0.6, -1.0 + f * 0.5, -0.6)); }
  return [
    limb([0, 1.36, -0.62], [0, 2.02, -1.04], 0.25, 0.14, c, 0.72),                                                             // neck
    ell(0.12, 0.15, 0.19, c, 0, 2.02, -1.1, 0.5), ell(0.115, 0.13, 0.14, c, 0, 1.92, -1.13),                                    // skull, cheeks
    limb([0, 2.0, -1.12], [0, 1.73, -1.48], 0.135, 0.085, c, 0.82),                                                            // face
    ell(0.082, 0.078, 0.095, '#3a2a1e', 0, 1.715, -1.5), ...mirrored(s => [ball(0.018, '#0b0705', s * 0.045, 1.735, -1.585)]),  // muzzle, nostrils
    ...(blaze ? [limb([0, 2.085, -1.16], [0, 1.82, -1.49], 0.045, 0.035, '#efe9dc', 1)] : []),
    ...mirrored(s => [ball(0.028, '#0b0705', s * 0.112, 2.03, -1.2), ball(0.012, '#e8e2d0', s * 0.128, 2.04, -1.212)]),         // eyes with a glint
    ...mirrored(s => { const ear = part(new THREE.ConeGeometry(0.045, 0.17, 6), c, s * 0.08, 2.23, -1.05); ear.rotation.set(-0.25, 0, -s * 0.25); return [ear]; }),
    ...mane, ell(0.05, 0.1, 0.09, DARK, 0, 2.13, -1.17, 0.7),                                                                   // mane, forelock
    ...mirrored(s => [limb([s * 0.085, 1.75, -1.44], [s * 0.12, REIN_Y, -0.6], 0.011, 0.011, STRAP),                               // reins, mouth to neck
      limb([s * 0.1, 1.8, -1.4], [s * 0.118, 2.1, -1.12], 0.011, 0.011, STRAP)]),                                               // cheek straps
    (() => { const nose = part(new THREE.TorusGeometry(0.1, 0.013, 6, 14), STRAP, 0, 1.8, -1.39); nose.rotation.x = 2.2; nose.scale.x = 0.86; return nose; })(),
    (() => { const brow = part(new THREE.TorusGeometry(0.135, 0.012, 6, 14), STRAP, 0, 2.08, -1.12); brow.rotation.x = 1.0; brow.scale.x = 0.9; return brow; })(),
  ];
}
// ridden: the stirrups are where the rider's boots are; by themselves they hang straight down.
function bodyParts(c, ridden = false) {
  const [ringX, ringY, ringZ] = ridden ? STIRRUP : [0.355, 0.97, -0.03];
  return [
    ell(0.3, 0.33, 0.62, c, 0, 1.2, 0.02), ell(0.28, 0.36, 0.34, c, 0, 1.24, -0.52), ell(0.31, 0.35, 0.36, c, 0, 1.26, 0.56),   // barrel, chest, rump
    ell(0.15, 0.13, 0.26, c, 0, 1.5, -0.42), ell(0.2, 0.2, 0.2, c, 0, 1.3, -0.74),                                              // withers, breast
    ...mirrored(s => [ell(0.13, 0.3, 0.2, c, s * 0.19, 1.1, -0.56, -0.15), ell(0.15, 0.33, 0.25, c, s * 0.19, 1.1, 0.6, 0.2)]), // shoulders, thighs
    ...mirrored(s => [limb([s * 0.12, REIN_Y, -0.6], [s * 0.05, 1.68, -0.24], 0.011, 0.011, STRAP)]),                        // reins, neck to horn: stays when the head goes down
    band(0.318, 0.348, 0.66, '#8f2a1c', 1.2, 0.06, 2.5), band(0.322, 0.352, 0.05, '#d8b04a', 1.2, 0.37, 2.5), band(0.322, 0.352, 0.05, '#d8b04a', 1.2, -0.25, 2.5),   // blanket with trim
    band(0.308, 0.338, 0.08, STRAP, 1.2, 0.0),                                                                                 // girth
    ell(0.2, 0.065, 0.27, LEATHER, 0, 1.56, 0.06), ell(0.19, 0.11, 0.055, LEATHER, 0, 1.63, 0.31, -0.3), ell(0.11, 0.09, 0.06, LEATHER, 0, 1.61, -0.2, 0.3),         // seat, cantle, pommel
    limb([0, 1.64, -0.22], [0, 1.76, -0.25], 0.03, 0.024, STRAP), ball(0.038, STRAP, 0, 1.77, -0.25),                           // horn
    ...mirrored(s => [ell(0.03, 0.2, 0.17, LEATHER, s * 0.315, 1.3, 0), limb([s * 0.322, 1.4, -0.03], [s * ringX, ringY + 0.07, ringZ], 0.016, 0.016, STRAP),
      part(new THREE.TorusGeometry(0.075, 0.012, 6, 14), '#9a9a9a', s * ringX, ringY, ringZ)]),                                     // flaps, stirrups
  ];
}
const NECK = new THREE.Vector3(0, 1.34, -0.6);              // where the neck turns on the shoulders
// Built around the hip so that rotating the mesh swings the leg. `sock` paints the lower leg white.
const hoof = (z, color = DARK) => part(new THREE.CylinderGeometry(0.052, 0.07, 0.09, 10), color, 0, -0.815, z);
function foreLeg(c, sock) {
  const low = sock ? '#efe9dc' : c;
  return [limb([0, 0.06, 0], [0, -0.4, 0.01], 0.092, 0.062, c), ball(0.064, c, 0, -0.41, 0.005), limb([0, -0.41, 0.005], [0, -0.72, 0], 0.05, 0.04, low),
    ball(0.05, low, 0, -0.725, 0), limb([0, -0.725, 0], [0, -0.79, -0.03], 0.042, 0.048, low), hoof(-0.035)];
}
function hindLeg(c, sock) {
  const low = sock ? '#efe9dc' : c;
  return [limb([0, 0.08, 0], [0, -0.28, -0.07], 0.12, 0.085, c), limb([0, -0.28, -0.07], [0, -0.47, 0.08], 0.08, 0.054, c), ball(0.058, c, 0, -0.47, 0.08),
    limb([0, -0.47, 0.08], [0, -0.73, 0.03], 0.05, 0.04, low), ball(0.05, low, 0, -0.73, 0.03), limb([0, -0.73, 0.03], [0, -0.79, 0], 0.042, 0.048, low), hoof(-0.005)];
}
const KNEE = { fore: new THREE.Vector3(0, -0.41, 0.005), hind: new THREE.Vector3(0, -0.47, 0.08) };       // knee and hock, from the hip
const tailParts = () => [limb([0, 0.02, -0.04], [0, -0.14, 0.07], 0.055, 0.05, DARK), ell(0.07, 0.28, 0.085, DARK, 0, -0.4, 0.1, 0.1), ell(0.055, 0.2, 0.065, DARK, 0, -0.68, 0.12)];

const cache = new Map();
const material = new THREE.MeshLambertMaterial({ vertexColors: true });
function geometry(key, build, low) {
  const k = low ? `${key}~far` : key;
  if (!cache.has(k)) { coarse = low; try { cache.set(k, bakeParts(build())); } finally { coarse = false; } }
  return cache.get(k);
}
function baked(key, build) {
  const mesh = new THREE.Mesh(geometry(key, build, false), material);
  mesh.userData = { shared: true, key, build };
  return mesh;
}
// Far away nobody sees the difference: the same horse from about a quarter of the triangles.
export function setHorseDetail(horse, low) {
  if (horse.userData.low === low) return;
  horse.userData.low = low;
  horse.traverse(o => { if (o.isMesh && o.userData.key) o.geometry = geometry(o.userData.key, o.userData.build, low); });
}

const HIPS = [[-0.19, -0.56], [0.19, -0.56], [-0.19, 0.6], [0.19, 0.6]];         // fore left and right, hind left and right
export function makeHorse(coat = HORSE_COATS[0]) {
  const group = new THREE.Group(), rig = new THREE.Group();
  const look = Math.max(0, HORSE_COATS.indexOf(coat)), sock = look === 0 || look === 1, blaze = look < 2;
  const legParts = i => (i < 2 ? foreLeg : hindLeg)(coat, sock && i >= 2);
  // While it stands, body and legs are one mesh (one draw call). Once it moves, the body is drawn by itself and each
  // leg has an upper and a lower part with a knee between them.
  const legged = ridden => () => [...bodyParts(coat, ridden), ...HIPS.flatMap(([x, z], i) => legParts(i).map(m => { m.position.x += x; m.position.y += HIP; m.position.z += z; return m; }))];
  // Both ways the stirrups can hang are made now, so that nobody waits for them when he mounts.
  const looks = [false, true].map(ridden => ({ stand: baked(`stand-${coat}-${ridden}`, legged(ridden)), body: baked(`body-${coat}-${ridden}`, () => bodyParts(coat, ridden)) }));
  const { stand, body } = looks[0]; body.visible = false;
  const legs = HIPS.map(([x, z], i) => {
    const kind = i < 2 ? 'fore' : 'hind', joint = KNEE[kind], split = i < 2 ? 2 : 3, socked = sock && i >= 2 ? '-sock' : '';
    const leg = new THREE.Group(), upper = baked(`${kind}-upper-${coat}${socked}`, () => legParts(i).slice(0, split));
    const lower = baked(`${kind}-lower-${coat}${socked}`, () => legParts(i).slice(split).map(m => { m.position.sub(joint); return m; }));
    lower.position.copy(joint); upper.visible = lower.visible = false;
    leg.add(upper, lower); leg.userData = { upper, lower };
    leg.position.set(x, HIP, z); return leg;
  });
  const tail = baked('tail', tailParts); tail.position.set(0, 1.44, 0.88); tail.rotation.x = 0.12;
  const cigarette = baked('cigarette', () => [limb([0.03, 1.705, -1.57], [0.075, 1.69, -1.74], 0.012, 0.012, '#f2efe6'), limb([0.03, 1.705, -1.57], [0.04, 1.702, -1.61], 0.0125, 0.0125, '#c98a3c'), ball(0.014, '#ff5a1e', 0.076, 1.69, -1.742)]);
  cigarette.visible = false;                                   // in the corner of the mouth, only while it smokes
  const neck = new THREE.Group(), head = baked(`head-${coat}`, () => headParts(coat, blaze));
  neck.position.copy(NECK); head.position.copy(NECK).negate(); cigarette.position.copy(NECK).negate(); neck.add(head, cigarette);
  rig.add(stand, body, neck, ...legs, tail);
  group.add(rig);
  group.userData = { looks: looks.map(l => ({ stand: { ...l.stand.userData }, body: { ...l.body.userData } })), ridden: false, rig, stand, body, legs, tail, cigarette, neck, phase: 0, gait: 0, air: 0 };
  return group;
}

const ease = (from, to, k) => from + (to - from) * Math.min(1, k);
// Somebody gets on or off: the stirrups go where his boots are, or hang down.
function setRidden(d, ridden) {
  if (d.ridden === ridden) return;
  d.ridden = ridden;
  for (const name of ['stand', 'body']) { const m = d[name]; m.userData = { ...d.looks[Number(ridden)][name] }; m.geometry = geometry(m.userData.key, m.userData.build, !!d.low); }
}
// speed in m/s over the ground, climb in m/s upwards, airborne while off the ground.
export const CIGARETTE_TIP = [0.078, 1.7, -1.76];           // in the horse's own space, where the smoke rises from
// duck (0..1): the rider wants to see past the head, so it goes down. graze: left to itself, it eats now and then.
export function animateHorse(horse, { speed = 0, climb = 0, airborne = false, duck = 0, graze = false, ridden = false }, dt, time) {
  const d = horse.userData, [fl, fr, hl, hr] = d.legs; setRidden(d, ridden);
  d.gait = ease(d.gait, airborne ? 0 : Math.min(1, speed / 9), dt * 8);
  d.air = ease(d.air, airborne ? 1 : 0, dt * 10);
  d.phase += dt * (3 + speed * 1.5) * (speed > 0.3 ? 1 : 0);
  const g = d.gait, a = d.air, p = d.phase, swing = 0.25 + g * 0.6;
  const run = [Math.sin(p), Math.sin(p + 0.7), Math.sin(p + Math.PI), Math.sin(p + Math.PI + 0.7)].map(s => s * swing * Math.min(1, g * 4));
  const leap = [1.0, 0.85, -0.8, -0.95];                      // forelegs reach out, hind legs trail
  const lift = [0, 0.7, Math.PI, Math.PI + 0.7].map(o => Math.max(0, Math.cos(p + o)) * Math.min(1, g * 3));   // 1 while that leg swings forward
  const tuck = [-1.5, -1.35, 0.25, 0.15];                     // in a jump: knees folded under the chest
  const bent = g > 0.03 || a > 0.03;
  d.stand.visible = !bent; d.body.visible = bent;
  [fl, fr, hl, hr].forEach((leg, i) => {
    leg.rotation.x = ease(leg.rotation.x, run[i] * (1 - a) + leap[i] * a, dt * 18);
    const u = leg.userData, fore = i < 2;
    u.upper.visible = u.lower.visible = bent;
    // The knee folds the cannon back, the hock folds it forward under the belly: the hoof clears the ground on the way forward.
    u.lower.rotation.x = bent ? ease(u.lower.rotation.x, (fore ? -1.25 : 0.95) * lift[i] * (1 - a) + tuck[i] * a, dt * 20) : 0;
  });
  const breath = Math.sin(time * 1.6) * 0.008;
  d.rig.position.y = Math.abs(Math.sin(p)) * 0.09 * g + breath;
  d.rig.rotation.x = ease(d.rig.rotation.x, Math.sin(p * 2 + 0.6) * 0.045 * g + a * Math.max(-0.22, Math.min(0.3, climb * 0.045)), dt * 12);
  const idle = Math.sin(time * 0.55 + d.tail.id) * 0.05 * (1 - g);                  // looks about a little while it waits
  const eat = graze && speed < 0.3 ? Math.max(0, Math.sin((time + horse.position.z * 0.37 + horse.position.x * 0.11) * 0.35)) ** 4 : 0;
  d.neck.rotation.x = ease(d.neck.rotation.x, Math.sin(p * 2 + 1.2) * 0.07 * g + idle + a * 0.12 - duck * 0.6 - eat * 0.95, dt * 9);
  d.tail.rotation.x = 0.12 - g * 0.85 - a * 0.6;                // it hangs down at rest and streams out behind on the move
  d.tail.rotation.z = Math.sin(time * 1.3 + d.tail.id) * 0.22 * (1 - g) + Math.sin(p) * 0.1 * g;
}
