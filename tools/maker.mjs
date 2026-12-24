// Flat faces, boxes, beams and pictures: what everything made by hand is built of.
//
// A thing is drawn in its own directions, [s, y, o]: s to the side, y up and o out
// towards whoever looks at it. `spot(s, o)` says where that is in the town, `base`
// how high its ground lies, and `lit(p, n)` how light a corner is that faces n.
// The triangles go to `faces`, and tools/build-map.mjs puts them in the pack. The ones
// with `own` have their light in their colours already: night and street lamps do not change them.

import earcut from 'earcut';
import { look } from '../src/roomlooks.js';

export const PICTURE = [128, 128, 128];

export function maker({ spot, lit, stepOf = () => 60, faces, base = 0, own = () => false }) {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((c) => c / l); };
  // One triangle. Indoors it is cut up until every piece is small, because the light is only known at the corners.
  function tri(id, p, q, colour, n, step) {
    let far = 0, at = 0; for (let j = 0; j < 3; j++) { const d = Math.hypot(...sub(p[j], p[(j + 1) % 3])); if (d > far) { far = d; at = j; } }
    if (far > step) {
      const a = at, b = (at + 1) % 3, c = (at + 2) % 3, m = p[a].map((v, j) => (v + p[b][j]) / 2), w = q[a].map((v, j) => (v + q[b][j]) / 2);
      tri(id, [p[a], m, p[c]], [q[a], w, q[c]], colour, n, step); tri(id, [m, p[b], p[c]], [w, q[b], q[c]], colour, n, step); return;
    }
    faces.push({ own: own(), look: id, pos: p.map(([s, y, o]) => { const [x, z] = spot(s, o); return [x, y + base, z]; }), uv: q, col: p.map((c) => lit(c, n).map((l, j) => colour[j] * l)) });
  }
  // A flat face with any outline, seen from the side that `towards` points to. Its picture is measured in metres.
  function sheet(name, ring, colour, towards, holes = []) {
    const all = [ring, ...holes], pts = all.flat(); let n = unit(cross(sub(ring[1], ring[0]), sub(ring[2], ring[0])));
    for (let j = 2; Math.hypot(...n) < 0.5 && j < ring.length - 1; j++) n = unit(cross(sub(ring[j], ring[0]), sub(ring[j + 1], ring[0])));
    if (n[0] * towards[0] + n[1] * towards[1] + n[2] * towards[2] < 0) n = n.map((v) => -v);
    const big = Math.abs(n[1]) > 0.7 ? [0, 2] : Math.abs(n[0]) > Math.abs(n[2]) ? [2, 1] : [0, 1], uv = pts.map((p) => [p[big[0]], p[big[1]]]);
    const starts = []; let c = ring.length; for (const h of holes) { starts.push(c); c += h.length; }
    const idx = ring.length === 4 && !holes.length ? [0, 1, 2, 0, 2, 3] : earcut(uv.flat(), starts);
    for (let t = 0; t < idx.length; t += 3) {
      let i = [idx[t], idx[t + 1], idx[t + 2]]; const m = cross(sub(pts[i[1]], pts[i[0]]), sub(pts[i[2]], pts[i[0]])); if (Math.hypot(...m) < 1e-6) continue;
      if (m[0] * n[0] + m[1] * n[1] + m[2] * n[2] < 0) i = [i[0], i[2], i[1]];
      tri(look(name), i.map((j) => pts[j]), i.map((j) => uv[j]), colour, n, stepOf());
    }
  }
  // Walls that stand along s (at one o) or along o (at one s), a level face, and a box.
  const alongS = (name, o, s0, s1, y0, y1, colour, way) => sheet(name, [[s0, y0, o], [s1, y0, o], [s1, y1, o], [s0, y1, o]], colour, [0, 0, way]);
  const alongO = (name, s, o0, o1, y0, y1, colour, way) => sheet(name, [[s, y0, o0], [s, y0, o1], [s, y1, o1], [s, y1, o0]], colour, [way, 0, 0]);
  const level = (name, y, s0, s1, o0, o1, colour, way = 1, holes = []) => sheet(name, [[s0, y, o0], [s1, y, o0], [s1, y, o1], [s0, y, o1]], colour, [0, way, 0], holes.map(([a, b, c, d]) => [[a, y, c], [b, y, c], [b, y, d], [a, y, d]]));
  function box(name, s0, s1, y0, y1, o0, o1, colour, top = colour) {
    alongS(name, o0, s0, s1, y0, y1, colour, -1); alongS(name, o1, s0, s1, y0, y1, colour, 1); alongO(name, s0, o0, o1, y0, y1, colour, -1); alongO(name, s1, o0, o1, y0, y1, colour, 1);
    level(name, y1, s0, s1, o0, o1, top, 1); level(name, y0, s0, s1, o0, o1, colour, -1);
  }
  // A straight beam from a to b, `w` wide and `h` high.
  function beam(name, a, b, w, h, colour) {
    const d = unit(sub(b, a)), side = unit(Math.abs(d[1]) > 0.99 ? [1, 0, 0] : cross(d, [0, 1, 0])), up = unit(cross(side, d)), at = (p, i, k) => p.map((v, j) => v + side[j] * i * w / 2 + up[j] * k * h / 2);
    for (const [i, k, i2, k2, n] of [[-1, 1, 1, 1, up], [-1, -1, 1, -1, up.map((v) => -v)], [1, -1, 1, 1, side], [-1, -1, -1, 1, side.map((v) => -v)]]) sheet(name, [at(a, i, k), at(a, i2, k2), at(b, i2, k2), at(b, i, k)], colour, n);
  }
  // A picture that is fitted to its place: [s, y, o] is the middle of its lower edge, and it looks along n.
  function picture(name, [s, y, o], w, h, n, colour = PICTURE, off = 0.03) {
    const r = [n[2], 0, -n[0]].map((v) => v * w / 2), c = [s + n[0] * off, y, o + n[2] * off], at = (i, up) => [c[0] + r[0] * i, c[1] + up, c[2] + r[2] * i], p = [at(-1, 0), at(1, 0), at(1, h), at(-1, h)], q = [[0, 0], [1, 0], [1, 1], [0, 1]], step = stepOf();
    tri(look(name), [p[0], p[1], p[2]], [q[0], q[1], q[2]], colour, n, step); tri(look(name), [p[0], p[2], p[3]], [q[0], q[2], q[3]], colour, n, step);
  }
  const arc = (r, n = 12, from = 0, to = Math.PI) => [...Array(n + 1)].map((_, i) => { const a = from + (to - from) * i / n; return [-Math.cos(a) * r, Math.sin(a) * r]; });      // from left to right over the top
  return { sub, unit, tri, sheet, alongS, alongO, level, box, beam, picture, arc };
}

// What the player needs of a thing made by hand: floors to stand on, holes in the ground, and walls that count for feet
// between two heights. They go to `out.floors`, `out.holes` and `out.bars`.
export function footing({ spot, out }) {
  const cut = (ring, holes = []) => { const pts = [ring, ...holes].flat(), starts = []; let c = ring.length; for (const h of holes) { starts.push(c); c += h.length; } const idx = earcut(pts.flatMap((p) => [p[0], p.at(-1)]), starts); return [...Array(idx.length / 3)].map((_, t) => [0, 1, 2].map((j) => pts[idx[t * 3 + j]])); };
  const floor = (ring, indoors = 0, holes = []) => {           // ring of [s, y, o]
    const put = (p) => {                                     // in pieces of at most 60 m, so that each lies in or beside its own tile
      let far = 0, at = 0; for (let j = 0; j < 3; j++) { const d = Math.hypot(...p[j].map((v, i) => v - p[(j + 1) % 3][i])); if (d > far) { far = d; at = j; } }
      if (far > 60) { const [a, b, c] = [p[at], p[(at + 1) % 3], p[(at + 2) % 3]], m = a.map((v, j) => (v + b[j]) / 2); put([a, m, c]); put([m, b, c]); return; }
      out.floors.push([...p.flatMap(([s, y, o]) => { const [x, z] = spot(s, o); return [x, z, y]; }), indoors]);
    };
    cut(ring, holes).forEach(put);
  };
  const rect = (y, s0, s1, o0, o1) => [[s0, y, o0], [s1, y, o0], [s1, y, o1], [s0, y, o1]];
  const hole = (s0, s1, o0, o1) => { const p = [spot(s0, o0), spot(s1, o0), spot(s1, o1), spot(s0, o1)]; out.holes.push([p[0], p[1], p[2]], [p[0], p[2], p[3]]); };
  const opening = (ring) => { for (const t of cut(ring)) out.holes.push(t.map(([s, o]) => spot(s, o))); };                    // a hole of any shape: ring of [s, o]
  const bar = (s0, o0, s1, o1, low = -0.9, high = 90) => out.bars.push([spot(s0, o0), spot(s1, o1), low, high]);
  return { floor, rect, hole, opening, bar };
}
