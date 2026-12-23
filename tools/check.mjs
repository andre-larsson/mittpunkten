// Checks the built map pack without a browser.   npm run map && npm test

import { gridRef, gridBox } from '../src/grid.js';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { openPack } from '../src/pack.js';
import { World } from '../src/world.js';
import { Player } from '../src/player.js';
import { Gate } from '../src/gates.js';

import { MATERIALS, BAYS } from '../src/looks.js';
let failed = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++; };

const file = readFileSync('public/map/eslov.bin');
const pack = openPack(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
const keys = Object.keys(pack.tiles);
check(keys.length > 500, `${keys.length} tiles in the pack`);

let triangles = 0, walls = 0, streets = 0, bad = 0, strange = 0, corners = 0; const seen = new Set(['stairwindow']);      // the shader puts that one above every stair door
for (const key of keys) {
  const [i, k] = key.split(',').map(Number), t = pack.tile(i, k);
  for (const m of [t.area, t.line, t.solid]) { if (m.pos.length % 9 || m.col.length !== m.pos.length) bad++; triangles += m.pos.length / 9; }
  if (t.wall) {                                              // every wall must point at things that exist, and have bays of a human size
    const w = t.wall, n = w.pos.length / 3; triangles += n / 3; corners += n;
    if (n % 3 || w.col.length !== n * 3 || w.spot.length !== n * 2 || [w.size, w.kind, w.extra].some((a) => a.length !== n * 4)) bad++;
    for (let c = 0; c < n * 4; c += 4) {
      if (w.kind[c] % 16 >= MATERIALS.length || w.kind[c + 1] >= BAYS.length || w.kind[c + 2] >= BAYS.length || w.extra[c] >= BAYS.length || !w.size[c] || !w.size[c + 1] || !w.size[c + 2]) strange++;
      seen.add(BAYS[w.kind[c + 1]]).add(BAYS[w.kind[c + 2]]).add(BAYS[w.extra[c]]);
    }
  }
  if (t.walls.length % 4 || t.streets.length % 5) bad++;
  for (let n = 4; n < t.streets.length; n += 5) if (!t.names[t.streets[n]]) bad++;
  walls += t.walls.length / 4; streets += t.streets.length / 5;
}
check(bad === 0, 'every tile has whole triangles, walls and street names');
check(strange === 0 && corners > 100000 && BAYS.every((b) => seen.has(b)), `${corners / 3} wall triangles with a known material, and all ${BAYS.length} kinds of bays in use${BAYS.every((b) => seen.has(b)) ? '' : ', except ' + BAYS.filter((b) => !seen.has(b))}`);
check(triangles > 150000, `${triangles} triangles, ${walls} collision walls, ${streets} named street pieces`);

let mapped = 0, odd = 0, trees = 0, bushes = 0;
for (const key of keys) {
  const [i, k] = key.split(',').map(Number), t = pack.tile(i, k);
  if (t.cover) { mapped++; if (t.cover.length !== pack.tileSize ** 2 || t.cover.some((c) => c === 0 || c >= pack.cover.length)) odd++; }
  for (let n = 0; n < (t.plants?.length ?? 0); n += 5) { const [x, z, h, r, kind] = t.plants.subarray(n, n + 5); if (kind) bushes++; else trees++; if (Math.abs(x) > 10000 || Math.abs(z) > 10000 || h < 50 || h > 4500 || r < 50 || r > 900) odd++; }
}
check(odd === 0 && (!pack.year || (mapped >= 100 && trees > 3000)), `${mapped} tiles have a mapped ground, with ${trees} trees and ${bushes} bushes of a sensible size`);

const b = pack.bounds, inside = (p) => p.x > b.west && p.x < b.east && p.z > b.north && p.z < b.south;
check(b.east - b.west > 4500 && b.south - b.north > 4500, `the box is ${Math.round(b.east - b.west)} m by ${Math.round(b.south - b.north)} m`);
check(pack.places.length >= 5 && pack.places.every(inside), `${pack.places.length} places, all inside the box`);

// Walking: nobody may end up closer to a wall than their own radius.
const world = new World(new THREE.Scene(), pack), R = 0.32;
const nearest = (x, z) => {
  let best = Infinity;
  for (const t of world.around(x, z)) for (let n = 0, w = t.walls; n < w.length; n += 4) {
    const dx = w[n + 2] - w[n], dz = w[n + 3] - w[n + 1], u = Math.max(0, Math.min(1, ((x - w[n]) * dx + (z - w[n + 1]) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - w[n] - dx * u, z - w[n + 1] - dz * u));
  }
  return best;
};
let closest = Infinity, stuck = 0;
for (const place of [pack.spawn, ...pack.places]) {
  world.update(place.x, place.z, 300);
  check(nearest(place.x, place.z) > 1, `open ground at ${place.name || 'the start'} (${nearest(place.x, place.z).toFixed(1)} m to the nearest wall)`);
  for (let dir = 0; dir < 16; dir++) {                       // 16 directions, 40 seconds each at walking pace
    let x = place.x, z = place.z;
    const a = dir * Math.PI / 8;
    for (let step = 0; step < 2400; step++) {
      [x, z] = world.push(x + Math.sin(a) * 0.04, z - Math.cos(a) * 0.04, R);
      if (step % 200 === 0) world.update(x, z, 300);
      closest = Math.min(closest, nearest(x, z));
    }
    if (Math.hypot(x - place.x, z - place.z) < 3) stuck++;
  }
}
check(closest > R - 0.02, `160 walks into walls: never closer than ${closest.toFixed(2)} m`);
check(stuck === 0, `${stuck} walks went nowhere`);

// The ground and the bridges: a walker follows a road under the railway, and the track over the road.
let holes = 0, spans = [];
for (const key of keys) {
  const [i, k] = key.split(',').map(Number), t = pack.tile(i, k), n = Math.sqrt(t.ground?.length ?? 0), cx = (i + 0.5) * pack.tileSize, cz = (k + 0.5) * pack.tileSize;
  if (!Number.isInteger(n) || n < 2 || t.ground.some((h) => Math.abs(h) > 3000)) holes++;
  for (let q = 0; q < (t.decks?.length ?? 0); q += 7) spans.push([...t.decks.subarray(q, q + 7)].map((v, j) => v / 100 + (j < 4 ? (j % 2 ? cz : cx) : 0)));
}
check(holes === 0, `${keys.length} tiles have a ground, ${spans.length} railway bridges stand on it`);
function walk(points, y0 = null) {                           // steers from point to point at walking pace, and gives the heights on the way
  const p = Object.assign(Object.create(Player.prototype), { world, bounds: pack.bounds, keys: new Set(['KeyW']), stick: { x: 0, y: 0 }, pitch: 0, stride: 0 }), out = [];
  p.place({ x: points[0][0], z: points[0][1] }); world.update(p.x, p.z, 300); p.place({ x: p.x, z: p.z }); if (y0 !== null) p.y = y0;
  for (const [x, z] of points.slice(1)) for (let step = 0; Math.hypot(x - p.x, z - p.z) > 0.6; step++) {
    if (step > 4000) return { out, stuck: [p.x, p.z] };
    p.yaw = Math.atan2(p.x - x, p.z - z); p.update(1 / 30); out.push(p.y); if (step % 100 === 0) world.update(p.x, p.z, 300);
  }
  return { out };
}
if (pack.year) {
  const under = { 'Trehäradsvägen, main line': [[-150, 596], [-107, 607], [-60, 616]], 'Trehäradsvägen, east': [[50, 636], [98, 642], [150, 628]], Östergatan: [[21, -186.5], [71, -180], [101, -175.5]] };
  for (const [name, points] of Object.entries(under)) {
    const { out, stuck } = walk(points), over = Math.min(...spans.filter((s) => Math.hypot((s[0] + s[2]) / 2 - points[1][0], (s[1] + s[3]) / 2 - points[1][1]) < 25).map((s) => Math.min(s[4], s[5])));
    check(!stuck && over - 0.9 - Math.min(...out) > 2.2 && Math.max(...out.slice(1).map((h, n) => Math.abs(h - out[n]))) < 0.25, `${name}: a walk under the railway, down to ${Math.min(...out).toFixed(1)} m with the track at ${over.toFixed(1)} m${stuck ? `, stuck at ${stuck.map(Math.round)}` : ''}`);
  }
  let fell = 0;
  for (const [ax, az, bx, bz, ya, yb] of spans) { const l = Math.hypot(bx - ax, bz - az), u = [(bx - ax) / l, (bz - az) / l], { out, stuck } = walk([[ax - u[0] * 3, az - u[1] * 3], [bx + u[0] * 3, bz + u[1] * 3]]); if (stuck || Math.min(...out) < Math.min(ya, yb) - 0.8) fell++; }
  check(fell === 0, `${spans.length} walks along the track over a bridge, ${fell} fell or got stuck`);
  for (const g of pack.gates) {                              // a closed barrier stops a walker, an open one does not
    world.update(g.x, g.z, 300); const gate = new Gate(new THREE.Scene(), world, g), t = [g.x - g.dx * 25, g.z - g.dz * 25], side = [-g.dz * g.width / 4, g.dx * g.width / 4], from = [t[0] + side[0], t[1] + side[1]], to = [g.x + g.dx * 25 + side[0], g.z + g.dz * 25 + side[1]];
    world.gates = [gate]; gate.want = 1; gate.down = 1; gate.update(0, 0); const shut = walk([from, to]).stuck; gate.want = 0; gate.down = 0; gate.update(0, 0); const free = !walk([from, to]).stuck; world.gates = [];
    check(shut && free, `${g.name}: the barrier ${shut ? 'stops' : 'does NOT stop'} a walker when it is down${free ? '' : ', and also when it is up'}`);
  }
}

// The town grid: the review page has its own copy, and every spot must come back to its square.
const gridPart = (f) => /\/\/ <grid>[\s\S]*?\/\/ <\/grid>/.exec(readFileSync(f, 'utf8'))?.[0];
check(gridPart('src/grid.js') && gridPart('src/grid.js') === gridPart('tools/review/index.html'), 'the review page has the same grid as the game');
let astray = 0;
for (let x = -2595; x < 2600; x += 37) for (let z = -2795; z < 2600; z += 41) { const b = gridBox(gridRef(x, z)); if (!b || x < b[0] || x >= b[2] || z < b[1] || z >= b[3]) astray++; }
check(astray === 0 && gridRef(0, 0) === 'N15-00' && gridRef(-2601, 0) === '' && gridBox('Norregatan') === null, `grid squares: ${astray} spots astray, the station is at ${gridRef(0, 0)}`);
let indoors = 0, tried = 0;
for (let x = -900; x < 900; x += 150) for (let z = -900; z < 900; z += 150) {      // going to a square must not end in a wall
  world.update(x, z, 300); const [a, b] = world.openSpot(x, z); tried++;
  if (nearest(a, b) < 0.75 || Math.hypot(a - x, b - z) > 80) indoors++;
}
check(indoors === 0, `${tried} squares visited, ${indoors} landed in a wall`);
const street = world.findStreet('smalandsv');
check(street && (world.update(street.x, street.z, 300), world.street(street.x, street.z)) === 'Smålandsvägen', 'a street is found by the start of its name');

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
