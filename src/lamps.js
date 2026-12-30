// The street lamps near the player: their posts, the light they throw and the
// glow around them in the fog. tools/lamps.mjs says where they stand.

import { horizon, RAYS } from './surroundings.js';
import * as THREE from 'three';
import { LIGHT, WARM, COOL } from './light.js';

const MOST = 1500, STEEL = [104, 108, 108], HEAD = [82, 84, 84], GLASS = [186, 184, 168];

// A post with its lamp. It is one metre high and is stretched to its height; the arm and the head keep their size sideways. It leans out along -z.
function post(kind) {
  const pos = [], col = [], box = (x0, x1, y0, y1, z0, z1, c) => {
    const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).toNonIndexed(), p = g.attributes.position.array, n = g.attributes.normal.array;
    for (let i = 0; i < p.length; i += 3) { pos.push(p[i] + (x0 + x1) / 2, p[i + 1] + (y0 + y1) / 2, p[i + 2] + (z0 + z1) / 2); const s = 0.76 + 0.24 * n[i + 1] + 0.1 * n[i]; col.push(...c.map((v) => v * s / 255)); }
  };
  if (kind === 0) { box(-0.07, 0.07, 0, 0.98, -0.07, 0.07, STEEL); box(-0.04, 0.04, 0.965, 0.978, -1.25, 0, STEEL); box(-0.13, 0.13, 0.968, 0.99, -1.75, -1.05, HEAD); box(-0.1, 0.1, 0.958, 0.968, -1.68, -1.12, GLASS); }
  else if (kind === 1) { box(-0.05, 0.05, 0, 0.93, -0.05, 0.05, STEEL); box(-0.17, 0.17, 0.93, 1, -0.17, 0.17, GLASS); box(-0.23, 0.23, 1, 1.025, -0.23, 0.23, HEAD); }
  else { box(-0.16, 0.16, 0.985, 1.02, -0.3, 0.3, HEAD); box(-0.12, 0.12, 0.97, 0.985, -0.26, 0.26, GLASS); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
}
export const postShapes = () => [post(0), post(1), post(2)];

// One tile's lamps, from the pack: where the light hangs, how high, and what is wrong with it.
export function readLamps(data, cx, cz, ground) {
  const out = [];
  for (let n = 0; n < (data?.length ?? 0); n += 6) {
    const x = data[n] / 100 + cx, z = data[n + 1] / 100 + cz, h = data[n + 2] / 100, angle = data[n + 3] / 1000, kind = data[n + 4], y = ground(x, z), arm = kind === 0 ? 1.4 : 0, luck = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
    out.push({ x: x - Math.sin(angle) * arm, z: z - Math.cos(angle) * arm, foot: [x, y, z], h, angle, kind, state: data[n + 5], top: y + h - 0.1, luck, on: 0, struck: -99, warm: kind === 0 || kind === 2 ? 1 : kind === 3 ? 0.45 : 0.06 });
  }
  return out;
}

export class Lamps {
  constructor(renderer, scene) {
    this.renderer = renderer; this.list = []; this.seen = -1; this.nearest = null;
    const shape = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('lamp', this.where); g.setAttribute('shine', this.shine); g.instanceCount = 0; return g; };
    this.where = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4); this.shine = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 2), 2); this.shine.setUsage(THREE.DynamicDrawUsage);
    const add = { transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, glslVersion: THREE.GLSL3 };
    // From above: a patch of light for each lamp. x and z of the lamp, how high its light is over the sea and over the ground.
    this.window = { value: new THREE.Vector3(0, 0, 160) };
    this.limits = new THREE.DataTexture(new Float32Array(MOST * RAYS), RAYS, MOST, THREE.RedFormat, THREE.FloatType);
    this.patches = new THREE.Mesh(shape(), new THREE.ShaderMaterial({ ...add, uniforms: { window: this.window, limits: { value: this.limits } },
      vertexShader: 'in vec4 lamp; in vec2 shine; uniform vec3 window; flat out int row; out vec2 away; flat out vec4 vLamp; flat out vec2 vShine; void main() { row = gl_InstanceID; float r = lamp.w * 3.4; away = position.xy * r; vLamp = lamp; vShine = shine; gl_Position = vec4((lamp.xy + away - window.xy) / window.z, 0.0, 1.0); }',
      fragmentShader: `uniform highp sampler2D limits; flat in int row; in vec2 away; flat in vec4 vLamp; flat in vec2 vShine; layout(location = 0) out vec4 light; layout(location = 1) out vec4 top;
        void main() { float h = vLamp.w, d = length(away), r = h * 3.4; if (d > r) discard;
          int ray = int(round(atan(away.y, away.x) * ${RAYS}.0 / 6.2831853) + ${RAYS}.0) % ${RAYS};
          if (d > texelFetch(limits, ivec2(ray, row), 0).r + 0.22) discard; float far = 1.0 - d / r, i = pow(1.0 + d * d / (h * h), -1.5) * smoothstep(0.0, 0.35, far) * vShine.x; vec2 way = -away / sqrt(d * d + h * h);
          light = vec4(i * vShine.y, i * (1.0 - vShine.y), way * i); top = vec4(vLamp.z * i, i, 0.0, 0.0); }` }));
    this.patches.frustumCulled = false; this.above = new THREE.Scene(); this.above.add(this.patches); this.eye = new THREE.Camera();
    this.target = new THREE.WebGLRenderTarget(512, 512, { count: 2, type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    LIGHT.lampLight.value = this.target.textures[0]; LIGHT.lampTop.value = this.target.textures[1];
    // In the fog: a soft ball of light around each lamp, that can be seen a little further than the houses.
    this.reach = { value: 140 };
    this.balls = new THREE.Mesh(shape(), new THREE.ShaderMaterial({ ...add, depthTest: true, uniforms: { reach: this.reach },
      vertexShader: `in vec4 lamp; in vec2 shine; uniform float reach; out vec2 at; flat out vec3 colour; void main() { at = position.xy; vec4 c = viewMatrix * vec4(lamp.x, lamp.z, lamp.y, 1.0); float d = length(c.xyz), near = smoothstep(1.0, 6.0, d);
        colour = mix(${v3(COOL)}, ${v3(WARM)}, shine.y) * shine.x * exp(-d / (reach * 0.42)) * mix(0.35, 1.0, near); c.xy += position.xy * min(3.6, lamp.w * 0.62) * (0.8 + min(1.2, d / 90.0)); gl_Position = projectionMatrix * c; }`,
      fragmentShader: 'in vec2 at; flat in vec3 colour; out vec4 light; void main() { float r = length(at); if (r > 1.0) discard; float soft = (1.0 - r) * (1.0 - r); light = vec4(colour * (soft * 0.42 + smoothstep(0.13, 0.03, r) * 1.1), 0.0); }' }));
    this.balls.frustumCulled = false; this.balls.renderOrder = 5; this.balls.visible = false; scene.add(this.balls);
  }

  // `gather` gives the lamps of the tiles that are loaded, `version` changes when they do. `fog` is how far one sees.
  update(dt, now, { x, z }, { night, fog, version, gather, streets }) {
    const half = Math.min(420, Math.max(120, fog + 20)), t = now / 1000, step = half * 2 / 512;
    if (version !== this.seen || Math.hypot(x - this.mid?.[0], z - this.mid?.[1]) > 20 || half !== this.half) {
      this.seen = version; this.mid = [x, z]; this.half = half; this.list = gather().filter((l) => Math.abs(l.x - x) < half + 45 && Math.abs(l.z - z) < half + 45).sort((a, b) => Number(a.shop !== undefined) - Number(b.shop !== undefined)).slice(0, MOST);
      this.dirty = true;
      this.list.forEach((l, n) => this.where.array.set([l.x, l.z, l.top, l.h], n * 4)); this.where.needsUpdate = true; this.patches.geometry.instanceCount = this.list.length;
      this.balls.geometry.instanceCount = this.list.filter((l) => l.shop === undefined).length;
    }
    if (night > 0.3 && this.dirty) {
      this.list.forEach((l, n) => this.limits.image.data.set(l.horizon ??= horizon(l, streets), n * RAYS));
      this.limits.needsUpdate = true; this.dirty = false;
    }
    let best = 1e9; this.nearest = null;
    for (const [n, l] of this.list.entries()) {
      if (l.shop !== undefined) {
        const f = THREE.MathUtils.smoothstep(night, 0.2, 1);
        this.shine.array[n * 2] = l.shop < 0.45 * f ? f * 0.62 : 0;
        this.shine.array[n * 2 + 1] = l.warm;
        continue;
      }
      const want = l.state !== 2 && night > 0.35 + l.luck * 0.5; if (want && l.on === 0) l.struck = t;
      l.on = want ? Math.min(1, l.on + dt / (1.2 + l.luck * 2)) : Math.max(0, l.on - dt * 6);
      let i = l.on; const age = t - l.struck; if (i > 0 && age < 1.1 + l.luck) i *= noise(Math.floor(t * 17) + l.luck * 1e4) > 0.45 ? 0.9 : 0.12;      // it blinks a few times before it stays on
      if (l.state === 1 && noise(Math.floor(t / 1.7) + l.luck * 7e3) > 0.42) i *= noise(Math.floor(t * 19) + l.luck * 3e4) > 0.5 ? 1 : 0.08;             // a bad one never settles
      l.now = i; this.shine.array[n * 2] = i * (l.kind === 3 ? 1.9 : l.warm > 0.5 ? 1.15 : 0.85); this.shine.array[n * 2 + 1] = l.warm;
      const d = Math.hypot(l.x - x, l.z - z); if (i > 0.05 && d < best) { best = d; this.nearest = { d, i, lamp: l }; }
    }
    this.shine.needsUpdate = true; this.balls.visible = night > 0.3; this.reach.value = fog;
    const cx = Math.round(x / step) * step, cz = Math.round(z / step) * step; this.window.value.set(cx, cz, half); LIGHT.lampAt.value.set(cx - half, cz - half, 1 / (2 * half));
    const was = this.renderer.getClearColor(new THREE.Color()), alpha = this.renderer.getClearAlpha(); this.renderer.setClearColor(0, 0); this.renderer.setRenderTarget(this.target); this.renderer.clear(); if (night > 0.3) this.renderer.render(this.above, this.eye); this.renderer.setRenderTarget(null); this.renderer.setClearColor(was, alpha);
  }
}
const noise = (v) => Math.abs(Math.sin(v * 91.3458) * 47453.5453) % 1;
function v3(c) { return `vec3(${c.map((v) => v.toFixed(3)).join(', ')})`; }
