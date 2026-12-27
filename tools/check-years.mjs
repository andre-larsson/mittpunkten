// Checks every year that one can travel to, and the travelling itself.   npm run map && npm test
// tools/check.mjs looks much closer at 1998, which is the year that has been looked into.

import { readFileSync, existsSync } from 'node:fs';
import * as THREE from 'three';
import { openPack } from '../src/pack.js';
import { World } from '../src/world.js';
import { Gate } from '../src/gates.js';
import { nearestIn, R } from './check-walks.mjs';
import { pointInRing } from './geo.mjs';

let failed = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++; };
const read = (path) => JSON.parse(readFileSync(path)), load = (year) => { const f = readFileSync(`public/map/${year}/eslov.bin`); return openPack(f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength)); };
const index = read('data/years/index.json'), lives = read('data/years/lives.json'), made = read('public/map/years.json'), packs = new Map(), towns = new Map();
const during = (year, [first, last]) => (first ?? 0) <= year && year <= (last ?? 9999);

check(JSON.stringify(made.years) === JSON.stringify(index.years) && made.years.some((y) => y.year === made.start) && made.years.every((y, n) => !n || y.year > made.years[n - 1].year), `years to go to: ${made.years.map((y) => y.year).join(', ')}, the oldest first, and it begins in ${made.start}`);
for (const { year } of index.years) { packs.set(year, load(year)); towns.set(year, read(`data/work/town-${year}.json`)); }

// What must be there in some years and not in others: a name of a place, and the first and the last year.
const NAMES = [['Eslövs stationshus', null, null], ['Eslövs kyrka', null, null], ['Nya Vattentornet', 1968, null], ['Sporthall', 1973, null], ['Eslövs Stadshus', 1982, null]];
for (const { year, says } of index.years) {
  const pack = packs.get(year), town = towns.get(year), ids = new Set(town.buildings.map((h) => h.id)), roads = new Set(town.roads.map((r) => r.id)), all = new Set([...ids, ...roads, ...town.areas.map((a) => a[0])]), b = pack.bounds;
  let broken = 0, bare = 0; for (const key of Object.keys(pack.tiles)) { const t = pack.tile(...key.split(',').map(Number)); if (t.walls.length % 4 || t.wall?.pos.length % 9 || t.ground.some((h) => Math.abs(h) > 5000)) broken++; const [x, z] = key.split(',').map((n) => (Number(n) + 0.5) * pack.tileSize); if (!t.cover && x > b.west && x < b.east && z > b.north && z < b.south) bare++; }
  check(pack.year === year && broken === 0 && bare === 0 && says && existsSync(`public/map/${year}/plan.json`), `${year}: ${Object.keys(pack.tiles).length} whole tiles with a ground, ${ids.size} houses, and a map`);
  let outer = 0; for (const key of Object.keys(pack.tiles)) if (key.split(',').some((n) => Math.abs((Number(n) + 0.5) * pack.tileSize) > 1000)) { const p = pack.tile(...key.split(',').map(Number)).plants ?? []; for (let n = 4; n < p.length; n += 5) if (!p[n]) outer++; }
  check(outer > 4000, `${year}: ${outer} trees outside the centre`);
  const wrong = NAMES.filter(([name, ...stood]) => during(year, stood) !== pack.places.some((p) => p.name === name)).map(([name]) => name); check(!wrong.length, `${year}: ${wrong.length ? `wrong about ${wrong.join(', ')}` : 'the places that had been built, and no others'}`);
  const early = year < 1998 ? Object.entries(lives.first).filter(([id, first]) => first > year && all.has(id)).map(([id]) => id) : []; check(!early.length, `${year}: nothing is there before its time${early.length ? `, but for ${early.slice(0, 8).join(', ')}` : ''}`);
  const lost = [...lives.houses.map((h) => [`added-${h.id}`, h.stood, ids]), ...lives.roads.map((r) => [r.id, r.stood, roads]), ...lives.areas.map((a) => [a.id, a.stood, new Set(town.areas.map((q) => q[0]))])], off = lost.filter(([id, stood, list]) => list.has(id) !== during(year, stood)); check(!off.length, `${year}: ${lost.filter(([, stood]) => during(year, stood)).length} houses, streets, woods, ponds and fields that are gone today${off.length ? `, wrong about ${off.slice(0, 8).map(([id]) => id).join(', ')}` : ''}`);
  // Sand pitches and the like: nine in ten square metres are the kind that lives.json says, apart from trees and houses.
  const pitches = lives.grounds.filter((g) => during(year, g.stood)), unlike = pitches.filter(({ outer, holes = [], cover }) => {
    let right = 0, all = 0; const [xs, zs] = [0, 1].map((n) => outer.map((p) => p[n])), T = pack.tileSize;
    for (let x = Math.ceil(Math.min(...xs)) + 0.5; x < Math.max(...xs); x++) for (let z = Math.ceil(Math.min(...zs)) + 0.5; z < Math.max(...zs); z++) {
      if (!pointInRing([x, z], outer) || holes.some((h) => pointInRing([x, z], h))) continue;
      const i = Math.floor(x / T), k = Math.floor(z / T), c = pack.tile(i, k).cover[Math.floor(z - k * T) * T + Math.floor(x - i * T)]; if (c === 3 || c === 9) continue; all++; if (c === cover) right++;
    } return !all || right < all * 0.9;
  }).map((g) => g.what); check(!unlike.length, `${year}: ${pitches.length} sand pitches and courts have the right ground${unlike.length ? `, but not ${unlike.join(', ')}` : ''}`);

  const world = new World(new THREE.Scene(), pack), nearest = nearestIn(world), tight = [];
  for (const p of [pack.spawn, ...pack.places]) { world.update(p.x, p.z, 200); if (nearest(p.x, p.z) < R || p.x < b.west || p.x > b.east || p.z < b.north || p.z > b.south) tight.push(p.name ?? 'the start'); } check(!tight.length, `${year}: one can stand at the start and at ${pack.places.length} places${tight.length ? `, but not at ${tight.join(', ')}` : ''}`);
  // Down in the tunnel from its first lamp towards the east: out where there is a way out, or into the wall behind the last stairs.
  const T = pack.tunnel, at = (s) => [T.at[0] + T.along[0] * s, T.at[1] + T.along[1] * s]; let [x, z] = at(2), y = T.floor; world.update(x, z, 200);
  for (let n = 0; n < 2000; n++) { [x, z] = world.push(x + T.along[0] * 0.04, z + T.along[1] * 0.04, R, y); y = world.floor(x, z, y); } const got = (x - T.at[0]) * T.along[0] + (z - T.at[1]) * T.along[1];
  check(year < 1974 ? T.end < 43 && got < T.end && got > T.end - 1 && y === T.floor : got > T.end + 1, `${year}: the tunnel ${year < 1974 ? 'ends in a wall' : 'leads out'} after ${T.end} m, and a walk through it comes ${got.toFixed(1)} m`);
}

// A house that stood in two of the years looks the same in both. Told by the walls that lie on the very same spot.
const paint = (year) => { const out = new Map(); for (const key of Object.keys(packs.get(year).tiles)) { const w = packs.get(year).tile(...key.split(',').map(Number)).wall; for (let n = 0; w && n < w.pos.length; n += 9) out.set(`${key} ${w.pos.subarray(n, n + 9).join()}`, w.kind[n / 3 * 4] % 16 + 100 * w.col[n] + 1e5 * w.col[n + 1]); } return out; };
const base = paint(1998);
for (const { year } of index.years.filter((y) => y.year !== 1998)) { let both = 0, same = 0; for (const [spot, look] of paint(year)) if (base.has(spot)) { both++; if (base.get(spot) === look) same++; } check(both > 20000 && same / both > 0.97, `${year}: ${(same / both * 100).toFixed(1)}% of the ${both} pieces of wall that also stand in 1998 look as they do then`); }

// Travelling: nothing of the town that one leaves may stay behind.
const scene = new THREE.Scene(), world = new World(scene, packs.get(1998)), move = (year) => { const pack = packs.get(year); world.enter(pack); world.update(-60, -400, 400); world.gates = pack.gates.map((g) => new Gate(scene, world, g)); return [scene.children.length, world.ground(-30, -655).toFixed(2), world.gates.length, world.triangles].join(); };
world.update(-60, -400, 400); world.gates = packs.get(1998).gates.map((g) => new Gate(scene, world, g)); const trip = [...index.years.map((y) => y.year), 1957, 2026, 1973].map((year) => [year, move(year)]);
check(trip.every(([year, seen]) => trip.every(([y, s]) => y !== year || s === seen)) && new Set(trip.map(([, s]) => s)).size === index.years.length, `going back and forth between the years gives the same town each time, with ${trip.slice(0, index.years.length).map(([year, s]) => `${s.split(',')[1]} m in ${year}`).join(', ')} at the crossing on Norregatan`);

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
