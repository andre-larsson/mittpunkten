// More houses that people in Eslöv know, made by hand: Rådhuset, the old cinema at Norregatan, the two
// chapels of brick, Sjöhusgården by the lake, the gables of the folk high school, the pools of Karlsrobadet, the shallow
// pool at Gröna torg, the stage by Trollsjön, the painted gable at Kanalgatan, the
// pavilion on Föreningstorget and what is put on to the walls of Trollsjögården.
//
// data/years/1998-landmarks.json says where they stand and how anyone knows. Heights are metres over the
// ground at the house, s and o its own directions, as in tools/portraits.mjs.

import { house } from './portraits.mjs';

const LOW = -0.8, both = [-1, 1], lerp = (a, b, u) => a + (b - a) * u, DARK = [50, 53, 55], VERDIGRIS = [118, 150, 134], CREAM = [198, 188, 158], rect = ([s0, s1], [o0, o1]) => [[s0, o0], [s1, o0], [s1, o1], [s0, o1]];

// One wall, seen from outside: u runs along it from the left corner a to the right corner b, y up, and d out of it.
function wallOf({ sheet, picture }, a, b) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), [x, z] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [-z, 0, x], at = (u, y, d = 0) => [a[0] + x * u + n[0] * d, y, a[1] + z * u + n[2] * d];
  const poly = (name, ring, colour, d = 0) => sheet(name, ring.map(([u, y]) => at(u, y, d)), colour, n), pic = (name, u, y, w, h, colour, d = 0) => picture(name, at(u, y, d), w, h, n, colour);
  // Something flat that stands out from the wall: a band, a pillar, a frame.
  const slab = (name, u0, u1, y0, y1, d, colour) => {
    poly(name, [[u0, y0], [u1, y0], [u1, y1], [u0, y1]], colour, d); for (const [u, k] of [[u0, -1], [u1, 1]]) sheet(name, [at(u, y0), at(u, y0, d), at(u, y1, d), at(u, y1)], colour, [x * k, 0, z * k]);
    for (const [y, k] of [[y0, -1], [y1, 1]]) sheet(name, [at(u0, y), at(u1, y), at(u1, y, d), at(u0, y, d)], colour, [0, k, 0]);
  };
  return { l, n, at, poly, pic, slab, right: [x, 0, z] };
}

// ---------------------------------------------------------------- Rådhuset: s goes south, o west. The front looks east

export function buildTownHall(D, has) {
  const H = house(D, has), { sheet, box, beam, walls, lid, picture, close } = H, [s0, s1] = D.from, h = D.half, E = D.eaves, R = D.ridge, RED = [172, 78, 60], STONE = [148, 144, 136], ROOF = [146, 76, 56], over = 0.45;
  walls('plaster', rect(D.from, [-h, h]), LOW, E, RED);
  { const y = E - 0.05, [a, b, c, d] = rect([s0 - over, s1 + over], [-h - over, h + over]).map(([s, o]) => [s, y, o]), p = [s0 + D.hip, R, 0], q = [s1 - D.hip, R, 0]; sheet('rooftile', [a, b, q, p], ROOF, [0, 1, -1]); sheet('rooftile', [c, d, p, q], ROOF, [0, 1, 1]); sheet('rooftile', [d, a, p], ROOF, [-1, 1, 0]); sheet('rooftile', [b, c, q], ROOF, [1, 1, 0]); lid('plain', rect([s0 - over, s1 + over], [-h - over, h + over]), y, STONE, [], -1); }
  const sides = { front: wallOf(H, [s1, -h], [s0, -h]), back: wallOf(H, [s0, h], [s1, h]), north: wallOf(H, [s0, -h], [s0, h]), south: wallOf(H, [s1, h], [s1, -h]) };
  for (const [name, W] of Object.entries(sides)) {
    const N = name === 'front' || name === 'back' ? D.bays : 4, step = (W.l - 3.2) / (N - 1); W.slab('plaster', 0, W.l, E - 0.5, E - 0.05, 0.28, STONE); W.slab('plaster', 0, W.l, 1, 1.12, 0.06, RED.map((v) => v * 0.85));
    for (let k = 0; k < 11; k++) for (const e of both) { const w = k % 2 ? 0.75 : 0.5; W.slab('plain', e < 0 ? 0 : W.l - w, e < 0 ? w : W.l, k * 0.74, k * 0.74 + 0.68, 0.05, STONE); }      // blocks of stone at the corners
    for (let i = 0; i < N; i++) {
      const u = 1.6 + i * step, front = name === 'front', door = front && i === D.door, bay = front && i === D.oriel;
      if (!bay) { W.slab('plain', u - 0.8, u + 0.8, door ? 4.45 : 4.85, 7.25, 0.05, STONE); W.pic('greensash', u, door ? 4.5 : 5.05, 1.15, door ? 2.6 : 2, undefined, 0.06); }
      if (!door) { if (bay) W.slab('plain', u - 0.9, u + 0.9, 1.4, 3.8, 0.05, STONE); W.pic('greensash', u, 1.6, 1.2, 1.9, undefined, bay ? 0.06 : 0); W.slab('plain', u - 0.7, u + 0.7, 1.5, 1.6, 0.1, STONE); W.pic('sash', u, 0.25, 0.95, 0.5); }
      if (door) {                                              // the way in: pillars of stone, steps, and a balcony over it
        W.slab('plain', u - 1.4, u - 0.8, 0, 4.1, 0.4, STONE); W.slab('plain', u + 0.8, u + 1.4, 0, 4.1, 0.4, STONE); W.slab('plain', u - 1.4, u + 1.4, 3.45, 4.1, 0.4, STONE); W.pic('door', u, 0.6, 1.6, 2.85); for (let k = 0; k < 4; k++) W.slab('stone', u - 1.7 - k * 0.1, u + 1.7 + k * 0.1, LOW, 0.6 - k * 0.15, 0.7 + k * 0.32, STONE);
        W.slab('plain', u - 1.6, u + 1.6, 4.2, 4.38, 1.15, DARK); const c = [W.at(u - 1.55, 4.38), W.at(u - 1.55, 4.38, 1.1), W.at(u + 1.55, 4.38, 1.1), W.at(u + 1.55, 4.38)]; for (let k = 0; k < 3; k++) { const [a, b] = [c[k], c[k + 1]], m = k === 1 ? 12 : 4; beam('plain', [a[0], 5.35, a[2]], [b[0], 5.35, b[2]], 0.06, 0.06, DARK); for (let j = 0; j <= m; j++) beam('plain', [lerp(a[0], b[0], j / m), 4.38, lerp(a[2], b[2], j / m)], [lerp(a[0], b[0], j / m), 5.35, lerp(a[2], b[2], j / m)], 0.035, 0.035, DARK); }
        W.pic('crest', u, 7.35, 0.75, 0.75);
      }
      if (bay) {                                               // a bay window of dark wood, under a hood of copper
        const WOOD = [78, 58, 46], ring = (r, d) => [[u - 1.15 * r, 0], [u - 0.65 * r, d], [u + 0.65 * r, d], [u + 1.15 * r, 0]], P = ring(1, 1.05), low = ring(0.45, 0.35), hood = ring(1.12, 1.18);
        for (let k = 0; k < 3; k++) { const [a, b] = [P[k], P[k + 1]], way = W.n.map((v, j) => v + W.right[j] * (k - 1) * 1.4), q = ([v, d], y) => W.at(v, y, d), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], w = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [b[1] - a[1], b[0] - a[0]].map((v) => v / w), out = [W.right[0] * -n[0] + W.n[0] * n[1], 0, W.right[2] * -n[0] + W.n[2] * n[1]];
          sheet('boards', [q(a, 4.6), q(b, 4.6), q(b, 7.55), q(a, 7.55)], WOOD, way); sheet('boards', [q(low[k], 3.95), q(low[k + 1], 3.95), q(b, 4.6), q(a, 4.6)], WOOD, [way[0], -1, way[2]]); sheet('plain', [q(hood[k], 7.55), q(hood[k + 1], 7.55), W.at(u, 8.5, 0.1)], VERDIGRIS, [way[0], 1, way[2]]); picture('sash', q(m, 5.35), w - 0.25, 1.75, out); }
        sheet('plain', hood.map(([v, d]) => W.at(v, 7.55, d)), VERDIGRIS, [0, -1, 0]);
      }
    }
  }
  // Six dormers of copper in the roof, and the chimneys.
  const W = sides.front, step = (W.l - 3.2) / (D.bays - 1), slope = (R - E) / (h + over), back = (y) => -((y - E) / slope - over);
  for (let k = 0; k < D.dormers; k++) for (const [V, flip] of [[W, false], [sides.back, true]]) {
    const from = 1.6 + step * lerp(D.oriel, D.door, k / (D.dormers - 1)), u = flip ? V.l - from : from, y0 = 9.35, y1 = 10.9, top = 11.65, d = back(y0) + 0.05;
    V.poly('plain', [[u - 0.75, y0 - 0.1], [u + 0.75, y0 - 0.1], [u + 0.75, y1], [u, top], [u - 0.75, y1]], VERDIGRIS, d); V.pic('greensash', u, y0 + 0.1, 0.95, 1.25, undefined, d);
    for (const e of both) { const v = u + e * 0.75, w = V.right.map((c) => c * e); sheet('plain', [V.at(v, y0 - 0.1, d), V.at(v, y1, d), V.at(v, y1, back(y1))], VERDIGRIS, w); sheet('plain', [V.at(u + e * 0.95, y1 - 0.12, d + 0.15), V.at(u, top + 0.08, d + 0.15), V.at(u, top + 0.08, back(top)), V.at(u + e * 0.95, y1 - 0.12, back(y1))], VERDIGRIS, [w[0], 1, w[2]]); }
  }
  for (const s of D.chimneys) { box('plaster', s - 0.55, s + 0.55, R - 1, R + 0.9, -0.45, 0.45, RED); box('plain', s - 0.65, s + 0.65, R + 0.9, R + 1.25, -0.55, 0.55, VERDIGRIS); }
  return close(rect(D.from, [-h, h]), 'Rådhuset');
}

// ---------------------------------------------------------------- the old cinema, shut since 1974: s goes south, o west into the hall

export function buildOldCinema(D, has) {
  const H = house(D, has), { sheet, box, walls, round, lid, ringOf, close } = H, [s0, s1] = D.from, L = D.deep, YELLOW = [186, 164, 112], GREY = [158, 155, 147], TRIM = [184, 176, 154], EDGE = [84, 86, 88], mid = (s0 + s1) / 2, W = wallOf(H, [s1, 0], [s0, 0]), c = W.l / 2;
  walls('plaster', rect(D.from, [0.35, L]), LOW, D.wall, YELLOW.map((v) => v * 0.92)); for (const o of [0.4, L]) sheet('plaster', [[s0, D.wall, o], [s1, D.wall, o], [mid, D.ridge, o]], YELLOW.map((v) => v * 0.9), [0, 0, o > 1 ? 1 : -1]);
  for (const k of both) { const e = k < 0 ? s0 - 0.3 : s1 + 0.3, y = D.wall - 0.3 * (D.ridge - D.wall) / (s1 - mid); sheet('seams', [[e, y, 0.3], [e, y, L + 0.3], [mid, D.ridge, L + 0.3], [mid, D.ridge, 0.3]], [92, 92, 92], [k, 1, 0]); sheet('boards', [[e, y - 0.1, 0.3], [e, y - 0.1, L + 0.3], [mid, D.ridge - 0.1, L + 0.3], [mid, D.ridge - 0.1, 0.3]], DARK, [-k, -1, 0]); }
  // The front is higher than the roof: flat at the sides, one step up, and a curve that swings to a point in the middle.
  const swing = [...Array(9)].map((_, i) => { const t = i / 8; return [lerp(c - 2.95, c, t), 9.05 + 0.95 * t * t * (0.55 + 0.45 * t)]; }), left = [[0, 8.3], [c - 2.95, 8.3], ...swing], top = [...left, ...left.slice(0, -1).reverse().map(([u, y]) => [W.l - u, y])], shape = [[0, LOW], ...top, [W.l, LOW]];
  W.poly('plaster', shape, YELLOW); sheet('plaster', shape.map(([u, y]) => W.at(u, y, -0.35)), YELLOW.map((v) => v * 0.9), [0, 0, 1]); for (const [u, k] of [[0, -1], [W.l, 1]]) sheet('plaster', [W.at(u, LOW), W.at(u, 8.3), W.at(u, 8.3, -0.35), W.at(u, LOW, -0.35)], YELLOW, W.right.map((v) => v * k));
  for (let i = 0; i < top.length - 1; i++) { const [p, q] = [top[i], top[i + 1]], up = Math.abs(q[0] - p[0]) < 0.01 ? W.right.map((v) => v * (q[1] > p[1] ? -1 : 1)) : [0, 1, 0]; sheet('plain', [W.at(...p, 0.1), W.at(...q, 0.1), W.at(...q, -0.42), W.at(...p, -0.42)], EDGE, up); if (up[1]) W.poly('plain', [[p[0], p[1] - 0.12], [q[0], q[1] - 0.12], q, p], EDGE, 0.1); }
  W.poly('plaster', [[c - 3.05, LOW], [c + 3.05, LOW], [c + 3.05, 6], [c - 3.05, 6]], GREY, 0.02); W.slab('plaster', -0.25, W.l + 0.25, 6, 6.2, 0.22, TRIM); W.slab('plaster', -0.3, W.l + 0.3, 6.2, 6.45, 0.4, TRIM); W.slab('plaster', 0, W.l, LOW, 0.4, 0.05, GREY);
  for (const k of both) {
    const u = c + k * 4.6; W.slab('plain', u - 1.15, u + 1.15, 0.6, 2.95, 0.05, [104, 102, 98]); W.pic('sash', u, 0.7, 2.1, 2.15, [104, 104, 100], 0.05); for (let y = 1.2; y < 5.6; y += 0.8) W.slab('plain', ...(k < 0 ? [0, 3.1] : [W.l - 3.1, W.l]), y, y + 0.03, 0.012, YELLOW.map((v) => v * 0.74));
    const v = c + k * 1.65, [s, , o] = W.at(v, 0, 0.45); round('plaster', ringOf(10, 0.27, s, o), LOW, ringOf(10, 0.23, s, o), 4.05, TRIM); box('plaster', s - 0.32, s + 0.32, 4.05, 4.2, o - 0.32, o + 0.32, TRIM); for (const [r0, r1, y0, y1] of [[0.1, 0.23, 4.42, 4.7], [0.23, 0.2, 4.7, 5.05], [0.2, 0.04, 5.05, 5.4]]) round('plaster', ringOf(8, r0, s, o), y0, ringOf(8, r1, s, o), y1, TRIM);
    W.pic('roundglass', c + k * 2.5, 1.9, 0.5, 1.5, undefined, 0.02);
  }
  W.slab('plaster', c - 2.1, c + 2.1, 4.2, 4.42, 0.8, TRIM); W.pic('roundglass', c, 0.15, 2.4, 3.35, [104, 104, 102], 0.02); W.pic('door', c, 0.15, 1.5, 2.3, [104, 100, 96], 0.05); W.slab('stone', c - 1.6, c + 1.6, LOW, 0.15, 0.9, GREY); W.slab('plain', c - 0.65, c + 0.65, 4.6, 5.65, 0.05, TRIM); W.pic('greensash', c, 4.7, 1, 0.85, [120, 120, 134], 0.06);
  lid('plain', [[s0, 0], [s1, 0], [s1, 0.35], [s0, 0.35]], 8.28, EDGE);
  return close(rect(D.from, [0, L]), 'Gamla biografen');
}

// ---------------------------------------------------------------- Österkyrkan: s goes south, o west. The front looks west

export function buildEastChapel(D, has) {
  const H = house(D, has), { sheet, box, beam, walls, point, square, close } = H, h = D.half, l = D.long, E = D.eaves, R = D.ridge, RED = [130, 80, 66], SLATE = [84, 86, 90], k0 = (R - E) / h, W = wallOf(H, [-l, h], [l, h]), c = l + D.middle, w = D.gable.half, G = D.gable, front = 0.5;
  walls('brick', rect([-l, l], [-h, h]), LOW, E, RED); for (const s of both) sheet('brick', [[s * l, E, -h], [s * l, E, h], [s * l, R, 0]], RED, [s, 0, 0]);
  for (const k of both) sheet('rooftile', [[-l - 0.2, E - 0.25 * k0, k * (h + 0.25)], [l + 0.2, E - 0.25 * k0, k * (h + 0.25)], [l + 0.2, R, 0], [-l - 0.2, R, 0]], SLATE, [0, 1, k]);
  // The middle stands out a little and has a gable of its own, with a small spire.
  W.slab('brick', c - w, c + w, LOW, G.wall, front, RED); W.poly('brick', [[c - w, G.wall], [c + w, G.wall], [c, G.top]], RED, front);
  for (const k of both) { const u = c + k * (w + 0.2), deep = -(h - (R - G.wall) / k0); sheet('rooftile', [W.at(u, G.wall - 0.15, front + 0.15), W.at(c, G.top + 0.05, front + 0.15), W.at(c, G.top + 0.05, -h), W.at(u, G.wall - 0.15, deep - 0.2)], SLATE, [k, 1, 0]); const e = [[c + k * (w + 0.1), G.wall - 0.1], [c, G.top + 0.15], [c, G.top - 0.2], [c + k * (w + 0.1), G.wall - 0.45]]; W.poly('plain', e, CREAM, front + 0.08); }
  const band = (u0, u1, d = 0) => W.slab('plain', u0, u1, E - 0.35, E + 0.05, d + 0.14, CREAM); band(-0.1, c - w); band(c + w, W.l + 0.1); band(c - w, c + w, front);
  const pin = (u, d, top) => { W.slab('plain', u - 0.22, u + 0.22, 0, top, d, CREAM); const [s, , o] = W.at(u, 0, d - 0.22); box('plain', s - 0.3, s + 0.3, top, top + 0.85, o - 0.3, o + 0.3, CREAM); point('plain', square(0.36, s, o), top + 0.85, [s, top + 1.6, o], CREAM); beam('plain', [s, top + 1.5, o], [s, top + 2.1, o], 0.05, 0.05, DARK); };
  for (const u of [0.22, W.l - 0.22]) pin(u, 0.16, E); for (const k of both) pin(c + k * (w - 0.2), front + 0.14, G.wall - 0.2);
  const window = (V, u, d = 0) => { V.pic('gothic', u, 1.45, 1.15, 2.75, undefined, d); V.slab('plain', u - 0.6, u + 0.6, 0.45, 1.4, d + 0.12, CREAM); };
  for (const k of both) {
    window(W, c + k * 1.3, front); const d = c + k * (w + 1.9); W.pic('gothic', d, 0.35, 1.45, 3.85); W.pic('door', d, 0.35, 1.15, 2.5, [178, 130, 86], 0.03); W.slab('stone', d - 0.9, d + 0.9, LOW, 0.35, 1.1, [140, 138, 132]); window(W, c + k * (w + 4.4));
    for (const u of [0.48, 1.5]) W.pic('gothic', c + k * u, E + 0.35, 0.85, 1.95, undefined, front); box('plaster', k * (l - 0.9) - 0.35, k * (l - 0.9) + 0.35, R - 0.6, R + 1.3, -0.35, 0.35, [170, 166, 156]);
    for (const u of [w + 1.7, w + 4.3]) { const v = c + k * u, y = E + 1.2, d2 = -(y - E) / k0 + 0.55; W.poly('plain', [[v - 0.45, y - 0.35], [v + 0.45, y - 0.35], [v, y + 0.75]], CREAM, d2); W.poly('plain', [[v - 0.2, y - 0.2], [v + 0.2, y - 0.2], [v, y + 0.35]], DARK, d2 + 0.02); for (const e of both) sheet('plain', [W.at(v + e * 0.52, y - 0.42, d2 + 0.05), W.at(v, y + 0.88, d2 + 0.05), W.at(v, y + 0.88, d2 - 1.9)], SLATE, [e, 0.5, 0]); }
  }
  W.pic('rose', c, G.wall + 0.55, 0.85, 0.85, undefined, front);
  { const [s, , o] = W.at(c, 0, front - 0.45), t = G.top - 0.35; box('plain', s - 0.42, s + 0.42, t, t + 0.9, o - 0.42, o + 0.42, CREAM); for (const k of both) { box('plain', s + k * 0.75 - 0.16, s + k * 0.75 + 0.16, t - 0.4, t + 0.75, o - 0.16, o + 0.16, CREAM); point('plain', square(0.2, s + k * 0.75, o), t + 0.75, [s + k * 0.75, t + 1.3, o], CREAM); } point('rooftile', square(0.5, s, o), t + 0.9, [s, t + 2.6, o], [112, 62, 54]); beam('plain', [s, t + 2.5, o], [s, t + 3.5, o], 0.07, 0.07, DARK); beam('plain', [s - 0.3, t + 3.15, o], [s + 0.3, t + 3.15, o], 0.07, 0.07, DARK); }
  const B = wallOf(H, [l, -h], [-l, -h]); for (let i = 0; i < 6; i++) if (i !== 1 && i !== 2) B.pic('gothic', 2 + i * 3.55, 1.45, 1.1, 2.7); for (const s of both) { const V = s < 0 ? wallOf(H, [-l, -h], [-l, h]) : wallOf(H, [l, h], [l, -h]); for (const u of [0.28, 0.72]) V.pic('gothic', V.l * u, 1.45, 1.1, 2.7); V.pic('gothic', V.l / 2, E + 0.7, 0.9, 1.9); }
  const { deep, high, low } = D.annex, [a0, a1] = [high[0], low[1]]; for (const [f, g, top] of [high, low]) { box('brick', f, g, LOW, top, -h - deep, -h, RED, SLATE); const V = wallOf(H, [g, -h - deep], [f, -h - deep]); for (const u of [0.28, 0.72]) for (let y = 1.1; y < top - 2; y += 3.4) V.pic('sash', V.l * u, y, 1.1, 1.4); }
  return close([[-l, -h], [a0, -h], [a0, -h - deep], [a1, -h - deep], [a1, -h], [l, -h], [l, h], [D.middle + w, h], [D.middle + w, h + front], [D.middle - w, h + front], [D.middle - w, h], [-l, h]], 'Österkyrkan');
}

// ---------------------------------------------------------------- EFS-kyrkan: s goes east, o south. The front looks west

export function buildWestChapel(D, has) {
  const H = house(D, has), { sheet, walls, beam, close } = H, RED = [146, 82, 68], WHITE = [198, 194, 182], [s0, s1] = D.from, [o0, o1] = D.across, E = D.eaves, R = D.ridge, m = D.middle, F = D.front, ROOF = [88, 86, 86];
  walls('brick', [[s0, o0], [s1, o0], [s1, o1], [s0, o1]], LOW, E, RED); sheet('brick', [[s1, E, o0], [s1, E, o1], [s1, R, m]], RED, [1, 0, 0]);
  for (const [o, k] of [[o0, -1], [o1, 1]]) { const e = o + k * 0.3, fall = (R - E) / Math.abs(o - m), y = E - 0.3 * fall, a = F.across[k < 0 ? 0 : 1]; sheet('seams', [[s0 + 0.4, y, e], [s1 + 0.25, y, e], [s1 + 0.25, R, m], [F.at + 0.3, R, m], [F.at + 0.3, R - Math.abs(a - m) * fall, a]], ROOF, [0, 1, k]); }
  // The front has cut corners. In the middle a gable with a top in steps, and strips of white plaster that follow it.
  const steps3 = (u, w, y0, y1, y2, k = 1) => [[u - w, y0], [u + w, y0], [u + w, k > 0 ? y1 : y2], [u, k > 0 ? y1 : y2], [u, k > 0 ? y2 : y1], [u - w, k > 0 ? y2 : y1]], P = [[s0 + 0.3, o0 - 0.05], [F.at, F.across[0]], [F.at, F.across[1]], [s0 + 0.3, o1 + 0.05]], [N, W, S] = [wallOf(H, P[0], P[1]), wallOf(H, P[1], P[2]), wallOf(H, P[2], P[3])], c = W.l / 2, T = F.edge, top = F.top;
  const steps = [[c + 0.95, top], [c + 0.95, top + 0.6], [c + 0.5, top + 0.6], [c + 0.5, top + 1.25]], ring = [[0, LOW], [W.l, LOW], [W.l, T], ...steps, ...steps.slice().reverse().map(([u, y]) => [W.l - u, y]), [0, T]]; W.poly('brick', ring, RED); sheet('brick', ring.map(([u, y]) => W.at(u, y, -0.45)), RED, [1, 0, 0]);
  const edge = ring.slice(2); for (let i = 0; i < edge.length - 1; i++) { const [p, q] = [edge[i], edge[i + 1]], flat = Math.abs(p[1] - q[1]) < 0.01, side = Math.abs(p[0] - q[0]) < 0.01; sheet(side ? 'brick' : 'plain', [W.at(...p, side ? 0 : 0.08), W.at(...q, side ? 0 : 0.08), W.at(...q, -0.5), W.at(...p, -0.5)], side ? RED : flat ? WHITE : ROOF, side ? [0, 0, W.right[2] * (p[0] > c ? 1 : -1)] : [0, 1, 0]); if (flat) W.slab('plain', Math.min(p[0], q[0]), Math.max(p[0], q[0]), p[1] - 0.22, p[1] + 0.02, 0.08, WHITE); }
  for (const V of [N, S]) {
    const [t0, t1] = V === N ? [E + 0.3, T] : [T, E + 0.3]; V.poly('brick', [[0, LOW], [V.l, LOW], [V.l, t1], [0, t0]], RED); sheet('brick', [V.at(0, LOW, -0.4), V.at(V.l, LOW, -0.4), V.at(V.l, t1, -0.4), V.at(0, t0, -0.4)], RED, V.n.map((v) => -v)); sheet('plain', [V.at(0, t0, 0.1), V.at(V.l, t1, 0.1), V.at(V.l, t1, -0.5), V.at(0, t0, -0.5)], ROOF, [0, 1, 0]); V.poly('brick', [[0, t0 - 0.55], [V.l, t1 - 0.55], [V.l, t1 - 0.05], [0, t0 - 0.05]], RED.map((v) => v * 0.9), 0.06); V.slab('brick', 0, V.l, 4.02, 4.14, 0.08, RED.map((v) => v * 0.85));
    for (const k of both) { V.pic('roundglass', V.l / 2 + k * 0.36, 4.3, 0.5, 1.05, [84, 84, 88]); V.poly('plain', steps3(V.l / 2 + k * 0.36, 0.28, 5.45, 5.65, 5.8), WHITE, 0.02); } V.pic('roundglass', V.l / 2, 1.2, 1.1, 2.05);
  }
  W.slab('brick', 0, W.l, 4.02, 4.14, 0.08, RED.map((v) => v * 0.85)); const field = (u0, u1, y0, y1, d = 0.02) => W.poly('plain', [[u0, y0], [u1, y0], [u1, y1], [u0, y1]], WHITE, d), disc = (name, u, y, r, colour, d, half) => W.poly(name, [...Array(half ? 9 : 14)].map((_, i) => { const a = i * Math.PI / (half ? 8 : 7); return [u + Math.cos(a) * r, y + Math.sin(a) * r]; }), colour, d);
  W.pic('roundglass', c, 4.2, 1.05, 2.3); field(c - 0.55, c + 0.55, 6.55, 7.25); W.poly('plain', [[c, 8], [c + 0.17, 8.18], [c, 8.36], [c - 0.17, 8.18]], WHITE, 0.02);
  for (const k of both) {
    const span = (a, b) => (k > 0 ? [c + a, c + b] : [c - b, c - a]); field(...span(0.18, 0.55), 7.25, 7.9); W.pic('roundglass', c + k * 1.35, 4.2, 0.85, 1.75); field(...span(0.9, 1.78), 6, 6.62); field(...span(0.9, 1.16), 6.62, 7.42); field(...span(1.5, 1.78), 6.62, 7.02);
    for (const [u, y] of [[2.42, 6.55], [3.22, 5.95]]) W.poly('plain', steps3(c + k * u, 0.27, 4.2, y, y + 0.22, k), WHITE, 0.02);
    const u = c + k * 2.43; disc('brick', u, 2.55, 0.62, RED.map((v) => v * 1.12), 0.02); disc('plain', u, 2.55, 0.4, WHITE, 0.03); W.poly('brick', [[u - 0.06, 2.15], [u + 0.06, 2.15], [u + 0.06, 2.95], [u - 0.06, 2.95]], RED, 0.04); W.poly('brick', [[u - 0.4, 2.49], [u + 0.4, 2.49], [u + 0.4, 2.61], [u - 0.4, 2.61]], RED, 0.04);
  }
  field(c - 1.25, c + 1.25, 3.2, 3.98); W.poly('brick', [[c - 1.15, 0.1], [c + 1.15, 0.1], [c + 1.15, 2.6], [c - 1.15, 2.6]], RED, 0.03); disc('brick', c, 2.6, 1.15, RED.map((v) => v * 1.1), 0.03, true); disc('plain', c, 2.6, 0.86, WHITE, 0.05, true); W.pic('door', c, 0.15, 1.65, 2.3, [150, 122, 92], 0.05); for (let k = 0; k < 2; k++) W.slab('stone', c - 1.4 - k * 0.15, c + 1.4 + k * 0.15, LOW, 0.15 - k * 0.14, 1 + k * 0.35, [140, 138, 132]);
  { const y = top + 0.15; for (const [a, b] of [[[c, y - 0.42], [c, y + 0.2]], [[c - 0.2, y], [c + 0.2, y]]]) beam('plain', W.at(...a, 0.04), W.at(...b, 0.04), 0.07, 0.07, DARK); }
  // The long sides: round windows, and white fields between them.
  for (const V of [wallOf(H, [s1, o0], [s0, o0]), wallOf(H, [s0, o1], [s1, o1])]) { const n = 7, step = (V.l - 1.6) / n; V.slab('brick', 0, V.l, E - 0.5, E - 0.1, 0.1, RED.map((v) => v * 0.9)); for (let i = 0; i < n; i++) { const u = 0.8 + (i + 0.5) * step; V.pic('roundglass', u, 1.5, 1.05, 2.7); for (const k of both) V.poly('plain', steps3(u + k * step / 4, step / 4 - 0.12, 4.4, 5.25, 5.45, k), WHITE, 0.02); } }
  return close([[s0, o0], [s1, o0], [s1, o1], [s0, o1], ...P.slice(1, 3).reverse()], 'EFS-kyrkan');
}

// ---------------------------------------------------------------- Sjöhusgården: two low wings of timber and white plaster under thatch. s goes east, o south

export function buildLakeFarm(D, has) {
  const H = house(D, has), { sheet, box, beam, bar, close } = H, WHITE = [198, 194, 182], WOOD = [92, 50, 40], STRAW = [128, 114, 90], T = D.wall, over = 0.45;
  // A wing along s or along o: its walls, the timbers in them, gables of upright boards, the thatch and what holds it down.
  const wing = ({ from: [a, b], half, ridge, turn, doors = [], ends }) => {
    const p = (u, v) => (turn ? [v, u] : [u, v]), q = (u, y, v) => { const [s, o] = p(u, v); return [s, y, o]; }, slope = (ridge - T) / half, way = (u, v) => { const [s, o] = p(u, v); return [s, 0, o]; };
    const faces = both.map((k) => [k, k * (turn ? -1 : 1) > 0 ? wallOf(H, p(a, k * half), p(b, k * half)) : wallOf(H, p(b, k * half), p(a, k * half))]);
    for (const [k, W] of faces) {
      const n = Math.round(W.l / 1.75), step = W.l / n; W.poly('plaster', [[0, LOW], [W.l, LOW], [W.l, T - 0.08], [0, T - 0.08]], WHITE); for (const [y0, y1] of [[LOW, 0.22], [T - 0.42, T - 0.24]]) W.slab('plain', 0, W.l, y0, y1, 0.04, y0 < 0 ? [118, 116, 110] : WOOD); W.slab('plain', 0, W.l, 1.02, 1.14, 0.03, WOOD);
      for (let i = 0; i <= n; i++) W.slab('plain', Math.max(0, i * step - 0.08), Math.min(W.l, i * step + 0.08), 0.22, T - 0.24, 0.035, WOOD);
      for (let i = 0; i < n; i++) { const u = (i + 0.5) * step; if (doors.includes(i) && k === (turn ? -1 : 1)) W.pic('boards', u, 0.1, 1.1, 1.85, WOOD.map((v) => v * 1.15), 0.04); else if (i % 2) { W.slab('plain', u - 0.5, u + 0.5, 0.98, 1.9, 0.045, WOOD); W.pic('sash', u, 1.04, 0.85, 0.8, undefined, 0.05); } }
      const e = half + over, y = T - over * slope; sheet('thatch', [q(a - 0.35, y, k * e), q(b + 0.35, y, k * e), q(b + 0.35, ridge, 0), q(a - 0.35, ridge, 0)], STRAW, [...way(0, k).map((v, j) => (j === 1 ? 1 : v))]); sheet('thatch', [q(a - 0.35, y - 0.28, k * e), q(b + 0.35, y - 0.28, k * e), q(b + 0.35, y, k * e), q(a - 0.35, y, k * e)], STRAW.map((v) => v * 0.7), way(0, k)); sheet('boards', [q(a - 0.35, y - 0.28, k * e), q(b + 0.35, y - 0.28, k * e), q(b + 0.35, ridge - 0.3, 0), q(a - 0.35, ridge - 0.3, 0)], [70, 60, 48], way(0, -k).map((v, j) => (j === 1 ? -1 : v)));
    }
    for (const [u, k] of ends.map((k) => [k < 0 ? a : b, k])) {
      const left = (turn ? 1 : -1) * k, W = wallOf(H, p(u, -half * left), p(u, half * left)), c = half; W.poly('plaster', [[0, LOW], [2 * c, LOW], [2 * c, T], [0, T]], WHITE); W.poly('boards', [[0, T - 0.05], [2 * c, T - 0.05], [c, ridge - 0.12]], [138, 66, 50], 0.03); W.slab('plain', 0, 2 * c, T - 0.22, T, 0.06, WOOD); W.slab('plain', 0, 2 * c, LOW, 0.22, 0.04, [118, 116, 110]); W.slab('plain', 0, 2 * c, 1.02, 1.14, 0.03, WOOD); for (let i = 0; i <= 3; i++) W.slab('plain', Math.max(0, i * 2 * c / 3 - 0.09), Math.min(2 * c, i * 2 * c / 3 + 0.09), 0.22, T, 0.035, WOOD);
      for (const [x, z] of [[0.1, 2 * c / 3], [2 * c - 0.1, 4 * c / 3]]) beam('plain', W.at(x, 0.3, 0.03), W.at(z, T - 0.25, 0.03), 0.04, 0.14, WOOD); W.pic('greensash', c, T + 1.05, 0.55, 0.85, [170, 164, 150], 0.04); for (const e of both) W.poly('thatch', [[c + e * (half + over), T - over * slope - 0.28], [c + e * (half + over), T - over * slope], [c, ridge], [c, ridge - 0.34]], STRAW.map((v) => v * 0.75), 0.35);
    }
    for (let u = a + 0.2; u < b; u += 0.62) for (const k of both) beam('plain', q(u + k * 0.05, ridge + 0.22, -k * 0.16), q(u + k * 0.05, ridge - 0.5, k * 0.62), 0.07, 0.07, [112, 100, 82]);      // sticks across the ridge
  };
  for (const w of D.wings) wing(w); const [cs, co, ch] = D.chimney; box('brick', cs - 0.35, cs + 0.35, ch - 1.6, ch, co - 0.35, co + 0.35, [140, 82, 66]);
  // The café: tables with cloths and chairs in the yard between the wings.
  for (const [s, o] of D.tables) { box('plain', s - 0.42, s + 0.42, 0.68, 0.74, o - 0.42, o + 0.42, [190, 184, 170]); for (const k of both) { box('plain', s + k * 0.42 - 0.01, s + k * 0.42 + 0.01, 0.46, 0.7, o - 0.42, o + 0.42, [180, 174, 160]); box('boards', s + k * 0.85 - 0.2, s + k * 0.85 + 0.2, 0.42, 0.46, o - 0.2, o + 0.2, [128, 48, 40]); beam('plain', [s + k * 1.03, 0, o - 0.18], [s + k * 1.03, 0.86, o - 0.18], 0.03, 0.03, [128, 48, 40]); beam('plain', [s + k * 1.03, 0, o + 0.18], [s + k * 1.03, 0.86, o + 0.18], 0.03, 0.03, [128, 48, 40]); box('boards', s + k * 1.03 - 0.02, s + k * 1.03 + 0.02, 0.6, 0.86, o - 0.2, o + 0.2, [128, 48, 40]); } beam('plain', [s, 0, o], [s, 0.68, o], 0.06, 0.06, DARK); }
  for (const [s, o] of D.tables) bar(s - 0.45, o, s + 0.45, o);
  const out = close(D.outline, 'Sjöhusgården'); out.keep = [...D.tables, [-9, 9]].map(([s, o], i) => [...out.spot(s, o), i < D.tables.length ? 1.6 : 3]); return out;
}

// ---------------------------------------------------------------- the folk high school: a group of narrow windows in both gables to the east. The house is built like all others

export function buildSchoolGables(D, has) {
  const H = house(D, has), PALE = [176, 156, 122];
  for (const [s, wide, y, top] of D.gables) { const W = wallOf(H, [s + wide / 2, 0], [s - wide / 2, 0]), c = wide / 2, side = y + (top - y) * 0.42; W.poly('plain', [[0, y], [wide, y], [wide, side], [c, top], [0, side]], PALE, 0.07); for (let i = 0; i < 4; i++) { const w = wide / 4, u = (i + 0.5) * w; W.pic('sash', u, y + 0.1, w - 0.16, (i % 3 ? lerp(side, top, 0.62) : side) - y - 0.15, undefined, 0.08); } }
  const out = H.close([], D.name); return Object.assign(out, { tree: (p) => p, bush: () => true });
}

// ---------------------------------------------------------------- a pool: a hole in the ground with water in it, a rim, lanes, ladders and blocks to start from

export function buildPool(D, has) {
  const H = house(D, has), { out, sheet, box, beam, lid, opening, close } = H, [a, b] = D.half, WATER = [88, 124, 130], TILE = [166, 176, 178], STONE = [168, 164, 154], rim = 0.45, y = -0.22, ring = rect([-a, a], [-b, b]), wide = rect([-a - rim, a + rim], [-b - rim, b + rim]);
  opening(ring); lid('plain', ring, y, WATER); lid('stone', wide, 0.05, STONE, [ring]); H.walls('stone', wide, -0.5, 0.05, STONE); for (const [[p, q], n] of [[[ring[0], ring[1]], [0, 0, 1]], [[ring[1], ring[2]], [-1, 0, 0]], [[ring[2], ring[3]], [0, 0, -1]], [[ring[3], ring[0]], [1, 0, 0]]]) sheet('tile', [[p[0], y - 0.1, p[1]], [q[0], y - 0.1, q[1]], [q[0], 0.05, q[1]], [p[0], 0.05, p[1]]], TILE, n);
  for (let i = 1; i <= (D.lanes ?? 0); i++) { const o = -b + (i - 0.5) * 2 * b / D.lanes; sheet('plain', [[-a + 1, y + 0.01, o - 0.12], [a - 1, y + 0.01, o - 0.12], [a - 1, y + 0.01, o + 0.12], [-a + 1, y + 0.01, o + 0.12]], WATER.map((v) => v * 0.72), [0, 1, 0]); box('plain', a + 0.05, a + 0.5, 0.05, 0.6, o - 0.25, o + 0.25, [176, 174, 166]); }
  if (D.lanes) for (const k of both) for (const s of [-a + 1.5, a - 1.5]) for (const e of both) { const o = k * b; beam('plain', [s + e * 0.25, -0.3, o - k * 0.08], [s + e * 0.25, 0.85, o - k * 0.08], 0.05, 0.05, [170, 174, 176]); beam('plain', [s + e * 0.25, 0.85, o - k * 0.08], [s + e * 0.25, 0.85, o + k * 0.55], 0.05, 0.05, [170, 174, 176]); beam('plain', [s + e * 0.25, 0.85, o + k * 0.55], [s + e * 0.25, 0, o + k * 0.55], 0.05, 0.05, [170, 174, 176]); }
  const made = close(rect([-a - 0.1, a + 0.1], [-b - 0.1, b + 0.1]), D.name); made.keep = []; for (let s = -a; s <= a; s += Math.min(b, 4)) made.keep.push([...out.spot(s, 0), b + 1.5]); return made;
}

// ---------------------------------------------------------------- a shallow pool with a rim of stones that one can step over, dry when nobody fills it

export function buildBasin(D, has) {
  const H = house(D, has), { out, sheet, lid, walls, opening, floor, close } = H, STONE = [126, 134, 146], SETTS = [98, 104, 114], WATER = [58, 70, 72];
  // The rim is known by the line along its middle: half its width to each side of that. The line goes round clockwise as seen from above.
  const side = (d) => D.rim.map((p, i, r) => { const a = r[(i + r.length - 1) % r.length], b = r[(i + 1) % r.length], n = [[p, a], [b, p]].map(([u, v]) => { const l = Math.hypot(u[0] - v[0], u[1] - v[1]); return [(u[1] - v[1]) / l, (v[0] - u[0]) / l]; }), m = [n[0][0] + n[1][0], n[0][1] + n[1][1]], k = 2 * d / (m[0] ** 2 + m[1] ** 2); return out.local([p[0] + m[0] * k, p[1] + m[1] * k]); });
  const outer = side(D.wide / 2), inner = side(-D.wide / 2), at = (ring, y) => ring.map(([s, o]) => [s, y + has.base, o]);
  opening(outer); walls('tile', outer, -0.8, D.high, STONE); lid('tile', outer, D.high, STONE, [inner]);
  inner.forEach((p, i) => { const q = inner[(i + 1) % inner.length]; sheet('tile', [[p[0], 0, p[1]], [q[0], 0, q[1]], [q[0], D.high, q[1]], [p[0], D.high, p[1]]], STONE.map((v) => v * 0.85), [p[1] - q[1], 0, q[0] - p[0]]); });      // these look into the pool
  if (D.water) lid('plain', inner, D.water.deep, WATER); else lid('tile', inner, 0, SETTS);
  floor(at(outer, D.high), 0, [at(inner, D.high)]); floor(at(inner, 0));
  const made = close(outer, null); made.mark = null; made.solid = []; made.keep = D.keep; return made;
}

// ---------------------------------------------------------------- the open-air stage in the park: s goes south, o west. The front is open and looks east

export function buildStage(D, has) {
  const H = house(D, has), { out, sheet, box, floor, bar, close } = H, [a, b, front, back] = D.body, [w, l] = D.roof, F = D.floor, T = 0.22, WHITE = [206, 204, 196], BASE = [128, 116, 102], WOOD = [150, 134, 108], GREY = [122, 126, 124], under = (o) => lerp(D.under[0], D.under[1], o / l), level = has.base;
  box('stone', a, b, LOW, F - 0.1, front, back, BASE); box('plain', a - 0.04, b + 0.04, F - 0.1, F, front - 0.06, back, WHITE); sheet('boards', rect([a + T, b - T], [front, back - T]).map(([s, o]) => [s, F + 0.01, o]), WOOD, [0, 1, 0]);
  const side = (s, k, colour) => sheet('plaster', [[s, F, front], [s, F, back], [s, under(back), back], [s, under(front), front]], colour, [k, 0, 0]);
  side(a, -1, WHITE); side(a + T, 1, GREY); side(b, 1, WHITE); side(b - T, -1, GREY); for (const s of [a, b - T]) sheet('plain', [[s, F, front], [s + T, F, front], [s + T, under(front), front], [s, under(front), front]], WHITE, [0, 0, -1]);
  sheet('plaster', [[a, F, back], [b, F, back], [b, under(back), back], [a, under(back), back]], WHITE, [0, 0, 1]); sheet('panel', [[a + T, F, back - T], [b - T, F, back - T], [b - T, under(back - T), back - T], [a + T, under(back - T), back - T]], GREY, [0, 0, -1]);
  // The roof rises towards the front, with a white edge all round. From below one sees its boards.
  const roof = (h, way, name, colour) => sheet(name, rect([0, w], [0, l]).map(([s, o]) => [s, under(o) + h, o]), colour, [0, way, 0]); roof(0, -1, 'boards', WOOD); roof(D.edge, 1, 'plain', [128, 130, 128]);
  for (const [p, q, n] of [[[0, 0], [w, 0], [0, 0, -1]], [[w, 0], [w, l], [1, 0, 0]], [[w, l], [0, l], [0, 0, 1]], [[0, l], [0, 0], [-1, 0, 0]]]) sheet('plain', [[p[0], under(p[1]), p[1]], [q[0], under(q[1]), q[1]], [q[0], under(q[1]) + D.edge, q[1]], [p[0], under(p[1]) + D.edge, p[1]]], WHITE, n);
  // The low house beside it, and the step in front.
  const [c, d, near, far, top] = D.annex, [u, v] = D.steps; box('plaster', c, d, LOW, top, near, far, WHITE); box('plain', c, d + 0.3, top, top + 0.3, near - 0.3, far + 0.2, WHITE, [128, 130, 128]); box('stone', u, v, LOW, F / 2, front - 0.45, front, BASE);
  const flat = (y, s, o) => floor(rect(s, o).map(([p, q]) => [p, y + level, q])); flat(F, [a, b], [front, back]); flat(F / 2, [u, v], [front - 0.45, front]);
  const wall = (...p) => bar(...p, level - 1, level + 4); wall(a, front, a, back); wall(a, back, b, back); wall(b, back, b, front); wall(b, near, d, near); wall(d, near, d, far); wall(d, far, b, far);
  const made = close(rect([0, d], [-4, l]), null); made.mark = null; made.solid = []; made.keep = [[...out.spot(w / 2, l / 2), 6.5], [...out.spot(w / 2, -2.5), 5]]; return made;
}

// ---------------------------------------------------------------- a painted gable: a sun whose rays fill the wall, two small planets, an airship and five pyramids. o is out from the wall

export function buildMural(D, has) {
  const H = house(D, has), h = D.half, W = wallOf(H, [-h, 0], [h, 0]), S = D.sun, wall = [[-h, D.foot], [h, D.foot], [h, D.wall], [0, D.ridge], [-h, D.wall]], paint = (ring, colour, d) => W.poly('plaster', ring.map(([s, y]) => [s + h, y]), colour, d);
  // Where a ray from the sun meets the edge of the wall, and how far round the edge that is.
  const meet = (deg) => { const a = deg * Math.PI / 180, d = [Math.cos(a), Math.sin(a)]; for (let i = 0; i < wall.length; i++) { const p = wall[i], q = wall[(i + 1) % wall.length], e = [q[0] - p[0], q[1] - p[1]], w = d[0] * e[1] - d[1] * e[0], t = ((p[0] - S[0]) * e[1] - (p[1] - S[1]) * e[0]) / w, u = ((p[0] - S[0]) * d[1] - (p[1] - S[1]) * d[0]) / w; if (t > 0 && u >= 0 && u < 1) return { at: [S[0] + d[0] * t, S[1] + d[1] * t], edge: i + u }; } return null; };
  D.rays.forEach(([from, colour], n) => { const a = meet(from), b = meet(D.rays[(n + 1) % D.rays.length][0]), end = b.edge < a.edge ? b.edge + wall.length : b.edge, ring = [S, a.at]; for (let i = Math.floor(a.edge) + 1; i <= end; i++) ring.push(wall[i % wall.length]); ring.push(b.at); paint(ring, colour, 0.05); });
  const disc = (s, y, r, colour, d, from = 0, to = 360) => paint([...Array(19)].map((_, i) => { const a = (from + (to - from) * i / 18) * Math.PI / 180; return [s + Math.cos(a) * r, y + Math.sin(a) * r]; }), colour, d);
  disc(...S, D.size, [222, 192, 172], 0.06); disc(...S, D.size, [190, 92, 84], 0.07, -125, 55);
  D.orbit.slice(1).forEach((q, i) => { const p = D.orbit[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = [(p[1] - q[1]) / l * 0.05, (q[0] - p[0]) / l * 0.05]; paint([[p[0] - n[0], p[1] - n[1]], [q[0] - n[0], q[1] - n[1]], [q[0] + n[0], q[1] + n[1]], [p[0] + n[0], p[1] + n[1]]], [206, 168, 84], 0.06); }); for (const p of [D.orbit[0], D.orbit.at(-1)]) disc(...p, 0.38, [218, 178, 150], 0.07);
  for (const [s, top, wide] of D.pyramids) { paint([[s - wide, D.foot], [s + wide, D.foot], [s, top]], [176, 116, 74], 0.06); paint([[s + wide * 0.3, D.foot], [s + wide, D.foot], [s, top]], [136, 88, 62], 0.07); }
  { const [s, y] = D.airship, oval = [...Array(16)].map((_, i) => [s + Math.cos(i * Math.PI / 8) * 1.2, y + Math.sin(i * Math.PI / 8) * 0.32]); paint(oval, [196, 196, 188], 0.06); paint([[s - 1.25, y - 0.35], [s - 0.75, y - 0.1], [s - 0.75, y + 0.1], [s - 1.25, y + 0.35]], [172, 172, 168], 0.07); paint([[s - 0.3, y - 0.45], [s + 0.25, y - 0.45], [s + 0.3, y - 0.28], [s - 0.35, y - 0.28]], [150, 150, 148], 0.07); }
  for (const [s, y, w, t] of D.strips) paint([[s - w / 2, y], [s + w / 2, y], [s + w / 2, y + t], [s - w / 2, y + t]], [104, 116, 152], 0.06); for (const [s, y, w, t] of D.windows) W.pic('sash', s + h, y, w, t, undefined, 0.07);
  return Object.assign(H.close([], D.name), { tree: (p) => p, bush: () => true });
}

// ---------------------------------------------------------------- Trollsjögården: window bays of dark red wood and roofs over the doors, on a house that is built like all others

export function buildCareHome(D, has) {
  const H = house(D, has), { box, walls, lid, close } = H, RED = [120, 46, 42], PALE = [188, 184, 174], [wide, deep, top] = D.bay;
  for (const [s, o, x, z] of D.bays) {
    const p = (u, d) => [s - z * u + x * d, o + x * u + z * d], w = wide / 2, ring = [p(-w, -0.1), p(-w, deep), p(w, deep), p(w, -0.1)]; walls('panel', ring, 0.25, top, RED); lid('plain', ring, 0.25, RED, [], -1); const over = [p(-w - 0.2, -0.1), p(-w - 0.2, deep + 0.25), p(w + 0.2, deep + 0.25), p(w + 0.2, -0.1)]; walls('plain', over, top, top + 0.14, RED); lid('plain', over, top + 0.14, RED.map((v) => v * 0.8)); lid('plain', over, top, PALE, [], -1);
    for (const y of D.floors) { const at = (u, d) => { const [a, b] = p(u, d); return [a, y + 0.75, b]; }; for (const k of both) { H.picture('sash', at(k * w / 2, deep), w - 0.16, 1.45, [x, 0, z]); H.picture('sash', at(k * w, deep / 2), deep - 0.2, 1.45, [-z * k, 0, x * k]); } }
  }
  for (const { high, ring, posts } of D.canopies) { walls('plain', ring, high, high + 0.2, RED); lid('plain', ring, high + 0.2, [150, 148, 142]); lid('boards', ring, high, PALE, [], -1); const c = ring.reduce((v, q) => [v[0] + q[0] / ring.length, v[1] + q[1] / ring.length], [0, 0]); for (const n of posts) { const [s, o] = ring[n].map((v, i) => v + (c[i] - v) * 0.1); box('plain', s - 0.05, s + 0.05, LOW, high, o - 0.05, o + 0.05, RED); } }
  for (const [s, o, x, z] of D.doors) H.picture('door', [s, 0, o], 1.7, 2.2, [x, 0, z], undefined, 0.06);
  return Object.assign(close([], null), { mark: null, tree: (p) => p, bush: () => true });
}

// ---------------------------------------------------------------- the pavilion on Föreningstorget: a low hall with its corners cut, a dark roof and a raised part in the middle

export function buildPavilion(D, has) {
  const H = house(D, has), { sheet, walls, lid, close } = H, [a, b] = D.half, [c, d] = D.lantern, E = D.eaves, WOOD = [120, 88, 64], ROOF = [62, 60, 58], PALE = [170, 164, 150], cut = (s, o, k) => [[-s + k, -o], [s - k, -o], [s, -o + k], [s, o - k], [s - k, o], [-s + k, o], [-s, o - k], [-s, -o + k]];
  const low = cut(a, b, D.cut), foot = cut(a - D.over, b - D.over, D.cut - D.over * 0.3), top = cut(c, d, 0.05); walls('boards', foot, LOW, E, WOOD); walls('stone', cut(a - D.over + 0.05, b - D.over + 0.05, D.cut - D.over * 0.3), LOW, 0.4, [138, 132, 124]);
  lid('boards', low, E - 0.12, WOOD, [], -1); walls('plain', low, E - 0.14, E + 0.08, ROOF); H.round('seams', low, E + 0.08, top, D.middle[0], ROOF); walls('panel', top, D.middle[0] - 0.05, D.middle[1], PALE); lid('plain', cut(c + 0.25, d + 0.25, 0.1), D.middle[1], ROOF, [], -1); walls('plain', cut(c + 0.25, d + 0.25, 0.1), D.middle[1], D.middle[1] + 0.14, ROOF);
  { const e = cut(c + 0.25, d + 0.25, 0.1), r = [[0, D.top, -d * 0.5], [0, D.top, d * 0.5]], y = D.middle[1] + 0.14; e.forEach((p, i) => { const q = e[(i + 1) % 8], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], end = (v) => r[v[1] < 0 ? 0 : 1], P = [p[0], y, p[1]], Q = [q[0], y, q[1]]; sheet('seams', end(p) === end(q) ? [P, Q, end(p)] : [P, Q, end(q), end(p)], ROOF, [m[0], 2, m[1]]); }); }
  // Windows all round, a door to the south and one to the north, and a band of glass in the raised part.
  foot.forEach((p, i) => { const q = foot[(i + 1) % 8], W = wallOf(H, q, p), n = Math.max(1, Math.round((W.l - 0.3) / 1.7)), step = W.l / n; for (let k = 0; k < n; k++) { const door = (i === 0 || i === 4) && k === Math.floor(n / 2); W.pic(door ? 'door' : 'sash', (k + 0.5) * step, door ? 0 : 0.95, door ? 1.1 : Math.min(1.35, step - 0.3), door ? 2.15 : 1.4); } });
  top.forEach((p, i) => { const q = top[(i + 1) % 8], W = wallOf(H, q, p); if (W.l < 1) return; const n = Math.round(W.l / 1.1); for (let k = 0; k < n; k++) W.pic('sash', (k + 0.5) * W.l / n, D.middle[0] + 0.12, W.l / n - 0.12, D.middle[1] - D.middle[0] - 0.24); });
  const made = close(foot, null); made.mark = null; made.keep = [[...D.at, b + 1]]; return made;
}
