// Bullet holes: one instanced mesh used as a ring buffer.
import * as THREE from 'three';

const MAX = 96;

export function createDecals(scene) {
  const mesh = new THREE.InstancedMesh(new THREE.CircleGeometry(0.085, 8),
    new THREE.MeshBasicMaterial({ color: '#160d07', transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), MAX);
  mesh.count = 0; mesh.frustumCulled = false; scene.add(mesh);
  const dummy = new THREE.Object3D(), forward = new THREE.Vector3(0, 0, 1), dir = new THREE.Vector3();
  let next = 0;
  return {
    add(point, normal) {
      dir.fromArray(normal);
      dummy.position.fromArray(point).addScaledVector(dir, 0.012); dummy.quaternion.setFromUnitVectors(forward, dir); dummy.updateMatrix();
      mesh.setMatrixAt(next, dummy.matrix); next = (next + 1) % MAX;
      mesh.count = Math.min(MAX, mesh.count + 1); mesh.instanceMatrix.needsUpdate = true;
    },
    clear() { mesh.count = 0; next = 0; },
    get count() { return mesh.count; },
  };
}
