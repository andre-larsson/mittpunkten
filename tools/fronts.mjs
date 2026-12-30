// What stands out from a front and needs a shape of its own: a balustrade, white corners, a turret, small gables.
// Three dormers in a mansard roof are here too. data/years/1998-fronts.json says which house has them, and which photo shows it. Everything flat (arches, courses,
// mouldings) is drawn by the shader in src/walls.js, after the names in `trim`.
//
// `walls` are the street fronts, { a, b, l, out }, `H` is how high the eaves are over the floor `base`.

import { stage } from './landmarks.mjs';

const STONE = [172, 126, 108], WHITE = [196, 194, 186], DARK = [74, 60, 54], RED = [146, 92, 76], ROOF = [112, 48, 44], IRON = [60, 50, 48], PANE = [92, 72, 60], SHEET = [142, 58, 44], GLASS = [40, 44, 48];

export function ornaments(told, { walls, base, H, wallCol, shadeOf }) {
  const faces = [], on = (at, along) => { const S = stage(at, along, shadeOf, base); faces.push(S.out.faces); return S; };
  // s runs along the wall from b to a, o out of it.
  const front = (w) => on(w.b, [(w.a[0] - w.b[0]) / w.l, (w.a[1] - w.b[1]) / w.l]);

  if (told.balustrade) for (const w of walls) {
    const m = front(w), h = told.balustrade, n = Math.max(1, Math.round(w.l / 3.2)), step = w.l / n;
    m.box('plaster', 0, w.l, H, H + 0.14, -0.3, 0.1, STONE); m.box('plaster', 0, w.l, H + h - 0.14, H + h, -0.28, 0.08, STONE);
    for (let i = 0; i <= n; i++) { const c = Math.min(w.l - 0.17, Math.max(0.17, i * step)); m.box('plaster', c - 0.17, c + 0.17, H + 0.14, H + h - 0.14, -0.27, 0.06, STONE); if (i === n) break; const many = Math.floor((step - 0.4) / 0.34); for (let k = 0; k < many; k++) { const s = i * step + 0.2 + (k + 0.5) * (step - 0.4) / many; m.box('plaster', s - 0.065, s + 0.065, H + 0.14, H + h - 0.14, -0.17, -0.04, STONE); } }
  }
  if (told.quoins) for (const w of walls) {
    const m = front(w), high = 0.36, n = Math.floor(H / high);
    for (let i = 0; i < n; i++) { const wide = i % 2 ? 0.36 : 0.56; for (const [s0, s1] of [[0, wide], [w.l - wide, w.l]]) m.box('plaster', s0, s1, i * high + 0.02, (i + 1) * high - 0.02, 0, 0.04, WHITE); }
  }
  if (told.dormers) for (const w of walls.slice().sort((p, q) => q.l - p.l).slice(0, 1)) {      // one wide dormer with arched windows, and narrow ones between them
    const m = front(w), n = told.dormers, step = Math.min(2.4, w.l * 0.68 / n), c = w.l / 2, h = step * n / 2 + 0.25, y = H + 0.12, O = 0.32, arch = (s, half, y0, y1, o, colour) => { const p = [[s - half, y0, o], [s + half, y0, o]]; for (let i = 0; i <= 8; i++) { const a = i * Math.PI / 8; p.push([s + Math.cos(a) * half, y1 - half + Math.sin(a) * half, o]); } m.sheet('plain', p, colour, [0, 0, 1]); };
    m.box('plaster', 0, w.l, H - 0.3, H + 0.02, 0, 0.26, WHITE); m.box('plaster', 0, w.l, H - 0.52, H - 0.3, 0, 0.1, WHITE);
    m.box('seams', c - h, c + h, y, y + 1.6, -0.4, O, SHEET);
    for (let i = 0; i < n; i++) { const s = c + (i - (n - 1) / 2) * step; m.box('seams', s - 0.72, s + 0.72, y + 1.6, y + 1.86, -0.4, O + 0.04, SHEET); arch(s, 0.52, y + 0.06, y + 1.68, O + 0.02, WHITE); arch(s, 0.4, y + 0.18, y + 1.55, O + 0.035, GLASS); m.box('plain', s - 0.4, s + 0.4, y + 0.95, y + 1.01, O + 0.03, O + 0.05, WHITE); m.box('plain', s - 0.025, s + 0.025, y + 0.18, y + 1.53, O + 0.03, O + 0.05, WHITE);
      if (i) { const q = s - step / 2; m.box('plain', q - 0.26, q + 0.26, y + 0.1, y + 1.4, O, O + 0.03, WHITE); m.box('plain', q - 0.16, q + 0.16, y + 0.2, y + 1.3, O + 0.03, O + 0.04, GLASS); } }
  }
  for (const g of told.gablets ?? []) {                      // a gable of brick with shoulders and a flat top, and a roof behind it
    const w = walls.map((v) => [v, Math.abs((g.at[0] - v.a[0]) * v.out[0] + (g.at[1] - v.a[1]) * v.out[1])]).sort((p, q) => p[1] - q[1])[0]?.[0]; if (!w) continue;
    const m = front(w), s = (g.at[0] - w.b[0]) * (w.a[0] - w.b[0]) / w.l + (g.at[1] - w.b[1]) * (w.a[1] - w.b[1]) / w.l, h = g.wide / 2, T = H + g.high, ring = [[-h, H - 0.55], [h, H - 0.55], [h, H + 0.75], [0.62, T - 0.25], [0.62, T], [-0.62, T], [-0.62, T - 0.25], [-h, H + 0.75]], O = 0.14, deep = 4.6;
    m.sheet('brick', ring.map(([u, y]) => [s + u, y, O]), wallCol, [0, 0, 1]); m.sheet('brick', ring.map(([u, y]) => [s + u, y, O - 0.45]), wallCol, [0, 0, -1]);
    for (let i = 1; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length], n = [q[1] - p[1], p[0] - q[0]]; m.sheet('plain', [[s + p[0], p[1], O + 0.05], [s + q[0], q[1], O + 0.05], [s + q[0], q[1], O - 0.5], [s + p[0], p[1], O - 0.5]], DARK, [n[0], n[1], 0]); }
    for (const k of [-1, 1]) { m.sheet('seams', [[s + k * h, H + 0.55, O - 0.4], [s, T - 0.35, O - 0.4], [s, T - 0.35, -deep], [s + k * h, H + 0.55, -deep]], ROOF, [k, 1, 0]); m.sheet('brick', [[s + k * h, H - 0.1, O], [s + k * h, H - 0.1, -deep], [s + k * h, H + 0.75, -deep * 0.3], [s + k * h, H + 0.75, O]], wallCol, [k, 0, 0]); }
    m.box('brick', s - h + 0.5, s + h - 0.5, H + 0.62, H + 0.72, O, O + 0.03, RED); m.box('brick', s - h + 0.5, s + h - 0.5, H + 0.86, H + 0.96, O, O + 0.03, RED);
    const eye = [...Array(10)].map((_, i) => { const a = i * Math.PI / 5; return [s + Math.cos(a) * 0.27, H + 1.75 + Math.sin(a) * 0.27, O + 0.02]; }); m.sheet('plain', eye, IRON, [0, 0, 1]);
  }
  if (told.turret) {                                         // eight sides from the ground up, a dome like an onion, a lantern and a spike
    const { corner, inward, r, wall, storeys } = told.turret, l = Math.hypot(inward[0] - corner[0], inward[1] - corner[1]), way = [(corner[0] - inward[0]) / l, (corner[1] - inward[1]) / l], brick = wallCol.map((v) => v * 0.82), m = on([corner[0] - way[0] * told.turret.in, corner[1] - way[1] * told.turret.in], way);
    const ring = (y, R) => [...Array(8)].map((_, i) => { const a = (i + 0.5) * Math.PI / 4; return [Math.cos(a) * R, y, Math.sin(a) * R]; });
    const belt = (name, y0, r0, y1, r1, colour) => { const p = ring(y0, r0), q = ring(y1, r1); for (let i = 0; i < 8; i++) { const k = (i + 1) % 8, a = (i + 1) * Math.PI / 4; m.sheet(name, [p[i], p[k], q[k], q[i]], colour, [Math.cos(a), (r0 - r1) / Math.max(0.05, y1 - y0) + 1e-3, Math.sin(a)]); } };
    const stage1 = (H - 0.5) / storeys, side = r * Math.cos(Math.PI / 8);
    belt('brick', -0.8, r, wall, r, brick); belt('plain', -0.8, r + 0.06, 0.5, r + 0.06, [107, 105, 99]);
    for (let n = 0; n < storeys; n++) {
      const y = 0.5 + n * stage1; if (n) { belt('plain', y - 0.12, r + 0.09, y + 0.12, r + 0.09, DARK); }
      for (const u of [0.79, 0.86]) belt('brick', y + u * stage1 - 0.04, r + 0.02, y + u * stage1 + 0.04, r + 0.02, RED);
      for (const k of [-1, 0, 1]) { const a = k * Math.PI / 4; m.picture('sash', [Math.cos(a) * side, y + stage1 * 0.27, Math.sin(a) * side], 1.05, stage1 * 0.54, [Math.cos(a), 0, Math.sin(a)], PANE, 0.05); }
    }
    belt('brick', wall - 0.5, r + 0.05, wall - 0.3, r + 0.12, RED); belt('brick', wall - 0.3, r + 0.12, wall, r + 0.24, brick);
    const S = [[0, 0.42], [0.35, 0], [0.95, -0.5], [1.5, -0.46], [2.1, -0.5], [2.7, -0.82], [3.2, -1.35], [3.45, -1.72]]; for (let i = 0; i < S.length - 1; i++) belt('seams', wall + S[i][0], r + S[i][1], wall + S[i + 1][0], r + S[i + 1][1], ROOF);
    const top = wall + 3.45; belt('plain', top, 0.43, top + 0.35, 0.43, ROOF); belt('plain', top + 0.35, 0.22, top + 1.15, 0.22, IRON); for (let i = 0; i < 8; i += 2) { const a = (i + 0.5) * Math.PI / 4, c = [Math.cos(a) * 0.4, Math.sin(a) * 0.4]; m.box('plain', c[0] - 0.06, c[0] + 0.06, top + 0.35, top + 1.15, c[1] - 0.06, c[1] + 0.06, ROOF); }
    belt('plain', top + 1.15, 0.45, top + 1.3, 0.8, ROOF); belt('plain', top + 1.3, 0.8, top + 1.75, 0.36, ROOF); belt('plain', top + 1.75, 0.36, top + 2.9, 0.04, ROOF); m.box('plain', -0.025, 0.025, top + 2.8, top + 4.9, -0.025, 0.025, IRON);
  }
  return faces.flat();
}
