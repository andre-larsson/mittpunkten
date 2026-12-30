// Plane geometry for the map build. The ground plane is (x, z): x is metres
// east of the origin and z is metres SOUTH of it, so that north is -z, which
// is the way three.js looks by default.

const A = 6378137, F = 1 / 298.257223563, E2 = F * (2 - F);

// Local metres around one point. Good to about a metre at the edge of a 5 km
// box, which is enough here. It is not SWEREF 99 TM.
export function projector(lat0, lon0) {
  const rad = Math.PI / 180, p = lat0 * rad, s = Math.sin(p), w = Math.sqrt(1 - E2 * s * s);
  const east = (A / w) * Math.cos(p) * rad, north = (A * (1 - E2) / (w * w * w)) * rad;
  return (lat, lon) => [(lon - lon0) * east, -(lat - lat0) * north];
}

export const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
export const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

export function signedArea(ring) {
  let s = 0;
  for (let i = 0, n = ring.length; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n]; s += a[0] * b[1] - b[0] * a[1]; }
  return s / 2;
}

export function centroid(ring) {
  let x = 0, z = 0, s = 0;
  for (let i = 0, n = ring.length; i < n; i++) {
    const a = ring[i], b = ring[(i + 1) % n], c = a[0] * b[1] - b[0] * a[1];
    x += (a[0] + b[0]) * c; z += (a[1] + b[1]) * c; s += c;
  }
  if (Math.abs(s) < 1e-9) return ring[0].slice();
  return [x / (3 * s), z / (3 * s)];
}

// An open list of points without the closing copy, without repeats and
// without points that lie on a straight line between their neighbours.
export function cleanRing(points, straight = 0.02) {
  // Measured outlines are in whole centimetres, so one corner can be written twice, a centimetre apart. Both would look straight below, and the corner be lost.
  let r = points.filter((p, i) => i === 0 || dist(p, points[i - 1]) > 0.03);
  if (r.length > 1 && dist(r[0], r[r.length - 1]) <= 0.03) r.pop();
  for (let pass = 0; pass < 2; pass++) {
    r = r.filter((p, i) => {
      const a = r[(i + r.length - 1) % r.length], b = r[(i + 1) % r.length];
      const cross = (p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]);
      return Math.abs(cross) > straight * dist(a, b);
    });
  }
  return r;
}

// How far a point is from the line between a and b.
export function toSegment(p, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(p[0] - a[0] - dx * u, p[1] - a[1] - dz * u);
}

export function pointInRing(p, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}

// Cuts a convex polygon to a rectangle. Exact for convex input, which is why
// areas are cut into triangles first and clipped afterwards.
export function clipToRect(poly, x0, z0, x1, z1) {
  const edges = [[0, x0, 1], [0, x1, -1], [1, z0, 1], [1, z1, -1]];
  for (const [axis, limit, sign] of edges) {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const da = (a[axis] - limit) * sign, db = (b[axis] - limit) * sign;
      if (da >= 0) out.push(a);
      if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    }
    poly = out;
    if (poly.length < 3) return [];
  }
  return poly;
}

// Cuts a polygon (outer ring first, then holes) along the line p.n = at.
// Returns the pieces, each a list of rings with the outer one first. The same
// as cut() in tools/heights.py.
export function cutPolygon(rings, n, at) {
  const t = [-n[1], n[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1];
  rings = rings.map((r, i) => ((signedArea(r) > 0) === (i === 0) ? r : r.slice().reverse()));
  while (rings.some((r) => r.some((p) => Math.abs(dot(p, n) - at) < 1e-6))) at += 1.7e-5;      // never exactly through a corner
  const meet = (a, b) => { const u = (at - dot(a, n)) / (dot(b, n) - dot(a, n)), s = dot([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], t); return s; };
  const spot = (s) => [n[0] * at + t[0] * s, n[1] * at + t[1] * s], marks = [], pieces = [];
  for (const r of rings) r.forEach((a, i) => { const b = r[(i + 1) % r.length]; if ((dot(a, n) > at) !== (dot(b, n) > at)) marks.push(meet(a, b)); });
  marks.sort((a, b) => a - b);
  for (const side of [1, -1]) {
    const links = new Map(), name = (p) => `${p[0].toFixed(5)},${p[1].toFixed(5)}`, put = (a, b) => links.set(name(a), b);
    for (const r of rings) r.forEach((a, i) => {
      const b = r[(i + 1) % r.length], ina = (dot(a, n) - at) * side > 0, inb = (dot(b, n) - at) * side > 0;
      if (ina && inb) put(a, b); else if (ina) put(a, spot(meet(a, b))); else if (inb) put(spot(meet(a, b)), b);
    });
    for (let i = 0; i + 1 < marks.length; i += 2) { const a = spot(marks[i]), b = spot(marks[i + 1]); if (side > 0) put(b, a); else put(a, b); }
    const outs = [], holes = [];
    while (links.size) {
      const first = links.keys().next().value, loop = []; let k = first;
      while (links.has(k)) { const p = links.get(k); links.delete(k); loop.push(p); k = name(p); }
      if (k !== first) return [rings];                       // should not happen; then it stays whole
      if (loop.length >= 3 && Math.abs(signedArea(loop)) > 0.02) (signedArea(loop) > 0 ? outs : holes).push(loop);
    }
    const made = outs.map((o) => [o]);
    for (const h of holes) (made.find((m) => pointInRing(h[0], m[0])) ?? made[0])?.push(h);
    pieces.push(...made);
  }
  return pieces;
}

// The outline moved inwards by d: for every corner of every ring the point it
// moves to. Walls that get too short on the way vanish, and their corners end
// up on the same spot. Null if the outline is too narrow for it.
export function insetPolygon(rings, d) {
  const out = [];
  for (const [index, ring] of rings.entries()) {
    const n = ring.length, turn = (signedArea(ring) > 0) === (index === 0) ? 1 : -1;       // the building is on the left, or on the right
    const lines = ring.map((a, i) => { const b = ring[(i + 1) % n], l = dist(a, b) || 1, u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; return { u, p: [a[0] - u[1] * d * turn, a[1] + u[0] * d * turn] }; });
    const meet = (e, f) => {
      const k = e.u[0] * f.u[1] - e.u[1] * f.u[0];
      if (Math.abs(k) < 0.08) { const m = [(e.p[0] + f.p[0]) / 2, (e.p[1] + f.p[1]) / 2]; return m; }                // two walls in line, with a jog between them that has vanished
      const s = ((f.p[0] - e.p[0]) * f.u[1] - (f.p[1] - e.p[1]) * f.u[0]) / k; return [e.p[0] + e.u[0] * s, e.p[1] + e.u[1] * s];
    };
    const live = lines.map(() => true); let spots;
    for (;;) {
      if (live.filter(Boolean).length < 3) return null;
      const before = (i) => { let k = (i + n - 1) % n; while (!live[k]) k = (k + n - 1) % n; return k; }, after = (i) => { let k = i % n; while (!live[k]) k = (k + 1) % n; return k; };
      spots = ring.map((_, i) => meet(lines[before(i)], lines[after(i)]));
      let worst = -1, least = 0.05;
      for (let i = 0; i < n; i++) if (live[i]) { const a = spots[i], b = spots[(i + 1) % n], len = (b[0] - a[0]) * lines[i].u[0] + (b[1] - a[1]) * lines[i].u[1]; if (len < least) { least = len; worst = i; } }
      if (worst < 0) break;
      live[worst] = false;
    }
    out.push(spots);
  }
  const toWall = (p) => Math.min(...rings.flatMap((r) => r.map((a, i) => toSegment(p, a, r[(i + 1) % r.length]))));
  const ok = out.every((r, k) => r.every((p) => pointInRing(p, rings[0]) && rings.slice(1).every((h) => !pointInRing(p, h)) && toWall(p) > d * 0.7) && signedArea(r) * signedArea(rings[k]) > 0);
  if (!ok || out.slice(1).some((h) => h.some((p) => !pointInRing(p, out[0])))) return null;
  // The halfway points too: a wall must not cut a corner on its way.
  return out.every((r) => r.every((p, i) => { const q = r[(i + 1) % r.length], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; return dist(p, q) < 0.01 || toWall(m) > d * 0.6; })) ? out : null;
}

// The direction most of the walls run in, [along, across], along the longer side. As in tools/heights.py.
export function axes(ring) {
  let s = 0, c = 0;
  ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], l = dist(a, b), w = Math.atan2(b[1] - a[1], b[0] - a[0]) * 4; s += l * Math.sin(w); c += l * Math.cos(w); });
  const w = Math.atan2(s, c) / 4, u = [Math.cos(w), Math.sin(w)], v = [-u[1], u[0]], size = (n) => { const d = ring.map((p) => p[0] * n[0] + p[1] * n[1]); return Math.max(...d) - Math.min(...d); };
  return size(u) >= size(v) ? [u, v] : [v, [-u[0], -u[1]]];
}

// Extra points so that no piece of a line is longer than `max` metres.
export function subdivide(points, max) {
  const out = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], n = Math.ceil(dist(a, b) / max);
    for (let k = 1; k <= n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
  }
  return out;
}

// The two edges of a line of the given width, with mitred corners.
export function offsetLine(points, width, closed = false) {
  const n = points.length, h = width / 2, left = [], right = [];
  const normal = (a, b) => { const d = dist(a, b) || 1; return [(b[1] - a[1]) / d, -(b[0] - a[0]) / d]; };
  for (let i = 0; i < n; i++) {
    const prev = i > 0 ? points[i - 1] : closed ? points[n - 1] : null;
    const next = i < n - 1 ? points[i + 1] : closed ? points[0] : null;
    const n1 = prev ? normal(prev, points[i]) : normal(points[i], next);
    const n2 = next ? normal(points[i], next) : n1;
    let mx = n1[0] + n2[0], mz = n1[1] + n2[1];
    const len = Math.hypot(mx, mz);
    if (len < 1e-6) { mx = n1[0]; mz = n1[1]; } else { mx /= len; mz /= len; }
    const k = h / Math.max(0.5, mx * n1[0] + mz * n1[1]);     // a mitre is at most twice the half width
    left.push([points[i][0] + mx * k, points[i][1] + mz * k]);
    right.push([points[i][0] - mx * k, points[i][1] - mz * k]);
  }
  return { left, right };
}

// The outlines of the cells of a raster for which `has(i, k)` is true, in cells, without what is smaller than `least` cells and with corners cut that
// are less than `off` cells out of line. Holes are outlines too, so they are filled in turn: even-odd.
export function outlines(across, down, has, least = 0, off = 0) {
  const next = new Map(), key = (i, k) => k * (across + 1) + i, put = (a, b) => { if (next.has(a)) next.get(a).push(b); else next.set(a, [b]); }, rings = [];
  for (let k = 0; k < down; k++) for (let i = 0; i < across; i++) if (has(i, k)) {      // round every cell, but only where the cell next to it is another kind
    if (k === 0 || !has(i, k - 1)) put(key(i, k), key(i + 1, k)); if (i === across - 1 || !has(i + 1, k)) put(key(i + 1, k), key(i + 1, k + 1));
    if (k === down - 1 || !has(i, k + 1)) put(key(i + 1, k + 1), key(i, k + 1)); if (i === 0 || !has(i - 1, k)) put(key(i, k + 1), key(i, k));
  }
  const thin = (p, a, b) => { let far = off, at = 0; const l = dist(p[a], p[b]) || 1; for (let n = a + 1; n < b; n++) { const d = Math.abs((p[b][0] - p[a][0]) * (p[n][1] - p[a][1]) - (p[b][1] - p[a][1]) * (p[n][0] - p[a][0])) / l; if (d > far) { far = d; at = n; } } return at ? [...thin(p, a, at), p[at], ...thin(p, at, b)] : []; };
  for (const start of next.keys()) while (next.get(start).length) {
    const ring = []; let at = start; do { ring.push([at % (across + 1), Math.floor(at / (across + 1))]); at = next.get(at).pop(); } while (at !== start);
    if (Math.abs(signedArea(ring)) < least) continue;
    let half = 0; ring.forEach((p, n) => { if (dist(p, ring[0]) > dist(ring[half], ring[0])) half = n; }); const p = [...ring, ring[0]];
    rings.push([p[0], ...thin(p, 0, half), p[half], ...thin(p, half, ring.length)]);
  }
  return rings;
}

export function disc(c, r, sides = 8) {
  const out = [];
  for (let i = 0; i < sides; i++) { const a = (i + 0.5) * 2 * Math.PI / sides; out.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]); }
  return out;
}

// A small repeatable number from 0 to 1 for an id, so that every build gives
// the same town.
export function hash01(id, salt = 0) {
  let h = (Number(id) % 2147483647) ^ (salt * 374761393);
  h = Math.imul(h ^ (h >>> 15), 2246822519); h = Math.imul(h ^ (h >>> 13), 3266489917);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Latitude and longitude to a Swedish map grid. Returns [easting, northing] in
// metres. These are Lantmäteriet's Gauss-Krüger formulas on GRS 80.
function gaussKruger(lat, lon, lon0, k0, north0, east0) {
  const a = 6378137, f = 1 / 298.257222101;
  const e2 = f * (2 - f), n = f / (2 - f), ahat = a / (1 + n) * (1 + n * n / 4 + n ** 4 / 64), rad = Math.PI / 180;
  const A = e2, B = (5 * e2 ** 2 - e2 ** 3) / 6, C = (104 * e2 ** 3 - 45 * e2 ** 4) / 120, D = 1237 * e2 ** 4 / 1260;
  const beta = [n / 2 - 2 * n * n / 3 + 5 * n ** 3 / 16 + 41 * n ** 4 / 180, 13 * n * n / 48 - 3 * n ** 3 / 5 + 557 * n ** 4 / 1440, 61 * n ** 3 / 240 - 103 * n ** 4 / 140, 49561 * n ** 4 / 161280];
  const p = lat * rad, s = Math.sin(p), s2 = s * s, dl = (lon - lon0) * rad;
  const conformal = p - s * Math.cos(p) * (A + B * s2 + C * s2 * s2 + D * s2 * s2 * s2);
  const xi = Math.atan(Math.tan(conformal) / Math.cos(dl)), eta = Math.atanh(Math.cos(conformal) * Math.sin(dl));
  let x = xi, y = eta;
  beta.forEach((b, i) => { const m = 2 * (i + 1); x += b * Math.sin(m * xi) * Math.cosh(m * eta); y += b * Math.cos(m * xi) * Math.sinh(m * eta); });
  return [k0 * ahat * y + east0, k0 * ahat * x + north0];
}

// RT90 2.5 gon V (EPSG:3021), the grid of the older aerial photos. This is the
// direct projection from SWEREF 99, good to a few decimetres.
export const rt90 = (lat, lon) => gaussKruger(lat, lon, 15 + 48 / 60 + 22.624306 / 3600, 1.00000561024, -667.711, 1500064.274);
// SWEREF 99 TM (EPSG:3006), the grid of the newer ones.
export const sweref99tm = (lat, lon) => gaussKruger(lat, lon, 15, 0.9996, 0, 500000);
export const GRIDS = { 'EPSG:3021': rt90, 'EPSG:3006': sweref99tm, 'EPSG:5845': sweref99tm };      // 5845 is 3006 with heights
