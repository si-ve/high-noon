// What you see of yourself: a hand (or two) holding the weapon, built from shapes. Each moving part is its own
// named group, baked into one mesh, so gunanim.js can move it and a weapon still costs only a few draw calls.
// Coordinates are those of the camera: -z is forward, +x right, +y up; the origin is where the gun is balanced.
import * as THREE from 'three';
import { bakeParts, part } from './merge.js';
import { ball, bone } from './shapes.js';

const SKIN = '#d9a27a', SKIN_DARK = '#c48c66', STEEL = '#6a6e77', BLUED = '#2e3036', DARK = '#191a1e', BRASS = '#c9a227', WOOD_LIGHT = '#946033';
const paint = new THREE.MeshLambertMaterial({ vertexColors: true });
const UP = new THREE.Vector3(0, 1, 0);

const box = (w, h, d, color, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = part(new THREE.BoxGeometry(w, h, d), color, x, y, z); m.rotation.set(rx, ry, rz); return m; };
// A round bar along the view direction.
const rod = (r, length, color, x, y, z, sides = 16) => { const m = part(new THREE.CylinderGeometry(r, r, length, sides), color, x, y, z); m.rotation.x = Math.PI / 2; return m; };
// A tapered limb from one point to another.
function limb(from, to, r0, r1, color, sides = 8) {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), d = b.clone().sub(a);
  const m = part(new THREE.CylinderGeometry(r1, r0, d.length(), sides), color);
  m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(UP, d.normalize());
  return m;
}
// A joint of a finger or thumb, rounded at both ends.
const finger = (from, to, r0, r1, color) => bone(from, to, r0, r1, color, 8);
const palm = (w, h, d, x, y, z) => ball(0.5, SKIN, x, y, z, w * 1.25, h * 1.15, d * 1.15, 14, 10);
function solid(name, parts) {
  const g = new THREE.Group(); g.name = name;
  if (parts.length) g.add(new THREE.Mesh(bakeParts(parts), paint));
  return g;
}

// Forearm from the wrist to the elbow: skin at the wrist, then a rolled shirt sleeve in the team colour.
function arm(wrist, elbow, sleeve) {
  const at = f => wrist.map((v, i) => v + (elbow[i] - v) * f);
  const skin = bone(wrist, at(0.3), 0.034, 0.042, SKIN, 12);
  const cloth = bakeParts([...bone(at(0.25), at(0.33), 0.062, 0.062, '#ffffff', 14), limb(at(0.32), elbow, 0.052, 0.072, '#ffffff', 14), ball(0.056, '#ffffff', ...at(0.6), 1, 1, 1, 12, 8), limb(elbow, at(1.5), 0.072, 0.082, '#ffffff', 14)]);
  cloth.deleteAttribute('color');
  const mesh = new THREE.Mesh(cloth, sleeve); mesh.userData.sleeve = true;
  return { skin, mesh };
}
// A fist around a grip. 'y': an upright grip (pistol, stock, dynamite); 'z': a grip pointing forward (knife).
function fist(name, grip, elbow, sleeve, axis = 'y', side = 1) {
  const [x, y, z] = grip, skin = [];
  if (axis === 'y') {
    skin.push(palm(0.035, 0.105, 0.085, x + side * 0.042, y, z + 0.008));
    for (let i = 0; i < 4; i++) {                                                                                      // fingers round the front
      const h = y + 0.038 - i * 0.026;
      skin.push(...finger([x + side * 0.048, h, z - 0.028], [x - side * 0.026, h, z - 0.05], 0.0135, 0.0125, SKIN));
      skin.push(...finger([x - side * 0.026, h, z - 0.05], [x - side * 0.046, h, z - 0.012], 0.0125, 0.0108, SKIN_DARK));
    }
    skin.push(...finger([x + side * 0.042, y + 0.05, z + 0.03], [x - side * 0.008, y + 0.072, z + 0.012], 0.021, 0.017, SKIN));   // thumb over the top
    skin.push(...finger([x - side * 0.008, y + 0.072, z + 0.012], [x - side * 0.038, y + 0.066, z - 0.028], 0.017, 0.012, SKIN));
  } else {
    skin.push(palm(0.035, 0.085, 0.11, x + side * 0.044, y, z));
    for (let i = 0; i < 4; i++) {
      const d = z - 0.04 + i * 0.027;
      skin.push(...finger([x + side * 0.048, y - 0.03, d], [x - side * 0.02, y - 0.052, d], 0.0135, 0.0125, SKIN));
      skin.push(...finger([x - side * 0.02, y - 0.052, d], [x - side * 0.042, y - 0.012, d], 0.0125, 0.0108, SKIN_DARK));
    }
    skin.push(...finger([x + side * 0.03, y + 0.045, z + 0.02], [x - side * 0.034, y + 0.03, z - 0.035], 0.021, 0.014, SKIN));
  }
  const wrist = [x + side * 0.038, y - 0.04, z + 0.055], forearm = arm(wrist, elbow, sleeve);
  skin.push(...bone([x + side * 0.042, y - 0.01, z + 0.02], wrist, 0.04, 0.034, SKIN, 12), ...forearm.skin);
  const g = solid(name, skin); g.add(forearm.mesh); return g;
}
// The supporting hand under a barrel: palm below, fingers up the far side.
function cradle(name, at, elbow, sleeve) {
  const [x, y, z] = at, skin = [palm(0.085, 0.032, 0.11, x - 0.004, y - 0.05, z)];
  for (let i = 0; i < 4; i++) {
    const d = z - 0.04 + i * 0.027;
    skin.push(...finger([x + 0.03, y - 0.05, d], [x + 0.058, y - 0.012, d], 0.0135, 0.0125, SKIN), ...finger([x + 0.058, y - 0.012, d], [x + 0.05, y + 0.022, d], 0.0125, 0.0108, SKIN_DARK));
  }
  skin.push(...finger([x - 0.045, y - 0.045, z + 0.02], [x - 0.056, y + 0.012, z - 0.03], 0.021, 0.013, SKIN));
  const wrist = [x - 0.05, y - 0.07, z + 0.05], forearm = arm(wrist, elbow, sleeve);
  skin.push(...bone([x - 0.02, y - 0.055, z + 0.02], wrist, 0.039, 0.034, SKIN, 12), ...forearm.skin);
  const g = solid(name, skin); g.add(forearm.mesh); return g;
}
// The free hand that fetches ammunition: a fist with a cartridge in it.
function loader(at, elbow, sleeve, color) {
  const [x, y, z] = at, forearm = arm([x - 0.03, y - 0.045, z + 0.04], elbow, sleeve);
  const g = solid('hand-left', [palm(0.07, 0.045, 0.08, x - 0.012, y - 0.018, z + 0.012), ...finger([x + 0.012, y - 0.02, z], [x + 0.022, y + 0.012, z - 0.042], 0.015, 0.011, SKIN),
    ...finger([x - 0.03, y - 0.008, z - 0.012], [x + 0.008, y + 0.014, z - 0.04], 0.015, 0.011, SKIN), rod(0.013, 0.05, color, x + 0.018, y + 0.012, z - 0.052), ...forearm.skin]);
  g.add(forearm.mesh); g.visible = false; return g;
}

// The guns are modelled in some detail, as they fill a good part of the screen: round barrels, shaped frames and
// stocks cut from a side view, flutes, sights and screws. Steel and brass get a highlight, wood a faint sheen.
const metal = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 70, specular: '#8d8f96' });
const timber = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 22, specular: '#3a2a1c' });
const WALNUT = '#6b3f1f', GUNMETAL = '#3a3d44', BRASS_DARK = '#8f7420';
// A round bar along the view direction that may taper: rFront at the muzzle end, rRear towards the eye.
const tube = (rFront, rRear, length, color, x, y, z, sides = 24) => { const m = part(new THREE.CylinderGeometry(rRear, rFront, length, sides), color, x, y, z); m.rotation.x = Math.PI / 2; return m; };
// A pin or screw across the gun.
const pin = (r, length, color, x, y, z) => { const m = part(new THREE.CylinderGeometry(r, r, length, 12), color, x, y, z); m.rotation.z = Math.PI / 2; return m; };
// Flat faces instead of a round look (an octagonal barrel).
const faceted = m => { m.geometry = m.geometry.toNonIndexed(); m.geometry.computeVertexNormals(); return m; };
// A part cut out of a plate, drawn from the side as [z, y] corners ([cz, cy, z, y] is a curve to z, y), with rounded
// edges. `hole` is cut out of it the same way; `x` moves it off the middle.
function plate(outline, thickness, color, bevel = 0.004, hole = null, x = 0) {
  const trace = (path, list) => {
    list.forEach((c, i) => { if (!i) path.moveTo(-c[0], c[1]); else if (c.length === 2) path.lineTo(-c[0], c[1]); else path.quadraticCurveTo(-c[0], c[1], -c[2], c[3]); });
    path.closePath(); return path;
  };
  const shape = trace(new THREE.Shape(), outline);
  if (hole) shape.holes.push(trace(new THREE.Path(), hole));
  const depth = Math.max(0.0005, thickness - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 3, curveSegments: 10 });
  geo.translate(0, 0, -depth / 2);
  const m = part(geo, color, x, 0, 0); m.rotation.y = Math.PI / 2; return m;
}
const rounded = (z0, y0, z1, y1, r) => [[z0 + r, y1], [z1 - r, y1], [z1, y1, z1, y1 - r], [z1, y0 + r], [z1, y0, z1 - r, y0], [z0 + r, y0], [z0, y0, z0, y0 + r], [z0, y1 - r], [z0, y1, z0 + r, y1]];
// The bow under a trigger: half a ring hanging down, `stretch` makes it longer than deep.
function guard(radius, wire, color, y, z, stretch = 1) {
  const geo = new THREE.TorusGeometry(radius, wire, 8, 22, Math.PI); geo.rotateZ(Math.PI); geo.scale(stretch, 1, 1);
  const m = part(geo, color, 0, y, z); m.rotation.y = Math.PI / 2; return m;
}
const trigger = (z, y, x = 0) => plate([[z, y], [z + 0.012, y], [z + 0.012, y - 0.014, z + 0.004, y - 0.028], [z - 0.002, y - 0.026], [z + 0.005, y - 0.014, z, y]], 0.006, DARK, 0.001, null, x);
// A group of that name: its steel and brass in one mesh, its wood in another.
function built(name, steel, wood = []) {
  const g = new THREE.Group(); g.name = name;
  if (steel.length) g.add(new THREE.Mesh(bakeParts(steel), metal));
  if (wood.length) g.add(new THREE.Mesh(bakeParts(wood), timber));
  return g;
}

function revolver(sleeve) {
  const frame = built('frame', [
    tube(0.0145, 0.0158, 0.262, STEEL, 0, 0.042, -0.194, 28), rod(0.0092, 0.004, DARK, 0, 0.042, -0.3245, 16),                 // barrel and bore
    tube(0.0082, 0.0082, 0.16, GUNMETAL, 0, 0.015, -0.142, 16), rod(0.0105, 0.014, GUNMETAL, 0, 0.015, -0.228, 16),              // ejector rod
    box(0.006, 0.02, 0.13, GUNMETAL, 0, 0.028, -0.13),
    plate([[-0.322, 0.055], [-0.294, 0.055], [-0.29, 0.077], [-0.316, 0.067]], 0.005, BRASS, 0.001),                             // front sight
    plate([[0.098, 0.064], [0.074, 0.078], [-0.06, 0.078], [-0.067, 0.062], [-0.067, 0.0], [-0.05, -0.03], [0.045, -0.036], [0.072, -0.048], [0.1, -0.03]], 0.032, '#474b54', 0.005,
      [[-0.042, 0.068], [0.044, 0.068], [0.044, -0.024], [-0.042, -0.024]]),                                                     // frame around the cylinder
    rod(0.04, 0.008, '#474b54', 0, 0.022, 0.05, 28), box(0.008, 0.006, 0.02, DARK, 0, 0.081, 0.062),                                // recoil shield, rear sight
    guard(0.028, 0.0042, BRASS, -0.04, 0.02, 1.15), trigger(0.012, -0.036),
    pin(0.0045, 0.036, STEEL, 0, -0.012, 0.03), pin(0.0045, 0.036, STEEL, 0, -0.014, -0.034), pin(0.0035, 0.036, STEEL, 0, 0.05, 0.07),
    plate([[0.058, -0.036], [0.108, -0.024], [0.132, -0.07, 0.164, -0.152], [0.168, -0.178, 0.15, -0.19], [0.104, -0.18], [0.096, -0.12, 0.07, -0.064]], 0.03, BRASS, 0.006),   // grip frame
    pin(0.006, 0.05, BRASS_DARK, 0, -0.105, 0.122),
  ], [
    plate([[0.064, -0.044], [0.104, -0.034], [0.126, -0.074, 0.156, -0.15], [0.158, -0.17, 0.146, -0.18], [0.11, -0.172], [0.102, -0.12, 0.076, -0.068]], 0.046, WALNUT, 0.012),   // grip panels
  ]);
  const chambers = [];
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2, b = a + Math.PI / 6;
    chambers.push(box(0.017, 0.002, 0.05, '#4c5057', Math.cos(b) * 0.0436, Math.sin(b) * 0.0436, -0.014, 0, 0, b - Math.PI / 2),          // flutes
      box(0.006, 0.002, 0.008, DARK, Math.cos(a) * 0.0436, Math.sin(a) * 0.0436, 0.026, 0, 0, a - Math.PI / 2),                           // bolt notches
      rod(0.0092, 0.002, DARK, Math.cos(a) * 0.027, Math.sin(a) * 0.027, -0.0385, 14), rod(0.0098, 0.006, BRASS, Math.cos(a) * 0.027, Math.sin(a) * 0.027, 0.039, 14));
  }
  const cylinder = built('cylinder', [tube(0.044, 0.044, 0.076, STEEL, 0, 0, 0, 36), rod(0.006, 0.092, GUNMETAL, 0, 0, -0.006, 12), ...chambers]); cylinder.position.set(0, 0.022, 0.002);
  const hammer = built('hammer', [plate([[-0.007, -0.006], [0.008, -0.006], [0.014, 0.028], [0.034, 0.046], [0.03, 0.056], [0.006, 0.05], [-0.007, 0.03]], 0.012, GUNMETAL, 0.002),
    box(0.014, 0.004, 0.012, DARK, 0, 0.052, 0.026, -0.3)]); hammer.position.set(0, 0.048, 0.078);
  return [frame, cylinder, hammer, fist('hand-right', [0, -0.09, 0.112], [0.16, -0.3, 0.46], sleeve), loader([-0.06, -0.01, 0.06], [-0.3, -0.34, 0.4], sleeve, BRASS)];
}
function rifle(sleeve) {
  const body = built('frame', [
    faceted(tube(0.0165, 0.0182, 0.56, BLUED, 0, 0.04, -0.41, 8)), rod(0.0085, 0.004, DARK, 0, 0.04, -0.6885, 12),              // octagonal barrel
    tube(0.0125, 0.0125, 0.5, GUNMETAL, 0, 0.008, -0.385, 18), rod(0.0138, 0.012, BRASS, 0, 0.008, -0.632, 18),                  // magazine under it
    box(0.008, 0.03, 0.016, BLUED, 0, 0.024, -0.6), box(0.008, 0.03, 0.016, BLUED, 0, 0.024, -0.44),
    plate([[-0.682, 0.056], [-0.656, 0.056], [-0.652, 0.078], [-0.676, 0.068]], 0.005, BRASS, 0.001),                            // front sight
    plate([[-0.14, 0.058], [-0.1, 0.058], [-0.098, 0.078], [-0.106, 0.078], [-0.112, 0.066]], 0.016, DARK, 0.001),               // rear sight
    tube(0.0305, 0.0305, 0.016, BRASS, 0, 0.008, -0.4, 22),                                                                      // fore-end cap
    plate([[-0.14, 0.06], [0.05, 0.06], [0.086, 0.036], [0.086, -0.02], [0.06, -0.036], [-0.14, -0.036]], 0.056, BRASS, 0.006),  // receiver
    plate(rounded(-0.1, -0.02, 0.04, 0.042, 0.012), 0.06, '#b08f2c', 0.002),                                                     // side plates
    pin(0.005, 0.063, BRASS_DARK, 0, 0.03, -0.118), pin(0.005, 0.063, BRASS_DARK, 0, -0.016, 0.062), pin(0.004, 0.063, BRASS_DARK, 0, 0.044, 0.06),
    box(0.004, 0.016, 0.04, BRASS_DARK, 0.029, 0.0, 0.012), box(0.026, 0.004, 0.07, DARK, 0, 0.0605, -0.04),                     // loading gate, ejection port
    plate([[0.05, 0.05], [0.066, 0.05], [0.078, 0.084], [0.092, 0.09], [0.088, 0.099], [0.064, 0.09]], 0.012, GUNMETAL, 0.002),  // hammer
    trigger(0.03, -0.036),
    plate([[0.426, 0.014], [0.44, 0.014], [0.452, -0.132], [0.438, -0.136]], 0.05, BLUED, 0.004),                                // butt plate
  ], [
    tube(0.027, 0.0295, 0.25, WOOD_LIGHT, 0, 0.007, -0.27, 22),                                                                  // fore-end
    plate([[0.08, 0.036], [0.15, 0.022], [0.2, 0.01, 0.26, 0.016], [0.43, 0.012], [0.44, -0.13], [0.2, -0.064], [0.13, -0.042], [0.08, -0.036]], 0.05, WALNUT, 0.014),   // stock
  ]);
  const lever = built('lever', [plate(rounded(0, -0.062, 0.176, -0.002, 0.022), 0.014, BLUED, 0.004, rounded(0.012, -0.05, 0.164, -0.014, 0.014)), box(0.012, 0.012, 0.05, BLUED, 0, -0.004, -0.02)]);
  lever.position.set(0, -0.034, -0.05);
  return [body, lever, fist('hand-right', [0, -0.075, 0.15], [0.17, -0.3, 0.5], sleeve), cradle('hand-left', [0, 0.008, -0.29], [-0.27, -0.3, 0.12], sleeve)];
}
function shotgun(sleeve) {
  const receiver = built('frame', [
    plate([[-0.055, 0.056], [0.05, 0.056], [0.08, 0.03], [0.08, -0.02], [0.05, -0.04], [-0.055, -0.04]], 0.104, STEEL, 0.01),
    plate(rounded(-0.04, -0.016, 0.06, 0.04, 0.014), 0.109, '#878c96', 0.002),                                                   // lock plates
    pin(0.005, 0.112, GUNMETAL, 0, 0.026, -0.022), pin(0.005, 0.112, GUNMETAL, 0, -0.002, 0.044),
    box(0.012, 0.006, 0.055, BLUED, 0.004, 0.06, 0.04, 0, 0.3, 0), rod(0.008, 0.008, BLUED, 0, 0.06, 0.016, 12),                 // top lever
    guard(0.03, 0.0045, BLUED, -0.042, 0.052, 1.4), trigger(0.036, -0.04, -0.007), trigger(0.058, -0.04, 0.007),
    plate([[0.44, 0.01], [0.455, 0.01], [0.468, -0.14], [0.452, -0.138]], 0.058, DARK, 0.005),                                   // butt pad
  ], [
    plate([[0.075, 0.034], [0.15, 0.02], [0.2, 0.006, 0.26, 0.012], [0.44, 0.008], [0.452, -0.136], [0.21, -0.068], [0.13, -0.046], [0.075, -0.04]], 0.058, WALNUT, 0.016),
  ]);
  const cock = x => [plate([[-0.006, -0.006], [0.006, -0.006], [0.01, 0.02], [0.026, 0.034], [0.022, 0.043], [0.002, 0.036], [-0.006, 0.02]], 0.012, GUNMETAL, 0.002, null, x)];
  const hammer = built('hammer', [...cock(-0.034), ...cock(0.034)]); hammer.position.set(0, 0.05, 0.06);
  // Everything in front of the hinge tips down together when the gun is broken open.
  const grip = tube(0.03, 0.034, 0.2, WOOD_LIGHT, 0, 0.0, -0.19, 22); grip.scale.x = 1.65;
  const barrels = built('barrels', [
    tube(0.0265, 0.03, 0.5, BLUED, -0.03, 0.038, -0.25, 28), tube(0.0265, 0.03, 0.5, BLUED, 0.03, 0.038, -0.25, 28),
    rod(0.021, 0.004, DARK, -0.03, 0.038, -0.5005, 18), rod(0.021, 0.004, DARK, 0.03, 0.038, -0.5005, 18),
    box(0.012, 0.008, 0.49, DARK, 0, 0.066, -0.25), box(0.012, 0.012, 0.49, GUNMETAL, 0, 0.018, -0.25),                          // ribs
    part(new THREE.SphereGeometry(0.0055, 12, 8), BRASS, 0, 0.074, -0.49),                                                      // bead
    box(0.03, 0.008, 0.07, STEEL, 0, -0.034, -0.17), tube(0.031, 0.031, 0.012, STEEL, -0.03, 0.038, -0.006, 28), tube(0.031, 0.031, 0.012, STEEL, 0.03, 0.038, -0.006, 28),
  ], [grip]);
  const shells = solid('shells', [rod(0.022, 0.065, '#b3262a', -0.03, 0.038, 0.02), rod(0.022, 0.065, '#b3262a', 0.03, 0.038, 0.02), rod(0.023, 0.016, BRASS, -0.03, 0.038, 0.052), rod(0.023, 0.016, BRASS, 0.03, 0.038, 0.052)]);
  shells.visible = false; barrels.add(shells); barrels.position.set(0, -0.004, -0.052);
  return [receiver, hammer, barrels, fist('hand-right', [0, -0.078, 0.155], [0.17, -0.3, 0.5], sleeve), cradle('hand-left', [0, -0.002, -0.25], [-0.27, -0.3, 0.14], sleeve)];
}
function knife(sleeve) {
  // Bowie blade: straight spine, clipped point, curved belly. Drawn in (forward, up) and turned to face down -z.
  const s = new THREE.Shape();
  s.moveTo(0, -0.028); s.lineTo(0.2, -0.032); s.quadraticCurveTo(0.33, -0.026, 0.37, 0.022); s.quadraticCurveTo(0.31, 0.012, 0.25, 0.03); s.lineTo(0, 0.03); s.closePath();
  const flat = part(new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false }), '#d7dde2', 0.006, 0.022, 0.03); flat.rotation.y = Math.PI / 2;
  const blade = solid('blade', [flat, box(0.014, 0.007, 0.21, '#8d949c', 0, 0.041, -0.09), box(0.04, 0.1, 0.022, BRASS, 0, 0.022, 0.04),
    rod(0.022, 0.15, '#4a3320', 0, 0.012, 0.126), rod(0.025, 0.012, DARK, 0, 0.012, 0.09), rod(0.025, 0.012, DARK, 0, 0.012, 0.155), rod(0.028, 0.028, BRASS, 0, 0.012, 0.215)]);
  return [blade, fist('hand-right', [0, 0.008, 0.125], [0.18, -0.26, 0.46], sleeve, 'z')];
}
function dynamite(sleeve) {
  const stick = (x, z) => [part(new THREE.CylinderGeometry(0.028, 0.028, 0.25, 12), '#c0262a', x, 0.04, z), part(new THREE.CylinderGeometry(0.029, 0.029, 0.012, 12), '#e8d9b5', x, 0.171, z)];
  const sticks = solid('frame', [...stick(-0.026, 0), ...stick(0.026, 0), ...stick(0, -0.042),
    box(0.116, 0.03, 0.098, '#2a1a0e', 0, 0.085, -0.014), box(0.116, 0.022, 0.098, '#2a1a0e', 0, -0.05, -0.014)]);
  const curve = new THREE.CatmullRomCurve3([[0, 0.175, -0.02], [-0.015, 0.215, -0.02], [-0.055, 0.225, -0.005], [-0.075, 0.2, 0.01]].map(p => new THREE.Vector3(...p)));
  const fuse = solid('fuse', [part(new THREE.TubeGeometry(curve, 10, 0.006, 5), '#2b2b2b')]);
  const spark = new THREE.Group(); spark.name = 'spark'; spark.position.set(-0.075, 0.2, 0.01);
  spark.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.018), new THREE.MeshBasicMaterial({ color: '#ffe36b' })), new THREE.Mesh(new THREE.OctahedronGeometry(0.012), new THREE.MeshBasicMaterial({ color: '#ff7a1a' })));
  spark.children[1].rotation.set(0.8, 0.8, 0);
  return [sticks, fuse, spark, fist('hand-right', [0, -0.005, 0.006], [0.18, -0.3, 0.38], sleeve)];
}
function bottle(sleeve) {
  const tube = (top, bottom, h, color, y) => part(new THREE.CylinderGeometry(top, bottom, h, 14), color, 0, y, 0);
  const glass = solid('frame', [tube(0.045, 0.045, 0.18, '#b5651d', 0.03), tube(0.017, 0.045, 0.045, '#b5651d', 0.142), tube(0.017, 0.017, 0.05, '#d99a4e', 0.188),
    tube(0.02, 0.02, 0.022, '#c9a227', 0.222), tube(0.0465, 0.0465, 0.075, '#f3e3c3', 0.02), tube(0.047, 0.047, 0.012, '#8a2a1a', 0.035)]);
  return [glass, fist('hand-right', [0, -0.015, 0.03], [0.16, -0.3, 0.4], sleeve)];
}

// ---- the newer guns: most are one of the above, made heavier, shorter or longer ----
// A heavier, longer revolver with a bigger cylinder.
function walker(sleeve) {
  const parts = revolver(sleeve), [frame, cylinder] = parts;
  frame.add(...built('heavy', [tube(0.0195, 0.021, 0.3, GUNMETAL, 0, 0.042, -0.262, 8), rod(0.011, 0.004, DARK, 0, 0.042, -0.4125, 12),
    plate([[-0.408, 0.062], [-0.38, 0.062], [-0.376, 0.086], [-0.402, 0.076]], 0.006, BRASS, 0.001)]).children);
  cylinder.scale.set(1.18, 1.18, 1.1);
  return parts;
}
// A revolver in each hand: the second one is the first, moved across and held the other way round.
function colts(sleeve) {
  const [frame, cylinder, hammer, right] = revolver(sleeve);
  const first = new THREE.Group(); first.name = 'first'; first.add(frame, cylinder, hammer, right);          // each gun kicks on its own
  const second = new THREE.Group(); second.name = 'second'; second.position.x = -0.46;
  second.add(frame.clone(), cylinder.clone(), hammer.clone(), fist('hand-second', [0, -0.09, 0.112], [-0.16, -0.3, 0.46], sleeve, 'y', -1));
  second.children[1].name = 'cylinder-second';
  return [first, second];
}
function sawedoff(sleeve) {
  const receiver = built('frame', [
    plate([[-0.055, 0.056], [0.05, 0.056], [0.08, 0.03], [0.08, -0.02], [0.05, -0.04], [-0.055, -0.04]], 0.104, STEEL, 0.01),
    pin(0.005, 0.112, GUNMETAL, 0, 0.026, -0.022), guard(0.03, 0.0045, BLUED, -0.042, 0.052, 1.4), trigger(0.036, -0.04, -0.007), trigger(0.058, -0.04, 0.007),
  ], [
    plate([[0.072, 0.03], [0.11, 0.012], [0.16, -0.05, 0.19, -0.13], [0.17, -0.165], [0.12, -0.16], [0.11, -0.09, 0.07, -0.042]], 0.056, WALNUT, 0.016),   // a pistol grip, no stock
  ]);
  const hammer = built('hammer', [-0.034, 0.034].map(x => plate([[-0.006, -0.006], [0.006, -0.006], [0.01, 0.02], [0.026, 0.034], [0.022, 0.043], [0.002, 0.036], [-0.006, 0.02]], 0.012, GUNMETAL, 0.002, null, x))); hammer.position.set(0, 0.05, 0.06);
  const barrels = built('barrels', [
    tube(0.029, 0.031, 0.24, BLUED, -0.031, 0.038, -0.12, 28), tube(0.029, 0.031, 0.24, BLUED, 0.031, 0.038, -0.12, 28),
    rod(0.023, 0.004, DARK, -0.031, 0.038, -0.2405, 18), rod(0.023, 0.004, DARK, 0.031, 0.038, -0.2405, 18), box(0.012, 0.008, 0.23, DARK, 0, 0.067, -0.12),
  ], [tube(0.034, 0.036, 0.11, WOOD_LIGHT, 0, 0.004, -0.11, 18)]);
  const shells = solid('shells', [rod(0.022, 0.065, '#b3262a', -0.031, 0.038, 0.02), rod(0.022, 0.065, '#b3262a', 0.031, 0.038, 0.02)]);
  shells.visible = false; barrels.add(shells); barrels.position.set(0, -0.004, -0.052);
  return [receiver, hammer, barrels, fist('hand-right', [0, -0.09, 0.13], [0.17, -0.3, 0.46], sleeve)];
}
// Short, for the saddle, with the ring it hangs by.
function carbine(sleeve) {
  const [body, lever, right, left] = rifle(sleeve);
  body.scale.z = 0.82;
  body.add(part(new THREE.TorusGeometry(0.022, 0.004, 8, 18), BRASS, -0.032, -0.012, 0.02));
  return [body, lever, right, left];
}
// The magazine of the Evans runs through a fat stock and fore-end.
function evans(sleeve) {
  const parts = rifle(sleeve), [body] = parts;
  body.add(...built('drum', [tube(0.028, 0.028, 0.36, BRASS, 0, 0.002, -0.33, 18), rod(0.031, 0.02, BRASS_DARK, 0, 0.002, -0.5, 18)],
    [tube(0.036, 0.042, 0.26, WALNUT, 0, -0.05, 0.3, 18)]).children);
  return parts;
}
// Long and heavy, with a brass scope along the top.
function buffalo(sleeve) {
  const parts = rifle(sleeve), [body] = parts;
  body.add(...built('heavy', [faceted(tube(0.023, 0.025, 0.74, GUNMETAL, 0, 0.04, -0.5, 8)), rod(0.011, 0.004, DARK, 0, 0.04, -0.872, 12),
    tube(0.019, 0.016, 0.42, BRASS, 0, 0.108, -0.13, 18), rod(0.023, 0.03, BRASS_DARK, 0, 0.108, -0.33, 18), rod(0.021, 0.03, BRASS_DARK, 0, 0.108, 0.07, 18),
    box(0.012, 0.036, 0.016, DARK, 0, 0.078, -0.24), box(0.012, 0.036, 0.016, DARK, 0, 0.078, -0.02)]).children);
  return parts;
}
// The hand that draws a bow: the back of the hand towards you and three fingers hooked round the string, the arrow
// between the first and the second. Nothing like a grip. `at` is where the fingers meet the string.
function stringHand(name, at, elbow, sleeve) {
  const [x, y, z] = at, skin = [palm(0.065, 0.045, 0.085, x + 0.034, y - 0.004, z + 0.085)];
  [0.04, -0.004, -0.04].forEach(h => {         // forward from the knuckles, then the tips curl back round the string
    skin.push(...finger([x + 0.026, y + h, z + 0.05], [x + 0.016, y + h, z + 0.004], 0.0135, 0.0125, SKIN), ...finger([x + 0.016, y + h, z + 0.004], [x - 0.004, y + h - 0.006, z + 0.026], 0.0125, 0.0108, SKIN_DARK));
  });
  skin.push(...finger([x + 0.05, y + 0.03, z + 0.1], [x + 0.036, y + 0.052, z + 0.08], 0.02, 0.014, SKIN));      // the thumb folded out of the way
  const wrist = [x + 0.06, y - 0.03, z + 0.15], forearm = arm(wrist, elbow, sleeve);
  skin.push(...bone([x + 0.05, y - 0.01, z + 0.11], wrist, 0.04, 0.034, SKIN, 12), ...forearm.skin);
  const g = solid(name, skin); g.add(forearm.mesh); return g;
}
// The hand that holds a bow: closed round the handle, the knuckles in front and the thumb alongside, not on top.
function bowHand(name, at, elbow, sleeve) {
  const [x, y, z] = at, skin = [palm(0.04, 0.1, 0.09, x - 0.038, y, z + 0.01)];
  for (let i = 0; i < 4; i++) {
    const h = y + 0.036 - i * 0.026;
    skin.push(...finger([x - 0.044, h, z - 0.03], [x + 0.022, h, z - 0.044], 0.0135, 0.0125, SKIN), ...finger([x + 0.022, h, z - 0.044], [x + 0.04, h, z - 0.006], 0.0125, 0.0108, SKIN_DARK));
  }
  skin.push(...finger([x - 0.04, y + 0.04, z + 0.03], [x + 0.012, y + 0.036, z + 0.036], 0.021, 0.014, SKIN));      // the thumb across the back of the handle
  const wrist = [x - 0.05, y - 0.04, z + 0.07], forearm = arm(wrist, elbow, sleeve);
  skin.push(...bone([x - 0.04, y - 0.01, z + 0.03], wrist, 0.04, 0.034, SKIN, 12), ...forearm.skin);
  const g = solid(name, skin); g.add(forearm.mesh); return g;
}
function bow(sleeve) {
  const limbs = new THREE.CatmullRomCurve3([[0, 0.36, 0.02], [0, 0.22, -0.09], [0, 0, -0.12], [0, -0.22, -0.09], [0, -0.36, 0.02]].map(p => new THREE.Vector3(...p)));
  const frame = solid('frame', [part(new THREE.TubeGeometry(limbs, 24, 0.014, 8), WALNUT), box(0.036, 0.1, 0.03, '#2a1a0e', 0, 0, -0.12),
    box(0.003, 0.72, 0.003, '#e8d9b5', 0, 0, 0.02)]);
  const arrow = solid('arrow', [rod(0.006, 0.52, WOOD_LIGHT, 0.016, 0.02, -0.14, 8), tube(0.001, 0.016, 0.05, STEEL, 0.016, 0.02, -0.425, 8),
    box(0.002, 0.04, 0.07, '#b3262a', 0.016, 0.02, 0.085)]);
  return [frame, arrow, bowHand('hand-right', [0, 0, -0.105], [-0.2, -0.3, 0.24], sleeve), stringHand('hand-left', [0.016, 0.02, 0.1], [0.3, -0.28, 0.5], sleeve)];
}
// ---- things to throw and to set ----
function smokepot(sleeve) {
  const pot = solid('frame', [ball(0.07, '#8a5030', 0, 0.035, 0, 1, 0.95, 1, 16, 12), part(new THREE.CylinderGeometry(0.032, 0.038, 0.045, 14), '#6b3a22', 0, 0.11, 0),
    part(new THREE.CylinderGeometry(0.072, 0.072, 0.014, 16), '#3a2418', 0, 0.035, 0), box(0.006, 0.05, 0.006, '#d8cfbc', 0.008, 0.155, 0)]);
  const spark = new THREE.Group(); spark.name = 'spark'; spark.position.set(0.008, 0.19, 0);
  spark.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.016), new THREE.MeshBasicMaterial({ color: '#cfc6b4' })));
  return [pot, spark, fist('hand-right', [0, -0.02, 0.02], [0.18, -0.3, 0.38], sleeve)];
}
function firebottle(sleeve) {
  const round = (top, bottom, h, color, y) => part(new THREE.CylinderGeometry(top, bottom, h, 14), color, 0, y, 0);
  const glass = solid('frame', [round(0.042, 0.042, 0.17, '#3f6b3a', 0.03), round(0.016, 0.042, 0.045, '#3f6b3a', 0.137), round(0.016, 0.016, 0.05, '#5a8a4a', 0.182),
    round(0.043, 0.043, 0.06, '#d8cfbc', 0.02), box(0.03, 0.05, 0.02, '#c9a06a', 0.006, 0.222, 0), box(0.016, 0.06, 0.012, '#c9a06a', 0.028, 0.19, 0)]);
  const spark = new THREE.Group(); spark.name = 'spark'; spark.position.set(0.006, 0.27, 0);
  spark.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.03), new THREE.MeshBasicMaterial({ color: '#ffb02a' })), new THREE.Mesh(new THREE.OctahedronGeometry(0.018), new THREE.MeshBasicMaterial({ color: '#ffe36b' })));
  spark.children[1].position.y = 0.02;
  return [glass, spark, fist('hand-right', [0, -0.015, 0.03], [0.16, -0.3, 0.4], sleeve)];
}
function beartrap(sleeve) {
  const jaw = part(new THREE.TorusGeometry(0.1, 0.011, 8, 24), GUNMETAL, -0.06, 0.04, -0.03); jaw.rotation.x = -0.9;
  const teeth = [];
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; const t = part(new THREE.ConeGeometry(0.012, 0.04, 6), STEEL, -0.06 + Math.cos(a) * 0.1, 0.055 + Math.sin(a) * 0.062, -0.03 - Math.sin(a) * 0.078); teeth.push(t); }
  return [solid('frame', [jaw, box(0.21, 0.012, 0.03, STEEL, -0.06, 0.04, -0.03), ...teeth]), fist('hand-right', [0.045, 0.01, 0.02], [0.2, -0.3, 0.4], sleeve)];
}

const BUILD = { revolver, rifle, shotgun, knife, dynamite, bottle, walker, colts, sawedoff, carbine, evans, buffalo, bow, smokepot, firebottle, beartrap };
const MUZZLE = { revolver: [0, 0.038, -0.33], rifle: [0, 0.038, -0.69], shotgun: [0, 0.035, -0.555], knife: [0, 0, -0.3], dynamite: [0, 0.2, 0], bottle: [0, 0.2, 0],
  walker: [0, 0.038, -0.41], colts: [0, 0.038, -0.33], sawedoff: [0, 0.035, -0.295], carbine: [0, 0.038, -0.566], evans: [0, 0.038, -0.69], buffalo: [0, 0.038, -0.875], bow: [0.016, 0.02, -0.45],
  smokepot: [0, 0.2, 0], firebottle: [0, 0.27, 0], beartrap: [0, 0.1, 0] };

export function makeViewModels(sleeveColor) {
  const sleeve = new THREE.MeshLambertMaterial({ color: sleeveColor });
  const root = new THREE.Group(), models = {};
  for (const [id, build] of Object.entries(BUILD)) {
    const g = new THREE.Group(); g.name = id; g.visible = false; g.add(...build(sleeve));
    root.add(g); models[id] = g;
  }
  return { root, models, muzzle: MUZZLE, setSleeve: color => sleeve.color.set(color) };
}
