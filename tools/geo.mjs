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
  let r = points.filter((p, i) => i === 0 || dist(p, points[i - 1]) > 0.01);
  if (r.length > 1 && dist(r[0], r[r.length - 1]) <= 0.01) r.pop();
  for (let pass = 0; pass < 2; pass++) {
    r = r.filter((p, i) => {
      const a = r[(i + r.length - 1) % r.length], b = r[(i + 1) % r.length];
      const cross = (p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]);
      return Math.abs(cross) > straight * dist(a, b);
    });
  }
  return r;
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
export const GRIDS = { 'EPSG:3021': rt90, 'EPSG:3006': sweref99tm };
