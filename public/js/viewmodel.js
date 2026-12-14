// What you see of yourself: a hand (or two) holding the weapon, built from shapes. Each moving part is its own
// named group, baked into one mesh, so gunanim.js can move it and a weapon still costs only a few draw calls.
// Coordinates are those of the camera: -z is forward, +x right, +y up; the origin is where the gun is balanced.
import * as THREE from 'three';
import { bakeParts, part } from './merge.js';
import { ball, bone } from './shapes.js';

const SKIN = '#d9a27a', SKIN_DARK = '#c48c66', STEEL = '#6a6e77', BLUED = '#2e3036', DARK = '#191a1e', BRASS = '#c9a227', WOOD = '#7a4a25', WOOD_LIGHT = '#946033';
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

function revolver(sleeve) {
  const frame = solid('frame', [
    rod(0.022, 0.27, STEEL, 0, 0.038, -0.19), rod(0.011, 0.19, BLUED, 0, 0.008, -0.15), box(0.012, 0.022, 0.018, BRASS, 0, 0.068, -0.31),
    box(0.03, 0.014, 0.14, BLUED, 0, 0.066, 0.0), box(0.034, 0.03, 0.13, BLUED, 0, -0.022, 0.0), box(0.046, 0.085, 0.04, STEEL, 0, 0.022, 0.066),
    box(0.01, 0.008, 0.08, BRASS, 0, -0.066, 0.045), box(0.01, 0.04, 0.008, BRASS, 0, -0.048, 0.006), box(0.008, 0.03, 0.008, DARK, 0, -0.045, 0.048, 0.35),
    ...bone([0, -0.03, 0.094], [0, -0.155, 0.138], 0.028, 0.032, WOOD, 14), box(0.052, 0.022, 0.078, BRASS, 0, -0.165, 0.14, -0.34), rod(0.008, 0.05, BRASS, 0, -0.07, 0.108),
  ]);
  const chambers = [];
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    chambers.push(rod(0.008, 0.078, DARK, Math.cos(a + 0.52) * 0.04, Math.sin(a + 0.52) * 0.04, 0, 6), rod(0.0095, 0.006, BRASS, Math.cos(a) * 0.027, Math.sin(a) * 0.027, 0.039, 8));
  }
  const cylinder = solid('cylinder', [rod(0.044, 0.076, STEEL, 0, 0, 0, 18), ...chambers]); cylinder.position.set(0, 0.022, 0.002);
  const hammer = solid('hammer', [box(0.014, 0.05, 0.022, BLUED, 0, 0.02, 0.004), box(0.018, 0.012, 0.028, DARK, 0, 0.046, 0.014)]); hammer.position.set(0, 0.048, 0.078);
  return [frame, cylinder, hammer, fist('hand-right', [0, -0.09, 0.112], [0.16, -0.3, 0.46], sleeve), loader([-0.06, -0.01, 0.06], [-0.3, -0.34, 0.4], sleeve, BRASS)];
}
function rifle(sleeve) {
  const body = solid('frame', [
    rod(0.017, 0.56, BLUED, 0, 0.038, -0.41), rod(0.014, 0.5, DARK, 0, 0.004, -0.38), box(0.05, 0.05, 0.25, WOOD_LIGHT, 0, 0.008, -0.27), rod(0.02, 0.02, BRASS, 0, 0.02, -0.4),
    box(0.056, 0.092, 0.2, BRASS, 0, 0.012, -0.03), box(0.058, 0.03, 0.08, '#a88a34', 0, 0.036, -0.03), box(0.01, 0.022, 0.012, DARK, 0, 0.066, -0.66), box(0.034, 0.018, 0.03, DARK, 0, 0.064, -0.12),
    box(0.048, 0.062, 0.14, WOOD, 0, -0.012, 0.13, -0.22), box(0.056, 0.11, 0.24, WOOD, 0, -0.052, 0.3, -0.16), box(0.06, 0.125, 0.025, BLUED, 0, -0.072, 0.425, -0.16),
    box(0.012, 0.035, 0.02, DARK, 0, 0.07, 0.068, -0.5), box(0.008, 0.028, 0.008, DARK, 0, -0.048, 0.035, 0.3),
  ]);
  const lever = solid('lever', [box(0.014, 0.012, 0.16, BLUED, 0, -0.052, 0.08), box(0.014, 0.06, 0.012, BLUED, 0, -0.024, 0.162), box(0.014, 0.05, 0.012, BLUED, 0, -0.028, 0.006), box(0.012, 0.012, 0.09, BLUED, 0, -0.004, 0.19, 0.2)]);
  lever.position.set(0, -0.034, -0.05);
  return [body, lever, fist('hand-right', [0, -0.075, 0.15], [0.17, -0.3, 0.5], sleeve), cradle('hand-left', [0, 0.008, -0.29], [-0.27, -0.3, 0.12], sleeve)];
}
function shotgun(sleeve) {
  const receiver = solid('frame', [
    box(0.105, 0.092, 0.13, STEEL, 0, 0.008, 0.012), box(0.108, 0.02, 0.09, '#878c96', 0, 0.02, 0.012),
    box(0.05, 0.064, 0.14, WOOD, 0, -0.012, 0.14, -0.22), box(0.062, 0.115, 0.24, WOOD, 0, -0.056, 0.31, -0.16), box(0.066, 0.13, 0.025, DARK, 0, -0.076, 0.435, -0.16),
    box(0.01, 0.008, 0.11, BLUED, 0, -0.07, 0.05), box(0.008, 0.03, 0.008, DARK, 0, -0.052, 0.035, 0.3), box(0.008, 0.03, 0.008, DARK, 0, -0.052, 0.062, 0.3),
  ]);
  const hammer = solid('hammer', [box(0.014, 0.042, 0.016, BLUED, -0.032, 0.016, 0, -0.35), box(0.014, 0.042, 0.016, BLUED, 0.032, 0.016, 0, -0.35)]); hammer.position.set(0, 0.05, 0.06);
  // Everything in front of the hinge tips down together when the gun is broken open.
  const barrels = solid('barrels', [
    rod(0.029, 0.5, BLUED, -0.03, 0.038, -0.25, 12), rod(0.029, 0.5, BLUED, 0.03, 0.038, -0.25, 12), box(0.012, 0.01, 0.48, DARK, 0, 0.066, -0.25),
    rod(0.02, 0.006, DARK, -0.03, 0.038, -0.502, 10), rod(0.02, 0.006, DARK, 0.03, 0.038, -0.502, 10), box(0.012, 0.014, 0.012, BRASS, 0, 0.076, -0.49),
    box(0.1, 0.044, 0.2, WOOD_LIGHT, 0, -0.002, -0.19), box(0.104, 0.012, 0.05, BRASS, 0, -0.012, -0.29),
  ]);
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

const BUILD = { revolver, rifle, shotgun, knife, dynamite, bottle };
const MUZZLE = { revolver: [0, 0.038, -0.33], rifle: [0, 0.038, -0.69], shotgun: [0, 0.035, -0.555], knife: [0, 0, -0.3], dynamite: [0, 0.2, 0], bottle: [0, 0.2, 0] };

export function makeViewModels(sleeveColor) {
  const sleeve = new THREE.MeshLambertMaterial({ color: sleeveColor });
  const root = new THREE.Group(), models = {};
  for (const [id, build] of Object.entries(BUILD)) {
    const g = new THREE.Group(); g.name = id; g.visible = false; g.add(...build(sleeve));
    root.add(g); models[id] = g;
  }
  return { root, models, muzzle: MUZZLE, setSleeve: color => sleeve.color.set(color) };
}
