// Splinters, chips, sparks and drops of water: small boxes that fly off and fall. All of them are one instanced mesh, so a shotgun
// blast is one draw call and not twenty-seven. A full mesh forgets the oldest.
import * as THREE from 'three';

const GRAVITY = 8;
export function createBits(capacity = 160) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), capacity), flying = [], colors = new Map();
  mesh.name = 'bits'; mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.count = 0;
  const colorOf = c => { if (!colors.has(c)) colors.set(c, new THREE.Color(c)); return colors.get(c); };
  const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), euler = new THREE.Euler(), place = new THREE.Vector3(), size = new THREE.Vector3();
  mesh.setColorAt(0, colorOf('#ffffff'));                      // the shader is built with colours from the start
  return {
    mesh,
    // at, v: where and how fast; size: [x, y, z]; life in seconds; now: the clock that update() gets too
    add(bit, now) { flying.push({ ...bit, born: now }); if (flying.length > capacity) flying.shift(); },
    update(now) {
      for (let i = flying.length - 1; i >= 0; i--) if (now - flying[i].born >= flying[i].life) flying.splice(i, 1);
      flying.forEach((b, i) => {
        const t = now - b.born; place.set(b.at[0] + b.v[0] * t, b.at[1] + b.v[1] * t - GRAVITY / 2 * t * t, b.at[2] + b.v[2] * t);
        mesh.setMatrixAt(i, matrix.compose(place, turn.setFromEuler(euler.set(t * 20, t * 14, 0)), size.fromArray(b.size))); mesh.setColorAt(i, colorOf(b.color));
      });
      mesh.count = flying.length;
      if (flying.length) { mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; }
    },
    clear() { flying.length = 0; mesh.count = 0; },
  };
}
