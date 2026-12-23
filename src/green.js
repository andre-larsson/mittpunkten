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

function shape(...parts) {
  const out = { pos: [], col: [] }, g = new THREE.BufferGeometry();
  for (const [rings, sides] of parts) lathe(rings, sides, out);
  g.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(out.col, 3));
  return g;
}

// One metre high and one metre in radius; every tree stretches it to its own size.
export const treeShape = () => shape(
  [[[0, 0.085, [70, 60, 50]], [0.36, 0.06, [82, 72, 60]]], 4],
  [[[0.2, 0, [40, 50, 36]], [0.3, 0.62, [46, 58, 40]], [0.52, 1, [66, 82, 54]], [0.8, 0.74, [84, 100, 66]], [1, 0, [98, 114, 76]]], 6],
);
export const bushShape = () => shape([[[0, 0.8, [40, 50, 36]], [0.6, 1, [62, 78, 50]], [1, 0.25, [84, 100, 66]], [1, 0, [84, 100, 66]]], 5]);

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
