// The tall ones along the railway, made by hand: the two grain silos, Lagerhuset, the new
// water tower on Fäladen, and the yard of the old spirits factory with its wall of brick.
//
// data/years/1998-landmarks.json says where they stand and how anyone knows. Heights are
// metres over the ground at the house, s and o its own directions, as in tools/portraits.mjs.

import { house } from './portraits.mjs';

const LOW = -0.8, both = [-1, 1], lerp = (a, b, u) => a + (b - a) * u, DARK = [50, 53, 55], FELT = [86, 86, 88];
const rect = ([s0, s1], [o0, o1]) => [[s0, o0], [s1, o0], [s1, o1], [s0, o1]];

// ---------------------------------------------------------------- a silo: a row of round cells, a passage on top, and the tower with the machines

export function buildSilo(D, has) {
  const { sheet, alongS, alongO, box, walls, lid, picture, close } = house(D, has), C = D.cells, [s0, s1] = C.from, [o0, o1] = C.out, T = D.tower, [t0, t1] = T.from, [p0, p1] = T.out, WALL = D.colour, SHADE = WALL.map((v) => v * 0.82);
  // The outline goes in and out with every cell.
  const bulge = (a, b, count, put) => [...Array(count * 6)].map((_, i) => put(lerp(a, b, i / (count * 6)), C.bulge * Math.sin(Math.PI * (i % 6) / 6)));
  const ring = [...bulge(s0, s1, C.count, (s, d) => [s, o0 - d]), [s1, o0], ...bulge(s1, s0, C.count, (s, d) => [s, o1 + d]), ...bulge(o1, o0, 2, (o, d) => [s0 - d, o])];
  walls('concrete', ring, LOW, C.wall, WALL); lid('asphalt', ring, C.wall, FELT); walls('plain', ring, C.wall - 0.3, C.wall + 0.02, SHADE);
  { const L = D.passage, r = rect(L.from, L.out); walls('concrete', r, C.wall - 0.1, L.wall, WALL); lid('asphalt', r.map(([s, o], i) => [s, o + (i < 2 ? -0.25 : 0.25)]), L.wall, FELT); lid('plain', r.map(([s, o], i) => [s, o + (i < 2 ? -0.25 : 0.25)]), L.wall - 0.02, SHADE, [], -1);
    const count = Math.round((L.from[1] - L.from[0]) / 2.4), w = (L.from[1] - L.from[0]) / count, y = (C.wall + L.wall) / 2; for (let i = 0; i < count; i++) for (const k of both) picture('sash', [L.from[0] + (i + 0.5) * w, y - 0.35, L.out[k < 0 ? 0 : 1]], w * 0.72, Math.min(1.1, L.wall - y), [0, 0, k]); }
  const body = rect(T.from, T.out); walls('concrete', body, LOW, T.wall + 0.45, WALL); lid('asphalt', body, T.wall, FELT); walls('plain', body.map(([s, o]) => [s + (s === t0 ? -0.04 : 0.04), o + (o === p0 ? -0.04 : 0.04)]), T.wall + 0.3, T.wall + 0.47, SHADE);
  for (const k of both) {                                    // upright grooves in the long walls, small windows in the short ones
    const o = k < 0 ? p0 : p1; for (const u of [0.3, 0.7]) alongS('plain', o + k * 0.03, lerp(t0, t1, u) - 0.14, lerp(t0, t1, u) + 0.14, 0, T.wall, SHADE.map((v) => v * 0.8), k);
    for (let y = 4; y < T.wall - 2; y += 3.3) { picture('sash', [k < 0 ? t0 : t1, y, lerp(p0, p1, 0.5)], 0.9, 1.2, [k, 0, 0]); if (y > C.wall || k > 0) picture('sash', [k < 0 ? t0 : t1, y, lerp(p0, p1, 0.8)], 0.9, 1.2, [k, 0, 0]); }
  }
  if (T.hut) box('concrete', ...T.hut.slice(0, 2), T.wall, T.hut[4], ...T.hut.slice(2, 4), WALL);
  picture('steeldoor', [t1, 0, lerp(p0, p1, 0.35)], 2.6, 3, [1, 0, 0]);
  for (const { from, out, wall, ridge = 0, look = 'plaster', colour = WALL } of D.sheds ?? []) {      // low roofs beside it: flat, or with a ridge along o
    const [a, b] = from, [c, d] = out, m = (a + b) / 2, r = rect(from, out); walls(look, r, LOW, wall, colour);
    if (ridge) { for (const o of out) sheet(look, [[a, wall, o], [b, wall, o], [m, ridge, o]], colour, [0, 0, o === c ? -1 : 1]); for (const [s, k] of [[a - 0.2, -1], [b + 0.2, 1]]) sheet('seams', [[s, wall - 0.05, c], [s, wall - 0.05, d], [m, ridge, d], [m, ridge, c]], FELT, [k, 4, 0]); } else lid('asphalt', r, wall, FELT);
    alongO('plain', b + 0.03, lerp(c, d, 0.35), lerp(c, d, 0.65), 0, Math.min(3, wall - 0.4), DARK, 1);
  }
  return close(D.solid, D.name);
}

// ---------------------------------------------------------------- Lagerhuset, the grain store of the state, as it was before there were flats in it

export function buildLagerhus(D, has) {
  const { sheet, alongS, walls, lid, picture, box, close } = house(D, has), WALL = D.colour, ROOF = [132, 78, 64], EAVE = ROOF.map((v) => v * 0.6), [s0, s1] = D.from, n0 = D.wing, m = D.middle, h = D.half, E = D.eaves, over = 1, M = D.attic, H = D.head, skin = 'plaster', c0 = m - H.half;
  // It has a corner cut out to the north-east: only the part with the lift reaches all the way north.
  const plan = [[s0, m - h], [s1, m - h], [s1, m + h], [n0, m + h], [n0, c0], [s0, c0]]; walls(skin, plan, LOW, E + 0.4, WALL);
  // The big roof falls to all four sides, and a long attic stands up through the middle of it. At both ends the wall under it runs right up.
  const run = h + over - M.half, y = E - 0.15, top = y + run * D.slope;
  for (const k of both) {
    const e = m + k * (h + over), i = m + k * M.half, n = k < 0 ? s0 : n0; lid('boards', k < 0 ? rect([s0 - over, s1 + over], [e, m]) : rect([n0 - over, s1 + over], [m, e]), y, EAVE, [], -1);
    sheet('seams', [[n - over, y, e], [s1 + over, y, e], [s1 + over - run, top, i], [n - over + run, top, i]], ROOF, [0, 1, k]);
    for (const [s, w] of [[n - over, -1], [s1 + over, 1]]) sheet('seams', [[s, y, e], [s, y, i], [s - w * run, top, i]], ROOF, [w, 1, 0]);
    alongS(skin, i, s0, s1, E - 0.5, M.wall, WALL, k); sheet('seams', [[s0, M.wall - 0.1, m + k * (M.half + 0.4)], [s1 + 0.6, M.wall - 0.1, m + k * (M.half + 0.4)], [s1 + 0.6, M.ridge, m], [s0, M.ridge, m]], ROOF, [0, 1, k]);
    for (let s = s0 + 4; s < s1 - 1; s += 3.4) picture('sash', [s, M.wall - 1.5, i], 0.7, 0.7, [0, 0, k]);
    // Long rows of small openings, floor over floor.
    for (let r = 0; r < 7; r++) for (let j = 0; j < 12; j++) picture('sash', [lerp(s0 + 1.6, s1 - 1.6, j / 11), 3.4 + r * 3.2, m + k * h], 0.6, 0.55, [0, 0, k]);
    for (const s of [lerp(s0, s1, 0.3), lerp(s0, s1, 0.7)]) picture('steeldoor', [s, 0, m + k * h], 2.2, 2.6, [0, 0, k]);
  }
  sheet(skin, [[s1 + 0.04, E - 1, m - M.half], [s1 + 0.04, E - 1, m + M.half], [s1 + 0.04, M.wall, m + M.half], [s1 + 0.04, M.ridge - 0.15, m], [s1 + 0.04, M.wall, m - M.half]], WALL, [1, 0, 0]);
  // At the north end the tower with the lift, a little higher, with a roof of its own.
  { const b = n0 + H.deep, e = rect([n0 - 0.5, b + 0.5], [c0 - 0.5, m + H.half + 0.5]), z = H.wall - 0.05, c = (n0 + b) / 2, [p, q, t, u] = e.map(([s, o]) => [s, z, o]), f = [c, H.top, m - 1.2], g = [c, H.top, m + 1.2]; walls(skin, rect([n0 - 0.02, b], [c0 - 0.02, m + H.half]), E - 1.2, H.wall, WALL); lid('boards', e, z, EAVE, [], -1);
    for (const [ring, way] of [[[p, q, f], [0, 1, -1]], [[t, u, g], [0, 1, 1]], [[q, t, g, f], [1, 1, 0]], [[u, p, f, g], [-1, 1, 0]]]) sheet('seams', ring, ROOF, way); picture('sash', [n0, H.wall - 2.2, m], 1, 1, [-1, 0, 0]); }
  for (let r = 0; r < 6; r++) { const at = 4 + r * 3.5; for (const o of [1.45, -2.3, -6.4]) picture('sash', [s1, at, m + o], 0.95, 0.95, [1, 0, 0]); for (const [s, o] of [[n0, 1.45], [n0, -2.3], [n0, 6.4], [s0, -6.4]]) picture('sash', [s, at, m + o], 0.95, 0.95, [-1, 0, 0]); }
  picture('steeldoor', [s1, 0.9, m + 4.4], 2.4, 2.6, [1, 0, 0]); box('concrete', s1, s1 + 1.8, LOW, 0.9, m - 6.5, m + 7, [126, 122, 114]);      // a loading dock
  return close([[s0, m - h], [s1 + 1.8, m - h], [s1 + 1.8, m + h], [n0, m + h], [n0, c0], [s0, c0]], 'Lagerhuset');
}

// ---------------------------------------------------------------- the new water tower: a white drum on a narrower shaft

export function buildNewTower(D, has) {
  const { walls, round, lid, picture, ringOf, close } = house(D, has), WHITE = [192, 192, 186], SHADE = [118, 118, 114], N = 28, ring = (r) => ringOf(N, r), T = D.drum;
  walls('concrete', ring(D.shaft), LOW, T.from - 4.2, WHITE.map((v) => v * 0.94)); round('concrete', ring(D.shaft), T.from - 4.2, ring(T.half - 0.35), T.from, WHITE.map((v) => v * 0.86));
  lid('plain', ring(T.half), T.from, SHADE, [], -1); walls('plain', ring(T.half), T.from, T.from + 0.45, SHADE); walls('concrete', ring(T.half), T.from + 0.45, T.to - 0.55, WHITE); walls('plain', ring(T.half - 0.2), T.to - 0.55, T.to, DARK);
  const R = D.roof; lid('plain', ring(R.half), T.to, SHADE, [], -1); walls('plain', ring(R.half), T.to, R.rim, WHITE); round('concrete', ring(R.half).reverse(), R.rim, ring(R.room).reverse(), R.sunk, [150, 148, 140]); walls('concrete', ring(R.room), R.sunk - 0.1, R.top, WHITE); lid('plain', ring(R.room + 0.35), R.top, SHADE, [], -1); walls('plain', ring(R.room + 0.35), R.top, R.top + 0.25, SHADE); lid('asphalt', ring(R.room + 0.35), R.top + 0.25, FELT);
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + Math.PI / N, n = [Math.cos(a), 0, Math.sin(a)], r = R.room * Math.cos(Math.PI / N) + 0.04; picture('sash', [n[0] * r, R.sunk + 1.4, n[2] * r], 0.75, 1.2, n); }
  const a = D.door * Math.PI / 180, n = [Math.cos(a), 0, Math.sin(a)]; picture('steeldoor', [n[0] * D.shaft, 0, n[2] * D.shaft], 1.6, 2.4, n);
  return close(ringOf(12, D.shaft + 0.2), 'Nya vattentornet');
}

// ---------------------------------------------------------------- the spirits factory. Its houses are ordinary ones, told by the data. This is the yard: the wall, two lean-tos and the chimney

export function buildYard(D, has) {
  const { sheet, alongS, alongO, box, walls, lid, close } = house(D, has), BRICK = [150, 86, 68], CAP = [128, 72, 58], RUST = [122, 72, 58], w = D.street, wide = 0.38;
  const wall = (a, b, h, way) => {                           // a wall of brick with panels in it: from a to b, both [s, o], along one of the two directions
    const along = a[1] === b[1], [p, q] = along ? [Math.min(a[0], b[0]), Math.max(a[0], b[0])] : [Math.min(a[1], b[1]), Math.max(a[1], b[1])], at = along ? a[1] : a[0], put = along ? alongS : alongO;
    for (const [face, k] of [[at, way], [at - way * wide, -way]]) put('brick', face, p, q, LOW, h, BRICK, k);
    const count = Math.max(1, Math.round((q - p) / 4.4)), l = (q - p) / count; for (let i = 0; i <= count; i++) { const c = p + i * l, c0 = Math.max(p, c - 0.3), c1 = Math.min(q, c + 0.3); put('brick', at + way * 0.12, c0, c1, LOW, h, BRICK, way); }
    for (const [y0, y1] of [[LOW, 0.55], [h - 0.55, h]]) put('brick', at + way * 0.12, p, q, y0, y1, BRICK.map((v) => v * 0.95), way);
    const c = along ? [p, q, h, h + 0.12, Math.min(at + way * 0.2, at - way * (wide + 0.08)), Math.max(at + way * 0.2, at - way * (wide + 0.08))] : [Math.min(at + way * 0.2, at - way * (wide + 0.08)), Math.max(at + way * 0.2, at - way * (wide + 0.08)), h, h + 0.12, p, q]; box('brick', ...c, CAP);
  };
  for (const [a, b, h] of D.walls) wall([a, w], [b, w], h, 1);
  { const [s, o] = D.south; wall([s, w], [s, o], 2.5, 1); }
  for (const [a, b, deep] of D.leans) { const i = w - deep, r = rect([a, b], [i, w - wide]); walls('brick', r, LOW, 2.2, BRICK); for (const s of [a, b]) sheet('brick', [[s, 2.2, i], [s, 2.2, w - wide], [s, 3.2, w - wide]], BRICK, [s === a ? -1 : 1, 0, 0]); sheet('seams', [[a - 0.15, 2.12, i - 0.3], [b + 0.15, 2.12, i - 0.3], [b + 0.15, 3.3, w - wide], [a - 0.15, 3.3, w - wide]], RUST, [0, 1, -0.3]); for (let s = a + 1.8; s < b - 1; s += 3.2) alongS('boards', i - 0.03, s - 1.1, s + 1.1, 0, 2, [82, 88, 78], -1); }
  { const [a, b] = D.gate; alongS('mesh', w - 0.15, a, b, 0.1, 2.2, [112, 116, 112], 1); alongS('mesh', w - 0.17, a, b, 0.1, 2.2, [112, 116, 112], -1); for (const s of [a, (a + b) / 2, b]) box('plain', s - 0.05, s + 0.05, 0, 2.3, w - 0.2, w - 0.1, [96, 100, 96]); }
  { const [s, o, h] = D.chimney; walls('brick', rect([s, s + 1.1], [o - 0.65, o + 0.65]), LOW, h, BRICK); walls('brick', rect([s - 0.1, s + 1.2], [o - 0.75, o + 0.75]), h, h + 0.35, CAP); lid('plain', rect([s - 0.1, s + 1.2], [o - 0.75, o + 0.75]), h + 0.35, DARK); }
  // The wall is closed towards the street, and so is the gate. Behind it are the lean-tos.
  const end = D.walls.at(-1)[1], first = D.walls[0][0], inner = D.leans.flatMap(([a, b, deep]) => [[a, w - wide], [a, w - deep], [b, w - deep], [b, w - wide]]).reverse();
  return close([[first, w + 0.12], [end + 0.12, w + 0.12], [end + 0.12, D.south[1]], [end - wide, D.south[1]], [end - wide, w - wide], ...inner, [first, w - wide]], 'Spritfabriken');
}
