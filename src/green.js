// Trees, bushes and the ground between the houses.

import * as THREE from 'three';

// Rings of corners, from the bottom up, joined to a closed shape. A ring is [height, radius, colour].
function lathe(rings, sides, out) {
  const at = (ring, i) => { const a = (i % sides) / sides * 2 * Math.PI; return [Math.sin(a) * ring[1], ring[0], Math.cos(a) * ring[1]]; };
  for (let n = 0; n + 1 < rings.length; n++) for (let i = 0; i < sides; i++) {
    const [lo, hi] = [rings[n], rings[n + 1]], side = 0.86 + 0.2 * Math.sin((i + 0.5) / sides * 2 * Math.PI + 2.4);      // lit from the south-west, like the houses
    const put = (ring, k) => { out.pos.push(...at(ring, k)); out.col.push(...ring[2].map((c) => c * side / 255)); };
    if (lo[1] > 0) { put(lo, i); put(lo, i + 1); put(hi, i); }
    if (hi[1] > 0) { put(lo, i + 1); put(hi, i + 1); put(hi, i); }
  }
}

// A trunk, limbs and twigs for the winter: each is a thin blade, wide where it begins and sharp at its tip. The thick ones are two that cross.
function branches(out) {
  const luck = (n) => Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1, V = (...v) => new THREE.Vector3(...v);
  const limb = (from, to, wide, colour, thick = true) => {
    const way = to.clone().sub(from).normalize(), one = V().crossVectors(way, Math.abs(way.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0)).normalize(), two = V().crossVectors(way, one);
    for (const side of thick ? [one, two] : [one]) { const a = from.clone().addScaledVector(side, wide), b = from.clone().addScaledVector(side, -wide); for (const p of [a, b, to, b, a, to]) { out.pos.push(p.x, p.y, p.z); out.col.push(...colour.map((c) => c / 255)); } }
  };
  limb(V(0, 0.3, 0), V(0.05, 0.98, 0.04), 0.055, [82, 72, 60]);
  for (let n = 0; n < 8; n++) {
    const a = n * 2.4 + luck(n), y = 0.3 + n * 0.065, far = 0.92 - n * 0.075, tip = V(Math.sin(a) * far, y + (0.17 + luck(n + 9) * 0.12) * (1 - n * 0.1), Math.cos(a) * far), root = V(0, y, 0); limb(root, tip, 0.032, [80, 71, 60]);
    for (let k = 0; k < 4; k++) { const from = root.clone().lerp(tip, 0.35 + k * 0.17), b = a + (k % 2 ? 0.9 : -0.9) + luck(n * 7 + k) * 0.5, l = 0.36 - k * 0.04; limb(from, from.clone().add(V(Math.sin(b) * l, (0.1 + luck(n * 5 + k) * 0.08) * (1 - n * 0.07), Math.cos(b) * l)), 0.018, [88, 79, 68], false); }
  }
}

// `leaf` tells src/light.js what a corner is: 0 wood, 1 the crown of a tree, 2 its bare branches, 3 a bush. The branches come last, so that they can be left out in summer.
function shape(parts, bare = false) {
  const out = { pos: [], col: [] }, leaf = [], g = new THREE.BufferGeometry(), mark = (kind) => { while (leaf.length < out.pos.length / 3) leaf.push(kind); };
  for (const [rings, sides, kind] of parts) { lathe(rings, sides, out); mark(kind); }
  if (bare) { g.userData.full = leaf.length; branches(out); mark(2); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(out.col, 3)); g.setAttribute('leaf', new THREE.Float32BufferAttribute(leaf, 1));
  return g;
}

// One metre high and one metre in radius; every tree stretches it to its own size.
export const treeShape = () => shape([
  [[[0, 0.085, [70, 60, 50]], [0.36, 0.06, [82, 72, 60]]], 4, 0],
  [[[0.2, 0, [40, 50, 36]], [0.3, 0.62, [46, 58, 40]], [0.52, 1, [66, 82, 54]], [0.8, 0.74, [84, 100, 66]], [1, 0, [98, 114, 76]]], 6, 1],
], true);
export const bushShape = () => shape([[[[0, 0.8, [40, 50, 36]], [0.6, 1, [62, 78, 50]], [1, 0.25, [84, 100, 66]], [1, 0, [84, 100, 66]]], 5, 3]]);

export function plantRows(data, kind) {
  const out = [];
  for (let n = 0; n < data.length; n += 5) if (data[n + 4] === kind) out.push([data[n] / 100, data[n + 1] / 100, data[n + 2] / 100, data[n + 3] / 100]);
  return out;
}

// One pixel for a square metre, each a little lighter or darker than the next.
export function coverTexture(cells, size, colours, i, k) {
  const px = new Uint8Array(size * size * 4);
  for (let n = 0; n < cells.length; n++) {
    const [r, g, b, vary] = colours[cells[n]]; let h = Math.imul(n + 1, 374761393) ^ Math.imul(i * 31 + k * 57 + 7, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
    const d = ((h >>> 0) / 4294967296 - 0.5) * 2 * vary;
    px[n * 4] = r + d; px[n * 4 + 1] = g + d; px[n * 4 + 2] = b + d; px[n * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(px, size, size);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
