// The slowest check: from every place in 16 directions, 40 seconds each at walking pace, into whatever is
// in the way. The places have nothing to do with each other, so each gets a thread of its own.

import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { openPack } from '../src/pack.js';
import { World } from '../src/world.js';

export const R = 0.32;                                       // how wide a walker is
export const nearestIn = (world) => (x, z) => {
  let best = Infinity;
  for (const t of world.around(x, z)) for (let n = 0, w = t.walls; n < w.length; n += 4) {
    const dx = w[n + 2] - w[n], dz = w[n + 3] - w[n + 1], u = Math.max(0, Math.min(1, ((x - w[n]) * dx + (z - w[n + 1]) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - w[n] - dx * u, z - w[n + 1] - dz * u));
  }
  return best;
};

function walks(place) {
  const file = readFileSync('public/map/1998/eslov.bin'), world = new World(new THREE.Scene(), openPack(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength))), nearest = nearestIn(world);
  world.update(place.x, place.z, 300);
  const open = nearest(place.x, place.z); let closest = Infinity, stuck = 0;
  for (let dir = 0; dir < 16; dir++) {
    let x = place.x, z = place.z;
    const a = dir * Math.PI / 8;
    for (let step = 0; step < 2400; step++) {
      [x, z] = world.push(x + Math.sin(a) * 0.04, z - Math.cos(a) * 0.04, R);
      if (step % 200 === 0) world.update(x, z, 300);
      closest = Math.min(closest, nearest(x, z));
    }
    if (Math.hypot(x - place.x, z - place.z) < 3) stuck++;
  }
  return { open, closest, stuck };
}

// The results come in the order of the places.
export async function walkAll(places) {
  const out = [], rest = places.map((p, n) => [p, n]);
  const one = (place) => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: { x: place.x, z: place.z } }); w.once('message', ok); w.once('error', no); w.once('exit', (code) => no(new Error(`a walk ended without a result (${code})`))); });
  await Promise.all([...Array(Math.max(1, Math.min(places.length, availableParallelism() - 1)))].map(async () => { while (rest.length) { const [p, n] = rest.shift(); out[n] = await one(p); } }));
  return out;
}

if (!isMainThread && workerData?.x !== undefined) parentPort.postMessage(walks(workerData));
