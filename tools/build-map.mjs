// Turns the frozen map extract into the pack that the game loads.
//   node tools/build-map.mjs
// In:  data/raw/eslov.osm.json.gz   (OpenStreetMap, ODbL)
// Out: public/map/eslov.bin         (index + one blob per 200 m tile)
// The same input always gives the same output. The layout of the pack is
// described in README.md.

import { readFileSync, writeFileSync, renameSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import earcut from 'earcut';
import * as G from './geo.mjs';
import * as S from './style.mjs';

const TILE = 200;                                           // metres
const ORIGIN = { lat: 55.8377321, lon: 13.3051287 };        // the station, as the map has it
const BOX = { south: 55.815, west: 13.265, north: 55.862, east: 13.345 };
const LIGHT = unit([-0.45, 0.8, 0.4]);                      // from the south-west, high

const raw = JSON.parse(gunzipSync(readFileSync('data/raw/eslov.osm.json.gz')));
const project = G.projector(ORIGIN.lat, ORIGIN.lon);
const pts = (geometry) => geometry.filter(Boolean).map((g) => project(g.lat, g.lon));
// The year layer: what to leave out of today's map, and what to put back, to
// get the town of that year. `--today` builds the map as it is now.
const YEAR = 1998, yearFile = `data/years/${YEAR}.json`;
const layer = !process.argv.includes('--today') && existsSync(yearFile) ? JSON.parse(readFileSync(yearFile)) : null;
const gone = new Set(layer ? [...layer.gone.buildings, ...layer.gone.ways, ...layer.gone.areas] : []);
const parts = new Map(Object.entries(layer?.parts ?? {}).filter(([id]) => !layer.decided[id]));
// How the roofs looked, read off the aerial photos.
const roofFile = `data/years/${YEAR}-roofs.json`, roofs = layer && existsSync(roofFile) ? JSON.parse(readFileSync(roofFile)).roofs : {};
// Walls and roofs measured from laser scans, for the areas that tools/heights.py has done.
const heightFile = `data/years/${YEAR}-heights.json`, measured = layer && existsSync(heightFile) ? JSON.parse(readFileSync(heightFile)).buildings : {};
// The ground square metre by square metre, and trees, for the areas that tools/cover.py has done.
const covers = [], coverAt = (x, z) => { for (const c of covers) { const i = Math.floor(x - c.x), k = Math.floor(z - c.z); if (i >= 0 && k >= 0 && i < c.width && k < c.height) return c.cells[k * c.width + i]; } return 0; };
if (layer) for (const f of readdirSync('data/years').filter((n) => n.startsWith(`${YEAR}-cover-`)).sort()) {
  const all = gunzipSync(readFileSync(`data/years/${f}`)), cut = all.indexOf(10); covers.push({ ...JSON.parse(all.subarray(0, cut)), cells: all.subarray(cut + 1) });
}
const covered = (t) => covers.some((c) => t.i * TILE >= c.x && t.k * TILE >= c.z && (t.i + 1) * TILE <= c.x + c.width && (t.k + 1) * TILE <= c.z + c.height);
// What each building was used for and about when it was built, from tools/facades.py.
const useFile = `data/years/${YEAR}-uses.json`, uses = existsSync(useFile) ? JSON.parse(readFileSync(useFile)).uses : {};
const plantFile = `data/years/${YEAR}-trees.json`, plants = layer && existsSync(plantFile) ? JSON.parse(readFileSync(plantFile)) : { trees: [], bushes: [] };
// Things that stood then with another outline or another course than today.
const shapes = new Map(Object.entries(layer?.shapes ?? {}).filter(([id]) => !gone.has(id)));
// Written beside the old file and then put in its place, so that nobody reads half a file.
function save(file, data) { writeFileSync(`${file}.new`, data); renameSync(`${file}.new`, file); }
const count = { left: 0, cut: 0, reshaped: 0, roadsBack: 0, added: 0, buildings: 0, walls: 0, doors: 0, gabled: 0, hipped: 0, flat: 0, measured: 0, roads: 0, rails: 0, areas: 0, barriers: 0 };

const shadeOf = (v) => { const n = unit(v); return 0.68 + 0.32 * Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]); };
function unit(v) { const l = Math.hypot(...v) || 1; return v.map((c) => c / l); }

// ---------------------------------------------------------------- tiles

const tiles = new Map();
function tileAt(p) {
  const i = Math.floor(p[0] / TILE), k = Math.floor(p[1] / TILE), key = `${i},${k}`;
  let t = tiles.get(key);
  if (!t) tiles.set(key, t = { i, k, area: [], line: [], solid: { pos: [], col: [] }, wall: { pos: [], col: [], spot: [], size: [], kind: [], extra: [] }, walls: [], streets: [], names: [], plants: [] });
  return t;
}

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
  const outer = G.cleanRing(pts(e.geometry));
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

// ---------------------------------------------------------------- flat ground

// Areas are cut at the tile edges, so a field is there under your feet even
// when most of it is far away.
function addArea(poly, colour, order) {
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

// A line on the ground. Each piece goes to the tile under its middle.
function addStrip(points, { width, colour, order }, caps = true) {
  if (points.length < 2) return;
  const p = G.subdivide(points, 60), { left, right } = G.offsetLine(p, width);
  for (let i = 0; i < p.length - 1; i++) {
    tileAt(G.mid(p[i], p[i + 1])).line.push({ order, colour, tris: [[left[i], right[i], right[i + 1]], [left[i], right[i + 1], left[i + 1]]] });
  }
  if (caps && width >= 1) {
    for (const end of [p[0], p.at(-1)]) {
      const d = G.disc(end, width / 2), tris = [];
      for (let j = 1; j < d.length - 1; j++) tris.push([d[0], d[j], d[j + 1]]);
      tileAt(end).line.push({ order: order - 0.02, colour, tris });      // under the roads, so that two surfaces meet in a straight line
    }
  }
}

// ---------------------------------------------------------------- things that stand up

// One flat face of a solid. `towards` is a direction that the face must look
// in, so that the order of the corners never has to be thought about.
function face(t, v, cols, towards) {
  const a = v[0], b = v[1], c = v[2];
  let n = unit([(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])]);
  if (n[0] * towards[0] + n[1] * towards[1] + n[2] * towards[2] < 0) { v = v.slice().reverse(); cols = cols.slice().reverse(); n = n.map((x) => -x); }
  const shade = shadeOf(n);
  for (let j = 1; j < v.length - 1; j++) {
    for (const q of [0, j, j + 1]) { t.solid.pos.push(v[q][0], v[q][1], v[q][2]); t.solid.col.push(cols[q][0] * shade, cols[q][1] * shade, cols[q][2] * shade); }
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
  const m = G.mid(a, b), l = G.dist(a, b) || 1, out = [(b[1] - a[1]) / l, (a[0] - b[0]) / l]; let best = 0.6, role = 'blind';
  for (const e of edges) { if (e.out[0] * out[0] + e.out[1] * out[1] < 0.9) continue; const u = Math.max(0, Math.min(1, ((m[0] - e.a[0]) * (e.b[0] - e.a[0]) + (m[1] - e.a[1]) * (e.b[1] - e.a[1])) / (e.l * e.l))), d = G.dist(m, [e.a[0] + (e.b[0] - e.a[0]) * u, e.a[1] + (e.b[1] - e.a[1]) * u]); if (d < best) { best = d; role = e.role; } }
  if (best < 0.6 || !parts) return { role, above: 0 };
  // A step between two parts of the building. Over the roof of the lower one there can be windows.
  const p = [m[0] + out[0] * 0.7, m[1] + out[1] * 0.7], next = parts.find((q) => q !== own && q.rings && G.pointInRing(p, q.rings[0]));
  return { role, above: next ? next.wall + next.rise * 0.6 : 0 };
}

// Houses of one estate: the same use and nearly the same size, close together. They get the same number, and so the same look.
function families(houses) {
  const top = new Map(houses.map((h) => [h, h])), root = (h) => { while (top.get(h) !== h) h = top.get(h); return h; }, cells = new Map();
  for (const h of houses) put(cells, h.c, h);
  for (const h of houses) for (const o of nearby(cells, h.c, 2)) if (o !== h && o.use === h.use && Math.abs(o.area - h.area) < 0.05 * h.area && G.dist(o.c, h.c) < 45) { const a = root(h), b = root(o); if (a !== b) top.set(a.n < b.n ? b : a, a.n < b.n ? a : b); }
  const size = new Map(); for (const h of houses) size.set(root(h), (size.get(root(h)) ?? 0) + 1);
  for (const h of houses) h.family = size.get(root(h)) >= 3 ? root(h).n : h.n;
}

// One wall from the ground to `top`, which can differ from one end to the other and have a point in between (the ridge).
// The even part gets its bays and storeys up to the eaves at H, the gable above it is divided on its own.
function facadeWall(t, a, b, H, top, ridge, f, role, above = 0) {
  const l = G.dist(a, b); if (l < 0.02) return;
  const ya = top(a), yb = top(b), ym = ridge ? top(ridge) : 0, low = Math.min(ya, yb), L = S.wallLayout(f, l, H, role), out = [b[1] - a[1], 0, a[0] - b[0]], light = shadeOf(out);
  const add = (corners, look, v) => {
    const w = t.wall, n = corners.length;
    for (let j = 1; j < n - 1; j++) for (const q of [0, j, j + 1]) {
      const [along, y] = corners[q], p = [a[0] + (b[0] - a[0]) * along, a[1] + (b[1] - a[1]) * along], c = y < 0.01 ? 0.8 : 1;
      w.pos.push(p[0], y, p[1]); w.col.push(...f.wallCol.map((x) => x * light * c)); w.spot.push(along * look.bays, v(y)); w.size.push(...look.size); w.kind.push(...look.kind, light * 255); w.extra.push(...look.extra);
    }
  };
  const v = (y) => (y - L.plinth) / L.storey + 1, gabled = Math.max(ya, yb, ym) > low + 0.02;
  const first = above > 0 ? Math.max(1, Math.ceil((above - L.plinth) / L.storey - 0.1)) : 99, W = first < L.size[2] ? S.wallLayout(f, l, H, 'side') : null;      // the first storey with windows over a lower part
  if (gabled) L.kind[0] += 16;                               // no line under the eaves where the wall goes on
  if (W) {
    const cut = L.plinth + first * L.storey; if (gabled) W.kind[0] += 16;
    add([[1, 0], [0, 0], [0, cut], [1, cut]], { ...L, kind: [L.kind[0] | 16, 0, 0] }, v); add([[1, cut], [0, cut], [0, low], [1, low]], W, v);
  } else add([[1, 0], [0, 0], [0, low], [1, low]], L, v);
  if (gabled) {
    const g = S.gableLayout(f, l, Math.max(ya, yb, ym) - low, ridge ? role : 'blind'), up = [[1, low], [0, low]];
    if (ya > low + 0.01) up.push([0, ya]); if (ridge) up.push([G.dist(a, ridge) / l, ym]); if (yb > low + 0.01) up.push([1, yb]);
    if (up.length > 2) add(up, g, (y) => (y - low) / g.storey + 1);
  }
  count.walls++;
}

function lid(t, poly, y, colour, towards = UP) {
  for (const tri of triangles(poly)) face(t, tri.map((p) => at(p, y)), [colour, colour, colour], towards);
}

function collide(a, b) {
  const p = G.subdivide([a, b], 25);
  for (let i = 0; i < p.length - 1; i++) tileAt(G.mid(p[i], p[i + 1])).walls.push([p[i], p[i + 1]]);
}

// One part of a building with a measured roof. The height of the roof is a
// plane, or two that meet in the ridge, so any outline can carry it: the walls
// simply reach up to it, and the gables come by themselves.
function addPart(t, rings, part, f, roofCol, edges, siblings) {
  const { wall: H, rise } = part, [along, across] = G.axes(rings[0]), dot = (p, n) => p[0] * n[0] + p[1] * n[1];
  const range = (n) => { const d = rings[0].map((p) => dot(p, n)); return [Math.min(...d), Math.max(...d)]; };
  const walls = (rs, top, eaves = H, ridgeOf = () => null) => { for (const r of rs) r.forEach((a, i) => { const b = r[(i + 1) % r.length]; const { role, above } = roleOf(edges, a, b, siblings, part); facadeWall(t, a, b, eaves, top, ridgeOf(a, b), f, role, above); }); };
  const roof = (rs, top) => { for (const tri of triangles({ outer: rs[0], holes: rs.slice(1) })) face(t, tri.map((p) => at(p, top(p))), [roofCol, roofCol, roofCol], UP); };
  if (part.roof === 'gable' || part.roof === 'across') {
    const n = part.roof === 'gable' ? across : along, [lo, hi] = range(n), mid = (lo + hi) / 2, half = (hi - lo) / 2 || 1, top = (p) => H + rise * Math.max(0, 1 - Math.abs(dot(p, n) - mid) / half);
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

function addBuilding(e, poly) {
  const outer = G.signedArea(poly.outer) < 0 ? poly.outer.slice().reverse() : poly.outer;      // outside is on the right of every edge
  const holes = poly.holes.map((h) => (G.signedArea(h) > 0 ? h.slice().reverse() : h));
  const area = G.signedArea(outer) + holes.reduce((s, h) => s + G.signedArea(h), 0);
  if (area < 2) return;
  if (e.type) features.buildings.push({ id: key(e), kind: e.tags.building, name: e.tags.name, area: Math.round(area), outer: r2(outer), holes: holes.map(r2) });
  if (e.type && gone.has(key(e))) { count.left++; return; }
  if (e.type && shapes.has(key(e))) {                          // as it was: the same building with the outline of that year
    const then = shapes.get(key(e)); shapes.delete(key(e)); count.reshaped++;
    if (then.outer) addBuilding({ id: e.id, tags: e.tags, seen: key(e) }, { outer: G.cleanRing(then.outer), holes: poly.holes.filter((h) => h.every((p) => G.pointInRing(p, then.outer))) });
    return;
  }
  const c = G.centroid(outer), t = tileAt(c), s = S.buildingStyle(e.tags, e.id, area, outer.length, roofs[e.seen ?? (e.type ? key(e) : '')]), H = s.wall, laser = measured[e.seen ?? (e.type ? key(e) : '')], known = uses[e.seen ?? (e.type ? key(e) : '')];
  outlines.push({ c, ring: outer, reach: Math.max(...outer.map((p) => G.dist(p, c))) });
  const edges = (ring) => ring.map((p, i) => [p, ring[(i + 1) % ring.length]]);
  count.buildings++;
  const house = { rings: [outer, ...holes], c, area, use: known?.[0] ?? e.tags.building, n: standing.length }; standing.push(house);
  outer.forEach((p, i) => { for (const q of G.subdivide([p, outer[(i + 1) % outer.length]], 12)) put(standCells, q, house); }); put(standCells, c, house);
  raise.push(() => build(e, house, t, s, H, laser, known, outer, holes, area, c, edges));
}

// The second half waits until every building and street is known.
function build(e, house, t, s, H, laser, known, outer, holes, area, c, edges) {
  if (s.roof === 'slab') {                                   // a roof on posts: petrol stations, carports
    for (const [a, b] of edges(outer)) wall(t, a, b, H - 0.4, H, s.wallCol);
    lid(t, { outer, holes: [] }, H, s.roofCol); lid(t, { outer, holes: [] }, H - 0.4, dark(s.wallCol, 0.6), DOWN);
    return;
  }
  const f = S.facade(e.tags, e.id, area, laser ? Math.max(...laser.parts.map((p) => p.wall)) : H, known, house.family), faces = sides(house);
  if (faces.some((e) => e.role === 'front')) count.doors++;
  if (laser) {
    // Its parts have the outline they were measured with, so each goes to the tile of the whole building.
    for (const ring of [outer, ...holes]) for (const [a, b] of edges(ring)) collide(a, b);
    for (const part of laser.parts) {
      const flatCol = s.roofCol === S.ROOF_COLOURS.tile && part.roof === 'flat' ? S.ROOF_COLOURS.felt : s.roofCol;
      const rings = part.rings ? part.rings.map((r) => G.cleanRing(r)).filter((r) => r.length >= 3) : [outer, ...holes];
      if (rings.length) addPart(t, rings, part, f, flatCol, faces, laser.parts);              // a sliver can have nothing left
    }
    count.measured++; return;
  }
  for (const { a, b } of faces) if (s.collide) collide(a, b);
  const plain = () => { for (const { a, b, role } of faces) facadeWall(t, a, b, H, () => H, null, f, role); };

  const len = edges(outer).map(([a, b]) => G.dist(a, b)), widest = Math.max(...len);
  const box = outer.length === 4 && !holes.length && Math.abs(len[0] - len[2]) < 0.25 * widest && Math.abs(len[1] - len[3]) < 0.25 * widest;
  const tan = Math.tan(s.pitch * Math.PI / 180), cap = s.pitch >= 50 ? 12 : 5;
  if (s.roof === 'gable' && box) {
    const p = len[0] >= len[1] ? outer : [outer[1], outer[2], outer[3], outer[0]];        // p0-p1 is a long side
    const rise = Math.min(G.dist(p[1], p[2]) / 2 * tan, cap), r1 = at(G.mid(p[1], p[2]), H + rise), r0 = at(G.mid(p[3], p[0]), H + rise);
    const eave = (q) => at(q, H);
    face(t, [eave(p[0]), eave(p[1]), r1, r0], Array(4).fill(s.roofCol), UP);
    face(t, [eave(p[2]), eave(p[3]), r0, r1], Array(4).fill(s.roofCol), UP);
    for (const { a, b, role } of faces) { const end = G.dist(G.mid(a, b), [r1[0], r1[2]]) < 0.05 ? r1 : G.dist(G.mid(a, b), [r0[0], r0[2]]) < 0.05 ? r0 : null, m = end && [end[0], end[2]]; facadeWall(t, a, b, H, (q) => (q === m ? H + rise : H), m, f, role); }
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
  const p = G.subdivide(points, 40), { left, right } = G.offsetLine(p, width), top = dark(colour, 1.1);
  for (let i = 0; i < p.length - 1; i++) {
    const t = tileAt(G.mid(p[i], p[i + 1]));
    wall(t, left[i + 1], left[i], 0, height, colour); wall(t, right[i], right[i + 1], 0, height, colour);
    face(t, [at(left[i], height), at(right[i], height), at(right[i + 1], height), at(left[i + 1], height)], Array(4).fill(top), UP);
    if (width >= 0.5) { collide(left[i], left[i + 1]); collide(right[i], right[i + 1]); } else collide(p[i], p[i + 1]);
  }
  for (const [i, j] of [[0, 1], [p.length - 1, p.length - 2]]) {
    face(tileAt(p[i]), [at(left[i], 0), at(right[i], 0), at(right[i], height), at(left[i], height)], [dark(colour), dark(colour), colour, colour], [p[i][0] - p[j][0], 0, p[i][1] - p[j][1]]);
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
  const squares = parts.get(id) ?? [], near = (layer?.added ?? []).filter((b) => line.length && crosses(line, b.outer));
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

const roadPoints = [];                                       // places where a person can stand
for (const e of raw.elements) {
  const tags = e.tags || {};
  if (e.type === 'node') continue;
  if (tags.building) { for (const poly of polysOf(e)) addBuilding(e, poly); continue; }

  const isArea = e.type === 'relation' || (closed(e) && (!tags.highway || tags.area === 'yes' || tags.highway === 'platform'));
  const style = S.areaStyle(tags);
  if (isArea && style) {
    const polys = polysOf(e);
    if (polys.length) features.areas.push({ id: key(e), kind: tags.landuse || tags.amenity || tags.leisure || tags.natural || tags.highway || tags.place || 'area', outers: polys.map((p) => r2(p.outer)) });
    const then = shapes.get(key(e));
    if (then?.outer) { addArea({ outer: G.cleanRing(then.outer), holes: [] }, style.colour, style.order); count.reshaped++; }
    else if (!gone.has(key(e))) for (const poly of polys) addArea(poly, style.colour, style.order);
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
      for (const s of strips) addStrip(piece, s);
      if (!tags.tunnel) addStreet(tags.highway, piece);
      if (!tags.tunnel) for (const p of piece) roadPoints.push(p);
      if (tags.name) {
        const p = G.subdivide(piece, 60);
        for (let i = 0; i < p.length - 1; i++) {
          const t = tileAt(G.mid(p[i], p[i + 1]));
          if (!t.names.includes(tags.name)) t.names.push(tags.name);
          t.streets.push([p[i], p[i + 1], t.names.indexOf(tags.name)]);
        }
      }
    }
    count.roads++;
  } else if (tags.railway === 'rail' && !tags.tunnel) {
    features.ways.push({ id: key(e), kind: 'rail', width: S.RAIL.ballast.width, line: r2(line) });
    if (!there) continue;
    addStrip(line, S.RAIL.ballast, false);
    const side = G.offsetLine(line, S.RAIL.gauge);
    addStrip(side.left, S.RAIL.rail, false); addStrip(side.right, S.RAIL.rail, false);
    count.rails++;
  } else if (tags.railway === 'platform' || tags.public_transport === 'platform') {
    addStrip(line, { width: 3, colour: [140, 138, 132], order: 7 });
  } else if (S.WATERWAY[tags.waterway] && !tags.tunnel) {
    addStrip(line, S.WATERWAY[tags.waterway]);
  } else if (S.BARRIERS[tags.barrier]) {
    features.ways.push({ id: key(e), kind: tags.barrier, width: S.BARRIERS[tags.barrier].width, line: r2(line) });
    if (there) for (const piece of stretches(key(e), line)) addBarrier(piece, S.BARRIERS[tags.barrier]);
  }
}

for (const r of layer?.roads ?? []) {                         // roads of that year that are not in the map of today
  for (const piece of stretches(r.id, r.line)) { addStreet(r.kind, piece); for (const s of S.roadStyle({ highway: r.kind }) ?? []) addStrip(piece, s); }
  roadPoints.push(...r.line); count.roadsBack++;
}
for (const b of layer?.added ?? []) {
  addBuilding({ id: 9e11 + Number(b.id), tags: { building: b.kind || 'yes' }, seen: `added-${b.id}` }, { outer: G.cleanRing(b.outer), holes: [] });
  count.added++;
}
families(standing);
for (const f of raise) f();

// A crown leans out over the street, and its top is not always above the
// trunk. A trunk that lands on a road is moved off it, at most 3 m.
const roadCells = new Map(), cellOf = (x, z) => `${Math.floor(x / 20)},${Math.floor(z / 20)}`;
const goneWays = new Set(layer?.gone.ways ?? []);
for (const w of features.ways) if (S.isRoad(w.kind) && !goneWays.has(w.id) && w.level !== 'tunnel') {
  const p = G.subdivide(layer?.shapes?.[w.id]?.line ?? w.line, 10);
  for (let i = 0; i < p.length - 1; i++) { const m = cellOf(...G.mid(p[i], p[i + 1])); if (!roadCells.has(m)) roadCells.set(m, []); roadCells.get(m).push([p[i], p[i + 1], w.width / 2 + 0.5]); }
}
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
count.trees = 0; count.bushes = 0;
for (const [x, z, h, r] of plants.trees) {
  const p = offRoad([x, z]);
  if (!p) continue;
  tileAt(p).plants.push([p[0], p[1], h, r, 0]); count.trees++;
  const b = 0.12 + h * 0.012, c = [[-b, -b], [b, -b], [b, b], [-b, b]].map((d) => [p[0] + d[0], p[1] + d[1]]);
  c.forEach((a, i) => tileAt(p).walls.push([a, c[(i + 1) % 4]]));
}
for (const [x, z, h] of plants.bushes) if (offRoad([x, z])?.[0] === x) { tileAt([x, z]).plants.push([x, z, h, Math.max(0.7, Math.min(1.3, h * 0.6)), 1]); count.bushes++; }

// ---------------------------------------------------------------- places and the start

const yawTowards = (from, to) => Math.atan2(from[0] - to[0], from[1] - to[1]);    // the camera looks along -z at yaw 0
const toEdge = (p, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(p[0] - a[0] - dx * u, p[1] - a[1] - dz * u); };
const toRing = (p, ring) => Math.min(...ring.map((a, i) => toEdge(p, a, ring[(i + 1) % ring.length])));
const clearance = (p) => Math.min(99, ...outlines.filter((o) => G.dist(p, o.c) < o.reach + 20).map((o) => (G.pointInRing(p, o.ring) ? 0 : toRing(p, o.ring))));

// A place is a spot on a road with open ground around it, about 30 m from
// the building it is named after, looking at that building.
const places = [];
for (const name of S.PLACES) {
  const e = raw.elements.find((x) => x.tags && x.tags.name === name && x.type !== 'node');
  if (!e) { console.warn(`  place not on the map: ${name}`); continue; }
  const poly = polysOf(e)[0];
  if (!poly) { const line = pts(e.geometry), m = line[Math.floor(line.length / 2)]; places.push({ name, x: m[0], z: m[1], yaw: 0 }); continue; }
  const c = G.centroid(poly.outer);
  let best = null;
  for (const p of roadPoints) {
    if (G.dist(p, c) > 150) continue;
    const d = toRing(p, poly.outer), score = Math.abs(d - 30) - Math.min(clearance(p), 6) * 4;
    if (!best || score < best.score) best = { p, score };
  }
  places.push({ name, x: best.p[0], z: best.p[1], yaw: yawTowards(best.p, c) });
}
const find = (name) => places.find((p) => p.name === name);
const station = find('Eslövs stationshus'), square = find('Stora torg');
const spawn = { x: station.x, z: station.z, yaw: yawTowards([station.x, station.z], [square.x, square.z]) };    // outside the station, facing the square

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
    for (const name of ['size', 'kind', 'extra']) add(`wall${name[0].toUpperCase()}${name.slice(1)}`, Uint8Array.from(w[name], byte));
  }
  const seg = (list, extra) => Int16Array.from(list.flatMap((s) => [cm(s[0][0] - cx, 'wall'), cm(s[0][1] - cz, 'wall'), cm(s[1][0] - cx, 'wall'), cm(s[1][1] - cz, 'wall'), ...(extra ? [s[2]] : [])]));
  add('walls', seg(t.walls, false));
  add('streets', seg(t.streets, true));
  if (t.plants.length) add('plants', Int16Array.from(t.plants.flatMap((p) => [cm(p[0] - cx, 'tree'), cm(p[1] - cz, 'tree'), cm(p[2], 'tree'), cm(p[3], 'tree'), p[4]])));
  if (mapped) { const cells = new Uint8Array(TILE * TILE); for (let z = 0; z < TILE; z++) for (let x = 0; x < TILE; x++) cells[z * TILE + x] = coverAt(t.i * TILE + x + 0.5, t.k * TILE + z + 0.5); add('cover', cells); }
  const head = Buffer.from(JSON.stringify({ i: t.i, k: t.k, names: t.names, sections }));
  const size = Buffer.alloc(4); size.writeUInt32LE(pad(head.length));
  return { bytes: Buffer.concat([size, head, Buffer.alloc(pad(head.length) - head.length), ...parts]), triangles: (meshes.area.pos.length + meshes.line.pos.length + meshes.solid.pos.length + t.wall.pos.length) / 9 };
}

const corners = [project(BOX.north, BOX.west), project(BOX.south, BOX.east)];
const bounds = { west: corners[0][0], north: corners[0][1], east: corners[1][0], south: corners[1][1] };
// Roads and fields run on past the box. Tiles that the player can never come near are left out.
const MARGIN = 500, near = (t) => (t.i + 1) * TILE > bounds.west - MARGIN && t.i * TILE < bounds.east + MARGIN && (t.k + 1) * TILE > bounds.north - MARGIN && t.k * TILE < bounds.south + MARGIN;
const blobs = [], index = {}, total = { triangles: 0, walls: 0, tiles: 0 };
let at0 = 0;
for (const [key, t] of [...tiles].sort((a, b) => a[1].i - b[1].i || a[1].k - b[1].k)) {
  if (!near(t)) continue;
  total.tiles++;
  const b = blob(t);
  index[key] = [at0, b.bytes.length]; at0 += b.bytes.length; blobs.push(b.bytes);
  total.triangles += b.triangles; total.walls += t.walls.length;
}
const head = Buffer.from(JSON.stringify({
  version: 1, name: 'Eslöv', year: layer ? YEAR : null, leftOut: count.left, unsure: layer ? layer.unsure.length : 0, tileSize: TILE, origin: ORIGIN, ground: S.GROUND, cover: S.COVER, bounds,
  spawn, places, mapDate: raw.osm3s.timestamp_osm_base, credit: 'Map data © OpenStreetMap contributors, ODbL' + (layer ? '. Rolled back with aerial photos © Lantmäteriet, CC BY 4.0' : ''), tiles: index,
}));
const start = Buffer.alloc(8); start.write('KP98'); start.writeUInt32LE(pad(head.length), 4);
const pack = Buffer.concat([start, head, Buffer.alloc(pad(head.length) - head.length), ...blobs]);
mkdirSync('public/map', { recursive: true });
save('public/map/eslov.bin', pack);
mkdirSync('data/work', { recursive: true });
save('data/work/features.json', JSON.stringify({ bounds, ...features }));

console.log(`Eslöv, map of ${raw.osm3s.timestamp_osm_base.slice(0, 10)}${layer ? `, rolled back to ${YEAR}: ${gone.size} things left out, ${count.added} put back, ${count.cut} lines cut, ${count.reshaped} in their old shape, ${count.roadsBack} old roads, ${layer.unsure.length} unsure` : ', as it is today'}`);
console.log(`  ${count.buildings} buildings (${count.gabled} gabled, ${count.hipped} hipped, ${count.flat} flat; ${count.measured} measured by laser; ${count.doors} with a front), ${count.roads} roads and paths, ${count.rails} tracks, ${count.areas} areas, ${count.barriers} hedges and walls, ${count.trees} trees, ${count.bushes} bushes`);
console.log(`  ${total.tiles} tiles, ${Math.round(total.triangles)} triangles, ${total.walls} collision walls, ${places.length} places`);
console.log(`  public/map/eslov.bin  ${(pack.length / 1048576).toFixed(1)} MB (${(gzipSync(pack).length / 1048576).toFixed(1)} MB gzipped)`);

