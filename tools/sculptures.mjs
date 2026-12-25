// The sculptures and fountains that stood on the squares in 1998. Only Snäckfågeln and Leda have
// been seen in a photo; of the others the name, the maker and the square are known, and their shape is
// a stand-in. data/years/1998-landmarks.json says which is which. None of them is a likeness of the work.

import { house } from './portraits.mjs';

const BRONZE = [92, 122, 106], DEEP = [58, 76, 68], GRANITE = [150, 142, 134], PINK = [158, 126, 116], WATER = [50, 60, 60];

export function buildSculpture(D, has) {
  const { sheet, box, walls, lid, ringOf, square, close } = house({ ...D, along: [Math.cos(D.turn * Math.PI / 180), Math.sin(D.turn * Math.PI / 180)] }, has), LOW = -0.5;
  // A body turned round an axis that may lean: rings at [s, y, o, radius].
  const turned = (name, rings, colour, n = 8) => {
    const at = ([s, y, o, r], i) => { const a = i * 2 * Math.PI / n; return [s + Math.cos(a) * r, y, o + Math.sin(a) * r]; };
    for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < n; i++) { const a = (i + 0.5) * 2 * Math.PI / n, [p, q, t, u] = [at(rings[k], i), at(rings[k], i + 1), at(rings[k + 1], i + 1), at(rings[k + 1], i)], way = [Math.cos(a), (rings[k][3] - rings[k + 1][3]) * 0.8 + 0.001, Math.sin(a)]; sheet(name, [p, q, t], colour, way); sheet(name, [p, t, u], colour, way); }
    for (const [ring, way] of [[rings[0], -1], [rings.at(-1), 1]]) sheet(name, [...Array(n)].map((_, i) => at(ring, i)), colour, [0, way, 0]);
  };
  const leaf = (p, colour, inside = colour) => { for (const [way, c] of [[1, colour], [-1, inside]]) sheet('plain', p, c, [0.2 * way, 0.05, way]); };      // thin bronze, seen from both sides
  const basin = (ring, inner, rim, colour) => { walls('stone', ring, LOW, rim, colour); lid('stone', ring, rim, colour, [inner]); walls('stone', inner.slice().reverse(), rim - 0.25, rim, colour); lid('plain', inner, rim - 0.18, WATER); };
  const person = (s, y, o, h, sway = 0.05) => { turned('plain', [[s, y, o, 0.09 * h], [s + sway, y + 0.25 * h, o, 0.1 * h], [s + sway, y + 0.47 * h, o, 0.14 * h], [s, y + 0.6 * h, o, 0.1 * h], [s - sway, y + 0.76 * h, o, 0.14 * h], [s - sway, y + 0.82 * h, o, 0.06 * h]], BRONZE); turned('plain', [[s - sway, y + 0.82 * h, o, 0.045 * h], [s - sway * 1.4, y + 0.9 * h, o, 0.075 * h], [s - sway * 1.4, y + h, o, 0.035 * h]], BRONZE); };
  const kinds = {
    // A bird that is also a shell: one tall folded wing, and a scroll that opens to the side.
    shellbird: () => {
      box('concrete', -0.95, 0.95, LOW, 1.75, -0.65, 0.65, [146, 138, 126]); turned('plain', [[0.05, 1.75, 0, 0.42], [0.1, 2.05, 0, 0.3], [0.12, 2.5, 0, 0.36]], DEEP, 6);
      const L = [[-0.12, 2.35, 0], [-0.02, 3.2, -0.05], [0.12, 4.2, -0.08], [0, 5.15, 0.05]], M = [[0.25, 2.2, 0.42], [0.35, 3.2, 0.36], [0.4, 4.2, 0.24], [0.36, 4.85, 0.12]], R = [[0.7, 2.5, 0], [0.8, 3.2, -0.08], [0.72, 4.2, -0.1], [0.62, 5.0, 0]];
      for (let i = 0; i < 3; i++) for (const [a, b] of [[L, M], [M, R]]) { leaf([a[i], b[i], b[i + 1]], BRONZE, DEEP); leaf([a[i], b[i + 1], a[i + 1]], BRONZE, DEEP); }
      const c = [-0.5, 3.05, 0.12], rim = [...Array(9)].map((_, i) => { const a = i * Math.PI / 4.4; return [c[0] + Math.cos(a) * 0.5 - Math.sin(a) * 0.12, c[1] + Math.sin(a) * 0.52, c[2] + Math.cos(a) * 0.35]; }), root = [0.12, 2.25, 0]; for (let i = 0; i < 8; i++) { const p = [rim[i], rim[i + 1], root]; sheet('plain', p, BRONZE, [p[0][0] - c[0], p[0][1] - c[1] - 0.2, 0.3]); sheet('plain', p, DEEP, [c[0] - p[0][0], c[1] - p[0][1] + 0.2, -0.3]); }
      return 1.1;
    },
    // A woman and a swan in a square pool with a rim of red granite.
    leda: () => {
      basin(square(1.9), square(1.55), 0.32, PINK); box('stone', -0.42, 0.42, 0, 0.42, -0.42, 0.42, PINK); person(0.06, 0.42, 0, 1.5, 0.07);
      turned('plain', [[-0.2, 0.42, 0.16, 0.2], [-0.24, 0.62, 0.2, 0.3], [-0.18, 0.85, 0.16, 0.22], [-0.16, 1.0, 0.12, 0.09]], DEEP); turned('plain', [[-0.16, 1.0, 0.12, 0.07], [-0.22, 1.25, 0.14, 0.05], [-0.14, 1.5, 0.14, 0.05], [-0.05, 1.56, 0.16, 0.06]], DEEP, 6);
      return 2;
    },
    fountain: () => { basin(ringOf(14, 2.9), ringOf(14, 2.5), 0.45, GRANITE); for (let i = 0; i < 5; i++) { const a = i * 1.257, h = 1.7 + (i * 3 % 5) * 0.32, c = [Math.cos(a) * 0.55, Math.sin(a) * 0.55]; turned('plain', [[c[0], 0.1, c[1], 0.07], [c[0] * 1.3, h * 0.6, c[1] * 1.3, 0.05], [c[0] * 1.9, h, c[1] * 1.9, 0.05]], BRONZE, 5); turned('plain', [[c[0] * 1.9, h, c[1] * 1.9, 0.1], [c[0] * 2, h + 0.12, c[1] * 2, 0.38], [c[0] * 2, h + 0.2, c[1] * 2, 0.36]], BRONZE); } return 3; },
    figure: () => { basin(ringOf(12, 2), ringOf(12, 1.65), 0.4, GRANITE); turned('stone', [[0, 0, 0, 0.5], [0, 0.75, 0, 0.42]], GRANITE); person(0, 0.75, 0, 1.35, 0.09); return 2.1; },
    // A flower of granite on a high stem: the photos from the air show something slim and about 4.5 m high.
    flower: () => {
      turned('stone', [[0, LOW, 0, 1.05], [0, 0.3, 0, 1.0]], GRANITE); turned('stone', [[0, 0.3, 0, 0.5], [0, 1.5, 0, 0.42], [0, 2.7, 0, 0.55]], PINK); turned('stone', [[0, 2.7, 0, 0.5], [0, 3.5, 0, 0.6], [0, 4.1, 0, 0.22]], PINK);
      for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, c = Math.cos(a), d = Math.sin(a); turned('stone', [[c * 0.3, 2.45, d * 0.3, 0.26], [c * 0.72, 3.1, d * 0.72, 0.46], [c * 0.86, 3.9, d * 0.86, 0.34], [c * 0.8, 4.4, d * 0.8, 0.1]], PINK, 6); }
      return 1.2;
    },
  };
  const reach = kinds[D.kind](), out = close(ringOf(8, reach, 0, 0, 22.5), D.name); out.keep = [[...D.at, reach + 1.2]]; return out;
}
