// The town around the player: makes meshes for the tiles that are near and
// throws away the ones that are far.

import * as THREE from 'three';
import { wallMaterial } from './walls.js';
import { treeShape, bushShape, coverTexture, plantRows } from './green.js';

export class World {
  constructor(scene, pack) {
    this.scene = scene; this.pack = pack; this.size = pack.tileSize; this.tiles = new Map(); this.at = null;
    // The ground is painted in a fixed order with no depth test: fields, then
    // roads, then everything that stands up. Flat layers cannot flicker.
    const flat = { vertexColors: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide };
    this.materials = { area: new THREE.MeshBasicMaterial(flat), line: new THREE.MeshBasicMaterial(flat), solid: new THREE.MeshBasicMaterial({ vertexColors: true }) };
    this.materials.wall = wallMaterial(); this.materials.plant = new THREE.MeshBasicMaterial({ vertexColors: true }); this.shapes = [treeShape(), bushShape()];
    const [r, g, b] = pack.ground;
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(12000, 12000).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(r / 255, g / 255, b / 255), depthTest: false, depthWrite: false }));
    this.ground.renderOrder = -3; this.ground.frustumCulled = false;
    scene.add(this.ground);
  }

  // Call every frame. Tiles are only looked at when the player has moved a bit.
  update(x, z, radius) {
    this.ground.position.set(x, 0, z);
    if (this.at && Math.hypot(x - this.at.x, z - this.at.z) < 15 && radius === this.at.radius) return;
    this.at = { x, z, radius };
    const s = this.size, want = new Set();
    for (let i = Math.floor((x - radius) / s); i <= Math.floor((x + radius) / s); i++) {
      for (let k = Math.floor((z - radius) / s); k <= Math.floor((z + radius) / s); k++) {
        const key = `${i},${k}`;
        want.add(key);
        if (!this.tiles.has(key)) this.tiles.set(key, this.build(i, k));
      }
    }
    for (const [key, t] of this.tiles) {
      if (want.has(key)) continue;
      for (const m of t.meshes) { this.scene.remove(m); if (m.isInstancedMesh) m.dispose(); else m.geometry.dispose(); if (m.material.map) { m.material.map.dispose(); m.material.dispose(); } }
      this.tiles.delete(key);
    }
  }

  build(i, k) {
    const data = this.pack.tile(i, k), t = { meshes: [], walls: new Float32Array(0), streets: [], names: [] };
    if (!data) return t;
    const cx = (i + 0.5) * this.size, cz = (k + 0.5) * this.size;
    for (const [name, order] of [['area', -2], ['line', -1], ['solid', 0], ['wall', 0]]) {
      const { pos, col, spot, size, kind, extra } = data[name] ?? {};
      if (!pos?.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3, true));
      if (spot) { g.setAttribute('spot', new THREE.BufferAttribute(spot, 2)); for (const [n, a] of Object.entries({ size, kind, extra })) g.setAttribute(n, new THREE.BufferAttribute(a, 4)); }
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, this.materials[name]);
      m.position.set(cx, 0, cz); m.scale.setScalar(0.01); m.renderOrder = order;
      m.matrixAutoUpdate = false; m.updateMatrix();
      this.scene.add(m); t.meshes.push(m);
    }
    if (data.cover) {                                        // the ground, one pixel for a square metre
      const s = this.size / 2, g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([-s, 0, -s, s, 0, -s, s, 0, s, -s, 0, s], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 2, 1, 0, 3, 2]);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: coverTexture(data.cover, this.size, this.pack.cover, i, k), depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
      m.position.set(cx, 0, cz); m.renderOrder = -1.5; this.scene.add(m); t.meshes.push(m);
    }
    if (data.plants) for (const [kind, shape] of this.shapes.entries()) {
      const rows = plantRows(data.plants, kind);
      if (!rows.length) continue;
      const m = new THREE.InstancedMesh(shape, this.materials.plant, rows.length), at = new THREE.Object3D(), tint = new THREE.Color();
      rows.forEach(([x, z, h, r], n) => {
        const luck = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;         // the same tree looks the same every time
        at.position.set(cx + x, 0, cz + z); at.rotation.y = luck * 6.28; at.scale.set(r, h, r); at.updateMatrix(); m.setMatrixAt(n, at.matrix);
        m.setColorAt(n, tint.setRGB(0.86 + luck * 0.22, 0.88 + (luck * 7 % 1) * 0.16, 0.82 + (luck * 13 % 1) * 0.2));
      });
      m.computeBoundingSphere(); this.scene.add(m); t.meshes.push(m);
    }
    t.walls = Float32Array.from(data.walls, (v, n) => v / 100 + (n % 2 ? cz : cx));
    for (let n = 0; n < data.streets.length; n += 5) {
      t.streets.push([data.streets[n] / 100 + cx, data.streets[n + 1] / 100 + cz, data.streets[n + 2] / 100 + cx, data.streets[n + 3] / 100 + cz, data.names[data.streets[n + 4]]]);
    }
    return t;
  }

  // The tiles on and around a point.
  *around(x, z) {
    const i = Math.floor(x / this.size), k = Math.floor(z / this.size);
    for (let a = i - 1; a <= i + 1; a++) for (let b = k - 1; b <= k + 1; b++) { const t = this.tiles.get(`${a},${b}`); if (t) yield t; }
  }

  // Moves a circle out of every wall it touches.
  push(x, z, r) {
    for (let pass = 0; pass < 3; pass++) {
      let hit = false;
      for (const t of this.around(x, z)) {
        const w = t.walls;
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
    const walls = [...this.tiles.values()].map((t) => t.walls).filter((w) => w?.length);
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

  get triangles() { let n = 0; for (const t of this.tiles.values()) for (const m of t.meshes) n += (m.geometry.index ?? m.geometry.attributes.position).count / 3 * (m.isInstancedMesh ? m.count : 1); return n; }
}
