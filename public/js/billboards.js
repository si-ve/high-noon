// Soft round billboards for smoke, dust and glows: every puff of one kind goes out in a single draw call.
import * as THREE from 'three';

const VERTEX = `
attribute vec3 center; attribute float size; attribute vec4 tint;
varying vec4 vTint; varying vec2 vAt;
#include <fog_pars_vertex>
void main() {
  vTint = tint; vAt = position.xy * 2.0;
  vec4 mvPosition = modelViewMatrix * vec4(center, 1.0);
  mvPosition.xy += position.xy * size * 2.0;          // always faces the eye
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const FRAGMENT = `
varying vec4 vTint; varying vec2 vAt;
#include <fog_pars_fragment>
void main() {
  float edge = smoothstep(1.0, 0.1, length(vAt));
  gl_FragColor = vec4(vTint.rgb, vTint.a * edge * edge);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// begin(), then push() for everything alive this frame, then end(). `size` is the radius in metres.
export function createBillboards(capacity, { additive = false } = {}) {
  const quad = new THREE.PlaneGeometry(1, 1), geometry = new THREE.InstancedBufferGeometry();
  geometry.index = quad.index; geometry.setAttribute('position', quad.attributes.position);
  const center = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3), size = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1), tint = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  for (const a of [center, size, tint]) a.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('center', center); geometry.setAttribute('size', size); geometry.setAttribute('tint', tint);
  geometry.instanceCount = 0;
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    transparent: true, depthWrite: false, fog: !additive, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const mesh = new THREE.Mesh(geometry, material); mesh.frustumCulled = false; mesh.renderOrder = 5;
  let n = 0;
  return {
    mesh,
    begin() { n = 0; },
    push(x, y, z, radius, color, alpha) {
      if (n >= capacity || alpha <= 0) return;
      center.setXYZ(n, x, y, z); size.setX(n, radius); tint.setXYZW(n, color.r, color.g, color.b, alpha); n++;
    },
    end() { geometry.instanceCount = n; mesh.visible = n > 0; center.needsUpdate = size.needsUpdate = tint.needsUpdate = true; },
    get count() { return n; },
  };
}

// What the effects code moves around instead of a mesh: a place, a size and an opacity.
export function puff(pos, color, opacity) {
  return { isPuff: true, position: new THREE.Vector3(...pos), scale: new THREE.Vector3(1, 1, 1), color: new THREE.Color(color), material: { opacity, dispose() {} } };
}
