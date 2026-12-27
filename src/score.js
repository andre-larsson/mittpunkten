// The Confidence Score on the map of the town: how good the evidence is for what the
// game shows of 1998. tools/confidence.mjs works the scores out, and the map build
// writes them to public/map/1998/confidence.json, in the same order as the houses and the
// roads of plan.json. src/map.js owns the sheet and calls `paint` after the town.

import { GRID, gridRef } from './grid.js';

// From made up to well supported: red, amber, teal, blue. They differ in lightness too, for those who do not see red and green apart.
const RAMP = [[164, 44, 38], [232, 163, 58], [84, 158, 152], [27, 74, 130]], PAPER = '#f4f1e6', EDGE = '#26221c';
export function colourOf(score) { const u = Math.max(0, Math.min(1, score / 100)) * (RAMP.length - 1), n = Math.min(RAMP.length - 2, Math.floor(u)); return `rgb(${RAMP[n].map((v, i) => Math.round(v + (RAMP[n + 1][i] - v) * (u - n))).join(',')})`; }
const inside = (x, z, ring) => { let odd = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) if ((ring[i][1] > z) !== (ring[j][1] > z) && x < (ring[j][0] - ring[i][0]) * (z - ring[i][1]) / (ring[j][1] - ring[i][1]) + ring[i][0]) odd = !odd; return odd; };
const toLine = (x, z, l) => { let best = Infinity; for (let n = 0; n < l.length - 1; n++) { const [a, b] = [l[n], l[n + 1]], dx = b[0] - a[0], dz = b[1] - a[1], u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); best = Math.min(best, Math.hypot(x - a[0] - dx * u, z - a[1] - dz * u)); } return best; };
export const make = (tag, text, className) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (className) e.className = className; return e; };

// The three questions with a mark of the colour, the level and, if there is one, the reason. `answers` are [score, word, reason].
export function rows(questions, answers) {
  const list = make('dl'); questions.forEach((q, n) => { const [score, word, why] = answers[n], dt = make('dt', q), i = make('i'); i.style.background = colourOf(score); dt.prepend(i); dt.append(make('b', word)); list.append(dt); if (why) list.append(make('dd', why)); }); return list;
}
export const heading = (text, score, tag = 'h3') => { const head = make('div', undefined, 'head'); head.append(make(tag, text)); if (score !== undefined) { const mark = make('strong', score); mark.style.borderColor = colourOf(score); head.append(mark); } return head; };

export class Scores {
  // `line` and `trace` are the map's own way to read a line and to draw it. `changed()` draws the sheet again.
  constructor(data, plan, el, { line, trace, street, changed }) {
    Object.assign(this, { data, el, trace, street, changed }); this.ask = 0; this.picked = null; this.layers = new Map();
    this.houses = plan.houses.map((h, n) => { const rings = h.map(line), [set, kind] = data.houses[n]; let [w, s, e, d] = [Infinity, Infinity, -Infinity, -Infinity]; for (const [x, z] of rings[0]) { w = Math.min(w, x); s = Math.min(s, z); e = Math.max(e, x); d = Math.max(d, z); } return { rings, set, title: data.names[n] ?? data.kinds[kind], box: [w, s, e, d] }; });
    this.roads = plan.roads.map(([width, , l], n) => ({ width, line: line(l), set: data.roads[n][0], title: data.kinds[data.roads[n][1]] }));
    this.yards = data.yards.map(([set, title, ring]) => ({ set, title, rings: [line(ring)] }));
    this.things = data.things.map(([set, kind, x, z, r]) => ({ set, title: data.kinds[kind], x, z, r }));
    this.panel();
  }

  get open() { return !this.el.hidden; }
  toggle() { this.el.hidden = !this.el.hidden; this.picked = null; if (this.open) this.tell(); }
  // The score of a set for the question that is asked: 0 is all three together, 1 to 3 is one of them.
  score(set) { const s = this.data.sets[set]; return this.ask ? s[this.ask - 1] / 3 * 100 : s[3]; }

  // Houses, roads and graves gathered by colour, so that a colour is one stroke of the brush.
  layer() {
    if (!this.layers.has(this.ask)) {
      const l = { roads: new Map(), yards: new Map(), houses: new Map() }, into = (map, key) => { if (!map.has(key)) map.set(key, new Path2D()); return map.get(key); };
      for (const r of this.roads) this.trace(into(l.roads, `${r.width} ${colourOf(this.score(r.set))}`), r.line);
      for (const [name, list] of [['yards', this.yards], ['houses', this.houses]]) for (const h of list) for (const ring of h.rings) this.trace(into(l[name], colourOf(this.score(h.set))), ring, true);
      this.layers.set(this.ask, l);
    }
    return this.layers.get(this.ask);
  }
  // On a canvas of w by h pixels, with x, z in the middle. `k` is pixels of the canvas to one of the page.
  paint(g, w, h, x, z, scale, k, photo) {
    const px = k / scale, l = this.layer(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = photo ? 0.35 : 0.72; g.fillStyle = PAPER; g.fillRect(0, 0, w, h); g.setTransform(scale, 0, 0, scale, w / 2 - x * scale, h / 2 - z * scale);
    g.globalAlpha = 0.24; for (const [, west, north, v] of this.squares()) { g.fillStyle = colourOf(v[this.ask]); g.fillRect(west, north, GRID.size, GRID.size); } g.globalAlpha = 1;
    for (const [colour, path] of l.yards) { g.globalAlpha = 0.75; g.fillStyle = colour; g.fill(path); g.globalAlpha = 1; }
    g.lineCap = g.lineJoin = 'round'; for (const [key, path] of l.roads) { const cut = key.indexOf(' '); g.strokeStyle = key.slice(cut + 1); g.lineWidth = Math.max(Number(key.slice(0, cut)) * 0.7, 1.1 * px); g.stroke(path); }
    for (const [colour, path] of l.houses) { g.fillStyle = colour; g.fill(path, 'evenodd'); if (scale / k > 1.1) { g.strokeStyle = EDGE; g.lineWidth = 0.8 * px; g.stroke(path); } }
    if (this.dots(scale / k)) for (const t of this.things) { g.beginPath(); g.arc(t.x, t.z, Math.max(t.r, 1.1, 3.2 * px), 0, 7); g.fillStyle = colourOf(this.score(t.set)); g.fill(); g.strokeStyle = PAPER; g.lineWidth = 1.2 * px; g.stroke(); }
    const p = this.picked; if (p) { const path = new Path2D(); if (p.box) path.rect(...p.box); else if (p.line) this.trace(path, p.line); else if (p.rings) for (const r of p.rings) this.trace(path, r, true); else path.arc(p.x, p.z, Math.max(p.r, 1.1, 3.2 * px) + 2 * px, 0, 7); for (const [colour, wide] of [[PAPER, 6], [EDGE, 3]]) { g.strokeStyle = colour; g.lineWidth = wide * px; g.stroke(path); } }
  }
  dots(scale) { return scale > 1.1; }
  // [name, west, north, scores and counts] of every square that has something in it.
  squares() { return (this.cells ??= Object.entries(this.data.squares).map(([ref, v]) => [ref, GRID.west + (ref.charCodeAt(0) - 65) * GRID.size, GRID.north + (Number(ref.slice(1)) - 1) * GRID.size, v])); }

  // What lies at a spot: a thing, a house, a grave quarter, a road, and if nothing does, the square.
  pick(x, z, scale) {
    const near = 9 / scale; let best = null, d = Infinity;
    if (this.dots(scale)) for (const t of this.things) { const e = Math.hypot(x - t.x, z - t.z) - t.r; if (e < Math.max(near, 1.5) && e < d) { d = e; best = t; } }
    best ??= this.houses.find((h) => x >= h.box[0] && z >= h.box[1] && x <= h.box[2] && z <= h.box[3] && inside(x, z, h.rings[0]) && !h.rings.slice(1).some((r) => inside(x, z, r))) ?? this.yards.find((y) => inside(x, z, y.rings[0]));
    if (!best) for (const r of this.roads) { const e = toLine(x, z, r.line) - r.width / 2; if (e < near * 0.6 && e < d) { d = e; best = r; } }
    const ref = gridRef(x, z), cell = ref && this.squares().find((c) => c[0] === ref.split('-')[0]);
    this.picked = best ? { ...best, box: undefined, ref } : cell ? { square: cell[0], box: [cell[1], cell[2], GRID.size, GRID.size], v: cell[3] } : null;
    if (best) this.picked.title += this.streetOf(best, x, z); this.tell();
  }
  streetOf(what, x, z) { const name = 'box' in what || 'line' in what ? this.street(x, z, 'line' in what ? 8 : 40) : ''; return name ? `, ${name}` : ''; }

  // ---------------------------------------------------------------- the panel

  panel() {
    const asks = this.el.querySelector('.asks'), key = this.el.querySelector('.key'); asks.textContent = key.textContent = '';
    ['All three', ...this.data.questions].forEach((text, n) => { const b = make('button', text); b.type = 'button'; b.setAttribute('aria-pressed', n === this.ask); b.addEventListener('click', () => { this.ask = n; [...asks.children].forEach((c, i) => c.setAttribute('aria-pressed', i === n)); this.tell(); this.changed(); }); asks.append(b); });
    this.data.levels.forEach((text, n) => { const li = make('li'), s = make('i'), at = Math.round(n / 3 * 100); s.style.background = colourOf(at); li.append(s, make('b', at), make('span', text)); key.append(li); });
  }
  tell() {
    const p = this.picked, d = this.data, out = this.el.querySelector('.detail'), v = p ? p.v : d.town; out.textContent = '';
    const s = !v && d.sets[p.set], many = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`; out.append(heading(!p ? 'The whole town' : p.square ? `Square ${p.square}` : p.title, v ? v[0] : s[3]));
    out.append(rows(d.questions, d.questions.map((_, n) => (v ? [v[n + 1], v[n + 1]] : [s[n] / 3 * 100, d.levels[s[n]], d.reasons[s[4 + n]]]))));
    if (v) out.append(make('p', `The mean of ${many(v[4], 'building')}, ${many(v[5], 'road')} and ${many(v[6], 'other thing')}, by the ground they cover.`));
    else { const cell = d.squares[p.ref.split('-')[0]]; if (cell) out.append(make('p', `At ${p.ref}. Square ${p.ref.split('-')[0]} scores ${cell[0]}.`)); }
    if (!p) out.append(make('p', 'Choose a house, a road or a square on the map to see what its score rests on.'));
    this.el.classList.toggle('picked', !!p); this.el.scrollTop = 0;      // on a phone the reasons need the room
  }
}
