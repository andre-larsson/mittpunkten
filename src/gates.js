// Level crossings: red and yellow barriers, a cross and lamps on each side of the
// track. The white lamp blinks when the way is free, the red ones when it is not.
// What the barriers of Eslöv looked like in 1998 is a guess: this is the common
// Swedish kind with half barriers.

import * as THREE from 'three';
import { nightly } from './light.js';

const RED = [150, 44, 38], YELLOW = [196, 166, 60], POST = [150, 150, 146], BLACK = [30, 30, 32], GREY = [104, 104, 102];

function boxes(list) {
  const pos = [], col = [];
  for (const { at: [x, y, z], size: [w, h, d], colour, tilt = 0 } of list) {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.rotateZ(tilt); g.translate(x, y, z);
    const n = g.attributes.normal.array, p = g.attributes.position.array; pos.push(...p);
    for (let i = 0; i < n.length; i += 3) { const s = (0.72 + 0.28 * Math.max(0, n[i + 1])) + Math.abs(n[i]) * 0.1; for (const c of colour) col.push(c * s / 255); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
}

// Seen by a driver who comes towards it: the post stands on the right, and the boom reaches out to the left, along -x. The driver looks along -z.
const post = () => boxes([
  { at: [0, 0.45, 0], size: [0.42, 0.9, 0.5], colour: GREY }, { at: [0.35, 1.6, 0], size: [0.1, 3.2, 0.1], colour: POST },
  { at: [0.35, 2.95, 0.08], size: [1.1, 0.16, 0.04], colour: YELLOW, tilt: 0.6 }, { at: [0.35, 2.95, 0.08], size: [1.1, 0.16, 0.05], colour: YELLOW, tilt: -0.6 },
  ...[-1, 1].flatMap((s) => [-1, 1].map((e) => ({ at: [0.35 + e * 0.38, 2.95 + e * s * 0.26, 0.09], size: [0.26, 0.17, 0.06], colour: RED, tilt: s * 0.6 }))),
  { at: [0.35, 2.12, 0.08], size: [0.56, 0.62, 0.06], colour: BLACK },
]);
const boom = (length) => boxes(Array.from({ length: Math.ceil(length / 0.5) }, (_, n) => ({ at: [-0.25 - n * 0.5, 0, 0.05], size: [0.5, 0.11, 0.05], colour: n % 2 ? YELLOW : RED })));

export class Gate {
  constructor(scene, world, { name, x, z, dx, dz, width, back }) {
    this.name = name; this.x = x; this.z = z; this.down = 0; this.want = 0; this.closed = null; this.parts = [];
    const paint = nightly(new THREE.MeshBasicMaterial({ vertexColors: true }), 'gate'), lamp = (c) => new THREE.MeshBasicMaterial({ color: new THREE.Color(...c.map((v) => v / 255)) }), dot = new THREE.CircleGeometry(0.1, 8);
    this.lamps = { white: lamp([60, 60, 58]), left: lamp([60, 22, 20]), right: lamp([60, 22, 20]) }; this.booms = []; this.segments = [];
    for (const s of [1, -1]) {                               // one for each way the traffic comes
      const tx = dx * s, tz = dz * s, side = width / 2 + 0.9, px = x - tx * back - tz * side, pz = z - tz * back + tx * side, group = new THREE.Group(), length = width / 2 + 0.6;
      group.position.set(px, world.ground(px, pz) - 0.03, pz); group.rotation.y = Math.atan2(-tx, -tz);
      group.add(new THREE.Mesh(post(), paint)); const b = new THREE.Mesh(boom(length), paint); b.position.y = 0.98; group.add(b); this.booms.push(b);
      for (const [mat, lx, ly] of [[this.lamps.left, 0.2, 2.26], [this.lamps.right, 0.5, 2.26], [this.lamps.white, 0.35, 1.98]]) { const m = new THREE.Mesh(dot, mat); m.position.set(lx, ly, 0.12); group.add(m); }
      group.traverse((m) => m.layers.enable(1)); scene.add(group); this.parts.push(group); this.segments.push(px, pz, px + tz * length, pz - tx * length); this.half = length;
    }
  }

  leave(scene) { for (const group of this.parts) { scene.remove(group); group.traverse((m) => m.geometry?.dispose()); } }

  // `want` is 1 to lower the barriers and 0 to raise them. It takes about six seconds.
  update(dt, now) {
    this.down += Math.max(-dt / 6, Math.min(dt / 6, this.want - this.down));
    for (const b of this.booms) b.rotation.z = -(1 - this.down) * 1.45;
    this.closed = this.down > 0.75 ? this.segments : null;
    const busy = this.want || this.down > 0.02, tick = now / 1000;
    this.lamps.white.color.setRGB(...(!busy && tick % 1.5 < 0.75 ? [0.92, 0.92, 0.88] : [0.22, 0.22, 0.21]));
    this.lamps.left.color.setRGB(...(busy && tick % 1 < 0.5 ? [0.95, 0.16, 0.1] : [0.24, 0.08, 0.07])); this.lamps.right.color.setRGB(...(busy && tick % 1 >= 0.5 ? [0.95, 0.16, 0.1] : [0.24, 0.08, 0.07]));
  }
}
