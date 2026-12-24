// Draws the hands and weapon in a second pass on top of the world (so a barrel never pokes into a wall), with the
// things that come out of a gun: flame, powder smoke and empty brass. All positions here are camera positions.
import * as THREE from 'three';
import { createGunAnim } from './gunanim.js';
import { createBillboards, puff as softPuff } from './billboards.js';
import { emberGlow } from './logic.js';

const GUNS = new Set(['revolver', 'rifle', 'shotgun', 'walker', 'colts', 'sawedoff', 'carbine', 'evans', 'buffalo']);     // a flame and smoke; a bow has neither
const BUCKSHOT = new Set(['shotgun', 'sawedoff']);
const FLASH = { shotgun: 1.5, sawedoff: 1.7, rifle: 1.15, evans: 1.05, carbine: 1.05, walker: 1.25, buffalo: 1.8 };
// Where the empties leave each gun (model coordinates) and what they look like.
const PORT = { revolver: [0.05, 0.03, 0.02], rifle: [0, 0.07, -0.03], shotgun: [0, 0.07, -0.03], walker: [0.05, 0.03, 0.02], colts: [0.05, 0.03, 0.02], sawedoff: [0, 0.07, -0.03], carbine: [0, 0.07, -0.03], evans: [0, 0.07, -0.03], buffalo: [0, 0.07, -0.03] };
const BRASS = { color: '#c9a227', size: [0.007, 0.028] }, SHELL = { color: '#b3262a', size: [0.012, 0.045] };

export function createViewLayer(models, flashMap) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(65, 1, 0.02, 10);
  const hemi = new THREE.HemisphereLight('#fff0d8', '#8a6a48', 1.9), sun = new THREE.DirectionalLight('#fff4dd', 1.4);
  sun.position.set(-0.6, 1, 0.5); scene.add(hemi, sun, models.root);
  models.root.scale.setScalar(0.85);
  const anim = createGunAnim(), bits = [], flames = [];
  let id = null, side = 1, kicks = [0, 0], state = { reloading: false, rounds: 0, moving: 0, yawRate: 0, pitchRate: 0, aiming: false }, parts = {}, flash = 0, clock = 0;

  // The flame: a star facing the eye and two blades reaching forward from the muzzle.
  const flame = new THREE.Group(), glow = color => ({ map: flashMap, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false });
  const star = new THREE.Sprite(new THREE.SpriteMaterial(glow('#ffffff'))); flame.add(star);
  for (const roll of [0, Math.PI / 2]) {
    const blade = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ ...glow('#ffd27a'), side: THREE.DoubleSide }));
    blade.rotation.set(Math.PI / 2, 0, 0); blade.position.z = -0.5; const holder = new THREE.Group(); holder.add(blade); holder.rotation.z = roll; flames.push(holder); flame.add(holder);
  }
  flame.visible = false; scene.add(flame);

  const smoke = createBillboards(16); scene.add(smoke.mesh);

  // Your own cigarette, in the corner of the mouth at the bottom of the view. Its ember flares while the Dead Calm shot is ready.
  const cigarette = new THREE.Group();
  const stick = (color, length, at) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0042, length, 10), new THREE.MeshLambertMaterial({ color })); m.rotation.x = Math.PI / 2; m.position.z = at; cigarette.add(m); return m; };
  stick('#c98a4b', 0.016, 0.018); stick('#f2ede2', 0.034, -0.007);
  const ember = new THREE.Mesh(new THREE.CylinderGeometry(0.0043, 0.0043, 0.006, 10), new THREE.MeshBasicMaterial({ color: '#ff5a14' }));
  ember.rotation.x = Math.PI / 2; ember.position.z = -0.027; cigarette.add(ember);
  const emberHalo = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color: '#ff6a1a', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
  emberHalo.position.z = -0.029; cigarette.add(emberHalo);
  cigarette.position.set(0.05, -0.125, -0.26); cigarette.rotation.set(0.12, -0.5, 0); cigarette.visible = false; scene.add(cigarette);
  let cigaretteLook = 'off';
  const casingGeo = new THREE.CylinderGeometry(1, 1, 1, 8);
  const casingMats = new Map([BRASS, SHELL].map(c => [c, new THREE.MeshLambertMaterial({ color: c.color })]));
  const local = (model, point) => { models.root.updateMatrixWorld(true); return model.localToWorld(new THREE.Vector3(...point)); };
  // Twin colts: the right gun, then the left one. Everything else has one gun, which is the whole model.
  const gunNames = ['first', 'second'];
  const gun = () => (id === 'colts' ? models.models.colts.getObjectByName(gunNames[side]) : models.models[id]);
  function addBit(obj, life, velocity, update) {
    if (!obj.isPuff) scene.add(obj); bits.push({ obj, age: 0, life, v: velocity, update });
    while (bits.length > 40) remove(bits.shift());
  }
  const remove = bit => { if (!bit.obj.isPuff) scene.remove(bit.obj); };          // casings share their material

  function eject(count) {
    const model = gun(), kind = BUCKSHOT.has(id) ? SHELL : BRASS;
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(casingGeo, casingMats.get(kind)); m.scale.set(kind.size[0], kind.size[1], kind.size[0]);
      m.position.copy(local(model, PORT[id] ?? [0, 0.05, 0])); m.position.x += i * 0.03;
      addBit(m, 0.8, [0.45 + Math.random() * 0.3 + i * 0.1, 0.55 + Math.random() * 0.35, -0.1 + Math.random() * 0.2], (b, dt) => { b.v[1] -= 4.5 * dt; b.obj.rotation.x += dt * 11; b.obj.rotation.z += dt * 7; });
    }
  }

  return {
    get weapon() { return id; },
    get cigarette() { return cigaretteLook; },
    setWeapon(next) {
      if (next === id) return;
      id = next; side = 1; kicks = [0, 0];     // the first shot flips it to the right gun
      for (const [k, g] of Object.entries(models.models)) g.visible = k === id;
      const model = models.models[id];
      parts = model ? Object.fromEntries(['cylinder', 'cylinder-second', 'hammer', 'lever', 'barrels', 'shells', 'spark', 'arrow', 'string', 'string-rest', 'hand-left'].map(n => [n, model.getObjectByName(n)])) : {};
    },
    setState(next) { state = next; },
    setSleeve: color => models.setSleeve(color),
    // The painted finishes on the guns, for the pretty settings (see viewmodel.js).
    setFinish: on => models.setFinish?.(on),
    // Call once for every shot, swing or throw of the player. Gives back where the flame came out, or nothing for a bow or a blade.
    shot() {
      if (!id) return;
      anim.shot(id);
      if (!GUNS.has(id)) return;
      flash = 0.055;
      if (id === 'colts') { side = 1 - side; kicks[side] = 1; }
      const tip = local(gun(), models.muzzle[id]);
      flame.position.copy(tip); flame.visible = true;
      const size = FLASH[id] ?? 0.9;
      star.material.rotation = Math.random() * Math.PI; star.scale.setScalar(0.17 * size);
      for (const f of flames) f.children[0].scale.set(0.085 * size, 0.24 * size, 1);
      for (const f of flames) f.children[0].position.z = -0.12 * size;
      for (let i = 0; i < 4; i++) {
        const puff = softPuff([tip.x, tip.y, tip.z], '#d8cfbc', 0.4);
        puff.scale.setScalar(0.012);
        addBit(puff, 0.55 + i * 0.12, [(Math.random() - 0.5) * 0.1, 0.06 + Math.random() * 0.08, -0.12 - i * 0.07], (b, dt, f) => { b.obj.scale.setScalar(0.012 + f * 0.05 * size); b.obj.material.opacity = 0.4 * (1 - f); });
      }
      return tip;
    },
    update(dt, worldLight) {
      clock += dt;
      hemi.color.copy(worldLight.color); hemi.groundColor.copy(worldLight.groundColor);
      flash = Math.max(0, flash - dt); flame.visible = flash > 0;
      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i]; b.age += dt;
        if (b.age >= b.life) { remove(b); bits.splice(i, 1); continue; }
        b.obj.position.x += b.v[0] * dt; b.obj.position.y += b.v[1] * dt; b.obj.position.z += b.v[2] * dt;
        b.update(b, dt, b.age / b.life);
      }
      if (id === 'colts') for (const [i, name] of gunNames.entries()) {
        kicks[i] = Math.max(0, kicks[i] - dt * 7);
        const g = models.models.colts.getObjectByName(name); g.position.z = kicks[i] * 0.03; g.rotation.x = -kicks[i] * 0.1;
      }
      smoke.begin();
      for (const b of bits) if (b.obj.isPuff) smoke.push(b.obj.position.x, b.obj.position.y, b.obj.position.z, b.obj.scale.x * 1.3, b.obj.color, b.obj.material.opacity);
      smoke.end();
      models.root.visible = !!id;
      models.tick?.();
      const cig = state.cigarette;                                   // hidden behind the sights, and with no hands (dead, on a Gatling)
      cigaretteLook = !id || !cig?.lit || state.aiming ? 'off' : cig.flare ? 'flare' : 'lit';
      cigarette.visible = cigaretteLook !== 'off';
      if (cigarette.visible) {
        const g = emberGlow(cigaretteLook === 'flare', clock);
        ember.material.color.setRGB(1, 0.25 + 0.12 * g, 0.06 * g);
        emberHalo.scale.setScalar(0.0045 + 0.0022 * g); emberHalo.material.opacity = 0.12 * g;
      }
      if (!id) return;
      const pose = anim.update(dt, { ...state, weapon: id });
      models.root.position.set(...pose.pos); models.root.rotation.set(...pose.rot);
      if (parts.cylinder) parts.cylinder.rotation.z = pose.cylinder;
      if (parts['cylinder-second']) parts['cylinder-second'].rotation.z = -pose.cylinder;
      if (parts.string) { parts.string.visible = !state.reloading; parts['string-rest'].visible = !!state.reloading; }
      if (parts.arrow) parts.arrow.visible = !state.reloading;            // loosed: the next one is still being nocked
      if (parts.hammer) parts.hammer.rotation.x = -pose.hammer;
      if (parts.lever) parts.lever.rotation.x = pose.lever;
      if (parts.barrels) parts.barrels.rotation.x = pose.barrels;
      if (parts.shells) parts.shells.visible = pose.shells;
      if (parts['hand-left']) {
        if (id === 'revolver' || id === 'walker') parts['hand-left'].visible = pose.leftHand.visible;
        parts['hand-left'].position.set(...pose.leftHand.offset);
      }
      if (parts.spark) { parts.spark.scale.setScalar(0.7 + Math.random() * 0.8); parts.spark.rotation.z = clock * 20; }
      if (pose.eject) eject(pose.eject);
    },
    // Second pass over the finished world; only the depth is cleared, so nothing can cover the hands.
    draw(renderer) {
      const auto = renderer.autoClear; renderer.autoClear = false; renderer.clearDepth();
      renderer.render(scene, camera);
      renderer.autoClear = auto;
    },
    resize(aspect) { camera.aspect = aspect; camera.updateProjectionMatrix(); },
  };
}
