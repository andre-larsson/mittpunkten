// Checks the built map pack without a browser.   npm run map && npm test

import { Blackout } from '../src/tunnel.js';
import { gridRef, gridBox } from '../src/grid.js';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { openPack } from '../src/pack.js';
import { World } from '../src/world.js';
import { findPlaces, groupPlaces } from '../src/placelist.js';
import { footing, Streets, distance, horizon, RAYS } from '../src/surroundings.js';
import { Player } from '../src/player.js';
import { sunHeight, sunPlace, afternoon, darkness, clockTime } from '../src/sun.js';
import { SEASONS, ORDER as TURNS, lookOf, seasonOf, onDate, dateOf } from '../src/season.js';
import { treeShape } from '../src/green.js';
import { lookFromSun } from '../src/shadows.js';
import { KINDS, ORDER, SYMBOLS, readForecast, windWords, blows } from '../src/forecast.js';
import { Gate } from '../src/gates.js';
import { walkAll, nearestIn, R } from './check-walks.mjs';

import { MATERIALS, BAYS, FRAMES, ACCENTS, HEADS, EAVES } from '../src/looks.js';
import { WORDS } from '../src/roomlooks.js';
let failed = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++; };

const file = readFileSync('public/map/1998/eslov.bin');
const pack = openPack(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
const keys = Object.keys(pack.tiles);
const starts = [pack.spawn, ...pack.places], walking = walkAll(starts);      // begun now, looked at further down
check(keys.length > 500, `${keys.length} tiles in the pack`);

let triangles = 0, walls = 0, streets = 0, bad = 0, strange = 0, corners = 0; const trims = [new Set(), new Set(), new Set()], seen = new Set(['stairwindow']);      // the shader puts that one above every stair door
for (const key of keys) {
  const [i, k] = key.split(',').map(Number), t = pack.tile(i, k);
  for (const m of [t.area, t.line, t.solid]) { if (m.pos.length % 9 || m.col.length !== m.pos.length) bad++; triangles += m.pos.length / 9; }
  if (t.wall) {                                              // every wall must point at things that exist, and have bays of a human size
    const w = t.wall, n = w.pos.length / 3; triangles += n / 3; corners += n;
    if (n % 3 || w.col.length !== n * 3 || w.spot.length !== n * 2 || [w.size, w.kind, w.extra, w.trim].some((a) => a.length !== n * 4)) bad++;
    for (let c = 0; c < n * 4; c += 4) {
      if (w.kind[c] % 16 >= MATERIALS.length || w.kind[c + 1] >= BAYS.length || w.kind[c + 2] >= BAYS.length || w.extra[c] >= BAYS.length || !w.size[c] || !w.size[c + 1] || !w.size[c + 2]) strange++;
      const [frame, accent, head, eaves] = [w.trim[c] % 16, w.trim[c] >> 4, w.trim[c + 1] % 8, w.trim[c + 1] >> 5]; if (frame >= Object.keys(FRAMES).length || accent >= Object.keys(ACCENTS).length || head >= HEADS.length || eaves >= EAVES.length) strange++;
      trims[0].add(frame); trims[1].add(head); trims[2].add(eaves);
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

check(trims[0].size > 6 && trims[1].size === HEADS.length && trims[2].size === EAVES.length, `the fronts have ${trims[0].size} colours of window frames, ${trims[1].size - 1} ways to trim a window and ${trims[2].size} kinds of eaves`);

// The fronts that the plan of 1984 counted have as many windows and storeys as it says, and what a photo shows is told with its source.
{
  const { fronts, rows } = JSON.parse(readFileSync('data/work/fronts.json')), off = fronts.filter((f) => f.off), wrong = fronts.filter((f) => !f.off && f.got !== f.want), tall = rows.filter(([, want, got]) => got !== want);
  check(fronts.length > 90 && off.length <= 10 && !wrong.length, `${fronts.length - off.length - wrong.length} street fronts have the number of windows that was counted in 1984, ${off.length} no longer have the outline they had then${wrong.map((f) => ` ${f.house} ${f.street} ${f.got} for ${f.want}`)}`);
  check(rows.length > 90 && tall.length <= 1, `${rows.length - tall.length} of ${rows.length} houses in the plan have as many storeys as it says`);
  const { houses, sources } = JSON.parse(readFileSync('data/years/1998-fronts.json')), names = { head: HEADS, eaves: EAVES, frame: Object.keys(FRAMES), accent: Object.keys(ACCENTS) }, all = Object.entries(houses).flatMap(([id, list]) => list.map((h) => [id, h]));
  const loose = all.filter(([, h]) => !h.seen || !h.from?.length || h.from.some((name) => !sources[name]) || Object.entries(names).some(([key, list]) => h.trim?.[key] && !list.includes(h.trim[key])));
  check(all.length > 5 && !loose.length, `${all.length} fronts follow photos, each with a source${loose.map(([id]) => ` not ${id}`)}`);
}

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
const world = new World(new THREE.Scene(), pack), nearest = nearestIn(world);
let closest = Infinity, stuck = 0;
for (const [n, r] of (await walking).entries()) {
  check(r.open > 1, `open ground at ${starts[n].name || 'the start'} (${r.open.toFixed(1)} m to the nearest wall)`);
  closest = Math.min(closest, r.closest); stuck += r.stuck;
}
check(closest > R - 0.02, `160 walks into walls: never closer than ${closest.toFixed(2)} m`);
check(stuck === 0, `${stuck} walks went nowhere`);

// The same step drives the camera and sound, even at a different frame rate.
{
  const trial = (hz, run, hill = 0, blocked = false) => {
    const world = { ground: () => 0, floor: (x, z) => -z * hill, push: (x, z) => [x, blocked ? 0 : z] };
    const p = Object.assign(Object.create(Player.prototype), { world, bounds: pack.bounds, keys: new Set(['KeyW']), stick: { x: 0, y: 0 } });
    if (run) p.keys.add('ShiftLeft');
    p.place({ x: 0, z: 0 });
    let count = 0;
    for (let i = 0; i < hz * 10; i++) { p.update(1 / hz); if (p.contact) count++; }
    const speed = p.speed;
    p.keys.clear(); p.update(1 / hz);
    return { count, speed, stopped: !p.contact && !p.speed };
  };
  const walk = trial(60, false), run = trial(60, true);
  check(walk.count === 19 && trial(30, false).count === walk.count && Math.abs(walk.speed - 1.45) < 0.001 && walk.stopped, 'walking cadence at 30 and 60 frames per second, silent on release');
  check(run.count === 33 && trial(30, true).count === run.count && Math.abs(run.speed - 4.5) < 0.001 && trial(60, false, 0.2).speed < walk.speed && !trial(60, false, 0, true).count, 'longer running strides, slower uphill, no steps against a wall');
}
{
  const edges = [[4, -5, 0, 10], [-3, -5, 0, 10]], streets = new Streets([{ edges }]);
  const row = horizon({ x: 0, z: 0, h: 5 }, streets);
  check(row[0] === 4 && row[RAYS / 2] === 3 && row[RAYS / 4] === 17 && distance(edges, 0, 0, 1, 0, 12) === 4, 'lamp and sound meet the same wall, including across the angular seam');
  const tile = { cover: [1, 4, 6, 8] }, area = { size: 2, tiles: new Map([['0,0', tile]]), around: () => [tile] };
  const step = (x, z) => footing(area, { x, z, y: 0, height: 1.65 }).floor;
  check([step(0, 0), step(1, 0), step(0, 1), step(1, 1)].join() === 'grass,asphalt,gravel,water', 'walking samples the square metre underfoot');
  tile.line = { pos: [-100, 0, -100, 100, 0, -100, -100, 0, 100], col: [124, 122, 118] };
  check(step(0.1, 0.1) === 'paving', 'a paved path takes precedence over grass');
  const { at: [a, b], along: [u, v], floor } = pack.tunnel;
  const x = a + 12 * u, z = b + 12 * v;
  world.update(x, z, 300);
  const under = footing(world, { x, z, y: floor, height: floor + 1.65 });
  check(under.sheltered && under.floor === 'stone', 'the stone floor beneath the railway is sheltered');
}

// The ground and the bridges: a walker follows a road under the railway, and the track over the road.
let holes = 0, spans = [];
for (const key of keys) {
  const [i, k] = key.split(',').map(Number), t = pack.tile(i, k), n = Math.sqrt(t.ground?.length ?? 0), cx = (i + 0.5) * pack.tileSize, cz = (k + 0.5) * pack.tileSize;
  if (!Number.isInteger(n) || n < 2 || t.ground.some((h) => Math.abs(h) > 3000)) holes++;
  for (let q = 0; q < (t.decks?.length ?? 0); q += 7) spans.push([...t.decks.subarray(q, q + 7)].map((v, j) => v / 100 + (j < 4 ? (j % 2 ? cz : cx) : 0)));
}
check(holes === 0, `${keys.length} tiles have a ground, ${spans.length} railway bridges stand on it`);
function walk(points, y0 = null, most = 4000) {                           // steers from point to point at walking pace, and gives the heights on the way
  const p = Object.assign(Object.create(Player.prototype), { world, bounds: pack.bounds, keys: new Set(['KeyW']), stick: { x: 0, y: 0 }, pitch: 0 }), out = [];
  p.place({ x: points[0][0], z: points[0][1] }); world.update(p.x, p.z, 300); p.place({ x: p.x, z: p.z }); if (y0 !== null) p.y = y0;
  for (const [x, z] of points.slice(1)) for (let step = 0; Math.hypot(x - p.x, z - p.z) > 0.6; step++) {
    if (step > most) return { out, stuck: [p.x, p.z] };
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
  // The station: in from the street, down the stairs, through the tunnel, and up at every platform and at the far end.
  const D = JSON.parse(readFileSync(`data/years/${pack.year}-station.json`)), across = (p, y0) => walk(p.map(([s, o]) => W(s, o)), y0).stuck, W = (s, o) => [D.at[0] + D.along[0] * s - D.along[1] * o, D.at[1] + D.along[1] * s + D.along[0] * o], way = (...p) => walk(p.map(([s, o]) => W(s, o)));
  const steady = (out) => Math.max(...out.slice(1).map((h, n) => Math.abs(h - out[n]))) < 0.3, inside = [[-24, 0], [-15.8, 0], [-9, 1], [-7.9, 1], [1.5, 1]], ways = { 'the far end': [[66, 0], [84, -1], [97, -4]] };
  D.stairs.forEach((s, n) => { ways[`the ${D.platforms[n].name} platform`] = [[s, 0], [s, 14.6], [s + (n === 1 ? 1.5 : 0), 40]]; });
  for (const [name, rest] of Object.entries(ways)) { const { out, stuck } = way(...inside, ...rest), last = out.at(-1); check(!stuck && steady(out) && Math.abs(Math.min(...out) - D.tunnel.floor) < 0.05 && (name === 'the far end' ? last > -2 : Math.abs(last - D.top) < 0.05), `from the street through the hall and the tunnel to ${name}: down to ${Math.min(...out).toFixed(1)} m, up to ${last.toFixed(1)} m${stuck ? ', stuck' : ''}`); }
  const kept = [...D.stairs.map((s) => across([[s, 30], [s - 14, 30]])), across([[3.3, 0], [3.3, -9]], -3), across([[20, 0], [20, 9]], -3), across([[-9, -4], [-9, -12]]), across([[7.5, 5], [12, 5]])];
  check(kept.every(Boolean), `nobody walks off a platform or through the walls of the station (${kept.filter(Boolean).length} of ${kept.length} held)`);
  const over = way([34, -3], [35, 0], [34, 3]); check(!over.stuck && Math.min(...over.out) > -0.5, 'over the tunnel the yard carries a walker');
  let fell = 0;
  for (const [ax, az, bx, bz, ya, yb] of spans) { const l = Math.hypot(bx - ax, bz - az), u = [(bx - ax) / l, (bz - az) / l], { out, stuck } = walk([[ax - u[0] * 3, az - u[1] * 3], [bx + u[0] * 3, bz + u[1] * 3]]); if (stuck || Math.min(...out) < Math.min(ya, yb) - 0.8) fell++; }
  check(fell === 0, `${spans.length} walks along the track over a bridge, ${fell} fell or got stuck`);
  for (const g of pack.gates) {                              // a closed barrier stops a walker, an open one does not
    world.update(g.x, g.z, 300); const gate = new Gate(new THREE.Scene(), world, g), t = [g.x - g.dx * 25, g.z - g.dz * 25], side = [-g.dz * g.width / 4, g.dx * g.width / 4], from = [t[0] + side[0], t[1] + side[1]], to = [g.x + g.dx * 25 + side[0], g.z + g.dz * 25 + side[1]];
    world.gates = [gate]; gate.want = 1; gate.down = 1; gate.update(0, 0); const shut = walk([from, to]).stuck; gate.want = 0; gate.down = 0; gate.update(0, 0); const free = !walk([from, to]).stuck; world.gates = [];
    check(shut && free, `${g.name}: the barrier ${shut ? 'stops' : 'does NOT stop'} a walker when it is down${free ? '' : ', and also when it is up'}`);
  }
}

// Stenberget and the stairs at the hotel: up to the top on foot, and nobody goes through a wall or over an edge.
if (pack.year) {
  const L = JSON.parse(readFileSync(`data/years/${pack.year}-landmarks.json`)), jump = (out) => Math.max(...out.slice(1).map((h, n) => Math.abs(h - out[n])));
  const S = L.stenberget, B = (s, o) => [S.at[0] + s, S.at[1] + o], turn = (f, r) => { const a = (270 - f) * Math.PI / 180; return B(Math.cos(a) * r, Math.sin(a) * r); }, mid = (f) => { const n = Math.floor(f / 360), u = Math.max(0, (f % 360 - 300) / 60), at = (k) => S.radii[Math.min(k, 4)] + (S.radii[Math.min(k + 1, 4)] - S.radii[Math.min(k, 4)]) * u * u * (3 - 2 * u); return (at(n) + at(n + 1)) / 2; };
  const up = [B(0.7, 21.5), B(0.7, 15.5), turn(165, 11.7), turn(150, 11.7), turn(135, 11.7), turn(120, 11.7), turn(105, 12), turn(92, 14), turn(65, 14), turn(45, 12.3)]; for (let f = 25; f <= 1350; f += 12) up.push(turn(f, mid(f))); up.push(B(1, 0.6));
  const a = walk(up); check(!a.stuck && jump(a.out) < 0.36 && Math.abs(a.out.at(-1) - S.climb.at(-1)) < 0.05, `Stenberget: from the street up the steps and round to the top, ${a.out[0].toFixed(1)} to ${a.out.at(-1).toFixed(1)} m, the highest step ${jump(a.out).toFixed(2)} m${a.stuck ? `, stuck at ${a.stuck.map((v) => v.toFixed(1))}` : ''}`);
  const H = L.hotel, W = (s, o) => [H.at[0] + H.along[0] * s - H.along[1] * o, H.at[1] + H.along[1] * s + H.along[0] * o], T = H.stairs.top;
  const climbs = [[[0, 27], [0, 1]], [[9.5, 27], [9.5, 2]], [[-9.5, 27], [-9.5, 2]], [[15.5, 26], [15.5, 13], [9.5, 12], [9.5, 3]], [[-15.5, 26], [-15.5, 13], [-9.5, 12], [-9.5, 3]]].map((p) => walk(p.map((q) => W(...q))));
  check(climbs.every((c) => !c.stuck && jump(c.out) < 0.3 && Math.abs(c.out.at(-1) - T) < 0.05), `the stairs at the hotel: ${climbs.filter((c) => !c.stuck).length} of ${climbs.length} ways up, from ${Math.min(...climbs.map((c) => c.out[0])).toFixed(1)} to ${climbs[0].out.at(-1).toFixed(1)} m`);
  const held = [[[B(1, 0.6), B(1, 9)], S.climb.at(-1)], [[B(0, -17), B(0, -8)]], [[B(-15, 3), B(-7, 3)], 3.4], [[B(14, 4), B(24, 4)], 3.1], [[W(0, 4), W(0, -4)], T], [[W(8, 4), W(15, 4)], T], [[W(3.3, 24), W(3.3, 9)]], [[W(19, 13), W(11, 13)]], [[W(19, 6), W(13, 6)]], [[W(-19, 6), W(-13, 6)]]].map(([p, y]) => walk(p, y ?? null, 450).stuck);      // 36 m on foot, and none of these is longer than 16
  check(held.every(Boolean), `nobody goes through the walls or over the edges there (${held.filter(Boolean).length} of ${held.length} held)`);
}

// The houses that are made by hand: as high as they were measured, closed all round, and nothing grows in them.
if (pack.year) {
  const L = JSON.parse(readFileSync(`data/years/${pack.year}-landmarks.json`)), T = pack.tileSize;
  const tall = { church: ['the church', 30, L.church.top], civicHall: ['Medborgarhuset', 32, L.civicHall.block.wall[0] + 0.55], oldTower: ['the old water tower', 6, L.oldTower.roof.top + 0.5],
    newTower: ['the new water tower', 13, L.newTower.roof.top + 0.25], silo: ['the silo at the railway', 26, L.silo.tower.hut[4]], lostSilo: ['the white silo', 42, L.lostSilo.tower.wall + 0.45], lagerhus: ['Lagerhuset', 27, L.lagerhus.head.top],
    townHall: ['Rådhuset', 23, L.townHall.ridge + 1.25], oldCinema: ['the old cinema', 17, 10.1, [1.35, 12.5]], eastChapel: ['Österkyrkan', 16, L.eastChapel.gable.top + 3.15], westChapel: ['EFS-kyrkan', 18, L.westChapel.front.top + 1.25], lakeFarm: ['Sjöhusgården', 22, L.lakeFarm.chimney[2]], pavilion: ['the pavilion on Föreningstorget', 9, L.pavilion.top] };
  for (const [key, [name, reach, high, [s, o] = [0, 0]]] of Object.entries(tall)) {      // s and o: the middle of the house, where that is not the spot it is measured from
    const { at, along = [1, 0] } = L[key], x = at[0] + along[0] * s - along[1] * o, z = at[1] + along[1] * s + along[0] * o; let top = -Infinity, grown = 0, faces = 0;
    for (let i = Math.floor((x - reach) / T); i <= Math.floor((x + reach) / T); i++) for (let k = Math.floor((z - reach) / T); k <= Math.floor((z + reach) / T); k++) {
      const t = pack.tile(i, k), cx = (i + 0.5) * T, cz = (k + 0.5) * T; for (let n = 0, p = t.roomPos ?? t.room?.pos ?? []; n < p.length; n += 3) if (Math.hypot(p[n] / 100 + cx - x, p[n + 2] / 100 + cz - z) < reach) { top = Math.max(top, p[n + 1] / 100); faces += 1 / 3; }
      for (let n = 0; n < (t.plants?.length ?? 0); n += 5) if (Math.hypot(t.plants[n] / 100 + cx - x, t.plants[n + 1] / 100 + cz - z) < 4) grown++;
    }
    world.update(x, z, 300); const held = [...Array(16)].map((_, n) => { const a = n * Math.PI / 8; return walk([[x + Math.sin(a) * (reach + 12), z + Math.cos(a) * (reach + 12)], [x, z]], null, Math.ceil((reach + 14) * 13)).stuck; }), over = top - high, ground = world.ground(x, z);
    check(Math.abs(over - ground) < 1.2 && !grown && held.every(Boolean), `${name}: ${Math.round(faces)} faces, ${(top - ground).toFixed(1)} m high, ${held.filter(Boolean).length} of 16 walks end outside${grown ? `, ${grown} trees or bushes in it` : ''}`);
  }
  // The wall and the gate of the spirits factory hold, and one can walk round every sculpture but not through it.
  const F = L.spirits, W = (s, o) => [F.at[0] + F.along[0] * s - F.along[1] * o, F.at[1] + F.along[1] * s + F.along[0] * o]; world.update(...W(74, 16), 200);
  const shut = [57, 62, 68, 73, 75.9, 79, 85, 91].map((s) => walk([W(s, F.street + 4), W(s, F.street - 11)], null, 260).stuck), yard = walk([W(97, 3), W(80, 3), W(76, 6)], null, 500);
  check(shut.every(Boolean) && !yard.stuck, `the spirits factory: ${shut.filter(Boolean).length} of ${shut.length} walks from the street end at the wall, and the yard ${yard.stuck ? 'can NOT be reached' : 'is open'} from the south`);
  { const B = L.cinema, V = (s, o) => [B.at[0] + B.along[0] * s - B.along[1] * o, B.at[1] + B.along[1] * s + B.along[0] * o], mid = (B.recess.from[0] + B.recess.from[1]) / 2; world.update(...V(2, 0), 60);
    const into = walk([V(mid, -4), V(mid, B.recess.deep - 0.6)], null, 260), held = [[mid, 7], [7, 5], [10, 4], [-2, 4]].map(([s, o]) => walk([V(s, -3), V(s, o)], null, 260).stuck);
    check(!into.stuck && held.every(Boolean), `the cinema: one ${into.stuck ? 'can NOT' : 'can'} walk up to the doors under the canopy, and ${held.filter(Boolean).length} of ${held.length} walks end at its walls`); }
  for (const { name, at, along: [ux, uz], half: [a, b] } of L.pools) {
    world.update(...at, 80); const V = (s, o) => [at[0] + ux * s - uz * o, at[1] + uz * s + ux * o], held = [[[a + 5, 0], [0, 0]], [[-a - 5, 0], [0, 0]], [[0, b + 5], [0, 0]], [[0, -b - 5], [0, 0]]].map((p) => walk(p.map((q) => V(...q)), null, 500).stuck), rim = [[a + 1, b + 1], [a + 1, -b - 1], [-a - 1, -b - 1], [-a - 1, b + 1], [0, b + 1], [0, -b - 1]].map((q) => world.ground(...V(...q))), tilt = Math.max(...rim) - Math.min(...rim);
    check(held.every(Boolean) && tilt < 0.12, `${name}: ${held.filter(Boolean).length} of 4 walks end at the edge, and the ground round it differs ${(tilt * 100).toFixed(0)} cm`);
  }
  for (const D of L.basins) {      // the pool at Gröna torg: one steps over the rim and down on the floor, from every side
    const c = D.rim.reduce((v, p) => [v[0] + p[0] / D.rim.length, v[1] + p[1] / D.rim.length], [0, 0]); world.update(...c, 80); const base = world.floor(...D.at, world.ground(...D.at) + 0.3), ways = D.rim.map((p, n) => { const q = D.rim[(n + 1) % D.rim.length], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], l = Math.hypot(q[0] - p[0], q[1] - p[1]), out = [(q[1] - p[1]) / l, (p[0] - q[0]) / l]; return l < 4 ? null : walk([[m[0] + out[0] * 2.5, m[1] + out[1] * 2.5], [m[0] - out[0] * 2, m[1] - out[1] * 2]], null, 500); }).filter(Boolean);
    const over = ways.map((w) => Math.max(...w.out.slice(-60)) - base), outside = D.rim.map((p) => world.ground(p[0], p[1]) - base);
    check(ways.every((w) => !w.stuck && Math.abs(w.out.at(-1) - base) < 0.03) && Math.max(...outside) < D.high, `the pool at Gröna torg: ${ways.filter((w) => !w.stuck).length} of ${ways.length} walks lead over the rim to its floor, the rim is ${(Math.max(...over)).toFixed(2)} m over it, and the ground outside ${Math.min(...outside).toFixed(2)} to ${Math.max(...outside).toFixed(2)} m`);
  }
  { const D = L.stage, V = (s, o) => [D.at[0] + D.along[0] * s - D.along[1] * o, D.at[1] + D.along[1] * s + D.along[0] * o], [a, b, front, back] = D.body, m = (D.steps[0] + D.steps[1]) / 2; world.update(...D.at, 80);
    const up = walk([V(m, -4), V(m, front - 0.2), V(m, front + 1.5), V((a + b) / 2, (front + back) / 2)], null, 900), held = [[[1.5, -4], [1.5, 3]], [[a - 4, 4], [3, 4]], [[4, back + 4], [4, 4]], [[b + 6, 3], [b - 2, 3]]].map((p) => walk(p.map((q) => V(...q)), null, 400).stuck);
    check(!up.stuck && Math.abs(up.out.at(-1) - up.out[0] - D.floor) < 0.35 && held.every(Boolean), `the stage by Trollsjön: ${up.stuck ? `NO way up, stuck at ${up.stuck.map((v) => v.toFixed(1))}` : `one can walk up the steps on to it, ${(up.out.at(-1) - up.out[0]).toFixed(2)} m`}, and ${held.filter(Boolean).length} of ${held.length} other ways are shut`); }
  check(!pack.places.some((p) => /bibliotek|museum/i.test(p.name)) && !JSON.parse(readFileSync('public/map/1998/plan.json')).marks.some(([word]) => /museum|bibliotek/i.test(word)), 'no library and no museum yet: both opened in 2000');
  // A hedge may stand close behind one, so a narrower ring will do too.
  for (const { what, name = what, at: [x, z] } of L.sculptures.filter(({ stood: [from, to] }) => from <= pack.year && pack.year <= (to ?? 9999))) {
    world.update(x, z, 60); const on = (r, n) => [x + Math.cos(n * Math.PI / 6) * r, z + Math.sin(n * Math.PI / 6) * r], rings = [4.2, 1.6].map((r) => walk([...Array(13)].map((_, n) => on(r, n)), null, 700)), ring = rings.find((w) => !w.stuck) ?? rings[0], through = [0, 3, 6, 9].map((n) => walk([on(4.2, n), [x, z]], null, 120).stuck);
    check(!ring.stuck && through.every(Boolean), `${name}: ${ring.stuck ? `NO way round it, stuck at ${ring.stuck.map((v) => v.toFixed(1))}` : 'one can walk round it'}, and ${through.filter(Boolean).length} of 4 walks end at it`);
  }
}

// The cemeteries: graves only where there were graves in 1998, and one can walk in and round.
if (pack.year) {
  const { yards } = JSON.parse(readFileSync(`data/years/${pack.year}-graves.json`)), stones = JSON.parse(readFileSync('data/work/things.json', 'utf8')).things.filter(([k]) => k === 'gravestone'), within = ([x, z], r) => { let odd = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > z) !== (r[j][1] > z) && x < (r[j][0] - r[i][0]) * (z - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) odd = !odd; return odd; };
  const rings = yards.flatMap((y) => y.quarters.map((q) => { const { at, along: [ux, uz] } = y.frames[q.frame]; return q.ring.map(([s, o]) => [at[0] + ux * s - uz * o, at[1] + uz * s + ux * o]); })), alone = yards.flatMap((y) => y.single ?? []).map((s) => (Array.isArray(s) ? s : s.at));
  const stray = stones.filter(([, x, z]) => !rings.some((r) => within([x, z], r)) && !alone.some((p) => Math.hypot(p[0] - x, p[1] - z) < 0.2)).length, bare = rings.filter((r) => !stones.some(([, x, z]) => within([x, z], r))).length;
  const empty = [['the field in the south', [[-385, 1335], [-291, 1296], [-203, 1272], [-236, 1458], [-392, 1402]]], ['the lawn west of the chapel', [[-497, 1226], [-468, 1226], [-468, 1318], [-490, 1318]]], ['the north-western lawn at Västra Sallerup', [[-1992, 873], [-1945, 856], [-1935, 878], [-1962, 889], [-1978, 899]]]].map(([name, r]) => [name, stones.filter(([, x, z]) => within([x, z], r)).length]);
  check(stones.length > 2000 && !stray && !bare && empty.every(([, n]) => !n), `the cemeteries: ${stones.length} stones in ${rings.length} quarters, ${stray} outside them, ${bare} quarters without any; ${empty.map(([name, n]) => `${name} has ${n}`).join(', ')}`);
  const ways = [['the main path and the avenue', [[-201, 834], [-212, 940], [-221, 1030], [-233, 1137], [-240, 1212], [-261, 1200], [-297, 1171], [-322, 1150], [-355, 1123]]], ['the paths at Västra Sallerup', [[-1916, 926], [-1931, 888], [-1943, 856]]]].map(([name, line]) => { world.update(...line[0], 500); return [name, walk(line, null, 6000).stuck]; });
  check(ways.every(([, stuck]) => !stuck), `${ways.map(([name, stuck]) => `${name} ${stuck ? `are BLOCKED at ${stuck.map((v) => v.toFixed(1))}` : 'are open'}`).join(', ')}`);
}

// Roofs on posts, and the things that show what a place is for.
const { things, roofs } = JSON.parse(readFileSync('data/work/things.json', 'utf8')), kinds = new Map(); for (const [k] of things) kinds.set(k, (kinds.get(k) ?? 0) + 1);
{
  const w = new World(new THREE.Scene(), pack), rooms = roofs.map((r) => { w.update(r.at[0], r.at[1], 60); return [r.id, r.under - w.ground(...r.at)]; }), odd = rooms.filter(([, h]) => h < 1.9 || h > 7);
  check(!odd.length, `${roofs.length} roofs on posts, ${Math.min(...rooms.map((r) => r[1])).toFixed(1)} to ${Math.max(...rooms.map((r) => r[1])).toFixed(1)} m over the ground${odd.length ? `; odd: ${odd.map(([i, h]) => `${i} ${h.toFixed(1)}`).join(', ')}` : ''}`);
  const things98 = JSON.parse(readFileSync(`data/years/${pack.year}-things.json`)), bare = things98.fuel.filter((f) => { const r = roofs.find((q) => q.id === f.canopy); return !r || things.filter(([k, x, z]) => k === 'petrol pump' && Math.hypot(x - r.at[0], z - r.at[1]) < 20).length < 2; });
  check(!bare.length && kinds.get('price sign') === things98.fuel.length, `${things98.fuel.length} petrol stations with ${kinds.get('petrol pump')} pumps and ${kinds.get('price sign')} price signs`);
  // Shop windows only where there is some evidence: a shop of today close by, a sign that is listed by hand, or a shop front in the plan of 1984.
  const planned = Object.values(JSON.parse(readFileSync(`data/years/${pack.year}-plan84.json`)).houses).flat().flatMap((t) => t.shops ?? []);
  const known = [...JSON.parse(readFileSync(`data/years/${pack.year}-shops.json`)).shops.map((s) => [s[1], s[2]]), ...JSON.parse(readFileSync('public/map/1998/plan.json')).marks.map((m) => [m[1], m[2]])], windows = [BAYS.indexOf('shop'), BAYS.indexOf('shopdoor')]; let fronts = 0, lone = 0;
  for (const key of keys) { const [i, k] = key.split(',').map(Number), q = pack.tile(i, k).wall; if (!q) continue; for (let c = 0; c < q.pos.length / 3; c += 3) if (windows.includes(q.kind[c * 4 + 2])) { fronts++; const x = q.pos[c * 3] / 100 + (i + 0.5) * pack.tileSize, z = q.pos[c * 3 + 2] / 100 + (k + 0.5) * pack.tileSize; if (!known.some((p) => Math.hypot(p[0] - x, p[1] - z) < 110) && !planned.some((p) => Math.hypot(p[0] - x, p[1] - z) < 25)) lone++; } }
  check(fronts > 100 && !lone, `shop windows only near a known shop (${fronts} faces, ${lone} without)`);
  let off = 0, sunk = 0; for (const [, x, z] of things.filter(([k]) => k === 'car' || k === 'petrol pump')) { w.update(x, z, 60); if (!Number.isFinite(w.ground(x, z))) off++; for (const p of pack.places) if (Math.hypot(p.x - x, p.z - z) < 3) sunk++; }
  check(!off && !sunk, `${kinds.get('car')} cars stand on the ground, and none where a walk begins`);
}

// Flying: over the roofs, never into the ground, and down again outside the walls.
{
  const p = Object.assign(Object.create(Player.prototype), { world, bounds: pack.bounds, keys: new Set(), stick: { x: 0, y: 0 }, pitch: 0, gear: 1, fast: false, flying: false }), hold = (codes, seconds) => { p.keys = new Set(codes); for (let n = 0; n < seconds * 30; n++) { p.update(1 / 30); if (n % 30 === 0) world.update(p.x, p.z, 300); } };
  world.update(pack.spawn.x, pack.spawn.z, 300); p.place(pack.spawn); p.fly(); hold(['Space'], 5); const up = p.above; p.fast = true; let deep = 0; hold(['KeyW'], 5); const far = Math.hypot(p.x - pack.spawn.x, p.z - pack.spawn.z);
  p.pitch = -0.6; for (let n = 0; n < 40; n++) { hold(['KeyW'], 0.5); p.yaw += 0.3; deep = Math.max(deep, world.ground(p.x, p.z) - p.y); }
  let walled = 0, low = 0; for (let n = 0; n < 60; n++) { p.place({ x: Math.sin(n * 2.4) * n * 9, z: Math.cos(n * 2.4) * n * 9 }); world.update(p.x, p.z, 300); if (!p.flying) p.fly(); hold(['Space'], 0.5); const inside = p.indoors; p.fly(); hold([], 1); if (!inside && nearest(p.x, p.z) < R - 0.02) walled++; if (Math.abs(p.y - world.floor(p.x, p.z, p.y)) > 0.01) low++; }
  check(Math.abs(up - 40) < 1 && Math.abs(far - 200) < 2 && deep < 1 && !walled && !low, `flying: ${up.toFixed(0)} m up in 5 s, ${far.toFixed(0)} m away in 5 s more, never into the ground, 60 landings with ${walled} in a wall`);
  const paces = [1, 1, 1, -1, -1, -1, -1, -1, 1].map((way) => { p.shift(way); return p.pace; }); check(paces.join() === '80,160,160,80,40,20,1.45,1.45,1.45', `faster and slower: ${paces.join(', ')} m/s`);
}

// The sun over Eslöv: highest at noon by the sun, as high as the season says, and dark or light at the right hours.
{
  const top = (day) => { let best = [-99]; for (let m = 0; m < 1440; m++) { const at = Date.parse(`${day}T00:00Z`) + m * 60000, h = sunHeight(at); if (h > best[0]) best = [h, clockTime(at)]; } return best; }, at = (time) => sunHeight(Date.parse(time)), summer = top('2026-06-21'), winter = top('2026-12-21');
  check(Math.abs(summer[0] - 57.6) < 0.05 && Math.abs(winter[0] - 10.72) < 0.05 && summer[1].startsWith('13:0') && winter[1].startsWith('12:0'), `the sun is ${summer[0].toFixed(1)}° up at ${summer[1]} on midsummer and ${winter[0].toFixed(1)}° at ${winter[1]} in midwinter`);
  check(darkness(at('2026-12-27T12:00Z')) === 0 && darkness(at('2026-12-27T17:00Z')) === 1 && darkness(at('2026-06-21T19:30Z')) < 0.5 && darkness(at('2026-06-21T23:00Z')) === 1 && Math.abs(sunHeight(Date.parse('2000-01-01T12:00Z'), 51.4779, 0) - 15.49) < 0.05, 'day at one in winter and night at six, still light at half past nine on midsummer');
}

// The year: the map as it is painted in summer, no leaves in winter, no jumps from one day to the next, and the sun where it belongs.
{
  const days = Array.from({ length: 366 }, (_, n) => { const d = new Date(Date.UTC(2000, 0, 1 + n)); return [d.getUTCMonth() + 1, d.getUTCDate()]; }), flat = (d) => Object.values(lookOf(d)).flat(3), looks = days.map(flat), jump = Math.max(...looks.map((l, n) => Math.max(...l.map((v, j) => Math.abs(v - looks[(n + 1) % 366][j]))))), bare = days.filter((d) => lookOf(d).leaves === 0), same = lookOf(SEASONS.summer);
  check(flat(SEASONS.summer).every((v, j) => v === (j === 1 || j === 2 ? 0 : 1)) && Object.keys(same).slice(0, 3).join() === 'leaves,litter,blossom' && looks.flat().every((v) => v >= 0 && v < 2.5) && jump < 0.06 && bare.length > 90 && bare.length < 130 && TURNS.every((s) => seasonOf(SEASONS[s]) === s), `the year: summer is the map as it is, the trees are bare for ${bare.length} days, and no day differs from the next by more than ${jump.toFixed(3)}`);
  const noon = TURNS.map((s) => afternoon(SEASONS[s], 2026)), east = sunPlace(Date.parse('2026-06-21T04:00Z')).way, south = sunPlace(Date.parse('2026-12-21T11:05Z')).way, now = Date.parse('2026-12-27T13:04:05Z'), july = onDate(now, [7, 1]);
  check(noon.every((p) => p.way > 195 && p.way < 225) && noon[0].height > 40 && noon[2].height < 12 && east > 50 && east < 75 && Math.abs(south - 180) < 1 && july === Date.parse('2026-07-01T12:04:05Z') && clockTime(july) === clockTime(now) && dateOf(july).join() === '7,1' && onDate(now, [12, 27]) === now, `the sun in the afternoon: ${TURNS.map((s, n) => `${noon[n].height.toFixed(0)}° in ${s}`).join(', ')}, and the clock is the same on another day`);
  const tree = treeShape(), p = tree.attributes.position, leaf = tree.attributes.leaf; let out = 0; for (let n = 0; n < p.count; n++) if (Math.hypot(p.getX(n), p.getZ(n)) > 1.25 || p.getY(n) < 0 || p.getY(n) > 1.05 || (leaf.getX(n) === 2) !== (n >= tree.userData.full)) out++;
  check(!out && tree.userData.full % 3 === 0 && p.count % 3 === 0, `a tree has ${tree.userData.full / 3} triangles in summer and ${(p.count - tree.userData.full) / 3} more for its bare branches, none far outside its crown`);
}

// The eye of the sun: the player is in the middle of its picture, what is on the way to the sun lies in front of them, and what is beside them beside them.
{
  const camera = new THREE.OrthographicCamera(); let off = 0, order = 0; for (let n = 0; n < 200; n++) {
    const high = 2 + n % 55, way = n * 37, h = high * Math.PI / 180, w = way * Math.PI / 180, sun = new THREE.Vector3(Math.sin(w) * Math.cos(h), Math.sin(h), -Math.cos(w) * Math.cos(h)), eye = new THREE.Vector3(n * 13.7 - 900, 1.65, 700 - n * 9.1), at = lookFromSun(camera, eye, sun, 70), spot = (v) => v.clone().applyMatrix4(at);
    const me = spot(eye), roof = spot(eye.clone().addScaledVector(sun, 20)), side = spot(eye.clone().add(new THREE.Vector3(sun.z, 0, -sun.x).normalize().multiplyScalar(35))); off = Math.max(off, Math.abs(me.x - 0.5), Math.abs(me.y - 0.5), Math.abs(roof.x - me.x), Math.abs(roof.y - me.y), Math.abs(Math.abs(side.x - me.x) - 0.25)); if (!(roof.z < me.z && Math.abs(me.z - 0.5) < 1e-3)) order++;
  }
  check(off < 1 / 2048 && !order, `the eye of the sun looks at the player from 200 sides, off by ${(off * 2048).toFixed(2)} of a pixel at most`);
}

// The weather: every symbol of SMHI is a kind that the game knows, and the forecast is read for the right hour.
{
  const row = (time, data) => ({ time, data }), sample = { timeSeries: [row('2026-12-27T13:00:00Z', { symbol_code: 2, air_temperature: 5.9, wind_speed: 5.5, wind_from_direction: 234, visibility_in_air: 9.5 }), row('2026-12-27T14:00:00Z', { symbol_code: 20, air_temperature: 5.5, wind_speed: 9, wind_from_direction: 270, visibility_in_air: 1.5 }), row('2026-12-27T15:00:00Z', { symbol_code: 27, air_temperature: -3, wind_speed: 9999, visibility_in_air: 9999 })] }, at = (time) => readForecast(sample, Date.parse(`2026-12-27T${time}Z`));
  const [first, rain, snow] = ['12:40', '13:10', '14:59'].map(at), [x, z] = blows(rain), odd = SYMBOLS.filter(([name, much, words]) => !KINDS[name] || !ORDER.includes(name) || !words || (much > 0) !== (KINDS[name].rain + KINDS[name].snow > 0));
  check(SYMBOLS.length === 27 && !odd.length && ORDER.length === Object.keys(KINDS).length, `the 27 weather symbols of SMHI are ${ORDER.length} kinds of weather: ${ORDER.map((k) => KINDS[k].words).join(', ')}`);
  check(first.words === 'nearly clear' && rain.words === 'heavy rain' && rain.rain === 1 && rain.sight < KINDS.rain.sight && snow.words === 'heavy snow' && snow.white === 1 && snow.wind === KINDS.snow.wind && at('15:01') === null && readForecast({}, 0) === null && Math.abs(x - 9) < 1e-9 && Math.abs(z) < 1e-9 && windWords(rain) === 'wind 9 m/s from the west', `the forecast is read for its hour: ${[first, rain, snow].map((w) => w.words).join(', then ')}, ${windWords(rain)}`);
}

// Street lamps, and what happens in the tunnel at night.
{
  const { lamps } = JSON.parse(readFileSync('data/work/things.json', 'utf8')), posts = lamps.filter((l) => l[3] < 2), features = JSON.parse(readFileSync('data/work/features.json', 'utf8')), gone = new Set(Object.values(JSON.parse(readFileSync(`data/years/${pack.year}.json`)).gone).flat());
  const cells = new Map(), cell = (x, z) => `${Math.floor(x / 40)},${Math.floor(z / 40)}`; for (const b of features.buildings) if (!gone.has(b.id)) { const x = b.outer.map((p) => p[0]), z = b.outer.map((p) => p[1]); for (let i = Math.floor(Math.min(...x) / 40); i <= Math.max(...x) / 40; i++) for (let k = Math.floor(Math.min(...z) / 40); k <= Math.max(...z) / 40; k++) { const c = `${i},${k}`; if (!cells.has(c)) cells.set(c, []); cells.get(c).push(b); } }
  const within = ([x, z], r) => { let odd = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > z) !== (r[j][1] > z) && x < (r[j][0] - r[i][0]) * (z - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) odd = !odd; return odd; };
  const inside = posts.filter((l) => (cells.get(cell(l[0], l[1])) ?? []).some((b) => within(l, b.outer) && !roofs.some((r) => r.id === b.id))), spots = new Map(); let close = 0; for (const l of posts) { const [i, k] = [Math.floor(l[0] / 10), Math.floor(l[1] / 10)]; for (let a = i - 1; a <= i + 1; a++) for (let b = k - 1; b <= k + 1; b++) for (const q of spots.get(`${a},${b}`) ?? []) if (Math.hypot(q[0] - l[0], q[1] - l[1]) < 6) close++; const c = `${i},${k}`; if (!spots.has(c)) spots.set(c, []); spots.get(c).push(l); }
  check(lamps.length > 2000 && !inside.length && !close, `${lamps.length} street lamps, ${inside.length} inside a house, ${close} too close to another`);
  const T = pack.tunnel, play = (from, way, night = true, upAt = Infinity) => { const g = new Blackout(T), log = []; let s = from, fewest = 99; for (let n = 0; n < 60 * 50; n++) { if (g.state === 'calm') s = Math.max(1, Math.min(T.end - 1, s + way * 2.4 / 60)); log.push(...g.step(1 / 60, { s, under: n / 60 < upAt, night })); fewest = Math.min(fewest, g.tubes.filter(Boolean).length); } return { log, fewest, lit: T.tubes.every(([, works], n) => g.tubes[n] === works) && g.dim === 1 }; };
  const a = play(5, 1), b = play(62, -1), c = play(5, 1, true, 13), d = play(5, 1, false), once = (r) => r.log.filter((w) => w === 'hush').length === 1;
  check([a, b].every((r) => once(r) && r.fewest === 1 && r.lit) && once(c) && c.lit && !d.log.length, 'the tunnel: the lamps go out but one and come back, once a night, sooner for who goes up, never by day');
}

// The drawing of the town, for the map in the game.
const plan = JSON.parse(readFileSync('public/map/1998/plan.json', 'utf8')), ring = (d) => { let x = 0, z = 0; const o = []; for (let n = 0; n < d.length; n += 2) { x += d[n]; z += d[n + 1]; o.push([x / 10, z / 10]); } return o; };
// The Confidence Score: one for everything on the map, with a reason for each answer, and no word of what was looked into gets lost.
if (pack.year) {
  const s = JSON.parse(readFileSync('public/map/1998/confidence.json')), hand = JSON.parse(readFileSync(`data/years/${pack.year}-confidence.json`)), scoreOf = (name) => s.sets[s.houses[Object.keys(s.names).find((n) => s.names[n] === name)][0]][3];
  const bad = s.sets.filter((v) => v.slice(0, 3).some((l) => !(l >= 0 && l <= 3)) || !(v[3] >= 0 && v[3] <= 100) || v.slice(4).some((r) => !s.reasons[r])).length, used = [...s.houses, ...s.roads, ...s.things, ...s.yards].filter(([set]) => !s.sets[set]).length;
  check(s.houses.length === plan.houses.length && s.roads.length === plan.roads.length && s.things.length > 1000 && s.yards.length > 40 && !bad && !used, `the Confidence Score has ${s.houses.length} houses, ${s.roads.length} roads, ${s.yards.length} parts of cemeteries and ${s.things.length} other things, in step with the map`);
  const said = [...Object.values(hand.buildings), ...Object.values(hand.yards), ...hand.spots, ...hand.near].flatMap((h) => hand.questions.map((q) => h[q.key]?.[1]).filter(Boolean)), lost = said.filter((why) => !s.reasons.includes(why));
  check(!lost.length, `all ${said.length} answers written by hand are on the map${lost.length ? `, but not: ${lost.join(' | ')}` : ''}`);
  const phones = s.things.filter(([, k]) => s.kinds[k] === 'Phone box').map(([set]) => s.sets[set][3]).sort((a, b) => b - a), rule = s.houses.filter(([set]) => s.sets[set][2] === 0).length;
  check(scoreOf('Eslövs kyrka') > scoreOf('Lagerhuset') && scoreOf('Lagerhuset') > scoreOf('Sjöhusgården') && phones[0] > phones[1] && phones[1] === 0 && s.squares.M14[0] > s.town[0] && rule > 6000, `it tells the well known from the guessed: the church ${scoreOf('Eslövs kyrka')}, Sjöhusgården ${scoreOf('Sjöhusgården')}, the phone boxes ${phones.join(', ')}, square M14 ${s.squares.M14[0]}, the whole town ${s.town[0]}`);
}
const far = plan.houses.filter((h) => ring(h[0]).some(([x, z]) => Math.abs(x) > 4000 || Math.abs(z) > 4000)).length;
// Every name on the map can be clicked: it tells what it stands for and where that is said.
if (pack.year) {
  const { places } = JSON.parse(readFileSync('public/map/1998/places.json')), names = [...plan.marks.map(([word]) => word), ...pack.places.map((p) => p.name)], mute = places.filter((p) => !p.what.length || !p.links.length || p.links.some(([title, url]) => !title || (url && !/^https:\/\/\S+$/.test(url)))).map((p) => p.name), dull = places.filter((p) => !p.score && p.name !== 'Stora torg').map((p) => p.name);
  check(places.length === names.length && places.every((p, n) => p.name === names[n]) && !mute.length && !dull.length, `the ${places.length} names on the map say what they are and where it is said${mute.length ? `, but not ${mute.join(', ')}` : ''}${dull.length ? `, and there is no score for ${dull.join(', ')}` : ''}`);
}
// A shop that is first known from a map much later than 1998 has no word on its sign, and no place has a name that is newer.
if (pack.year) {
  const { shops } = JSON.parse(readFileSync(`data/years/${pack.year}-shops.json`)), hand = JSON.parse(readFileSync(`data/years/${pack.year}-things.json`)), told = new Set([...Object.values(hand.signs).map((s) => s.word ?? s), ...Object.values(hand.shops)].filter((w) => WORDS[w]).map((w) => WORDS[w][0]));
  const signs = JSON.parse(readFileSync('data/work/things.json')).things.filter(([k]) => /^sign: (?!P$|BUSS$|SKOLA$|DAGHEM$)/.test(k)), late = signs.filter(([k, x, z]) => !told.has(k.slice(6)) && !shops.some((s) => s[0] && s[4] <= 2013 && WORDS[s[0]][0] === k.slice(6) && Math.hypot(s[1] - x, s[2] - z) < 30));
  check(signs.length > 0 && !late.length && !pack.places.some((p) => p.name === 'Eslövshallen'), `${signs.length} houses and shops have a word on their sign, and none is only known from after 2013${late.length ? `, but for ${late.map((t) => t.join(' ')).join(', ')}` : ''}`);
}
// The fire station of 1998 is the old one at Gröna torg, and not that of today far out in the east.
if (pack.year) { const at = plan.marks.filter(([word]) => word === 'Brandstation'); check(at.length === 1 && Math.hypot(at[0][1] + 452, at[0][2] - 417) < 40, `the fire station is at Gröna torg (${at.map((m) => m.slice(1).join(', ')).join(' and ')})`); }
// The food shop at Kvarngränd was being built in 1998: no car park, no sign, no letter box, but one can walk over the ground in front of it.
if (pack.year) {
  const lot = ([, x, z]) => x > 90 && x < 150 && z > 45 && z < 180, there = JSON.parse(readFileSync('data/work/things.json')).things.filter(lot).map(([k]) => k), wrong = there.filter((k) => /^(car|sign|letter)/.test(k)), over = walk([[122, 40], [112, 70], [112, 130], [125, 175]], null, 3000);
  check(!wrong.length && there.includes('pallets') && !plan.marks.some(([, x, z]) => Math.hypot(x - 65, z - 101) < 40 || Math.hypot(x - 216, z - 110) < 40) && !over.stuck, `the building site at Kvarngränd: ${there.join(', ')}${wrong.length ? `, but not ${wrong.join(', ')}` : ''}, ${over.stuck ? `BLOCKED at ${over.stuck.map(Math.round)}` : 'open ground'}`);
}
const spots = plan.houses.map((h) => { const r = ring(h[0]); let a = 0, x = 0, z = 0; r.forEach((p, i) => { const q = r[(i + 1) % r.length], k = p[0] * q[1] - q[0] * p[1]; a += k; x += (p[0] + q[0]) * k; z += (p[1] + q[1]) * k; }); return [x / 3 / a, z / 3 / a, Math.abs(a / 2)]; }).sort((a, b) => a[0] - b[0]);
const twins = spots.filter(([x, z, a], i) => { for (let j = i + 1; j < spots.length && spots[j][0] - x < 1.5; j++) if (Math.abs(spots[j][1] - z) < 1.5 && Math.abs(spots[j][2] - a) < a * 0.03) return true; return false; }); check(!twins.length, `no house is there twice${twins.length ? `, but at ${twins.slice(0, 4).map((t) => t.map(Math.round).join(' ')).join(', ')}` : ''}`);
check(far === 0 && plan.houses.length > 4000 && plan.roads.length > 1500 && plan.names.length > 200, `the map draws ${plan.houses.length} houses, ${plan.roads.length} roads and ${plan.names.length} street names`);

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
// The list on the map: everything with a name is in it, and one ends up outdoors, near the thing.
{
  const groups = groupPlaces({ places: pack.places, marks: plan.marks, named: plan.named, streets: plan.names.map(([name]) => name), street: () => '' }), [start, own, usual, streets] = groups.map(([, list]) => list), all = new Set([...start, ...own, ...usual].map((p) => p.name));
  const lost = plan.marks.filter(([name]) => !all.has(name)).map(([name]) => name), tight = [], found = findPlaces(groups, 'vagskal').flatMap(([, list]) => list.map((p) => p.name)), bad = [];
  check(!lost.length && own.length > 25 && streets.length > 100 && found.includes('Vägskälet') && findPlaces(groups, '').length === 3, `the list of places has ${start.length} to start from, ${own.length} landmarks, ${usual.length} others and ${streets.length} streets${lost.length ? `, but not ${lost.join(', ')}` : ''}`);
  for (const p of [...own, ...usual]) { world.prepare(p.x, p.z); const v = world.viewSpot(p.x, p.z), far = Math.hypot(v.x - p.x, v.z - p.z), ahead = -Math.sin(v.yaw) * (p.x - v.x) - Math.cos(v.yaw) * (p.z - v.z); if (nearest(v.x, v.z) < 0.7 || far > 90 || ahead < far - 0.1) bad.push(`${p.name} (${far.toFixed(0)} m)`); if (p.own && far < 4) tight.push(p.name); }
  check(!bad.length && !tight.length, `from the list one arrives outdoors, looking at the place${bad.length ? `, but not at ${bad.join(', ')}` : ''}${tight.length ? `, and too close to ${tight.join(', ')}` : ''}`);
}
// Without fog the whole town stands, and only what is near has all its detail.
{
  const w = new World(new THREE.Scene(), pack); w.update(0, 0, 10000); const first = w.tiles.size; w.work(1e6); const whole = w.tiles.size, near = w.near().length; w.update(1500, 0, 10000); w.work(1e6);
  const moved = w.near().filter((t) => t.data && Math.hypot(t.cx - 1500, t.cz) > 1100).length, bare = w.near().filter((t) => t.data && !t.small).length; w.update(1500, 0, 180);
  check(first < 130 && whole >= keys.length && near < 130 && !moved && !bare && w.tiles.size <= 9 && w.near().length === w.tiles.size, `without fog: ${first} tiles at once, ${whole} in the end, ${near} with all their detail, and ${w.tiles.size} when the fog is back`);
}

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
