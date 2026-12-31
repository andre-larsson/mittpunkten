// The map of the town: a sheet that fills the screen, and a small one in the
// corner. Both are drawn from public/map/<year>/plan.json, which the map build writes
// from the same shapes as the town itself. Under the lines there can be an
// aerial photo, if tools/map-photos.py has made any.

import { GRID, gridRef } from './grid.js';
import { Scores } from './score.js';
import { PlaceCard } from './places.js';
import { PlaceList } from './placelist.js';

const INK = { land: '#d8d4c0', casing: '#8f8a78', road: '#f7f4ea', path: '#a08a6a', house: '#8c6c5e', wall: '#5e463c', water: '#8fb0c4', rail: '#33302c', grid: '#3a5f8a', text: '#26221c', halo: '#f7f4ea', me: '#d0342c', goal: '#1c5fb8', line: '#ffd84a' };
const SMALL = new Set(['footway', 'path', 'cycleway', 'steps', 'track', 'bridleway', 'corridor']);
const SIGHT = 95, SHEET = 560, FINE = 2;                     // the small map: how far it shows, and the piece it is cut from, in metres and pixels per metre

const line = (d) => { const out = []; for (let n = 0, x = 0, z = 0; n < d.length; n += 2) { x += d[n]; z += d[n + 1]; out.push([x / 10, z / 10]); } return out; };
const trace = (path, pts, close) => { pts.forEach(([x, z], n) => (n ? path.lineTo(x, z) : path.moveTo(x, z))); if (close) path.closePath(); return path; };

export class TownMap {
  // `el` has the page's elements, `where()` tells where the player is, `go(x, z)` puts them somewhere and `visit(place)` to a place from the list.
  constructor(photos, el, where, go, visit) {
    Object.assign(this, { photos, el, where, go }); this.list = new PlaceList(el.list, visit); this.photo = null; this.lines = true; this.pictures = new Map(); this.listen();
  }

  // The map of another year. `town` comes from src/travel.js.
  enter({ about, pack, plan, file }) {
    this.card?.hide(); this.scores = null; this.el.score.hidden = true; this.el.go.hidden = true;
    Object.assign(this, { plan, places: pack.places, load: file, researched: !!about.researched, bounds: plan.bounds }); this.labels = []; this.card = new PlaceCard(this.el.card, () => file('places.json')); this.view = { x: 0, z: 0, scale: 1.4 }; this.goal = null; this.sheet = null;
    const soft = (c) => `rgb(${c.map((v, n) => Math.round(v * 0.5 + [236, 232, 216][n] * 0.5)).join(',')})`;
    this.areas = plan.areas.map(([c, rings]) => ({ fill: soft(c), path: rings.reduce((p, r) => trace(p, line(r), true), new Path2D()) }));
    this.houses = plan.houses.reduce((p, h) => h.reduce((q, r) => trace(q, line(r), true), p), new Path2D());
    this.water = plan.water.map(([w, l]) => [w, trace(new Path2D(), line(l))]); this.tunnels = plan.tunnels.map(([w, l]) => [w, trace(new Path2D(), line(l))]);
    const roads = new Map(); for (const [w, kind, l] of plan.roads) { const k = `${SMALL.has(kind) ? 0 : 1},${w}`; if (!roads.has(k)) roads.set(k, new Path2D()); trace(roads.get(k), line(l)); }
    this.roads = [...roads].map(([k, path]) => { const [big, w] = k.split(',').map(Number); return { big: big === 1, w, path }; }).sort((a, b) => a.w - b.w);
    this.rails = plan.rails.reduce((p, l) => trace(p, line(l)), new Path2D()); this.names = plan.names.map(([name, parts]) => ({ name, parts: parts.map(line) })); this.marks = plan.marks ?? [];
    this.list.enter({ places: this.places, marks: this.marks, named: plan.named ?? 0, streets: this.names.map((s) => s.name), street: (x, z, reach) => this.street(x, z, reach) });
    this.buttons(); if (this.open) this.show();
  }

  get open() { return !this.el.map.hidden; }
  show() { const p = this.where(); this.view.x = p.x; this.view.z = p.z; this.el.map.hidden = false; this.draw(); }
  hide() { this.el.map.hidden = true; }

  buttons() {
    const b = this.el.years; b.textContent = '';
    const add = (text, on, act) => { const e = document.createElement('button'); e.type = 'button'; e.textContent = text; e.setAttribute('aria-pressed', on()); e.addEventListener('click', () => { act(); for (const q of b.children) q.setAttribute('aria-pressed', q.on()); this.draw(); }); e.on = on; b.append(e); };
    add('Drawing', () => !this.photo, () => this.setPhoto(null));
    for (const p of this.photos) add(String(p.year), () => this.photo === p, () => this.setPhoto(p));
    if (this.photos.length) add('Lines on photo', () => this.lines, () => { this.lines = !this.lines; this.sheet = null; });
    if (this.researched) add('Confidence Score', () => !!this.scores?.open, () => { this.list.toggle(false); this.showScores(); });
    add('Places', () => this.list.open, () => { if (this.scores?.open) this.scores.toggle(); this.list.toggle(); });
  }
  // The scores are fetched the first time somebody asks for them.
  async showScores() {
    if (this.scores) { this.scores.toggle(); return; } if (this.fetching) return; this.fetching = true; this.note('Loading the Confidence Score…');
    try { this.scores = new Scores(await this.load('confidence.json'), this.plan, this.el.score, { line, trace, street: (x, z, reach) => this.street(x, z, reach), changed: () => this.draw() }); this.scores.toggle(); this.note(''); } catch { this.note('The Confidence Score did not load.'); }
    this.fetching = false; for (const q of this.el.years.children) q.setAttribute('aria-pressed', q.on()); this.draw();
  }
  setPhoto(p) { this.photo = p; this.sheet = null; if (p) this.picture(p); }
  // The picture of a year, loaded the first time it is asked for.
  picture(p) {
    if (!this.pictures.has(p.year)) {
      const entry = { image: null }, img = new Image(); this.pictures.set(p.year, entry); this.note(`Loading the photo of ${p.year}…`);
      entry.ready = new Promise((done, fail) => { img.onload = () => { entry.image = img; this.sheet = null; this.note(''); if (this.open) this.draw(); done(img); }; img.onerror = () => { this.pictures.delete(p.year); this.note(`The photo of ${p.year} did not load.`); fail(new Error('photo')); }; }); entry.ready.catch(() => {});
      img.src = `./map/${p.file}`;
    }
    return this.pictures.get(p.year);
  }
  note(text) { this.el.note.textContent = text; }

  // ---------------------------------------------------------------- drawing

  // Everything that lies still. `g` is a canvas of w by h pixels, with x, z in the middle.
  town(g, w, h, x, z, scale) {
    const px = 1 / scale, photo = this.photo && this.picture(this.photo).image; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = photo ? '#3c3f3a' : INK.land; g.fillRect(0, 0, w, h); g.setTransform(scale, 0, 0, scale, w / 2 - x * scale, h / 2 - z * scale); g.lineCap = g.lineJoin = 'round';
    if (photo) {
      const p = this.photo; g.imageSmoothingEnabled = scale < 3; g.drawImage(photo, p.west, p.north, p.wide, p.high); if (!this.lines) return;
      g.globalAlpha = 0.85; for (const r of this.roads) { g.strokeStyle = r.big ? '#ffffff' : INK.path; g.lineWidth = Math.max(r.big ? 0.7 : 0.4, 1.1 * px); g.stroke(r.path); }
      g.strokeStyle = INK.line; g.lineWidth = Math.max(0.35, 1.1 * px); g.stroke(this.houses); g.strokeStyle = '#ff7a5a'; g.stroke(this.rails); g.globalAlpha = 1;
    } else {
      for (const a of this.areas) { g.fillStyle = a.fill; g.fill(a.path, 'evenodd'); }
      g.strokeStyle = INK.water; for (const [w0, p] of this.water) { g.lineWidth = Math.max(w0, px); g.stroke(p); }
      g.strokeStyle = INK.path; g.setLineDash([4, 2.2]); for (const r of this.roads) if (!r.big && scale > 0.45) { g.lineWidth = Math.max(0.8, 0.9 * px); g.stroke(r.path); } g.setLineDash([]);
      g.strokeStyle = INK.casing; for (const r of this.roads) if (r.big) { g.lineWidth = Math.max(r.w + 1.2, 2.2 * px); g.stroke(r.path); }
      g.strokeStyle = INK.road; for (const r of this.roads) if (r.big) { g.lineWidth = Math.max(r.w, 1.2 * px); g.stroke(r.path); }
      g.fillStyle = INK.house; g.fill(this.houses, 'evenodd'); if (scale > 1.5) { g.strokeStyle = INK.wall; g.lineWidth = 0.8 * px; g.stroke(this.houses); }
      g.strokeStyle = INK.rail; g.lineWidth = Math.max(1.5, 1.4 * px); g.stroke(this.rails); if (scale > 0.8) { g.strokeStyle = INK.halo; g.lineWidth = 0.7; g.setLineDash([3, 3]); g.lineCap = 'butt'; g.stroke(this.rails); g.setLineDash([]); g.lineCap = 'round'; }
    }
    if (scale > 0.8) { g.strokeStyle = photo ? '#9fd4ff' : INK.grid; g.lineCap = 'butt'; g.setLineDash([2.5, 1.5]); for (const [w0, p] of this.tunnels) { g.lineWidth = w0; g.globalAlpha = 0.55; g.stroke(p); g.globalAlpha = 1; } g.setLineDash([]); }
  }

  draw() {
    const c = this.el.sheet, k = Math.min(devicePixelRatio || 1, 2), W = innerWidth, H = innerHeight; if (c.width !== Math.round(W * k) || c.height !== Math.round(H * k)) { c.width = Math.round(W * k); c.height = Math.round(H * k); }
    const g = c.getContext('2d'), v = this.view, at = (x, z) => [(x - v.x) * v.scale + W / 2, (z - v.z) * v.scale + H / 2];
    const scores = this.scores?.open ? this.scores : null;
    this.town(g, c.width, c.height, v.x, v.z, v.scale * k); if (scores) scores.paint(g, c.width, c.height, v.x, v.z, v.scale * k, k, !!this.photo); g.setTransform(k, 0, 0, k, 0, 0);
    const text = (s, x, y, size, colour = INK.text, turn = 0) => { g.save(); g.translate(x, y); g.rotate(turn); g.font = `600 ${size}px system-ui, "DejaVu Sans", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3.5; g.lineJoin = 'round'; g.strokeStyle = INK.halo; g.strokeText(s, 0, 0); g.fillStyle = colour; g.fillText(s, 0, 0); g.restore(); };
    // The grid that places are named after, with its letters at the top and its numbers to the left.
    g.strokeStyle = INK.grid; g.globalAlpha = 0.4; g.lineWidth = 1; g.beginPath(); const [x0, z0] = at(GRID.west, GRID.north), cell = GRID.size * v.scale, x1 = x0 + cell * GRID.cols, z1 = z0 + cell * GRID.rows;
    for (let i = 0; i <= GRID.cols; i++) { const x = Math.round(x0 + i * cell) + 0.5; g.moveTo(x, z0); g.lineTo(x, z1); } for (let i = 0; i <= GRID.rows; i++) { const y = Math.round(z0 + i * cell) + 0.5; g.moveTo(x0, y); g.lineTo(x1, y); } g.stroke(); g.globalAlpha = 1;
    if (scores && cell > 30) for (const [, west, north, s] of scores.squares()) { const [x, y] = at(west, north).map((v, n) => v + Math.min(cell / 2, n ? 18 : 22)); if (x > 28 && y > 80 && x < W && y < H) text(String(s[scores.ask]), x, y, cell > 60 ? 15 : 12); }
    // Street names along their streets, each at most once every 280 pixels.
    if (v.scale > 0.55 && (!this.photo || this.lines)) {
      const taken = [];
      for (const { name, parts } of this.names) {
        const own = []; for (const p of parts) {
          const [a, b] = [at(...p[0]), at(...p.at(-1))], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (m[0] < -60 || m[1] < -20 || m[0] > W + 60 || m[1] > H + 20 || own.some((q) => Math.hypot(q[0] - m[0], q[1] - m[1]) < 280)) continue;
          let turn = Math.atan2(b[1] - a[1], b[0] - a[0]); if (turn > Math.PI / 2) turn -= Math.PI; if (turn < -Math.PI / 2) turn += Math.PI; const half = name.length * 3.4, w = Math.abs(Math.cos(turn)) * half + 8, h = Math.abs(Math.sin(turn)) * half + 8;
          if (taken.some((q) => Math.abs(q[0] - m[0]) < q[2] + w && Math.abs(q[1] - m[1]) < q[3] + h)) continue; taken.push([...m, w, h]); own.push(m); text(name, ...m, 12, INK.text, turn);
        }
      }
    }
    // Names that can be clicked have a line under them, and `labels` keeps where they are.
    this.labels = []; const link = (s, x, y, size, colour, n, spot) => { if (x < -40 || y < -10 || x > W + 40 || y > H + 10) return; text(s, x, y, size, colour); if (!this.researched) return; g.font = `600 ${size}px system-ui, "DejaVu Sans", sans-serif`; const w = g.measureText(s).width; g.fillStyle = colour; g.fillRect(x - w / 2, y + size * 0.62, w, 1); this.labels.push({ x, y, w: w / 2, n, spot }); };
    if (v.scale > 0.75) this.marks.forEach(([word, mx, mz], n) => link(word, ...at(mx, mz), 11, '#8a3b1e', n, [mx, mz]));      // what places are for
    if (v.scale > 0.3) this.places.forEach((p, n) => { const [x, y] = at(p.x, p.z); g.fillStyle = INK.goal; g.beginPath(); g.arc(x, y, 3.5, 0, 7); g.fill(); link(p.name, x, y - 12, 12, INK.goal, this.marks.length + n, [p.x, p.z]); });
    for (let i = 0; i < GRID.cols; i++) { const x = x0 + (i + 0.5) * cell; if (x > 20 && x < W && cell > 16) text(String.fromCharCode(65 + i), x, 62, 14, INK.grid); } for (let i = 0; i < GRID.rows; i++) { const y = z0 + (i + 0.5) * cell; if (y > 76 && y < H && cell > 16) text(String(i + 1), 16, y, 14, INK.grid); }
    const bar = [10, 20, 50, 100, 200, 500, 1000].find((m) => m * v.scale > 70) ?? 1000; g.strokeStyle = INK.text; g.lineWidth = 2; g.beginPath(); g.moveTo(W - 24 - bar * v.scale, H - 24); g.lineTo(W - 24, H - 24); g.stroke(); text(`${bar} m`, W - 24 - bar * v.scale / 2, H - 38, 12);
    if (this.goal) this.pin(g, ...at(this.goal.x, this.goal.z)); const p = this.where(); this.arrow(g, ...at(p.x, p.z), p.yaw, 11);
  }
  pin(g, x, y) { g.strokeStyle = INK.halo; g.lineWidth = 4; g.fillStyle = INK.goal; g.beginPath(); g.arc(x, y, 6, 0, 7); g.stroke(); g.fill(); }
  arrow(g, x, y, yaw, r) { g.save(); g.translate(x, y); g.rotate(-yaw); g.beginPath(); g.moveTo(0, -r); g.lineTo(r * 0.72, r * 0.8); g.lineTo(0, r * 0.38); g.lineTo(-r * 0.72, r * 0.8); g.closePath(); g.lineWidth = 3; g.strokeStyle = '#ffffff'; g.stroke(); g.fillStyle = INK.me; g.fill(); g.restore(); }

  // The small map, every frame: a cut from a larger sheet that is only drawn again after a walk.
  mini(below) {
    const c = this.el.mini; if (c.hidden) return; const k = Math.min(devicePixelRatio || 1, 2), size = c.clientWidth, w = Math.round(size * k); if (!w) return; if (c.width !== w) c.width = c.height = w;
    const p = this.where(); if (!this.sheet || Math.hypot(p.x - this.sheet.x, p.z - this.sheet.z) > SHEET / 2 - SIGHT * 1.5) { const s = this.sheet?.canvas ?? document.createElement('canvas'); s.width = s.height = SHEET * FINE; this.sheet = { canvas: s, x: p.x, z: p.z }; this.town(s.getContext('2d'), s.width, s.height, p.x, p.z, FINE); }
    const g = c.getContext('2d'), scale = w / (SIGHT * 2), at = (x, z) => [(x - p.x) * scale + w / 2, (z - p.z) * scale + w / 2], s = this.sheet, half = SHEET / 2; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = INK.land; g.fillRect(0, 0, w, w); g.imageSmoothingQuality = 'medium';
    g.drawImage(s.canvas, ...at(s.x - half, s.z - half), SHEET * scale, SHEET * scale); if (below) { g.fillStyle = '#14120ea8'; g.fillRect(0, 0, w, w); g.setTransform(scale, 0, 0, scale, w / 2 - p.x * scale, w / 2 - p.z * scale); g.strokeStyle = '#e6dcae'; g.lineCap = 'butt'; for (const [t, path] of this.tunnels) { g.lineWidth = t; g.stroke(path); } g.setTransform(1, 0, 0, 1, 0, 0); }
    if (this.goal) { let [x, y] = at(this.goal.x, this.goal.z); const d = Math.hypot(x - w / 2, y - w / 2), r = w / 2 - 9 * k; if (d > r) { x = w / 2 + (x - w / 2) * r / d; y = w / 2 + (y - w / 2) * r / d; } this.pin(g, x, y); }
    this.arrow(g, w / 2, w / 2, p.yaw, 8 * k); g.font = `700 ${12 * k}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'top'; g.lineWidth = 3 * k; g.strokeStyle = INK.halo; g.strokeText('N', w / 2, 4 * k); g.fillStyle = INK.text; g.fillText('N', w / 2, 4 * k);
  }

  // ---------------------------------------------------------------- hands

  street(x, z, reach) { let best = reach, name = ''; for (const s of this.names) for (const p of s.parts) for (let n = 0; n < p.length - 1; n++) { const [a, b] = [p[n], p[n + 1]], dx = b[0] - a[0], dz = b[1] - a[1], u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(x - a[0] - dx * u, z - a[1] - dz * u); if (d < best) { best = d; name = s.name; } } return name; }
  // The name under a finger or the mouse, the nearest one if they lie close.
  label(e, room) { return this.labels.filter((l) => Math.abs(e.clientX - l.x) < l.w + room && Math.abs(e.clientY - l.y) < 8 + room).sort((a, b) => Math.hypot(e.clientX - a.x, (e.clientY - a.y) * 3) - Math.hypot(e.clientX - b.x, (e.clientY - b.y) * 3))[0]; }
  spot(e) { return [(e.clientX - innerWidth / 2) / this.view.scale + this.view.x, (e.clientY - innerHeight / 2) / this.view.scale + this.view.z]; }
  name(x, z) { return [gridRef(x, z) || 'off the grid', this.street(x, z, 25)].filter(Boolean).join('  '); }
  zoom(by, e) { const v = this.view, [x, z] = this.spot(e); v.scale = Math.max(0.12, Math.min(9, v.scale * by)); v.x = x - (e.clientX - innerWidth / 2) / v.scale; v.z = z - (e.clientY - innerHeight / 2) / v.scale; this.draw(); }
  choose(x, z) { this.goal = { x, z }; this.el.go.hidden = false; this.el.go.textContent = `Go to ${gridRef(x, z) || 'this spot'}`; this.draw(); }
  travel() { if (!this.goal) return; this.go(this.goal.x, this.goal.z); this.goal = null; this.el.go.hidden = true; this.hide(); }
  listen() {
    const c = this.el.sheet, down = new Map(); let moved = 0;
    c.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0016)), e); }, { passive: false });
    c.addEventListener('pointerdown', (e) => { down.set(e.pointerId, e); c.setPointerCapture(e.pointerId); if (down.size === 1) moved = 0; });
    c.addEventListener('pointermove', (e) => {
      const was = down.get(e.pointerId); if (!was) { this.el.under.textContent = this.name(...this.spot(e)); c.style.cursor = this.label(e, 2) ? 'pointer' : ''; return; }
      const other = [...down.values()].find((q) => q.pointerId !== e.pointerId); moved += Math.hypot(e.clientX - was.clientX, e.clientY - was.clientY);
      if (other) { const gap = (q) => Math.hypot(q.clientX - other.clientX, q.clientY - other.clientY) || 1; down.set(e.pointerId, e); this.zoom(gap(e) / gap(was), { clientX: (e.clientX + other.clientX) / 2, clientY: (e.clientY + other.clientY) / 2 }); return; }
      this.view.x -= (e.clientX - was.clientX) / this.view.scale; this.view.z -= (e.clientY - was.clientY) / this.view.scale; down.set(e.pointerId, e); this.draw();
    });
    const up = (e) => { if (!down.delete(e.pointerId) || e.type !== 'pointerup' || moved > 6 || down.size) return; const name = this.label(e, e.pointerType === 'touch' ? 10 : 2), [x, z] = name?.spot ?? this.spot(e); if (name) this.card.show(name.n); else this.card.hide(); this.el.under.textContent = this.name(x, z); if (this.scores?.open) this.scores.pick(x, z, this.view.scale); this.choose(x, z); };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('dblclick', () => this.travel());
    this.el.go.addEventListener('click', () => this.travel()); addEventListener('resize', () => { if (this.open) this.draw(); });
  }
}
