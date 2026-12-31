import { fronts } from './surroundings.js';
// The town around the player: makes meshes for the tiles that are near and
// throws away the ones that are far.

import * as THREE from 'three';
import { wallMaterial } from './walls.js';
import { roomMaterial } from './rooms.js';
import { heightIn, groundMesh } from './ground.js';
import { nightly, LIGHT } from './light.js';
import { postShapes, readLamps } from './lamps.js';
import { treeShape, bushShape, coverTexture, plantRows } from './green.js';

// Out to here a tile has all its detail, in metres. What lies beyond has no bushes and lamp posts. Who sees further than that gets the town a little at a time, the nearest first.
const NEAR = 940, READY = 340, SLACK = 120;                  // a tile gets its detail back at once within READY, and only loses it SLACK metres after the limit
const allOf = (pack) => Object.keys(pack.tiles).map((key) => [key, ...key.split(',').map(Number)]);

// The height of a triangle above or below a point, or null if the point is not in it. Corners are x, z and, with `wide` 3, a height.
function heightOn(f, wide, x, z) {
  const ax = f[0], az = f[1], bx = f[wide] - ax, bz = f[wide + 1] - az, cx = f[2 * wide] - ax, cz = f[2 * wide + 1] - az, d = bx * cz - bz * cx; if (Math.abs(d) < 1e-9) return null;
  const u = ((x - ax) * cz - (z - az) * cx) / d, v = (bx * (z - az) - bz * (x - ax)) / d; if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) return null;
  return wide < 3 ? 0 : f[2] + (f[wide + 2] - f[2]) * u + (f[2 * wide + 2] - f[2]) * v;
}

export class World {
  // Without a renderer (in the tests) the ground gets no picture.
  constructor(scene, pack, renderer = null) {
    this.renderer = renderer; this.heights = new Map(); this.gates = [];
    this.scene = scene; this.pack = pack; this.size = pack.tileSize; this.tiles = new Map(); this.at = null; this.due = []; this.all = allOf(pack);
    // The ground of a tile is painted flat, in a fixed order with no depth test:
    // fields, then areas, then roads. That picture is then laid over its hills.
    const flat = { vertexColors: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, fog: false };
    this.materials = { area: new THREE.MeshBasicMaterial(flat), line: new THREE.MeshBasicMaterial(flat), solid: nightly(new THREE.MeshBasicMaterial({ vertexColors: true }), 'solid') };
    this.photo = null; this.indoors = false; if (renderer) this.materials.room = roomMaterial();
    this.materials.wall = wallMaterial(); this.materials.plant = nightly(new THREE.MeshBasicMaterial({ vertexColors: true }), 'plant'); this.shapes = [treeShape(), bushShape()]; this.posts = postShapes(); this.version = 0;
    const [r, g, b] = pack.ground;
    this.paper = new THREE.Scene(); this.paper.background = new THREE.Color(r / 255, g / 255, b / 255);
    const h = this.size / 2; this.above = new THREE.OrthographicCamera(-h, h, h, -h, 1, 20); this.above.up.set(0, 0, -1); this.above.position.set(0, 10, 0); this.above.lookAt(0, 0, 0);
  }

  // Call every frame. Tiles are only looked at when the player has moved a bit.
  update(x, z, radius) {
    if (this.at && Math.hypot(x - this.at.x, z - this.at.z) < 15 && radius === this.at.radius) return;
    this.at = { x, z, radius };
    const s = this.size, want = new Set(), due = [], close = Math.min(radius, NEAR), away = (i, k) => Math.hypot((i + 0.5) * s - x, (k + 0.5) * s - z);
    for (let i = Math.floor((x - close) / s); i <= Math.floor((x + close) / s); i++) {
      for (let k = Math.floor((z - close) / s); k <= Math.floor((z + close) / s); k++) {
        const key = `${i},${k}`, d = away(i, k), t = this.tiles.get(key);
        want.add(key);
        const now = d < READY || (!t && radius <= NEAR); if (t && this.fits(t, d)) continue;
        if (!now) due.push([d, key, i, k]); else if (t) this.fit(t, d); else this.tiles.set(key, this.build(i, k, d));
      }
    }
    if (radius > close) for (const [key, i, k] of this.all) {
      const d = away(i, k); if (want.has(key) || d > radius + s) continue; want.add(key);
      const t = this.tiles.get(key); if (!t || !this.fits(t, d)) due.push([d, key, i, k]);
    }
    this.due = due.sort((a, b) => a[0] - b[0]);
    for (const [key, t] of this.tiles) {
      if (!want.has(key)) this.drop(key, t);
    }
  }
  // Makes a spot ready to stand on, without losing what is seen from it.
  prepare(x, z) { this.update(x, z, Math.max(250, this.at?.radius ?? 0)); }

  // Call every frame: builds what is still missing far away, the nearest first, for so many milliseconds.
  work(ms) {
    const end = performance.now() + ms;
    while (this.due.length && performance.now() < end) { const [d, key, i, k] = this.due.shift(), t = this.tiles.get(key); if (t) this.fit(t, d); else this.tiles.set(key, this.build(i, k, d)); }
  }

  // The tiles that have all their detail.
  near() { return [...this.tiles.values()].filter((t) => !t.far); }
  far(d) { return this.at.radius > NEAR && d > NEAR; }
  // How many pixels wide the picture of the ground is, at d metres. The further one sees, the more tiles there are to keep.
  side(d) { const r = this.at.radius; if (r <= 260) return 2048; if (r <= 450) return 1024; if (r <= NEAR) return 512; return d <= 260 ? 1024 : d <= NEAR ? 512 : d <= 1700 ? 256 : 128; }
  // Whether a tile is as fine as it should be at d metres, and not much finer.
  fits(t, d) { const less = Math.max(0, d - SLACK); return !t.data || ((!t.far || this.far(d)) && (t.far || !this.far(less)) && t.side >= this.side(d) && t.side <= this.side(less)); }
  fit(t, d) {
    if (!t.data) return; const side = this.side(d), far = this.far(d);
    if (side !== t.side) { t.side = side; if (t.ground) { const old = t.picture; t.picture = this.picture(t); t.ground.material.map = t.picture.texture; old.dispose(); } }
    if (far !== t.far) { t.far = far; this.version++; if (!far) this.furnish(t); for (const m of t.small ?? []) m.visible = !far; }
  }
  drop(key, t) {
    if (!t.far) this.version++;
    for (const m of t.meshes) { this.scene.remove(m); if (m.isInstancedMesh) m.dispose(); else m.geometry.dispose(); }
    if (t.ground) { t.ground.material.dispose(); t.picture.dispose(); }
    this.tiles.delete(key);
  }

  // Lays an aerial photo over the ground, or takes it away: { texture, west, north, wide, high } in metres, or null.
  setPhoto(photo) {
    this.photo = photo; LIGHT.asPhoto.value = photo ? 1 : 0; for (const [key, t] of [...this.tiles]) this.drop(key, t);
    const at = this.at; this.at = null; if (at) this.update(at.x, at.z, at.radius);
  }

  // The town of another year: all that was built goes, and the next update builds what is near.
  enter(pack) {
    for (const [key, t] of [...this.tiles]) this.drop(key, t); for (const g of this.gates) g.leave(this.scene);
    this.pack = pack; this.size = pack.tileSize; this.gates = []; this.heights.clear(); this.streetSpots = null; this.at = null; this.due = []; this.all = allOf(pack);
  }

  // One kind of thing in a tile, as a mesh, or null.
  mesh(data, name) {
    const { pos, col, spot, size, kind, extra, trim } = data[name] ?? {};
    if (!pos?.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3, true));
    if (spot) { g.setAttribute('spot', new THREE.BufferAttribute(spot, 2)); for (const [n, a] of Object.entries({ size, kind, extra, trim })) g.setAttribute(n, new THREE.BufferAttribute(a, 4)); }
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, this.materials[name]); m.scale.setScalar(0.01);
    return m;
  }

  // Many of the same thing in a tile. `put(at, row)` places one.
  rows(t, shape, rows, put) {
    const m = new THREE.InstancedMesh(shape, this.materials.plant, rows.length), at = new THREE.Object3D(), tint = new THREE.Color(1, 1, 1);
    rows.forEach((row, n) => { put(at, row, tint); at.updateMatrix(); m.setMatrixAt(n, at.matrix); m.setColorAt(n, tint); });
    m.computeBoundingSphere(); m.layers.enable(1); this.scene.add(m); t.meshes.push(m); return m;
  }
  plants(t, kind) {
    const { data, cx, cz } = t, rows = data.plants ? plantRows(data.plants, kind) : []; if (!rows.length) return null;
    return this.rows(t, this.shapes[kind], rows, (at, [x, z, h, r], tint) => {
      const luck = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;         // the same tree looks the same every time
      at.position.set(cx + x, this.ground(cx + x, cz + z) - 0.05, cz + z); at.rotation.y = luck * 6.28; at.scale.set(r, h, r);
      tint.setRGB(0.86 + luck * 0.22, 0.88 + (luck * 7 % 1) * 0.16, 0.82 + (luck * 13 % 1) * 0.2);
    });
  }
  // What one only sees from near: bushes and lamp posts, and where the walls and the lit shop windows are, for light and sound.
  furnish(t) {
    if (t.small) return; const { data, cx, cz } = t; t.small = [this.plants(t, 1)];
    if (this.renderer) fronts(t, data.wall);
    if (this.renderer && data.lamps) {
      t.lamps = readLamps(data.lamps, cx, cz, (x, z) => this.ground(x, z));
      for (const [kind, shape] of this.posts.entries()) {
        const rows = t.lamps.filter((l) => l.kind === kind); if (!rows.length) continue;
        t.small.push(this.rows(t, shape, rows, (at, l) => { at.position.set(...l.foot); at.rotation.y = l.angle; at.scale.set(1, l.h, 1); }));
      }
    }
    t.small = t.small.filter(Boolean);
  }

  build(i, k, d = 0) {
    const data = this.pack.tile(i, k), t = { meshes: [], walls: new Float32Array(0), streets: [], names: [], far: this.far(d) }; if (!t.far) this.version++;
    if (!data) return t;
    const cx = (i + 0.5) * this.size, cz = (k + 0.5) * this.size;
    Object.assign(t, { i, k, cx, cz, data, side: this.side(d), room: data.room, line: data.line, cover: data.cover });
    if (data.room && this.renderer) {                        // rooms, stairs and platforms, made by hand
      const q = data.room, g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(q.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(q.col, 3, true)); g.setAttribute('place', new THREE.BufferAttribute(q.uv, 2)); g.setAttribute('look', new THREE.BufferAttribute(q.look, 1)); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, this.materials.room); m.scale.setScalar(0.01); m.position.set(cx, 0, cz); m.matrixAutoUpdate = false; m.updateMatrix(); this.scene.add(m); t.meshes.push(m);
    }
    for (const name of ['solid', 'wall']) {
      const m = this.mesh(data, name);
      if (!m) continue;
      m.position.set(cx, 0, cz); m.matrixAutoUpdate = false; m.updateMatrix(); this.scene.add(m); t.meshes.push(m);
    }
    if (this.renderer) {                                     // the ground: a flat painting of the tile, laid over its hills
      const n = Math.sqrt(data.ground.length), { pos, uv, col, idx } = groundMesh(data.ground, n, this.size, data.holes ? 0.35 : 1.5), g = new THREE.BufferGeometry();
      t.picture = this.picture(t);
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeBoundingSphere();
      t.ground = new THREE.Mesh(g, nightly(new THREE.MeshBasicMaterial({ map: t.picture.texture, vertexColors: true, side: THREE.DoubleSide, alphaTest: data.holes ? 0.5 : 0 }), data.cover ? 'town' : 'ground')); t.ground.position.set(cx, 0, cz);
      this.scene.add(t.ground); t.meshes.push(t.ground);
    }
    this.plants(t, 0); if (!t.far) this.furnish(t);
    for (const m of t.meshes) if (m !== t.ground) m.layers.enable(1);      // it casts a shadow, see src/shadows.js
    const place = (list, per) => { const out = []; for (let n = 0; n < (list?.length ?? 0); n += per) { const [a, b, c, d, ...rest] = list.subarray(n, n + per); out.push([a / 100 + cx, b / 100 + cz, c / 100 + cx, d / 100 + cz, ...rest.map((v) => v / 100)]); } return out; };
    t.decks = place(data.decks, 7); t.under = place(data.under, 6);
    const corners = (list, per, wide) => { const out = []; for (let n = 0; n < (list?.length ?? 0); n += per) out.push([...list.subarray(n, n + per)].map((v, j) => (j === 9 ? v : v / 100 + (j % wide === 0 ? cx : j % wide === 1 ? cz : 0)))); return out; };
    t.floors = corners(data.floors, 10, 3); t.holes = corners(data.holes, 6, 2);
    t.walls = Float32Array.from(data.walls, (v, n) => v / 100 + (n % 2 ? cz : cx));
    for (let n = 0; n < data.streets.length; n += 5) {
      t.streets.push([data.streets[n] / 100 + cx, data.streets[n + 1] / 100 + cz, data.streets[n + 2] / 100 + cx, data.streets[n + 3] / 100 + cz, data.names[data.streets[n + 4]]]);
    }
    return t;
  }

  // The ground of a tile as a flat painting.
  picture(t) {
    const { data, i, k, cx, cz } = t, flat = [this.mesh(data, 'area'), this.mesh(data, 'line')];
    if (data.cover) {                                      // one pixel for a square metre
      const s = this.size / 2, q = new THREE.BufferGeometry();
      q.setAttribute('position', new THREE.Float32BufferAttribute([-s, 0, -s, s, 0, -s, s, 0, s, -s, 0, s], 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); q.setIndex([0, 2, 1, 0, 3, 2]);
      flat.push(new THREE.Mesh(q, new THREE.MeshBasicMaterial({ map: coverTexture(data.cover, this.size, this.pack.cover, i, k), depthTest: false, depthWrite: false, side: THREE.DoubleSide, fog: false }))); flat[2].renderOrder = -1.5;
    }
    if (flat[0]) flat[0].renderOrder = -2; if (flat[1]) flat[1].renderOrder = -1;
    const over = [];
    if (this.photo) {
      const p = this.photo, x0 = p.west - cx, z0 = p.north - cz, x1 = x0 + p.wide, z1 = z0 + p.high, q = new THREE.BufferGeometry();
      q.setAttribute('position', new THREE.Float32BufferAttribute([x0, 0, z0, x1, 0, z0, x1, 0, z1, x0, 0, z1], 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2)); q.setIndex([0, 2, 1, 0, 3, 2]);
      over.push(new THREE.Mesh(q, new THREE.MeshBasicMaterial({ map: p.texture, depthTest: false, depthWrite: false, side: THREE.DoubleSide, fog: false }))); over[0].renderOrder = 1;
    }
    if (data.holes) {                                      // where stairs go down, the ground is left out
      const q = new THREE.BufferGeometry(), v = []; for (let n = 0; n < data.holes.length; n += 2) v.push(data.holes[n] / 100, 0, data.holes[n + 1] / 100);
      q.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); const m = new THREE.Mesh(q, new THREE.MeshBasicMaterial({ color: 0, opacity: 0, transparent: true, blending: THREE.NoBlending, depthTest: false, depthWrite: false, side: THREE.DoubleSide, fog: false })); m.renderOrder = 2; over.push(m);
    }
    const target = this.paint([...flat, ...over].filter(Boolean), t.side);
    if (flat[2]) { flat[2].material.map.dispose(); flat[2].material.dispose(); }
    for (const m of over) m.material.dispose();
    return target;
  }

  // A picture of flat things from above, as wide as a tile.
  paint(meshes, side) {
    const target = new THREE.WebGLRenderTarget(side, side, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, samples: side < 512 ? 0 : 4, anisotropy: 8 });
    if (meshes.length) this.paper.add(...meshes); this.renderer.setRenderTarget(target); this.renderer.render(this.paper, this.above); this.renderer.setRenderTarget(null);
    for (const m of meshes) { this.paper.remove(m); m.geometry.dispose(); }
    return target;
  }

  // The height of the ground, in metres over the station.
  ground(x, z) {
    const s = this.size, i = Math.floor(x / s), k = Math.floor(z / s), key = `${i},${k}`;
    if (!this.heights.has(key)) this.heights.set(key, this.pack.tile(i, k)?.ground ?? null);
    const g = this.heights.get(key);
    return g ? heightIn(g, Math.sqrt(g.length), x / s - i, z / s - k) / 100 : 0;
  }

  // What someone with their feet at height y stands on: the ground, a bridge, a platform or the floor of a room, but nothing that is over their head.
  floor(x, z, y) {
    let best = -Infinity, room = 0, open = false; const reach = y + 0.8;
    for (const t of this.around(x, z)) {
      for (const f of t.floors ?? []) { const h = heightOn(f, 3, x, z); if (h !== null && h < reach && h > best) { best = h; room = f[9]; } }
      if (!open) for (const h of t.holes ?? []) if (heightOn(h, 2, x, z) !== null) { open = true; break; }
    }
    const ground = this.ground(x, z); if ((!open && ground < reach && ground > best) || best === -Infinity) { best = ground; room = 0; }
    this.indoors = room > 0;
    for (const t of this.around(x, z)) for (const [ax, az, bx, bz, ya, yb, half] of t.decks ?? []) {
      const l = Math.hypot(bx - ax, bz - az), along = ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l, off = Math.abs((x - ax) * (bz - az) - (z - az) * (bx - ax)) / l;
      if (along < 0 || along > l || off > half) continue;
      const h = ya + (yb - ya) * along / l; if (h > best && h < y + 0.8) best = h;
    }
    return best;
  }

  // The tiles on and around a point.
  *around(x, z) {
    const i = Math.floor(x / this.size), k = Math.floor(z / this.size);
    for (let a = i - 1; a <= i + 1; a++) for (let b = k - 1; b <= k + 1; b++) { const t = this.tiles.get(`${a},${b}`); if (t) yield t; }
  }

  // Moves a circle out of every wall it touches. With feet at height y, the walls under a bridge count only from below.
  push(x, z, r, y = null) {
    const extra = this.gates.flatMap((g) => g.closed ?? []);
    if (y !== null) for (const t of this.around(x, z)) for (const [a, b, c, d, low, high] of t.under ?? []) if (y >= low && y < high) extra.push(a, b, c, d);
    const below = y !== null && y < this.ground(x, z) - 1;      // under the ground the walls of the street do not count
    for (let pass = 0; pass < 3; pass++) {
      let hit = false;
      for (const w of below ? [extra] : [...[...this.around(x, z)].map((t) => t.walls), extra]) {
        for (let n = 0; n < w.length; n += 4) {
          const ax = w[n], az = w[n + 1], dx = w[n + 2] - ax, dz = w[n + 3] - az;
          const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
          const px = x - (ax + dx * u), pz = z - (az + dz * u), d = Math.hypot(px, pz);
          if (d >= r || d < 1e-6) continue;
          x += px / d * (r - d); z += pz / d * (r - d); hit = true;
        }
      }
      if (!hit) break;
    }
    return [x, z];
  }

  // The nearest spot to a point that is outdoors and clear of walls. Looks in the tiles that are loaded.
  openSpot(x, z, clear = 0.8) {
    const walls = [...this.tiles.values()].filter((t) => t.walls?.length && Math.hypot(t.cx - x, t.cz - z) < 500).map((t) => t.walls);
    const good = (px, pz) => {
      const hits = [0, 0, 0, 0];                             // walls crossed to the east, west, south and north
      for (const w of walls) for (let n = 0; n < w.length; n += 4) {
        const ax = w[n] - px, az = w[n + 1] - pz, bx = w[n + 2] - px, bz = w[n + 3] - pz, dx = bx - ax, dz = bz - az;
        const u = Math.max(0, Math.min(1, -(ax * dx + az * dz) / (dx * dx + dz * dz || 1)));
        if (Math.hypot(ax + dx * u, az + dz * u) < clear) return false;
        if ((az > 0) !== (bz > 0)) hits[ax - az * dx / dz > 0 ? 0 : 1]++;
        if ((ax > 0) !== (bx > 0)) hits[az - ax * dz / dx > 0 ? 2 : 3]++;
      }
      return hits.filter((h) => h % 2).length < 2;           // indoors it is odd on all sides; a hedge can make one odd
    };
    for (let r = 0; r < 80; r += 2) for (let a = 0, n = Math.max(1, Math.round(r * 2)); a < n; a++) {
      const px = x + Math.sin(a / n * 2 * Math.PI) * r, pz = z - Math.cos(a / n * 2 * Math.PI) * r;
      if (good(px, pz)) return [px, pz];
    }
    return [x, z];
  }

  // Where to stand to look at a thing: outdoors, a few steps from it if there is room, with the face towards it. Gives { x, z, yaw }.
  viewSpot(x, z) {
    const [a, b] = this.openSpot(x, z), beside = Math.hypot(a - x, b - z) > 0.5, out = beside ? Math.atan2(a - x, b - z) : 0, look = (c, d) => ({ x: c, z: d, yaw: Math.hypot(c - x, d - z) > 0.5 ? Math.atan2(c - x, d - z) : 0 });
    // A spot that counts as open can be in the middle of the thing, as in a pond. Then the edge of the thing may be in between.
    for (const strict of beside ? [true] : [true, false]) for (const back of [9, 6, 4]) for (const turn of [0, 0.5, -0.5, 1, -1, 1.5, -1.5]) {
      const c = a + Math.sin(out + turn) * back, d = b + Math.cos(out + turn) * back, [e, f] = this.openSpot(c, d); if (Math.hypot(e - c, f - d) < 0.1 && !(strict && this.between(a, b, c, d))) return look(c, d);
    }
    return look(a, b);
  }
  // Whether a wall stands between two spots.
  between(a, b, c, d) {
    const ux = c - a, uz = d - b;
    for (const t of this.near()) if (t.walls?.length && Math.hypot(t.cx - a, t.cz - b) < 500) for (let n = 0, w = t.walls; n < w.length; n += 4) {
      const vx = w[n + 2] - w[n], vz = w[n + 3] - w[n + 1], det = ux * vz - uz * vx; if (!det) continue;
      const p = w[n] - a, q = w[n + 1] - b, along = (p * vz - q * vx) / det, on = (p * uz - q * ux) / det; if (along > 0 && along < 1 && on > 0 && on < 1) return true;
    }
    return false;
  }

  // A point in the middle of a street, by its name or the start of it, or null.
  findStreet(text) {
    const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), q = plain(text.trim());
    if (!q) return null;
    if (!this.streetSpots) {
      this.streetSpots = new Map();
      for (const key of Object.keys(this.pack.tiles)) {
        const [i, k] = key.split(',').map(Number), t = this.pack.tile(i, k), cx = (i + 0.5) * this.pack.tileSize, cz = (k + 0.5) * this.pack.tileSize;
        for (let n = 0; n < t.streets.length; n += 5) {
          const name = t.names[t.streets[n + 4]], at = { x: (t.streets[n] + t.streets[n + 2]) / 200 + cx, z: (t.streets[n + 1] + t.streets[n + 3]) / 200 + cz };
          if (!this.streetSpots.has(name)) this.streetSpots.set(name, []); this.streetSpots.get(name).push(at);
        }
      }
    }
    const names = [...this.streetSpots.keys()], name = names.find((n) => plain(n) === q) ?? names.find((n) => plain(n).startsWith(q));
    if (name === undefined) return null;
    const spots = this.streetSpots.get(name), mx = spots.reduce((s, p) => s + p.x, 0) / spots.length, mz = spots.reduce((s, p) => s + p.z, 0) / spots.length;
    return spots.reduce((a, b) => (Math.hypot(b.x - mx, b.z - mz) < Math.hypot(a.x - mx, a.z - mz) ? b : a));
  }

  // The name of the nearest street within `reach` metres, or ''.
  street(x, z, reach = 30) {
    let best = reach, name = '';
    for (const t of this.around(x, z)) {
      for (const [ax, az, bx, bz, label] of t.streets) {
        const dx = bx - ax, dz = bz - az, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
        const d = Math.hypot(x - (ax + dx * u), z - (az + dz * u));
        if (d < best) { best = d; name = label; }
      }
    }
    return name;
  }

  get triangles() { let n = 0; for (const t of this.tiles.values()) for (const m of t.meshes) n += Math.min(m.geometry.drawRange.count, (m.geometry.index ?? m.geometry.attributes.position).count) / 3 * (m.isInstancedMesh ? m.count : 1); return n; }
}
