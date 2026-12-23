// Night. By day every colour goes to the screen as it is. At night it is held
// against a faint blue, and the street lamps light what is near them.
//
// The lamps around the player are drawn from above into a small picture, one
// round patch each (src/lamps.js). Every surface looks up its own spot there:
// how much orange and pale light falls on it, from which side it comes, and how
// high the lamps hang. That way a hundred lamps cost no more than one.

import * as THREE from 'three';

const none = new THREE.DataTexture(new Uint8Array(4), 1, 1); none.needsUpdate = true;
export const LIGHT = {
  night: { value: 0 }, clock: { value: 0 }, lampLight: { value: none }, lampTop: { value: none }, lampAt: { value: new THREE.Vector3(0, 0, 0) },      // west, north, 1 / width
  tunnelAt: { value: new THREE.Vector4(0, 0, 1, 0) }, tunnelEnd: { value: 0 }, tubes: { value: Array.from({ length: 8 }, () => new THREE.Vector3(-999, 0, 0)) }, dim: { value: 1 },      // tubes: where, how bright, how bright they were built
};
export const WARM = [1, 0.6, 0.24], COOL = [0.74, 0.94, 0.84], FAINT = [0.155, 0.18, 0.25];
const vec = (c) => `vec3(${c.map((v) => v.toFixed(3)).join(', ')})`;

// Makes a material know the night. `own` is GLSL that says how much of its light a pixel has of itself (0 or 1).
export function nightly(material, name, own = '0.0') {
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before?.call(material, shader, renderer); Object.assign(shader.uniforms, LIGHT);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 vWorld;').replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 w = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          w = instanceMatrix * w;
        #endif
        vWorld = (modelMatrix * w).xyz; }`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWorld; uniform float night; uniform float clock; uniform sampler2D lampLight; uniform sampler2D lampTop; uniform vec3 lampAt;
      vec3 ownLight = vec3(0.0), facing = vec3(0.0, 1.0, 0.0);
      vec3 streetLight() {
        vec3 n = facing; vec2 uv = (vWorld.xz - lampAt.xy) * lampAt.z; vec3 sum = ${vec(FAINT)} * (0.8 + 0.35 * n.y);
        if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) {
          vec4 a = texture2D(lampLight, uv), b = texture2D(lampTop, uv); float all = a.r + a.g, top = b.r / max(b.g, 0.0001);
          float falls = (max(0.0, n.y) * all + max(0.0, dot(n.xz, a.ba)) * 1.5 + 0.16 * all) / max(all, 0.0001) * (1.0 - smoothstep(-0.8, 1.4, vWorld.y - top));
          sum += (${vec(WARM)} * a.r + ${vec(COOL)} * a.g) * falls;
        }
        return sum;
      }`).replace('#include <map_fragment>', `{ vec3 c = cross(dFdx(vWorld), dFdy(vWorld)); float l = length(c); if (l > 0.0) facing = c / l; }      // before any pixel is thrown away: next to a hole this cannot be known
      #include <map_fragment>`).replace('#include <opaque_fragment>', `#include <opaque_fragment>
      gl_FragColor.rgb = mix(gl_FragColor.rgb, min(vec3(1.0), gl_FragColor.rgb * mix(streetLight(), vec3(1.0), ${own})), night) + ownLight * night;`);
  };
  material.customProgramCacheKey = () => `night-${name}`;
  return material;
}
