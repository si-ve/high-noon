// "Glow and film colours": the picture is drawn into a buffer first, then bright spots bleed a little and the colours
// get more contrast and warmth. Costs a second full-screen pass, so it is off unless asked for.
import * as THREE from 'three';

export function createFilm(renderer) {
  let on = false, film = null;
  function pass() {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    if (film && film.target.width === size.x && film.target.height === size.y) return film;
    film?.target.dispose();
    const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    const material = film?.material ?? new THREE.ShaderMaterial({
      uniforms: { map: { value: null } }, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D map; varying vec2 vUv;
        vec3 bright(float lod) { return max(textureLod(map, vUv, lod).rgb - 1.0, 0.0); }
        void main() {
          vec3 c = texture2D(map, vUv).rgb;
          c += (bright(2.0) + bright(3.0) + bright(4.0) + bright(5.0) + bright(6.0)) * 0.16;      // glow
          float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
          c = mix(vec3(l), c, 1.14) * vec3(1.035, 1.0, 0.955);                                     // richer and warmer
          c = mix(c, c * c * (3.0 - 2.0 * min(c, 1.0)), 0.18 * step(l, 1.0));                      // a little more contrast
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    material.uniforms.map.value = target.texture;
    const quad = film?.scene ?? new THREE.Scene();
    if (!film) { const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material); mesh.frustumCulled = false; quad.add(mesh); }
    film = { target, material, scene: quad, camera: film?.camera ?? new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1) };
    return film;
  }
  function set(value) { on = !!value; if (!on && film) { film.target.dispose(); film.target = { width: 0, height: 0, dispose() {} }; } }
  return { set, pass, get active() { return on; } };
}
