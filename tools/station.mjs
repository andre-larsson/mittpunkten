// Eslöv station of 1998: the hall, the tunnel under the tracks, the stairs, the
// stair houses, the platforms and the roof on the middle one.
//
// data/years/1998-station.json says where things are and how anyone knows.
// Everything here is drawn in the station's own directions: [s, y, o], where s
// runs along the tunnel, y is up and o runs along the tracks to the south.
//
// Out come triangles with a look, a colour with the light already in it, and
// what the player needs: floors, holes in the ground, and walls that only
// count at some heights.

import earcut from 'earcut';
import { maker, PICTURE } from './maker.mjs';

const WHITE = [214, 212, 202], CREAM = [206, 196, 166], RED = [104, 47, 42], BRICK = [142, 96, 80], GRANITE = [142, 138, 132], CONCRETE = [140, 138, 130], ASPHALT = [96, 95, 94];
// The tubes in the ceiling of the tunnel, as [s, does it work].
const TUBES = [[3, 1], [13, 1], [17.5, 1], [28, 1], [33, 0], [45.5, 1], [52, 1], [59, 0]];
const IRON = [42, 42, 44], TILES = [122, 64, 50], FELT = [66, 66, 70], BAND = [150, 44, 36];

export function buildStation(D, tracks, shadeOf) {
  const [cx, cz] = D.at, [ux, uz] = D.along, T = D.tunnel, TOP = D.top;
  const spot = (s, o) => [cx + ux * s - uz * o, cz + uz * s + ux * o];
  const local = ([x, z]) => [(x - cx) * ux + (z - cz) * uz, -(x - cx) * uz + (z - cz) * ux];
  const NOTES = [12.2, 44.2];                                  // someone has taped a piece of paper to the wall, twice
  const out = { tunnel: { at: D.at, along: D.along, floor: T.floor, half: T.half, low: T.low, end: T.end, stairs: D.stairs, tubes: TUBES, notes: NOTES, bench: [-15.05, 4.3], top: TOP }, faces: [], floors: [], holes: [], bars: [], spot, local };

  // -------------------------------------------------------------- light, worked out once for every corner

  const lamp = (s, y, o, colour, r) => ({ at: [s, y, o], colour, r }), DAY = [0.62, 0.66, 0.68], WARM = [0.62, 0.52, 0.3], NEON = [0.5, 0.5, 0.42];
  const mouths = [...D.stairs.map((s) => lamp(s, -0.4, 5, DAY, 3.2)), lamp(T.end + 2, -1.2, 0, [0.9, 0.95, 0.97], 6), lamp(-2.5, -0.8, 0, [0.5, 0.46, 0.38], 3)];
  const tubes = TUBES.filter((t) => t[1]).map(([s]) => lamp(s, T.low - 0.12, -1.7, s < T.tiledTo ? WARM : NEON, 2.6));
  const DIM = [0.25, 0.235, 0.175], ZONES = {
    out: null,
    tunnel: { ambient: DIM, lamps: [...tubes, ...mouths] },
    stairs: { ambient: [0.5, 0.5, 0.47], lamps: D.stairs.flatMap((s) => [lamp(s, 2.6, 8, [0.4, 0.42, 0.42], 5), lamp(s, 2, 14, [0.35, 0.37, 0.38], 4)]), deep: 0.55 },
    hall: { ambient: [0.36, 0.34, 0.3], lamps: [lamp(-1.5, 6, 0, [0.5, 0.54, 0.56], 7), lamp(-14.5, 6, 0, [0.42, 0.45, 0.46], 6), lamp(-12, 5.6, 0, [0.4, 0.3, 0.16], 4), lamp(-7.5, 5.6, 0, [0.4, 0.3, 0.16], 4), lamp(-1.2, 0.6, 0, [0.5, 0.34, 0.14], 1.8)], deep: 0.5 },
  };
  let zone = 'out';
  const inZone = (name, f) => { const was = zone; zone = name; f(); zone = was; };
  function lit(p, n) {
    const z = ZONES[zone];
    if (!z) { const [x, y, w] = [ux * n[0] - uz * n[2], n[1], uz * n[0] + ux * n[2]], l = shadeOf([x, y, w]); return [l, l, l]; }
    const c = z.ambient.slice();
    for (const m of z.lamps) {
      const v = [m.at[0] - p[0], m.at[1] - p[1], m.at[2] - p[2]], d = Math.hypot(...v) || 0.01, f = (0.3 + 0.7 * Math.max(0, (v[0] * n[0] + v[1] * n[1] + v[2] * n[2]) / d)) / (1 + (d / m.r) ** 2);
      for (let j = 0; j < 3; j++) c[j] += m.colour[j] * f;
    }
    const k = z.deep && p[1] < TOP ? 1 - z.deep * Math.min(1, (TOP - p[1]) / 3.85) : 1;                 // down the stairs it gets darker
    return c.map((v) => Math.min(1.15, v * k));
  }

  // -------------------------------------------------------------- faces

  const { sub, unit, sheet, alongS, alongO, level, box, beam, picture, arc } = maker({ spot, lit, stepOf: () => (zone === 'out' ? 60 : 1.3), faces: out.faces, own: () => zone !== 'out' });

  // -------------------------------------------------------------- what the player stands on and walks into

  const floor = (ring, indoors = 0, holes = []) => {           // ring of [s, y, o]
    const pts = [ring, ...holes].flat(), starts = []; let c = ring.length; for (const h of holes) { starts.push(c); c += h.length; }
    const idx = earcut(pts.flatMap((p) => [p[0], p[2]]), starts);
    const put = (p) => {                                     // in pieces of at most 60 m, so that each lies in or beside its own tile
      let far = 0, at = 0; for (let j = 0; j < 3; j++) { const d = Math.hypot(...sub(p[j], p[(j + 1) % 3])); if (d > far) { far = d; at = j; } }
      if (far > 60) { const [a, b, c] = [p[at], p[(at + 1) % 3], p[(at + 2) % 3]], m = a.map((v, j) => (v + b[j]) / 2); put([a, m, c]); put([m, b, c]); return; }
      out.floors.push([...p.flatMap(([s, y, o]) => { const [x, z] = spot(s, o); return [x, z, y]; }), indoors]);
    };
    for (let t = 0; t < idx.length; t += 3) put([pts[idx[t]], pts[idx[t + 1]], pts[idx[t + 2]]]);
  };
  const rect = (y, s0, s1, o0, o1) => [[s0, y, o0], [s1, y, o0], [s1, y, o1], [s0, y, o1]];
  const hole = (s0, s1, o0, o1) => { const p = [spot(s0, o0), spot(s1, o0), spot(s1, o1), spot(s0, o1)]; out.holes.push([p[0], p[1], p[2]], [p[0], p[2], p[3]]); };
  const bar = (s0, o0, s1, o1, low = -0.9, high = 90) => out.bars.push([spot(s0, o0), spot(s1, o1), low, high]);

  // -------------------------------------------------------------- the tunnel

  const W = T.half, F = T.floor, WAY = 1.25, SPRING = -1.5, DEEP = 0.3;                            // half the width of a stair, where its arch begins, and how thick the wall is
  const parts = []; { let s = 0; for (const c of D.stairs) { parts.push([s, c - 2.6, T.low, null], [c - 2.6, c + 2.6, T.high, c]); s = c + 2.6; } parts.push([s, T.end, T.low - 0.05, null]); }
  inZone('tunnel', () => {
    parts.forEach(([a, b, top, stair], n) => {
      const old = a < T.tiledTo - 0.1, name = old ? 'tile' : 'concrete', colour = old ? WHITE : [150, 148, 138];
      level('stone', F, a, b, -W, W, [128, 122, 104]); level('plaster', top, a, b, -W, W, old ? [196, 190, 166] : [140, 138, 130], -1);
      for (const way of [1, -1]) {
        const o = -W * way, arch = way < 0 && stair !== null;
        if (arch) sheet(name, [[a, F, o], [stair - WAY, F, o], ...arc(WAY).map(([x, y]) => [stair + x, SPRING + y, o]), [stair + WAY, F, o], [b, F, o], [b, top, o], [a, top, o]], colour, [0, 0, way]);
        else alongS(name, o, a, b, F, top, colour, way);
        if (old) for (const [p, q] of arch ? [[a, stair - 1.06], [stair + 1.06, b]] : [[a, b]]) alongS('plain', o + way * 0.012, p, q, -0.82, -0.74, BAND, way);
        for (const [p, q] of arch ? [[a, stair - WAY], [stair + WAY, b]] : [[a, b]]) alongS('concrete', o + way * 0.02, p, q, F, F + 0.14, [92, 88, 78], way);
      }
      const next = parts[n + 1];                             // the side of a beam, where the ceiling goes up or down
      if (next && next[2] !== top) { const up = next[2] > top, both = [Math.min(top, next[2]), Math.max(top, next[2])]; alongO(old ? 'tile' : 'concrete', b, -W, W, ...both, colour, up ? 1 : -1); if (old) alongO('plain', b + (up ? 0.012 : -0.012), -W, W, both[0] + 0.12, both[0] + 0.2, BAND, up ? 1 : -1); }
    });
    for (const [s, works] of TUBES) { const dead = !works; ZONES.tunnel.ambient = dead ? DIM : [1.1, 1.05, 0.85]; box('plain', s - 0.6, s + 0.6, T.low - 0.13, T.low - 0.05, -1.78, -1.62, dead ? [120, 118, 104] : [250, 246, 226]); }
    ZONES.tunnel.ambient = DIM;
    picture('steeldoor', [3.3, F + 0.02, -W], 1.8, 2.1, [0, 0, 1]); picture('luggage', [3.3, F + 2.16, -W], 1.3, 0.26, [0, 0, 1]);      // the closed tunnel for luggage and mail
    for (const s of NOTES) picture('note', [s, F + 1.32, -W], 0.3, 0.42, [0, 0, 1]);
    for (const o of [-1, 1]) alongO('brick', 0, o < 0 ? -W : 1.9, o < 0 ? -1.9 : W, F, T.low, BRICK, 1);
  });
  floor(rect(F, 0, T.end + 0.6, -W, W), 1);
  bar(0, -W, T.end, -W, -90, -0.6);
  { let s = 0; for (const c of D.stairs) { bar(s, W, c - WAY, W, -90, -0.6); s = c + WAY; } bar(s, W, T.end, W, -90, -0.6); }

  // The mouth in the east, and the slab over the last metres.
  const E = T.end, wide = 6;
  for (const k of [-1, 1]) { alongO('concrete', E, k < 0 ? -wide : W, k < 0 ? -W : wide, F - 0.6, 0.95, CONCRETE, 1); alongS('concrete', k * W, E - 0.35, E, F, T.low - 0.05, CONCRETE, -k); bar(E, k * W, E, k * wide, -90, 90); }
  alongO('concrete', E, -W, W, T.low - 0.05, 0.95, CONCRETE, 1); alongO('concrete', E - 0.25, -wide, wide, 0, 0.95, CONCRETE, -1); level('concrete', 0.95, E - 0.25, E, -wide, wide, GRANITE); bar(E - 0.12, -W, E - 0.12, W);
  level('asphalt', 0.03, 62.6, E - 0.2, -wide - 0.3, wide + 0.3, [104, 98, 92]); floor(rect(0.03, 62.6, E, -wide - 0.3, wide + 0.3)); hole(62.9, E + 0.1, -wide, wide);
  picture('trains', [E, T.low + 0.35, 0], 1.7, 0.4, [1, 0, 0]);

  // -------------------------------------------------------------- the stairs up to the platforms, and the houses over them

  const STEPS = 24, RISE = (TOP - F) / STEPS, RUN = 0.32, FOOT = W + 0.1, HEAD = FOOT + STEPS * RUN, END = 13.1, EAVE = 3.3, RIDGE = 4.35, HALF = 1.55;
  const steps = (put) => { for (let i = 0; i < STEPS; i++) put(i * RUN, F + i * RISE, F + (i + 1) * RISE); };
  for (const c of D.stairs) {
    inZone('stairs', () => {
      steps((d, y0, y1) => { alongS('concrete', FOOT + d, c - WAY, c + WAY, y0, y1, [120, 116, 104], -1); level('concrete', y1, c - WAY, c + WAY, FOOT + d, FOOT + d + RUN, [152, 148, 136]); });
      level('stone', F, c - WAY, c + WAY, W, FOOT, [128, 122, 104]); level('asphalt', TOP, c - WAY, c + WAY, HEAD, END, ASPHALT);
      for (const k of [-1, 1]) {
        const s = c + k * WAY;
        sheet('tile', [[s, F, W], [s, F, FOOT], [s, TOP, HEAD], [s, TOP, END], [s, 1.15, END], [s, 1.15, W + DEEP], [s, SPRING, W + DEEP], [s, SPRING, W]], WHITE, [-k, 0, 0]);
        alongO('panel', s, W + DEEP, END, 1.15, EAVE, WHITE, -k); alongO('plain', s - k * 0.02, W + DEEP, END, 1.12, 1.2, [170, 168, 158], -k);
        for (let n = 0; n < 8; n++) picture('panes', [s, 1.72, W + 1.15 + n * 1.26], 1.08, 1.2, [-k, 0, 0]);
        beam('plain', [s - k * 0.09, F + 0.95, FOOT + 0.2], [s - k * 0.09, TOP + 0.95, HEAD + 0.1], 0.06, 0.07, IRON); beam('plain', [s - k * 0.09, TOP + 0.95, HEAD + 0.1], [s - k * 0.09, TOP + 0.95, END - 0.4], 0.06, 0.07, IRON);
        sheet('panel', [[s, EAVE, W + DEEP], [s, EAVE, END], [c, RIDGE - 0.14, END], [c, RIDGE - 0.14, W + DEEP]], WHITE, [-k, -0.5, 0]);
      }
      const a = arc(WAY); for (let i = 0; i < a.length - 1; i++) sheet('tile', [[c + a[i][0], SPRING + a[i][1], W], [c + a[i + 1][0], SPRING + a[i + 1][1], W], [c + a[i + 1][0], SPRING + a[i + 1][1], W + DEEP], [c + a[i][0], SPRING + a[i][1], W + DEEP]], WHITE, [-a[i][0] - a[i + 1][0], -a[i][1] - a[i + 1][1], 0]);
      const o = W + DEEP;                                    // the end wall over the arch, seen from the stairs
      sheet('tile', [[c - WAY, SPRING, o], ...a.map(([x, y]) => [c + x, SPRING + y, o]), [c + WAY, 1.15, o], [c - WAY, 1.15, o]], WHITE, [0, 0, 1]);
      sheet('panel', [[c - WAY, 1.15, o], [c + WAY, 1.15, o], [c + WAY, EAVE, o], [c, RIDGE - 0.14, o], [c - WAY, EAVE, o]], WHITE, [0, 0, 1]); picture('panes', [c, 1.8, o], 1.5, 1.05, [0, 0, 1]);
      for (let q = 4; q < END; q += 2.2) beam('plain', [c - WAY, EAVE, q], [c + WAY, EAVE, q], 0.1, 0.14, WHITE);
      ZONES.stairs.ambient = [1, 1, 0.95]; box('plain', c - 0.05, c + 0.05, EAVE - 0.14, EAVE - 0.08, 6.4, 7.6, [240, 240, 230]); ZONES.stairs.ambient = [0.5, 0.5, 0.47];
      sheet('panel', [[c - WAY, TOP + 2.25, END - 0.12], [c + WAY, TOP + 2.25, END - 0.12], [c + WAY, EAVE, END - 0.12], [c, RIDGE - 0.14, END - 0.12], [c - WAY, EAVE, END - 0.12]], WHITE, [0, 0, -1]);
    });
    const N = W - 0.2;                                       // outside
    for (const k of [-1, 1]) {
      const s = c + k * HALF; alongO('panel', s, N, END, TOP, EAVE, RED, k); alongO('concrete', s + k * 0.02, N, END, TOP, TOP + 0.2, CONCRETE, k);
      for (let n = 0; n < 8; n++) picture('darkpanes', [s, 1.72, W + 1.15 + n * 1.26], 1.08, 1.2, [k, 0, 0]);
      const low = EAVE - 0.3; sheet('rooftile', [[c + k * 2, low, N - 0.4], [c + k * 2, low, END + 0.45], [c, RIDGE, END + 0.45], [c, RIDGE, N - 0.4]], TILES, [k * 0.5, 1, 0]);
      sheet('boards', [[c + k * 2, low - 0.04, N - 0.4], [c + k * 2, low - 0.04, END + 0.45], [c, RIDGE - 0.04, END + 0.45], [c, RIDGE - 0.04, N - 0.4]], RED.map((v) => v * 0.7), [0, -1, 0]);
      for (const q of [N - 0.4, END + 0.45]) beam('plain', [c + k * 2.02, low - 0.06, q], [c, RIDGE - 0.02, q], 0.07, 0.2, RED);
      alongS('plain', END, Math.min(c + k * WAY, s), Math.max(c + k * WAY, s), TOP, EAVE, RED, 1); alongO('plain', c + k * WAY, END - 0.12, END, TOP, TOP + 2.25, RED, -k);
      bar(c + k * 1.4, W, c + k * 1.4, END, -90, 90);
    }
    sheet('panel', [[c - HALF, TOP, N], [c + HALF, TOP, N], [c + HALF, EAVE, N], [c, RIDGE - 0.1, N], [c - HALF, EAVE, N]], RED, [0, 0, -1]); picture('darkpanes', [c, 1.8, N], 1.5, 1.05, [0, 0, -1]);
    sheet('panel', [[c - HALF, TOP + 2.25, END], [c + HALF, TOP + 2.25, END], [c + HALF, EAVE, END], [c, RIDGE - 0.1, END], [c - HALF, EAVE, END]], RED, [0, 0, 1]); level('plain', TOP + 2.25, c - WAY, c + WAY, END - 0.12, END, RED, -1);
    picture('exit', [c, TOP + 2.33, END], 1.3, 0.32, [0, 0, 1]);
    bar(c - 1.4, N + 0.1, c + 1.4, N + 0.1);
    floor([[c - 1.4, F, W], [c + 1.4, F, W], [c + 1.4, F, FOOT], [c + 1.4, TOP, HEAD], [c - 1.4, TOP, HEAD], [c - 1.4, F, FOOT]].slice(0, 3).concat([[c - 1.4, F, FOOT]]), 1);
    floor([[c - 1.4, F, FOOT], [c + 1.4, F, FOOT], [c + 1.4, TOP, HEAD], [c - 1.4, TOP, HEAD]], 1);
    hole(c - 1.4, c + 1.4, W + 0.05, HEAD + 0.1);
  }

  // -------------------------------------------------------------- the platforms: between the tracks, with a slope at each end

  const course = new Map(tracks.map((t) => [t.id, t.line.map(local).sort((a, b) => a[1] - b[1])]));
  const trackAt = (id, o) => { const l = course.get(id); if (!l) throw new Error(`the platforms need track ${id}`); const n = Math.max(1, Math.min(l.length - 1, l.findIndex((p) => p[1] >= o) < 0 ? l.length - 1 : l.findIndex((p) => p[1] >= o))), [a, b] = [l[n - 1], l[n]]; return a[0] + (b[0] - a[0]) * (o - a[1]) / (b[1] - a[1] || 1); };
  out.onPlatform = (p) => { const [s, o] = local(p); return D.platforms.some((P) => { const [a, b] = P.s ?? [trackAt(P.west, o) + D.clear, trackAt(P.east, o) - D.clear]; return o > P.from && o < P.to && s > a - 1 && s < b + 1; }); };
  for (const P of D.platforms) {
    const edge = (o) => (P.s ? P.s : [trackAt(P.west, o) + D.clear, trackAt(P.east, o) - D.clear]), os = [P.from, P.from + 6]; for (let o = P.from + 16; o < P.to - 8; o += 10) os.push(o); os.push(P.to - 6, P.to);
    const y = (o) => (o === P.from || o === P.to ? 0.05 : TOP), rows = os.map((o) => ({ o, y: y(o), e: edge(o) })), flat = rows.slice(1, -1), stair = D.stairs.find((c) => c > flat[0].e[0] && c < flat[0].e[1]);
    const ring = (d) => [...flat.map((r) => [r.e[0] + d, TOP, r.o]), ...flat.slice().reverse().map((r) => [r.e[1] - d, TOP, r.o])], gap = (h) => rect(TOP, stair - h, stair + h, W, HEAD);
    sheet('asphalt', ring(0.4), ASPHALT, [0, 1, 0], [gap(WAY)]); floor(ring(0), 0, [gap(1.4)]);
    for (let n = 0; n < rows.length - 1; n++) {
      const [a, b] = [rows[n], rows[n + 1]], slope = a.y !== b.y;
      if (slope) { const r = [[a.e[0] + 0.4, a.y, a.o], [a.e[1] - 0.4, a.y, a.o], [b.e[1] - 0.4, b.y, b.o], [b.e[0] + 0.4, b.y, b.o]]; sheet('asphalt', r, ASPHALT, [0, 1, 0]); floor([[a.e[0], a.y, a.o], [a.e[1], a.y, a.o], [b.e[1], b.y, b.o], [b.e[0], b.y, b.o]]); }
      for (const [i, k] of [[0, -1], [1, 1]]) {
        sheet('concrete', [[a.e[i], a.y, a.o], [b.e[i], b.y, b.o], [b.e[i] - k * 0.4, b.y, b.o], [a.e[i] - k * 0.4, a.y, a.o]], [158, 155, 146], [0, 1, 0]);
        sheet('concrete', [[a.e[i], -0.6, a.o], [b.e[i], -0.6, b.o], [b.e[i], b.y, b.o], [a.e[i], a.y, a.o]], [120, 116, 106], [k, 0, 0]);
      }
    }
  }

  // The roof on the middle platform: one row of posts with arms to four sides.
  {
    const R = D.roof, c = (R.s[0] + R.s[1]) / 2, half = (R.s[1] - R.s[0]) / 2, low = 4.85, high = 5.45, n = 12, gap = (R.to - R.from - 5) / (n - 1), under = (x) => high - (high - low) * Math.abs(x) / half - 0.2;
    for (const k of [-1, 1]) {
      const s = c + k * half; sheet('asphalt', [[s, low, R.from], [s, low, R.to], [c, high, R.to], [c, high, R.from]], FELT, [k * 0.1, 1, 0]); sheet('boards', [[s, low - 0.12, R.from], [s, low - 0.12, R.to], [c, high - 0.12, R.to], [c, high - 0.12, R.from]], [104, 62, 54], [0, -1, 0]);
      alongO('plain', s, R.from, R.to, low - 0.26, low + 0.03, RED, k); alongO('plain', s, R.from, R.to, low - 0.26, low - 0.1, RED, -k);
      for (const x of [0.52, 0.95]) beam('plain', [c + k * half * x, under(half * x) + 0.02, R.from], [c + k * half * x, under(half * x) + 0.02, R.to], 0.14, 0.2, RED);
    }
    for (const [o, way] of [[R.from, -1], [R.to, 1]]) { sheet('plain', [[c - half, low - 0.26, o], [c, high - 0.3, o], [c + half, low - 0.26, o], [c + half, low + 0.03, o], [c, high + 0.03, o], [c - half, low + 0.03, o]], RED, [0, 0, way]); picture('eslov', [c, 4.05, o - way * 0.4], 2.2, 0.55, [0, 0, way]); }
    beam('plain', [c, high - 0.42, R.from + 0.2], [c, high - 0.42, R.to - 0.2], 0.24, 0.34, RED);
    for (let i = 0; i < n; i++) {
      const o = R.from + 2.5 + i * gap, bow = [[0, 3.1], [0.55, 3.95], [1.35, 4.5], [2.4, 4.86]];
      box('plain', c - 0.18, c + 0.18, TOP, high - 0.5, o - 0.18, o + 0.18, RED); box('concrete', c - 0.24, c + 0.24, TOP, TOP + 0.35, o - 0.24, o + 0.24, CONCRETE);
      for (const k of [-1, 1]) {
        beam('plain', [c, high - 0.36, o], [c + k * half * 0.98, low - 0.16, o], 0.2, 0.24, RED);
        for (let j = 0; j < 3; j++) { beam('plain', [c + k * bow[j][0], bow[j][1], o], [c + k * bow[j + 1][0], bow[j + 1][1], o], 0.18, 0.2, RED); beam('plain', [c, bow[j][1], o + k * bow[j][0]], [c, bow[j + 1][1] + 0.06, o + k * bow[j + 1][0]], 0.18, 0.2, RED); }
      }
      bar(c - 0.24, o, c + 0.24, o); bar(c, o - 0.24, c, o + 0.24);
    }
  }

  // -------------------------------------------------------------- the hall

  const A = -16, B = 0, OUT = 6.5, IN = 6.1, a0 = A + 0.3, b0 = B - 0.3, HALL_EAVE = 8.2, PEAK = 12.4, SILL = 4.2, BIG = 3.6, SW = 1.9, S0 = -STEPS * RUN, KIOSK = -6.6, KTOP = 3.6;
  const vault = arc(1, 16).map(([x, y]) => [x * IN, 5.2 + y * 4.4]), pane = arc(BIG, 14).map(([x, y]) => [x, SILL + y]);
  inZone('hall', () => {
    level('stone', TOP, a0, b0, -IN, IN, [150, 146, 136], 1, [[S0, b0, -SW, SW]]);
    steps((d, y0, y1) => { const s = -d; alongO('concrete', s, -SW, SW, y0, y1, [120, 114, 104], 1); level('concrete', y1, s - RUN, s, -SW, SW, [150, 144, 132]); });
    for (const k of [-1, 1]) {
      // Beside the stairs: brick boxes with a frieze.
      sheet('brick', [[S0, TOP, k * SW], [B, F, k * SW], [B, KTOP, k * SW], [KIOSK, KTOP, k * SW], [KIOSK, TOP, k * SW]], BRICK, [0, 0, -k]);
      alongS('brick', k * 4.6, KIOSK, b0, TOP, KTOP, BRICK, k); alongO('brick', KIOSK, Math.min(k * SW, k * 4.6), Math.max(k * SW, k * 4.6), TOP, KTOP, BRICK, -1); level('stone', KTOP, KIOSK, b0, Math.min(k * SW, k * 4.6), Math.max(k * SW, k * 4.6), GRANITE);
      alongS('frieze', k * 4.6 + k * 0.012, KIOSK, b0, KTOP - 0.5, KTOP - 0.08, PICTURE, k); alongO('frieze', KIOSK - 0.012, Math.min(k * SW, k * 4.6), Math.max(k * SW, k * 4.6), KTOP - 0.5, KTOP - 0.08, PICTURE, -1); alongS('frieze', k * SW - k * 0.012, KIOSK, b0, KTOP - 0.5, KTOP - 0.08, PICTURE, -k);
      box('stone', KIOSK - 0.5, KIOSK, TOP, TOP + 1.75, k * 3.25 - 0.45, k * 3.25 + 0.45, GRANITE); box('stone', KIOSK - 0.75, KIOSK - 0.5, TOP, TOP + 0.75, k * 3.25 - 0.45, k * 3.25 + 0.45, GRANITE);      // a drinking fountain
      for (const [p, q] of [[[S0 - 0.1, TOP + 0.95], [KIOSK, TOP + 0.95]]]) beam('plain', [p[0], p[1], k * SW], [q[0], q[1], k * SW], 0.06, 0.07, IRON);
      beam('plain', [S0 + 0.3, TOP + 0.8, k * (SW - 0.1)], [B - 0.2, F + 1, k * (SW - 0.1)], 0.06, 0.08, [92, 58, 36]);
      // The long walls: brick below, plaster above, and two arches each.
      alongS('brick', k * IN, a0, b0, TOP, 2.6, BRICK, -k); alongS('plaster', k * IN, a0, b0, 2.6, 5.2, CREAM, -k); alongS('stone', k * (IN - 0.02), a0, b0, 2.54, 2.66, GRANITE, -k);
      for (const [s, what, sign] of k < 0 ? [[-12.2, 'ticket', 'tickets'], [-4, 'door', 'luggage']] : [[-12.2, 'door', 'waiting'], [-4, 'door', 'toilets']]) {
        const r = 1.75; sheet('plaster', [[s - r, TOP, k * (IN - 0.03)], ...arc(r, 10).map(([x, y]) => [s + x, 2.75 + y, k * (IN - 0.03)]), [s + r, TOP, k * (IN - 0.03)]], CREAM.map((v) => v * 0.62), [0, 0, -k]);
        if (what === 'ticket') picture('ticket', [s, TOP + 0.02, k * (IN - 0.05)], 3.1, 2.3, [0, 0, -k]); else picture('door', [s, TOP + 0.02, k * (IN - 0.05)], 1.7, 2.35, [0, 0, -k]);
        picture(sign, [s, TOP + 2.55, k * (IN - 0.05)], 1.7, 0.36, [0, 0, -k]);
      }
      for (const s of [a0, b0]) { const way = s === a0 ? 1 : -1;                                       // the thirds of the great windows
        box('plain', Math.min(s, s + way * 0.1), Math.max(s, s + way * 0.1), SILL, SILL + 3.3, k * 1.25 - 0.09, k * 1.25 + 0.09, [58, 48, 42]); }
      bar(a0, k * IN, b0, k * IN); bar(KIOSK, k * SW, b0, k * SW); bar(KIOSK, k * SW, KIOSK, k * 4.6); bar(KIOSK, k * 4.6, b0, k * 4.6); bar(b0, k * SW, b0, k * IN); bar(S0, k * SW, KIOSK, k * SW); bar(KIOSK, k * SW, B, k * SW, -90, -0.9); bar(KIOSK - 0.75, k * 3.25 - 0.45, KIOSK - 0.75, k * 3.25 + 0.45);
      box('panel', a0 + 0.1, a0 + 0.62, TOP + 0.42, TOP + 0.5, k * 4.3 - 1, k * 4.3 + 1, [196, 192, 180]); box('panel', a0 + 0.06, a0 + 0.14, TOP + 0.5, TOP + 1.05, k * 4.3 - 1, k * 4.3 + 1, [196, 192, 180]); box('plain', a0 + 0.14, a0 + 0.56, TOP, TOP + 0.42, k * 4.3 - 0.9, k * 4.3 - 0.82, WHITE); box('plain', a0 + 0.14, a0 + 0.56, TOP, TOP + 0.42, k * 4.3 + 0.82, k * 4.3 + 0.9, WHITE);
      bar(a0 + 0.6, k * 4.3 - 1, a0 + 0.6, k * 4.3 + 1);
    }
    // The two ends: a great arched window high up in each.
    const end = (s, way) => {
      sheet('plaster', [[s, SILL, -IN], [s, SILL, -BIG], ...pane.slice(1, -1).map(([x, y]) => [s, y, x]), [s, SILL, BIG], [s, SILL, IN], ...vault.slice().reverse().map(([x, y]) => [s, y, x])], CREAM, [way, 0, 0]);
      const was = ZONES.hall.ambient; ZONES.hall.ambient = [0.95, 0.97, 0.98]; sheet('skylight', pane.map(([x, y]) => [s, y, x]), [170, 178, 180], [way, 0, 0]); ZONES.hall.ambient = was;
      alongO('stone', s + way * 0.02, -IN, IN, SILL - 0.14, SILL, GRANITE, way);
    };
    end(a0, 1); end(b0, -1);
    alongO('brick', b0, -SW, SW, T.low, SILL, BRICK, -1); for (const k of [-1, 1]) alongO('brick', b0, Math.min(k * SW, k * IN), Math.max(k * SW, k * IN), TOP, SILL, BRICK, -1);
    alongO('frieze', b0 - 0.012, -SW, SW, 0.35, 0.95, PICTURE, -1); alongO('plaster', b0 - 0.012, -SW, SW, T.low, 0.1, CREAM, -1); alongO('plaster', b0 - 0.012, -SW, SW, 3.0, SILL - 0.14, CREAM, -1); level('concrete', T.low, b0, B, -SW, SW, CONCRETE, -1);
    picture('clock', [b0, 3.1, 0], 0.85, 0.85, [-1, 0, 0]); picture('trains', [b0, 1.5, 0], 1.9, 0.42, [-1, 0, 0]);
    beam('plain', [S0 - 0.1, TOP + 0.95, 0], [B - 0.2, F + 1.05, 0], 0.06, 0.08, [92, 58, 36]); for (let i = 0; i <= 8; i++) { const s = S0 - 0.1 + i * 0.93, y = TOP - Math.max(0, s - S0) / RUN * RISE; box('plain', s - 0.03, s + 0.03, y - 0.05, y + 0.95, -0.03, 0.03, IRON); }
    bar(S0 - 0.1, 0, B - 0.2, 0, -90, 90);
    // The street end: three doors, the middle one open.
    sheet('brick', [[a0, TOP, -IN], [a0, TOP, -0.85], [a0, TOP + 2.45, -0.85], [a0, TOP + 2.45, 0.85], [a0, TOP, 0.85], [a0, TOP, IN], [a0, SILL - 0.14, IN], [a0, SILL - 0.14, -IN]], BRICK, [1, 0, 0]);
    for (const k of [-1, 1]) { picture('door', [a0, TOP + 0.02, k * 2.6], 1.7, 2.35, [1, 0, 0]); alongS('stone', k * 0.85, A, a0, TOP, TOP + 2.45, GRANITE, -k); picture('door', [a0 + 0.03 + 0.42, TOP + 0.02, k * 0.88], 0.84, 2.35, [0, 0, -k]); }
    level('stone', TOP, A, a0, -0.85, 0.85, GRANITE); level('stone', TOP + 2.45, A, a0, -0.85, 0.85, GRANITE, -1);
    // The vault and its ribs.
    for (let i = 0; i < vault.length - 1; i++) {
      const [p, q] = [vault[i], vault[i + 1]], n = [0, -(p[1] + q[1]) / 2 + 5, -(p[0] + q[0]) / 2]; sheet('plaster', [[a0, p[1], p[0]], [b0, p[1], p[0]], [b0, q[1], q[0]], [a0, q[1], q[0]]], CREAM, n);
      for (let s = a0 + 1.4; s < b0 - 0.5; s += 1.8) { const d = 0.14, k = (v) => [v[0] * (1 - d / IN), v[1] - d * Math.max(0, (v[1] - 5.2) / 4.4)], [u, w] = [k(p), k(q)]; sheet('plaster', [[s - 0.1, u[1], u[0]], [s + 0.1, u[1], u[0]], [s + 0.1, w[1], w[0]], [s - 0.1, w[1], w[0]]], CREAM.map((v) => v * 0.86), n); for (const e of [-0.1, 0.1]) sheet('plaster', [[s + e, p[1], p[0]], [s + e, q[1], q[0]], [s + e, w[1], w[0]], [s + e, u[1], u[0]]], CREAM.map((v) => v * 0.72), [e, 0, 0]); }
    }
    for (const s of [-12, -7.5]) { box('plain', s - 0.015, s + 0.015, 6.1, 9.5, -0.015, 0.015, IRON); const was = ZONES.hall.ambient; ZONES.hall.ambient = [1, 0.9, 0.66]; box('plain', s - 0.2, s + 0.2, 5.5, 6.1, -0.2, 0.2, [244, 226, 170], IRON); ZONES.hall.ambient = was; }
  });
  floor(rect(TOP, a0, b0, -IN, IN), 1, [rect(TOP, S0, b0, -SW, SW)]); floor([[S0, TOP, -SW], [B, F, -SW], [B, F, SW], [S0, TOP, SW]], 1); floor(rect(TOP, A - 1.8, a0, -4.1, 4.1));
  hole(S0 - 0.1, B + 0.2, -SW - 0.1, SW + 0.1);

  // Outside: the gable to the street and the one to the tracks, the roof, the steps and the canopy.
  const gable = (s) => [[s, -0.4, -OUT], [s, -0.4, OUT], [s, HALL_EAVE, OUT], [s, PEAK - 0.05, 0], [s, HALL_EAVE, -OUT]];
  sheet('brick', gable(A), BRICK, [-1, 0, 0], [[[A, TOP, -0.85], [A, TOP, 0.85], [A, TOP + 2.45, 0.85], [A, TOP + 2.45, -0.85]]]); sheet('brick', gable(B), BRICK, [1, 0, 0]);
  for (const [s, way, sill] of [[A, -1, 4.6], [B, 1, SILL]]) {
    const r = 3.4, d = s + way * 0.03, p = arc(r, 14), q = arc(r + 0.32, 14); sheet('archglass', p.map(([x, y]) => [d, sill + y, x]), PICTURE, [way, 0, 0]);
    for (let i = 0; i < p.length - 1; i++) sheet('stone', [[d + way * 0.03, sill + p[i][1], p[i][0]], [d + way * 0.03, sill + p[i + 1][1], p[i + 1][0]], [d + way * 0.03, sill + q[i + 1][1], q[i + 1][0]], [d + way * 0.03, sill + q[i][1], q[i][0]]], BRICK.map((v) => v * 0.8), [way, 0, 0]);
    box('stone', Math.min(s, s + way * 0.12), Math.max(s, s + way * 0.12), sill - 0.22, sill, -r - 0.3, r + 0.3, GRANITE);
    picture('clock', [s, way < 0 ? 9.6 : 9.4, 0], 0.95, 0.95, [way, 0, 0], PICTURE, 0.05); picture(way < 0 ? 'year' : 'eslov', [s, way < 0 ? 8.75 : 8.5, 0], way < 0 ? 2.6 : 2, way < 0 ? 0.6 : 0.5, [way, 0, 0], PICTURE, 0.05);
  }
  for (const k of [-1, 1]) {
    alongS('brick', k * OUT, A, B, 5, HALL_EAVE, BRICK, k); picture('door', [A, TOP + 0.02, k * 2.6], 1.7, 2.35, [-1, 0, 0]);
    const e = k * (OUT + 0.5), y = HALL_EAVE - 0.33; sheet('rooftile', [[A - 0.4, y, e], [B + 0.4, y, e], [B + 0.4, PEAK, 0], [A - 0.4, PEAK, 0]], TILES, [0, 1, k * 0.5]); sheet('boards', [[A - 0.4, y - 0.06, e], [B + 0.4, y - 0.06, e], [B + 0.4, PEAK - 0.06, 0], [A - 0.4, PEAK - 0.06, 0]], [70, 52, 44], [0, -1, 0]);
    for (const s of [A - 0.4, B + 0.4]) beam('plain', [s, y - 0.05, e], [s, PEAK - 0.02, 0], 0.08, 0.24, [84, 52, 42]);
    for (const q of [2.2, 5.1]) picture('archglass', [B, 1.6, k * q], 1.1, 1.9, [1, 0, 0]);
  }
  box('plain', A - 2.2, A, 4.02, 4.26, -4.1, 4.1, [66, 74, 68], FELT); for (const k of [-1, 1]) beam('plain', [A - 2.1, 4.2, k * 3], [A, 5.6, k * 3], 0.05, 0.05, IRON);
  const street = -0.12, n = 6, rise = (TOP - street) / n; level('stone', TOP, A - 1.8, A, -4.1, 4.1, GRANITE);
  for (let i = 0; i < n; i++) { const s = A - 1.8 - (n - i) * 0.32; alongO('stone', s, -4.1, 4.1, street + i * rise - (i ? 0 : 0.2), street + (i + 1) * rise, GRANITE.map((v) => v * 0.9), -1); level('stone', street + (i + 1) * rise, s, s + 0.32, -4.1, 4.1, GRANITE); for (const k of [-1, 1]) alongS('stone', k * 4.1, s, A - 1.8, street + i * rise - 0.3, street + (i + 1) * rise, GRANITE, k); }
  floor([[A - 1.8 - n * 0.32, street, -4.1], [A - 1.8, TOP, -4.1], [A - 1.8, TOP, 4.1], [A - 1.8 - n * 0.32, street, 4.1]]);

  // -------------------------------------------------------------- the rest of the station house, for the ordinary walls and roofs

  const R = (s0, s1, o0, o1) => [spot(s0, o0), spot(s1, o0), spot(s1, o1), spot(s0, o1)], up = [-ux, -uz];
  out.outline = [[-16, -26.4], [-4, -26.4], [-4, -16], [0, -16], [0, 16], [-4, 16], [-4, 30.9], [-16, 30.9], [-16, 7.9], [-18.8, 7.9], [-18.8, 4.2], [-16, 4.2], [-16, -4.2], [-18.8, -4.2], [-18.8, -7.9], [-16, -7.9]].map(([s, o]) => spot(s, o));
  out.house = [
    { wall: 5.5, rise: 2.6, roof: 'gable', rings: [R(-16, -4, 6.5, 30.9)] }, { wall: 5.5, rise: 2.6, roof: 'gable', rings: [R(-16, -4, -26.4, -6.5)] },
    { wall: 5.4, rise: 1.7, roof: 'shed', up, rings: [R(-4, 0, 6.5, 16)] }, { wall: 5.4, rise: 1.7, roof: 'shed', up, rings: [R(-4, 0, -16, -6.5)] },
    { wall: 5.3, rise: 1.9, roof: 'across', rings: [R(-18.8, -16, 4.2, 7.9)] }, { wall: 5.3, rise: 1.9, roof: 'across', rings: [R(-18.8, -16, -7.9, -4.2)] },
  ];
  out.outline.forEach((p, i) => { const q = out.outline[(i + 1) % out.outline.length], [a, b] = [local(p), local(q)]; if (Math.abs(a[0] - A) < 0.1 && Math.abs(b[0] - A) < 0.1 && Math.abs(a[1]) < 4.3 && Math.abs(b[1]) < 4.3) { bar(A + 0.15, -4.2, A + 0.15, -0.85); bar(A + 0.15, 0.85, A + 0.15, 4.2); } else out.bars.push([p, q, -0.9, 90]); });
  return out;
}
