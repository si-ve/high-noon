// What throwables and traps look like in the town: things in flight, clouds of smoke, patches of fire, bear traps,
// and the helper that shows where your own throw will go.
import * as THREE from 'three';
import { createBillboards } from './billboards.js';
import { TEAM_LOOK } from './cowboy.js';
import { turnToward, windDrift } from './logic.js';
import { fireRadius } from '../../shared/fire.js';

const DOTS = 90, FADE_IN = 0.6, FADE_OUT = 1, WIND_TURN = 1;      // radians a second
const LANDING = '#a3281c', AIRBURST = '#d9972b';      // the helper's ring: wanted-poster red, or brass gold when the throw goes off in the air
const SMOKE_PUFFS = 130, FIRE_FLAMES = 90, FIRE_SOOT = 8, BODY_FLAMES = 34, BODIES = 16;
const lambert = color => new THREE.MeshLambertMaterial({ color });
// The same cloud looks the same on every screen: the puffs are placed by the cloud's number, not by chance.
const seeded = seed => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function puffs(cloud) {
  const rnd = seeded(cloud.id * 7919 + 1), smoke = cloud.kind === 'smoke';
  return Array.from({ length: smoke ? SMOKE_PUFFS : FIRE_FLAMES + FIRE_SOOT }, (_, i) => {
    const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * cloud.r * (smoke ? 0.72 : 0.9);
    return { x: Math.cos(a) * d, z: Math.sin(a) * d, y: smoke ? 0.25 + rnd() * 2.6 * (1 - 0.4 * d / cloud.r) : rnd(), size: rnd(), phase: rnd() * Math.PI * 2, soot: !smoke && i >= FIRE_FLAMES };
  });
}
const SMOKE_COLORS = ['#c9c4b8', '#b5afa2', '#dcd7cc'].map(c => new THREE.Color(c));
const FLAME_COLORS = ['#ff8a1c', '#ffb02a', '#e0481a', '#ffd86b'].map(c => new THREE.Color(c));
const SOOT = new THREE.Color('#2c2420');

function thrownModel(kind) {
  const g = new THREE.Group(), add = (geometry, color, y = 0) => { const m = new THREE.Mesh(geometry, lambert(color)); m.position.y = y; g.add(m); return m; };
  if (kind === 'smokepot') { add(new THREE.SphereGeometry(0.11, 10, 8), '#8a5030'); add(new THREE.CylinderGeometry(0.05, 0.06, 0.07, 10), '#6b3a22', 0.11); }
  else if (kind === 'firebottle') {
    add(new THREE.CylinderGeometry(0.06, 0.06, 0.22, 10), '#3f6b3a'); add(new THREE.CylinderGeometry(0.022, 0.05, 0.11, 10), '#3f6b3a', 0.16);
    const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.07), new THREE.MeshBasicMaterial({ color: '#ffb02a' })); flame.position.y = 0.27; g.add(flame);
  } else add(new THREE.BoxGeometry(0.12, 0.12, 0.34), '#c0262a');
  return g;
}
function trapModel(team) {
  const g = new THREE.Group(), iron = lambert('#4a4d55'), steel = lambert('#8d929c');
  const jaws = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.028, 6, 24).rotateX(-Math.PI / 2), iron); jaws.position.y = 0.035; g.add(jaws);
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.025, 12), steel); plate.position.y = 0.025; g.add(plate);
  // The team's colour on the trigger plate: red or blue tells you whose trap it is, and so whom it bites.
  const mark = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.01, 16), new THREE.MeshBasicMaterial({ color: (TEAM_LOOK[team] ?? TEAM_LOOK.outlaws).body, toneMapped: false })); mark.name = 'team-mark'; mark.position.y = 0.043; g.add(mark);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.02, 0.05), iron); bar.position.y = 0.012; g.add(bar);
  const tooth = new THREE.ConeGeometry(0.035, 0.11, 5);
  for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, t = new THREE.Mesh(tooth, steel); t.position.set(Math.cos(a) * 0.34, 0.09, Math.sin(a) * 0.34); g.add(t); }
  return g;
}
const free = group => group.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });

export function createHazardView(scene) {
  const thrown = new Map(), traps = new Map(), clouds = new Map();
  // Flames are solid so that they show in bright daylight, with a glow laid over them.
  const smoke = createBillboards(SMOKE_PUFFS * 10), flames = createBillboards(FIRE_FLAMES * 16 + BODY_FLAMES * BODIES), glow = createBillboards(FIRE_FLAMES * 16 + BODY_FLAMES * BODIES, { additive: true });     // fire spreads on wood: up to 16 patches in full
  smoke.mesh.renderOrder = 6; flames.mesh.renderOrder = 7; glow.mesh.renderOrder = 8; scene.add(smoke.mesh, flames.mesh, glow.mesh);
  let clock = 0, wind = null, blowsTo = 0, burning = [];
  // The share of flames that is drawn. Fewer are drawn larger, so that a fire covers the same ground; smoke, which people hide
  // in, is thinned out less, and at the lowest share the glow over the flames is left out.
  let share = 1;
  const setDetail = v => { share = v; };

  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.035, 8, 6), new THREE.MeshBasicMaterial({ color: LANDING, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false }), DOTS);
  dots.count = 0; dots.frustumCulled = false; scene.add(dots);
  const ring = new THREE.Group(), ringMaterial = new THREE.MeshBasicMaterial({ color: LANDING, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  ring.add(new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 48).rotateX(-Math.PI / 2), ringMaterial), new THREE.Mesh(new THREE.RingGeometry(0, 0.035, 16).rotateX(-Math.PI / 2), ringMaterial));
  ring.visible = false; scene.add(ring);
  const at = new THREE.Matrix4(), grow = new THREE.Vector3();

  function sync(map, list, make, place) {
    const seen = new Set();
    for (const d of list) {
      seen.add(d.id); let m = map.get(d.id);
      if (!m) { m = make(d); scene.add(m); map.set(d.id, m); }
      place(m, d);
    }
    for (const [id, m] of map) if (!seen.has(id)) { scene.remove(m); free(m); map.delete(id); }
  }
  const syncThrown = list => sync(thrown, list, d => thrownModel(d.kind), (m, d) => {
    if (m.position.distanceToSquared(d) > 1e-4) { m.rotation.x += 0.7; m.rotation.z += 0.35; }        // tumbling while it flies
    m.position.set(d.x, d.y + 0.06, d.z);
  });
  const syncTraps = list => sync(traps, list, d => trapModel(d.team), (m, d) => m.position.set(d.x, d.y, d.z));

  function syncClouds(list, now = 0) {                     // `now` is the clock of the snapshot
    const seen = new Set();
    for (const c of list) {
      seen.add(c.id);
      if (!clouds.has(c.id)) {
        const scorch = c.kind === 'fire' ? new THREE.Mesh(new THREE.CircleGeometry(c.r, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#1c0d05', transparent: true, opacity: 0.45, depthWrite: false })) : null;
        if (scorch) { scorch.position.set(c.x, c.y + 0.02, c.z); scene.add(scorch); }
        clouds.set(c.id, { ...c, r0: c.r, parts: puffs(c), born: clock, gone: null, scorch });
      } else Object.assign(clouds.get(c.id), { gone: null });
      clouds.get(c.id).r = fireRadius(c, now);              // a patch on wood grows from 1.5 m to 3 m
    }
    for (const [id, c] of clouds) if (!seen.has(id)) c.gone ??= clock;
  }
  const remove = (id, c) => { if (c.scorch) { scene.remove(c.scorch); free(c.scorch); } clouds.delete(id); };
  const strength = c => Math.max(0, Math.min(1, (clock - c.born) / FADE_IN, c.gone === null ? 1 : 1 - (clock - c.gone) / FADE_OUT));

  function update(time) {
    wind = wind === null ? blowsTo : turnToward(wind, blowsTo, WIND_TURN * Math.max(0, time - clock));       // standing smoke swings round, it does not jump
    clock = time;
    smoke.begin(); flames.begin(); glow.begin();
    const inFire = Math.ceil(FIRE_FLAMES * share), bigger = share ** -0.35, glowing = share >= 0.5, bodyFlames = Math.ceil(BODY_FLAMES * (0.4 + 0.6 * share));
    const inSmoke = Math.ceil(SMOKE_PUFFS * (0.4 + 0.6 * share)), wider = (SMOKE_PUFFS / inSmoke) ** 0.5;
    for (const [id, c] of clouds) {
      if (c.gone !== null && clock - c.gone >= FADE_OUT) { remove(id, c); continue; }
      const s = c.gone === null ? Math.max(0.35, strength(c)) : strength(c), age = clock - c.born;
      if (c.kind === 'smoke') {
        const swell = Math.min(1, 0.55 + age * 0.9);
        c.parts.forEach((p, i) => {
          if (i >= inSmoke) return;
          const [wx, wz] = windDrift(wind, p.y / 2.85, 0.9);       // the top of the cloud leans downwind
          smoke.push(c.x + p.x * swell + wx + Math.sin(clock * 0.5 + p.phase) * 0.25, c.y + p.y * swell + Math.sin(clock * 0.7 + p.phase * 2) * 0.12, c.z + p.z * swell + wz + Math.cos(clock * 0.4 + p.phase) * 0.25,
            (1.1 + p.size * 0.7) * swell * wider, SMOKE_COLORS[i % 3], 0.95 * s);
        });
      } else {
        const k = c.r / c.r0; if (c.scorch) c.scorch.scale.set(k, 1, k);
        c.parts.forEach((p, i) => {
          if (!p.soot && i >= inFire) return;
          const rise = (p.y + clock * (p.soot ? 0.35 : 1.1)) % 1;
          if (p.soot) { const [wx, wz] = windDrift(wind, rise, 1.6); smoke.push(c.x + p.x * k + wx, c.y + 1.4 + rise * 2.2, c.z + p.z * k + wz, 0.35 + rise * 0.6, SOOT, 0.4 * (1 - rise) * s); return; }
          const [wx, wz] = windDrift(wind, rise, 0.35);             // flames lean a little, the soot above them a lot
          const x = c.x + p.x * k + wx + Math.sin(clock * 7 + p.phase) * 0.08, y = c.y + 0.25 + rise * (0.8 + p.size * 0.7), z = c.z + p.z * k + wz, size = (0.75 - rise * 0.45) * (0.8 + p.size * 0.5) * bigger;
          flames.push(x, y, z, size, FLAME_COLORS[i % 4], (1 - rise * 0.6) * s);
          if (glowing) glow.push(x, y - 0.1, z, size * 0.6, FLAME_COLORS[3], 0.6 * (1 - rise) * s);
        });
      }
    }
    // People on fire (Burning Habit): flames licking up from the boots to over the hat, so that nobody runs past one unwarned.
    for (const b of burning) for (let i = 0; i < bodyFlames; i++) {
      const turn = i * 2.4 + b.id, rise = (i / bodyFlames + clock * 0.9) % 1, wide = 0.36 * (1 - rise * 0.5), [wx, wz] = windDrift(wind, rise, 0.3);
      const x = b.x + Math.cos(turn) * wide + wx + Math.sin(clock * 9 + turn) * 0.05, y = b.y + 0.2 + rise * 1.8, z = b.z + Math.sin(turn) * wide + wz, size = 0.5 * (1 - rise * 0.55);
      flames.push(x, y, z, size, FLAME_COLORS[i % 4], 1 - rise * 0.6); if (glowing) glow.push(x, y, z, size * 0.6, FLAME_COLORS[3], 0.45 * (1 - rise));
    }
    smoke.end(); flames.end(); glow.end();
  }
  // How much of the screen the smoke takes from an eye standing at `pos` (0 none … 1 all of it).
  function smokeAt(/** @type {number[]} */ [x, y, z]) {
    let thick = 0;
    for (const c of clouds.values()) {
      if (c.kind !== 'smoke') continue;
      const inside = 1 - Math.hypot(x - c.x, (y - c.y - 1.2) * 1.6, z - c.z) / c.r;
      if (inside > 0) thick = Math.max(thick, Math.min(1, inside * 2.2) * strength(c));
    }
    return thick;
  }
  // `preview` is what throwPreview() returned; `right` points to the right of the view, so the line starts at the hand.
  function setPreview(preview, right = [0, 0, 0]) {
    let n = 0;
    const [ex, ey, ez] = preview?.points?.[0] ?? [0, 0, 0];
    (preview?.points ?? []).forEach(([x, y, z], i) => {
      if (i < 2 || n >= DOTS) return;
      const hand = Math.max(0, 1 - i / 12) * 0.25;
      const size = Math.max(0.45, Math.min(1.8, Math.hypot(x - ex, y - ey, z - ez) / 6));
      at.makeTranslation(x + right[0] * hand, y - hand, z + right[2] * hand).scale(grow.setScalar(size));
      dots.setMatrixAt(n++, at);
    });
    dots.count = n; dots.instanceMatrix.needsUpdate = true;
    ring.visible = !!preview;
    if (!preview) return;
    ring.position.fromArray(preview.spot ?? preview.end); ring.position.y += 0.05; ring.scale.setScalar(preview.radius);
    ringMaterial.color.set(preview.airburst ? AIRBURST : LANDING);
  }
  function clear() { burning = []; syncThrown([]); syncTraps([]); for (const [id, c] of clouds) remove(id, c); for (const cloud of [smoke, flames, glow]) { cloud.begin(); cloud.end(); } }
  const stats = () => ({ wind, fires: [...clouds.values()].filter(c => c.kind === 'fire').map(c => c.r), thrown: thrown.size, traps: traps.size, smoke: smoke.count, flames: flames.count, glow: glow.count, burning: burning.length, dots: dots.count, ring: ring.visible ? ring.scale.x : 0 });
  const setWind = angle => { blowsTo = angle; };
  const setBurning = list => { burning = list; };      // [{ id, x, y, z }], every frame
  return { setDetail, setBurning, syncThrown, syncTraps, syncClouds, update, smokeAt, setPreview, setWind, clear, stats };
}
