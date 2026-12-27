// The cemeteries as they were in 1998: which quarters had graves, which way their rows ran, the
// hedges between them, the gravel, the broad paths and the trees round it all.
//
// data/years/1998-graves.json has every quarter, read off the aerial photo of 1998, and says how anyone
// knows. Single stones cannot be seen in it, so where a stone stands in its row is a guess, and so is its
// size. Nothing is drawn here: tools/build-map.mjs lays the ground, the hedges, the walls and the trees,
// and tools/things.mjs sets the stones.

import * as G from './geo.mjs';

// Every stone, hedge, path, patch of ground and tree of one cemetery.
export function layGraves(yard) {
  const out = { stones: [], hedges: [], grounds: [], paths: yard.paths ?? [], trees: [], bushes: [], walls: yard.walls ?? [] };
  const luck = (p, salt) => G.hash01(Math.abs(Math.round(p[0] * 10) * 7919 + Math.round(p[1] * 10) * 104729) % 2147483647, salt);
  for (const q of yard.quarters) {
    // A quarter has directions of its own: s along `along`, o to the right of it. Its rows run along s, or along o if `turn` is set.
    const { at, along: [ux, uz] } = yard.frames[q.frame], spot = ([s, o]) => [at[0] + ux * s - uz * o, at[1] + uz * s + ux * o], way = ([s, o]) => [ux * s - uz * o, uz * s + ux * o];
    const flip = (a, b) => (q.turn ? [b, a] : [a, b]), as = q.ring.map((p) => p[q.turn ? 1 : 0]), a0 = Math.min(...as), a1 = Math.max(...as), rows = [];
    // `rows` are single rows that look towards higher numbers, or towards lower ones if `back` is set. `pairs` are hedges with a row on either side,
    // and with `middle` two more rows stand back to back halfway to the next hedge.
    for (const b of q.rows ?? []) rows.push([b, q.back ? -1 : 1]);
    for (const [i, b] of (q.pairs ?? []).entries()) { rows.push([b - 0.75, -1], [b + 0.75, 1]); const next = q.pairs[i + 1]; if (q.middle && next) rows.push([(b + next) / 2 - 0.4, -1], [(b + next) / 2 + 0.4, 1]); }
    for (const [b, k] of rows) for (let n = 0; a0 + 0.8 + n * q.each < a1 - 0.5; n++) {
      const here = flip(a0 + 0.8 + n * q.each, b), p = spot(here); if (!G.pointInRing(here, q.ring)) continue;
      if (luck(p, 26) < (q.share ?? 1)) out.stones.push({ p, out: way(flip(0, k)), size: q.size ?? 'old' });
      if (q.between) out.bushes.push([...spot(flip(a0 + 0.8 + (n + 0.5) * q.each, b)), q.between]);
    }
    for (const b of [...(q.hedges ?? []), ...(q.pairs ?? [])]) for (const [a, c] of inside(flip, q.ring, b, a0, a1)) out.hedges.push({ line: [spot(flip(a, b)), spot(flip(c, b))], height: q.high ?? 1 });
    for (const line of q.lines ?? []) out.hedges.push({ line: line.map(spot), height: q.high ?? 1 });
    if (q.gravel) out.grounds.push(q.ring.map(spot));
  }
  for (const [x, z, turn = 0] of (yard.single ?? []).map((s) => (Array.isArray(s) ? s : s.at))) out.stones.push({ p: [x, z], out: [Math.sin(turn), Math.cos(turn)], size: 'family' });
  for (const h of yard.hedges ?? []) out.hedges.push(h);
  for (const r of yard.grounds ?? []) out.grounds.push(r);
  // Trees in rows: a line, how far apart, how high. Nothing grows in quite a straight line. Then the ones that stand alone.
  for (const { line, each, high, wide } of yard.rows ?? []) for (let i = 0; i < line.length - 1; i++) {
    const [a, b] = [line[i], line[i + 1]], n = Math.max(1, Math.round(G.dist(a, b) / each)); for (let k = 0; k < n; k++) { const u = (k + 0.5) / n, p = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], j = (salt) => (luck(p, salt) - 0.5) * 1.6; out.trees.push([p[0] + j(31), p[1] + j(32), high * (0.88 + luck(p, 33) * 0.24), wide * (0.88 + luck(p, 34) * 0.24)]); }
  }
  for (const { high, wide, at } of yard.trees ?? []) for (const p of at) out.trees.push([...p, high * (0.85 + luck(p, 33) * 0.3), wide * (0.85 + luck(p, 34) * 0.3)]);
  return out;
}

// The parts of one row that lie inside the outline of its quarter, half a metre at a time.
function inside(flip, ring, b, a0, a1) {
  const runs = []; let from = null;
  for (let a = a0; a <= a1 + 0.001; a += 0.5) { const hit = a < a1 - 0.25 && G.pointInRing(flip(a + 0.25, b), ring); if (hit && from === null) from = a; if (!hit && from !== null) { if (a - from > 1.5) runs.push([from, a]); from = null; } }
  if (from !== null && a1 - from > 1.5) runs.push([from, a1]);
  return runs;
}

// A hedge or a wall leaves room for whatever path goes through it. Returns the pieces that are left.
export function gaps(line, onPath) {
  const p = G.subdivide(line, 0.5), pieces = []; let now = [];
  for (const q of p) if (onPath(q)) { if (now.length > 3) pieces.push(now); now = []; } else now.push(q);
  if (now.length > 3) pieces.push(now);
  return pieces.map((piece) => piece.filter((q, i) => i === 0 || i === piece.length - 1 || line.some((c) => G.dist(c, q) < 0.01)));
}
