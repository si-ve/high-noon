// A photo studio for the models (npm run closeups): each on its own on a grey floor with a 25 cm grid, close up and from several sides, all pictures of
// one model on one labelled sheet. Nothing in the game loads this file.
import * as THREE from 'three';
import { HAT_NAMES, makeCowboy, mouthCigarette, walk } from './cowboy.js';
import { animateHorse, HORSE_COATS, makeHorse } from './horse.js';
import { createViewLayer } from './viewlayer.js';
import { makeViewModels } from './viewmodel.js';
import { buildGatling, buildTrain } from './frontier.js';
import { bundle, flashTexture, kegGeometry } from './props.js';
import { HORSE_SEAT } from '../../shared/constants.js';
import { WEAPONS } from '../../shared/weapons.js';

// Where the camera stands: [label, what it looks at, how wide the picture is there in metres, degrees round the model (0 = from the front, 90 = from its right), degrees up]
const HEAD = [0, 1.72, 0], RIGHT = [0.3, 1.2, -0.32], LEFT = [-0.05, 1.2, -0.45];
const VIEWS = {
  hats: [['front', HEAD, 0.8, 0, 0], ['right side', HEAD, 0.8, 90, 0], ['back', HEAD, 0.8, 180, 5], ['three-quarter', HEAD, 0.8, 35, 12], ['from below', HEAD, 0.6, 30, -35], ['from above', HEAD, 0.9, 20, 60]],
  held: [['front', [0, 1.1, -0.2], 1.7, 10, 5], ['right side', [0.1, 1.2, -0.35], 1.5, 90, 0], ['left side', [0, 1.2, -0.35], 1.5, -90, 0], ['from above', [0, 1.2, -0.4], 1.4, 0, 80], ['right hand', RIGHT, 0.45, 60, 10], ['left hand', LEFT, 0.5, -60, 10]],
  poses: [['front', [0, 1, 0], 2.3, 0, 5], ['right side', [0, 1, 0], 2.3, 90, 0], ['left side', [0, 1, 0], 2.3, -90, 0], ['three-quarter', [0, 1, 0], 2.3, 35, 15], ['back', [0, 1, 0], 2.3, 180, 5], ['feet', [0, 0.2, 0], 1, 50, 8]],
  horse: [['right side', [0, 1.1, -0.2], 3.4, 90, 0], ['front', [0, 1.1, 0], 2.6, 0, 5], ['three-quarter', [0, 1.1, 0], 3.2, 40, 15], ['back', [0, 1.1, 0], 2.6, 180, 10], ['saddle', [0, 1.3, 0.1], 1.3, 70, 15], ['head', [0, 1.7, -1.1], 1.2, 60, 5]],
};
const POSES = {
  standing: {}, walking: { moving: true }, crouched: { low: true }, 'crouched-walking': { low: true, moving: true }, reloading: { reloading: 0.5 }, smoking: { smoke: true },
};

export function createStudio(size = 520) {
  const canvas = document.createElement('canvas'), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(size, size, false); renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#8d949c');
  const sun = new THREE.DirectionalLight('#fff1d6', 2.4); sun.position.set(3, 6, -4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
  scene.add(new THREE.HemisphereLight('#e8f0ff', '#a08a70', 1.6), sun);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#a9a294' })); floor.receiveShadow = true;
  const grid = new THREE.GridHelper(40, 160, '#5a5348', '#8b8373'); grid.position.y = 0.001; scene.add(floor, grid);
  const camera = new THREE.PerspectiveCamera(12, 1, 0.05, 2000);

  function shoot([, at, wide, round, up]) {
    const far = wide / 2 / Math.tan(camera.fov / 2 * Math.PI / 180), a = round * Math.PI / 180, e = up * Math.PI / 180;
    camera.position.set(at[0] + Math.sin(a) * Math.cos(e) * far, at[1] + Math.sin(e) * far, at[2] - Math.cos(a) * Math.cos(e) * far); camera.up.set(0, 1, up > 75 ? -1 : 0); camera.lookAt(at[0], at[1], at[2]);
    floor.visible = grid.visible = camera.position.y > 0; renderer.render(scene, camera);
  }
  // Puts pictures side by side, three to a row, each with its label.
  function collect(title, shots) {
    const across = Math.min(3, shots.length), sheet = document.createElement('canvas'); sheet.width = across * size; sheet.height = Math.ceil(shots.length / across) * size;
    const g = sheet.getContext('2d'); g.font = 'bold 18px sans-serif';
    shots.forEach(([label, draw], i) => { draw(); const x = i % across * size, y = Math.floor(i / across) * size; g.drawImage(canvas, x, y, size, size); g.fillStyle = '#000b'; g.fillRect(x, y, g.measureText(`${title}: ${label}`).width + 16, 26); g.fillStyle = '#fff'; g.fillText(`${title}: ${label}`, x + 8, y + 19); g.strokeStyle = '#000'; g.strokeRect(x, y, size, size); });
    return sheet.toDataURL('image/png');
  }
  function photograph(title, model, views) {
    model.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); scene.add(model);
    const url = collect(title, views.map(v => [v[0], () => shoot(v)])); scene.remove(model); return url;
  }
  const settle = (model, state) => { for (let i = 0; i < 60; i++) walk(model, !!state.moving, 10 + i / 30, state); };
  function cowboy({ team = 'outlaws', hat = 0, weapon = 'revolver', state = /** @type {any} */ ({}) }) { const c = makeCowboy(team, hat, 1, weapon); if (state.smoke) mouthCigarette(c).visible = true; settle(c, state); return c; }

  const gunner = () => { const all = new THREE.Group(), gun = buildGatling(); gun.position.set(0, 0.95, -1.05); all.add(cowboy({ weapon: 'gatling' }), gun); return all; };      // as frontierview.js puts them
  const GUNS = Object.keys(WEAPONS), COATS = HORSE_COATS.map((_, i) => String(i));
  const firstPerson = id => {
    const layer = createViewLayer(makeViewModels('#c0392b'), flashTexture()), light = new THREE.HemisphereLight('#fff0d8', '#8a6a48', 1.9), idle = { reloading: false, rounds: 6, moving: 0, yawRate: 0, pitchRate: 0, aiming: false };
    layer.resize(1); layer.setWeapon(id); renderer.setClearColor('#8d949c');
    const show = (state, seconds, [x, y, zoom]) => () => {
      for (let t = 0; t < seconds; t += 1 / 60) layer.update(1 / 60, light);
      layer.setState({ ...idle, ...state }); for (let t = 0; t < seconds; t += 1 / 60) layer.update(1 / 60, light);
      renderer.setViewport((0.5 - x * zoom) * size, (0.5 - (1 - y) * zoom) * size, size * zoom, size * zoom); renderer.clear(); layer.draw(renderer); renderer.setViewport(0, 0, size, size);
    };
    return collect(id, [['in hand', show({}, 1, [0.5, 0.5, 1])], ['closer', show({}, 0.1, [0.65, 0.75, 2])], ['aiming', show({ aiming: true }, 1, [0.5, 0.5, 1])], ['aiming, closer', show({ aiming: true }, 0.1, [0.5, 0.75, 2])], ['half through a reload', show({ reloading: true }, 0.9, [0.5, 0.5, 1])], ['running', show({ moving: 1 }, 0.7, [0.5, 0.5, 1])]]);
  };
  /** @type {Record<string, [string[], (name: string) => string]>} */
  const SUBJECTS = {
    hats: [HAT_NAMES.map((n, i) => String(i)), n => photograph(HAT_NAMES[Number(n)], cowboy({ team: Number(n) % 2 ? 'lawmen' : 'outlaws', hat: Number(n) }), VIEWS.hats)],
    held: [GUNS, id => photograph(id, cowboy({ weapon: id }), VIEWS.held)],
    poses: [Object.keys(POSES), n => photograph(n, cowboy({ team: 'lawmen', hat: 0, weapon: 'rifle', state: POSES[n] }), VIEWS.poses)],
    first: [GUNS, firstPerson],
    horse: [[...COATS, 'rider', 'gallop'], n => {
      const horse = makeHorse(HORSE_COATS[Number(n) || 0]), all = new THREE.Group(); all.add(horse); const speed = n === 'gallop' ? 8 : 0, ridden = !COATS.includes(n);
      for (let i = 0; i < 60; i++) animateHorse(horse, { speed, ridden }, 1 / 30, 10 + i / 30);
      if (ridden) { const c = cowboy({ weapon: 'carbine', state: { riding: true, moving: speed > 0 } }); c.position.y = HORSE_SEAT + horse.userData.rig.position.y; all.add(c); }
      return photograph(`horse ${n}`, all, VIEWS.horse);
    }],
    props: [['keg', 'bundle', 'gatling', 'gunner', 'train'], n => {
      const made = n === 'keg' ? new THREE.Mesh(kegGeometry(false), new THREE.MeshLambertMaterial({ vertexColors: true })) : n === 'bundle' ? bundle() : n === 'gatling' ? buildGatling() : n === 'gunner' ? gunner() : buildTrain({ halfWidth: 1.4, height: 3.2, length: 44 });
      const model = /** @type {any} */ (made).isObject3D ? made : /** @type {any} */ (made).group ?? Object.values(made).find(v => v?.isObject3D);
      model.position.y -= new THREE.Box3().setFromObject(model).min.y;          // on the floor
      const b = new THREE.Box3().setFromObject(model), mid = b.getCenter(new THREE.Vector3()).toArray(), wide = Math.max(...b.getSize(new THREE.Vector3()).toArray()) * 1.15;
      return photograph(n, model, [['front', mid, wide, 0, 5], ['side', mid, wide, 90, 5], ['three-quarter', mid, wide, 40, 20], ['other side', mid, wide, -90, 5], ['from above', mid, wide, 0, 80], ['closer', mid, wide / 2.5, 55, 15]]);
    }],
  };
  return {
    subjects: () => Object.entries(SUBJECTS).flatMap(([kind, [names]]) => names.map(n => `${kind}:${n}`)),
    sheet(subject) { const [kind, name] = subject.split(':'); return SUBJECTS[kind][1](name); },
  };
}
