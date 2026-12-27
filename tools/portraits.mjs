// Houses that everybody in Eslöv knows, made by hand one by one: the church,
// Medborgarhuset, the old water tower and the front of the cinema. The tall ones along the railway are in
// tools/towers.mjs, the sculptures in tools/sculptures.mjs.
//
// data/years/1998-landmarks.json says where they stand, how high they are and how
// anyone knows. Heights here are metres over the ground at the house. Nothing in
// them is copied from a photo: windows, doors and dials are drawn in src/rooms.js.

import * as G from './geo.mjs';
import { stage } from './landmarks.mjs';

const BRICK = [152, 90, 72], VERDIGRIS = [126, 156, 140], GOLD = [186, 142, 62], DARK = [52, 56, 58], GREY = [140, 141, 138];
const both = [-1, 1], lerp = (a, b, u) => a + (b - a) * u;

// What all of them need: walls round an outline, roofs, and what the rest of the town must know about the house.
export function house(D, { shadeOf, base }) {
  const S = stage(D.at, D.along, shadeOf, base), { out, sheet, box } = S, middle = (ring) => ring.reduce((v, p) => [v[0] + p[0] / ring.length, v[1] + p[1] / ring.length], [0, 0]);
  // Walls from one outline to another, or to the same one: corners are [s, o]. They look outwards.
  const round = (name, low, y0, high, y1, colour) => { const way = G.signedArea(low) < 0 ? -1 : 1; low.forEach((p, i) => {
    const k = (i + 1) % low.length, q = low[k], n = [q[1] - p[1], p[0] - q[0]];
    sheet(name, [[p[0], y0, p[1]], [q[0], y0, q[1]], [high[k][0], y1, high[k][1]], [high[i][0], y1, high[i][1]]], colour, [n[0] * way, 1e-3, n[1] * way]);
  }); };
  const walls = (name, ring, y0, y1, colour) => round(name, ring, y0, ring, y1, colour);
  const point = (name, ring, y, [s, top, o], colour) => { const c = middle(ring); ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; sheet(name, [[p[0], y, p[1]], [q[0], y, q[1]], [s, top, o]], colour, [(p[0] + q[0]) / 2 - c[0], 0.01, (p[1] + q[1]) / 2 - c[1]]); }); };
  const lid = (name, ring, y, colour, holes = [], way = 1) => sheet(name, ring.map(([s, o]) => [s, y, o]), colour, [0, way, 0], holes.map((h) => h.map(([s, o]) => [s, y, o])));
  const ringOf = (n, r, s = 0, o = 0, turn = 0) => [...Array(n)].map((_, i) => { const a = (turn + i * 360 / n) * Math.PI / 180; return [s + Math.cos(a) * r, o + Math.sin(a) * r]; });
  const square = (h, s = 0, o = 0) => [[s - h, o - h], [s + h, o - h], [s + h, o + h], [s - h, o + h]];
  const finial = (s, y, o, h) => { box('plain', s - 0.05, s + 0.05, y, y + h, o - 0.05, o + 0.05, GOLD); box('plain', s - 0.2, s + 0.2, y + h * 0.35, y + h * 0.35 + 0.12, o - 0.2, o + 0.2, GOLD); box('plain', s - 0.05, s + 0.05, y + h * 0.68, y + h * 0.68 + 0.1, o - 0.32, o + 0.32, GOLD); };
  // The outline that stops the player, and where no tree and no bush may stand.
  const close = (ring, name) => {
    const solid = ring.map(([s, o]) => out.spot(s, o)), near = (p) => G.pointInRing(p, solid) || solid.some((a, i) => { const b = solid[(i + 1) % solid.length], dx = b[0] - a[0], dz = b[1] - a[1], u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(p[0] - a[0] - dx * u, p[1] - a[1] - dz * u) < 0.8; });
    Object.assign(out, { solid, tree: (p) => (near(p) ? null : p), bush: (p) => !near(p), keep: [], mark: [name, ...D.at] });
    return out;
  };
  return { ...S, round, walls, point, lid, ringOf, square, finial, close };
}

// ---------------------------------------------------------------- the church: s goes east, o south

export function buildChurch(D, has) {
  const { sheet, alongS, alongO, box, picture, walls, round, point, lid, ringOf, square, finial, close } = house(D, has), LOW = -0.8, mid = D.middle, { eaves: E, ridge: R } = D.nave, SLOPE = (R - E) / D.nave.half, N = [0, 0, -1], S = [0, 0, 1], W = [-1, 0, 0];
  const [n0, n1] = D.nave.from, [t0, t1] = D.transept.across, [o0, o1] = D.transept.out, tc = (t0 + t1) / 2, over = 0.35, side = (k, r) => mid + k * r;
  const roof = (ring, towards) => sheet('seams', ring, VERDIGRIS, towards), strip = (ring, towards) => sheet('plain', ring, VERDIGRIS, towards);
  // A gable wall that stands a little over the roof behind it, with a copper edge. `at(u, y, d)` is a spot in it: u along the wall and d out of it.
  const gable = (at, half, top, way, deep = 0.55) => {
    const up = 0.45, shape = [[-half - 0.3, LOW], [half + 0.3, LOW], [half + 0.3, E + up], [0, top + up], [-half - 0.3, E + up]];
    sheet('brick', shape.map(([u, y]) => at(u, y, 0)), BRICK, way); sheet('brick', shape.slice(1).concat([shape[0]]).filter(([, y]) => y > LOW).map(([u, y]) => at(u, y, -deep)), BRICK, way.map((v) => -v));
    for (const k of both) { const a = [k * (half + 0.42), E + up - 0.1], b = [0, top + up + 0.06], u = at(k, 0, 0).map((v, i) => v - at(0, 0, 0)[i]); strip([at(...a, 0.08), at(...b, 0.08), at(...b, -deep - 0.05), at(...a, -deep - 0.05)], [u[0], 0.7, u[2]]); strip([at(...a, 0.05), at(...b, 0.05), at(0, top + up - 0.35, 0.05), at(k * (half + 0.42), E + up - 0.4, 0.05)], way); }
  };
  // A pier against a wall, with a slope of copper on top. It stands at (s, o) and sticks out along `way`.
  const pier = (s, o, way, deep, top, wide = 0.95) => {
    const h = wide / 2, across = way[0] !== 0, spot = (u, d) => (across ? [s + way[0] * d, o + u] : [s + u, o + way[2] * d]), ring = [spot(-h, 0), spot(h, 0), spot(h, deep), spot(-h, deep)], y1 = top + deep * 1.2;
    walls('brick', ring, LOW, top, BRICK); const [a, b, c, d] = ring; for (const [p, q, k] of [[a, d, -1], [b, c, 1]]) sheet('brick', [[p[0], top, p[1]], [q[0], top, q[1]], [p[0], y1, p[1]]], BRICK, across ? [0, 0, k] : [k, 0, 0]);
    const lip = 0.07, e = (u, dd, y) => { const [x, z] = spot(u, dd); return [x, y, z]; }; strip([e(-h - lip, deep + 0.12, top - 0.02), e(h + lip, deep + 0.12, top - 0.02), e(h + lip, 0, y1 + 0.08), e(-h - lip, 0, y1 + 0.08)], [way[0], 1, way[2]]); strip([e(-h - lip, deep + 0.12, top - 0.02), e(h + lip, deep + 0.12, top - 0.02), e(h + lip, deep + 0.12, top - 0.16), e(-h - lip, deep + 0.12, top - 0.16)], way);
  };
  const lancet = (s, y, o, w, h, way) => picture('lancet', [s, y, o], w, h, way);

  // The nave, and the arms of the cross. All ridges are equally high.
  for (const k of both) {
    const way = k < 0 ? N : S, wall = side(k, D.nave.half - 0.35), far = side(k, D.nave.half);
    alongS('brick', wall, n0, t0 + 0.2, LOW, E, BRICK, k); alongS('brick', wall, t1 - 0.2, n1, LOW, E, BRICK, k);
    roof([[n0, E - over * SLOPE, side(k, D.nave.half + over)], [n1, E - over * SLOPE, side(k, D.nave.half + over)], [n1, R, mid], [n0, R, mid]], [0, 1, k]);
    box('brick', n0, t0 + 0.2, E - 0.75, E - 0.25, ...(k < 0 ? [far + 0.1, wall] : [wall, far - 0.1]), BRICK.map((v) => v * 0.9));      // the frieze under the eaves
    strip([[n0, D.belt, wall + k * 0.16], [t0, D.belt, wall + k * 0.16], [t0, D.belt + 0.35, wall], [n0, D.belt + 0.35, wall]], [0, 0.6, k]);
    for (const s of D.nave.windows) lancet(s, D.belt + 0.5, wall, 2, 5.6, way);
    for (const s of D.nave.piers) pier(s, wall, way, 1.1, 7.6);
    for (const s of [-10.4, -6.4, -2.4]) { const o = side(k, 3.6), y = R - 3.6 * SLOPE, f = side(k, 4.7); sheet('plain', [[s - 0.45, y - 0.9, f], [s + 0.45, y - 0.9, f], [s, y + 0.5, f]], DARK, way); for (const j of both) strip([[s + j * 0.6, y - 1.05, f + k * 0.1], [s, y + 0.75, f + k * 0.1], [s, y + 0.75, o]], [j, 0.4, 0]); }      // little dormers

    // One arm: a gable with three windows, five blind arches and the side door.
    const end = k < 0 ? o0 : o1, h = (t1 - t0) / 2, inner = side(k, D.nave.half - 0.35);
    for (const j of both) { const s = tc + j * h, w = [j, 0, 0]; alongO('brick', s, Math.min(inner, end), Math.max(inner, end), LOW, E, BRICK, j); roof([[tc + j * (h + over), E - over * SLOPE, mid], [tc + j * (h + over), E - over * SLOPE, end - k * 0.3], [tc, R, end - k * 0.3], [tc, R, mid]], [j, 1, 0]); pier(s, end - k * 0.75, w, 1.1, 8); pier(s - j * 0.45, end, way, 1.2, 8); }
    gable((u, y, d) => [tc + u, y, end + k * d], h, R, way);
    lancet(tc, 5.0, end, 2.1, 6.4, way); for (const j of both) lancet(tc + j * 2.75, 5.0, end, 1.35, 4.6, way);
    for (let j = -2; j <= 2; j++) picture('blind', [tc + j * 0.72, 12.9, end], 0.56, 1.7, way, BRICK); strip([[tc - 2.1, 12.6, end + k * 0.18], [tc + 2.1, 12.6, end + k * 0.18], [tc + 2.1, 12.9, end], [tc - 2.1, 12.9, end]], [0, 0.6, k]); picture('rose', [tc, 16.2, end], 1.1, 1.1, way);
    const p0 = tc - 1.55, p1 = tc + 1.55, d = end + k * 0.7; for (const [s, j] of [[p0, -1], [p1, 1]]) alongO('brick', s, Math.min(end, d), Math.max(end, d), LOW, 3.5, BRICK, j); sheet('brick', [[p0, LOW, d], [p1, LOW, d], [p1, 3.5, d], [tc, 5.6, d], [p0, 3.5, d]], BRICK, way); for (const j of both) strip([[tc + j * 1.75, 3.3, d + k * 0.1], [tc, 5.75, d + k * 0.1], [tc, 5.75, end], [tc + j * 1.75, 3.3, end]], [j, 0.8, 0]); for (const j of both) strip([[tc + j * 1.75, 3.3, d + k * 0.1], [tc, 5.75, d + k * 0.1], [tc, 5.35, d + k * 0.1], [tc + j * 1.75, 2.95, d + k * 0.1]], way); picture('portal', [tc, 0.15, d], 2.1, 3.7, way);
    for (const j of both) picture('blind', [tc + j * 2.7, 1.3, end], 0.8, 1.9, way, BRICK);
    strip([[t0, D.belt + 0.2, end + k * 0.18], [t1, D.belt + 0.2, end + k * 0.18], [t1, D.belt + 0.6, end], [t0, D.belt + 0.6, end]], [0, 0.6, k]);

    // The low rooms beside the choir, under a roof that falls to two sides.
    const a = D.annex, far2 = side(k, a.half), near = side(k, D.choir.half - 0.2), c0 = Math.min(near, far2), c1 = Math.max(near, far2); alongS('brick', far2, t1, a.to, LOW, a.eaves, BRICK, k); alongO('brick', a.to, c0, c1, LOW, a.eaves, BRICK, 1);
    const [e, f] = [a.eaves - 0.15, far2 + k * 0.3]; roof([[t1, e, f], [a.to + 0.3, e, f], [a.to - 3.4, a.top, near], [t1, a.top, near]], [0, 1, k]); roof([[a.to + 0.3, e, f], [a.to + 0.3, e, near], [a.to - 3.4, a.top, near]], [1, 1, 0]);
    picture('portal', [t1 + 1.7, 0.1, far2], 1.4, 2.7, way); for (const s of [t1 + 3.6, t1 + 5.2]) picture('sash', [s, 1.7, far2], 0.7, 1.6, way);
  }
  gable((u, y, d) => [n1 + d, y, mid + u], D.nave.half - 0.1, R, [1, 0, 0]); box('brick', n1 - 0.6, n1 + 0.5, R - 0.6, R + 1.7, mid - 0.55, mid + 0.55, BRICK);      // the gable over the choir, and its chimney

  // The choir ends in three sides.
  { const { half: h, to, turn, ridge } = D.choir, ring = [[n1 - 0.3, mid - h], [turn, mid - h], [to, mid - 1.85], [to, mid + 1.85], [turn, mid + h], [n1 - 0.3, mid + h]], out = ring.map(([s, o], i) => [s + (i > 1 && i < 4 ? 0.35 : 0), o + Math.sign(o - mid) * (i === 2 || i === 3 ? 0.15 : 0.35)]), top = [turn - 0.7, ridge, mid], y = E - 0.3;
    ring.slice(0, -1).forEach((p, i) => {
      const q = ring[i + 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = [(q[1] - p[1]) / l, 0, (p[0] - q[0]) / l], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; sheet('brick', [[p[0], LOW, p[1]], [q[0], LOW, q[1]], [q[0], E, q[1]], [p[0], E, p[1]]], BRICK, n);
      const [a, b] = [out[i], out[i + 1]]; roof(i === 0 || i === 4 ? [[a[0], y, a[1]], [b[0], y, b[1]], ...(i ? [[n1, ridge, mid], top] : [top, [n1, ridge, mid]])] : [[a[0], y, a[1]], [b[0], y, b[1]], top], [n[0], 1, n[2]]);
      if (i > 0 && i < 4) lancet(m[0], 3.7, m[1], 1.9, 5.9, n); else picture('rose', [turn - 1.5, 8.2, m[1]], 1.4, 1.4, n);
      strip([[p[0] + n[0] * 0.16, D.belt - 0.4, p[1] + n[2] * 0.16], [q[0] + n[0] * 0.16, D.belt - 0.4, q[1] + n[2] * 0.16], [q[0], D.belt - 0.05, q[1]], [p[0], D.belt - 0.05, p[1]]], [n[0], 0.6, n[2]]);
    });
    finial(top[0], ridge, mid, 2.6); }

  // The turret where the ridges cross.
  { const t = D.turret, q = square(t.half, tc, mid); walls('brick', square(t.half * 0.8, tc, mid), R - 1.5, t.wall - 2.6, BRICK); walls('seams', q, t.wall - 2.6, t.wall, VERDIGRIS.map((v) => v * 0.72)); lid('plain', q, t.wall - 2.6, VERDIGRIS, [], -1); for (const [way, s, o] of [[N, tc, mid - t.half], [S, tc, mid + t.half], [W, tc - t.half, mid], [[1, 0, 0], tc + t.half, mid]]) picture('louvre', [s, t.wall - 2.1, o], 0.8, 1.5, way); const e = square(t.half * 1.25, tc, mid); lid('plain', e, t.wall, VERDIGRIS, [], -1); point('seams', e, t.wall, [tc, t.top, mid], VERDIGRIS); finial(tc, t.top - 0.3, mid, 2.7); }

  // The tower. Piers at the corners step in on the way up.
  const T = D.tower, c = T.at, h = T.half - 0.55; walls('brick', square(h, c, mid), LOW, T.wall, BRICK);
  for (const i of both) for (const k of both) for (const [reach, y0, y1] of [[T.foot, LOW, 13], [T.half, 13, 26.2]]) {
    const inner = h - 0.75, ring = (r) => [[inner, inner], [r, inner], [r, r], [inner, r]].map(([a, b]) => [c + i * a, mid + k * b]); walls('brick', ring(reach), y0, y1, BRICK);
    const less = reach === T.foot ? T.half : h; round('plain', ring(reach + 0.08), y1, ring(less), y1 + (reach - less) * 1.7, VERDIGRIS);
  }
  walls('brick', square(T.half + 0.05, c, mid), T.wall - 0.9, T.wall, BRICK.map((v) => v * 0.92)); lid('brick', square(T.half + 0.05, c, mid), T.wall - 0.9, BRICK.map((v) => v * 0.7), [], -1); walls('plain', square(T.half + 0.22, c, mid), T.wall - 0.05, T.wall + 0.14, VERDIGRIS); lid('plain', square(T.half + 0.22, c, mid), T.wall - 0.05, VERDIGRIS, [], -1); lid('plain', square(T.half + 0.22, c, mid), T.wall + 0.14, VERDIGRIS);
  for (const [way, at] of [[N, (u, d) => [c + u, mid - d]], [S, (u, d) => [c + u, mid + d]], [W, (u, d) => [c - d, mid + u]], [[1, 0, 0], (u, d) => [c + d, mid + u]]]) {
    const on = (u, y, d) => { const [s, o] = at(u, d); return [s, y, o]; }, belt = (y, r) => strip([on(-r, y, r + 0.3), on(r, y, r + 0.3), on(r, y + 0.9, r), on(-r, y + 0.9, r)], [way[0], 0.6, way[2]]);
    belt(16.2, h); belt(12.6, h); for (const j of both) { picture('louvre', on(j * 1.12, 17.2, h), 1.5, 8.2, way); picture('blind', on(j * 1.05, 14, h), 0.75, 1.6, way, BRICK); }
    // The clock sits in a steep gable at the foot of the spire.
    const g = T.gable, y = T.wall + 0.14, f = T.half + 0.02; sheet('brick', [on(-g.half, y, f), on(g.half, y, f), on(0, g.top, f)], BRICK, way); for (const j of both) strip([on(j * (g.half + 0.15), y, f + 0.12), on(0, g.top + 0.3, f + 0.12), on(0, g.top + 0.3, 0.6), on(j * (g.half + 0.15), y, 0.6)], on(j, 0.4, 0).map((v, i) => v - on(0, 0, 0)[i])); picture('dial', on(0, y + 0.75, f), 1.8, 1.8, way);
  }
  const A = T.spire, y0 = T.wall + 0.14; for (const i of both) for (const k of both) { const e = T.half + 0.2, b = T.gable.half + 0.1; point('seams', [[c + i * b, mid + k * b], [c + i * e, mid + k * b], [c + i * e, mid + k * e], [c + i * b, mid + k * e]], y0, [c + i * T.pinnacle.at, T.pinnacle.top, mid + k * T.pinnacle.at], VERDIGRIS); finial(c + i * T.pinnacle.at, T.pinnacle.top - 0.4, mid + k * T.pinnacle.at, 2.2); }
  point('seams', ringOf(8, A.half / Math.cos(Math.PI / 8), c, mid, 22.5), y0, [c, A.top, mid], VERDIGRIS); finial(c, A.top - 0.6, mid, D.top - A.top + 0.6);

  // To the west the great door under its own gable, the rose window over it, and a turret with stairs on either side.
  { const w = c - T.foot + 0.55, g = [[-2.1, LOW], [2.1, LOW], [2.1, 5.2], [0, 9.2], [-2.1, 5.2]]; sheet('brick', g.map(([u, y]) => [w - 0.75, y, mid + u]), BRICK, W); for (const k of both) { alongS('brick', mid + k * 2.1, w - 0.75, c - h, LOW, 5.2, BRICK, k); strip([[w - 0.9, 4.95, mid + k * 2.3], [w - 0.9, 9.4, mid], [c - h, 9.4, mid], [c - h, 4.95, mid + k * 2.3]], [0, 0.6, k]); }
    for (const k of both) strip([[w - 0.9, 4.95, mid + k * 2.3], [w - 0.9, 9.4, mid], [w - 0.9, 8.9, mid], [w - 0.9, 4.45, mid + k * 2.3]], W);
    picture('portal', [w - 0.75, 0.15, mid], 3, 5.4, W); picture('rose', [c - h, 10, mid], 2, 2, W);
    for (const k of both) { lancet(c, 4.6, mid + k * h, 1, 3.2, k < 0 ? N : S); const ring = ringOf(8, 2, n0 - 1.4, side(k, 4.7), 22.5); walls('brick', ring, LOW, 7.2, BRICK); const e = ringOf(8, 2.25, n0 - 1.4, side(k, 4.7), 22.5); lid('plain', e, 7.2, VERDIGRIS, [], -1); point('seams', e, 7.2, [n0 - 1.4, 10.2, side(k, 4.7)], VERDIGRIS); } }

  const f = T.foot, a = D.annex.half, q = D.choir; return close([[c - f - 0.4, mid - f], [n0, mid - 6.8], [t0 - 0.2, mid - 7], [t0 - 1.1, o0 - 0.3], [t0, o0 - 1.2], [t1, o0 - 1.2], [t1 + 1.1, o0 - 0.3], [t1 + 0.5, mid - a], [D.annex.to, mid - a], [D.annex.to, mid - q.half - 0.3], [q.to, mid - 1.9], [q.to, mid + 1.9], [D.annex.to, mid + q.half + 0.3], [D.annex.to, mid + a], [t1 + 0.5, mid + a], [t1 + 1.1, o1 + 0.3], [t1, o1 + 1.2], [t0, o1 + 1.2], [t0 - 1.1, o1 + 0.3], [t0 - 0.2, mid + 7], [n0, mid + 6.8], [c - f - 0.4, mid + f]], 'Eslövs kyrka');
}

// ---------------------------------------------------------------- Medborgarhuset: s goes south, o west

export function buildCivicHall(D, has) {
  const { out, sheet, alongS, alongO, box, picture, lid, walls, globe, close } = house(D, has), LOW = -0.8, WALL = [172, 170, 162], ROOF = [158, 162, 162], PALE = [186, 190, 188], GRAVEL = [112, 104, 92], STONE = [182, 178, 168], GLASS = [54, 60, 62], N = [0, 0, -1], north = [-1, 0, 0], south = [1, 0, 0], west = [0, 0, 1], H = D.hall, [h0, h1] = H.from;
  let n = 0; const pane = (s, y, o, w, h, way) => picture(G.hash01(n++ * 6151 + 29, 7) < 0.07 ? 'sashlit' : 'sash', [s, y, o], w, h, way);

  // The hall is a horn that lies down: round, and both lower and narrower towards the south. `rib(s)` is its outline at s.
  const rib = (s, more = 0) => { const u = (s - h0) / (h1 - h0), a = lerp(...H.east, u), b = lerp(...H.west, u), foot = lerp(...H.spring, u), top = lerp(...H.crest, u) + more, c = (a + b) / 2, r = (b - a) / 2 + more; return { a, b, c, r, foot, top, y: (o) => foot + (top - foot) * Math.sqrt(Math.max(0, 1 - ((o - c) / r) ** 2)) }; };
  const STEPS = 18, curve = (s, more) => { const q = rib(s, more); return [[s, LOW, q.c - q.r], ...[...Array(STEPS + 1)].map((_, i) => { const a = Math.PI * i / STEPS; return [s, q.foot + (q.top - q.foot) * Math.sin(a), q.c - q.r * Math.cos(a)]; }), [s, LOW, q.c + q.r]]; };
  const shell = (s0, s1, more, colour) => { const p = curve(s0, more), q = curve(s1, more), c = rib((s0 + s1) / 2); for (let i = 0; i < p.length - 1; i++) sheet('seams', [p[i], p[i + 1], q[i + 1], q[i]], colour, [0, (p[i][1] + p[i + 1][1]) / 2 - c.foot + 0.01, (p[i][2] + p[i + 1][2]) / 2 - c.c]); };
  shell(h0, h1, 0, ROOF); for (const [a, b] of H.bands) shell(a, b, 0.1, PALE);
  for (const [s, way, bars] of [[h0, north, 19], [h1, south, 9]]) {
    const q = rib(s), k = way[0]; sheet('plaster', curve(s, 0), WALL, way);
    const wide = 2 * q.r / (bars + 0.6), half = (bars - 1) / 2;
    for (let i = 0; i < bars; i++) {                         // tall panes side by side, cut off by the curve
      const o = q.c + (i - half) * wide, a = o - wide * 0.37, b = o + wide * 0.37, [ya, yb] = [a, b].map((v) => q.y(v) - 0.42), outer = Math.abs(i - half) > half - 3, low = outer ? q.foot - 0.75 : lerp(q.foot, q.top, 0.18), off = s + k * 0.03;
      if (Math.min(ya, yb) > low + 0.35) sheet('plain', [[off, low, a], [off, low, b], [off, yb, b], [off, ya, a]], GLASS, way); if (outer && k < 0) { sheet('plain', [[off, 0.05, a], [off, 0.05, b], [off, low - 0.3, b], [off, low - 0.3, a]], GLASS, way); alongO('plain', off + k * 0.02, a, b, 2.3, 2.4, DARK, k); }
      if (Math.min(ya, yb) > low + 1.8) alongO('plain', off + k * 0.02, a, b, low + 1.1, low + 1.2, DARK, k);
    }
    if (k > 0) picture('door', [s, 0.05, q.c], 1.8, 2.3, way);
  }
  { const q = rib(h0); picture('crest', [h0, 2.1, q.c + 1.6], 1.5, 2.2, north, STONE); }
  for (const s of H.doors) { const o = rib(s).a; box('stone', s - 1.7, s + 1.7, LOW, 3.5, o - 0.25, o + 1.6, STONE); picture('sash', [s - 0.6, 0.1, o - 0.25], 1.1, 2.9, N); picture('sash', [s + 0.6, 0.1, o - 0.25], 1.1, 2.9, N); }

  // The low part: a flat roof with a band of windows between white pillars, and an oval yard in the middle.
  const L = D.low, [l0] = L.from, [w0, w1] = [rib(h0).b - 0.2, L.west], B = D.block, [b0, b1] = B.from, [e0, e1] = B.across, top = L.wall, deck = top - 0.3, Y = L.yard, oval = [...Array(20)].map((_, i) => { const a = i * Math.PI / 10; return [Y.at[0] + Math.cos(a) * Y.half[0], Y.at[1] + Math.sin(a) * Y.half[1]]; });
  lid('asphalt', [[l0, w0], [l0, w1], [b0, w1], [b0, e0], [b1, e0], [b1, rib(b1).b - 0.4]], deck, GRAVEL, [oval]); oval.forEach((p, i) => { const q = oval[(i + 1) % oval.length], way = [Y.at[0] - p[0], 0, Y.at[1] - p[1]]; sheet('plain', [[p[0], 0, p[1]], [q[0], 0, q[1]], [q[0], 3, q[1]], [p[0], 3, p[1]]], GLASS, way); sheet('plaster', [[p[0], 3, p[1]], [q[0], 3, q[1]], [q[0], top, q[1]], [p[0], top, p[1]]], WALL, way); sheet('plaster', [[p[0], deck, p[1]], [q[0], deck, q[1]], [q[0], top, q[1]], [p[0], top, p[1]]], WALL, way.map((v) => -v)); });
  const band = (from, to, wall) => { const l = to - from, count = Math.max(1, Math.round(l / 1.08)), w = l / count; for (let i = 0; i < count; i++) wall(from + (i + 0.5) * w, w * 0.72); };
  alongO('plaster', l0, w0, w1, LOW, top, WALL, -1); alongS('plaster', w1, l0, b0, LOW, top, WALL, 1); alongO('plaster', b1 - 0.3, rib(b1).b - 0.4, e0, LOW, top - 0.5, WALL, 1); alongO('plaster', l0 + 0.25, w0, w1, deck, top, WALL, 1); alongS('plaster', w1 - 0.25, l0, b0, deck, top, WALL, -1);
  const [i0, i1] = L.entrance; box('stone', l0 - 1.5, l0 + 0.1, 2.95, 3.15, i0 - 0.3, i1 + 0.3, STONE); alongO('plain', l0 - 0.03, i0, i1, 0.02, 2.95, DARK, -1); for (const o of [i0 + 0.9, i0 + 2.1, i0 + 3.3]) picture('sash', [l0 - 0.05, 0.05, o], 1.1, 2.7, north);
  band(i1 + 0.4, w1 - 0.3, (o, w) => pane(l0, 0.5, o, w, 2.35, north)); band(l0 + 0.4, b0 - 0.3, (s, w) => pane(s, 0.5, w1, w, 2.35, west));
  picture('medborgarhuset', [l0, 3.32, i1 + 2.4], 3.8, 0.8, north); { const [s0, s1, o0, o1] = L.hut; box('panel', s0, s1, deck, L.hutTop, o0, o1, GREY); }
  for (const [s, o] of [[-22, 3], [-9.5, 3], [-9.5, 10.5], [-3, 12], [3.5, 11.5], [9, 9], [10, 3], [10, -3], [4, -1.5], [-9, -1], [11, 15], [2, 16.5], [-8, 16.5]]) globe(s, deck, o, 0.55);

  // The block with the offices: four storeys, white, under a roof that falls to the south.
  const [y0, y1] = B.wall, block = [[b0, e0], [b1, e0], [b1, e1], [b0, e1]], row = (k) => B.sills[k];
  alongO('plaster', b0, e0, e1, LOW, y0, WALL, -1); alongO('plaster', b1, e0, e1, LOW, y1, WALL, 1); for (const [o, k] of [[e0, -1], [e1, 1]]) sheet('plaster', [[b0, LOW, o], [b1, LOW, o], [b1, y1, o], [b0, y0, o]], WALL, [0, 0, k]);
  sheet('seams', [[b0 - 0.15, y0 + 0.05, e0 - 0.15], [b1 + 0.15, y1 + 0.05, e0 - 0.15], [b1 + 0.15, y1 + 0.05, e1 + 0.15], [b0 - 0.15, y0 + 0.05, e1 + 0.15]], PALE, [0, 1, 0]); walls('plain', [[b0 - 0.15, e0 - 0.15], [b1 + 0.15, e0 - 0.15], [b1 + 0.15, e1 + 0.15], [b0 - 0.15, e1 + 0.15]], y1 - 0.15, y1 + 0.05, DARK); for (const o of [2.5, 14]) box('panel', b0 + 1, b0 + 5, y0 - 0.9, y0 + 0.5, o, o + 1.7, GREY);
  for (let k = 0; k < 4; k++) {
    for (const from of B.groups) for (let i = 0; i < 8; i++) { const o = from + i * 0.95; if (k) pane(b0, row(k), o, 0.66, 1.5, north); pane(b1, row(k), o, 0.66, 1.5, south); }
    for (let i = 0; i < 4; i++) { const s = b1 - 1.6 - i * 0.95; pane(s, row(k), e0, 0.66, 1.5, N); pane(s, row(k), e1, 0.66, 1.5, west); }
  }
  picture('door', [b0 + 2.4, 0.05, e1], 1.8, 2.3, west); picture('sash', [b0, deck, 0.4], 0.8, 2, north);
  for (let i = 0; i < 4; i++) { const o = i1 + 1 + i * 3.6, s = l0 - 7; box('plain', s - 0.05, s + 0.05, 0, 9, o - 0.05, o + 0.05, [206, 204, 196]); }      // flagpoles
  out.doors = [[l0, (i0 + i1) / 2]]; out.block = block;
  return close([[h0, rib(h0).a], [h0, w0], [l0, w0], [l0, w1], [b1, w1], [b1, rib(h1).b], [h1, rib(h1).b], [h1, rib(h1).a]], 'Medborgarhuset');
}

// ---------------------------------------------------------------- the old water tower

export function buildOldTower(D, has) {
  const { sheet, walls, round, point, lid, ringOf, picture, box, close } = house(D, has), CONCRETE = [140, 137, 128], SHADE = CONCRETE.map((v) => v * 0.88), GREEN = [112, 142, 122], T = D.tank, rad = Math.PI / 180;
  const corner = (i, r, off = 0) => { const a = (D.turn + i * 60) * rad; return [Math.cos(a) * r - Math.sin(a) * off, Math.sin(a) * r + Math.cos(a) * off]; }, H = D.shaft.top, inner = D.shaft.wall;
  // Six pillars that spread towards the ground, and thin walls between them.
  const reach = D.pillars, w = 0.36; for (let i = 0; i < 6; i++) {
    for (let j = 0; j < reach.length - 1; j++) { const [[ya, ra], [yb, rb]] = [reach[j], reach[j + 1]], at = (r) => [corner(i, inner - 0.3, -w), corner(i, r, -w), corner(i, r, w), corner(i, inner - 0.3, w)]; round('concrete', at(ra), ya, at(rb), yb, CONCRETE); }
    const p = corner(i, inner), q = corner(i + 1, inner), way = [p[0] + q[0], 0, p[1] + q[1]], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], l = Math.hypot(way[0], way[2]), n = [way[0] / l, 0, way[2] / l]; sheet('concrete', [[p[0], -0.8, p[1]], [q[0], -0.8, q[1]], [q[0], H, q[1]], [p[0], H, p[1]]], SHADE, way);
    if (i % 2 === 0) { for (const u of [-0.75, 0, 0.75]) picture('sash', [m[0] - n[2] * u, 4.4, m[1] + n[0] * u], 0.55, 1.5, n); for (const y of [12.4, 20.4]) for (const u of [-0.32, 0.32]) picture('sash', [m[0] - n[2] * u, y, m[1] + n[0] * u], 0.5, 1.3, n); }
    for (const y of [8.2, 16.4]) { const a = corner(i, inner + 0.12), b = corner(i + 1, inner + 0.12); sheet('concrete', [[a[0], y, a[1]], [b[0], y, b[1]], [b[0], y + 0.3, b[1]], [a[0], y + 0.3, a[1]]], CONCRETE, way); sheet('concrete', [[a[0], y + 0.3, a[1]], [b[0], y + 0.3, b[1]], [q[0], y + 0.3, q[1]], [p[0], y + 0.3, p[1]]], CONCRETE, [0, 1, 0]); }
  }
  picture('steeldoor', (() => { const a = (D.turn + 90) * rad, r = inner * Math.cos(30 * rad); return [Math.cos(a) * r, 0, Math.sin(a) * r]; })(), 1.2, 2.2, [Math.cos((D.turn + 90) * rad), 0, Math.sin((D.turn + 90) * rad)]);
  // The tank is round and wider than the shaft, and the roof reaches out over it.
  const ring = (r) => ringOf(18, r); round('concrete', ring(inner), T.from - 2.6, ring(T.half), T.from, CONCRETE); walls('concrete', ring(T.half), T.from, T.to, CONCRETE); walls('concrete', ring(T.half + 0.1), T.from - 0.05, T.from + 0.35, SHADE); walls('concrete', ring(T.half + 0.1), T.to - 2.1, T.to - 1.85, SHADE);
  for (let i = 0; i < 6; i++) for (const d of [-6, 6]) { const a = (D.turn + 30 + i * 60 + d) * rad, n = [Math.cos(a), 0, Math.sin(a)], r = T.half * Math.cos(10 * rad) + 0.06; picture('sash', [n[0] * r, T.to - 1.4, n[2] * r], 0.6, 0.85, n); }
  const eave = ring(D.roof.half); lid('boards', eave, D.roof.eave, SHADE.map((v) => v * 0.7), [], -1); walls('plain', eave, D.roof.eave, D.roof.eave + 0.15, GREEN); point('seams', eave, D.roof.eave + 0.15, [0, D.roof.top, 0], GREEN); box('plain', -0.12, 0.12, D.roof.top - 0.2, D.roof.top + 0.5, -0.12, 0.12, GREEN);
  return close(ringOf(6, reach[0][1] + 0.1, 0, 0, D.turn), 'Gamla vattentornet');
}

// ---------------------------------------------------------------- the cinema: only its front is made here, the house behind it is like all others. s goes south along the street, o into the house

export function buildCinema(D, has) {
  const { out, sheet, tri, alongS, alongO, beam, picture, lid, globe, close } = house(D, has), STREET = [0, 0, -1], LOW = -0.6, STONE = [176, 140, 118], GREEN = [42, 56, 50], TIN = [168, 171, 176], look = (name) => { const n = out.faces.length; picture(name, [0, 0, 0], 1, 1, STREET); const id = out.faces[n].look; out.faces.length = n; return id; };
  const { from: [r0, r1], deep, wing: w, corner } = D.recess, [e0, e1] = D.wing.to, TOP = D.wing.wall, C = D.canopy, [b0, b1] = C.band, F = D.front, [bs, bo, bend] = F.bay, roofAt = (o) => F.eaves + F.slope * o;
  // The corner one goes into: a bare wall of brick to the right, the doors, and the upper floor over it.
  alongO('brick', r0 + 0.03, 0, deep, LOW, TOP, BRICK, 1); alongO('stone', r0 + 0.05, 0, deep, LOW, 0.7, STONE, 1); picture('cinemadoors', [(r0 + r1) / 2, 0, deep], r1 - r0, 3.25, STREET, undefined, 0.06);
  alongS('brick', w, r0, corner, b0 - 0.05, TOP, BRICK, -1); lid('asphalt', [[r0, w], [corner, w], [corner, deep], [r0, deep]], TOP, [86, 86, 88]);
  // The canopy: a band of sheet metal that swells out over the pavement, and a roof of flat pieces from it up to the wall.
  const N = 9, rim = (t, more = 0) => [lerp(C.from[0], C.to[0], t), lerp(C.from[1], C.to[1], t) - (C.out + more) * Math.sin(Math.PI * t) ** 0.8], edge = [...Array(N + 1)].map((_, i) => rim(i / N)), neon = look('neon'), [n0, n1] = [1, 8];
  lid('panel', [...edge, [corner, w], [r1, deep], [r0, deep]], b0, [70, 66, 62], [], -1);
  for (let i = 0; i < N; i++) {
    const [p, q] = [edge[i], edge[i + 1]], n = [q[1] - p[1], 0.01, p[0] - q[0]], shine = TIN.map((v) => v * (0.97 + ((i * 7) % 5) * 0.015)), put = ([s, o], y) => [s, y, o], [u, v] = [rim(i / N, 0.09), rim((i + 1) / N, 0.09)], up = (t) => [lerp(r0 + 0.05, corner - 0.05, t), C.top, w - 0.02];
    sheet('plain', [put(p, b0), put(q, b0), put(q, b1), put(p, b1)], shine, n); sheet('plain', [put(u, b1 - 0.03), put(v, b1 - 0.03), put(v, b1 + 0.14), put(u, b1 + 0.14)], TIN.map((c) => c * 1.12), n); sheet('plain', [put(p, b1 - 0.03), put(q, b1 - 0.03), put(v, b1 - 0.03), put(u, b1 - 0.03)], shine, [0, -1, 0]);
    sheet('plain', [put(u, b1 + 0.14), put(v, b1 + 0.14), up((i + 1) / N), up(i / N)], shine.map((c) => c * 1.06), [n[0], 2, n[2]]);
    if (i >= n0 && i < n1) {                                 // the neon follows the bend. Whoever reads it has the south to the left: BIO is the upper half of its picture, GRAFEN the lower
      const l = Math.hypot(n[0], n[2]), off = ([s, o], y) => [s + n[0] / l * 0.07, y, o + n[2] / l * 0.07], [from, to, v0, v1] = i < 6 ? [n0, 6, 0, 0.5] : [6, n1, 0.5, 1], a = 1 - (i - from) / (to - from), b = 1 - (i + 1 - from) / (to - from), [y0, y1] = [b0 + 0.12, b1 - 0.1], c = [128, 128, 128], way = [n[0] / l, 0, n[2] / l];
      tri(neon, [off(q, y0), off(p, y0), off(p, y1)], [[b, v0], [a, v0], [a, v1]], c, way, 60); tri(neon, [off(q, y0), off(p, y1), off(q, y1)], [[b, v0], [a, v1], [b, v1]], c, way, 60);
    }
  }
  // The low front to the left, with cases for posters, and its roof of tiles that rises to the wing behind it.
  const front = [[bs, deep], [bs, bo], [bend, 0.05], [F.to, 0.05]]; for (let i = 0; i < 3; i++) {
    const [p, q] = [front[i], front[i + 1]], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = [(q[1] - p[1]) / l, 0, (p[0] - q[0]) / l], wall = (y0, y1, name, c, d = 0) => sheet(name, [[p[0] + n[0] * d, y0, p[1] + n[2] * d], [q[0] + n[0] * d, y0, q[1] + n[2] * d], [q[0] + n[0] * d, y1, q[1] + n[2] * d], [p[0] + n[0] * d, y1, p[1] + n[2] * d]], c, n);
    wall(LOW, F.eaves, i < 2 ? 'plain' : 'stone', i < 2 ? GREEN : STONE); wall(LOW, 0.6, 'stone', STONE, 0.04); const count = i === 0 ? 0 : i === 1 ? 1 : 4;
    for (let k = 0; k < count; k++) { const u = (k + 0.5) / count; picture(i === 1 || k < 2 ? 'showcase' : 'sash', [lerp(p[0], q[0], u), 0.65, lerp(p[1], q[1], u)], l / count - (i === 1 ? 0.14 : 0.45), 1.95, n, k ? [116, 128, 138] : undefined, 0.05); }
  }
  const R = [[bs - 0.25, -0.3], [F.to + 0.25, -0.3], [F.to + 0.25, F.deep], [e0, F.deep], [e0, e1], [corner, w], [bs - 0.25, w]]; sheet('rooftile', R.map(([s, o]) => [s, roofAt(o), o]), [138, 80, 62], [0, 1, -0.5]); sheet('boards', R.map(([s, o]) => [s, roofAt(o) - 0.12, o]), [74, 62, 54], [0, -1, 0.5]); alongS('plain', -0.3, bs - 0.25, F.to + 0.25, roofAt(-0.3) - 0.14, roofAt(-0.3) + 0.02, GREEN, -1);
  for (const [s, k] of [[bs - 0.25, -1], [F.to + 0.25, 1]]) { const o = k < 0 ? w : F.deep; sheet('plain', [[s, roofAt(-0.3) - 0.14, -0.3], [s, roofAt(o) - 0.14, o], [s, roofAt(o) + 0.02, o], [s, roofAt(-0.3) + 0.02, -0.3]], GREEN, [k, 0, 0]); }
  sheet('brick', [[F.to, LOW, 0.05], [F.to, LOW, F.deep], [F.to, roofAt(F.deep), F.deep], [F.to, roofAt(0.05), 0.05]], BRICK, [1, 0, 0]); alongS('brick', F.deep, e0, F.to, LOW, roofAt(F.deep), BRICK, 1);
  // The wing slants back from the street, with narrow windows under an awning, and a terrace with a railing on top.
  const l = Math.hypot(e0 - corner, e1 - w), d = [(e0 - corner) / l, (e1 - w) / l], n = [d[1], 0, -d[0]], on = (u, y, off = 0) => [corner + d[0] * u + n[0] * off, y, w + d[1] * u + n[2] * off];
  for (const u of [1.1, 2.6, 4.1]) picture('sash', on(u, 5.75), 0.85, 1.85, n, [104, 108, 104]); for (const way of [1, -1]) sheet('plain', [on(0.4, 7.85, 0.05), on(4.8, 7.85, 0.05), on(4.8, 7.45, 0.75), on(0.4, 7.45, 0.75)], [62, 76, 98], [n[0], way, n[2]]);
  const rail = [[r0 + 0.1, TOP, w + 0.1], [corner, TOP, w + 0.1], on(l, TOP, -0.1)]; for (let i = 0; i < 2; i++) { const [a, b] = [rail[i], rail[i + 1]], m = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.9)); for (const h of [0.35, 0.65, 0.95]) beam('plain', [a[0], a[1] + h, a[2]], [b[0], b[1] + h, b[2]], 0.04, 0.04, DARK); for (let k = 0; k <= m; k++) { const s = lerp(a[0], b[0], k / m), o = lerp(a[2], b[2], k / m); beam('plain', [s, TOP, o], [s, TOP + 0.97, o], 0.05, 0.05, DARK); } }
  globe(corner, TOP + 1.25, w + 0.15, 0.17); close(front, 'Bio Grafen'); out.lights = [[out.spot(2, 1), b0 - 0.1, D.along]]; return out;
}
