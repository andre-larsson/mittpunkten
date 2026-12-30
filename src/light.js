// Night. By day every colour goes to the screen as it is. At night it is held
// against a faint blue, and the street lamps light what is near them.
//
// The lamps around the player are drawn from above into a small picture, one
// round patch each (src/lamps.js). Every surface looks up its own spot there:
// how much orange and pale light falls on it, from which side it comes, and how
// high the lamps hang. That way a hundred lamps cost no more than one.
//
// The weather (src/weather.js) changes the daylight, wets the ground and lays snow
// on whatever faces up. What has its own light is indoors, and stays as it is.
//
// The time of the year (src/year.js) changes the leaves, the grass, the hedges and the
// fields. The map only has their colours, so that is what they are known by.

import * as THREE from 'three';

const none = new THREE.DataTexture(new Uint8Array(4), 1, 1); none.needsUpdate = true;
export const LIGHT = {
  home: { value: 1 }, exposure: { value: 1 }, night: { value: 0 }, clock: { value: 0 }, lampLight: { value: none }, lampTop: { value: none }, lampAt: { value: new THREE.Vector3(0, 0, 0) },      // west, north, 1 / width
  tunnelAt: { value: new THREE.Vector4(0, 0, 1, 0) }, tunnelEnd: { value: 0 }, tubes: { value: Array.from({ length: 8 }, () => new THREE.Vector3(-999, 0, 0)) }, dim: { value: 1 },      // tubes: where, how bright, how bright they were built
  air: { value: new THREE.Vector3(1, 1, 1) }, wet: { value: 0 }, white: { value: 0 }, flash: { value: 0 }, skyLight: { value: new THREE.Color() },      // the weather: what daylight does to a colour, wet ground, snow that lies, lightning, the colour of the sky
  sunWay: { value: new THREE.Vector3(-0.45, 0.8, 0.4) }, sunTint: { value: new THREE.Vector3(1, 1, 1) }, sunLit: { value: 0 }, sunShows: { value: 0 },      // where the sun stands, its colour, how much it lights the town, and how much of it one sees in the sky
  casts: { value: 0 }, closeSun: { value: null }, wideSun: { value: null }, closeAt: { value: new THREE.Matrix4() }, wideAt: { value: new THREE.Matrix4() }, wideGap: { value: 0.5 },      // its shadows, see src/shadows.js
  leaves: { value: 1 }, litter: { value: 0 }, blossom: { value: 0 }, asPhoto: { value: 0 }, ...Object.fromEntries(['leafA', 'leafB', 'grassTone', 'hedgeTone'].map((k) => [k, { value: new THREE.Vector3(1, 1, 1) }])), crops: { value: Array.from({ length: 3 }, () => new THREE.Vector3(1, 1, 1)) },      // the year, see src/season.js. asPhoto: an aerial photo lies on the ground, and keeps its colours
};
// Soft spots without a picture, from 0 to 1.
export const NOISE = `float grain(vec2 p) { return fract(sin(dot(mod(p, 289.0), vec2(12.9898, 78.233))) * 43758.5453); }
  float dapple(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(grain(i), grain(i + vec2(1.0, 0.0)), f.x), mix(grain(i + vec2(0.0, 1.0)), grain(i + vec2(1.0, 1.0)), f.x), f.y); }`;
// The sky around the sun: a low one colours it, also for a while after it has set. The haze between far houses has the same colour. `c` is the sky without it, `d` where one looks.
export const HALO = `uniform vec3 sunWay; uniform vec3 sunTint; uniform float sunShows;
  float lateness() { return sunShows * smoothstep(-0.13, 0.0, sunWay.y) * (1.0 - smoothstep(0.03, 0.28, sunWay.y)); }
  vec3 halo(vec3 c, vec3 d) { float at = max(0.0, dot(d, sunWay)); return mix(c, sunTint * vec3(0.72, 0.66, 0.62), lateness() * 0.6 * pow(at, 5.0) * (1.0 - smoothstep(0.0, 0.5, d.y))) + sunTint * (sunShows * smoothstep(-0.02, 0.05, sunWay.y) * 0.22 * pow(at, 90.0)); }`;
export const WARM = [1, 0.6, 0.24], COOL = [0.74, 0.94, 0.84], FAINT = [0.155, 0.18, 0.25];
const vec = (c) => `vec3(${c.map((v) => v.toFixed(3)).join(', ')})`;

// What grows, for the materials that have it: `at` is for the corners, `on` changes the colour `seen` of a pixel.
export const LUCK = 'fract(sin(dot(vec3(cell), vec3(12.9898, 78.233, 37.719))) * 43758.5453)';
export const GROWS = {
  // A tree has its own luck, from where it stands: when it sheds, its colour, and if it stays green. One in six of those under 10 m does, and every other bush, as many are hedge plants.
  // vLeaf: what it is (src/green.js), its luck, its height, and how many of its leaves are left (2 if it stays green).
  plant: {
    head: 'attribute float leaf; flat varying vec4 vLeaf; uniform float leaves;',
    at: `vLeaf = vec4(leaf, 0.0, 99.0, 1.0);
      #ifdef USE_INSTANCING
        vLeaf.y = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453); vLeaf.z = length(instanceMatrix[1].xyz);
        vLeaf.w = leaf == 3.0 ? (vLeaf.y > 0.5 ? 2.0 : 1.0) : vLeaf.y > 0.833 && vLeaf.z < 10.0 ? 2.0 : 1.0; if (vLeaf.w < 1.5) vLeaf.w = clamp((leaves - 0.3 * fract(vLeaf.y * 7.0)) / 0.7, 0.0, 1.0);
        if ((leaf == 1.0 && vLeaf.w < 0.02) || (leaf == 2.0 && vLeaf.w > 1.5)) transformed *= 0.0;
      #endif`,
    pars: 'flat varying vec4 vLeaf; uniform float blossom; uniform vec3 leafA; uniform vec3 leafB;',
    on: `if (vLeaf.x == 1.0 || vLeaf.x == 3.0) {
        bool bush = vLeaf.x == 3.0, green = vLeaf.w > 1.5; float left = min(1.0, vLeaf.w);
        vec3 cell = floor(vWorld * 2.7 + 0.01); float luck = ${LUCK}; if (luck > (bush ? 0.45 + 0.55 * left : left)) discard;
        if (!green) { vec3 tone = mix(leafA, leafB, fract(vLeaf.y * 13.0)); seen = bush ? mix(dot(seen, vec3(1.0)) * vec3(0.42, 0.35, 0.29), seen * tone, left) : seen * tone; }
        if (!green && vLeaf.z < 8.0 && fract(vLeaf.y * 29.0) < 0.15 && fract(luck * 37.0) < blossom * 0.75) seen = mix(vec3(0.86, 0.84, 0.82), vec3(0.84, 0.68, 0.72), step(0.5, fract(vLeaf.y * 53.0))) * (0.82 + 0.16 * facing.y);      // some of the small ones are fruit trees
      }`,
  },
  solid: { pars: 'uniform vec3 hedgeTone;', on: 'if (abs(seen.r / max(seen.g, 0.001) - 0.725) < 0.03 && abs(seen.b / max(seen.g, 0.001) - 0.7) < 0.03) seen *= hedgeTone;' },
  // Grass is greener than it is red and blue. Fields have a colour of their own; which crop grows where is drawn by lot, in plots of some 250 m.
  // Bare soil in the town has that colour too: there `farmed` is off.
  ground: {
    pars: `const bool farmed = true; uniform vec3 grassTone; uniform float litter; uniform float asPhoto; uniform vec3 crops[3];
      float plot(vec2 p) { p = mat2(0.96, 0.28, -0.28, 0.96) * p / 230.0; vec2 i = floor(p), f = fract(p); float best = 9.0, which = 0.0;
        for (int a = -1; a < 2; a++) for (int b = -1; b < 2; b++) { vec2 g = vec2(a, b), o = g + vec2(grain(i + g), grain(i + g + 31.0)) - f; float d = dot(o, o); if (d < best) { best = d; which = grain(i + g + 57.0); } } return which; }`,
    on: `if (asPhoto < 0.5) {
        float green = smoothstep(0.02, 0.09, (seen.g - seen.r) / max(seen.g, 0.001)) * step(seen.b, seen.g), field = step(seen.g, seen.r) * (1.0 - smoothstep(0.725, 0.755, seen.b / max(seen.r, 0.001)));
        if (farmed && field > 0.0) { float which = plot(vWorld.xz); seen *= mix(vec3(1.0), which < 0.45 ? crops[0] : which < 0.65 ? crops[1] : crops[2], field); }
        else if (green > 0.0) {
          float bright = dot(seen, vec3(0.9)); seen *= mix(vec3(1.0), grassTone, green);
          if (litter > 0.0) { vec2 spot = floor(vWorld.xz * 4.3); float many = litter * 0.55 * smoothstep(0.2, 0.75, dapple(vWorld.xz * 0.13)), near = 1.0 - smoothstep(12.0, 40.0, distance(cameraPosition, vWorld)); seen = mix(seen, mix(vec3(0.52, 0.38, 0.13), vec3(0.4, 0.22, 0.11), grain(spot + 17.0)) * bright, green * mix(many, step(1.0 - many, grain(spot)), near) * 0.85); }
        }
      }`,
  },
};
GROWS.town = { ...GROWS.ground, pars: GROWS.ground.pars.replace('farmed = true', 'farmed = false') };

// Makes a material know the night. `own` is GLSL that says how much of its light a pixel has of itself (0 or 1).
export function nightly(material, name, own = '0.0') {
  const before = material.onBeforeCompile, { head = '', at = '', pars = '', on = '' } = GROWS[name] ?? {};
  material.onBeforeCompile = (shader, renderer) => {
    before?.call(material, shader, renderer); Object.assign(shader.uniforms, LIGHT);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n varying vec3 vWorld; ${head}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n ${at}`).replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 w = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          w = instanceMatrix * w;
        #endif
        vWorld = (modelMatrix * w).xyz; }`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWorld; uniform float home; uniform float exposure; uniform float night; uniform float clock; uniform sampler2D lampLight; uniform sampler2D lampTop; uniform vec3 lampAt; uniform vec3 air; uniform float wet; uniform float white; uniform float flash; uniform vec3 skyLight; uniform float sunLit;
      ${NOISE}
      ${HALO}
      vec3 haze(vec3 fog) { vec3 d = vWorld - cameraPosition; return sunShows > 0.0 ? halo(fog, normalize(vec3(d.x, max(0.0, d.y), d.z))) : fog; }
      vec3 ownLight = vec3(0.0), facing = vec3(0.0, 1.0, 0.0);
      ${pars}
      uniform float casts; uniform sampler2DShadow closeSun; uniform sampler2DShadow wideSun; uniform mat4 closeAt; uniform mat4 wideAt; uniform float wideGap;
      // How much of the sun reaches a pixel. It asks for a spot a little off the surface, or that would lie in its own shadow.
      float sunlight() {
        if (casts < 0.5) return 1.0;
        vec3 a = (closeAt * vec4(vWorld + facing * 0.12, 1.0)).xyz, b = (wideAt * vec4(vWorld + facing * wideGap, 1.0)).xyz; vec2 p = abs(a.xy - 0.5), q = abs(b.xy - 0.5);
        float far = smoothstep(0.42, 0.49, max(p.x, p.y)), none = smoothstep(0.44, 0.495, max(q.x, q.y)), lit = 0.0;
        if (far < 1.0) {                                       // five looks close together make a soft edge
          const vec2 STEP = vec2(1.3, 0.5) / 2048.0; float sum = textureLod(closeSun, a, 0.0);
          sum += textureLod(closeSun, a + vec3(STEP, 0.0), 0.0) + textureLod(closeSun, a - vec3(STEP, 0.0), 0.0) + textureLod(closeSun, a + vec3(-STEP.y, STEP.x, 0.0), 0.0) + textureLod(closeSun, a + vec3(STEP.y, -STEP.x, 0.0), 0.0);
          lit += sum * 0.2 * (1.0 - far);
        }
        if (far > 0.0) lit += mix(none < 1.0 ? textureLod(wideSun, b, 0.0) : 1.0, 1.0, none) * far;
        return lit;
      }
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
      { vec3 seen = gl_FragColor.rgb, lamps = streetLight(); float self = ${own}, gloss = 0.0, sunny = sunLit * (1.0 - self), was = 0.68 + 0.32 * max(0.0, dot(facing, vec3(-0.449, 0.799, 0.4))); float faces = sunny > 0.0 ? max(0.0, dot(facing, sunWay)) : 0.0; vec3 beam = vec3(0.6, 0.615, 0.655) + sunTint * 0.58 * (faces > 0.0 ? faces * sunlight() : 0.0);
        ${on}
        seen *= mix(vec3(1.0), beam / was, sunny);      // the light that is built in comes from the south-west (LIGHT in tools/build-map.mjs): it makes way for the sun
        if (wet + white > 0.0 && self < 0.5) {
          float up = smoothstep(0.35, 0.75, facing.y), spots = dapple(vWorld.xz * 0.55) * 0.6 + dapple(vWorld.xz * 2.3) * 0.4, lies = up * smoothstep(1.0 - white * 1.25, 1.25 - white * 1.25, spots);
          seen *= 1.0 - wet * (0.08 + 0.26 * up);
          gloss = wet * (1.0 - lies) * smoothstep(0.9, 0.99, facing.y) * (0.3 + 0.7 * smoothstep(0.5, 0.64, spots)) * pow(1.0 - max(0.0, dot(facing, normalize(cameraPosition - vWorld))), 3.0);      // wet ground mirrors the sky, most where one looks along it
          seen = mix(seen, vec3(0.8, 0.815, 0.84) * (0.78 + 0.2 * facing.y + 0.04 * spots) * mix(vec3(1.0), beam, sunny), lies);
        }
        vec3 day = seen * mix(air, vec3(1.0), self), dark = min(vec3(1.0), seen * mix(lamps, vec3(1.0), self));
        gl_FragColor.rgb = mix(mix(day, dark, night * (1.0 - 0.6 * flash)), skyLight + lamps * 0.4 * night, gloss * 0.75) + ownLight * night; gl_FragColor.rgb *= exposure; }`).replace('#include <fog_fragment>', THREE.ShaderChunk.fog_fragment).replace(/\bfogColor, (fogFactor|vec3)/, 'haze(fogColor), $1');
  };
  material.customProgramCacheKey = () => `night-${name}`;
  return material;
}
