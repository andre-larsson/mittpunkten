// The weather: the sky with its clouds, rain and snow around the player, lightning,
// and how far one sees. src/forecast.js has the kinds and reads the forecast of SMHI.
// What it does to the colours of the town is in src/light.js.

import * as THREE from 'three';
import { LIGHT, WARM, COOL, FAINT, NOISE, HALO } from './light.js';
import { KINDS, ORDER, SOURCE, readForecast, blows } from './forecast.js';

const DROPS = 6000, FLAKES = 7000, BOX = [28, 16, 28], HALF_HOUR = 1800000, vec = (c) => `vec3(${c.map((v) => v.toFixed(3)).join(', ')})`;
const CALM = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;      // no flashes for who does not want them

// Everything that falls stays in a box around the eyes: what leaves it on one side comes in on the other. Under a street lamp it shines.
const FALL = `uniform vec3 eye; uniform vec3 drift; uniform float night; uniform float flash; uniform float clock; uniform sampler2D lampLight; uniform sampler2D lampTop; uniform vec3 lampAt; const vec3 BOX = ${vec(BOX)};
  vec3 around(vec3 p) { vec3 mid = eye + vec3(0.0, 3.0, 0.0); return mid + mod(p - mid, BOX) - BOX * 0.5; }
  vec3 shine(vec3 p, vec3 day) {
    vec2 uv = (p.xz - lampAt.xy) * lampAt.z; vec4 a = textureLod(lampLight, uv, 0.0), b = textureLod(lampTop, uv, 0.0); float under = 1.0 - smoothstep(-0.8, 1.4, p.y - b.r / max(b.g, 0.0001));
    return mix(day, ${vec(FAINT)} + (${vec(WARM)} * a.r + ${vec(COOL)} * a.g) * under, night * (1.0 - 0.6 * flash));
  }`;

export class Weather {
  constructor(scene) {
    this.kind = 'grey'; this.want = KINDS.grey; this.live = false; this.forecast = null; this.fetched = -Infinity; this.asking = null; this.now = { ...KINDS.grey }; this.strike = -99; this.next = 5; this.t = 0;
    this.eye = { value: new THREE.Vector3() }; this.sky = { low: { value: new THREE.Color() }, high: { value: new THREE.Color() }, cloud: { value: new THREE.Color() }, cover: { value: 0 }, moved: { value: new THREE.Vector2() }, sunShows: LIGHT.sunShows, sunWay: LIGHT.sunWay, sunTint: LIGHT.sunTint };
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 12), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.BackSide, depthTest: false, depthWrite: false, uniforms: { ...this.sky, eye: this.eye },
      vertexShader: 'uniform vec3 eye; out vec3 way; void main() { way = position; gl_Position = projectionMatrix * viewMatrix * vec4(position + eye, 1.0); }',
      fragmentShader: `in vec3 way; out vec4 light; uniform vec3 low; uniform vec3 high; uniform vec3 cloud; uniform float cover; uniform vec2 moved; ${NOISE} ${HALO}
        void main() { vec3 d = normalize(way); vec3 c = mix(low, high, smoothstep(0.03, 0.6, d.y));
          c = mix(halo(c, d), min(vec3(1.0), sunTint * vec3(1.12, 1.0, 0.95)), sunShows * smoothstep(-0.02, 0.03, sunWay.y) * smoothstep(0.99965, 0.9998, dot(d, sunWay)));
          if (cover > 0.0 && d.y > 0.02) { vec2 p = d.xz / (d.y + 0.12) * 1.6 + moved; float n = dapple(p) * 0.5 + dapple(p * 2.1 + 7.0) * 0.27 + dapple(p * 4.3 + 3.0) * 0.15 + dapple(p * 9.1) * 0.08; c = mix(c, cloud * mix(vec3(1.0), sunTint, lateness() * 0.5), smoothstep(0.82 - cover * 0.7, 1.0 - cover * 0.7, n) * smoothstep(0.03, 0.22, d.y)); }
          light = vec4(c, 1.0); }` }));
    this.dome.frustumCulled = false; this.dome.renderOrder = -10; this.dome.visible = false; scene.add(this.dome);

    const { night, flash, clock, lampLight, lampTop, lampAt } = LIGHT, shared = { eye: this.eye, night, flash, clock, lampLight, lampTop, lampAt }, seeds = (n) => Float32Array.from({ length: n * 3 }, (_, i) => Math.random() * BOX[i % 3]);
    const glass = { glslVersion: THREE.GLSL3, transparent: true, depthWrite: false }, drops = seeds(DROPS), ends = new Float32Array(DROPS * 6), which = new Float32Array(DROPS * 2);
    for (let n = 0; n < DROPS; n++) { ends.set(drops.subarray(n * 3, n * 3 + 3), n * 6); ends.set(drops.subarray(n * 3, n * 3 + 3), n * 6 + 3); which[n * 2 + 1] = 1; }
    const lines = new THREE.BufferGeometry(); lines.setAttribute('position', new THREE.BufferAttribute(ends, 3)); lines.setAttribute('end', new THREE.BufferAttribute(which, 1));
    this.rainAt = { value: new THREE.Vector3() }; this.streak = { value: new THREE.Vector3() };
    this.rain = new THREE.LineSegments(lines, new THREE.ShaderMaterial({ ...glass, uniforms: { ...shared, drift: this.rainAt, streak: this.streak },
      vertexShader: `in float end; uniform vec3 streak; out vec4 tint; ${FALL} void main() { vec3 p = around(position + drift); float d = distance(p, eye); tint = vec4(shine(p, vec3(0.8, 0.84, 0.88)), 0.42 * smoothstep(0.6, 2.0, d) * (1.0 - smoothstep(7.0, 14.0, d))); gl_Position = projectionMatrix * viewMatrix * vec4(p - streak * end, 1.0); }`,
      fragmentShader: 'in vec4 tint; out vec4 light; void main() { light = tint; }' }));
    const dots = new THREE.BufferGeometry(); dots.setAttribute('position', new THREE.BufferAttribute(seeds(FLAKES), 3)); this.snowAt = { value: new THREE.Vector3() }; this.lines = { value: 240 };
    this.snow = new THREE.Points(dots, new THREE.ShaderMaterial({ ...glass, uniforms: { ...shared, drift: this.snowAt, lines: this.lines },
      vertexShader: `uniform float lines; out vec4 tint; ${FALL} void main() { float own = fract(position.x * 7.3 + position.z * 3.1); vec3 p = around(position + drift * (0.75 + 0.5 * own) + vec3(sin(clock * 0.9 + own * 40.0), 0.0, cos(clock * 0.7 + own * 70.0)) * 0.35); float d = distance(p, eye);
        tint = vec4(shine(p, vec3(0.95, 0.96, 0.98)), 0.9 * smoothstep(0.4, 1.2, d) * (1.0 - smoothstep(8.0, 14.0, d))); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); gl_PointSize = clamp(lines * (0.018 + 0.016 * own) / d, 1.0, lines / 50.0); }`,
      fragmentShader: 'in vec4 tint; out vec4 light; void main() { light = tint; }' }));
    for (const m of [this.rain, this.snow]) { m.frustumCulled = false; m.renderOrder = 6; m.visible = false; scene.add(m); }
  }

  // The next kind of weather, or the one before.
  turn(way = 1) { this.live = false; this.pick(ORDER[(ORDER.indexOf(this.kind) + way + ORDER.length) % ORDER.length]); }
  pick(kind, as = KINDS[kind]) { this.kind = kind; this.want = as; }

  // The weather in Eslöv right now, by the forecast of SMHI for this hour. When it is turned off, the weather stays as it is. False if it did not load.
  // Null if somebody chose another weather before it came.
  async follow(live) {
    this.live = live; if (!live) return null;
    await this.ask(); if (!this.live) return null;
    this.live = this.look(); return this.live;
  }
  ask() { return this.asking ??= this.load().finally(() => { this.asking = null; }); }
  async load() {
    this.fetched = this.time();
    try { const r = await fetch(SOURCE, { referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(10000) }); if (!r.ok) throw new Error(`status ${r.status}`); const json = await r.json(); if (readForecast(json, this.time())) this.forecast = json; } catch (err) { console.warn('no weather:', err.message); }
  }
  look() { const w = readForecast(this.forecast, this.time()); if (w) this.pick(w.name, w); return !!w; }
  time() { return Date.now(); }
  cold() { return false; }                                   // is it winter? the page says so
  thunder() {}                                               // the page makes the sound: (seconds until it is heard, how loud)

  // Before anything is drawn: the weather moves towards what it should be.
  step(dt) {
    this.t += dt; const n = this.now, w = this.want, soft = 1 - Math.exp(-dt / 1.8), slow = 1 - Math.exp(-dt / 4), to = (a, b, k) => a + (b - a) * k;
    if (this.live && this.t > (this.looked ?? 0) + 20) { this.looked = this.t; this.look(); if (this.time() - this.fetched > HALF_HOUR) this.ask(); }      // the old forecast does until there is a new one
    for (const k of ['day', 'dark', 'top', 'topDark', 'air']) n[k] = n[k].map((v, j) => to(v, w[k][j], soft));
    for (const k of ['cover', 'sun', 'sight', 'near', 'rain', 'snow']) n[k] = Math.abs(w[k] - n[k]) < 0.002 ? w[k] : to(n[k], w[k], soft);
    const lies = Math.max(w.white, !w.rain && (Number.isFinite(w.temperature) ? w.temperature <= 1 : this.cold()) ? n.white : 0);      // snow that has fallen stays while it freezes, until it rains
    for (const [k, v] of [['wet', w.wet], ['white', lies]]) n[k] = Math.abs(v - n[k]) < 0.004 ? v : to(n[k], v, slow);
    const [bx, bz] = blows(w); n.blow = [to(n.blow?.[0] ?? bx, bx, soft), to(n.blow?.[1] ?? bz, bz, soft)]; n.wind = Math.hypot(...n.blow);
    if (w.thunder && (this.next -= dt) < 0) { this.next = 9 + Math.random() * 16; this.strike = this.t; const far = 0.5 + Math.random() * 3.5; this.power = 1 - far / 6; this.thunder(far, this.power); }
    const age = this.t - this.strike; LIGHT.flash.value = CALM ? 0 : (age < 0.07 ? 1 : age < 0.14 ? 0.2 : age < 0.45 ? 0.75 * (1 - (age - 0.14) / 0.31) : 0) * (this.power ?? 0);
    LIGHT.air.value.set(...n.air); LIGHT.wet.value = n.wet; LIGHT.white.value = n.white;
  }

  // When the colour of the sky is known: puts everything around the eyes. `night` goes from 0 to 1, `lines` is the height of the picture in pixels.
  show(dt, { eye, sky, night, dim, indoors, lines }) {
    const n = this.now, S = this.sky, e = night * night * (3 - 2 * night), [bx, bz] = n.blow, f = LIGHT.flash.value; this.eye.value.copy(eye); this.lines.value = lines; LIGHT.skyLight.value.copy(sky);
    S.low.value.copy(sky); S.high.value.setRGB(...n.top.map((v, j) => Math.min(1, (v + (n.topDark[j] - v) * e) / 255 * dim[j] + f * 0.3))); S.sunShows.value = n.sun; S.cover.value = n.cover; S.cloud.value.setRGB(...[226, 229, 232].map((v, j) => (v + ([24, 26, 34][j] - v) * e) / 255)); S.moved.value.x -= bx * dt * 0.004; S.moved.value.y -= bz * dt * 0.004;
    this.dome.visible = n.cover > 0.01 || n.sun > 0.01 || n.top.some((v, j) => Math.abs(v - n.day[j]) > 1);
    const wrap = (v, by) => { v.x = (v.x + by[0] * dt) % BOX[0]; v.y = (v.y + by[1] * dt) % BOX[1]; v.z = (v.z + by[2] * dt) % BOX[2]; }, falls = [bx * 0.55, -9, bz * 0.55]; wrap(this.rainAt.value, falls); this.streak.value.set(...falls).multiplyScalar(0.05);
    this.snowAt.value.x += bx * 0.4 * dt; this.snowAt.value.y -= 1.3 * dt; this.snowAt.value.z += bz * 0.4 * dt;
    this.rain.visible = n.rain > 0.02 && !indoors; this.rain.geometry.setDrawRange(0, Math.round(DROPS * Math.min(1, n.rain)) * 2); this.snow.visible = n.snow > 0.02 && !indoors; this.snow.geometry.setDrawRange(0, Math.round(FLAKES * Math.min(1, n.snow)));
  }
}
