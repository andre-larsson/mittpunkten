// The sculptures and fountains that stood in the town in 1998. Leda follows a photo loosely. Granitblomman is measured in
// two photos and all the others in one photo each, so that their backs are guesses.
// data/years/1998-landmarks.json says what their places and their shapes rest on.

import { house } from './portraits.mjs';

const BRONZE = [92, 122, 106], DEEP = [58, 76, 68], PINK = [158, 126, 116], WATER = [50, 60, 60], BROWN = [152, 118, 100], IRON = [62, 72, 66], CONCRETE = [178, 176, 166], MARBLE = [198, 188, 162], OCHRE = [172, 142, 88], STEEL = [166, 170, 172], GRANITE = [150, 146, 138], NAVY = [46, 54, 78], GLASS = [74, 150, 196];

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
  const { sub, sheet, box, beam, walls, lid, ringOf, square, close } = house({ ...D, along: [Math.cos(D.turn * Math.PI / 180), Math.sin(D.turn * Math.PI / 180)] }, has), LOW = -0.5;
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
  // Something flat that is seen from both sides, and a ball.
  const leaf = (ring, colour, way) => { sheet('plain', ring, colour, way); sheet('plain', ring, colour, way.map((v) => -v)); };
  const ball = (s, y, o, r, colour, n = 8) => turned('plain', [[s, y - r * 0.95, o, r * 0.3], [s, y - r * 0.6, o, r * 0.8], [s, y, o, r], [s, y + r * 0.6, o, r * 0.8], [s, y + r * 0.95, o, r * 0.3]], colour, n);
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
    // A column of steel on a block of granite: five wide bands, and between them narrow ones that stand on their corner. How deep the bands are is a guess.
    column: () => {
      box('stone', -1.15, 1.15, LOW, 0.5, -1.15, 1.15, GRANITE); const wide = ringOf(16, 1).map(([s, o]) => [s * 1.1, o * 0.75]);
      for (let k = 0; k < 5; k++) { const y = 0.5 + k * 1.2; walls('plain', ringOf(4, 0.48), y, y + 0.6, STEEL.map((v) => v * 0.86)); walls('plain', wide, y + 0.6, y + 1.2, STEEL); lid('plain', wide, y + 1.2, STEEL); lid('plain', wide, y + 0.6, STEEL, [], -1); }
      return 1.62;
    },
    // Four people who have grown together, of rough blocks of bronze, on a round slab with six sides under it. Blocks: [s, s, y, y, o, o], the height over the slab.
    crossroads: () => {
      walls('stone', ringOf(6, 0.4, 0, 0, 30), LOW, 1.32, GRANITE); walls('stone', ringOf(16, 0.45), 1.3, 1.5, GRANITE); lid('stone', ringOf(16, 0.45), 1.5, GRANITE);
      for (const [a, b, c, d, e, f] of [[-0.29, 0.3, 0, 0.21, -0.22, 0.16], [-0.27, -0.1, 0.2, 0.46, -0.14, 0.2], [-0.29, -0.08, 0.44, 0.56, -0.16, 0.21], [-0.27, -0.06, 0.56, 0.94, -0.14, 0.2], [-0.25, -0.07, 0.94, 1.14, -0.1, 0.16], [-0.25, -0.07, 1.14, 1.29, -0.1, 0.22],
        [-0.36, -0.25, 0.64, 0.9, -0.16, 0.04], [-0.06, 0.25, 0.94, 1.13, -0.12, 0.16], [-0.06, 0.35, 0.82, 0.95, -0.16, 0.2], [-0.06, 0.04, 0.98, 1.15, 0.02, 0.24], [0.18, 0.31, 0.38, 0.84, -0.18, 0.1], [0.03, 0.37, 0.2, 0.36, -0.1, 0.22], [0.15, 0.25, 0, 0.22, 0, 0.2], [0.25, 0.33, 0.9, 1.1, -0.12, 0.1], [0.19, 0.27, 1.1, 1.2, -0.12, 0.06], [-0.1, 0.24, 0.3, 0.9, -0.24, -0.1]]) box('plain', a, b, c + 1.5, d + 1.5, e, f, a < -0.2 ? DEEP : [74, 94, 84]);
      tube([[0.1, 2.3, 0.1, 0.1], [0.02, 2.08, 0.18, 0.09], [-0.04, 1.86, 0.12, 0.07]], [74, 94, 84], 4); tube([[0.12, 2.6, 0.02, 0.06], [0.13, 2.68, 0.03, 0.09], [0.13, 2.76, 0.03, 0.09], [0.12, 2.83, 0.02, 0.05]], BRONZE, 7); ball(-0.31, 2.48, -0.06, 0.09, DEEP, 7);
      return 0.55;
    },
    // A mare and her foal behind her, on a long block of rough granite. They look towards s.
    mare: () => {
      box('stone', -0.8, 0.8, LOW, 0.54, -0.42, 0.42, GRANITE); box('plain', -0.64, 0.64, 0.54, 0.58, -0.32, 0.3, IRON); const at = (o) => (p) => [p[0], p[1], o + (p[3] ?? 0), p[2]], A = at(0.1), B = at(-0.2);
      for (const [colour, make, n, lines] of [[IRON, A, 8, [[[-0.62, 1.46, 0.08], [-0.46, 1.49, 0.18], [-0.09, 1.47, 0.195], [0.27, 1.49, 0.2], [0.46, 1.57, 0.12]], [[0.33, 1.56, 0.16], [0.57, 1.85, 0.11], [0.74, 1.99, 0.08]], [[0.69, 1.98, 0.08], [0.91, 1.86, 0.065], [1.13, 1.72, 0.038]]]],
        [IRON, A, 5, [[[-0.62, 1.58, 0.05], [-0.68, 1.42, 0.04], [-0.61, 1.22, 0.02]], [[0.735, 2.02, 0.025], [0.745, 2.12, 0.006]], [[-0.49, 1.36, 0.12, 0.08], [-0.55, 0.98, 0.045, 0.09], [-0.53, 0.57, 0.035, 0.09]], [[-0.33, 1.34, 0.11, -0.08], [-0.27, 0.95, 0.045, -0.08], [-0.17, 0.57, 0.035, -0.08]], [[0.34, 1.38, 0.1, 0.08], [0.385, 0.98, 0.04, 0.09], [0.42, 0.57, 0.035, 0.09]], [[0.24, 1.36, 0.09, -0.06], [0.18, 0.95, 0.04, -0.07], [0.2, 0.57, 0.035, -0.07]]]],
        [DEEP, B, 6, [[[0, 1.18, 0.08], [0.1, 1.18, 0.11], [0.3, 1.17, 0.115], [0.5, 1.23, 0.1], [0.58, 1.3, 0.06]], [[0.51, 1.27, 0.085], [0.73, 1.53, 0.05]], [[0.7, 1.555, 0.052], [0.98, 1.57, 0.024]], [[0.74, 1.58, 0.02], [0.76, 1.68, 0.005]]]],
        [DEEP, B, 4, [[[0.07, 1.15, 0.06, 0.05], [0.04, 0.86, 0.026, 0.05], [0.075, 0.57, 0.022, 0.05]], [[0.1, 1.15, 0.06, -0.05], [0.12, 0.86, 0.026, -0.05], [0.16, 0.57, 0.022, -0.05]], [[0.48, 1.2, 0.06, 0.05], [0.53, 0.88, 0.026, 0.05], [0.52, 0.57, 0.022, 0.05]], [[0.5, 1.2, 0.06, -0.05], [0.57, 0.88, 0.026, -0.05], [0.59, 0.57, 0.022, -0.05]]]]]) for (const l of lines) tube(l.map(make), colour, n);
      return 0.98;
    },
    // Two boys who jump for a ball. They face each other along s.
    ballboys: () => {
      box('stone', -0.4, 0.4, LOW, 0.5, -0.4, 0.4, [172, 156, 146]); box('plain', -0.33, 0.33, 0.5, 0.6, -0.33, 0.33, DEEP);
      for (const [n, line] of [[7, [[-0.22, 1.18, 0, 0.09], [-0.23, 1.28, 0, 0.095], [-0.26, 1.46, 0, 0.075], [-0.22, 1.64, 0, 0.1], [-0.25, 1.72, 0, 0.05], [-0.3, 1.8, 0, 0.038]]], [6, [[-0.22, 1.22, 0.05, 0.075], [-0.1, 0.96, 0.08, 0.055], [-0.15, 0.62, 0.06, 0.035]]], [5, [[-0.16, 0.63, 0.06, 0.035], [-0.04, 0.615, 0.12, 0.022]]],
        [6, [[-0.24, 1.2, -0.05, 0.075], [-0.18, 0.95, -0.1, 0.05], [-0.32, 0.74, -0.14, 0.032], [-0.23, 0.62, -0.12, 0.022]]], [5, [[-0.24, 1.67, 0.08, 0.04], [-0.185, 1.93, 0.1, 0.03], [-0.05, 2.17, 0.06, 0.02]]], [5, [[-0.18, 1.67, -0.08, 0.04], [-0.09, 1.89, -0.1, 0.03], [-0.19, 2.13, -0.06, 0.02]]],
        [7, [[0.27, 1.18, 0, 0.09], [0.28, 1.28, 0, 0.095], [0.29, 1.5, 0, 0.078], [0.31, 1.68, 0, 0.1], [0.34, 1.76, 0, 0.05], [0.38, 1.82, 0, 0.038]]], [6, [[0.24, 1.22, 0.05, 0.075], [0.127, 0.98, 0.07, 0.05], [0.1, 0.62, 0.06, 0.035], [-0.02, 0.615, 0.08, 0.022]]], [6, [[0.31, 1.2, -0.05, 0.075], [0.31, 0.96, -0.08, 0.05], [0.52, 0.72, -0.1, 0.03], [0.5, 0.58, -0.1, 0.022]]],
        [5, [[0.26, 1.69, 0.08, 0.04], [0.25, 1.9, 0.08, 0.03], [0.34, 2.1, 0.03, 0.02]]], [5, [[0.24, 1.62, -0.08, 0.04], [0.11, 1.54, -0.1, 0.03], [-0.05, 1.65, -0.08, 0.02]]]]) tube(line, IRON, n);
      ball(-0.34, 1.88, 0, 0.09, IRON); ball(0.4, 1.89, 0, 0.09, IRON); ball(0.34, 2.21, 0.02, 0.113, BRONZE, 10);
      return 0.55;
    },
    // A slender woman who holds one hand to her breast.
    spring: () => {
      box('stone', -0.28, 0.28, LOW, 0.35, -0.28, 0.28, GRANITE);
      for (const k of [-1, 1]) tube([[0.055 * k, 0.35, 0.02 * k, 0.04], [0.06 * k, 0.75, 0.02 * k, 0.055], [0.06 * k, 1.04, 0, 0.085]], BRONZE); tube([[0, 0.98, 0, 0.12], [0, 1.08, 0, 0.13], [0, 1.23, 0, 0.09], [0, 1.4, 0.01, 0.12], [0, 1.5, 0, 0.09], [0.01, 1.62, 0.01, 0.035]], BRONZE, 8); ball(0.02, 1.69, 0.02, 0.085, BRONZE);
      tube([[-0.13, 1.48, 0, 0.035], [-0.2, 1.22, -0.01, 0.028], [-0.19, 0.98, 0.03, 0.022]], BRONZE, 5); tube([[0.13, 1.48, 0, 0.035], [0.22, 1.25, 0.03, 0.028], [0.08, 1.34, 0.14, 0.022]], BRONZE, 5);
      return 0.5;
    },
    // A little girl who sits on a block with her knee drawn up, and looks down at what she holds by her foot.
    girl: () => {
      box('stone', -0.38, 0.38, LOW, 0.55, -0.38, 0.38, [176, 172, 160]);
      tube([[-0.14, 0.58, -0.04, 0.12], [-0.13, 0.7, -0.03, 0.12], [-0.07, 0.9, 0.01, 0.095], [-0.03, 0.98, 0.03, 0.05], [0, 1.04, 0.05, 0.035]], DEEP, 8); ball(0.01, 1.14, 0.06, 0.105, DEEP); tube([[-0.1, 1.22, 0.01, 0.05], [-0.1, 1.08, 0, 0.05], [-0.06, 1.0, 0, 0.03]], DEEP, 5);
      tube([[-0.1, 0.65, 0.05, 0.075], [0.1, 0.85, 0.09, 0.05], [0.18, 0.7, 0.1, 0.038], [0.23, 0.57, 0.12, 0.028], [0.31, 0.565, 0.14, 0.02]], DEEP); tube([[-0.1, 0.62, 0.1, 0.07], [0.08, 0.62, 0.26, 0.048], [0.24, 0.59, 0.2, 0.026]], DEEP);
      for (const k of [-1, 1]) tube([[-0.04 + 0.03 * k, 0.92, 0.03 + 0.08 * k, 0.034], [0.09, 0.79, 0.08 + 0.09 * k, 0.026], [0.22, 0.66, 0.14 + 0.03 * k, 0.018]], DEEP, 5); ball(0.25, 0.64, 0.15, 0.035, BRONZE, 6);
      return 0.55;
    },
    // The head of a child that comes out of a rough block of granite.
    head: () => {
      box('stone', -0.24, 0.24, LOW, 0.62, -0.22, 0.22, [112, 110, 106]); box('stone', -0.34, 0.34, 0.62, 0.74, -0.3, 0.3, GRANITE); turned('stone', [[0, 0.74, 0, 0.26], [0, 0.92, 0, 0.265], [0, 1.06, 0, 0.22], [0, 1.14, 0, 0.13]], [136, 134, 130], 7);
      turned('plain', [[0, 1.08, 0.02, 0.1], [0, 1.17, 0.03, 0.17], [0, 1.32, 0.02, 0.2], [0, 1.46, 0, 0.17], [0, 1.55, -0.02, 0.07]], [146, 144, 140], 10); for (const k of [-1, 1]) { turned('stone', [[0.17 * k, 1.05, -0.02, 0.05], [0.185 * k, 1.16, -0.02, 0.09], [0.17 * k, 1.36, -0.02, 0.09], [0.1 * k, 1.5, -0.02, 0.06]], [128, 126, 122], 7); box('plain', 0.07 * k - 0.028, 0.07 * k + 0.028, 1.315, 1.335, 0.19, 0.212, [92, 92, 90]); }
      box('plain', -0.02, 0.02, 1.25, 1.32, 0.2, 0.245, [146, 144, 140]); box('plain', -0.045, 0.045, 1.185, 1.2, 0.18, 0.208, [100, 98, 96]);
      return 0.45;
    },
    // A pond with plants all round, level with the ground.
    pond: () => {
      lid('plain', ringOf(24, 2.3), 0.05, WATER); for (let i = 0; i < 26; i++) { const a = i * Math.PI / 13, r = 2.45 + (i * 5 % 3) * 0.14, h = 0.34 + (i * 7 % 4) * 0.06, w = 0.36 + (i * 3 % 4) * 0.05, [s, o] = [Math.cos(a) * r, Math.sin(a) * r]; turned('plain', [[s, 0, o, w * 0.8], [s, h * 0.55, o, w], [s, h, o, w * 0.45]], i % 3 ? [84, 112, 58] : [98, 124, 66], 6); }
      return 2.35;
    },
    // A dragonfly over the water of a round pool, or of the pond. The pool and the rod that holds it are guesses: it hangs indoors today.
    dragonfly: () => {
      if (!D.pond) basin(ringOf(24, 1.9), ringOf(24, 1.65), 0.35, CONCRETE, 0.12, 'concrete'); tube([[0, 0, 0, 0.03], [0, 1.35, 0, 0.03]], IRON, 6); const Y = 1.4;
      tube([[-0.36, Y - 0.02, 0, 0.09], [-0.28, Y, 0, 0.14], [-0.14, Y + 0.03, 0, 0.16], [0.02, Y, 0, 0.12], [0.12, Y - 0.04, 0, 0.06], ...[0, 1, 2, 3, 4, 5].flatMap((k) => [[0.18 + k * 0.13, Y - 0.05 - k * 0.035, 0, 0.055 - k * 0.004], [0.28 + k * 0.13, Y - 0.08 - k * 0.035, 0, 0.042 - k * 0.004]])], BRONZE, 8);
      for (const k of [-1, 1]) {
        for (const [root, tip, w] of [[[-0.16, Y + 0.14, 0.07], [-0.5, Y + 0.34, 1.05], 0.13], [[-0.02, Y + 0.1, 0.07], [0.22, Y + 0.24, 1.0], 0.12]]) { const d = sub(tip, root), l = Math.hypot(d[0], d[2]), e = [d[2] / l, 0, -d[0] / l], P = [[0, 0.25], [0.45, 0.6], [0.8, 1], [0.95, 0.7], [1, 0], [0.95, -0.7], [0.8, -1], [0.45, -0.6], [0, -0.25]].map(([t, u]) => [root[0] + d[0] * t + e[0] * u * w, root[1] + d[1] * t, (root[2] + d[2] * t + e[2] * u * w) * k]); leaf(P, [104, 92, 78], [0, 1, 0]); }
        tube([[0.94, Y - 0.27, 0, 0.02], [1.04, Y - 0.32, 0.06 * k, 0.008]], BRONZE, 4); for (const s of [-0.24, -0.12, 0]) tube([[s, Y - 0.1, 0.06 * k, 0.012], [s - 0.03, Y - 0.24, 0.16 * k, 0.01], [s + 0.04, Y - 0.3, 0.12 * k, 0.008]], DEEP, 4);
      }
      return 2;
    },
    // A spaceship cut out of steel plate, on a pole: two rings, a hall in the middle, decks to both sides and four discs of blue glass. The word on its
    // sign and the small people on the decks are left out. How big it is and how high it sits are guesses.
    spaceship: () => {
      const Y = 4.75, bar = (a, b, w = 0.05) => beam('plain', [a[0], Y + a[1], 0], [b[0], Y + b[1], 0], 0.03, w, NAVY); box('plain', -0.07, 0.07, LOW, Y - 0.4, -0.07, 0.07, [58, 60, 62]); box('plain', -0.11, 0.11, Y - 0.62, Y - 0.5, -0.11, 0.11, NAVY);
      for (const [r, from, to] of [[1.15, 0, 28], [0.8, 3, 21]]) for (let k = from; k < to; k++) { const [a, b] = [k, k + 1].map((n) => [Math.cos(n * Math.PI / 15) * r, Math.sin(n * Math.PI / 15) * r]); bar(a, b, 0.06); }
      for (const [y, a, b] of [[0.34, -1.55, 0.4], [0.2, 0.4, 1.2], [-0.02, -1.55, 1.25], [-0.16, -1.5, -0.4], [-0.3, -1.55, 1.15]]) bar([a, y], [b, y]); for (const s of [-1.35, -0.9, 0.75, 0.98]) bar([s, -0.3], [s, 0.34], 0.025);
      for (const k of [-1, 1]) { bar([0.42 * k, -0.42], [0.42 * k, 0.42], 0.11); bar([-0.45, 0.39 * k], [0.45, 0.39 * k], 0.1); leaf([[0.5 * k, Y - 0.28, 0.02], [0.55 * k, Y - 0.28, 0.02], [0.55 * k, Y + 0.3, 0.02], [0.5 * k, Y + 0.3, 0.02]], GLASS, [0, 0, 1]); for (const j of [-1, 1]) { bar([0.42 * k, 0.39 * j], [0.95 * k, 0.86 * j]); leaf(ringOf(12, 0.14).map(([s, y]) => [1.02 * k + s, Y + 0.93 * j + y, 0]), GLASS, [0, 0, 1]); } }
      box('plain', -2, -1.52, Y - 0.42, Y + 0.44, -0.015, 0.015, NAVY); bar([-0.12, 0.4], [-0.12, 1.2], 0.13); leaf([[-0.17, Y, 0], [0.17, Y, 0], [0.17, Y + 0.17, 0], [-0.17, Y + 0.17, 0]], NAVY, [0, 0, 1]); for (let k = 0; k < 7; k++) leaf(ringOf(6, 0.045).map(([s, y]) => [-0.3 + k * 0.1 + s, Y - 0.27 + y, 0]), NAVY, [0, 0, 1]);
      return 0.35;
    },
  };
  const reach = kinds[D.kind](), out = close(ringOf(8, reach, 0, 0, 22.5), D.name); out.keep = [[...D.at, reach + 1.2]]; if (!D.name) out.mark = null; return out;
}
