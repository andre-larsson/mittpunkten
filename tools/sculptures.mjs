// The sculptures and fountains that stood on the squares in 1998. Leda follows a photo loosely. Snäckfågeln, Vattenlek
// and Äventyret are measured in one photo each, so that their backs are guesses, and Granitblomman in two.
// data/years/1998-landmarks.json says what their places and their shapes rest on.

import { house } from './portraits.mjs';

const BRONZE = [92, 122, 106], DEEP = [58, 76, 68], PINK = [158, 126, 116], WATER = [50, 60, 60], BROWN = [152, 118, 100], IRON = [62, 72, 66], CONCRETE = [178, 176, 166], MARBLE = [198, 188, 162], OCHRE = [172, 142, 88];

// Granitblomman, from the foot to the crown: rings of [s, height over the block, o], s to the east and o to the south. Each ring
// begins in the north and goes round by the west: spine, shoulder, rim, four in the hollow, the south-west edge, the south
// side, the south-east edge and three in the east. Measured from two directions in photos, good to about 5 cm; the east side is a guess.
const BLOCK = 0.8, PALE = [186, 182, 170], ROUGH = [160, 154, 142], FLOWER = [
  [[-0.02, 0, -0.24], [-0.15, 0, -0.2], [-0.21, 0, -0.1], [-0.225, 0, -0.03], [-0.23, 0, 0.03], [-0.23, 0, 0.09], [-0.23, 0, 0.15], [-0.226, 0, 0.21], [0, 0, 0.215], [0.238, 0, 0.185], [0.24, 0, 0.05], [0.22, 0, -0.1], [0.13, 0, -0.21]],
  [[-0.02, 0.25, -0.33], [-0.18, 0.25, -0.26], [-0.26, 0.25, -0.14], [-0.28, 0.25, -0.05], [-0.285, 0.25, 0.03], [-0.285, 0.25, 0.1], [-0.28, 0.25, 0.17], [-0.275, 0.25, 0.24], [0, 0.25, 0.26], [0.285, 0.25, 0.25], [0.3, 0.25, 0.08], [0.28, 0.25, -0.13], [0.16, 0.25, -0.28]],
  [[-0.02, 0.47, -0.39], [-0.18, 0.47, -0.32], [-0.25, 0.49, -0.21], [-0.29, 0.43, -0.12], [-0.31, 0.4, -0.02], [-0.32, 0.4, 0.07], [-0.32, 0.45, 0.17], [-0.31, 0.48, 0.27], [0.03, 0.41, 0.29], [0.31, 0.42, 0.3], [0.33, 0.42, 0.12], [0.3, 0.44, -0.1], [0.18, 0.47, -0.32]],
  [[-0.02, 0.48, -0.39], [-0.18, 0.48, -0.32], [-0.25, 0.5, -0.21], [-0.24, 0.42, -0.11], [-0.24, 0.38, -0.02], [-0.23, 0.37, 0.06], [-0.23, 0.42, 0.14], [-0.22, 0.44, 0.19], [0.03, 0.35, 0.2], [0.21, 0.38, 0.2], [0.24, 0.39, 0.1], [0.24, 0.43, -0.08], [0.18, 0.48, -0.32]],
  [[-0.01, 0.55, -0.41], [-0.16, 0.55, -0.35], [-0.21, 0.55, -0.25], [-0.14, 0.47, -0.17], [-0.13, 0.42, -0.08], [-0.16, 0.41, 0], [-0.13, 0.41, 0.005], [-0.1, 0.41, 0.01], [0, 0.41, 0.015], [0.08, 0.41, 0.02], [0.16, 0.43, -0.03], [0.21, 0.46, -0.13], [0.17, 0.55, -0.34]],
  [[0, 0.68, -0.44], [-0.14, 0.68, -0.38], [-0.185, 0.68, -0.29], [-0.08, 0.64, -0.23], [-0.05, 0.62, -0.13], [-0.1, 0.62, -0.03], [-0.07, 0.62, -0.025], [-0.03, 0.62, -0.02], [0.05, 0.62, -0.01], [0.13, 0.62, 0], [0.2, 0.62, -0.06], [0.24, 0.64, -0.2], [0.18, 0.68, -0.37]],
  [[0.03, 0.88, -0.485], [-0.12, 0.88, -0.42], [-0.17, 0.88, -0.32], [-0.04, 0.88, -0.25], [0, 0.88, -0.15], [-0.03, 0.88, -0.05], [0, 0.88, -0.04], [0.05, 0.88, -0.03], [0.11, 0.88, -0.02], [0.177, 0.88, -0.012], [0.25, 0.88, -0.08], [0.28, 0.88, -0.24], [0.2, 0.88, -0.42]],
  [[0.08, 1.14, -0.525], [-0.07, 1.14, -0.46], [-0.13, 1.14, -0.36], [0, 1.14, -0.28], [0.05, 1.14, -0.17], [0.03, 1.14, -0.06], [0.06, 1.14, -0.05], [0.1, 1.14, -0.04], [0.16, 1.14, -0.025], [0.21, 1.14, -0.015], [0.29, 1.14, -0.09], [0.32, 1.14, -0.26], [0.24, 1.14, -0.45]],
  [[0.11, 1.28, -0.54], [-0.05, 1.28, -0.48], [-0.15, 1.28, -0.35], [0.01, 1.28, -0.28], [0.08, 1.28, -0.17], [0.09, 1.26, -0.06], [0.12, 1.25, -0.05], [0.15, 1.25, -0.04], [0.19, 1.25, -0.03], [0.24, 1.25, -0.02], [0.32, 1.27, -0.08], [0.34, 1.28, -0.26], [0.26, 1.28, -0.46]],
  [[0.13, 1.38, -0.545], [-0.04, 1.38, -0.49], [-0.2, 1.4, -0.32], [0.02, 1.38, -0.27], [0.13, 1.36, -0.15], [0.21, 1.33, -0.02], [0.19, 1.37, 0.12], [0.1, 1.38, 0.215], [0.22, 1.38, 0.24], [0.35, 1.38, 0.255], [0.37, 1.35, 0.08], [0.36, 1.36, -0.22], [0.28, 1.38, -0.47]],
  [[0.16, 1.52, -0.55], [-0.04, 1.52, -0.49], [-0.27, 1.52, -0.24], [-0.02, 1.5, -0.24], [0.13, 1.5, -0.12], [0.18, 1.5, 0.01], [0.15, 1.5, 0.12], [0.09, 1.5, 0.205], [0.22, 1.5, 0.235], [0.355, 1.5, 0.25], [0.38, 1.5, 0.05], [0.37, 1.5, -0.24], [0.29, 1.52, -0.48]],
  [[0.19, 1.63, -0.55], [-0.04, 1.62, -0.49], [-0.31, 1.59, -0.17], [-0.13, 1.6, -0.13], [0.02, 1.61, -0.05], [0.08, 1.61, 0.04], [0.09, 1.6, 0.12], [0.07, 1.58, 0.185], [0.22, 1.62, 0.235], [0.36, 1.64, 0.25], [0.385, 1.64, 0.05], [0.37, 1.64, -0.25], [0.3, 1.64, -0.48]],
  [[0.2, 1.7, -0.55], [-0.04, 1.68, -0.48], [-0.315, 1.62, -0.15], [-0.31, 1.67, -0.06], [-0.24, 1.69, 0.02], [-0.16, 1.68, 0.09], [-0.06, 1.66, 0.14], [0.05, 1.63, 0.185], [0.22, 1.7, 0.24], [0.36, 1.72, 0.25], [0.385, 1.72, 0.05], [0.37, 1.72, -0.25], [0.3, 1.72, -0.48]],
  [[0.2, 1.8, -0.55], [-0.03, 1.77, -0.47], [-0.31, 1.66, -0.14], [-0.32, 1.72, -0.04], [-0.29, 1.76, 0.05], [-0.23, 1.81, 0.13], [-0.16, 1.87, 0.175], [-0.09, 1.95, 0.2], [0.2, 1.88, 0.245], [0.37, 1.88, 0.265], [0.39, 1.88, 0.05], [0.375, 1.86, -0.25], [0.3, 1.82, -0.48]],
  [[0.2, 2.02, -0.53], [-0.03, 2.02, -0.44], [-0.17, 2.02, -0.24], [-0.18, 2.02, -0.09], [-0.16, 2.03, 0], [-0.12, 2.05, 0.08], [-0.07, 2.07, 0.145], [-0.02, 2.1, 0.2], [0.2, 2.08, 0.26], [0.375, 2.08, 0.28], [0.395, 2.08, 0.06], [0.375, 2.06, -0.24], [0.31, 2.04, -0.46]],
  [[0.2, 2.2, -0.44], [0, 2.2, -0.36], [-0.09, 2.2, -0.21], [-0.1, 2.21, -0.08], [-0.09, 2.21, 0], [-0.06, 2.22, 0.07], [-0.03, 2.22, 0.14], [0.01, 2.23, 0.2], [0.18, 2.24, 0.255], [0.33, 2.24, 0.275], [0.36, 2.24, 0.06], [0.34, 2.22, -0.21], [0.29, 2.21, -0.37]],
  [[0.19, 2.32, -0.31], [0.06, 2.32, -0.26], [-0.01, 2.33, -0.16], [-0.02, 2.34, -0.06], [-0.02, 2.34, 0.01], [0, 2.34, 0.07], [0.01, 2.34, 0.13], [0.02, 2.34, 0.195], [0.16, 2.345, 0.24], [0.28, 2.34, 0.25], [0.31, 2.34, 0.06], [0.29, 2.33, -0.15], [0.25, 2.32, -0.25]],
  [[0.18, 2.385, -0.12], [0.11, 2.385, -0.1], [0.07, 2.39, -0.05], [0.05, 2.39, 0], [0.05, 2.39, 0.03], [0.05, 2.39, 0.07], [0.05, 2.39, 0.11], [0.06, 2.39, 0.15], [0.14, 2.39, 0.18], [0.21, 2.385, 0.18], [0.23, 2.39, 0.06], [0.22, 2.39, -0.04], [0.2, 2.385, -0.09]],
];

export function buildSculpture(D, has) {
  const { sub, sheet, box, walls, lid, ringOf, square, close } = house({ ...D, along: [Math.cos(D.turn * Math.PI / 180), Math.sin(D.turn * Math.PI / 180)] }, has), LOW = -0.5;
  // A body turned round an axis that may lean: rings at [s, y, o, radius].
  const turned = (name, rings, colour, n = 8) => {
    const at = ([s, y, o, r], i) => { const a = i * 2 * Math.PI / n; return [s + Math.cos(a) * r, y, o + Math.sin(a) * r]; };
    for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < n; i++) { const a = (i + 0.5) * 2 * Math.PI / n, [p, q, t, u] = [at(rings[k], i), at(rings[k], i + 1), at(rings[k + 1], i + 1), at(rings[k + 1], i)], way = [Math.cos(a), (rings[k][3] - rings[k + 1][3]) * 0.8 + 0.001, Math.sin(a)]; sheet(name, [p, q, t], colour, way); sheet(name, [p, t, u], colour, way); }
    for (const [ring, way] of [[rings[0], -1], [rings.at(-1), 1]]) sheet(name, [...Array(n)].map((_, i) => at(ring, i)), colour, [0, way, 0]);
  };
  // A bar along a line of [s, y, o, radius], with a flat end at both sides.
  const tube = (path, colour, n = 6) => {
    const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const rings = path.map((p, k) => { const t = unit(sub(path[Math.min(k + 1, path.length - 1)], path[Math.max(k - 1, 0)])), a = unit(cross(t, Math.abs(t[0]) < 0.8 ? [1, 0, 0] : [0, 0, 1])), b = cross(t, a); return [...Array(n)].map((_, i) => { const w = i * 2 * Math.PI / n, d = [0, 1, 2].map((c) => a[c] * Math.cos(w) + b[c] * Math.sin(w)); return [[0, 1, 2].map((c) => p[c] + d[c] * p[3]), d]; }); });
    for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, [p, dp] = rings[k][i], [q, dq] = rings[k][j], [u] = rings[k + 1][i], [v] = rings[k + 1][j], way = dp.map((x, c) => x + dq[c]); sheet('plain', [p, q, v], colour, way); sheet('plain', [p, v, u], colour, way); }
    for (const [ring, a, b] of [[rings[0], path[0], path[1]], [rings.at(-1), path.at(-1), path.at(-2)]]) sheet('plain', ring.map(([p]) => p), colour, sub(a, b));
  };
  // A fold of thick bronze: an outline of [s, y] at o = 0, drawn out to a ridge in front and one behind. Each ridge is two points.
  const fold = (ring, ridge, deep, colour) => {
    for (const [k, d] of [[1, deep[0]], [-1, deep[1]]]) {
      const top = ridge.map(([s, y]) => [s, y, d * k]), nearest = ([s, y]) => (Math.hypot(s - ridge[0][0], y - ridge[0][1]) < Math.hypot(s - ridge[1][0], y - ridge[1][1]) ? 0 : 1);
      const face = (a, b, c) => { const u = sub(b, a), v = sub(c, a), way = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], f = Math.sign(way[2]) === k ? 1 : -1; if (Math.hypot(...way) > 1e-5) sheet('plain', [a, b, c], colour, way.map((x) => x * f)); };
      ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length], a = nearest(p), b = nearest(q), P = [...p, 0], Q = [...q, 0]; face(P, Q, top[a]); if (a !== b) face(Q, top[a], top[b]); });
    }
  };
  // The sides of the water look inwards.
  const inwards = (ring, y0, y1, colour) => { const c = [0, 1].map((i) => ring.reduce((v, p) => v + p[i] / ring.length, 0)); ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; sheet('plain', [[p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]]], colour, [c[0] - (p[0] + q[0]) / 2, 0.01, c[1] - (p[1] + q[1]) / 2]); }); };
  const basin = (ring, inner, rim, colour, down = 0.18, look = 'stone') => { walls(look, ring, LOW, rim, colour); lid(look, ring, rim, colour, [inner]); inwards(inner, rim - down - 0.02, rim, colour); lid('plain', inner, rim - down, WATER); };
  const person = (s, y, o, h, sway = 0.05) => { turned('plain', [[s, y, o, 0.09 * h], [s + sway, y + 0.25 * h, o, 0.1 * h], [s + sway, y + 0.47 * h, o, 0.14 * h], [s, y + 0.6 * h, o, 0.1 * h], [s - sway, y + 0.76 * h, o, 0.14 * h], [s - sway, y + 0.82 * h, o, 0.06 * h]], BRONZE); turned('plain', [[s - sway, y + 0.82 * h, o, 0.045 * h], [s - sway * 1.4, y + 0.9 * h, o, 0.075 * h], [s - sway * 1.4, y + h, o, 0.035 * h]], BRONZE); };
  // One face of the flower. Its corners run round the stone against the clock as seen from above, and that says which side is out.
  const skin = (...p) => { const [a, b, c] = p.map(([s, y, o]) => [s, y + BLOCK, o]), u = sub(b, a), v = sub(c, a), way = [u[2] * v[1] - u[1] * v[2], u[0] * v[2] - u[2] * v[0], u[1] * v[0] - u[0] * v[1]].map((x) => -x); if (Math.hypot(...way) > 1e-5) sheet('plain', [a, b, c], PALE, way); };
  const kinds = {
    // A bird that is also a shell: three legs, two folded wings like a mussel that opens, and a tall neck between them. s and the height are
    // read off the photo, how thick it is from front to back is a guess.
    shellbird: () => {
      const B = 0.85, up = (ring) => ring.map(([s, y]) => [s, y + B]); box('plain', -0.58, 0.58, LOW, B, -0.58, 0.58, BROWN);
      for (const [foot, hip] of [[[-0.29, 0.02, 0.24], [-0.1, 0.5, 0.1]], [[0.39, 0.02, 0.24], [0.27, 0.5, 0.1]], [[0.06, 0.02, -0.34], [0.09, 0.5, -0.08]]]) tube([[foot[0], foot[1] + B, foot[2], 0.085], [(foot[0] + hip[0]) / 2, 0.3 + B, (foot[2] + hip[2]) / 2, 0.09], [hip[0], hip[1] + B, hip[2], 0.15]], DEEP);
      turned('plain', [[0.09, B + 0.36, 0, 0.14], [0.09, B + 0.5, 0, 0.3], [0.09, B + 0.66, 0, 0.2]], DEEP, 7);
      fold(up([[0.12, 0.5], [0.25, 1.06], [0.48, 1.41], [0.6, 0.95], [0.55, 0.59], [0.4, 0.44]]), up([[0.36, 1.05], [0.32, 0.6]]), [0.34, 0.26], BRONZE);
      fold(up([[0.05, 0.5], [-0.05, 0.9], [-0.23, 1.26], [-0.46, 0.85], [-0.4, 0.48], [-0.2, 0.44]]), up([[-0.2, 0.92], [-0.18, 0.56]]), [0.34, 0.26], BRONZE);
      fold(up([[0.05, 0.48], [-0.01, 1.06], [0.01, 1.78], [0, 2.28], [0.03, 2.54], [0.19, 2.38], [0.18, 1.78], [0.21, 1.06], [0.13, 0.48]]), up([[0.1, 2.3], [0.1, 0.75]]), [0.1, 0.08], BRONZE);
      return 0.62;
    },
    // A woman and a swan in a square pool with a rim of red granite.
    leda: () => {
      basin(square(1.9), square(1.55), 0.32, PINK); box('stone', -0.42, 0.42, 0, 0.42, -0.42, 0.42, PINK); person(0.06, 0.42, 0, 1.5, 0.07);
      turned('plain', [[-0.2, 0.42, 0.16, 0.2], [-0.24, 0.62, 0.2, 0.3], [-0.18, 0.85, 0.16, 0.22], [-0.16, 1.0, 0.12, 0.09]], DEEP); turned('plain', [[-0.16, 1.0, 0.12, 0.07], [-0.22, 1.25, 0.14, 0.05], [-0.14, 1.5, 0.14, 0.05], [-0.05, 1.56, 0.16, 0.06]], DEEP, 6);
      return 2;
    },
    // A thick stem with a crown of dark blocks, in a round pool with a low rim. The rows of blocks follow the photo, the single block does not.
    fountain: () => {
      basin(ringOf(28, 2.5), ringOf(28, 2.26), 0.3, CONCRETE, 0.08, 'concrete'); turned('plain', [[0, 0, 0, 0.42], [0, 0.6, 0, 0.42], [0, 1.2, 0, 0.47]], IRON, 12); turned('plain', [[0, 0.95, 0, 0.5], [0, 1.6, 0, 0.42], [0, 2.2, 0, 0.26]], DEEP, 8);
      for (const [n, turn, r, y, w, d, h] of [[7, 10, 0.56, 0.88, 0.2, 0.17, 0.36], [6, 40, 0.52, 1.32, 0.17, 0.2, 0.3], [6, 8, 0.5, 1.66, 0.15, 0.22, 0.24], [4, 30, 0.3, 1.98, 0.17, 0.17, 0.34]]) for (let i = 0; i < n; i++) {
        const a = (turn + i * 360 / n) * Math.PI / 180, u = [Math.cos(a), Math.sin(a)], low = y + (i * 2 % 3) * 0.06, high = low + h + (i % 2) * 0.08, at = (x, z, q) => [u[0] * (r + x) - u[1] * z, q, u[1] * (r + x) + u[0] * z], colour = i % 3 ? IRON : [84, 98, 88];
        const c = [[-d, -w], [d, -w * 0.85], [d, w * 0.85], [-d, w]]; c.forEach(([x, z], k) => { const [x1, z1] = c[(k + 1) % 4], mx = (x + x1) / 2, mz = (z + z1) / 2; sheet('plain', [at(x, z, low), at(x1, z1, low), at(x1, z1, high), at(x, z, high)], colour, [u[0] * mx - u[1] * mz, 0.01, u[1] * mx + u[0] * mz]); });
        for (const [q, way] of [[low, -1], [high, 1]]) sheet('plain', c.map(([x, z]) => at(x, z, q)), colour, [0, way, 0]);
      }
      return 2.5;
    },
    // A boy on the back of a fish that curls up in front of him and spouts, on a square bowl of marble. o runs along the fish, to the south behind the boy.
    figure: () => {
      const T = 1.55, tub = (rows, colour) => { for (let k = 0; k < rows.length - 1; k++) { const [[a, y0], [b, y1]] = [rows[k], rows[k + 1]], p = square(a), q = square(b); p.forEach((c, i) => { const j = (i + 1) % 4; sheet('plain', [[c[0], y0, c[1]], [p[j][0], y0, p[j][1]], [q[j][0], y1, q[j][1]], [q[i][0], y1, q[i][1]]], colour, [(c[0] + p[j][0]) / 2, (a - b) * 0.8 + 0.001, (c[1] + p[j][1]) / 2]); }); } };
      box('plain', -0.37, 0.37, LOW, 1.08, -0.37, 0.37, MARBLE); tub([[0.41, 1.06], [0.41, 1.13], [0.62, 1.18], [0.78, 1.3], [0.86, 1.46]], MARBLE); tub([[0.86, 1.46], [0.9, 1.48], [0.9, T]], OCHRE);
      lid('plain', square(0.9), T, OCHRE, [square(0.8)]); inwards(square(0.8), T - 0.1, T, MARBLE); lid('plain', square(0.8), T - 0.05, WATER);
      const at = (o, y, r, s = 0) => [s, T + y, o, r];
      tube([at(0.31, 0.2, 0.02), at(0.2, 0.12, 0.05), at(0.06, 0.04, 0.08), at(-0.12, 0.05, 0.1), at(-0.26, 0.17, 0.12), at(-0.29, 0.36, 0.12), at(-0.25, 0.57, 0.1), at(-0.22, 0.72, 0.07), at(-0.21, 0.79, 0.04)], DEEP, 8);
      for (const k of [-1, 1]) { tube([at(-0.3, 0.24, 0.05, 0.08 * k), at(-0.48, 0.1, 0.015, 0.2 * k)], DEEP, 4); tube([at(0.3, 0.2, 0.03, 0.02 * k), at(0.36, 0.3, 0.05, 0.1 * k)], DEEP, 4); }
      tube([at(-0.04, 0.14, 0.1), at(0.02, 0.28, 0.085), at(0.07, 0.47, 0.095), at(0.1, 0.6, 0.055), at(0.11, 0.65, 0.035)], IRON, 8); turned('plain', [[0, T + 0.66, 0.14, 0.035], [0, T + 0.73, 0.15, 0.065], [0, T + 0.81, 0.16, 0.035]], IRON, 7);
      tube([at(0.09, 0.57, 0.03, 0.09), at(0.2, 0.68, 0.025, 0.15), at(0.24, 0.87, 0.018, 0.12)], IRON, 5); tube([at(0.07, 0.57, 0.03, -0.09), at(-0.06, 0.64, 0.025, -0.13), at(-0.16, 0.8, 0.018, -0.08)], IRON, 5);
      for (const k of [-1, 1]) tube([at(-0.04, 0.16, 0.06, 0.06 * k), at(-0.17, 0.22, 0.045, 0.14 * k), at(-0.12, 0.02, 0.03, 0.17 * k)], IRON, 5);
      return 0.92;
    },
    // A flower of pale granite, 2.4 m high on a square block: a tall C that is open to the south. A thick spine in the north,
    // a heavy head that hangs over like a petal, with a lip down its south side, and a low cup with two horns under it.
    flower: () => {
      box('plain', -0.33, 0.33, LOW, BLOCK, -0.33, 0.33, ROUGH);
      for (let k = 0; k < FLOWER.length - 1; k++) for (let i = 0, n = FLOWER[k].length; i < n; i++) { const j = (i + 1) % n, [p, q, t, u] = [FLOWER[k][i], FLOWER[k][j], FLOWER[k + 1][j], FLOWER[k + 1][i]]; if (Math.hypot(...sub(p, t)) < Math.hypot(...sub(q, u))) { skin(p, q, t); skin(p, t, u); } else { skin(p, q, u); skin(q, t, u); } }
      const top = FLOWER.at(-1); top.forEach((p, i) => skin(p, top[(i + 1) % top.length], [0.14, 2.4, 0.04]));
      return 0.62;
    },
  };
  const reach = kinds[D.kind](), out = close(ringOf(8, reach, 0, 0, 22.5), D.name); out.keep = [[...D.at, reach + 1.2]]; return out;
}
