// Day and night, the street lamps, and what lives in the tunnel. The rules of
// the tunnel are in src/gloson.js; here they get light, shape and sound.

import * as THREE from 'three';
import { LIGHT } from './light.js';
import { Lamps } from './lamps.js';
import { Gloson } from './gloson.js';
import { Sound } from './sound.js';

const DAY = [168, 172, 172], DARK = [13, 15, 21], BLINK = (t) => (Math.abs(Math.sin(Math.floor(t * 21) * 91.3) * 4753.5) % 1 > 0.42 ? 1 : 0.25);

// The sow, looking along -z. Low and heavy, a metre and a half at the ridge.
function makeSow() {
  const all = new THREE.Group(), paint = new THREE.MeshBasicMaterial({ vertexColors: true }), PALE = [204, 198, 184], PINK = [170, 132, 122], BONE = [226, 218, 190], HORN = [58, 52, 48];
  const part = (g, c, at, size = [1, 1, 1], turn = [0, 0, 0]) => {
    g = g.index ? g.toNonIndexed() : g; g.scale(...size); g.rotateX(turn[0]); g.rotateY(turn[1]); g.rotateZ(turn[2]); g.computeVertexNormals(); const n = g.attributes.normal.array, col = []; for (let i = 0; i < n.length; i += 3) { const s = 0.62 + 0.3 * n[i + 1] + 0.12 * n[i]; col.push(...c.map((v) => v * s / 255)); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); const m = new THREE.Mesh(g, paint); m.position.set(...at); all.add(m); return m;
  };
  const ball = () => new THREE.IcosahedronGeometry(1, 1);
  part(ball(), PALE, [0, 0.82, 0.2], [0.42, 0.44, 0.95]); part(ball(), PALE, [0, 0.9, -0.45], [0.4, 0.46, 0.55]); part(ball(), PALE, [0, 0.84, 0.85], [0.38, 0.4, 0.42]);
  part(ball(), PALE, [0, 0.84, -1.05], [0.25, 0.28, 0.36]); part(new THREE.CylinderGeometry(0.1, 0.17, 0.42, 7), PALE, [0, 0.74, -1.42], [1, 1, 1], [-Math.PI / 2, 0, 0]); part(new THREE.CylinderGeometry(0.115, 0.115, 0.05, 7), PINK, [0, 0.74, -1.65], [1, 1, 1], [Math.PI / 2, 0, 0]);
  for (const k of [-1, 1]) { part(new THREE.ConeGeometry(0.12, 0.3, 4), PINK, [k * 0.2, 1.14, -0.95], [1, 1, 0.4], [-0.5, 0, -k * 0.5]); part(new THREE.ConeGeometry(0.028, 0.2, 5), BONE, [k * 0.13, 0.76, -1.5], [1, 1, 1], [-0.35, 0, -k * 0.35]); }
  for (let n = 0; n < 13; n++) { const u = n / 12, h = 0.16 + 0.2 * Math.sin(u * Math.PI); part(new THREE.ConeGeometry(0.075, h, 4), HORN, [0, 1.22 + 0.13 * Math.sin(u * Math.PI) + h / 2 - 0.08, -0.85 + u * 1.85], [0.4, 1, 1], [0.35, 0, 0]); }      // the saw
  const legs = [[-0.2, -0.5], [0.2, -0.5], [-0.2, 0.75], [0.2, 0.75]].map(([x, z]) => { const g = new THREE.BoxGeometry(0.13, 0.62, 0.15); g.translate(0, -0.31, 0); return part(g, PALE.map((v) => v * 0.8), [x, 0.62, z]); });
  const px = new Uint8Array(32 * 32 * 4); for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { const r = Math.min(1, Math.hypot(x - 15.5, y - 15.5) / 15.5), v = (1 - r) ** 2 * 255; px.set([v, v * 0.62, v * 0.24, 255], (y * 32 + x) * 4); }
  const soft = new THREE.DataTexture(px, 32, 32); soft.needsUpdate = true; const eyes = new THREE.Group(), core = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.82, 0.5), fog: false }), glow = new THREE.SpriteMaterial({ map: soft, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  for (const k of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 5), core), s = new THREE.Sprite(glow); e.position.set(k * 0.14, 1.03, -1.24); s.position.set(k * 0.15, 1.05, -1.3); s.name = 'glow'; eyes.add(e, s); }
  all.add(eyes); all.visible = false; return { all, paint, legs, glow, eyes: eyes.children.filter((q) => q.name === 'glow'), stride: 0 };
}

export class Night {
  constructor({ scene, renderer, world, player, pack, sky, say, black, cross }) {
    Object.assign(this, { scene, world, player, pack, sky, say, black, cross }); this.want = 0; this.lamps = new Lamps(renderer, scene); this.sound = null; this.mute = false; this.stride = 0; this.read = false; this.returns = null; this.clock = 0;
    const t = this.t = pack.tunnel; if (!t) return;
    LIGHT.tunnelAt.value.set(...t.at, ...t.along); LIGHT.tunnelEnd.value = t.end; t.tubes.forEach(([s, works], n) => LIGHT.tubes.value[n].set(s, works, works));
    this.event = new Gloson(t); this.sow = makeSow(); scene.add(this.sow.all);
  }
  get dark() { return this.want === 1; }
  toggle() { this.want = 1 - this.want; }
  // The browser only lets sound begin after a click or a key.
  wake() { if (this.sound) { this.sound.ctx.resume?.(); return; } try { this.sound = new Sound(new AudioContext()); } catch { /* the walk goes on without sound */ } }
  silence() { this.mute = !this.mute; this.sound?.out.gain.setTargetAtTime(this.mute ? 0 : 0.7, this.sound.ctx.currentTime, 0.05); return this.mute; }

  spot(s, o) { const { at, along: [ux, uz] } = this.t; return [at[0] + ux * s - uz * o, at[1] + uz * s + ux * o]; }
  local(x, z) { const { at, along: [ux, uz] } = this.t; return [(x - at[0]) * ux + (z - at[1]) * uz, -(x - at[0]) * uz + (z - at[1]) * ux]; }
  high(s, o, y) { const [x, z] = this.spot(s, o); return [x, y, z]; }

  update(dt, now, fog) {
    const L = LIGHT, p = this.player, t = now / 1000; this.clock += dt; L.clock.value = t % 1000; L.night.value += Math.max(-dt / 5, Math.min(dt / 5, this.want - L.night.value)); const night = L.night.value, e = night * night * (3 - 2 * night);
    this.sky.setRGB(...DAY.map((v, j) => (v + (DARK[j] - v) * e) / 255)); this.scene.fog.color.copy(this.sky);
    if (this.event) this.tunnel(dt, t, night);
    this.lamps.update(dt, now, p, { night, fog, version: this.world.version, gather: () => [...this.world.tiles.values()].flatMap((q) => q.lamps ?? []) });
    if (this.sound) {
      const n = this.lamps.nearest, s = this.sound; s.listen([p.x, p.height, p.z], p.yaw); let lamp = n && !p.indoors ? n.i / (1 + (n.d / 5) ** 2) : 0;
      if (p.indoors && this.event && p.y < -1) { const [a] = this.local(p.x, p.z); lamp = Math.max(...L.tubes.value.map((q) => q.y / (1 + ((q.x - a) / 4) ** 2))) * 0.7; }
      s.mood({ night, indoors: p.indoors, lamp }); if (Math.floor(p.stride / 0.75) !== this.stride) { this.stride = Math.floor(p.stride / 0.75); if (!p.fast && p.speed > 0.4) s.step(p.indoors); }
    }
  }

  tunnel(dt, t, night) {
    const p = this.player, T = this.t, g = this.event, S = this.sound, [s, o] = this.local(p.x, p.z), under = p.indoors && p.y < T.floor + 1 && s > -1.5 && s < T.end + 1 && !p.ghost, sow = this.sow, ear = (a, y = T.low) => this.high(a, 0, y);
    if (under && Math.min(...T.notes.map((n) => Math.abs(n - s))) < 1.6 && !(this.readAt > this.clock - 25)) { this.readAt = this.clock; this.read = true; this.say('A note on the wall: “To whoever walks here tonight. Cross your legs if she comes.”   [hold C]', 8); }
    for (const what of g.step(dt, { s, under, night: this.want === 1 && night > 0.9, crossed: p.crossed })) {
      if (what === 'hush') S?.train();
      else if (what === 'tube') S?.tubeOut(ear(g.at));
      else if (what === 'lit') S?.tubeOn(ear(g.at));
      else if (what === 'eyes') { S?.snort(this.high(g.from, 0, T.floor + 0.8)); this.side = null; }
      else if (what === 'run') { S?.snort(this.high(g.from, 0, T.floor + 0.8)); if (!this.read) this.say('Hold C to cross your legs.', 4); }
      else if (what === 'passed') { S?.saw(this.high(s, 0, T.floor + 1)); this.scratch(this.side ?? 1); this.lamps.dark = () => true; this.returns = null; }
      else if (what === 'caught') { S?.saw(this.high(s, 0, T.floor + 1)); this.black(1, 0.12); this.say('', 0); }
      else if (what === 'woke') { const [x, z] = this.spot(T.bench[0] + 0.55, T.bench[1]), [ux, uz] = T.along; p.place({ x, z, yaw: Math.atan2(-ux, -uz) }); this.read = false; this.readAt = -99; this.black(0, 2.5); this.say('04:12. You wake on a bench in the station hall. One trouser leg is slit from the hem to the hip.', 8); }
    }
    // The tubes, and the last one that will not go out.
    const busy = ['hush', 'eyes', 'run', 'passed'].includes(g.state), last = busy && g.off === g.out.length - 1 ? g.out.at(-1) : -1; LIGHT.dim.value = g.dim; g.tubes.forEach((v, n) => { LIGHT.tubes.value[n].y = v * (n === last ? 0.75 * BLINK(t) : 1); });
    // She herself.
    const w = g.sow; sow.all.visible = Boolean(w); if (w) {
      const d = Math.sign(g.to - g.from), near = Math.abs(w.s - s); if (this.side === null) this.side = o > 0 ? Math.max(-1.45, o - 1.15) : Math.min(1.45, o + 1.15);
      const aim = g.state === 'eyes' ? 0 : near < 5 && (g.held > 0 || g.state === 'passed') ? this.side : g.state === 'passed' ? this.side : o; w.aside += (aim - w.aside) * Math.min(1, dt * 7);
      const [x, z] = this.spot(w.s, w.aside), [ux, uz] = T.along, was = sow.stride; sow.stride += w.v * dt; const gait = sow.stride * 3.6; sow.all.position.set(x, T.floor + Math.abs(Math.sin(gait)) * 0.09 * Math.min(1, w.v / 3), z); sow.all.rotation.set(Math.sin(gait) * 0.07 * Math.min(1, w.v / 3), Math.atan2(-ux * d, -uz * d), 0);
      sow.legs.forEach((l, n) => { l.rotation.x = Math.sin(gait + (n < 2 ? 0 : 2.4) + (n % 2) * 0.5) * 0.75 * Math.min(1, w.v / 3); });
      const lamp = T.tubes[g.out.at(-1)][0]; sow.paint.color.setScalar(0.07 + 0.75 * LIGHT.tubes.value[g.out.at(-1)].y / (1 + ((w.s - lamp) / 3) ** 2)); for (const q of sow.eyes) q.scale.setScalar(0.5 + near * 0.022);      // one sees them from far off
      sow.glow.opacity = g.state === 'eyes' ? Math.min(1, g.clock * 1.2) : 1;
      if (Math.floor(was / 0.62) !== Math.floor(sow.stride / 0.62)) S?.hoof(this.high(w.s, w.aside, T.floor), Math.min(1, 0.4 + w.v / 10));
    }
    this.cross(['eyes', 'run'].includes(g.state) || (under && night > 0.9 && this.read && !g.done));
    // She put out the lamps of the whole town. They come back when the player is up in the street again, from far away towards here.
    if (this.lamps.dark && this.want === 0) { this.lamps.dark = null; this.returns = null; }
    if (this.lamps.dark && !p.indoors && p.y > -1.6 && g.done) { this.returns ??= t; const wide = 170; this.lamps.dark = (l) => (t - this.returns) < 3 + 11 * (1 - Math.min(1, Math.hypot(l.x - p.x, l.z - p.z) / wide)); if (t - this.returns > 15) this.lamps.dark = null; }
  }

  // What she leaves behind: one long scratch in the floor.
  scratch(o) {
    if (this.mark) return; const pos = [], T = this.t, y = T.floor + 0.012; let was = null;
    for (let s = 1.5; s < T.end - 1; s += 0.55) { const c = o + Math.sin(s * 1.7) * 0.02 + Math.sin(s * 0.31) * 0.12, w = 0.016 + 0.014 * Math.abs(Math.sin(s * 2.3)), q = [this.spot(s, c - w), this.spot(s, c + w)]; if (was) for (const [x, z] of [was[0], was[1], q[1], was[0], q[1], q[0]]) pos.push(x, y, z); was = q; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); this.mark = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.1, 0.085, 0.065), side: THREE.DoubleSide })); this.scene.add(this.mark);
  }
}
