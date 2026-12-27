// Two places that Eslöv is known by, made by hand: Stenberget, a hill of field
// stones with a path that winds to the top, and the hotel at Stora torg with the
// great stairs in front of it.
//
// data/years/1998-landmarks.json says where things are and how anyone knows.
// Like the station they come out as triangles with a look and a colour, and as
// floors, holes in the ground and walls for the player.

import * as G from './geo.mjs';
import { maker, footing } from './maker.mjs';

const STONE = [112, 103, 94], CAP = [130, 122, 108], BROWN = [128, 112, 98], GRASS = [92, 112, 74], POLE = [206, 204, 196];
const WHITE = [200, 197, 186], COPPER = [118, 148, 130], GRANITE = [138, 134, 128], TREAD = [152, 148, 140], BRICK = [156, 108, 94], BLACK = [40, 40, 42], GLASS = [58, 64, 66], STEEL = [150, 152, 150], OCHRE = [176, 128, 58], SHRUB = [74, 94, 58], GLOBE = [232, 232, 224];

// What both have in common: a frame with its origin at `at` and s along `along`, and somewhere to put things.
export function stage(at, along, shadeOf, base = 0) {
  const [ux, uz] = along, spot = (s, o) => [at[0] + ux * s - uz * o, at[1] + uz * s + ux * o], local = ([x, z]) => [(x - at[0]) * ux + (z - at[1]) * uz, -(x - at[0]) * uz + (z - at[1]) * ux];
  const out = { faces: [], floors: [], holes: [], bars: [], spot, local };
  const m = maker({ spot, base, faces: out.faces, lit: (p, n) => { const l = shadeOf([ux * n[0] - uz * n[2], n[1], uz * n[0] + ux * n[2]]); return [l, l, l]; } });
  // Something round: rings of six corners at [share of the height, share of the width], closed by a point at the top and one below.
  const ball = (name, s, y, o, r, h, colour, rings) => {
    const at = (k, i) => { const a = i * Math.PI / 3 + s + k * 0.4; return [s + Math.cos(a) * r * rings[k][1], y + h * rings[k][0], o + Math.sin(a) * r * rings[k][1]]; }, last = rings.length - 1, side = (p, up) => [p.reduce((v, q) => v + q[0] - s, 0), up * r, p.reduce((v, q) => v + q[2] - o, 0)];
    for (let i = 0; i < 6; i++) {
      for (let k = 0; k < last; k++) for (const p of [[at(k, i), at(k, i + 1), at(k + 1, i)], [at(k, i + 1), at(k + 1, i + 1), at(k + 1, i)]]) m.sheet(name, p, colour, side(p, 0.01));
      m.sheet(name, [at(last, i), at(last, i + 1), [s, y + h, o]], colour, side([at(last, i), at(last, i + 1)], 2)); m.sheet(name, [at(0, i), at(0, i + 1), [s, y, o]], colour, side([at(0, i), at(0, i + 1)], -2));
    }
  };
  const bush = (s, y, o, r, h) => ball('turf', s, y - 0.12, o, r, h + 0.12, SHRUB, [[0.22, 0.86], [0.62, 1], [0.88, 0.62]]), globe = (s, y, o, r) => ball('plain', s, y - r, o, r, 2 * r, GLOBE, [[0.25, 0.86], [0.75, 0.86]]);
  return { out, ...m, ...footing({ spot, out }), bush, globe };
}

// ---------------------------------------------------------------- Stenberget

export function buildStenberget(D, { shadeOf }) {
  const { out, sheet, alongS, alongO, level, box, beam, tri, unit, sub, floor, opening, bar } = stage(D.at, [1, 0], shadeOf), STEP = 15, LAST = (D.climb.length - 1) * 30, TOP = D.climb.at(-1), TURNS = D.radii.length - 1;
  // The path is told by how many degrees it has turned: from the north, on by the west, the south and the east.
  const dir = (f) => { const a = (270 - f) * Math.PI / 180; return [Math.cos(a), Math.sin(a)]; };
  const height = (f) => { const u = Math.min(LAST, f) / 30, i = Math.min(D.climb.length - 2, Math.floor(u)); return D.climb[i] + (D.climb[i + 1] - D.climb[i]) * (u - i); };
  const radius = (f) => { const n = Math.min(TURNS, Math.floor(f / 360 + 1e-9)); if (n === TURNS) return D.radii[TURNS]; const u = Math.max(0, (f - n * 360 - 300) / 60); return D.radii[n] + (D.radii[n + 1] - D.radii[n]) * u * u * (3 - 2 * u); };      // in the last sixth of a turn it moves in over the next one
  const on = (f, r, y) => { const [a, b] = dir(f); return [a * r, y, b * r]; };
  const edge = D.lawn.map(([x, z, y, low]) => ({ s: x - D.at[0], o: z - D.at[1], y, low })), lawnAt = (s, o) => edge.reduce((w, e) => { const k = 1 / (0.1 + (e.s - s) ** 2 + (e.o - o) ** 2) ** 2.5; return [w[0] + k * e.y, w[1] + k]; }, [0, 0]).reduce((a, b) => a / b);
  // A face with its picture laid along it, so that the stones run on round the hill.
  const quad = (name, p, q, colour, n) => { for (const t of [[0, 1, 2], [0, 2, 3]]) { const [a, b, c] = t.map((j) => p[j]), u = sub(b, a), v = sub(c, a), k = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], i = k[0] * n[0] + k[1] * n[1] + k[2] * n[2] < 0 ? [t[0], t[2], t[1]] : t; if (Math.hypot(...k) > 1e-6) tri(name, i.map((j) => p[j]), i.map((j) => q[j]), colour, unit(n), 60); } };
  const stones = out.looks = {}; for (const name of ['fieldstone', 'turf']) { const n = out.faces.length; sheet(name, [[0, 0, 0], [1, 0, 0], [1, 0, 1]], STONE, [0, 1, 0]); stones[name] = out.faces[n].look; out.faces.length = n; } delete out.looks;

  let along = 0;
  for (let f = 0; f < LAST + 360; f += STEP) {               // the walls, from the foot to the top
    const g = f + STEP, [r0, r1] = [radius(f), radius(g)], under = (e, r) => (e < 360 ? lawnAt(...on(e, r, 0).filter((_, j) => j !== 1)) : height(e - 360)), low = [under(f, r0), under(g, r1)], high = [height(f), height(g)], l = Math.hypot(...sub(on(f, r0, 0), on(g, r1, 0))), foot = 0.14;
    const p = [on(f, r0 + foot, low[0] - 0.12), on(g, r1 + foot, low[1] - 0.12), on(g, r1, high[1]), on(f, r0, high[0])], n = on((f + g) / 2, 1, 0.12);
    if (Math.max(high[0] - low[0], high[1] - low[1]) > 0.02) quad(stones.fieldstone, p, [[along, p[0][1]], [along + l, p[1][1]], [along + l, p[2][1]], [along, p[3][1]]], STONE, n);
    if (Math.min(high[0] - low[0], high[1] - low[1]) > 0.4) quad(stones.turf, [on(f, r0 + 0.03, high[0] - 0.09), on(g, r1 + 0.03, high[1] - 0.09), on(g, r1 + 0.01, high[1] + 0.02), on(f, r0 + 0.01, high[0] + 0.02)], [[along, 0], [along + l, 0], [along + l, 0.1], [along, 0.1]], GRASS, n);      // grass hangs over the edge
    along += l;
    if (Math.max(high[0] - low[0], high[1] - low[1]) > 0.5) { const [a, , b] = on(f, r0 + 0.05, 0), [c, , d] = on(g, r1 + 0.05, 0); bar(a, b, c, d, -90, Math.min(...high) - 0.45); }
  }
  for (let f = 0; f < TURNS * 360 + 360; f += STEP) {        // the path, with a rim of stones, and the top
    const g = f + STEP, top = f >= TURNS * 360, h = [height(f), height(g)], inner = (e) => (top ? 0 : radius(e + 360)), rim = 0.32, flat = (a, b, c, d) => [on(f, a, h[0]), on(g, b, h[1]), on(g, c, h[1]), on(f, d, h[0])], uv = (p) => p.map((q) => [q[0], q[2]]);
    const grass = flat(inner(f), inner(g), radius(g) - rim, radius(f) - rim), cap = flat(radius(f) - rim, radius(g) - rim, radius(g), radius(f));
    quad(stones.turf, grass, uv(grass), GRASS, [0, 1, 0]); quad(stones.fieldstone, cap, uv(cap), CAP, [0, 1, 0]);
    const whole = flat(inner(f), inner(g), radius(g) + 0.02, radius(f) + 0.02); floor(top ? whole.slice(1) : whole);
  }
  { const [a, b] = [on(0, D.radii[1], 0), on(0, D.radii[0], 0)], y = lawnAt(0, -D.radii[0]) - 0.1; quad(stones.fieldstone, [[a[0], y, a[2]], [b[0], y, b[2]], [b[0], D.climb[0], b[2]], [a[0], D.climb[0], a[2]]], [[0, 0], [2, 0], [2, 0.3], [0, 0.3]], CAP, [1, 0, 0]); }      // where the path begins

  // The lawn around it is higher than the streets: the ground is left out there, and a low wall holds it.
  const ring = edge.map((e) => [e.s, e.y, e.o]), core = [...Array(24)].map((_, i) => { const [s, , o] = on(i * 15, D.radii[1] - 0.6, 0); return [s, lawnAt(s, o), o]; });
  sheet('turf', ring, GRASS, [0, 1, 0], [core]); floor(ring, 0, [core]); opening(edge.map((e) => [e.s, e.o]));
  let round = 0; edge.forEach((e, i) => {
    const f = edge[(i + 1) % edge.length], l = Math.hypot(f.s - e.s, f.o - e.o), n = [(e.o - f.o) / l, 0, (f.s - e.s) / l], k = n[0] * (e.s + f.s) + n[2] * (e.o + f.o) > 0 ? 1 : -1, way = n.map((v) => v * k), stairs = i === D.steps.after, w = 0.42, up = 0.1, u = round; round += l;
    if (!stairs) {
      quad(stones.fieldstone, [[e.s, e.low - 0.6, e.o], [f.s, f.low - 0.6, f.o], [f.s, f.y + up, f.o], [e.s, e.y + up, e.o]], [[u, e.low - 0.6], [u + l, f.low - 0.6], [u + l, f.y + up], [u, e.y + up]], BROWN, way);
      const back = (q) => { const c = Math.hypot(q.s, q.o); return [q.s * (1 - w / c), q.o * (1 - w / c)]; }, [a, b] = [back(e), back(f)];
      quad(stones.fieldstone, [[e.s, e.y + up, e.o], [f.s, f.y + up, f.o], [b[0], f.y + up, b[1]], [a[0], e.y + up, a[1]]], [[u, 0], [u + l, 0], [u + l, w], [u, w]], CAP, [0, 1, 0]);
      quad(stones.fieldstone, [[a[0], e.y - 0.05, a[1]], [b[0], f.y - 0.05, b[1]], [b[0], f.y + up, b[1]], [a[0], e.y + up, a[1]]], [[0, 0], [l, 0], [l, 0.15], [0, 0.15]], CAP, way.map((v) => -v));
      bar(e.s, e.o, f.s, f.o, -90, Math.min(e.y, f.y) - 0.4); return;
    }
    // The steps up to it, between two corners of the edge that lie due west and east of each other.
    const [s0, s1] = [Math.min(e.s, f.s), Math.max(e.s, f.s)], o0 = Math.max(e.o, f.o), high = Math.min(e.y, f.y), low = Math.min(e.low, f.low), N = D.steps.count, rise = (high - low) / N, run = D.steps.out / (N - 1);
    for (let j = 0; j < N - 1; j++) { const y = high - (j + 1) * rise, a = o0 + j * run; alongS('fieldstone', a, s0, s1, y, y + rise, BROWN.map((v) => v * 0.86), 1); level('fieldstone', y, s0, s1, a, a + run, BROWN); for (const s of [s0, s1]) alongO('fieldstone', s, a, a + run, low - 0.4, y, BROWN, s === s0 ? -1 : 1); }
    alongS('fieldstone', o0 + D.steps.out, s0, s1, low - 0.4, low + rise, BROWN.map((v) => v * 0.86), 1);
    floor([[s0, high, o0 - 0.15], [s1, high, o0 - 0.15], [s1, low + rise * 0.5, o0 + D.steps.out], [s0, low + rise * 0.5, o0 + D.steps.out]]); for (const s of [s0, s1]) bar(s, o0, s, o0 + D.steps.out * 0.45, -90, high - 0.55);
  });

  beam('plain', [0, TOP - 0.2, 0], [0, TOP + D.pole, 0], 0.1, 0.1, POLE); box('plain', -0.08, 0.08, TOP + D.pole, TOP + D.pole + 0.16, -0.08, 0.08, BLACK); bar(-0.1, 0, 0.1, 0); bar(0, -0.1, 0, 0.1);

  // Under the lawn the ground lies as low as the street, or a bank of earth would stand in front of the wall.
  const outline = D.lawn.map(([x, z]) => [x, z]), off = (p) => Math.min(...outline.map((a, i) => { const b = outline[(i + 1) % outline.length], dx = b[0] - a[0], dz = b[1] - a[1], u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(p[0] - a[0] - dx * u, p[1] - a[1] - dz * u); }));
  const within = (p) => G.pointInRing(p, outline);
  out.ground = (p) => { if (Math.hypot(p[0] - D.at[0], p[1] - D.at[1]) > 40 || (!within(p) && off(p) > 1.5)) return null; let a = 0, b = 0; for (const [x, z, , low] of D.lawn) { const k = 1 / (0.05 + (p[0] - x) ** 2 + (p[1] - z) ** 2) ** 1.5; a += k * low; b += k; } return a / b; };
  // Trees stand beside the hill and not in it.
  out.tree = ([x, z]) => {
    const r = Math.hypot(x - D.at[0], z - D.at[1]), R = D.radii[0] + 0.45, to = (q) => [D.at[0] + (x - D.at[0]) * q / r, D.at[1] + (z - D.at[1]) * q / r]; if (r < 6) return null; if (r > 40) return [x, z];
    let q = Math.max(r, R); if (off([x, z]) < 0.9) while (q > R && (!within(to(q)) || off(to(q)) < 0.7)) q -= 0.1;      // nor in the wall around it
    return q === r ? [x, z] : to(q);
  };
  out.bush = (p) => Math.hypot(p[0] - D.at[0], p[1] - D.at[1]) > D.radii[0] + 0.6;
  out.keep = [[...D.at, 9.5], ...outline.flatMap((a, i) => G.subdivide([a, outline[(i + 1) % outline.length]], 3).slice(0, -1)).flatMap((p) => [[...p, 1.5], [(p[0] * 2 + D.at[0]) / 3, (p[1] * 2 + D.at[1]) / 3, 3]])];
  out.mark = ['Stenberget', ...D.at];
  return out;
}

// ---------------------------------------------------------------- the hotel and its stairs

export function buildHotel(D, outer, { groundAt, shadeOf }) {
  const { out, sheet, alongS, alongO, level, box, beam, picture, bush, globe, floor, bar } = stage(D.at, D.along, shadeOf), { spot } = out, W = D.half, B = -D.deep, S = D.stairs, groundOf = (s, o) => groundAt(spot(s, o));
  const T = S ? S.top : Math.max(...[-6, 0, 6].map((s) => groundOf(s, 0.5))) + 0.12;      // the floor inside the doors. Without the stairs they are taken to open on the pavement
  const both = [-1, 1], pair = (f) => both.forEach(f), box2 = (k, a, b) => (k < 0 ? [-b, -a] : [a, b]);
  let low = Infinity; for (let s = -W; s <= W; s += 2) for (const o of [0, B / 2, B]) low = Math.min(low, groundOf(s, o)); low -= 0.4;

  // The walls: white plaster, flat on top, with a pillar at every corner and the gable in the middle.
  const E = D.wall; alongS('plaster', 0, -W, W, low, E, WHITE, 1); pair((k) => alongO('plaster', k * W, B, 0, low, E, WHITE, k));
  level('asphalt', E - 0.25, -W, W, B, 0, [96, 104, 98]); alongS('boards', -0.28, -W, W, E - 0.25, E + 0.06, COPPER, -1); level('plain', E + 0.06, -W, W, -0.3, 0.05, COPPER); pair((k) => { level('plain', E + 0.06, ...box2(k, W - 0.3, W + 0.05), B, 0, COPPER); alongO('boards', k * (W - 0.28), B, 0, E - 0.25, E + 0.06, COPPER, -k); });
  pair((k) => { for (const o of [0, B + 0.9]) { const [a, b] = box2(k, W - 0.9, W); box('plaster', a, b, E, D.corner, o - 0.9, o, WHITE); box('plain', a - 0.06, b + 0.06, D.corner, D.corner + 0.1, o - 0.96, o + 0.06, COPPER); } });
  const half = D.gable, gable = [...half.map(([s, y]) => [s, y]), ...half.slice().reverse().map(([s, y]) => [-s, y])], thick = 0.4;
  sheet('plaster', gable.map(([s, y]) => [s, y, 0]), WHITE, [0, 0, 1]); sheet('plaster', gable.map(([s, y]) => [s, y, -thick]), WHITE, [0, 0, -1]);
  gable.slice(0, -1).forEach(([s, y], i) => { const [p, q] = gable[i + 1], n = [q - y, s - p]; if (n[0] * (s + p) / 2 + n[1] * 0.5 < 0) { n[0] = -n[0]; n[1] = -n[1]; } sheet('plain', [[s, y, 0.06], [p, q, 0.06], [p, q, -thick - 0.05], [s, y, -thick - 0.05]], COPPER, [n[0], Math.max(n[1], 0.01), 0]); });
  // Behind it a storey of green sheet stands back from the edge, and the roof of the gable runs back to the hall.
  const A = D.attic, a = W - 1.6; alongS('boards', -1.6, -a, a, E - 0.25, A, COPPER, 1); pair((k) => alongO('boards', k * a, B, -1.6, E - 0.25, A, COPPER, k)); level('boards', A, -a, a, B, -1.6, COPPER);
  pair((k) => sheet('boards', [[k * 4.2, A - 0.1, -thick], [k * 4.2, A - 0.1, B], [0, 18.9, B], [0, 18.9, -thick]], COPPER, [k, 0.8, 0])); sheet('boards', [[-4.2, A - 0.1, B], [4.2, A - 0.1, B], [0, 18.9, B]], COPPER, [0, 0, -1]);
  // Green trusses with round lamps along the edge of the roof.
  const truss = (p, q) => {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(l / 2.3)), at = (u, y) => [p[0] + (q[0] - p[0]) * u, y, p[1] + (q[1] - p[1]) * u], hi = D.corner - 0.12, inn = [-(q[1] - p[1]) / l, (q[0] - p[0]) / l], in2 = inn[0] * p[0] + inn[1] * (p[1] - B / 2) > 0 ? inn.map((v) => -v) : inn;
    beam('plain', at(0, hi), at(1, hi), 0.12, 0.14, COPPER);
    for (let i = 0; i < n; i++) { const m = at((i + 0.5) / n, hi), f = at(i / n, E), g = at((i + 1) / n, E); beam('plain', f, m, 0.09, 0.09, COPPER); beam('plain', m, g, 0.09, 0.09, COPPER); beam('plain', m, [m[0] + in2[0] * 1.5, A, m[2] + in2[1] * 1.5], 0.1, 0.12, COPPER); globe(m[0], hi + 0.3, m[2], 0.17); }
  };
  pair((k) => { truss([k * 4.7, -0.12], [k * (W - 0.9), -0.12]); truss([k * (W - 0.12), -0.9], [k * (W - 0.12), B + 0.9]); });

  // Windows with yellow frames. In some of the rooms there is somebody at night.
  let n = 0; const window = (s, y, o, w, h, way, always = false) => picture(always || G.hash01(n++ * 7919 + 13, 5) < 0.28 ? 'ochrelit' : 'ochrepanes', [s, y, o], w, h, way, undefined, 0.03);
  const FRONT = [0, 0, 1], cols = [1.3, 3.9, 6.5, 9.1, 11.7, 14.3];
  pair((k) => {
    for (const c of cols) { window(k * c, 8.65, 0, 1.05, 1.6, FRONT); if (c === 3.9) window(k * c, 5.12, 0, 1.05, 2.3, FRONT); else window(k * c, 5.85, 0, 1.05, 1.6, FRONT); }
    window(k * 1.3, 11.9, 0, 1.0, 1.55, FRONT);
    for (const s of [4.1, 5.3, 6.5]) window(k * s, T + 0.02, 0, 1.18, 2.7, FRONT, true); box('plain', ...box2(k, 3.4, 7.2), T + 2.74, T + 2.86, 0, 0.5, COPPER);      // the doors
    for (const s of [9.2, 10.6]) window(k * s, T + 0.5, 0, 1.1, 2.0, FRONT);
    window(k * 1.3, k > 0 ? T + 0.02 : T + 0.5, 0, 1.0, k > 0 ? 2.5 : 2.0, FRONT);
    const [s0, s1] = box2(k, 2.9, 7.8); box('plain', s0, s1, 4.86, 5.06, 0, 1.3, COPPER); for (const way of both) { alongS('mesh', 1.27, s0, s1, 5.06, 6.0, COPPER, way); for (const s of [s0 + 0.02, s1 - 0.02]) alongO('mesh', s, 0, 1.27, 5.06, 6.0, COPPER, way); } beam('plain', [s0, 6.02, 1.27], [s1, 6.02, 1.27], 0.06, 0.06, COPPER); for (const s of [s0 + 0.02, s1 - 0.02]) beam('plain', [s, 6.02, 0], [s, 6.02, 1.27], 0.06, 0.06, COPPER);
    beam('plain', [k * 8, T, 0.07], [k * 8, E - 0.4, 0.07], 0.11, 0.11, STEEL);
    // The walls to the side streets: a dark band over shop windows.
    const way = [k, 0, 0]; for (let i = 0; i < 5; i++) { const o = -1.5 - i * 2.09; for (const [y, h] of [[8.65, 1.6], [5.85, 1.6], [2.35, 1.95]]) window(k * W, y, o, 1.0, h, way); }
    const s = k * (W + 0.02), fascia = k > 0 ? 0.85 : 1.15, foot = Math.max(groundOf(k * (W + 0.5), -1), groundOf(k * (W + 0.5), B + 1)) + 0.3; alongO('boards', s + k * 0.04, B + 0.1, -0.1, fascia, fascia + 0.8, BLACK, k); level('plain', fascia + 0.8, ...box2(k, W, W + 0.08), B + 0.1, -0.1, BLACK); level('plain', fascia, ...box2(k, W, W + 0.08), B + 0.1, -0.1, BLACK, -1);
    alongO('plain', s, B + 0.3, -0.3, foot, fascia, GLASS, k); for (let i = 0; i <= 5; i++) { const o = -0.35 - i * (D.deep - 0.7) / 5; alongO('plain', s + k * 0.02, o - 0.06, o + 0.06, foot, fascia, STEEL, k); }
  });
  const round = (r, off, colour) => sheet('plain', [...Array(16)].map((_, i) => [Math.cos(i * Math.PI / 8) * r, 15.75 + Math.sin(i * Math.PI / 8) * r, off]), colour, FRONT); round(0.72, 0.03, OCHRE); round(0.6, 0.05, GLASS);
  // The word on the gable, letter by letter: the strokes as [from, to, from, to] in shares of a letter.
  const STROKES = { H: [[0, 0.2, 0, 1], [0.8, 1, 0, 1], [0.2, 0.8, 0.42, 0.58]], O: [[0, 0.2, 0, 1], [0.8, 1, 0, 1], [0.2, 0.8, 0, 0.17], [0.2, 0.8, 0.83, 1]], T: [[0.4, 0.6, 0, 0.83], [0, 1, 0.83, 1]], E: [[0, 0.2, 0, 1], [0.2, 0.95, 0, 0.17], [0.2, 0.8, 0.42, 0.58], [0.2, 0.95, 0.83, 1]], L: [[0, 0.2, 0, 1], [0.2, 0.95, 0, 0.17]],
    R: [[0, 0.2, 0, 1], [0.2, 0.8, 0.83, 1], [0.8, 1, 0.42, 1], [0.2, 0.8, 0.42, 0.58], [0.5, 0.72, 0.2, 0.42], [0.72, 0.96, 0, 0.24]], A: [[0, 0.2, 0, 0.92], [0.8, 1, 0, 0.92], [0.12, 0.88, 0.83, 1], [0.2, 0.8, 0.36, 0.52]], N: [[0, 0.2, 0, 1], [0.8, 1, 0, 1], [0.2, 0.42, 0.58, 0.86], [0.4, 0.6, 0.36, 0.64], [0.58, 0.8, 0.14, 0.42]], V: [[0, 0.2, 0.42, 1], [0.8, 1, 0.42, 1], [0.12, 0.34, 0.18, 0.46], [0.66, 0.88, 0.18, 0.46], [0.3, 0.7, 0, 0.22]] };
  STROKES.Ö = [...STROKES.O, [0.14, 0.38, 1.1, 1.3], [0.62, 0.86, 1.1, 1.3]];
  // The name is invented: övernatta is to stay the night.
  for (const [word, foot] of [['HOTELL', 14.42], ['ÖVERNATTEN', 13.62]]) { const next = 0.54, first = -((word.length - 1) * next + 0.43) / 2; [...word].forEach((c, i) => { for (const [a0, a1, y0, y1] of STROKES[c]) { const s = first + i * next; box('plain', s + a0 * 0.43, s + a1 * 0.43, foot + y0 * 0.52, foot + y1 * 0.52, 0.04, 0.12, BLACK); } }); }

  let END = 0;                                               // how far out they reach
  if (S) stairs();
  function stairs() {
    // The stairs: `run` is the height of every tread from the wall of the hotel outwards, `slope` what the feet follow.
    const run = [], slope = [[0, T], [S.from, T]]; let o = S.from, y = T;
    const flight = (count, rest) => { const o0 = o, y0 = y; for (let i = 0; i < count; i++) { y -= S.rise; const l = S.tread + (i === count - 1 ? rest : 0); run.push({ y, from: o, to: o + l, flight: flights.length }); o += l; } slope.push([o0 - S.tread / 2, y0], [o0 + (count - 0.5) * S.tread, y], [o, y]); flights.push({ from: o0, to: o0 + count * S.tread, end: o, high: y0, low: y }); };
    const flights = []; for (let i = 0; i < S.flights; i++) flight(S.steps, i === S.flights - 1 ? S.foot : S.landing); flight(S.more, 0.1);
    const path = slope.slice().sort((p, q) => p[0] - q[0]).filter((p, i, l) => i === 0 || p[0] - l[i - 1][0] > 1e-6), edge = flights[0].end; END = o;
    const step = (at) => { for (let i = 1; i < path.length; i++) if (at <= path[i][0]) { const [p, q] = [path[i - 1], path[i]]; return p[1] + (q[1] - p[1]) * (at - p[0]) / (q[0] - p[0]); } return path.at(-1)[1]; };
    const wide = (q) => (q.flight === 0 ? S.inner : W);
    level('stone', T, -S.inner, S.inner, 0, S.from, TREAD);
    for (const q of run) { alongS('concrete', q.from, -wide(q), wide(q), q.y, q.y + S.rise, GRANITE, 1); level(q.to - q.from > 0.6 ? 'stone' : 'concrete', q.y, -wide(q), wide(q), q.from, q.to, TREAD); }
    alongS('concrete', END, -W, W, low, y, GRANITE, 1);
    for (let i = 1; i < path.length; i++) { const [p, q] = [path[i - 1], path[i]], cut = p[0] < edge && q[0] > edge ? [[p, [edge, step(edge)]], [[edge, step(edge)], q]] : [[p, q]]; for (const [u, v] of cut) { const w = v[0] <= edge + 1e-6 ? S.inner : W; floor([[-w, u[1], u[0]], [w, u[1], u[0]], [w, v[1], v[0]], [-w, v[1], v[0]]]); } }

    pair((k) => {
      // A white block at each end of the terrace, with lamps on it, and a bed with bushes beside it.
      const [s0, s1] = box2(k, S.inner, S.block), top = T + 1.25; box('plaster', s0, s1, low, top, 0, edge, WHITE); box('plain', s0 - 0.05, s1 + 0.05, top, top + 0.07, 0, edge + 0.05, STEEL);
      const [b0, b1] = box2(k, S.block, W), bed = flights[0].low + 0.3; alongO('brick', k * W, 0.02, edge, low, bed, BRICK, k); alongS('brick', edge, b0, b1, flights[0].low - 0.1, bed, BRICK, 1); level('turf', bed - 0.08, b0, b1, 0, edge, [70, 78, 52]); alongO('brick', k * (W - 0.25), 0.02, edge, bed - 0.1, bed, BRICK, -k); level('concrete', bed, ...box2(k, W - 0.25, W), 0.02, edge, [168, 140, 126]);
      for (let i = 0; i < 6; i++) bush(k * (S.block + 0.75), bed - 0.1, 1.2 + i * 1.75, 0.7 + (i % 3) * 0.12, 1.1 + ((i * 5) % 4) * 0.22);
      bar(k * S.inner, 0, k * S.inner, edge, -90, 90); bar(k * S.inner, edge, k * W, edge, -90, 90); bar(k * W, 0, k * W, edge, -90, 90);
      for (const q of [3.6, 8.6]) {
        const c = k * (S.inner + S.block) / 2, up = top + 0.07; box('plain', c - 0.06, c + 0.06, up, up + 2.7, q - 0.06, q + 0.06, OCHRE);
        for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { beam('plain', [c, up + 2.2, q], [c + i * 0.62, up + 2.35, q + j * 0.62], 0.06, 0.06, OCHRE); globe(c + i * 0.62, up + 2.58, q + j * 0.62, 0.21); }
        (out.lights ??= []).push([spot(c, q), up + 2.6 - groundOf(c, q), D.along]);
      }
      // The side of the stairs below the bed, as far as it stands over the ground.
      let last = edge; while (last < END && step(last) + 0.4 > groundOf(k * W, last) + 0.15) last += 0.25;
      if (last > edge + 0.5) {
        const us = [edge, ...path.map((p) => p[0]).filter((v) => v > edge && v < last), last], rail = us.map((v) => [k * W, step(v) + 0.4, v]); for (const [way, s] of [[k, k * W], [-k, k * (W - 0.28)]]) sheet('brick', [[s, low, edge], [s, low, last], ...rail.slice().reverse().map((p) => [s, p[1], p[2]])], BRICK, [way, 0, 0]);
        rail.slice(1).forEach((p, i) => { const q = rail[i]; sheet('concrete', [[k * W, q[1], q[2]], [k * W, p[1], p[2]], [k * (W - 0.28), p[1], p[2]], [k * (W - 0.28), q[1], q[2]]], [168, 140, 126], [0, 1, 0]); }); alongS('brick', last, ...box2(k, W - 0.28, W), low, rail.at(-1)[1], BRICK, 1);
        bar(k * (W - 0.14), edge, k * (W - 0.14), last, -90, 90);
      }
    });
    // Four rows of planters go down with the steps, and a handrail beside the two in the middle.
    for (const f of flights.slice(0, S.flights)) for (const c of S.planters) {
      const [o0, o1, h0, h1] = [f.from + 0.3, f.to + 0.05, f.high + 0.32, f.low + 0.85], s0 = c - S.wide / 2, s1 = c + S.wide / 2, e = 0.17, at = (u) => h0 + (h1 - h0) * (u - o0) / (o1 - o0);
      for (const [s, way] of [[s0, -1], [s1, 1]]) sheet('stone', [[s, f.high - 0.4, o0], [s, f.low - 0.05, o1], [s, h1, o1], [s, h0, o0]], GRANITE, [way, 0, 0]);
      alongS('stone', o1, s0, s1, f.low - 0.05, h1, GRANITE, 1); alongS('stone', o0, s0, s1, f.high - 0.4, h0, GRANITE, -1);
      sheet('concrete', [[s0, h0, o0], [s1, h0, o0], [s1, h1, o1], [s0, h1, o1]], TREAD, [0, 1, 0]); sheet('turf', [[s0 + e, at(o0 + e) + 0.02, o0 + e], [s1 - e, at(o0 + e) + 0.02, o0 + e], [s1 - e, at(o1 - e) + 0.02, o1 - e], [s0 + e, at(o1 - e) + 0.02, o1 - e]], [70, 78, 52], [0, 1, 0]);
      for (let i = 0; i < 3; i++) { const u = o0 + 0.5 + i * (o1 - o0 - 1) / 2; bush(c + (i - 1) * 0.08, at(u), u, 0.38 + ((i * 3 + f.from) % 2) * 0.05, 0.42 + ((i * 5 + Math.abs(c)) % 3) * 0.12); }
      bar(s0, o0, s1, o0, -90, 90); bar(s1, o0, s1, o1, -90, 90); bar(s1, o1, s0, o1, -90, 90); bar(s0, o1, s0, o0, -90, 90);
      if (Math.abs(c) < 5) { const s = c - Math.sign(c) * (S.wide / 2 + 0.12); beam('plain', [s, f.high + 0.85, f.from], [s, f.low + 0.85, f.to], 0.05, 0.05, STEEL); for (const [u, h] of [[f.from, f.high], [f.to, f.low]]) box('plain', s - 0.025, s + 0.025, h - 0.2, h + 0.85, u - 0.025, u + 0.025, STEEL); }
    }
  }

  // The rest of the house is older: concrete and rows of windows, and a hall with a ridge in the middle. Ordinary walls and roofs do for that.
  const cut = (p, q) => { const [a, b] = [out.local(p), out.local(q)], u = (B - a[1]) / (b[1] - a[1]); return [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u]; }, south = [];
  outer.forEach((p, i) => { const q = outer[(i + 1) % outer.length], a = out.local(p)[1] <= B + 0.05, b = out.local(q)[1] <= B + 0.05; if (a) south.push(p); if (a !== b) south.push(cut(p, q)); });
  const H = D.behind.hall;
  out.parts = (lift) => [{ wall: D.behind.wall - lift, rise: 0, roof: 'flat', rings: [south] }, { wall: H.wall - lift, rise: H.rise, roof: 'gable', rings: [[spot(-H.s, B - 0.05), spot(H.s, B - 0.05), spot(H.s, H.to), spot(-H.s, H.to)]] }];
  const under = (p) => { const [s, u] = out.local(p); return Math.abs(s) < W + 0.6 && u > -1 && u < END + 0.5; };
  out.tree = (p) => (under(p) ? null : p); out.bush = (p) => !under(p); out.keep = []; for (let s = -W + 1; s <= W; s += 3) for (let u = 1; u < END + 1; u += 3) out.keep.push([...spot(s, u), 2.3]);
  out.mark = ['Hotell Övernatten', ...spot(0, B / 2)]; out.front = spot(0, 1.2); out.foot = spot(0, END + 1.5);
  return out;
}
