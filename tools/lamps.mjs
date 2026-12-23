// Street lights. The map has no lamps, only a tag that says whether some of the
// roads are lit, so where each one stands is a guess: along every street with
// houses, and along the paths that the map calls lit, as far apart as is usual.
//
// Tall posts with an orange (sodium) lamp stand along the main streets, low ones
// with a pale green-white (mercury) lamp in the residential ones and along
// paths. Where the houses leave no room for a post, the lamp hangs on a wire.

import * as G from './geo.mjs';

export const TALL = 0, LOW = 1, HUNG = 2, BARE = 3;           // BARE is only a light: something else holds it
const KINDS = {                                              // [kind, height, metres between two]
  primary: [TALL, 8, 36], secondary: [TALL, 8, 36], tertiary: [TALL, 7.5, 34], unclassified: [TALL, 7, 38], residential: [LOW, 5, 30], living_street: [LOW, 4.5, 26], pedestrian: [LOW, 4.5, 22],
  cycleway: [LOW, 4, 30], footway: [LOW, 4, 30], path: [LOW, 4, 32],
};
const PATHS = new Set(['cycleway', 'footway', 'path']);

// `roads` are { kind, lit, name, width, line }. `free(p, r, how)` says if there is room, `wire` draws a wire between two points, and
// `tight` says if a wall is so close that nobody gets by: such a post does not stop anyone, or they would be stuck.
export function placeLamps({ roads, extra, free, block, housesNear, toEdge, groundAt, collide, tight, wire }) {
  const lamps = [], cells = new Map(), cell = (p) => [Math.floor(p[0] / 30), Math.floor(p[1] / 30)], count = { tall: 0, low: 0, hung: 0, bare: 0, dead: 0, flicker: 0, noroom: 0 };
  const alone = (p, r) => { const [i, k] = cell(p); for (let a = i - 1; a <= i + 1; a++) for (let b = k - 1; b <= k + 1; b++) for (const q of cells.get(`${a},${b}`) ?? []) if (G.dist(p, q) < r) return false; return true; };
  const luck = (p, salt) => G.hash01(Math.abs(Math.round(p[0] * 10) * 7919 + Math.round(p[1] * 10) * 104729) % 2147483647, salt);
  const put = (p, h, way, kind, fixed = null) => {
    const state = fixed ?? (luck(p, 71) < 0.05 ? 2 : luck(p, 71) < 0.11 ? 1 : 0), c = cell(p).join(); if (!cells.has(c)) cells.set(c, []); cells.get(c).push(p);
    lamps.push({ at: p, h, angle: Math.atan2(-way[0], -way[1]), kind, state }); count[['tall', 'low', 'hung', 'bare'][kind]]++; if (state) count[state === 2 ? 'dead' : 'flicker']++;
    if (kind < HUNG) block(p, 0.25);
    if (kind < HUNG && !tight(p, 0.85)) { collide([p[0] - 0.08, p[1]], [p[0] + 0.08, p[1]]); collide([p[0], p[1] - 0.08], [p[0], p[1] + 0.08]); }
  };
  for (const [p, h, way, kind] of extra) put(p, h, way, kind, 0);
  // How far it is to the first house wall from p along n, or null.
  const wallAt = (p, n, reach) => {
    let best = null;
    for (const h of housesNear(p)) if (!h.canopy) { const r = h.rings[0]; for (let i = 0; i < r.length; i++) {
      const a = r[i], b = r[(i + 1) % r.length], ex = b[0] - a[0], ez = b[1] - a[1], k = n[0] * ez - n[1] * ex; if (Math.abs(k) < 1e-6) continue;
      const d = ((a[0] - p[0]) * ez - (a[1] - p[1]) * ex) / k, u = ((a[0] - p[0]) * n[1] - (a[1] - p[1]) * n[0]) / k; if (d > 0.5 && d < reach && u >= 0 && u <= 1 && (!best || d < best)) best = d;
    } }
    return best;
  };
  const rank = Object.keys(KINDS), sorted = roads.filter((r) => KINDS[r.kind] && r.lit !== 'no' && (r.lit === 'yes' || !PATHS.has(r.kind))).sort((a, b) => rank.indexOf(a.kind) - rank.indexOf(b.kind));
  for (const r of sorted) {
    const [kind, h, gap] = KINDS[r.kind], length = r.line.slice(1).reduce((l, p, i) => l + G.dist(r.line[i], p), 0), n = Math.max(1, Math.round(length / gap)), turn = G.hash01([...(r.name ?? r.kind)].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 1e9, 7), 72) * 2 * Math.PI;
    if (length < 8) continue;
    for (let i = 0; i < n; i++) {
      let want = (i + 0.5) / n * length, j = 0; while (j < r.line.length - 2 && want > G.dist(r.line[j], r.line[j + 1])) { want -= G.dist(r.line[j], r.line[j + 1]); j++; }
      const a = r.line[j], b = r.line[j + 1], l = G.dist(a, b) || 1, way = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], c = [a[0] + way[0] * want, a[1] + way[1] * want];
      if (!alone(c, gap * 0.62)) continue;
      if (r.lit !== 'yes' && !housesNear(c).some((q) => q.rings[0].some((p) => G.dist(p, c) < 45))) continue;        // out among the fields it is dark
      let side = [-way[1], way[0]]; if (side[0] * Math.cos(turn) + side[1] * Math.sin(turn) < 0) side = [-side[0], -side[1]];      // the same side all along a street
      const spots = [0, 2.5, -2.5, 5, -5].flatMap((t) => [1, -1].flatMap((k) => [0.35, 0.9, 1.6].map((o) => ({ p: [c[0] + way[0] * t + side[0] * k * (r.width / 2 + o), c[1] + way[1] * t + side[1] * k * (r.width / 2 + o)], k, cost: Math.abs(t) + (k < 0 ? 4 : 0) + o })))).sort((x, y) => x.cost - y.cost);
      const s = spots.find((q) => free(q.p, 0.12, { road: 0.1, wall: 0.35 }));
      if (s) { put(s.p, h, [-side[0] * s.k, -side[1] * s.k], kind); continue; }
      const d = [wallAt(c, side, 16), wallAt(c, side.map((v) => -v), 16)];
      if (d[0] && d[1] && !PATHS.has(r.kind)) {
        const y = groundAt(c) + 6.6, e = [1, -1].map((k, m) => [c[0] + side[0] * k * d[m], c[1] + side[1] * k * d[m]]); wire([...e[0], y + 0.5], [c[0], c[1], y + 0.12]); wire([c[0], c[1], y + 0.12], [...e[1], y + 0.5]);
        put(c, 6.6, side, HUNG); continue;
      }
      const edge = [0.3, 0.6].flatMap((o) => [1, -1].map((k) => ({ p: [c[0] + side[0] * k * (r.width / 2 - o), c[1] + side[1] * k * (r.width / 2 - o)], k }))).find((q) => free(q.p, 0.1, { road: -0.75, wall: 0.3 }));      // on the edge of the pavement
      if (edge) put(edge.p, h, [-side[0] * edge.k, -side[1] * edge.k], kind); else count.noroom++;
    }
  }
  return { lamps, count };
}
