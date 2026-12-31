// Turns the frozen map extract into the packs that the game loads, one for each year.
//   node tools/build-map.mjs          every year in data/years/index.json
//   node tools/build-map.mjs 1973     only that one (after 1998, which settles how the houses look)
// In:  data/raw/eslov.osm.json.gz     (OpenStreetMap, ODbL)
//      data/years                     (what differed in that year, read by tools/years.mjs)
// Out: public/map/<year>/eslov.bin    (index + one blob per 200 m tile)
//      public/map/years.json          (the years there are)
// The same input always gives the same output. The layout of the pack is
// described in README.md.

import { spawn as launch } from 'node:child_process';
import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import earcut from 'earcut';
import * as G from './geo.mjs';
import * as S from './style.mjs';
import { heightIn } from '../src/ground.js';
import { buildStation } from './station.mjs';
import { buildStenberget, buildHotel } from './landmarks.mjs';
import { buildChurch, buildCinema, buildCivicHall, buildOldTower } from './portraits.mjs';
import { buildLagerhus, buildNewTower, buildSilo, buildYard } from './towers.mjs';
import { buildSculpture } from './sculptures.mjs';
import { gaps, layGraves } from './graves.mjs';
import { scoreTown } from './confidence.mjs';
import { tellPlaces } from './places.mjs';
import { buildBasin, buildCareHome, buildEastChapel, buildLakeFarm, buildMural, buildOldCinema, buildPavilion, buildPool, buildSchoolGables, buildStage, buildTownHall, buildWestChapel } from './houses.mjs';
import { buildThings } from './things.mjs';
import { ornaments } from './fronts.mjs';
import { placeLamps, LOW, BARE } from './lamps.mjs';
import { INDEX, YEARS, loadYear } from './years.mjs';

// Every year in a run of its own, because a build keeps what it knows in this file.
if (!process.argv[2]) {
  save('public/map/years.json', JSON.stringify({ start: INDEX.start, years: INDEX.years }));
  const run = (year) => new Promise((done) => { let said = ''; const made = launch(process.execPath, [process.argv[1], `${year}`]); for (const out of [made.stdout, made.stderr]) out.on('data', (d) => { said += d; }); made.on('close', (code) => { console.log(said.trimEnd()); done(code); }); });
  const first = INDEX.years.find((y) => y.researched).year, codes = [await run(first)];      // the others need the looks of its houses
  if (!codes[0]) codes.push(...await Promise.all(YEARS.filter((year) => year !== first).map(run)));
  process.exit(codes.some((code) => code !== 0) ? 1 : 0);
}
const YEAR = Number(process.argv[2]), OUT = `public/map/${YEAR}`, FIRST = INDEX.years.find((y) => y.researched).year;
const LOOKS = YEAR === FIRST ? null : JSON.parse(readFileSync('data/work/looks.json'));      // see `families`

const TILE = 200;                                           // metres
const ORIGIN = { lat: 55.8377321, lon: 13.3051287 };        // the station, as the map has it
const BOX = { south: 55.815, west: 13.265, north: 55.862, east: 13.345 };
const LIGHT = unit([-0.45, 0.8, 0.4]);                      // from the south-west, high

const raw = JSON.parse(gunzipSync(readFileSync('data/raw/eslov.osm.json.gz')));
const project = G.projector(ORIGIN.lat, ORIGIN.lon);
const pts = (geometry) => geometry.filter(Boolean).map((g) => project(g.lat, g.lon));
// What is known about the year: what to leave out of today's map, what to put back, and how it looked. See tools/years.mjs.
const { about: ABOUT, came, layer, gone, parts, roofs, plan84: PLAN84, measured, covers, uses, relief, plants, past, crossings, station: STATION, landmarks: LANDMARKS, things: THINGS, shops: SHOPS, graves, sheds, moved } = loadYear(YEAR);
const coverAt = (x, z) => { for (const c of covers) { const i = Math.floor(x - c.x), k = Math.floor(z - c.z); if (i >= 0 && k >= 0 && i < c.width && k < c.height) return c.cells[k * c.width + i]; } return 0; };
// Ground that somebody has looked at and found to be another kind than the squares say. `over` is which kinds it goes over: only paving, if nothing else is said.
for (const { outer, holes = [], cover, over = [4] } of layer.grounds) for (const c of covers) for (let k = 0; k < c.height; k++) for (let i = 0; i < c.width; i++) if (over.includes(c.cells[k * c.width + i]) && G.pointInRing([c.x + i + 0.5, c.z + k + 0.5], outer) && !holes.some((h) => G.pointInRing([c.x + i + 0.5, c.z + k + 0.5], h))) c.cells[k * c.width + i] = cover;
const covered = (t) => covers.some((c) => t.i * TILE >= c.x && t.k * TILE >= c.z && (t.i + 1) * TILE <= c.x + c.width && (t.k + 1) * TILE <= c.z + c.height);
// Houses that everybody knows are made by hand, by tools/portraits.mjs, tools/towers.mjs and tools/houses.mjs: map id -> what it is called in the file, and who makes it.
const PORTRAITS = new Map([['church', buildChurch], ['civicHall', buildCivicHall], ['oldTower', buildOldTower], ['newTower', buildNewTower], ['silo', buildSilo], ['lostSilo', buildSilo], ['lagerhus', buildLagerhus],
  ['townHall', buildTownHall], ['oldCinema', buildOldCinema], ['eastChapel', buildEastChapel], ['westChapel', buildWestChapel], ['lakeFarm', buildLakeFarm], ['stage', buildStage], ['pavilion', buildPavilion]].filter(([name]) => LANDMARKS[name]).map(([name, make]) => [LANDMARKS[name].building, [LANDMARKS[name], make]]));
const SPIRITS = LANDMARKS.spirits; for (const id of SPIRITS?.replaces ?? []) gone.add(id);
const OLDEST = 2013;      // the year of the oldest map with shops. One that is first known later gets a window, but no word on its sign.
// The cemeteries, quarter by quarter.
const YARDS = graves.map(layGraves);
// Things that stood then with another outline or another course than today.
const shapes = new Map(Object.entries(layer.shapes).filter(([id]) => !gone.has(id)));
// The cinema has an outline with a corner to go into. It is newer than the plan of 1984, which tells of the houses that stood there before.
const CINEMA = LANDMARKS.cinema;
if (CINEMA) {
  const [ux, uz] = CINEMA.along, there = ([s, o]) => [CINEMA.at[0] + ux * s - uz * o, CINEMA.at[1] + uz * s + ux * o];
  shapes.set(CINEMA.building, { outer: CINEMA.outline.map(there) }); measured[CINEMA.building] = { parts: CINEMA.parts.map(({ ring, ...part }) => ({ ...part, rings: [ring.map(there)] })) };
  for (const id of CINEMA.newer) if (!PLAN84[id]?.some((e) => e.built === 1987)) PLAN84[id] = [{ built: 1987, wall: ['brick', 'redBrick'], roof: 'brown' }];
}
// Three of them are on no map of today, and some houses beside them are built like all others but known better than the map tells.
const placed = (D) => ([s, o]) => [D.at[0] + D.along[0] * s - D.along[1] * o, D.at[1] + D.along[1] * s + D.along[0] * o], BACK = [LANDMARKS.oldCinema, LANDMARKS.lakeFarm, LANDMARKS.pavilion].filter(Boolean), ORDINARY = LANDMARKS.ordinary;
for (const D of [...BACK, ...ORDINARY.houses]) for (const id of D.replaces ?? []) gone.add(id);
if (LANDMARKS.stage) { const { building, body: [a, b, front, back] } = LANDMARKS.stage; shapes.set(building, { outer: [[a, front], [b, front], [b, back], [a, back]].map(placed(LANDMARKS.stage)) }); }      // the map of today has it four metres off
for (const h of ORDINARY.houses) { measured[h.id] = { parts: h.parts.map(({ ring, ...part }) => ({ ...part, rings: [ring.map(placed(h))] })) }; uses[h.id] = h.use; PLAN84[h.id] = h.plan; }
for (const [id, k] of Object.entries(ORDINARY.know)) { if (k.plan) PLAN84[id] = k.plan; if (k.wall) measured[id] = { parts: [{ wall: k.wall, rise: k.rise, roof: k.roof }] }; if (k.parts) measured[id] = { parts: k.parts }; if (k.use) uses[id] = k.use; }
// Written beside the old file and then put in its place, so that nobody reads half a file.
function save(file, data) { mkdirSync(file.slice(0, file.lastIndexOf('/')), { recursive: true }); writeFileSync(`${file}.new`, data); renameSync(`${file}.new`, file); }
const count = { left: 0, cut: 0, reshaped: 0, roadsBack: 0, added: 0, buildings: 0, walls: 0, doors: 0, gabled: 0, hipped: 0, flat: 0, measured: 0, roads: 0, rails: 0, areas: 0, barriers: 0 };

const shadeOf = (v) => { const n = unit(v); return 0.68 + 0.32 * Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]); };
function unit(v) { const l = Math.hypot(...v) || 1; return v.map((c) => c / l); }

// ---------------------------------------------------------------- tiles

const tiles = new Map();
function tileAt(p) {
  const i = Math.floor(p[0] / TILE), k = Math.floor(p[1] / TILE), key = `${i},${k}`;
  let t = tiles.get(key);
  if (!t) tiles.set(key, t = { i, k, area: [], line: [], solid: { pos: [], col: [] }, wall: { pos: [], col: [], spot: [], size: [], kind: [], extra: [], trim: [] }, walls: [], streets: [], names: [], plants: [], lamps: [], decks: [], under: [], room: { pos: [], col: [], uv: [], look: [] }, floors: [], holes: [] });
  return t;
}

// Stenberget comes first, because it changes the ground.
const stenberget = buildStenberget(LANDMARKS.stenberget, { shadeOf }), handmade = [stenberget];
{ const { reach, step, n, cm } = relief.near; for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) { const y = stenberget.ground([i * step - reach, k * step - reach]); if (y !== null) cm[k * n + i] = Math.round(y * 100); } }

// Round a pool the ground is level. The laser scans are newer than the pools of 1998, and what they saw there is something else.
for (const { at, along: [ux, uz], half: [a, b] } of LANDMARKS.pools) {
  const { reach, step, n, cm } = relief.near, near = [], rim = [], far = a + b + 12, first = (v) => Math.max(0, Math.floor((v - far + reach) / step)), last = (v) => Math.min(n - 1, Math.ceil((v + far + reach) / step));
  for (let k = first(at[1]); k <= last(at[1]); k++) for (let i = first(at[0]); i <= last(at[0]); i++) { const x = i * step - reach - at[0], z = k * step - reach - at[1], d = Math.hypot(Math.max(0, Math.abs(x * ux + z * uz) - a), Math.max(0, Math.abs(z * ux - x * uz) - b)); if (d < 8) near.push([k * n + i, d]); if (d > 0 && d < 3) rim.push(cm[k * n + i]); }
  const level = rim.sort((p, q) => p - q)[rim.length >> 1]; for (const [c, d] of near) { const u = Math.max(0, Math.min(1, (d - 3.5) / 4.5)); cm[c] = Math.round(level + (cm[c] - level) * u * u * (3 - 2 * u)); }
}

// The heights of one tile, on the coarsest grid that keeps the shape of the ground.
const grids = new Map();
function gridOf(i, k) {
  const id = `${i},${k}`; if (grids.has(id)) return grids.get(id);
  const x0 = i * TILE, z0 = k * TILE, take = ({ reach, step, n, cm }, by) => {
    const m = TILE / by + 1, out = new Int16Array(m * m), at = (v) => Math.max(0, Math.min(n - 1, (v + reach) / step));
    for (let b = 0; b < m; b++) for (let a = 0; a < m; a++) out[b * m + a] = cm[at(z0 + b * by) * n + at(x0 + a * by)];
    return { n: m, cm: out };
  };
  let g = { n: 2, cm: new Int16Array(4) };
  if (x0 >= -relief.near.reach && x0 + TILE <= relief.near.reach && z0 >= -relief.near.reach && z0 + TILE <= relief.near.reach) {
    const fine = take(relief.near, 2), exact = i >= -1 && i <= 0 && k >= -1 && k <= 0;      // the tunnel runs close under the ground there
    for (const by of exact ? [2] : [20, 10, 4, 2]) {
      g = by === 2 ? fine : take(relief.near, by); if (by === 2) break;
      const off = []; for (let b = 0; b < fine.n; b++) for (let a = 0; a < fine.n; a++) off.push(Math.abs(heightIn(g.cm, g.n, a / (fine.n - 1), b / (fine.n - 1)) - fine.cm[b * fine.n + a]));
      off.sort((p, q) => p - q); if (off[Math.floor(off.length * 0.99)] <= 20 && off.at(-1) <= 70) break;
    }
  } else g = take(relief.far, 20);
  grids.set(id, g); return g;
}
function groundAt([x, z]) { const i = Math.floor(x / TILE), k = Math.floor(z / TILE), g = gridOf(i, k); return heightIn(g.cm, g.n, x / TILE - i, z / TILE - k) / 100; }

// ---------------------------------------------------------------- shapes from the map

const closed = (e) => e.type === 'way' && e.geometry.length >= 4 && e.geometry[0].lat === e.geometry.at(-1).lat && e.geometry[0].lon === e.geometry.at(-1).lon;

// A multipolygon arrives as loose pieces of outline. This joins them.
function relationPolys(e) {
  const key = (g) => `${g.lat},${g.lon}`;
  const build = (role) => {
    const parts = e.members.filter((m) => m.type === 'way' && m.geometry && (m.role === role || (role === 'outer' && !m.role))).map((m) => m.geometry.filter(Boolean));
    const done = [];
    while (parts.length) {
      let ring = parts.pop().slice();
      for (let grew = true; grew && key(ring[0]) !== key(ring.at(-1));) {
        grew = false;
        for (let j = 0; j < parts.length; j++) {
          const p = parts[j];
          if (key(p[0]) === key(ring.at(-1))) ring = ring.concat(p.slice(1));
          else if (key(p.at(-1)) === key(ring.at(-1))) ring = ring.concat(p.slice(0, -1).reverse());
          else if (key(p.at(-1)) === key(ring[0])) ring = p.slice(0, -1).concat(ring);
          else if (key(p[0]) === key(ring[0])) ring = p.slice(1).reverse().concat(ring);
          else continue;
          parts.splice(j, 1); grew = true; break;
        }
      }
      if (ring.length >= 4 && key(ring[0]) === key(ring.at(-1))) done.push(G.cleanRing(pts(ring)));
    }
    return done.filter((r) => r.length >= 3);
  };
  const outers = build('outer'), inners = build('inner');
  return outers.map((outer) => ({ outer, holes: inners.filter((h) => G.pointInRing(h[0], outer)) }));
}

function polysOf(e) {
  if (e.type === 'relation') return relationPolys(e);
  if (!closed(e)) return [];
  const [dx, dz] = moved[key(e)]?.by ?? [0, 0], outer = moved[key(e)]?.outer ?? G.cleanRing(pts(e.geometry)).map(([x, z]) => [x + dx, z + dz]);      // some houses stand in the wrong place on the map of today
  return outer.length >= 3 ? [{ outer, holes: [] }] : [];
}

function triangles({ outer, holes }) {
  const flat = [], starts = [];
  for (const p of outer) flat.push(p[0], p[1]);
  for (const h of holes) { starts.push(flat.length / 2); for (const p of h) flat.push(p[0], p[1]); }
  const idx = earcut(flat, starts), out = [];
  for (let t = 0; t < idx.length; t += 3) out.push([0, 1, 2].map((j) => [flat[idx[t + j] * 2], flat[idx[t + j] * 2 + 1]]));
  return out;
}

// ---------------------------------------------------------------- the station, which is made by hand

const railway = buildStation(STATION, raw.elements.filter((e) => e.type === 'way' && e.tags?.railway === 'rail').map((e) => ({ id: `w${e.id}`, line: pts(e.geometry) })), shadeOf);
function placeFaces(faces) {
  const mean = (p, j) => p.reduce((v, q) => v + q[j], 0) / p.length;
  for (const f of faces) { const t = tileAt([mean(f.pos, 0), mean(f.pos, 2)]).room; for (let j = 0; j < 3; j++) { t.pos.push(...f.pos[j]); t.col.push(...f.col[j]); t.uv.push(...f.uv[j]); t.look.push(f.look + (f.own ? 128 : 0)); } }
}
function placeMade(made) {
  placeFaces(made.faces);
  for (const f of made.floors) tileAt([(f[0] + f[3] + f[6]) / 3, (f[1] + f[4] + f[7]) / 3]).floors.push(f);
  for (const h of made.holes) {                         // each tile paints its own ground, so a hole goes to every tile that it touches
    const x = h.map((p) => p[0]), z = h.map((p) => p[1]);
    for (let i = Math.floor(Math.min(...x) / TILE); i <= Math.floor(Math.max(...x) / TILE); i++) for (let k = Math.floor(Math.min(...z) / TILE); k <= Math.floor(Math.max(...z) / TILE); k++) tileAt([(i + 0.5) * TILE, (k + 0.5) * TILE]).holes.push(h);
  }
  for (const [a, b, low, high] of made.bars) { const p = G.subdivide([a, b], 25); for (let i = 0; i < p.length - 1; i++) tileAt(G.mid(p[i], p[i + 1])).under.push([p[i], p[i + 1], low, high]); }
}

// The town as a drawing, for the map in the game: plan.json.
const plan = { areas: [], water: [], roads: [], rails: [], houses: [] }, grounds = [];      // `grounds` is what the areas are: [id, kind, outline]

// ---------------------------------------------------------------- flat ground

// Areas are cut at the tile edges, so a field is there under your feet even
// when most of it is far away.
function addArea(poly, colour, order, kind) {
  if (!past || !/^(farmland|meadow|residential|industrial|commercial|retail|railway|construction|grass|grassland|garden|flowerbed|orchard|bicycle_parking)$/.test(kind)) plan.areas.push({ colour, order, size: Math.abs(G.signedArea(poly.outer)), rings: [poly.outer, ...poly.holes] });
  const size = Math.abs(G.signedArea(poly.outer)), parts = new Map();
  for (const tri of triangles(poly)) {
    const xs = tri.map((p) => p[0]), zs = tri.map((p) => p[1]);
    for (let i = Math.floor(Math.min(...xs) / TILE); i <= Math.floor(Math.max(...xs) / TILE); i++) {
      for (let k = Math.floor(Math.min(...zs) / TILE); k <= Math.floor(Math.max(...zs) / TILE); k++) {
        const cut = G.clipToRect(tri, i * TILE, k * TILE, (i + 1) * TILE, (k + 1) * TILE);
        if (cut.length < 3) continue;
        const t = tileAt([(i + 0.5) * TILE, (k + 0.5) * TILE]);
        if (!parts.has(t)) parts.set(t, []);
        for (let j = 1; j < cut.length - 1; j++) parts.get(t).push([cut[0], cut[j], cut[j + 1]]);
      }
    }
  }
  for (const [t, tris] of parts) t.area.push({ order, size, colour, tris });
  count.areas++;
}

// Paint on the ground, cut at the tile edges: every tile gets a picture of its own ground.
function lay(poly, order, colour) {
  const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1]);
  for (let i = Math.floor(Math.min(...xs) / TILE); i <= Math.floor(Math.max(...xs) / TILE); i++) for (let k = Math.floor(Math.min(...zs) / TILE); k <= Math.floor(Math.max(...zs) / TILE); k++) {
    const cut = G.clipToRect(poly, i * TILE, k * TILE, (i + 1) * TILE, (k + 1) * TILE), tris = [];
    for (let j = 1; j < cut.length - 1; j++) tris.push([cut[0], cut[j], cut[j + 1]]);
    if (tris.length) tileAt([(i + 0.5) * TILE, (k + 0.5) * TILE]).line.push({ order, colour, tris });
  }
}

// A line on the ground.
function addStrip(points, { width, colour, order }, caps = true) {
  if (points.length < 2) return;
  const p = G.subdivide(points, 60), { left, right } = G.offsetLine(p, width);
  for (let i = 0; i < p.length - 1; i++) lay([left[i], right[i], right[i + 1], left[i + 1]], order, colour);
  if (caps && width >= 1) {
    for (const end of [p[0], p.at(-1)]) {
      lay(G.disc(end, width / 2), order - 0.02, colour);                 // under the roads, so that two surfaces meet in a straight line
    }
  }
}

// ---------------------------------------------------------------- things that stand up

// One flat face of a solid. `towards` is a direction that the face must look
// in, so that the order of the corners never has to be thought about.
let lift = 0;                                                // how high over the station the floor is of what is being built
function face(t, v, cols, towards) {
  const a = v[0], b = v[1], c = v[2];
  let n = unit([(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])]);
  if (n[0] * towards[0] + n[1] * towards[1] + n[2] * towards[2] < 0) { v = v.slice().reverse(); cols = cols.slice().reverse(); n = n.map((x) => -x); }
  const shade = shadeOf(n);
  for (let j = 1; j < v.length - 1; j++) {
    for (const q of [0, j, j + 1]) { t.solid.pos.push(v[q][0], v[q][1] + lift, v[q][2]); t.solid.col.push(cols[q][0] * shade, cols[q][1] * shade, cols[q][2] * shade); }
  }
}

const features = { buildings: [], ways: [], areas: [] };                 // the same shapes as a list, for the tools that compare years
const key = (e) => e.type[0] + e.id, r2 = (ring) => ring.map((p) => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100]);
const outlines = [];                                         // every building, for finding open ground
const UP = [0, 1, 0], DOWN = [0, -1, 0], dark = (c, f = 0.8) => c.map((x) => x * f);
const at = (p, y) => [p[0], y, p[1]];

function wall(t, a, b, y0, y1, colour) {
  face(t, [at(a, y0), at(b, y0), at(b, y1), at(a, y1)], [dark(colour), dark(colour), colour, colour], [b[1] - a[1], 0, a[0] - b[0]]);
}

// ---------------------------------------------------------------- walls with windows

const standing = [], standCells = new Map(), streetCells = new Map(), raise = [];       // what stood, what the streets were, and what is still to be built
const cell = (p) => `${Math.floor(p[0] / 25)},${Math.floor(p[1] / 25)}`;
function* nearby(cells, p, n = 1) { const i = Math.floor(p[0] / 25), k = Math.floor(p[1] / 25); for (let a = i - n; a <= i + n; a++) for (let b = k - n; b <= k + n; b++) yield* cells.get(`${a},${b}`) ?? []; }
const put = (cells, p, what) => { const c = cell(p); if (!cells.has(c)) cells.set(c, new Set()); cells.get(c).add(what); };
const STREETS = new Set(['primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'pedestrian']);
function addStreet(kind, line) { if (STREETS.has(kind)) { const p = G.subdivide(line, 12); for (let i = 0; i < p.length - 1; i++) put(streetCells, G.mid(p[i], p[i + 1]), [p[i], p[i + 1]]); } }

// A building as its walls see it: which ones face a street, which one has the door, and which ones stand against the house next door.
function sides(house) {
  const edges = house.rings.flatMap((r, n) => r.map((a, i) => { const b = r[(i + 1) % r.length], l = G.dist(a, b) || 1; return { a, b, l, out: [(b[1] - a[1]) / l, (a[0] - b[0]) / l], hole: n > 0, role: 'side' }; }));
  for (const e of edges) {
    let hits = 0, tries = 0; const m = G.mid(e.a, e.b);
    for (let d = Math.min(1, e.l / 2); d < e.l; d += 2) { const p = [e.a[0] + (e.b[0] - e.a[0]) * d / e.l + e.out[0] * 0.9, e.a[1] + (e.b[1] - e.a[1]) * d / e.l + e.out[1] * 0.9]; tries++; for (const o of nearby(standCells, p)) if (o !== house && G.pointInRing(p, o.rings[0])) { hits++; break; } }
    if (hits > tries * 0.35) { e.role = 'blind'; continue; }
    e.street = Infinity;
    if (!e.hole) for (const [s, q] of nearby(streetCells, m, 2)) {
      const dx = q[0] - s[0], dz = q[1] - s[1], u = Math.max(0, Math.min(1, ((m[0] - s[0]) * dx + (m[1] - s[1]) * dz) / (dx * dx + dz * dz || 1))), v = [s[0] + dx * u - m[0], s[1] + dz * u - m[1]], d = Math.hypot(...v);
      if (d < e.street && (v[0] * e.out[0] + v[1] * e.out[1]) > 0.6 * d) e.street = d;
    }
    if (e.street < 13 && e.l > 3) e.role = 'street';
  }
  const open = edges.filter((e) => e.role !== 'blind' && !e.hole && e.l >= 2.4), longest = Math.max(0, ...open.map((e) => e.l));
  const front = open.sort((p, q) => (Math.min(p.street, 80) - Math.min(p.l, 20) * 0.8) - (Math.min(q.street, 80) - Math.min(q.l, 20) * 0.8))[0];
  if (front) { front.role = 'front'; for (const e of edges) if (e.role === 'side' && e.l > longest * 0.5 && e.out[0] * front.out[0] + e.out[1] * front.out[1] < -0.8) e.role = 'back'; }
  return edges;
}
// The role of one wall of a measured part: that of the outline it lies on. A step inside the building is bare.
function roleOf(edges, a, b, parts, own) {
  const m = G.mid(a, b), l = G.dist(a, b) || 1, out = [(b[1] - a[1]) / l, (a[0] - b[0]) / l]; let best = 0.6, role = 'blind', shop = null, axes = null;
  for (const e of edges) { if (e.out[0] * out[0] + e.out[1] * out[1] < 0.9) continue; const u = Math.max(0, Math.min(1, ((m[0] - e.a[0]) * (e.b[0] - e.a[0]) + (m[1] - e.a[1]) * (e.b[1] - e.a[1])) / (e.l * e.l))), d = G.dist(m, [e.a[0] + (e.b[0] - e.a[0]) * u, e.a[1] + (e.b[1] - e.a[1]) * u]); if (d < best) { best = d; role = e.role; shop = null; axes = e.axes && { ...e.axes, from: e.axes.from + ((a[0] - e.a[0]) * (e.b[0] - e.a[0]) + (a[1] - e.a[1]) * (e.b[1] - e.a[1])) / e.l }; if (e.shop) { const at = (p) => ((p[0] - e.a[0]) * (e.b[0] - e.a[0]) + (p[1] - e.a[1]) * (e.b[1] - e.a[1])) / (e.l * e.l), u0 = at(a), u1 = at(b), s = [(e.shop[0] - u0) / (u1 - u0 || 1), (e.shop[1] - u0) / (u1 - u0 || 1)].map((v) => Math.max(0, Math.min(1, v))); if ((s[1] - s[0]) * l > 2.5) shop = s; } } }
  if (best < 0.6 || !parts) return { role, above: 0, shop, axes };
  // A step between two parts of the building. Over the roof of the lower one there can be windows.
  const p = [m[0] + out[0] * 0.7, m[1] + out[1] * 0.7], next = parts.find((q) => q !== own && q.rings && G.pointInRing(p, q.rings[0]));
  return { role, above: next ? next.wall + next.rise * 0.6 : 0 };
}

// Which walls have shop windows, and where along them: [from, to] as shares of the wall.
const SHOPWORDS = /^(livsmedel|lagpris|kopcentrum|livs|kiosk|gatukok|butik|blommor|lantbruk)$/, busyAt = (p) => SHOPS.filter((s) => G.dist(p, [s[1], s[2]]) < 85).length;
function shopWalls(house, faces, known) {
  const say = THINGS.shops[house.id]; if (say === false) return;
  const open = faces.filter((e) => (e.role === 'front' || e.role === 'street') && e.l > 3), own = SHOPS.filter((s) => s[3] === house.id), front = open.find((e) => e.role === 'front'); if (!open.length) return;
  const some = (e, u) => { const half = Math.min(0.5, 4.8 / e.l); u = Math.max(half, Math.min(1 - half, u)); const s = [u - half, u + half]; e.shop = e.shop ? [Math.min(e.shop[0], s[0]), Math.max(e.shop[1], s[1])] : s; };
  // The plan of 1984 says which walls of the older houses had shop windows, and which houses had none.
  const told = house.told?.some((t) => t.shops), seen = (house.told ?? []).flatMap((t) => t.shops ?? []);
  for (const p of seen) { const e = open.slice().sort((q, r) => toEdge(p, q.a, q.b) - toEdge(p, r.a, r.b))[0]; if (toEdge(p, e.a, e.b) < 2) e.shop = [0, 1]; }
  // On a shopping street a house with a business has shop windows all along the pavement.
  if (!told && /shop/.test(known?.[0] ?? '')) for (const e of open) if (e.street < 10.5 && busyAt([(e.a[0] + e.b[0]) / 2 + e.out[0] * 6, (e.a[1] + e.b[1]) / 2 + e.out[1] * 6]) >= 5) e.shop = [0, 1];
  // Anywhere else there is one shop where the map has one, and the rest of the house has ordinary windows.
  if (!/church|school|station/.test(known?.[0] ?? '')) for (const [, x, z] of own) {
    if (open.some((e) => e.shop?.[1] - e.shop?.[0] === 1)) break;
    const e = open.slice().sort((p, q) => toEdge([x, z], p.a, p.b) - toEdge([x, z], q.a, q.b))[0]; some(e, ((x - e.a[0]) * (e.b[0] - e.a[0]) + (z - e.a[1]) * (e.b[1] - e.a[1])) / (e.l * e.l));
  }
  if (typeof say === 'string' || SHOPWORDS.test(THINGS.signs[house.id] ?? '')) { const e = front ?? open[0]; if (!e.shop) { if (house.area > 900 || e.l < 14) e.shop = [0, 1]; else some(e, 0.5); } }
  if (open.some((e) => e.shop)) count.shops = (count.shops ?? 0) + 1;
}


// The plan of 1984 counts the windows along each street front ("axes"). Every wall of such a front learns how wide one bay
// is and where along the front it begins, so that the right number of windows comes out also where it is cut in pieces.
const named = new Map(), fronts = [];                        // the streets by name, and the counted fronts, for tools/check.mjs
function countWindows(house, faces) {
  if (!house.told) return; const plain = (name) => name.toLowerCase();
  for (const [n, told] of house.told.entries()) {
    const mine = faces.filter((e) => (e.role === 'front' || e.role === 'street') && e.l > 1.95 && (house.told.length < 2 || !told.at || house.told.every((o) => !o.at || G.dist(G.mid(e.a, e.b), told.at) <= G.dist(G.mid(e.a, e.b), o.at)))), taken = new Set();
    for (const [street, want] of Object.entries(told.axes ?? {})) {
      const lines = named.get(plain(street)) ?? [], far = (e) => { const m = G.mid(e.a, e.b); return Math.min(Infinity, ...lines.map(([p, q]) => { const dx = q[0] - p[0], dz = q[1] - p[1], u = Math.max(0, Math.min(1, ((m[0] - p[0]) * dx + (m[1] - p[1]) * dz) / (dx * dx + dz * dz || 1))), v = [p[0] + dx * u - m[0], p[1] + dz * u - m[1]], d = Math.hypot(...v); return v[0] * e.out[0] + v[1] * e.out[1] > 0.6 * d ? d : Infinity; })); };
      const near = mine.filter((e) => !taken.has(e)).map((e) => [e, far(e)]).filter(([, d]) => d < 45).sort((p, q) => (p[1] - p[0].l * 0.5) - (q[1] - q[0].l * 0.5)), first = near[0]?.[0] ?? (Object.keys(told.axes).length === 1 ? mine.sort((p, q) => q.l - p.l)[0] : null); if (!first) continue;
      const row = faces.filter((e) => mine.includes(e) && !taken.has(e) && e.out[0] * first.out[0] + e.out[1] * first.out[1] > 0.94), l = row.reduce((sum, e) => sum + e.l, 0), wide = l / want;
      const front = { house: house.id, n, street, want, got: 0, wide: Math.round(wide * 100) / 100 }; fronts.push(front); if (wide < 1.3 || wide > 5.05) { front.off = true; continue; }      // the outline of today is not that of the house in the plan
      let from = 0; for (const e of row) { taken.add(e); e.axes = { wide, from, front }; from += e.l; }
    }
  }
}

// Houses of one estate: the same use and nearly the same size, close together. They get the same number, and so the same look.
// The numbers of the researched year hold for every year, or a house would change its colour when one travels in time.
function families(houses) {
  const top = new Map(houses.map((h) => [h, h])), root = (h) => { while (top.get(h) !== h) h = top.get(h); return h; }, cells = new Map();
  for (const h of houses) put(cells, h.c, h);
  for (const h of houses) for (const o of nearby(cells, h.c, 2)) if (o !== h && o.use === h.use && Math.abs(o.area - h.area) < 0.05 * h.area && G.dist(o.c, h.c) < 45) { const a = root(h), b = root(o); if (a !== b) top.set(a.n < b.n ? b : a, a.n < b.n ? a : b); }
  const size = new Map(); for (const h of houses) size.set(root(h), (size.get(root(h)) ?? 0) + 1);
  for (const h of houses) h.family = LOOKS?.[h.id] ?? (size.get(root(h)) >= 3 ? root(h).n : h.n);
  if (!LOOKS) save('data/work/looks.json', JSON.stringify(Object.fromEntries(houses.map((h) => [h.id, h.family]))));
}

// The height of the floor: that of the pavement along the door and the street. If the ground rises a lot behind the house, a bit higher.
function floorOf(ring, faces) {
  const out = (e) => G.subdivide([e.a, e.b], 3).slice(0, -1).map((p) => groundAt([p[0] + e.out[0] * 1.2, p[1] + e.out[1] * 1.2])), middle = (l) => l.sort((p, q) => p - q)[Math.floor(l.length / 2)];
  const all = G.subdivide([...ring, ring[0]], 4).map(groundAt).sort((p, q) => p - q), front = faces.filter((e) => e.role === 'front'), street = faces.filter((e) => e.role === 'front' || e.role === 'street');
  if (!front.length) return middle(all);
  return Math.max((middle(street.flatMap(out)) + middle(front.flatMap(out))) / 2, all[Math.floor(all.length * 0.8)] - 1.4);
}

// One wall from the ground to `top`, which can differ from one end to the other and have a point in between (the ridge).
// The even part gets its bays and storeys up to the eaves at H, the gable above it is divided on its own.
let drawn = [];                                              // the walls of the house that is being built, for whoever hangs a sign on them
let frontEnds = [];                                           // where the fronts of that house begin and end
let eaves = null;                                            // the roof over the walls that are being built: how steep it is and its colour
function facadeWall(t, a, b, H, top, ridge, f, role, above = 0, shop = null, axes = null) {
  const l = G.dist(a, b); if (l < 0.02) return;
  if (f.by) { const own = f.by(G.mid(a, b)); f = { ...own, by: undefined, shop: f.shop }; }
  if (f.trim.pipe && (l < 4.5 || !frontEnds.some((p) => G.dist(p, a) < 0.7))) f = { ...f, trim: { ...f.trim, pipe: false } };      // a downpipe stands where a front begins, not in the middle of it, and not on a corner that is cut off
  if (axes && above === 0) { const n = Math.max(1, Math.round((axes.from + l) / axes.wide) - Math.round(axes.from / axes.wide)); if (l > 1.95) axes.front.got += n; f = { ...f, wide: l / n }; }
  if (shop && above === 0) {                                 // cut at the edge of a bay, so that the windows upstairs stay in line
    const n = Math.max(1, Math.round(l / f.wide)); let [i, j] = [Math.floor(shop[0] * n + 0.3), Math.ceil(shop[1] * n - 0.3)]; if (j <= i) j = i + 1;
    const cuts = [0, i, j, n].map((k) => [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]), long = i >= n - j ? 0 : 2, tops = [a, ...(ridge ? [ridge] : []), b].map((p) => [G.dist(a, p), top(p)]), line = (p) => { const d = G.dist(a, p), k = tops.length > 2 && d > tops[1][0] ? 1 : 0, [[d0, y0], [d1, y1]] = tops.slice(k); return y0 + (y1 - y0) * Math.min(1, Math.max(0, (d - d0) / (d1 - d0 || 1))); }, on = (p, q) => ridge && G.dist(p, ridge) + G.dist(ridge, q) < G.dist(p, q) + 0.01 ? ridge : null;
    [[0, i], [i, j], [j, n]].forEach(([from, to], k) => { if (to > from) facadeWall(t, cuts[k], cuts[k + 1], H, line, on(cuts[k], cuts[k + 1]), { ...f, ...(k === 1 ? { shop: true } : {}), ...(from ? { trim: { ...f.trim, pipe: false } } : {}) }, k === 1 || k === long ? role : role === 'front' ? 'street' : role, 0, null); });
    return;
  }
  const ya = top(a), yb = top(b), ym = ridge ? top(ridge) : 0, low = Math.min(ya, yb), out = [b[1] - a[1], 0, a[0] - b[0]], light = shadeOf(out);
  // On a slope every wall towards a street starts from its own pavement, as shopfronts do.
  const kerb = [0.2, 0.5, 0.8].map((u) => groundAt([a[0] + (b[0] - a[0]) * u + out[0] / l, a[1] + (b[1] - a[1]) * u + out[2] / l]) - lift).sort((p, q) => p - q)[1];
  const base = (role === 'front' || role === 'street') && Math.abs(kerb) > 0.2 && l > 2.5 && H > 2.8 ? Math.max(-2, Math.min(0.8, kerb)) : 0, L = S.wallLayout(f, l, H - base, role);
  drawn.push({ a, b, l, out: [out[0] / l, out[2] / l], role, above, base, lift, low, plinth: L.plinth, storey: L.storey, bays: L.bays, storeys: L.storeys, ground: L.kind[2], special: L.extra[0], first: L.extra[1] });
  const add = (corners, look, v, colour = f.wallCol) => {
    const w = t.wall, n = corners.length;
    for (let j = 1; j < n - 1; j++) for (const q of [0, j, j + 1]) {
      const [along, y] = corners[q], p = [a[0] + (b[0] - a[0]) * along, a[1] + (b[1] - a[1]) * along], c = y < base + 0.01 ? 0.8 : 1;
      w.pos.push(p[0], y + lift, p[1]); w.col.push(...colour.map((x) => x * light * c)); w.spot.push(along * look.bays, v(y)); w.size.push(...look.size); w.kind.push(...look.kind, light * 255); w.extra.push(...look.extra); w.trim.push(...look.trim);
    }
  };
  const v = (y) => (y - base - L.plinth) / L.storey + 1, gabled = Math.max(ya, yb, ym) > low + 0.02;
  const first = above > 0 ? Math.max(1, Math.ceil((above - base - L.plinth) / L.storey - 0.1)) : 99, W = first < L.size[2] ? S.wallLayout(f, l, H - base, 'side') : null;      // the first storey with windows over a lower part
  // Where the ground falls away from the floor, the plinth goes down to it.
  const deep = Math.min(groundAt(a), groundAt(b), groundAt(G.mid(a, b))) - lift - 0.12;
  if (deep < base) add([[1, deep], [0, deep], [0, base], [1, base]], { ...L, kind: [L.kind[0] | 16, 0, 0], extra: [0, 0, 0, L.extra[3]], trim: S.bareTrim(f) }, (y) => (y - deep) / (base - deep) * 0.8 + 0.05);
  if (gabled) L.kind[0] += 16;                               // no line under the eaves where the wall goes on
  if (W) {
    const cut = base + L.plinth + first * L.storey; if (gabled) W.kind[0] += 16;
    add([[1, base], [0, base], [0, cut], [1, cut]], { ...L, kind: [L.kind[0] | 16, 0, 0] }, v); add([[1, cut], [0, cut], [0, low], [1, low]], W, v);
  } else if (L.under && low - H > -0.05) {                   // a low storey under the eaves, or a mansard: a steep roof with dormers
    const cut = low - L.under.size[1] * 0.05, steep = f.under === 'mansard' && eaves, U = { ...L.under, bays: L.bays, kind: L.under.kind.slice() }; L.kind[0] |= 16; if (gabled) U.kind[0] |= 16; if (steep) U.kind = [S.mansard + (U.kind[0] & 16), 0, 0];
    add([[1, base], [0, base], [0, cut], [1, cut]], L, v); add([[1, cut], [0, cut], [0, low], [1, low]], U, (y) => (y - cut) / (low - cut) + 1, steep ? eaves.colour : f.wallCol);
  } else add([[1, base], [0, base], [0, low], [1, low]], L, v);
  if (eaves && !gabled && !f.parapet && role !== 'blind' && l > 1.5 && low > 2.2 && f.trim.eaves !== 'line') overhang(t, a, b, low, [out[0] / l, out[2] / l], f);
  if (gabled) {
    const g = S.gableLayout(f, l, Math.max(ya, yb, ym) - low, ridge ? role : 'blind'), up = [[1, low], [0, low]];
    if (ya > low + 0.01) up.push([0, ya]); if (ridge) up.push([G.dist(a, ridge) / l, ym]); if (yb > low + 0.01) up.push([1, yb]);
    if (up.length > 2) add(up, g, (y) => (y - low) / g.storey + 1);
  }
  count.walls++;
}

// The roof goes on over the wall, and ends in a gutter. It gets flatter there, as most roofs in the town do.
const GUTTER = [[126, 128, 128], [88, 66, 58], [150, 148, 142]];
function overhang(t, a, b, y, n, f) {
  const d = f.use === 'small' || f.use === 'terrace' ? 0.42 : 0.28, drop = d * Math.min(0.35, eaves.slope), edge = GUTTER[f.seed % 3], dim = edge.map((v) => v * 0.5);
  const l = G.dist(a, b), on = eaves.round ? d : 0, way = [(b[0] - a[0]) / l * on, (b[1] - a[1]) / l * on], A = [a[0] + n[0] * d - way[0], a[1] + n[1] * d - way[1]], B = [b[0] + n[0] * d + way[0], b[1] + n[1] * d + way[1]];      // where it goes round the corner, two of them meet in a mitre
  face(t, [at(a, y + 0.01), at(b, y + 0.01), at(B, y - drop), at(A, y - drop)], Array(4).fill(eaves.colour), UP);
  face(t, [at(A, y - drop), at(B, y - drop), at(B, y - drop - 0.12), at(A, y - drop - 0.12)], Array(4).fill(edge), [n[0], 0, n[1]]);
  face(t, [at(A, y - drop - 0.12), at(B, y - drop - 0.12), at(b, y - 0.03), at(a, y - 0.03)], Array(4).fill(dim), DOWN);
  if (!eaves.round) for (const [p, P, q] of [[a, A, b], [b, B, a]]) face(t, [at(p, y), at(P, y - drop), at(P, y - drop - 0.12), at(p, y - 0.03)], Array(4).fill(dim), [p[0] - q[0], 0, p[1] - q[1]]);
  count.eaves = (count.eaves ?? 0) + 1;
}

function lid(t, poly, y, colour, towards = UP) {
  for (const tri of triangles(poly)) face(t, tri.map((p) => at(p, y)), [colour, colour, colour], towards);
}

function collide(a, b) {
  const p = G.subdivide([a, b], 25);
  for (let i = 0; i < p.length - 1; i++) tileAt(G.mid(p[i], p[i + 1])).walls.push([p[i], p[i + 1]]);
}

// The walls as they are drawn, put together again where a shop has cut them.
function whole(walls) {
  const out = []; for (const w of walls) { const o = out.find((q) => q.out[0] * w.out[0] + q.out[1] * w.out[1] > 0.999 && (G.dist(q.b, w.a) < 0.05 || G.dist(q.a, w.b) < 0.05)); if (!o) { out.push({ ...w }); continue; } if (G.dist(o.b, w.a) < 0.05) o.b = w.b; else o.a = w.a; o.l = G.dist(o.a, o.b); }
  return out;
}

// One part of a building with a measured roof. The height of the roof is a
// plane, or two that meet in the ridge, so any outline can carry it: the walls
// simply reach up to it, and the gables come by themselves.
function addPart(t, rings, part, f, roofCol, edges, siblings) {
  const { wall: H, rise } = part, [along, across] = part.along ? [part.along, [-part.along[1], part.along[0]]] : G.axes(rings[0]), dot = (p, n) => p[0] * n[0] + p[1] * n[1];
  const range = (n) => { const d = rings[0].map((p) => dot(p, n)); return [Math.min(...d), Math.max(...d)]; };
  const walls = (rs, top, eave = H, ridgeOf = () => null) => { for (const r of rs) r.forEach((a, i) => { const b = r[(i + 1) % r.length]; const { role, above, shop, axes } = roleOf(edges, a, b, siblings, part); facadeWall(t, a, b, eave, top, ridgeOf(a, b), f, role, above, shop, axes); }); };
  const roof = (rs, top) => { for (const tri of triangles({ outer: rs[0], holes: rs.slice(1) })) face(t, tri.map((p) => at(p, top(p))), [roofCol, roofCol, roofCol], UP); };
  eaves = rise > 0.5 && /^(gable|across|hip)$/.test(part.roof) ? { slope: 0.6, colour: roofCol, round: part.roof === 'hip' } : null;
  if (part.roof === 'gable' || part.roof === 'across') {
    const n = part.roof === 'gable' ? across : along, [lo, hi] = range(n), mid = (lo + hi) / 2, half = (hi - lo) / 2 || 1, slope = (p) => H + rise * Math.max(0, 1 - Math.abs(dot(p, n) - mid) / half), level = new Set();
    // No outline is quite in line with its ridge. The wall under the eaves is level all the same, and the roof takes up the difference.
    for (const r of rings) r.forEach((a, i) => { const b = r[(i + 1) % r.length], up = [slope(a) - H, slope(b) - H]; if (Math.max(...up) < 0.35 * rise && Math.abs(up[0] - up[1]) < 0.15 * G.dist(a, b)) level.add(`${a}`).add(`${b}`); });
    const top = (p) => (level.has(`${p}`) ? H : slope(p));
    // Where the ridge meets a wall, the wall gets a point.
    const ridgeOf = (a, b) => { const da = dot(a, n) - mid, db = dot(b, n) - mid; return da * db < 0 && Math.abs(da) > 1e-3 && Math.abs(db) > 1e-3 ? [a[0] + (b[0] - a[0]) * da / (da - db), a[1] + (b[1] - a[1]) * da / (da - db)] : null; };
    walls(rings, top, H, ridgeOf); for (const piece of G.cutPolygon(rings, n, mid)) roof(piece, top);
    count.gabled++;
  } else if (part.roof === 'shed') {
    const [lo, hi] = range(part.up), top = (p) => H + rise * (dot(p, part.up) - lo) / (hi - lo || 1);
    walls(rings, top); roof(rings, top); count.flat++;
  } else if (part.roof === 'spire') {
    const r = rings[0], c = G.centroid(r);
    walls(rings, () => H); r.forEach((p, i) => face(t, [at(p, H), at(r[(i + 1) % r.length], H), at(c, H + rise)], Array(3).fill(roofCol), [(p[0] + r[(i + 1) % r.length][0]) / 2 - c[0], 0.5, (p[1] + r[(i + 1) % r.length][1]) / 2 - c[1]]));
  } else if (part.roof === 'hip') {
    // Slopes from every wall to a flat top, or nearly to a ridge. If the outline is too crooked to go in that far, it goes in less.
    let inner = null, reach = part.reach ?? 3;
    for (const k of [1, 0.75, 0.55, 0.35]) { inner = G.insetPolygon(rings, reach * k); if (inner) { reach *= k; break; } }
    const top = H + rise * (inner ? reach / (part.reach ?? 3) : 0.5);
    walls(rings, () => (inner ? H : top), inner ? H : top);
    if (inner) for (const [n, r] of rings.entries()) r.forEach((p, i) => {
      const k = (i + 1) % r.length, a = inner[n][i], b = inner[n][k], q = G.dist(a, b) < 0.01 ? [at(p, H), at(r[k], H), at(a, top)] : [at(p, H), at(r[k], H), at(b, top), at(a, top)];
      face(t, q, Array(q.length).fill(roofCol), UP);
    });
    roof(inner ? inner.map((r) => r.filter((p, i) => G.dist(p, r[(i + 1) % r.length]) > 0.01)) : rings, () => top); count.hipped++;
  } else { walls(rings, () => H + rise * 0.6, H + rise * 0.6); roof(rings, () => H + rise * 0.6); count.flat++; }
}

// Outside the centre the building register has not been read, but the map knows the grounds of the schools.
const schoolYards = raw.elements.filter((e) => /^(school|kindergarten)$/.test(e.tags?.amenity) && !e.tags.building).flatMap((e) => polysOf(e).map((p) => p.outer));
function addBuilding(e, poly) {
  let outer = G.signedArea(poly.outer) < 0 ? poly.outer.slice().reverse() : poly.outer;      // outside is on the right of every edge
  const holes = poly.holes.map((h) => (G.signedArea(h) > 0 ? h.slice().reverse() : h));
  let area = G.signedArea(outer) + holes.reduce((s, h) => s + G.signedArea(h), 0);
  if (area < 2) return;
  if (e.type) features.buildings.push({ id: key(e), kind: e.tags.building, name: e.tags.name, area: Math.round(area), outer: r2(outer), holes: holes.map(r2) });
  if (e.type && gone.has(key(e))) { count.left++; return; }
  if (e.type && shapes.has(key(e))) {                          // as it was: the same building with the outline of that year
    const then = shapes.get(key(e)); shapes.delete(key(e)); count.reshaped++;
    if (then.outer) addBuilding({ id: e.id, tags: e.tags, seen: key(e) }, { outer: G.cleanRing(then.outer), holes: poly.holes.filter((h) => h.every((p) => G.pointInRing(p, then.outer))) });
    return;
  }
  if (e.type && STATION.replaces.includes(key(e))) { const c = G.centroid(outer); outlines.push({ c, ring: outer, reach: Math.max(...outer.map((p) => G.dist(p, c))) }); plan.houses.push({ id: key(e), kind: e.tags.building, rings: [outer] }); return; }
  const at = G.centroid(outer), twin = standing.find((h) => Math.abs(h.c[0] - at[0]) < 1.5 && Math.abs(h.c[1] - at[1]) < 1.5 && Math.abs(h.area - area) < area * 0.03);
  if (twin) { console.warn(`  ${e.seen ?? key(e)} is the same house as ${twin.id}, and is left out`); count.left++; return; }      // the map of today has some house twice
  const byHand = e.type && STATION.station === key(e);
  if (byHand) { outer = G.signedArea(railway.outline) < 0 ? railway.outline.slice().reverse() : railway.outline; area = G.signedArea(outer); }
  plan.houses.push({ id: e.seen ?? (e.type ? key(e) : `${e.id}`), kind: e.tags.building, rings: [outer, ...holes] });
  const c = G.centroid(outer), t = tileAt(c), s = S.buildingStyle(e.tags, e.id, area, outer.length, roofs[e.seen ?? (e.type ? key(e) : '')]), H = s.wall, scan = measured[e.seen ?? (e.type ? key(e) : '')], laser = byHand ? { parts: [...railway.house, scan.parts[1]] } : scan, known = uses[e.seen ?? (e.type ? key(e) : '')] ?? (area > 120 && schoolYards.some((r) => G.pointInRing(c, r)) ? ['school', 0] : undefined);
  const then = byHand ? poly.outer : outer; outlines.push({ c, ring: then, reach: Math.max(...then.map((p) => G.dist(p, c))) });
  const edges = (ring) => ring.map((p, i) => [p, ring[(i + 1) % ring.length]]);
  count.buildings++;
  const told = PLAN84[e.seen ?? (e.type ? key(e) : `${e.id}`)] ?? PLAN84[`${e.id}`]; if (told?.[0].roof) s.roofCol = S.ROOF_COLOURS[told[0].roof];
  const house = { told, rings: [outer, ...holes], c, area, use: known?.[0] ?? e.tags.building, n: LOOKS?.[e.seen ?? (e.type ? key(e) : '')] ?? (LOOKS ? 1e6 + (parseInt(`${e.id}`.replace(/\D/g, '')) || 0) % 1e6 : standing.length), byHand, id: e.seen ?? (e.type ? key(e) : ''), drawn: [] }; standing.push(house);
  outer.forEach((p, i) => { for (const q of G.subdivide([p, outer[(i + 1) % outer.length]], 12)) put(standCells, q, house); }); put(standCells, c, house);
  raise.push(() => build(e, house, t, s, H, laser, known, outer, holes, area, c, edges));
}

// The second half waits until every building and street is known.
function build(e, house, t, s, H, laser, known, outer, holes, area, c, edges) {
  if (s.roof === 'slab') {                                   // a roof on posts: petrol stations, carports
    const fuel = THINGS.fuel.some((f) => f.canopy === house.id), top = laser ? laser.parts[0].wall + laser.parts[0].rise / 2 : H, under = top - (fuel ? 0.75 : 0.3); lift = floorOf(outer, []);
    for (const [a, b] of edges(outer)) wall(t, a, b, under, top, fuel ? [214, 212, 204] : s.wallCol);
    lid(t, { outer, holes: [] }, top, s.roofCol); lid(t, { outer, holes: [] }, under, fuel ? [206, 204, 196] : dark(s.wallCol, 0.8), DOWN);
    house.canopy = { H: top, under, lift }; return;
  }
  lift = floorOf(outer, []);
  const tall = laser ? Math.max(...laser.parts.map((p) => p.wall)) : H, looks = (house.told ?? [undefined]).map((told) => S.facade(e.tags, e.id, area, tall, known, house.family, told)), f = looks[0], faces = sides(house);
  if (looks.length > 1 && house.told.every((t) => t.at)) f.by = (p) => looks[house.told.reduce((best, t, n) => (G.dist(p, t.at) < G.dist(p, house.told[best].at) ? n : best), 0)];      // two houses in one outline: every wall belongs to the nearest
  if (house.told) count.told = (count.told ?? 0) + 1;
  if (house.byHand) {                                        // the station: its north house has an outline of its own, and the door is in the hall
    const own = house.rings, ring = G.cleanRing(laser.parts.at(-1).rings[0]); house.rings = [G.signedArea(ring) < 0 ? ring.slice().reverse() : ring]; laser.parts.at(-1).rings = house.rings; faces.push(...sides(house)); house.rings = own;
    for (const f of faces) if (f.role === 'front') f.role = 'street';
  }
  if (CINEMA?.building === house.id) for (const e of faces) { const m = G.mid(e.a, e.b), [ux, uz] = CINEMA.along, s = (m[0] - CINEMA.at[0]) * ux + (m[1] - CINEMA.at[1]) * uz, o = (m[1] - CINEMA.at[1]) * ux - (m[0] - CINEMA.at[0]) * uz; if (s > CINEMA.recess.from[0] - 0.1 && o < CINEMA.front.deep + 0.1) e.role = 'blind'; }      // no shop and no door where its front is made by hand
  const portrait = PORTRAITS.get(house.id);
  if (portrait) {                                            // a house made by hand from the ground up, and nothing of the ordinary one
    const made = portrait[1](portrait[0], { shadeOf, base: floorOf(outer, faces) }); handmade.push(made); count.portraits = (count.portraits ?? 0) + 1;
    for (const [a, b] of edges(made.solid)) collide(a, b);
    return;
  }
  if (!house.byHand) shopWalls(house, faces, known);
  countWindows(house, faces);
  if (faces.some((e) => e.role === 'front')) count.doors++;
  lift = house.byHand ? 0 : floorOf(outer, faces); drawn = house.drawn; frontEnds = faces.filter((e) => !faces.some((o) => o !== e && G.dist(o.b, e.a) < 0.05 && o.out[0] * e.out[0] + o.out[1] * e.out[1] > 0.97)).map((e) => e.a);
  if (CINEMA?.building === house.id) handmade.push(buildCinema(CINEMA, { shadeOf, base: groundAt([CINEMA.at[0], CINEMA.at[1]]) }));
  if (LANDMARKS.hotel?.building === house.id) { const hotel = buildHotel(LANDMARKS.hotel, outer, { groundAt, shadeOf }); handmade.push(hotel); laser = { parts: hotel.parts(lift) }; }
  if (laser) {
    // Its parts have the outline they were measured with, so each goes to the tile of the whole building.
    for (const ring of house.byHand ? laser.parts.at(-1).rings : [outer, ...holes]) for (const [a, b] of edges(ring)) collide(a, b);
    for (const part of laser.parts) {
      const flatCol = s.roofCol === S.ROOF_COLOURS.tile && part.roof === 'flat' ? S.ROOF_COLOURS.felt : s.roofCol;
      const rings = part.rings ? part.rings.map((r) => G.cleanRing(r)).filter((r) => r.length >= 3) : [outer, ...holes];
      if (rings.length) addPart(t, rings, part, f, flatCol, faces, laser.parts);              // a sliver can have nothing left
    }
    for (const told of house.told ?? []) if (told.balustrade || told.quoins || told.dormers || told.turret || told.gablets) { const own = drawn.filter((w) => (w.role === 'front' || w.role === 'street') && w.above === 0 && w.l > 4), high = Math.max(...own.map((w) => w.low)); placeFaces(ornaments(told, { walls: whole(own.filter((w) => w.low > high - 1.5)), base: lift, H: told.attic === 'mansard' ? own[0].plinth + own[0].storey * 2 : high, wallCol: f.wallCol, shadeOf })); count.ornate = (count.ornate ?? 0) + 1; }
    count.measured++; return;
  }
  for (const { a, b } of faces) if (s.collide) collide(a, b);
  const tan0 = Math.tan(s.pitch * Math.PI / 180);
  const plain = () => { for (const { a, b, role, shop, axes } of faces) facadeWall(t, a, b, H, () => H, null, f, role, 0, shop, axes); }; eaves = s.roof === 'flat' ? null : { slope: tan0, colour: s.roofCol, round: s.roof !== 'gable' || outer.length !== 4 };

  const len = edges(outer).map(([a, b]) => G.dist(a, b)), widest = Math.max(...len);
  const box = outer.length === 4 && !holes.length && Math.abs(len[0] - len[2]) < 0.25 * widest && Math.abs(len[1] - len[3]) < 0.25 * widest;
  const tan = Math.tan(s.pitch * Math.PI / 180), cap = s.pitch >= 50 ? 12 : 5;
  if (s.roof === 'gable' && box) {
    const p = len[0] >= len[1] ? outer : [outer[1], outer[2], outer[3], outer[0]];        // p0-p1 is a long side
    const rise = Math.min(G.dist(p[1], p[2]) / 2 * tan, cap), r1 = at(G.mid(p[1], p[2]), H + rise), r0 = at(G.mid(p[3], p[0]), H + rise);
    const eave = (q) => at(q, H);
    face(t, [eave(p[0]), eave(p[1]), r1, r0], Array(4).fill(s.roofCol), UP);
    face(t, [eave(p[2]), eave(p[3]), r0, r1], Array(4).fill(s.roofCol), UP);
    for (const { a, b, role, shop, axes } of faces) { const end = G.dist(G.mid(a, b), [r1[0], r1[2]]) < 0.05 ? r1 : G.dist(G.mid(a, b), [r0[0], r0[2]]) < 0.05 ? r0 : null, m = end && [end[0], end[2]]; facadeWall(t, a, b, H, (q) => (q === m ? H + rise : H), m, f, role, 0, shop, axes); }
    count.gabled++;
  } else if (s.roof !== 'flat' && !holes.length && area < 450) {
    // Not a real hip roof: the outline shrunk towards its middle and lifted.
    const span = 4 * area / len.reduce((x, y) => x + y, 0), rise = Math.min(span / 2 * tan * 0.7, cap);
    const top = outer.map((p) => [c[0] + (p[0] - c[0]) * 0.3, c[1] + (p[1] - c[1]) * 0.3]); plain();
    outer.forEach((p, i) => { const j = (i + 1) % outer.length; face(t, [at(p, H), at(outer[j], H), at(top[j], H + rise), at(top[i], H + rise)], Array(4).fill(s.roofCol), UP); });
    lid(t, { outer: top, holes: [] }, H + rise, s.roofCol);
    count.hipped++;
  } else {
    lid(t, { outer, holes }, H, s.roofCol); plain();
    count.flat++;
  }
}

function addBarrier(points, { width, height, colour }) {
  const dense = G.subdivide(points, 3), p = bends(dense, dense.map(groundAt), 0.1, 40).map((i) => dense[i]), { left, right } = G.offsetLine(p, width), top = dark(colour, 1.1), hs = p.map(groundAt), up = (q, n, y) => at(q, hs[n] + y), low = -0.25;
  for (let i = 0; i < p.length - 1; i++) {
    const t = tileAt(G.mid(p[i], p[i + 1]));
    for (const [q, n, r, m] of [[left[i + 1], i + 1, left[i], i], [right[i], i, right[i + 1], i + 1]]) face(t, [up(q, n, low), up(r, m, low), up(r, m, height), up(q, n, height)], [dark(colour), dark(colour), colour, colour], [r[1] - q[1], 0, q[0] - r[0]]);
    face(t, [up(left[i], i, height), up(right[i], i, height), up(right[i + 1], i + 1, height), up(left[i + 1], i + 1, height)], Array(4).fill(top), UP);
    if (width >= 0.5) { collide(left[i], left[i + 1]); collide(right[i], right[i + 1]); } else collide(p[i], p[i + 1]);
  }
  for (const [i, j] of [[0, 1], [p.length - 1, p.length - 2]]) {
    face(tileAt(p[i]), [up(left[i], i, low), up(right[i], i, low), up(right[i], i, height), up(left[i], i, height)], [dark(colour), dark(colour), colour, colour], [p[i][0] - p[j][0], 0, p[i][1] - p[j][1]]);
  }
  count.barriers++;
}

// Does a line touch the box around a ring?
function crosses(line, ring) {
  const x = ring.map((p) => p[0]), z = ring.map((p) => p[1]), x0 = Math.min(...x), x1 = Math.max(...x), z0 = Math.min(...z), z1 = Math.max(...z);
  return line.some((p, i) => { const q = line[i + 1] ?? p; return Math.max(p[0], q[0]) >= x0 && Math.min(p[0], q[0]) <= x1 && Math.max(p[1], q[1]) >= z0 && Math.min(p[1], q[1]) <= z1; });
}

// The stretches of a road or a hedge that were there. A line can have been
// there in part, and it stops at the wall of a building that stood then.
function stretches(id, line) {
  const squares = parts.get(id) ?? [], near = layer.added.filter((b) => line.length && crosses(line, b.outer));
  if (!squares.length && !near.length) return [line];
  const out = []; let run = [];
  // Only the bends of the map's own line and the two ends are kept, not every 3 m.
  const bend = (p) => line.some((q) => G.dist(p, q) < 1e-6);
  const end = () => { if (run.length > 1 && G.dist(run[0], run.at(-1)) >= 6) out.push(run.filter((p, i) => !i || i === run.length - 1 || bend(p))); run = []; };
  for (const p of G.subdivide(line, 3)) {
    if (squares.some(([x, z, size]) => p[0] >= x && p[0] < x + size && p[1] >= z && p[1] < z + size) || near.some((b) => G.pointInRing(p, b.outer))) end(); else run.push(p);
  }
  end(); if (squares.length) count.cut++;
  return out;
}

// ---------------------------------------------------------------- read the map

const toEdge = (p, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(p[0] - a[0] - dx * u, p[1] - a[1] - dz * u); };
function nameStreet(line, name) {
  const p = G.subdivide(line, 60);
  for (let i = 0; i < p.length - 1; i++) { const t = tileAt(G.mid(p[i], p[i + 1])); if (!t.names.includes(name)) t.names.push(name); t.streets.push([p[i], p[i + 1], t.names.indexOf(name)]); const low = name.toLowerCase(); if (!named.has(low)) named.set(low, []); named.get(low).push([p[i], p[i + 1]]); }
}
const substations = [];
const tracks = [];                                           // laid when all the roads are known
const litRoads = [];                                         // for the street lamps: { kind, lit, name, width, line }
const roadPoints = [];                                       // places where a person can stand
for (const e of raw.elements) {
  const tags = e.tags || {};
  if (e.type === 'node') continue;
  if (tags.power === 'substation' && e.type === 'way' && !gone.has(key(e))) {
    const [x, z] = G.centroid(G.cleanRing(pts(e.geometry)));
    substations.push([x, groundAt([x, z]) + 1.5, z]);
  }
  if (tags.building) { for (const poly of polysOf(e)) addBuilding(e, poly); continue; }

  const isArea = e.type === 'relation' || (closed(e) && (!tags.highway || tags.area === 'yes' || tags.highway === 'platform'));
  const style = S.areaStyle(tags);
  if (isArea && style) {
    const polys = polysOf(e), kind = tags.landuse || tags.amenity || tags.leisure || tags.natural || tags.highway || tags.place || 'area';
    if (polys.length) features.areas.push({ id: key(e), kind, outers: polys.map((p) => r2(p.outer)) });
    const then = shapes.get(key(e));
    if (gone.has(key(e))) continue;
    for (const poly of then?.outer ? [{ outer: G.cleanRing(then.outer), holes: [] }] : polys) { addArea(poly, style.colour, style.order, kind); grounds.push([key(e), kind, r2(poly.outer)]); }
    if (then?.outer) count.reshaped++;
    continue;
  }
  if (e.type !== 'way') continue;
  const line = pts(e.geometry), there = !gone.has(key(e));

  if (tags.highway) {
    const strips = S.roadStyle(tags);
    if (!strips) continue;
    features.ways.push({ id: key(e), kind: tags.highway, name: tags.name, width: strips.at(-1).width, level: tags.tunnel ? 'tunnel' : tags.bridge ? 'bridge' : undefined, line: r2(line) });
    if (!there) continue;
    if (shapes.has(key(e))) count.reshaped++;
    for (const piece of shapes.has(key(e)) ? [shapes.get(key(e)).line] : stretches(key(e), line)) {
      if (!crossings.hidden.includes(key(e))) { for (const s of strips) addStrip(piece, s); plan.roads.push([strips.at(-1).width, tags.highway, piece, key(e)]); }
      if (!tags.tunnel) { addStreet(tags.highway, piece); if (!tags.bridge) litRoads.push({ kind: tags.highway, lit: tags.lit, name: tags.name, width: strips.at(-1).width, line: piece }); }
      if (!tags.tunnel) for (const p of piece) roadPoints.push(p);
      if (tags.name) nameStreet(piece, tags.name);
    }
    count.roads++;
  } else if (tags.railway === 'rail' && !tags.tunnel) {
    features.ways.push({ id: key(e), kind: 'rail', width: S.RAIL.ballast.width, line: r2(line) });
    if (!there) continue;
    tracks.push(line); plan.rails.push(line); count.rails++;
  } else if (tags.railway === 'platform' || tags.public_transport === 'platform') {
    if (there) addStrip(line, { width: 3, colour: [140, 138, 132], order: 7 });
  } else if (S.WATERWAY[tags.waterway] && !tags.tunnel) {
    if (!there) continue;
    addStrip(line, S.WATERWAY[tags.waterway]); plan.water.push([S.WATERWAY[tags.waterway].width, line]);
  } else if (S.BARRIERS[tags.barrier]) {
    features.ways.push({ id: key(e), kind: tags.barrier, width: S.BARRIERS[tags.barrier].width, line: r2(line) });
    if (there) for (const piece of stretches(key(e), line)) addBarrier(piece, S.BARRIERS[tags.barrier]);
  }
}

// Garages and sheds that only the building register has, from tools/outbuildings.py. Their ids begin with b.
for (const b of sheds) addBuilding({ type: 'b', id: b.id.slice(1), tags: { building: b.area >= 14 ? 'garage' : 'shed' } }, { outer: G.cleanRing(b.outer), holes: [] });

for (const { id, kind, outer } of layer.areas) { const style = S.areaStyle({ natural: kind, landuse: kind }); addArea({ outer: G.cleanRing(outer), holes: [] }, style.colour, style.order, kind); grounds.push([id, kind, outer]); }      // woods, ponds and fields that are gone today
for (const r of layer.roads) {                               // roads of that year that are not in the map of today
  for (const piece of stretches(r.id, r.line)) { addStreet(r.kind, piece); if (r.name) nameStreet(piece, r.name); const strips = S.roadStyle({ highway: r.kind }) ?? []; for (const s of strips) addStrip(piece, s); if (strips.length) { plan.roads.push([strips.at(-1).width, r.kind, piece, r.id]); litRoads.push({ kind: r.kind, name: r.name, width: strips.at(-1).width, line: piece }); } }
  roadPoints.push(...r.line); count.roadsBack++;
}
for (const { line } of layer.tracks) { tracks.push(line); plan.rails.push(line); count.rails++; }
for (const b of layer.added) {
  if (gone.has(`added-${b.id}`)) continue;
  addBuilding({ id: 9e11 + Number(b.id), tags: { building: b.kind || 'yes' }, seen: `added-${b.id}` }, { outer: G.cleanRing(ORDINARY.know[`added-${b.id}`]?.outline ?? b.outer), holes: [] });
  count.added++;
}
// The spirits factory has its houses from the data of the landmarks. They are built like all others, from what is said about them there.
for (const [n, h] of (SPIRITS?.houses ?? []).entries()) {
  const [ux, uz] = SPIRITS.along, spot = (s, o) => [SPIRITS.at[0] + ux * s - uz * o, SPIRITS.at[1] + uz * s + ux * o], [a, b] = h.from, [c, d] = h.out, seen = `spirits-${n}`, long = b - a > d - c ? 's' : 'o';
  measured[seen] = { parts: [{ wall: h.wall, rise: h.rise, ...(h.ridge === 'up' ? { roof: 'shed', up: [-uz, ux] } : { roof: h.ridge === long ? 'gable' : 'across' }) }] }; uses[seen] = ['industry', 1];
  PLAN84[seen] = [{ built: 1904, wall: ['brick', h.brick], roof: 'tile', window: 'arch', bays: 3.1, storeys: Math.round(h.wall / 3.8) }];
  addBuilding({ id: 91e10 + n, tags: { building: 'industrial' }, seen }, { outer: [spot(a, c), spot(b, c), spot(b, d), spot(a, d)], holes: [] }); count.added++;
}
for (const [n, D] of [...BACK, ...ORDINARY.houses].entries()) { addBuilding({ id: 92e10 + n, tags: { building: 'yes' }, seen: D.id ?? D.building }, { outer: G.cleanRing(D.outline.map(placed(D))), holes: [] }); count.added++; }
families(standing);
for (const f of raise) f();
// Its yard, the sculptures, the pools, a painted gable, the gables of the folk high school and the bays of Trollsjögården: made by hand, and no houses.
for (const [D, make] of [[SPIRITS, buildYard], [LANDMARKS.school, buildSchoolGables], [LANDMARKS.careHome, buildCareHome], ...LANDMARKS.pools.map((d) => [d, buildPool]), ...LANDMARKS.basins.map((d) => [d, buildBasin]), ...LANDMARKS.sculptures.map((d) => [d, buildSculpture]), ...LANDMARKS.murals.map((d) => [d, buildMural])]) {
  if (!D) continue;
  const made = make(D, { shadeOf, base: groundAt(D.ground ?? D.at) }); handmade.push(made); made.solid.forEach((p, i) => collide(p, made.solid[(i + 1) % made.solid.length]));
}
lift = 0;
for (const made of [railway, ...handmade]) placeMade(made);

// ---------------------------------------------------------------- the railway and its bridges

// Tracks come in pieces. Joined, a bridge is never cut in two.
function joined(lines) {
  const left = lines.slice(), out = [], same = (p, q) => G.dist(p, q) < 0.05;
  while (left.length) {
    let l = left.pop();
    for (let grew = true; grew;) { grew = false; for (let n = 0; n < left.length; n++) { const o = left[n]; if (same(o[0], l.at(-1))) l = l.concat(o.slice(1)); else if (same(o.at(-1), l[0])) l = o.slice(0, -1).concat(l); else continue; left.splice(n, 1); grew = true; break; } }
    out.push(l);
  }
  return out;
}
const DECK = { thick: 0.9, colour: [118, 114, 106], side: [128, 126, 120], under: [70, 68, 66], wall: [122, 120, 114], half: 2.5 };
const roadsNear = (p, reach) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [s, e, half] of roadCells.get(cellOf(p[0] + a * 20, p[1] + b * 20)) ?? []) if (toEdge(p, s, e) < half + reach) return true; return false; };
count.bridges = 0; const bridges = [], decks = [];
function layTrack(line) {
  // Every metre of the track: the ground, and the height it would have without the dips under it.
  const p = G.subdivide(line, 1), g = p.map(groundAt), n = p.length, step = p.map((q, i) => (i ? G.dist(q, p[i - 1]) : 0)), y = g.slice(), dip = new Uint8Array(n);
  const up = g.map((h, i) => { let a = h, b = h; for (let d = 0, j = i; j > 0 && d < 35; j--) { d += step[j]; a = Math.max(a, g[j - 1]); } for (let d = 0, j = i; j < n - 1 && d < 35; j++) { d += step[j + 1]; b = Math.max(b, g[j + 1]); } return Math.min(a, b); });
  for (let i = 0; i < n; i++) if (up[i] - g[i] > 0.9) {
    let e = i; while (e + 1 < n && up[e + 1] - g[e + 1] > 0.9) e++;
    if (Math.max(...up.slice(i, e + 1).map((h, j) => h - g[i + j])) < 2) { i = e; continue; }      // a hollow that nobody could walk through under a bridge: the track goes down into it
    const a = Math.max(0, i - 2), b = Math.min(n - 1, e + 2), ya = g[a], yb = g[b], long = b - a;
    for (let j = a; j <= b; j++) { y[j] = ya + (yb - ya) * (j - a) / (b - a || 1); dip[j] = long >= 10 ? 1 : 0; }
    if (long >= 10) decks.push({ a: p[a], b: p[b], ya, yb });
    i = b;
  }
  // Ballast on the ground where there is no bridge, and the two rails.
  let run = []; const flush = () => { if (run.length > 1) addStrip(thin(run), S.RAIL.ballast, false); run = []; };
  p.forEach((q, i) => { if (dip[i] && dip[i - 1] && dip[i + 1]) flush(); else run.push(q); }); flush();
  const flush2 = p.map((c, i) => roadsNear(c, 0.5) && !dip[i]), keep = bends(p, y.map((h, i) => h - (flush2[i] ? 0.13 : 0)), 0.05, 40), q = keep.map((i) => p[i]);
  for (const s of Object.values(G.offsetLine(q, S.RAIL.gauge))) for (let j = 0; j < s.length - 1; j++) {
    const t = tileAt(G.mid(s[j], s[j + 1])), h = (m) => y[keep[m]] + (flush2[keep[m]] ? 0.03 : 0.16), l = G.dist(s[j], s[j + 1]) || 1, nx = -(s[j + 1][1] - s[j][1]) / l * 0.05, nz = (s[j + 1][0] - s[j][0]) / l * 0.05;
    const c = (m, w, d) => at([s[m][0] + nx * w, s[m][1] + nz * w], h(m) - d);
    face(t, [c(j, -1, 0), c(j, 1, 0), c(j + 1, 1, 0), c(j + 1, -1, 0)], Array(4).fill([132, 126, 120]), UP);
    for (const w of [-1, 1]) face(t, [c(j, w, 0.2), c(j + 1, w, 0.2), c(j + 1, w, 0), c(j, w, 0)], Array(4).fill([70, 58, 50]), [nx * w, 0, nz * w]);
  }
}
// The points of a line on the ground that matter: where it bends, sideways or up and down, by more than `off` metres.
function bends(p, y, off, most) {
  const keep = [0];
  for (let a = 0; a < p.length - 1;) {
    let e = a + 1;
    for (let b = a + 2, d = G.dist(p[a], p[a + 1]); b < p.length; b++) {
      d += G.dist(p[b - 1], p[b]); if (d > most) break; let fits = true;
      for (let j = a + 1; j < b && fits; j++) { const l = G.dist(p[a], p[b]) || 1, u = ((p[j][0] - p[a][0]) * (p[b][0] - p[a][0]) + (p[j][1] - p[a][1]) * (p[b][1] - p[a][1])) / (l * l), q = [p[a][0] + (p[b][0] - p[a][0]) * u, p[a][1] + (p[b][1] - p[a][1]) * u]; fits = Math.abs(y[a] + (y[b] - y[a]) * u - y[j]) < off && G.dist(q, p[j]) < 0.04; }
      if (!fits) break; e = b;
    }
    keep.push(a = e);
  }
  return keep;
}
const thin = (l) => l.filter((p, i) => !i || i === l.length - 1 || i % 8 === 0);

// One bridge for one track, from a to b: the deck, a beam along each side, and the walls that carry it.
function addDeck({ a, b, ya, yb }, beams = [-1, 1]) {
  const t = tileAt(G.mid(a, b)), l = G.dist(a, b), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], v = [-u[1], u[0]], w = DECK.half; count.bridges++;
  const spot = (s, o) => [a[0] + u[0] * s + v[0] * o, a[1] + u[1] * s + v[1] * o], y = (s) => ya + (yb - ya) * s / l, box = (s, o, d) => at(spot(s, o), y(s) + d);
  const flat = (o0, o1, d, c, way) => face(t, [box(0, o0, d), box(l, o0, d), box(l, o1, d), box(0, o1, d)], Array(4).fill(c), way);
  const tall = (o, d0, d1, c, sign) => face(t, [box(0, o, d0), box(l, o, d0), box(l, o, d1), box(0, o, d1)], Array(4).fill(c), [v[0] * sign, 0, v[1] * sign]);
  flat(-w, w, 0, DECK.colour, UP); flat(-w, w, -DECK.thick, DECK.under, DOWN);
  for (const s of beams) { tall(s * w, -DECK.thick, 0.35, DECK.side, s); tall(s * (w - 0.3), 0, 0.35, DECK.side, -s); flat(s * w, s * (w - 0.3), 0.35, DECK.side, UP); }
  let floor = Infinity; for (let s = 0; s <= l; s++) floor = Math.min(floor, groundAt(spot(s, 0)));
  const feet = [];
  for (const end of [0, 1]) {                                // the wall stands where the ground has come down to the road
    const foot = [-w, w].map((o) => { for (let s = 0; s < l * 0.45; s += 0.25) { const q = end ? l - s : s; if (groundAt(spot(q, o)) < floor + 0.7) return q; } return end ? l * 0.9 : l * 0.1; });
    const p = spot(foot[0], -w), q = spot(foot[1], w), sign = end ? -1 : 1;
    face(t, [at(p, floor - 0.5), at(q, floor - 0.5), at(q, y(foot[1]) - DECK.thick), at(p, y(foot[0]) - DECK.thick)], [dark(DECK.wall), dark(DECK.wall), DECK.wall, DECK.wall], [u[0] * sign, 0, u[1] * sign]);
    t.under.push([p, q, -300, Math.min(ya, yb) - 1.5]); feet.push([p, q, y(foot[0]), y(foot[1])]);
  }
  t.decks.push([a, b, ya, yb, w]); bridges.push({ at: G.mid(a, b), clear: Math.min(ya, yb) - DECK.thick - floor });
  return { a, b, ya, yb, u, v, floor, feet, w };
}

// Bridges side by side, with the openings between them closed.
function addCover(list) {
  const u = [list[0].b[0] - list[0].a[0], list[0].b[1] - list[0].a[1]], l = Math.hypot(...u), v = [-u[1] / l, u[0] / l], off = (d) => d.a[0] * v[0] + d.a[1] * v[1];
  for (const d of list) if ((d.b[0] - d.a[0]) * u[0] + (d.b[1] - d.a[1]) * u[1] < 0) [d.a, d.b, d.ya, d.yb] = [d.b, d.a, d.yb, d.ya];
  const row = list.sort((p, q) => off(p) - off(q)).map((d, n) => addDeck(d, [...(n ? [] : [-1]), ...(n === list.length - 1 ? [1] : [])]));
  for (let n = 0; n < row.length - 1; n++) {
    const p = row[n], q = row[n + 1], t = tileAt(G.mid(p.a, p.b)), edge = (d, s, end) => { const c = end ? d.b : d.a; return [c[0] + d.v[0] * d.w * s, c[1] + d.v[1] * d.w * s]; };
    const top = [[edge(p, 1, 0), p.ya], [edge(p, 1, 1), p.yb], [edge(q, -1, 1), q.yb], [edge(q, -1, 0), q.ya]];
    if ((top[3][0][0] - top[0][0][0]) * v[0] + (top[3][0][1] - top[0][0][1]) * v[1] < 0.05) continue;                          // these two touch
    face(t, top.map(([c, y]) => at(c, y)), Array(4).fill(DECK.colour), UP); face(t, top.map(([c, y]) => at(c, y - DECK.thick)), Array(4).fill(DECK.under), DOWN);
    for (const end of [0, 1]) { const [, a, , ya] = p.feet[end], [b, , yb] = q.feet[end], low = Math.min(p.floor, q.floor) - 0.5, s = end ? -1 : 1; face(t, [at(a, low), at(b, low), at(b, yb - DECK.thick), at(a, ya - DECK.thick)], [dark(DECK.wall), dark(DECK.wall), DECK.wall, DECK.wall], [u[0] * s, 0, u[1] * s]); t.under.push([a, b, -300, Math.min(ya, yb) - 1.5]); }
    t.decks.push([G.mid(p.a, q.a), G.mid(p.b, q.b), (p.ya + q.ya) / 2, (p.yb + q.yb) / 2, G.dist(p.a, q.a) / 2]);
  }
}

// A crown leans out over the street, and its top is not always above the
// trunk. A trunk that lands on a road is moved off it, at most 3 m.
const roadCells = new Map(), cellOf = (x, z) => `${Math.floor(x / 20)},${Math.floor(z / 20)}`;
const nowRoads = features.ways.filter((w) => S.isRoad(w.kind) && !gone.has(w.id) && w.level !== 'tunnel').map((w) => ({ ...w, line: layer.shapes[w.id]?.line ?? w.line }));
for (const w of [...nowRoads, ...layer.roads.map((r) => ({ ...r, width: S.roadStyle({ highway: r.kind })?.at(-1).width ?? 2 }))]) {
  if (w.line.every(railway.onPlatform)) continue;                                           // a path on a platform does not cross the track beside it
  const p = G.subdivide(w.line, 10);
  for (let i = 0; i < p.length - 1; i++) { const m = cellOf(...G.mid(p[i], p[i + 1])); if (!roadCells.has(m)) roadCells.set(m, []); roadCells.get(m).push([p[i], p[i + 1], w.width / 2 + 0.5]); }
}
for (const l of joined(tracks)) layTrack(l);
for (const d of decks) d.group = (crossings.covered ?? []).findIndex((c) => G.dist(G.mid(d.a, d.b), c.at) < 40);
for (const d of decks) if (d.group < 0) addDeck(d);
(crossings.covered ?? []).forEach((c, n) => addCover(decks.filter((d) => d.group === n)));
function offRoad(p) {
  const from = p;
  for (let pass = 0; pass < 3; pass++) {
    let hit = false;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [s, e, half] of roadCells.get(cellOf(p[0] + a * 20, p[1] + b * 20)) ?? []) {
      const dx = e[0] - s[0], dz = e[1] - s[1], u = Math.max(0, Math.min(1, ((p[0] - s[0]) * dx + (p[1] - s[1]) * dz) / (dx * dx + dz * dz || 1))), q = [s[0] + dx * u, s[1] + dz * u], d = G.dist(p, q);
      if (d < half) { const k = d > 0.01 ? half / d : 0; if (!k) return null; p = [q[0] + (p[0] - q[0]) * k, q[1] + (p[1] - q[1]) * k]; hit = true; }
    }
    if (!hit) return G.dist(from, p) <= 3 ? p : null;
  }
  return null;
}
// The cemeteries: broad paths, gravel, hedges and walls with an opening for every path, and trees.
for (const { width, line } of YARDS.flatMap((y) => y.paths)) {
  addStrip(line, { width, colour: [132, 126, 110], order: 3.4 }); plan.roads.push([width, 'footway', line, 'graves']);
  const p = G.subdivide(line, 10); for (let i = 0; i < p.length - 1; i++) { const m = cellOf(...G.mid(p[i], p[i + 1])); if (!roadCells.has(m)) roadCells.set(m, []); roadCells.get(m).push([p[i], p[i + 1], width / 2 + 0.5]); }
}
for (const y of YARDS) {
  for (const ring of y.grounds) addArea({ outer: ring, holes: [] }, S.COVER[6].slice(0, 3), 2.5);
  for (const { line, height, width = 0.6 } of y.hedges) for (const piece of gaps(line, (p) => roadsNear(p, -0.5))) addBarrier(piece, { ...S.BARRIERS.hedge, width, height });
  for (const { line, height } of y.walls) for (const piece of gaps(line, (p) => roadsNear(p, -0.3))) addBarrier(piece, { ...S.BARRIERS.wall, width: 0.5, height });
  plants.trees.push(...y.trees); plants.bushes.push(...y.bushes);
}
count.trees = 0; count.bushes = 0;
for (const [x, z, h, r] of plants.trees) {
  const p = handmade.reduce((q, made) => q && made.tree(q), offRoad([x, z]));
  if (!p) continue;
  tileAt(p).plants.push([p[0], p[1], h, r, 0]); count.trees++;
  const b = 0.12 + h * 0.012, c = [[-b, -b], [b, -b], [b, b], [-b, b]].map((d) => [p[0] + d[0], p[1] + d[1]]);
  c.forEach((a, i) => tileAt(p).walls.push([a, c[(i + 1) % 4]]));
}
// What looks like a bush in the middle of a pitch is a goal, a bench or a person.
const pitches = [...grounds.filter(([, kind]) => kind === 'pitch').map(([, , outer]) => outer), ...layer.grounds.filter((g) => g.over).map((g) => g.outer)], onPitch = (p) => pitches.some((ring) => G.pointInRing(p, ring) && ring.every((a, i) => G.toSegment(p, a, ring[(i + 1) % ring.length]) > 2));
for (const [x, z, h] of plants.bushes) if (!onPitch([x, z]) && offRoad([x, z])?.[0] === x && handmade.every((made) => made.bush([x, z]))) { tileAt([x, z]).plants.push([x, z, h, Math.max(0.7, Math.min(1.3, h * 0.6)), 1]); count.bushes++; }

// ---------------------------------------------------------------- places and the start

const yawTowards = (from, to) => Math.atan2(from[0] - to[0], from[1] - to[1]);    // the camera looks along -z at yaw 0
const toRing = (p, ring) => Math.min(...ring.map((a, i) => toEdge(p, a, ring[(i + 1) % ring.length])));
const clearance = (p) => Math.min(99, ...outlines.filter((o) => G.dist(p, o.c) < o.reach + 20).map((o) => (G.pointInRing(p, o.ring) ? 0 : toRing(p, o.ring))));

// A place is a spot on a road with open ground around it, about 30 m from
// the building it is named after, looking at that building.
const places = [];
for (const name of S.PLACES) {
  const called = S.THEN[name] ?? name;
  const e = raw.elements.find((x) => x.tags && x.tags.name === name && x.type !== 'node');
  if (!e) { console.warn(`  place not on the map: ${name}`); continue; }
  if (!came(name)) continue;
  const poly = polysOf(e)[0];
  if (!poly) { const line = pts(e.geometry), m = line[Math.floor(line.length / 2)]; places.push({ name: called, x: m[0], z: m[1], yaw: 0 }); continue; }
  const c = G.centroid(poly.outer);
  let best = null;
  for (const p of roadPoints) {
    if (G.dist(p, c) > 150) continue;
    const d = toRing(p, poly.outer), score = Math.abs(d - 30) - Math.min(clearance(p), 6) * 4;
    if (!best || score < best.score) best = { p, score };
  }
  places.push({ name: called, x: best.p[0], z: best.p[1], yaw: yawTowards(best.p, c) });
}
const find = (name) => places.find((p) => p.name === name);
const station = find('Eslövs stationshus'), square = find('Stora torg');
const spawn = { x: station.x, z: station.z, yaw: yawTowards([station.x, station.z], [square.x, square.z]) };    // outside the station, facing the square

// ---------------------------------------------------------------- things that show what a place is for

let shown;
{
  shown = buildThings(THINGS, { year: YEAR, past,
    raw, key, gone, shapes, polysOf, pts, groundAt, shadeOf, lay, collide, houses: standing, housesNear: (p) => [...new Set(nearby(standCells, p, 1))], streetsNear: (p) => nearby(streetCells, p, 2), roadsNear, tracks, toEdge, shops: SHOPS.map((s) => (s[4] > OLDEST && s[4] > YEAR ? [null, ...s.slice(1)] : s)), stones: YARDS.flatMap((y) => y.stones),
    trees: [...tiles.values()].flatMap((t) => t.plants), keepOff: [...places.map((p) => [p.x, p.z, 4]), [...railway.spot(-20, 0), 7], ...handmade.flatMap((made) => made.keep)], hard: (p) => { const c = coverAt(p[0], p[1]); return c === 4 ? 'yes' : !c && 'maybe'; },
  });
  shown.named = shown.marks.length; shown.marks.push(...handmade.map((made) => made.mark).filter(Boolean));
  // The lamps come last and take what room is left.
  const { frame } = shown.room, light = [...shown.lights], DARKLY = [44, 44, 46];
  {
    const at = (s, o) => railway.spot(s, o), along = (() => { const [a, b] = [at(0, 0), at(0, 1)]; return [b[0] - a[0], b[1] - a[1]]; })(), over = (p, y) => y - groundAt(p);
    for (let o = 20; o < 88; o += 11) light.push([at(23.45, o), over(at(23.45, o), 4.3), along, BARE]);                // under the platform roof
    for (const o of [-34, -10, 24, 52, 80, 108, 136, 164]) light.push([at(9.3, o), over(at(9.3, o), 5.1), along, LOW]); // on the first platform
    for (const o of [100, 128, 156]) light.push([at(23.45, o), over(at(23.45, o), 5.1), along, LOW]);
    for (const o of [22, 50, 78]) light.push([at(39.5, o), over(at(39.5, o), 5.1), along, LOW]);
    light.push([at(-17.3, 0), over(at(-17.3, 0), 3.9), along, BARE], ...(STATION.tunnel.mouth ? [[at(railway.tunnel.end + 5, 7.5), 4.6, along, LOW]] : []));
  }
  for (const made of handmade) for (const [p, h, way] of made.lights ?? []) light.push([p, h, way, BARE]);
  const { lamps, count: n } = placeLamps({ roads: litRoads, extra: light, ...shown.room, housesNear: (p) => [...new Set(nearby(standCells, p, 1))], groundAt, collide, tight: (p, r) => [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].some(([x, z]) => tileAt([p[0] + x, p[1] + z]).walls.some(([a, b]) => toEdge(p, a, b) < r)),
    wire: (a, b) => { const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], m = frame(c, [0, 1], 0), q = [a, b].map((p) => { const [s, o] = m.local([p[0], p[1]]); return [s, p[2], o]; }); m.beam('plain', q[0], q[1], 0.03, 0.03, DARKLY); } });
  shown.lamps = lamps; for (const l of lamps) tileAt(l.at).lamps.push(l);
  console.log(`  ${lamps.length} street lamps: ${Object.entries(n).map(([k, v]) => `${v} ${k}`).join(', ')}`);
  placeFaces(shown.faces);
}

// ---------------------------------------------------------------- write the pack

const pad = (n) => (n + 3) & ~3;
function blob(t) {
  const cx = (t.i + 0.5) * TILE, cz = (t.k + 0.5) * TILE;
  const cm = (v, where) => { const r = Math.round(v * 100); if (r < -32768 || r > 32767) throw new Error(`tile ${t.i},${t.k}: ${where} does not fit in 16 bits`); return r; };
  const flat = (items) => {
    const pos = [], col = [];
    for (const it of items) for (const tri of it.tris) for (const p of tri) { pos.push(p[0], 0, p[1]); col.push(...it.colour); }
    return { pos, col };
  };
  t.area.sort((a, b) => a.order - b.order || b.size - a.size);
  t.line.sort((a, b) => a.order - b.order);
  const mapped = covered(t), meshes = { area: flat(mapped ? [] : t.area), line: flat(t.line), solid: t.solid }, parts = [], sections = {};
  let offset = 0;
  const add = (name, array) => { const bytes = Buffer.from(array.buffer, array.byteOffset, array.byteLength); sections[name] = [offset, bytes.length]; parts.push(bytes); const fill = pad(bytes.length) - bytes.length; if (fill) parts.push(Buffer.alloc(fill)); offset += pad(bytes.length); };
  for (const [name, m] of Object.entries(meshes)) {
    add(`${name}Pos`, Int16Array.from(m.pos, (v, n) => cm(v - (n % 3 === 0 ? cx : n % 3 === 2 ? cz : 0), name)));
    add(`${name}Col`, Uint8Array.from(m.col, (v) => Math.max(0, Math.min(255, Math.round(v)))));
  }
  if (t.wall.pos.length) {                                    // walls with windows
    const w = t.wall, byte = (v) => Math.max(0, Math.min(255, Math.round(v)));
    add('wallPos', Int16Array.from(w.pos, (v, n) => cm(v - (n % 3 === 0 ? cx : n % 3 === 2 ? cz : 0), 'wall'))); add('wallCol', Uint8Array.from(w.col, byte));
    add('wallSpot', Uint16Array.from(w.spot, (v, n) => { const q = Math.round(v * (n % 2 ? 1024 : 256)); if (q < 0 || q > 65535) throw new Error(`tile ${t.i},${t.k}: a wall with ${v} bays or storeys`); return q; }));
    for (const name of ['size', 'kind', 'extra', 'trim']) add(`wall${name[0].toUpperCase()}${name.slice(1)}`, Uint8Array.from(w[name], byte));
  }
  const seg = (list, extra) => Int16Array.from(list.flatMap((s) => [cm(s[0][0] - cx, 'wall'), cm(s[0][1] - cz, 'wall'), cm(s[1][0] - cx, 'wall'), cm(s[1][1] - cz, 'wall'), ...(extra ? [s[2]] : [])]));
  add('walls', seg(t.walls, false));
  add('streets', seg(t.streets, true));
  if (t.plants.length) add('plants', Int16Array.from(t.plants.flatMap((p) => [cm(p[0] - cx, 'tree'), cm(p[1] - cz, 'tree'), cm(p[2], 'tree'), cm(p[3], 'tree'), p[4]])));
  if (t.lamps.length) add('lamps', Int16Array.from(t.lamps.flatMap((l) => [cm(l.at[0] - cx, 'lamp'), cm(l.at[1] - cz, 'lamp'), cm(l.h, 'lamp'), Math.round(l.angle * 1000), l.kind, l.state])));
  const ground = gridOf(t.i, t.k); add('ground', ground.cm);
  if (t.decks.length) add('decks', Int16Array.from(t.decks.flatMap(([a, b, ya, yb, w]) => [cm(a[0] - cx, 'bridge'), cm(a[1] - cz, 'bridge'), cm(b[0] - cx, 'bridge'), cm(b[1] - cz, 'bridge'), cm(ya, 'bridge'), cm(yb, 'bridge'), cm(w, 'bridge')])));
  if (t.under.length) add('under', Int16Array.from(t.under.flatMap(([a, b, low, high]) => [cm(a[0] - cx, 'bridge'), cm(a[1] - cz, 'bridge'), cm(b[0] - cx, 'bridge'), cm(b[1] - cz, 'bridge'), cm(low, 'bridge'), cm(high, 'bridge')])));
  if (t.room.pos.length) {                                   // what is made by hand: rooms, stairs, platforms
    const q = t.room, byte = (v) => Math.max(0, Math.min(255, Math.round(v)));
    add('roomPos', Int16Array.from(q.pos, (v, n) => cm(v - (n % 3 === 0 ? cx : n % 3 === 2 ? cz : 0), 'room'))); add('roomCol', Uint8Array.from(q.col, byte)); add('roomUv', Int16Array.from(q.uv, (v) => cm(v, 'room'))); add('roomLook', Uint8Array.from(q.look));
  }
  if (t.floors.length) add('floors', Int16Array.from(t.floors.flatMap((f) => f.map((v, n) => (n === 9 ? v : cm(v - (n % 3 === 0 ? cx : n % 3 === 1 ? cz : 0), 'floor'))))));
  if (t.holes.length) add('holes', Int16Array.from(t.holes.flatMap((h) => h.flatMap((p) => [cm(p[0] - cx, 'hole'), cm(p[1] - cz, 'hole')]))));
  if (mapped) { const cells = new Uint8Array(TILE * TILE); for (let z = 0; z < TILE; z++) for (let x = 0; x < TILE; x++) cells[z * TILE + x] = coverAt(t.i * TILE + x + 0.5, t.k * TILE + z + 0.5); add('cover', cells); }
  const head = Buffer.from(JSON.stringify({ i: t.i, k: t.k, names: t.names, sections }));
  const size = Buffer.alloc(4); size.writeUInt32LE(pad(head.length));
  return { bytes: Buffer.concat([size, head, Buffer.alloc(pad(head.length) - head.length), ...parts]), triangles: (meshes.area.pos.length + meshes.line.pos.length + meshes.solid.pos.length + t.wall.pos.length + t.room.pos.length) / 9 };
}

const corners = [project(BOX.north, BOX.west), project(BOX.south, BOX.east)];
const [west, north, east, south] = corners.flat(), bounds = { west, north, east, south };
// Roads and fields run on past the box. Tiles that the player can never come near are left out.
const MARGIN = 500, near = (t) => (t.i + 1) * TILE > bounds.west - MARGIN && t.i * TILE < bounds.east + MARGIN && (t.k + 1) * TILE > bounds.north - MARGIN && t.k * TILE < bounds.south + MARGIN;
for (let i = Math.floor((bounds.west - MARGIN) / TILE); i * TILE < bounds.east + MARGIN; i++) for (let k = Math.floor((bounds.north - MARGIN) / TILE); k * TILE < bounds.south + MARGIN; k++) tileAt([(i + 0.5) * TILE, (k + 0.5) * TILE]);      // the ground has no holes
const blobs = [], index = {}, total = { triangles: 0, walls: 0, tiles: 0 };
let at0 = 0;
for (const [key, t] of [...tiles].sort((a, b) => a[1].i - b[1].i || a[1].k - b[1].k)) {
  if (!near(t)) continue;
  total.tiles++;
  const b = blob(t);
  index[key] = [at0, b.bytes.length]; at0 += b.bytes.length; blobs.push(b.bytes);
  total.triangles += b.triangles; total.walls += t.walls.length;
}
// Level crossings with barriers: where the road crosses the track, and which way the road runs.
function gates() {
  return crossings.barriers.map(({ name, at: spot, width, way }) => {
    const road = (layer.roads.find((r) => r.id === way) ?? features.ways.find((w) => w.id === way)).line; let best = null;
    for (const track of tracks) for (let i = 0; i < track.length - 1; i++) for (let j = 0; j < road.length - 1; j++) {
      const [a, b, c, d] = [track[i], track[i + 1], road[j], road[j + 1]], k = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]); if (Math.abs(k) < 1e-9) continue;
      const s = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / k, r = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / k; if (s < 0 || s > 1 || r < 0 || r > 1) continue;
      const p = [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s], l = G.dist(c, d); if (G.dist(p, spot) < 25 && (!best || G.dist(p, spot) < best.off)) best = { off: G.dist(p, spot), p, way: [(d[0] - c[0]) / l, (d[1] - c[1]) / l], sine: Math.abs(k) / l / G.dist(a, b) };
    }
    if (!best) throw new Error(`no crossing at ${name}`);
    return { name, x: Math.round(best.p[0] * 100) / 100, z: Math.round(best.p[1] * 100) / 100, dx: best.way[0], dz: best.way[1], width, back: Math.round(Math.min(12, 3.2 / best.sine + width / 2 * Math.sqrt(1 - best.sine ** 2) / best.sine) * 10) / 10 };
  });
}
const head = Buffer.from(JSON.stringify({
  version: 1, name: 'Eslöv', year: YEAR, leftOut: count.left, unsure: layer.unsure.length, tileSize: TILE, origin: ORIGIN, ground: S.GROUND, cover: S.COVER, bounds,
  spawn, places, substations, gates: gates(), tunnel: railway.tunnel, mapDate: raw.osm3s.timestamp_osm_base, credit: 'Map data © OpenStreetMap contributors, ODbL. Rolled back with aerial photos © Lantmäteriet, CC BY 4.0', tiles: index,
}));
const start = Buffer.alloc(8); start.write('KP98'); start.writeUInt32LE(pad(head.length), 4);
const pack = Buffer.concat([start, head, Buffer.alloc(pad(head.length) - head.length), ...blobs]);
save(`${OUT}/eslov.bin`, pack);
// The plan is drawn in tenths of a metre. Each corner is given as the way from the one before, which packs well.
const steps = (line) => { let x = 0, z = 0; return line.flatMap((p) => { const a = Math.round(p[0] * 10), b = Math.round(p[1] * 10), d = [a - x, b - z]; x = a; z = b; return d; }); };
const streetNames = new Map(); for (const t of tiles.values()) for (const [a, b, n] of t.streets) { const name = t.names[n]; if (!streetNames.has(name)) streetNames.set(name, []); streetNames.get(name).push([a, b]); }
if (past) for (const c of covers) {                           // an older map draws the fields that the photo shows, not those that are left today
  const step = 10, field = 7, has = (i, k) => { let n = 0; for (let z = 1; z < step; z += 2) for (let x = 1; x < step; x += 2) if (c.cells[(k * step + z) * c.width + i * step + x] === field) n++; return n > 12; };
  plan.areas.push({ colour: S.areaStyle({ landuse: 'farmland' }).colour, order: 0, size: 0, rings: G.outlines(c.width / step, c.height / step, has, 25, 0.8).map((r) => r.map(([i, k]) => [c.x + i * step, c.z + k * step])) });
}
plan.areas.sort((a, b) => a.order - b.order || b.size - a.size);
const planText = JSON.stringify({ year: YEAR, bounds, ground: S.GROUND, areas: plan.areas.map((a) => [a.colour, a.rings.map(steps)]), water: plan.water.map(([w, l]) => [w, steps(l)]), roads: plan.roads.map(([w, k, l]) => [w, k, steps(l)]), rails: plan.rails.map(steps), houses: plan.houses.map((h) => h.rings.map(steps)),
  tunnels: [[STATION.tunnel.half * 2, steps([railway.spot(0, 0), railway.spot(railway.tunnel.end, 0)])]], names: [...streetNames].map(([name, parts]) => [name, parts.map((p) => steps(p))]), marks: shown.marks.map(([word, x, z]) => [word, Math.round(x), Math.round(z)]), named: shown.named });
save(`${OUT}/plan.json`, planText);
// The town of this year as a list, for the tools that read the photos: tools/cover-year.py.
save(`data/work/town-${YEAR}.json`, JSON.stringify({
  year: YEAR, bounds, buildings: plan.houses.map(({ id, kind, rings }) => ({ id, kind, use: uses[id]?.[0], rings: rings.map(r2) })), roads: plan.roads.map(([width, kind, line, id]) => ({ id, kind, width, line: r2(line) })), rails: plan.rails.map(r2), areas: grounds,
}));
// How good the evidence is for each of them, in the same order as in the plan, and what the names on the map stand for. Only the year that was looked into has that.
if (ABOUT.researched) {
  const { page, work, answers } = scoreTown(YEAR, { houses: plan.houses, roads: plan.roads.map(([width, kind, line, id]) => ({ id: `${id}`, kind, width, line })), things: shown.things, yards: graves, use: (id) => uses[id]?.[0] });
  save(`${OUT}/confidence.json`, JSON.stringify({ ...page, yards: page.yards.map((y) => [y.set, y.name, steps(y.ring)]) })); save('data/work/confidence.json', JSON.stringify(work));
  // A petrol station has its name on the ground around it, and not on the roof.
  const signed = raw.elements.filter((e) => e.type !== 'node' && e.tags?.name), fuel = signed.filter((e) => e.tags.amenity === 'fuel').map((e) => ({ e, c: polysOf(e)[0] })).filter((f) => f.c).map((f) => ({ ...f, c: G.centroid(f.c.outer) }));
  const named = (id, x, z) => { const e = signed.find((q) => key(q) === id) ?? (PETROL.has(id) ? fuel.filter((f) => G.dist(f.c, [x, z]) < 50).sort((a, b) => G.dist(a.c, [x, z]) - G.dist(b.c, [x, z]))[0]?.e : null); return e ? { id: key(e), name: e.tags.name } : null; }, PETROL = new Set(THINGS.fuel.map((f) => f.canopy));
  save(`${OUT}/places.json`, JSON.stringify(tellPlaces(YEAR, { marks: shown.marks, places, answers, named })));
  console.log(`  Confidence Score ${page.town[0]} of 100: ${page.questions.map((q, n) => `${q} ${page.town[n + 1]}`).join(', ')}`);
  save('data/work/features.json', JSON.stringify({ bounds, ...features }));
  const rows = standing.filter((h) => h.told?.length === 1 && h.told[0].storeys && h.drawn?.length).map((h) => [h.id, h.told[0].storeys, Math.max(...h.drawn.filter((w) => w.above === 0 && (w.role === 'front' || w.role === 'street')).map((w) => w.storeys))]);
  save('data/work/fronts.json', JSON.stringify({ fronts, rows }));
  save('data/work/things.json', JSON.stringify({ lamps: (shown.lamps ?? []).map((l) => [...l.at.map((v) => Math.round(v * 100) / 100), l.h, l.kind, l.state]), things: shown.things, roofs: standing.filter((h) => h.canopy).map((h) => ({ id: h.id, at: h.c, under: h.canopy.under + h.canopy.lift })) }));
}

console.log(`Eslöv ${YEAR}, from the map of ${raw.osm3s.timestamp_osm_base.slice(0, 10)}: ${gone.size} things left out, ${count.added} put back, ${count.cut} lines cut, ${count.reshaped} in their old shape, ${count.roadsBack} old roads, ${layer.unsure.length} unsure`);
console.log(`  ${count.buildings} buildings (${count.gabled} gabled, ${count.hipped} hipped, ${count.flat} flat; ${count.measured} measured by laser; ${count.doors} with a front), ${count.roads} roads and paths, ${count.rails} tracks, ${count.areas} areas, ${count.barriers} hedges and walls, ${count.trees} trees, ${count.bushes} bushes`);
console.log(`  ${count.bridges} railway bridges with ${bridges.length ? `${Math.min(...bridges.map((b) => b.clear)).toFixed(1)} to ${Math.max(...bridges.map((b) => b.clear)).toFixed(1)}` : 'no'} m of room under them`);
console.log(`  ${total.tiles} tiles, ${Math.round(total.triangles)} triangles, ${total.walls} collision walls, ${places.length} places`);
console.log(`  ${OUT}/eslov.bin  ${(pack.length / 1048576).toFixed(1)} MB (${(gzipSync(pack).length / 1048576).toFixed(1)} MB gzipped), plan.json ${(gzipSync(planText).length / 1024).toFixed(0)} kB gzipped`);
if (shown.things.length) { const n = {}; for (const [kind] of shown.things) { const k = kind.split(':')[0]; n[k] = (n[k] ?? 0) + 1; } console.log(`  ${shown.things.length} things that show what places are for: ${Object.entries(n).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${v} ${k}`).join(', ')}`); }
