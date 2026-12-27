// The things that show what a place is for: pumps at the petrol stations, signs on
// the shops, swings at the playgrounds, goals, bicycle racks, parked cars.
//
// Which place is what comes from the map and the building register. What stands
// there is a guess, set out by rule, and data/years/1998-things.json has the
// places that are named one by one. Every thing looks for a free spot: not on a
// road or a track, not in a wall, a tree or another thing.

import * as G from './geo.mjs';
import { maker } from './maker.mjs';
import { bay } from '../src/looks.js';
import { WORDS, aspect } from '../src/roomlooks.js';

const STEEL = [136, 140, 142], DARK = [52, 54, 56], WHITE = [214, 212, 204], TIMBER = [142, 112, 78], KERB = [156, 154, 148], RUBBER = [34, 34, 36], FULL = [128, 128, 128], PAINT = [196, 194, 184];
const CARS = [[122, 34, 34], [38, 48, 78], [150, 154, 156], [204, 202, 194], [42, 70, 56], [66, 68, 72], [168, 156, 128], [92, 40, 48], [70, 98, 120]];
// What was not there yet, or is no longer there. Rough years, and GUESSES: [first, last].
const ERA = { phone: [1900, 2012], skip: [1965, 9999], container: [1970, 9999], rider: [1980, 9999], hoop: [1965, 9999], shelter: [1960, 9999], trolleys: [1960, 9999], daghem: [1965, 9999], parking: [1960, 9999] };
// Cars: how many were parked for every one in 1998, after how many there were in Sweden (about 0.9 million, 2.5, 3.8 and 5), and what they looked like from the side.
const MODELS = [
  { until: 1965, many: 0.25, body: [[-2.08, 0.34], [2.02, 0.34], [2.14, 0.6], [2, 0.86], [0.86, 0.98], [-1.7, 1], [-2.14, 0.7]], cabin: [0.8, 0.3, 0.96, 1.44, 0.5], roof: [1.42, 1.49], colours: [[38, 40, 44], [58, 74, 66], [104, 112, 116], [128, 118, 92], [92, 34, 34], [52, 66, 92], [150, 148, 136]] },
  { until: 1985, many: 0.66, body: [[-2.16, 0.32], [2.12, 0.32], [2.18, 0.72], [2.08, 0.84], [0.98, 0.88], [-2.1, 0.92], [-2.18, 0.7]], cabin: [1, 0.36, 0.86, 1.35, 0.3], roof: [1.34, 1.39], colours: [[176, 92, 40], [168, 142, 62], [122, 34, 34], [204, 202, 194], [62, 92, 62], [48, 74, 112], [128, 96, 62], [150, 154, 156]] },
  { until: 2010, many: 1, body: [[-2.16, 0.3], [2.12, 0.3], [2.2, 0.56], [2.08, 0.76], [0.98, 0.9], [-2.1, 0.94], [-2.2, 0.6]], cabin: [1.02, 0.32, 0.88, 1.38, 0.34], roof: [1.37, 1.42], colours: CARS },
  { until: 9999, many: 1.3, body: [[-2.12, 0.28], [2.08, 0.28], [2.2, 0.66], [1.98, 0.9], [1.08, 1.02], [-2, 1.08], [-2.16, 0.62]], cabin: [1.2, 0.36, 1, 1.5, 0.2], roof: [1.49, 1.55], colours: [[46, 48, 52], [204, 204, 202], [204, 204, 202], [122, 126, 130], [84, 88, 92], [40, 58, 92], [122, 34, 34], [30, 32, 34]] },
];
const MARK = { bygg: 'Byggvaror', lagpris: 'Lågpris', kopcentrum: 'Köpcentrum' };
const rgb = (hex) => [1, 3, 5].map((n) => parseInt(hex.slice(n, n + 2), 16));

export function buildThings(D, town) {
  const { raw, key, gone, shapes, polysOf, groundAt, shadeOf, lay, collide, houses, housesNear, streetsNear, roadsNear, trees, tracks, keepOff, hard, toEdge, shops, year, whole, inBox } = town;
  const has = (kind) => year >= (ERA[kind]?.[0] ?? 0) && year <= (ERA[kind]?.[1] ?? 9999), then = (kind, make) => (has(kind) ? make : () => {}), model = MODELS.find((q) => year <= q.until);
  const warn = (text) => whole && console.warn(text);      // where only a part of the town is built, much is missing on purpose
  const faces = [], things = [], marks = [], lights = [], byId = new Map(houses.map((h) => [h.id, h]));
  const luck = (p, salt) => G.hash01(Math.abs(Math.round(p[0] * 10) * 7919 + Math.round(p[1] * 10) * 104729) % 2147483647, salt), choose = (list, p, salt) => list[Math.floor(luck(p, salt) * list.length)];
  const add = (p, v, k) => [p[0] + v[0] * k, p[1] + v[1] * k], unit = (v) => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l]; }, middle = (ring) => G.centroid(ring);

  // ---------------------------------------------------------------- where there is room

  const cells = new Map(), cellOf = (p) => [Math.floor(p[0] / 10), Math.floor(p[1] / 10)];
  const block = (p, r) => { const c = cellOf(p).join(); if (!cells.has(c)) cells.set(c, []); cells.get(c).push([p[0], p[1], r]); };
  for (const [x, z] of trees) block([x, z], 0.7);
  for (const [x, z, r] of keepOff) block([x, z], r);
  for (const line of tracks) for (const p of G.subdivide(line, 4)) block(p, 2.6);
  const beside = (p, ring) => Math.min(...ring.map((a, i) => toEdge(p, a, ring[(i + 1) % ring.length])));
  function free(p, r, { road = 0.3, wall = 0.3 } = {}) {
    if (!inBox(p)) return false;
    const [i, k] = cellOf(p); for (let a = i - 1; a <= i + 1; a++) for (let b = k - 1; b <= k + 1; b++) for (const [x, z, q] of cells.get(`${a},${b}`) ?? []) if (Math.hypot(p[0] - x, p[1] - z) < r + q) return false;
    if (roadsNear(p, r + road)) return false;
    for (const h of housesNear(p)) if (!h.canopy && (G.pointInRing(p, h.rings[0]) || beside(p, h.rings[0]) < r + wall)) return false;
    return true;
  }
  // The nearest free spot to where one would like it, or none.
  function near(p, r, reach = 10, how) {
    for (let d = 0; d <= reach; d += 0.6) { const n = Math.max(1, Math.round(d * 5)); for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI + d, q = [p[0] + Math.cos(a) * d, p[1] + Math.sin(a) * d]; if (free(q, r, how)) return q; } }
    return null;
  }
  // A free spot inside an outline, as close as it can be to `to`.
  function spotIn(ring, r, to, inset = 0.5) {
    const x = ring.map((p) => p[0]), z = ring.map((p) => p[1]), all = [];
    for (let a = Math.min(...x); a <= Math.max(...x); a += 1.5) for (let b = Math.min(...z); b <= Math.max(...z); b += 1.5) { const p = [a, b]; if (G.pointInRing(p, ring) && beside(p, ring) > Math.min(r, 1.5) + inset) all.push([G.dist(p, to), p]); }
    return all.sort((p, q) => p[0] - q[0]).find(([, p]) => free(p, r))?.[1] ?? null;
  }
  const note = (kind, p, r) => { things.push([kind, Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10]); if (r) block(p, r); };
  function street(p) {
    let best = null;
    for (const [a, b] of streetsNear(p)) { const l = G.dist(a, b) || 1, u = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (l * l))), q = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], d = G.dist(p, q); if (!best || d < best.d) best = { d, at: q, way: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] }; }
    return best;
  }
  const toStreet = (p) => { const s = street(p); return s && s.d > 0.1 ? unit([s.at[0] - p[0], s.at[1] - p[1]]) : [0, 1]; };

  // ---------------------------------------------------------------- a thing in its own directions: s to the side, y up, o out the way it faces

  let glow = 0;
  function frame(at, out, y) {
    const ux = out[1], uz = -out[0], spot = (s, o) => [at[0] + ux * s - uz * o, at[1] + uz * s + ux * o], local = (p) => [(p[0] - at[0]) * ux + (p[1] - at[1]) * uz, -(p[0] - at[0]) * uz + (p[1] - at[1]) * ux];
    const m = maker({ spot, faces, base: y ?? groundAt(at), own: () => glow > 0, lit: (p, n) => { const l = glow || shadeOf([ux * n[0] - uz * n[2], n[1], uz * n[0] + ux * n[2]]); return [l, l, l]; } });
    const both = (name, at, w, h, colour = FULL, off = 0.005) => { m.picture(name, at, w, h, [0, 0, 1], colour, off); m.picture(name, at, w, h, [0, 0, -1], colour, off); };
    // Something with the same outline [s, y] all the way through. The outline must bulge everywhere.
    function extrude(name, ring, o0, o1, side, top = side) {
      const c = ring.reduce((q, p) => [q[0] + p[0] / ring.length, q[1] + p[1] / ring.length], [0, 0]);
      m.sheet(name, ring.map(([s, h]) => [s, h, o0]), side, [0, 0, -1]); m.sheet(name, ring.map(([s, h]) => [s, h, o1]), side, [0, 0, 1]);
      ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; let n = [q[1] - p[1], p[0] - q[0]]; if (n[0] * (p[0] - c[0]) + n[1] * (p[1] - c[1]) < 0) n = [-n[0], -n[1]]; m.sheet(name, [[...p, o0], [...q, o0], [...q, o1], [...p, o1]], top, [n[0], n[1], 0]); });
    }
    const pole = (s, o, y0, y1, w, colour) => { const h = w / 2; m.alongS('plain', o - h, s - h, s + h, y0, y1, colour, -1); m.alongS('plain', o + h, s - h, s + h, y0, y1, colour, 1); m.alongO('plain', s - h, o - h, o + h, y0, y1, colour, -1); m.alongO('plain', s + h, o - h, o + h, y0, y1, colour, 1); m.level('plain', y1, s - h, s + h, o - h, o + h, colour); };
    const solid = (s0, s1, o0, o1) => { const c = [spot(s0, o0), spot(s1, o0), spot(s1, o1), spot(s0, o1)]; c.forEach((p, i) => collide(p, c[(i + 1) % 4])); };
    const board = (word, s, y0, w, o0 = 0, deep = 0.09, h = w / aspect(word)) => { m.box('plain', s - w / 2, s + w / 2, y0, y0 + h, o0, o0 + deep, rgb(WORDS[word][2])); m.picture(word, [s, y0, o0 + deep], w, h, [0, 0, 1], FULL, 0.01); };
    const paint = (s0, o0, s1, o1, w, colour = PAINT) => { const l = Math.hypot(s1 - s0, o1 - o0) || 1, a = (o1 - o0) / l * w / 2, b = -(s1 - s0) / l * w / 2; lay([spot(s0 + a, o0 + b), spot(s1 + a, o1 + b), spot(s1 - a, o1 - b), spot(s0 - a, o0 - b)], 1.5, colour); };
    return { ...m, spot, local, both, extrude, pole, solid, board, paint };
  }

  // ---------------------------------------------------------------- the things

  function car(p, out, salt = 0) {                             // it points along s
    const m = frame(p, out), c = model.colours[Math.floor(luck(p, 21 + salt) * model.colours.length)], { body, cabin: [a, b, low, high, slope], roof } = model, estate = luck(p, 22) < 0.4, glass = [44, 50, 54], back = estate ? -2.02 : -1.62;
    m.extrude('plain', body, -0.83, 0.83, c);
    m.extrude('plain', [[a, low], [b, high - 0.01], [back + slope, high + 0.01], [back, low + 0.04]], -0.72, 0.72, glass); m.box('plain', back + slope - 0.02, b + 0.02, ...roof, -0.73, 0.73, c);
    for (const s of [-0.62, 0.32]) for (const o of [-0.735, 0.735]) m.alongS('plain', o, s - 0.05, s + 0.05, low + 0.04, high, c, Math.sign(o));
    for (const s of [-1.36, 1.34]) for (const o of [-0.84, 0.84]) m.sheet('plain', [...Array(8)].map((_, n) => { const a = (n + 0.5) * Math.PI / 4; return [s + Math.cos(a) * 0.31, 0.3 + Math.sin(a) * 0.31, o]; }), RUBBER, [0, 0, Math.sign(o)]);
    for (const o of [-0.58, 0.58]) { m.alongO('plain', 2.19, o - 0.2, o + 0.2, 0.55, 0.7, [226, 222, 200], 1); m.alongO('plain', -2.2, o - 0.2, o + 0.2, 0.62, 0.82, [132, 30, 26], -1); }
    m.picture('plate', [2.21, 0.36, 0], 0.52, 0.12, [1, 0, 0]); m.picture('plate', [-2.21, 0.42, 0], 0.52, 0.12, [-1, 0, 0]);
    m.solid(-2.15, 2.15, -0.8, 0.8); note('car', p, 1.3); for (const s of [-1.4, 1.4]) block(m.spot(s, 0), 1);
  }
  const bikes = (p, out, n) => {                              // a low rail with bicycles across it
    const m = frame(p, out), w = n * 0.55; m.beam('plain', [-w / 2, 0.42, 0.35], [w / 2, 0.42, 0.35], 0.05, 0.05, STEEL); m.beam('plain', [-w / 2, 0.06, 0.35], [w / 2, 0.06, 0.35], 0.05, 0.05, STEEL); for (const s of [-w / 2, w / 2]) m.pole(s, 0.35, 0, 0.45, 0.05, STEEL);
    for (let i = 0; i < n; i++) if (luck([p[0] + i, p[1]], 5) < 0.45) { const s = (i + 0.5) * 0.55 - w / 2, q = frame(m.spot(s, 0), [out[1], -out[0]]), c = choose([[128, 60, 56], [70, 92, 128], [90, 116, 92], [128, 128, 128], [70, 70, 74]], [p[0] + i, p[1]], 6); q.both('bike', [0, 0.02, 0], 1.75, 1.05, c); }
    m.solid(-w / 2, w / 2, -0.5, 0.5); note('bicycle rack', p, Math.max(1, w / 2));
  };
  const bench = (p, out) => { const m = frame(p, out); for (const o of [-0.12, 0.08, 0.28]) m.box('boards', -0.85, 0.85, 0.42, 0.47, o - 0.08, o + 0.08, TIMBER); for (const y of [0.62, 0.8]) m.box('boards', -0.85, 0.85, y, y + 0.12, -0.3, -0.25, TIMBER); for (const s of [-0.65, 0.65]) { m.pole(s, -0.24, 0, 0.92, 0.07, DARK); m.pole(s, 0.24, 0, 0.42, 0.07, DARK); } m.solid(-0.85, 0.85, -0.3, 0.35); note('bench', p, 1); };
  const bin = (p, out) => { const m = frame(p, out); m.box('plain', -0.2, 0.2, 0.25, 0.85, -0.18, 0.18, [58, 78, 62], [30, 30, 30]); m.pole(0, 0, 0, 0.25, 0.08, DARK); m.solid(-0.2, 0.2, -0.2, 0.2); note('bin', p, 0.4); };
  const post = (p, out) => { const m = frame(p, out); m.pole(0, 0, 0, 0.85, 0.08, DARK); m.box('plain', -0.24, 0.24, 0.8, 1.42, -0.18, 0.18, [216, 170, 44]); m.box('plain', -0.27, 0.27, 1.42, 1.47, -0.21, 0.23, [196, 150, 36]); m.picture('brev', [0, 1.02, 0.18], 0.4, 0.2, [0, 0, 1], FULL, 0.01); m.box('plain', -0.17, 0.17, 1.3, 1.34, 0.18, 0.2, RUBBER); m.solid(-0.25, 0.25, -0.2, 0.2); note('letter box', p, 0.5); };
  const phone = then('phone', (p, out) => {
    const m = frame(p, out), g = [118, 126, 122]; m.level('concrete', 0.05, -0.48, 0.48, -0.48, 0.48, KERB); for (const s of [-0.45, 0.45]) for (const o of [-0.45, 0.45]) m.pole(s, o, 0, 2.2, 0.08, g);
    for (const [n, s, o] of [[[0, 0, -1], 0, -0.46], [[1, 0, 0], 0.46, 0], [[-1, 0, 0], -0.46, 0], [[0, 0, 1], 0, 0.46]]) { m.picture('phonebox', [s, 0.08, o], 0.84, 2.1, n, FULL, 0); m.picture('phonebox', [s * 0.98, 0.08, o * 0.98], 0.84, 2.1, n.map((v) => -v), FULL, 0); }
    m.box('plain', -0.16, 0.16, 1.0, 1.6, -0.42, -0.26, DARK); m.box('plain', -0.52, 0.52, 2.16, 2.42, -0.52, 0.52, [206, 202, 190]); for (const n of [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0]]) m.picture('telefon', [n[0] * 0.52, 2.17, n[2] * 0.52], 0.98, 0.24, n, FULL, 0.01); m.solid(-0.5, 0.5, -0.5, 0.5); note('phone box', p, 0.8);
  });
  const pillar = (p, out) => { const m = frame(p, out), c = [...Array(8)].map((_, n) => { const a = (n + 0.5) * Math.PI / 4; return [Math.cos(a) * 0.6, Math.sin(a) * 0.6]; }); c.forEach((a, n) => { const b = c[(n + 1) % 8], q = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], l = Math.hypot(...q), k = [q[0] / l, 0, q[1] / l]; m.sheet('concrete', [[a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], 0.45, b[1]], [a[0], 0.45, a[1]]], KERB, k); m.picture('posters', [q[0], 0.45, q[1]], G.dist(a, b), 2.1, k, FULL, 0); m.sheet('plain', [[a[0] * 1.2, 2.55, a[1] * 1.2], [b[0] * 1.2, 2.55, b[1] * 1.2], [0, 3.15, 0]], [70, 92, 82], [k[0], 1, k[2]]); }); m.solid(-0.5, 0.5, -0.5, 0.5); note('poster pillar', p, 1); };
  const pennant = (p, out) => { const m = frame(p, out); m.pole(0, 0, 0, 9.4, 0.1, WHITE); m.box('concrete', -0.25, 0.25, -0.1, 0.12, -0.25, 0.25, KERB); for (const n of [1, -1]) { m.sheet('plain', [[0.06, 9.1, 0], [0.06, 8.82, 0], [0.7, 7.1, 0]], [46, 82, 140], [0, 0, n]); m.sheet('plain', [[0.06, 9.02, 0.012 * n], [0.06, 8.9, 0.012 * n], [0.6, 7.4, 0.012 * n]], [208, 176, 60], [0, 0, n]); } m.solid(-0.15, 0.15, -0.15, 0.15); note('flagpole', p, 0.6); };
  const sandbox = (p, out) => { const m = frame(p, out), w = 1.5; m.level('asphalt', 0.12, -w, w, -w, w, [190, 172, 130]); for (const k of [-1, 1]) { m.box('boards', -w, w, 0, 0.28, k * w - 0.1, k * w + 0.1, TIMBER); m.box('boards', k * w - 0.1, k * w + 0.1, 0, 0.28, -w, w, TIMBER); } m.box('plain', 0.3, 0.52, 0.12, 0.3, 0.2, 0.42, [160, 52, 44]); m.solid(-w, w, -w, w); note('sandpit', p, 2.2); };
  const swing = (p, out) => {
    const m = frame(p, out), c = choose([[128, 48, 42], [58, 84, 120], [150, 128, 60]], p, 7); for (const s of [-1.9, 1.9]) for (const o of [-1, 1]) m.beam('plain', [s, 0, o], [s, 2.35, 0], 0.09, 0.09, c); m.beam('plain', [-2, 2.35, 0], [2, 2.35, 0], 0.1, 0.1, c);
    for (const [s, k] of [[-0.85, 0.1], [0.85, -0.45]]) { for (const d of [-0.22, 0.22]) m.beam('plain', [s + d, 2.33, 0], [s + d, 0.52 + Math.abs(k) * 0.2, k], 0.025, 0.025, DARK); m.box('plain', s - 0.26, s + 0.26, 0.48 + Math.abs(k) * 0.2, 0.52 + Math.abs(k) * 0.2, k - 0.1, k + 0.1, RUBBER); }
    for (const s of [-1.9, 1.9]) m.solid(s - 0.1, s + 0.1, -1, 1); note('swings', p, 2.6);
  };
  const slide = (p, out) => {
    const m = frame(p, out), c = choose([[156, 54, 44], [64, 96, 136], [176, 146, 56]], p, 8); m.sheet('plain', [[-0.3, 1.62, 0.2], [0.3, 1.62, 0.2], [0.3, 0.35, 2.3], [-0.3, 0.35, 2.3]], STEEL, [0, 1, 1]); m.sheet('plain', [[-0.3, 1.6, 0.2], [0.3, 1.6, 0.2], [0.3, 0.33, 2.3], [-0.3, 0.33, 2.3]], DARK, [0, -1, -1]); m.box('plain', -0.3, 0.3, 0.3, 0.35, 2.3, 2.75, STEEL);
    for (const s of [-0.33, 0.33]) { m.beam('plain', [s, 1.74, 0.15], [s, 0.45, 2.35], 0.05, 0.2, c); m.pole(s, -0.45, 0, 2.4, 0.08, c); m.pole(s, 0.2, 0, 2.4, 0.08, c); m.beam('plain', [s, 0, -1.1], [s, 1.62, -0.45], 0.06, 0.06, c); } m.box('boards', -0.35, 0.35, 1.56, 1.62, -0.5, 0.22, TIMBER); for (let n = 1; n < 6; n++) m.beam('plain', [-0.33, n * 0.27, -1.1 + n * 0.11], [0.33, n * 0.27, -1.1 + n * 0.11], 0.05, 0.05, STEEL); m.beam('plain', [-0.35, 2.38, 0.2], [0.35, 2.38, 0.2], 0.06, 0.06, c); m.solid(-0.4, 0.4, -1.1, 2.7); note('slide', p, 2.4);
  };
  const climb = (p, out) => { const m = frame(p, out), c = [60, 92, 78]; for (const s of [-1.3, 0, 1.3]) for (const o of [-0.7, 0.7]) m.pole(s, o, 0, 2, 0.07, c); for (const y of [0.5, 1, 1.5, 1.98]) { for (const o of [-0.7, 0.7]) m.beam('plain', [-1.3, y, o], [1.3, y, o], 0.05, 0.05, c); for (const s of [-1.3, 0, 1.3]) m.beam('plain', [s, y, -0.7], [s, y, 0.7], 0.05, 0.05, c); } m.solid(-1.3, 1.3, -0.7, 0.7); note('climbing frame', p, 1.9); };
  const rider = then('rider', (p, out) => { const m = frame(p, out), c = choose([[160, 60, 50], [70, 110, 84], [180, 150, 60]], p, 9); m.pole(0, 0, 0, 0.4, 0.14, DARK); m.extrude('plain', [[-0.45, 0.42], [0.4, 0.42], [0.55, 0.95], [0.32, 0.98], [0.15, 0.62], [-0.4, 0.62]].slice(0, 6), -0.09, 0.09, c); m.beam('plain', [0.28, 0.82, -0.25], [0.28, 0.82, 0.25], 0.04, 0.04, STEEL); note('spring horse', p, 0.9); });
  const hoop = then('hoop', (p, out) => { const m = frame(p, out); m.pole(0, -0.5, 0, 3.1, 0.12, STEEL); m.beam('plain', [0, 3, -0.5], [0, 3, 0.05], 0.08, 0.08, STEEL); m.both('hoop', [0, 2.75, 0.08], 1.5, 1); for (const [a, b] of [[[-0.23, 0.14], [-0.23, 0.6]], [[0.23, 0.14], [0.23, 0.6]], [[-0.23, 0.6], [0.23, 0.6]]]) m.beam('plain', [a[0], 2.92, a[1]], [b[0], 2.92, b[1]], 0.04, 0.04, [170, 70, 36]); m.solid(-0.1, 0.1, -0.6, -0.4); note('basketball hoop', p, 1); });
  const skip = then('skip', (p, out) => { const m = frame(p, out), c = choose([[72, 92, 74], [120, 84, 46], [70, 84, 104]], p, 10); m.extrude('panel', [[-1.5, 0.15], [1.5, 0.15], [2, 1.5], [-2, 1.5]], -0.85, 0.85, c, c.map((v) => v * 0.9)); m.level('plain', 1.51, -1.9, 1.9, -0.75, 0.75, [48, 44, 40]); m.solid(-1.9, 1.9, -0.85, 0.85); note('skip', p, 2.2); });
  const container = then('container', (p, out) => { const m = frame(p, out), c = choose([[122, 62, 50], [64, 84, 108], [96, 104, 84], [142, 138, 126]], p, 11); m.box('panel', -3.03, 3.03, 0.12, 2.6, -1.22, 1.22, c); for (const s of [-2.9, 2.9]) m.box('plain', s - 0.12, s + 0.12, -0.2, 0.12, -1.2, 1.2, DARK); m.solid(-3.05, 3.05, -1.25, 1.25); note('container', p, 3.3); });
  const pallets = (p, out) => { const m = frame(p, out), n = 3 + Math.floor(luck(p, 12) * 6); for (let i = 0; i < n; i++) { const t = (luck(p, 30 + i) - 0.5) * 0.1; m.box('boards', -0.6 + t, 0.6 + t, i * 0.15 + 0.04, i * 0.15 + 0.145, -0.4, 0.4, [150, 126, 92].map((v) => v * (0.85 + luck(p, 40 + i) * 0.25))); } m.solid(-0.6, 0.6, -0.4, 0.4); note('pallets', p, 1); };
  const barrels = (p, out) => { const m = frame(p, out); for (const [s, o, c] of [[-0.35, 0, [62, 84, 112]], [0.32, 0.1, [130, 66, 46]], [0, 0.62, [70, 74, 72]]]) { const k = [...Array(8)].map((_, n) => { const a = (n + 0.5) * Math.PI / 4; return [s + Math.cos(a) * 0.29, o + Math.sin(a) * 0.29]; }); k.forEach((a, n) => { const b = k[(n + 1) % 8]; m.sheet('plain', [[a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], 0.88, b[1]], [a[0], 0.88, a[1]]], c, [(a[0] + b[0]) / 2 - s, 0, (a[1] + b[1]) / 2 - o]); }); m.sheet('plain', k.map((a) => [a[0], 0.86, a[1]]), c.map((v) => v * 0.8), [0, 1, 0]); } m.solid(-0.6, 0.6, -0.3, 0.9); note('barrels', p, 1); };
  const trestle = (p, out, word) => { const m = frame(p, out); for (const k of [1, -1]) { const q = [[-0.3, 0.02, 0.28 * k], [0.3, 0.02, 0.28 * k], [0.3, 0.98, 0.03 * k], [-0.3, 0.98, 0.03 * k]]; m.sheet('boards', q, TIMBER, [0, 0, k]); m.sheet('boards', q, TIMBER, [0, 0, -k]); m.picture(word, [0, 0.24, 0.2 * k], 0.5, 0.62, [0, 0, k], FULL, 0.03); } note('board on the pavement', p, 0.5); };
  const signpost = (p, out, word, w = 0.6, high = 2.1) => { const m = frame(p, out), h = w / aspect(word); m.pole(0, 0, 0, high + 0.02, 0.07, STEEL); m.box('plain', -w / 2, w / 2, high, high + h, -0.045, 0.045, STEEL); m.both(word, [0, high, 0], w, h, FULL, 0.05);      // the board hides the end of the pole, so that it can be read from both sides
    note(`sign: ${WORDS[word][0]}`, p, 0.4); return m; };
  const shelter = then('shelter', (p, out) => { const m = frame(p, out); m.box('plain', -1.7, 1.7, 2.2, 2.3, -0.75, 0.85, [96, 104, 100]); for (const s of [-1.6, 1.6]) for (const o of [-0.68, 0.5]) m.pole(s, o, 0, 2.2, 0.07, DARK); for (const n of [1, -1]) { for (const s of [-0.8, 0.8]) m.picture('phonebox', [s, 0.25, -0.68], 1.55, 1.85, [0, 0, n], FULL, 0); m.picture('phonebox', [-1.6, 0.25, -0.1], 1.1, 1.85, [n, 0, 0], FULL, 0); } m.box('boards', -1.2, 1.2, 0.42, 0.48, -0.6, -0.25, TIMBER); for (const s of [-1, 1]) m.pole(s, -0.42, 0, 0.42, 0.06, DARK); m.solid(-1.65, 1.65, -0.75, -0.25); m.solid(-1.68, -1.55, -0.7, 0.45); note('bus shelter', p, 2); });
  const goal = (p, out, w, h) => { const m = frame(p, out); for (const s of [-w / 2, w / 2]) { m.pole(s, 0, 0, h, 0.11, WHITE); m.beam('plain', [s, h, 0], [s, 0, -1.3], 0.05, 0.05, STEEL); } m.beam('plain', [-w / 2, h, 0], [w / 2, h, 0], 0.11, 0.11, WHITE); for (const n of [1, -1]) m.sheet('mesh', [[-w / 2, h, -0.02], [w / 2, h, -0.02], [w / 2, 0, -1.3], [-w / 2, 0, -1.3]], [170, 172, 168], [0, -n, n]); m.solid(-w / 2, w / 2, -1.3, -1.1); note('goal', p, 1); };

  // ---------------------------------------------------------------- walls to hang signs on

  const grounds = raw.elements.filter((e) => e.type !== 'node' && e.tags && !e.tags.building && !gone.has(key(e))).flatMap((e) => (/^(parking|school|kindergarten|grave_yard)$/.test(e.tags.amenity) || /^(pitch|playground|sports_centre)$/.test(e.tags.leisure) || e.tags.landuse === 'cemetery' || key(e) in D.signs ? (shapes.get(key(e))?.outer ? [G.cleanRing(shapes.get(key(e)).outer)] : polysOf(e).map((p) => p.outer)).map((ring) => ({ id: key(e), tags: e.tags, ring })) : [])).filter((g) => inBox(middle(g.ring)));
  const mainHouse = (ring) => houses.filter((h) => !h.canopy && h.area > 100 && G.pointInRing(h.c, ring)).sort((a, b) => b.area - a.area)[0];
  const fronts = (h) => (h.drawn ?? []).filter((w) => (w.role === 'front' || w.role === 'street') && w.above === 0 && w.l > 2.2 && w.low > 2.2);
  const best = (h) => { const w = fronts(h), f = w.filter((q) => q.role === 'front'); return (f.length ? f : w.length ? w : (h.drawn ?? []).filter((q) => q.role !== 'blind' && q.low > 2.2)).sort((a, b) => b.l - a.l)[0]; };
  const onWall = (w, u) => frame([w.a[0] + (w.b[0] - w.a[0]) * u, w.a[1] + (w.b[1] - w.a[1]) * u], w.out, w.lift);
  const doorAt = (w) => (w.special ? Math.min(0.85, Math.max(0.15, (w.first + 0.5) / w.bays)) : 0.5);
  function wallSign(w, word, u = doorAt(w), wide = Math.min(w.l * 0.8, 4)) {
    const half = wide / 2 / w.l; u = Math.max(half, Math.min(1 - half, u)); const h = wide / aspect(word), top = Math.min(w.low - 0.12, w.base + w.plinth + w.storey + 0.05), m = onWall(w, u); m.board(word, 0, top - h, wide, 0.02); note(`sign: ${WORDS[word][0]}`, m.spot(0, 0.1), 0);
  }
  function hanging(w, word, u, y, wide) {                      // a board that sticks out over the pavement, for those who come along it
    const p = [w.a[0] + (w.b[0] - w.a[0]) * u, w.a[1] + (w.b[1] - w.a[1]) * u], h = wide / aspect(word), m = frame(add(p, w.out, wide / 2 + 0.25), [-w.out[1], w.out[0]], w.lift); m.box('plain', -wide / 2, wide / 2, y, y + h, -0.05, 0.05, rgb(WORDS[word][2])); m.both(word, [0, y, 0], wide, h, FULL, 0.06);
    const q = onWall(w, u); q.beam('plain', [0, y + h + 0.04, 0], [0, y + h + 0.04, wide + 0.25], 0.04, 0.04, DARK);
  }

  // ---------------------------------------------------------------- petrol stations, and other roofs on posts

  for (const f of D.fuel) {
    const h = byId.get(f.canopy); if (!h?.canopy) { warn(`  no roof for the petrol station ${f.canopy}`); continue; }
    const ring = h.rings[0], [along, across] = G.axes(ring), span = (n) => { const d = ring.map((p) => p[0] * n[0] + p[1] * n[1]); return [Math.min(...d), Math.max(...d)]; }, [s0, s1] = span(along), [o0, o1] = span(across), L = s1 - s0, W = o1 - o0, c = [0, 1].map((j) => along[j] * (s0 + s1) / 2 + across[j] * (o0 + o1) / 2);
    const m = frame(c, across, h.canopy.lift), { H, under } = h.canopy, n = f.islands ?? Math.max(1, Math.round(W / 8)), len = Math.max(4.5, Math.min(L - 3, 8.5)), ground = Math.min(...ring.map(groundAt)) - h.canopy.lift - 0.2;
    ring.forEach((a, i) => { const [p, q] = [m.local(a), m.local(ring[(i + 1) % ring.length])], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, k = [(p[1] - q[1]) / l, (q[0] - p[0]) / l], way = k[0] * (p[0] + q[0]) + k[1] * (p[1] + q[1]) < 0 ? -1 : 1, [x, z] = [k[0] * way, k[1] * way]; m.sheet('plain', [[p[0] + x * 0.02, under + 0.12, p[1] + z * 0.02], [q[0] + x * 0.02, under + 0.12, q[1] + z * 0.02], [q[0] + x * 0.02, H - 0.24, q[1] + z * 0.02], [p[0] + x * 0.02, H - 0.24, p[1] + z * 0.02]], f.stripe, [x, 0, z]); });
    for (const k of [1, -1]) m.picture('bensin', [0, under + 0.04, k * W / 2], 2.4, H - under - 0.08, [0, 0, k], FULL, 0.06);
    for (let i = 0; i < n; i++) {
      const o = (i + 0.5) * W / n - W / 2; m.box('concrete', -len / 2, len / 2, ground, 0.16, o - 0.55, o + 0.55, KERB); m.solid(-len / 2, len / 2, o - 0.55, o + 0.55);
      for (const s of [-len / 2 + 0.35, len / 2 - 0.35]) { m.pole(s, o, 0.16, under, 0.28, WHITE); m.pole(s, o, 0.16, 1.1, 0.31, f.stripe); }
      for (let j = 0; j < f.pumps; j++) {
        const s = ((j + 0.5) / f.pumps - 0.5) * (len - 1.6); m.box('plain', s - 0.42, s + 0.42, 0.16, 1.62, o - 0.24, o + 0.24, [198, 196, 188]); m.box('plain', s - 0.46, s + 0.46, 1.62, 1.86, o - 0.28, o + 0.28, f.stripe); note('petrol pump', m.spot(s, o), 0.8);
        for (const k of [1, -1]) { m.picture('pump', [s, 0.2, o + 0.24 * k], 0.8, 1.38, [0, 0, k], FULL, 0.01); const q = [[0.47, 1.3, 0.12], [0.6, 0.7, 0.2], [0.52, 0.42, 0.26], [0.36, 0.9, 0.3]].map(([a, y, b]) => [s + a * k, y, o + b * k]); for (let t = 0; t < 3; t++) m.beam('plain', q[t], q[t + 1], 0.04, 0.04, RUBBER); }
      }
      lights.push([m.spot(0, o), under - 0.1, [0, 1], 3]);
      glow = 1.1; for (const s of [-L / 4, L / 4]) for (const k of [-1, 1]) m.level('plain', under - 0.02, s - 0.6, s + 0.6, o + k * W / n / 4 - 0.14, o + k * W / n / 4 + 0.14, [238, 236, 214], -1); glow = 0;
      m.box('plain', len / 2 - 1.05, len / 2 - 0.72, 0.16, 0.85, o - 0.16, o + 0.16, [70, 74, 72], RUBBER);
    }
    if (luck(c, 3) < 0.8 * model.many) { const p = m.spot(-0.8, (0.5 / n - 0.5) * W - 1.65); if (free(p, 1, { wall: 0.6 })) car(p, across); }
    const road = street(c); if (road) {                      // the prices, for those who come along the road
      const way = unit([c[0] - road.at[0], c[1] - road.at[1]]), p = near(add(add(road.at, way, 6), road.way, 7), 0.9, 14);
      if (p) { const q = frame(p, road.way); for (const s of [-0.7, 0.7]) q.pole(s, 0, -0.2, 4.5, 0.12, STEEL); q.box('plain', -0.85, 0.85, 1.6, 4.5, -0.09, 0.09, WHITE); q.both('prices', [0, 1.62, 0], 1.66, 2.3, FULL, 0.1); q.both('bensin', [0, 3.94, 0], 1.66, 0.54, FULL, 0.1); q.solid(-0.85, 0.85, -0.1, 0.1); note('price sign', p, 1); }
    }
    h.done = true; marks.push(['Bensin', ...c, h.id, h.id]);
  }
  for (const h of houses) if (h.canopy && !h.done) {
    const ring = h.rings[0], { under, lift } = h.canopy;
    for (const [i, a] of ring.entries()) { const b = ring[(i + 1) % ring.length], l = G.dist(a, b), k = Math.max(1, Math.round(l / 5)); for (let j = 0; j < k; j++) {
      const q = [a[0] + (b[0] - a[0]) * (j + 0.5 / k * 0) / k, a[1] + (b[1] - a[1]) * j / k], inn = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], p = add(add(q, inn, 0.22), [(b[0] - a[0]) / l, (b[1] - a[1]) / l], 0.22);
      if (!G.pointInRing(p, ring) || housesNear(p).some((o) => o !== h && G.pointInRing(p, o.rings[0])) || roadsNear(p, -0.3)) continue; const m = frame(p, [0, 1], lift); m.pole(0, 0, groundAt(p) - lift - 0.1, under, 0.14, DARK); m.solid(-0.1, 0.1, -0.1, 0.1);
    } }
  }

  // ---------------------------------------------------------------- what stands on the street, one by one, and signs with a place of their own

  const STREET = { phone, post, bench, bin, pillar, skip, container, pallets, bikes: (p, out) => bikes(p, out, 6) }, ROOM = { phone: 0.7, post: 0.4, bench: 1, bin: 0.35, pillar: 0.8, skip: 2.2, container: 3.3, pallets: 1, bikes: 1.7 };
  for (const [kind, x, z] of D.street) { const p = near([x, z], ROOM[kind], 9); if (p) STREET[kind](p, kind === 'phone' || kind === 'post' || kind === 'bench' ? toStreet(p) : [0, 1]); else warn(`  no room for: ${kind} at ${x}, ${z}`); }
  const named = new Set();
  for (const [id, word] of Object.entries(D.signs)) {
    if (word === 'none') { named.add(id); continue; }
    const g = grounds.find((q) => q.id === id), h = byId.get(id) ?? (g && mainHouse(g.ring)); if (!h) { if (!gone.has(id)) warn(`  no house for the sign ${word} (${id})`); continue; }
    const w = best(h); if (!w) { warn(`  no wall for the sign ${word} (${id})`); continue; }
    wallSign(w, word, doorAt(w), Math.min(w.l * 0.7, h.area > 1500 ? 6.5 : 3.6)); named.add(h.id); marks.push([MARK[word] ?? WORDS[word][0][0] + WORDS[word][0].slice(1).toLowerCase(), ...h.c, id, h.id]);
    if (/stadshus|medborgarhuset|brandstation|folkhogskola|gymnasium/.test(word)) for (const k of word === 'stadshus' ? [-3, 0, 3] : [0]) { const m = onWall(w, doorAt(w)), p = near(m.spot(4 + k, 9), 0.5, 12); if (p) pennant(p, [0, 1]); }
    if (h.area > 1500 && /livsmedel|kopcentrum|lagpris/.test(word) && has('trolleys')) { const m = onWall(w, doorAt(w)), p = near(m.spot(5, 2.2), 1.4, 10); if (p) { const q = frame(p, w.out); for (let n = 0; n < 6; n++) { const s = n * 0.32 - 0.9; q.both('mesh', [s, 0.45, 0], 0.5, 0.5, [150, 154, 156]); q.box('mesh', s - 0.02, s + 0.3, 0.45, 0.95, -0.28, 0.28, [150, 154, 156]); q.beam('plain', [s, 1, -0.28], [s, 1, 0.28], 0.04, 0.04, [150, 50, 44]); for (const o of [-0.24, 0.24]) q.pole(s, o, 0.05, 0.45, 0.03, STEEL); } q.solid(-1, 1.1, -0.3, 0.3); note('trolleys', p, 1.4); } }
  }
  for (const [word, x, z] of D.near) {
    let w = null, d = 40; for (const h of housesNear([x, z])) for (const q of fronts(h)) { const e = toEdge([x, z], q.a, q.b); if (e < d) { d = e; w = q; } }
    if (w) { hanging(w, word, 0.5, w.base + w.plinth + w.storey + 0.15, word === 'bio' ? 2 : 1.7); note(`sign: ${WORDS[word][0]}`, add(G.mid(w.a, w.b), w.out, 1), 0); marks.push([WORDS[word][0][0] + WORDS[word][0].slice(1).toLowerCase(), x, z]); } else warn(`  no wall for the sign ${word}`);
  }

  // ---------------------------------------------------------------- shops: every ten metres or so another one

  const shopBays = [bay('shop'), bay('shopdoor')];
  for (const h of houses) {
    if (named.has(h.id)) continue; let last = null; const own = shops.filter((s) => s[0] && s[3] === h.id).map((s) => s.slice()), told = D.shops?.[h.id];
    for (const w of fronts(h).filter((q) => shopBays.includes(q.ground)).sort((a, b) => b.l - a.l)) {
      const n = Math.max(1, Math.round(w.l / 11)), band = w.base + w.plinth + w.storey * (1 - 14 / 64), tall = w.storey * 0.185;
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n, m = onWall(w, u), p = m.spot(0, 0), r = (salt) => luck(p, salt); let word = typeof told === 'string' ? told : n === 1 && last && w.l < 9 ? last : null;
        if (!word && own.length) { own.sort((s, q) => G.dist(p, [s[1], s[2]]) - G.dist(p, [q[1], q[2]])); if (G.dist(p, [own[0][1], own[0][2]]) < Math.max(9, w.l / n * 0.8)) word = own.shift()[0]; }
        if (!word) { if (r(50) < 0.1) { m.picture('uthyres', [0, w.base + w.plinth + w.storey * 0.4, 0], 0.9, 0.6, [0, 0, 1], FULL, 0.05); note('shop to let', p, 0); } else note('shop without a sign', p, 0); }      // nobody knows what it sold, so it does not say
        last = word; if (word) { const wide = Math.min(w.l / n * 0.82, tall * aspect(word) * 1.25, 4.2); m.board(word, 0, band, wide, 0.02, 0.08, tall); note(`sign: ${WORDS[word][0]}`, m.spot(0, 0.1), 0); }
        const side = w.l / n / 2 - 0.4, clear = groundAt(m.spot(0, 1)) - w.lift;
        if (word && r(51) < 0.5 && band - clear > 2.3) hanging(w, word, Math.min(0.97, Math.max(0.03, u + side / w.l * (r(52) < 0.5 ? 1 : -1))), band + 0.05, 1.1);
        if (r(53) < 0.28 && band - clear > 2.75 && w.l / n > 3.5) { const a = Math.min(w.l / n * 0.42, 2.4), c = choose([[150, 60, 52], [66, 104, 80], [70, 88, 122], [170, 140, 70]], p, 54), y = band - 0.06; for (const k of [1, -1]) m.sheet('stripes', [[-a, y, 0.04], [a, y, 0.04], [a, y - 0.5, 1.1], [-a, y - 0.5, 1.1]], c, [0, k, k]); m.sheet('stripes', [[-a, y - 0.5, 1.1], [a, y - 0.5, 1.1], [a, y - 0.7, 1.1], [-a, y - 0.7, 1.1]], c, [0, 0, 1]); note('awning', p, 0); }
        const size = w.l / w.bays, j = Math.floor(u * w.bays), k = (j - w.first) % 4 === 0 ? j + (j + 1 < w.bays ? 1 : -1) : j;
        if (r(55) < 0.45 && w.bays > 1) { const s = (u - (k + 0.5) / w.bays) * w.l, what = r(56) < 0.45 && !/restaurang|pizzeria|cafe|gatukok|pub|konditori|apotek|bank/.test(word ?? '') ? 'rea' : 'oppet'; if (Math.abs(s) < w.l) m.picture(what, [s + size * 0.2, w.base + w.plinth + w.storey * 0.36, 0], 0.62, 0.62 / aspect(what), [0, 0, 1], FULL, 0.04); }
        const pavement = (s, o, room) => { const q = m.spot(s, o); return free(q, room, { road: 0.1, wall: 0.1 }) ? q : null; };
        if (/restaurang|cafe|pizzeria|konditori|bageri/.test(word) && r(57) < 0.6) { const q = pavement(side * 0.6, 1, 0.35); if (q) trestle(q, [w.out[1], -w.out[0]], /restaurang|pizzeria/.test(word) ? 'lunch' : 'glass'); }
        else if (r(58) < 0.14) { const q = pavement(-side * 0.4, 1.3, 1); if (q) bikes(q, [-w.out[0], -w.out[1]], 4); }
      }
    }
  }

  // ---------------------------------------------------------------- schools and day nurseries, playgrounds, pitches

  const play = (ring, list, to) => { for (const [make, r] of list) { const p = spotIn(ring, r, to); if (p) make(p, choose([[0, 1], [1, 0], [0, -1], [-1, 0], [0.7071, 0.7071]], p, 14)); } };
  for (const g of grounds.filter((q) => /^(school|kindergarten)$/.test(q.tags.amenity) && !D.noschool.includes(q.id))) {
    const small = g.tags.amenity === 'kindergarten'; if (small && !has('daghem')) continue; const h = mainHouse(g.ring), w = h && best(h); if (!w) continue;
    if (!named.has(h.id)) { wallSign(w, small ? 'daghem' : 'skola', undefined, small ? 2.2 : 3); named.add(h.id); marks.push([small ? 'Daghem' : 'Skola', ...h.c, g.id, h.id]); }
    const m = onWall(w, doorAt(w)), flag = near(m.spot(5, 8), 0.5, 10), rack = near(m.spot(-5, 4), 1.9, 12), yard = add(h.c, w.out, -28);
    if (flag && !small) pennant(flag, [0, 1]); if (rack) bikes(rack, [-w.out[0], -w.out[1]], small ? 4 : 7);
    play(g.ring, small ? [[sandbox, 2.2], [swing, 2.6], [slide, 2.4], [rider, 0.9], [bench, 1]] : [[hoop, 1.2], [bench, 1], [climb, 1.9], [bin, 0.4]], yard);
    const hop = !small && [4, 6, 8, 10, 13].flatMap((o) => [-12, -6, 0, 6, 12].map((s) => m.spot(s, -o - 8))).concat([6, 9, 12].flatMap((o) => [-9, 9].map((s) => m.spot(s, o)))).find((p) => free(p, 2.4) && hard(p));      // where the ground is paved, a hopscotch
    if (hop && hard(hop) === 'maybe') { const q = frame(hop, w.out); lay([q.spot(-2.4, -3), q.spot(2.4, -3), q.spot(2.4, 3), q.spot(-2.4, 3)], 1.3, [112, 111, 108]); }      // nobody has measured the ground here, but a school yard has some asphalt
    if (hop) { const q = frame(hop, w.out), line = (a, b, c, d) => q.paint(a, b, c, d, 0.09); let o = -2; for (const n of [1, 1, 1, 2, 1, 2, 1]) { const s = n * 0.24; line(-s * 1, o, s, o); line(-s, o + 0.5, s, o + 0.5); line(-s, o, -s, o + 0.5); line(s, o, s, o + 0.5); if (n === 2) line(0, o, 0, o + 0.5); o += 0.5; } note('hopscotch', hop, 2.2); }
  }
  for (const g of grounds.filter((q) => q.tags.leisure === 'playground')) {
    const a = Math.abs(G.signedArea(g.ring)), list = a < 80 ? [luck(g.ring[0], 15) < 0.5 ? [sandbox, 1.7] : [swing, 2.2]] : a < 250 ? [[swing, 2.6], [sandbox, 2], [bench, 1]] : [[swing, 2.6], [slide, 2.4], [sandbox, 2.2], [rider, 0.9], [bench, 1], [bench, 1]]; if (a > 600) list.push([climb, 1.9], [rider, 0.9], [hoop, 1.2]);
    play(g.ring, list, middle(g.ring));
  }
  for (const g of grounds.filter((q) => q.tags.leisure === 'pitch')) {
    const [along, across] = G.axes(g.ring), size = (n) => { const d = g.ring.map((p) => p[0] * n[0] + p[1] * n[1]); return [Math.min(...d), Math.max(...d)]; }, [a0, a1] = size(along), [b0, b1] = size(across), c = [0, 1].map((j) => along[j] * (a0 + a1) / 2 + across[j] * (b0 + b1) / 2), m = frame(c, across), L = a1 - a0, W = b1 - b0;
    const rect = (s0, s1, o0, o1, w = 0.16) => { m.paint(s0, o0, s1, o0, w); m.paint(s0, o1, s1, o1, w); m.paint(s0, o0, s0, o1, w); m.paint(s1, o0, s1, o1, w); };
    if (g.tags.sport === 'tennis') {
      const n = Math.max(1, Math.floor((W + 1) / 17)); lay([m.spot(-L / 2, -W / 2), m.spot(L / 2, -W / 2), m.spot(L / 2, W / 2), m.spot(-L / 2, W / 2)], 1.4, [134, 84, 66]);
      for (let i = 0; i < n; i++) { const o = (i + 0.5) * W / n - W / 2, l = Math.min(11.885, L / 2 - 1), k = l / 11.885; rect(-l, l, o - 5.485 * k, o + 5.485 * k, 0.12); for (const v of [-4.115, 4.115]) m.paint(-l, o + v * k, l, o + v * k, 0.12); for (const v of [-6.4, 6.4]) m.paint(v * k, o - 4.115 * k, v * k, o + 4.115 * k, 0.12); m.paint(-6.4 * k, o, 6.4 * k, o, 0.12); const q = frame(m.spot(0, o), along); for (const k of [1, -1]) q.alongS('mesh', 0, -6.4, 6.4, 0, 0.95, [70, 74, 72], k); q.box('plain', -6.4, 6.4, 0.95, 1.02, -0.02, 0.02, WHITE); for (const s of [-6.4, 6.4]) q.pole(s, 0, 0, 1.08, 0.09, DARK); q.solid(-6.4, 6.4, -0.05, 0.05); note('tennis net', m.spot(0, o), 0); }
    } else if (g.tags.sport === 'soccer' || (L > 45 && L < 120 && W > 25 && !g.tags.sport)) {
      const l = Math.min(L / 2 - 1.5, 52.5), w = Math.min(W / 2 - 1.5, 34), k = l / 52.5; rect(-l, l, -w, w); m.paint(0, -w, 0, w, 0.16); const r = 9.15 * k; for (let i = 0; i < 24; i++) { const a = i / 12 * Math.PI, b = (i + 1) / 12 * Math.PI; m.paint(Math.cos(a) * r, Math.sin(a) * r, Math.cos(b) * r, Math.sin(b) * r, 0.16); }
      for (const e of [-1, 1]) { const d = Math.min(20.2 * k, w - 1); m.paint(e * l, -d, e * (l - 16.5 * k), -d, 0.16); m.paint(e * l, d, e * (l - 16.5 * k), d, 0.16); m.paint(e * (l - 16.5 * k), -d, e * (l - 16.5 * k), d, 0.16); goal(m.spot(e * l, 0), along.map((v) => -v * e * Math.sign((m.spot(1, 0)[0] - c[0]) * along[0] + (m.spot(1, 0)[1] - c[1]) * along[1])), k > 0.8 ? 7.32 : 5, k > 0.8 ? 2.44 : 2); }
    } else if (Math.min(L, W) > 14) for (const e of [-1, 1]) { const p = m.spot(e * (L / 2 - 2), 0); if (free(p, 1.6)) goal(p, unit([c[0] - p[0], c[1] - p[1]]), 3, 2); }
  }

  // ---------------------------------------------------------------- bus stops, car parks, yards and churchyards

  for (const e of raw.elements) {
    if (e.type !== 'way' || !e.tags || (e.tags.public_transport !== 'platform' && e.tags.highway !== 'platform') || e.tags.railway || e.tags.train || gone.has(key(e))) continue;
    const line = town.pts(e.geometry), c = line.reduce((q, p) => [q[0] + p[0] / line.length, q[1] + p[1] / line.length], [0, 0]), road = street(c); if (!road || road.d > 25) continue;
    const away = unit([c[0] - road.at[0], c[1] - road.at[1]]), p = near(add(c, road.way, 2.5), 0.3, 5, { road: 0 }); if (!p) continue;
    const m = signpost(p, road.way, 'bus', 0.5, 2.2); m.box('plain', -0.18, 0.18, 1.1, 1.6, 0.04, 0.08, STEEL); m.picture('timetable', [0, 1.12, 0.08], 0.32, 0.46, [0, 0, 1], FULL, 0.01);
    if (Math.hypot(c[0] + 70, c[1] - 160) < 75 || e.tags.shelter === 'yes' || (e.tags.shelter !== 'no' && luck(c, 16) < 0.4)) { const q = near(add(c, away, 0.8), 1.8, 5, { road: 0 }); if (q) shelter(q, [-away[0], -away[1]]); }
  }
  for (const r of D.rows) { const l = G.dist(r.from, r.to), way = unit([r.to[0] - r.from[0], r.to[1] - r.from[1]]); for (let d = 0; d < l; d += 2.7) { const p = add(r.from, way, d); if (luck(p, 17) < r.fill * Math.min(1.3, model.many) && free(p, 1, { road: 0, wall: 1.5 })) car(p, luck(p, 18) < 0.5 ? way : way.map((v) => -v)); } }
  for (const g of grounds.filter((q) => q.tags.amenity === 'parking')) {
    const [along, across] = G.axes(g.ring), size = (n) => { const d = g.ring.map((p) => p[0] * n[0] + p[1] * n[1]); return [Math.min(...d), Math.max(...d)]; }, [a0, a1] = size(along), [b0, b1] = size(across), W = b1 - b0, rows = [];      // [across, depth of a bay, width of a bay]
    if (W < 3.8) rows.push([b0 + 0.2, Math.min(2.2, W - 0.2), 6]); else if (W < 15) rows.push([b0 + Math.max(0, Math.min(0.4, W - 5)), Math.min(5, W - 0.2), 2.5]);
    else { const n = Math.floor(W / 15.6), gap = W / n; for (let i = 0; i < n; i++) { rows.push([b0 + i * gap + 0.1, 5, 2.5], [b0 + (i + 1) * gap - 5.1, 5, 2.5]); } }
    const at = (a, b) => [along[0] * a + across[0] * b, along[1] * a + across[1] * b]; let bays = 0;
    for (const [b, deep, wide] of rows) { let open = false; for (let a = a0 + 0.3; a < a1; a += wide) {
      const c = at(a + wide / 2, b + deep / 2), ok = a + wide <= a1 + 0.2 && [[0.1, 0.1], [wide - 0.1, 0.1], [wide - 0.1, deep - 0.1], [0.1, deep - 0.1]].every(([s, o]) => G.pointInRing(at(a + s, b + o), g.ring)) && !roadsNear(c, -0.6);
      if ((ok || open) && has('parking')) lay([at(a - 0.06, b), at(a + 0.06, b), at(a + 0.06, b + deep), at(a - 0.06, b + deep)], 1.5, PAINT); open = ok; if (!ok) continue; bays++;
      if (luck(c, 19) < 0.13 * model.many && free(c, 0.95, { road: 0, wall: 0.4 })) { const lies = wide > 4 ? across : along; car(c, luck(c, 20) < 0.5 ? lies : lies.map((v) => -v)); }
    } }
    if (Math.abs(G.signedArea(g.ring)) > 350 && bays && has('parking')) { const s = street(middle(g.ring)), edge = s && g.ring.flatMap((p, i) => G.subdivide([p, g.ring[(i + 1) % g.ring.length]], 4)).sort((p, q) => G.dist(p, s.at) - G.dist(q, s.at))[0], p = edge && near(edge, 0.35, 5); if (p) signpost(p, toStreet(p), 'parking', 0.6, 2.1); }
  }
  for (const h of houses) if (h.use === 'industry' && h.area > 450 && !named.has(h.id)) {
    const w = (h.drawn ?? []).filter((q) => q.role !== 'blind' && q.l > 8); if (!w.length) continue;
    for (let n = 0; n < (h.area > 2500 ? 4 : 2); n++) { const q = w[Math.floor(luck([h.c[0] + n * 3, h.c[1]], 23) * w.length)], m = onWall(q, 0.15 + luck([h.c[0], h.c[1] + n * 7], 24) * 0.7), [make, r] = choose([[container, 3.3], [pallets, 1], [pallets, 1], [barrels, 1], [skip, 2.2]], [h.c[0] + n, h.c[1] + n], 25), p = m.spot(0, r + 0.6); if (free(p, r, { wall: 0.2 })) make(p, make === container || make === skip ? q.out : [q.out[1], -q.out[0]]); }
  }
  // The cemeteries: stones without names, in the rows that tools/graves.mjs gives. Half a width, a height, and what lies in front of some of them.
  const STONES = { old: [[0.28, 0.52], [0.65, 1.3], 0.6], family: [[0.55, 0.9], [0.8, 1.4], 0.9], lawn: [[0.26, 0.42], [0.5, 0.85], 0.25], urn: [[0.18, 0.26], [0.3, 0.5], 0] };
  for (const { p, out, size } of town.stones) {
    if (!free(p, 0.3, { road: 0.1, wall: 0.5 })) continue; const [[w0, w1], [h0, h1], bed] = STONES[size], m = frame(p, out), w = w0 + luck(p, 27) * (w1 - w0), h = h0 + luck(p, 28) * (h1 - h0), c = choose([[116, 114, 112], [84, 82, 84], [138, 122, 114], [102, 106, 104], [70, 70, 72]], p, 29);
    if (luck(p, 31) < 0.4) m.extrude('concrete', [[-w, -0.1], [w, -0.1], [w, h * 0.8], [w * 0.5, h], [-w * 0.5, h], [-w, h * 0.8]], -0.09, 0.09, c); else m.box('concrete', -w, w, -0.1, h, -0.09, 0.09, c);
    if (luck(p, 32) < bed) m.level('turf', 0.05, -w, w, 0.12, size === 'family' ? 1.9 : 1.2, choose([[84, 100, 62], [104, 92, 76], [72, 88, 60]], p, 33)); note('gravestone', p, 0);
  }
  return { faces, things, marks, lights, room: { free, block, frame } };
}
