// Read the same faces that are drawn, including paths painted over the cover grid.
import { bay, EVENING } from './looks.js';
import { LOOKS } from './roomlooks.js';

const cover = ['grass', 'grass', 'grass', 'grass', 'asphalt', 'gravel', 'gravel', 'grass', 'water', 'paving'];
const materials = { stone: 'stone', tile: 'stone', concrete: 'paving', boards: 'wood', panel: 'wood', seams: 'metal', asphalt: 'asphalt' };

function over(p, i, x, z) {
  const a = p[i], b = p[i + 2], u = p[i + 3] - a, v = p[i + 5] - b, r = p[i + 6] - a, s = p[i + 8] - b;
  const det = u * s - v * r;
  if (!det) return null;
  const m = ((x - a) * s - (z - b) * r) / det, n = ((z - b) * u - (x - a) * v) / det;
  return m >= 0 && n >= 0 && m + n <= 1 ? p[i + 1] + m * (p[i + 4] - p[i + 1]) + n * (p[i + 7] - p[i + 1]) : null;
}

export function footing(world, p) {
  const size = world.size, i = Math.floor(p.x / size), k = Math.floor(p.z / size);
  let nearest = 24, floor, sheltered = p.indoors;
  for (const tile of world.around(p.x, p.z)) {
    const { room, cx, cz } = tile;
    if (room) for (let j = 0; j < room.pos.length; j += 9) {
      const h = over(room.pos, j, (p.x - cx) * 100, (p.z - cz) * 100);
      if (h === null) continue;
      if (h > p.height * 100) sheltered = true;
      const d = Math.abs(h - p.y * 100), name = materials[LOOKS[room.look[j / 3] & 127]];
      if (name && d < nearest) { floor = name; nearest = d; }
    }
    for (const [a, b, c, d, y, end, half] of tile.decks ?? []) {
      const u = c - a, v = d - b, t = ((p.x - a) * u + (p.z - b) * v) / (u * u + v * v);
      if (t >= 0 && t <= 1 && Math.hypot(p.x - a - t * u, p.z - b - t * v) < half) {
        const h = y + t * (end - y);
        if (h > p.height) sheltered = true;
        if (Math.abs(p.y - h) < 0.1) floor = 'gravel';
      }
    }
  }
  if (floor || p.indoors) return { floor: floor ?? 'stone', sheltered };
  const tile = world.tiles.get(`${i},${k}`), x = p.x - i * size, z = p.z - k * size;
  const line = tile?.line;
  if (line) for (let j = line.pos.length - 9; j >= 0; j -= 9) {
    if (over(line.pos, j, (x - size / 2) * 100, (z - size / 2) * 100) === null) continue;
    const red = line.col[j], green = line.col[j + 1]; // tools/style.mjs
    floor = red === 52 ? 'metal' : red === 126 || red === 132 || (red === 104 && green === 98) ? 'gravel' : red >= 106 ? 'paving' : 'asphalt';
    break;
  }
  return { floor: floor ?? cover[tile?.cover?.[Math.floor(z) * size + Math.floor(x)]] ?? 'grass', sheltered };
}

// Each wall starts with the bottom edge, right to left (tools/build-map.mjs).
// Keep just the main face, skipping the foundation and gable.
export function fronts(tile, wall) {
  const { cx, cz } = tile;
  tile.edges = []; tile.shops = []; tile.signs = [];
  if (wall) for (let j = 0; j < wall.pos.length; j += 9) {
    const p = wall.pos, s = j / 3 * 2, k = s * 2;
    if (p[j + 1] !== p[j + 4] || p[j + 7] <= p[j + 1] || wall.spot[s + 1] === 51 || wall.spot[s + 1] >= 1024) continue;
    const x = cx + p[j + 3] / 100, z = cz + p[j + 5] / 100, u = (p[j] - p[j + 3]) / 100, v = (p[j + 2] - p[j + 5]) / 100;
    const length = Math.hypot(u, v);
    if (!length) continue;
    tile.edges.push([x, z, u, v]);
    if (wall.kind[k + 2] !== bay('shop')) continue;
    const count = Math.round(wall.spot[s] / 256), seed = wall.extra[k + 3];
    for (let n = 0; n < count; n++) {
      // Same integer arithmetic as the window shader, one switch per three bays.
      const who = ((seed * 73 + Math.floor(n / 3) * 151) % 251) / 251;
      if (who >= EVENING[bay('shop')]) continue;
      const along = (n + 0.5) / count;
      tile.shops.push({ x: x + along * u + 0.35 * v / length, z: z + along * v - 0.35 * u / length,
        h: 1.8, top: p[j + 1] / 100 + 1.8, warm: 0.36, shop: who });
    }
  }
  const room = tile.room;
  if (room) for (let j = 0; j < room.pos.length; j += 9) {
    const name = LOOKS[room.look[j / 3] & 127], p = room.pos;
    if (name === 'bus' || name === 'parking' || name === 'timetable') tile.signs.push([cx + p[j] / 100, p[j + 1] / 100, cz + p[j + 2] / 100]);
    if (!['brick', 'plaster', 'concrete', 'boards', 'fieldstone'].includes(name)) continue;
    for (let a = j; a < j + 9; a += 3) {
      const b = a === j + 6 ? j : a + 3, c = 3 * j + 9 - a - b;
      if (p[a + 1] !== p[b + 1] || p[c + 1] - p[a + 1] < 200) continue;
      tile.edges.push([cx + p[a] / 100, cz + p[a + 2] / 100, (p[b] - p[a]) / 100, (p[b + 2] - p[a + 2]) / 100]);
    }
  }
}

export function distance(edges, x, z, dx, dz, limit) {
  for (const [a, b, u, v] of edges) {
    const det = dx * v - dz * u;
    if (!det) continue;
    const t = ((a - x) * dz - (b - z) * dx) / det;
    if (t < 0 || t > 1) continue;
    const d = ((a - x) * v - (b - z) * u) / det;
    if (d > 0.02 && d < limit) limit = d;
  }
  return limit;
}

// A coarse index keeps a lamp or a sound from having to try the whole town.
export class Streets {
  constructor(tiles) {
    this.cells = new Map(); this.signs = [];
    for (const tile of tiles) {
      this.signs.push(...(tile.signs ?? []));
      for (const edge of tile.edges ?? []) {
        const [x, z, u, v] = edge;
        for (const key of this.keys(x, z, x + u, z + v)) {
          if (!this.cells.has(key)) this.cells.set(key, []);
          this.cells.get(key).push(edge);
        }
      }
    }
  }
  *keys(x, z, a, b) {
    for (let i = Math.floor(Math.min(x, a) / 25); i <= Math.floor(Math.max(x, a) / 25); i++)
      for (let k = Math.floor(Math.min(z, b) / 25); k <= Math.floor(Math.max(z, b) / 25); k++) yield i * 1000 + k;
  }
  nearby(x, z, r) {
    const edges = new Set();
    for (const key of this.keys(x - r, z - r, x + r, z + r)) for (const e of this.cells.get(key) ?? []) edges.add(e);
    return [...edges];
  }
}

// Paint the distance to the first facade in each direction around one light.
// Only visit the arc subtended by each wall. Angles wrap at the negative x axis.
export const RAYS = 512;
const turn = 2 * Math.PI / RAYS;
const rays = Array.from({ length: RAYS }, (_, i) => [Math.cos(i * turn), Math.sin(i * turn)]);
export function horizon({ x, z, h }, streets) {
  const row = new Float32Array(RAYS).fill(h * 3.4);
  for (const [a, b, u, v] of streets.nearby(x, z, h * 3.4)) {
    const dx = a - x, dz = b - z, cross = dx * v - dz * u;
    const start = Math.atan2(dz, dx) / turn, end = start + Math.atan2(cross, dx * (dx + u) + dz * (dz + v)) / turn;
    for (let i = Math.ceil(Math.min(start, end)); i <= Math.max(start, end); i++) {
      const k = (i + RAYS) % RAYS, [rx, rz] = rays[k], d = cross / (rx * v - rz * u);
      if (d > 0.02 && d < row[k]) row[k] = d;
    }
  }
  return row;
}
