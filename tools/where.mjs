// Where is it? Takes squares, map ids, street or building names, or metres.
//   node tools/where.mjs N15-37 w1240529036 Norregatan -34,-653
// The last link opens Street View there, in a browser, to look at a thing. See "What not to use" in README.md.
import { readFileSync } from 'node:fs';
import { gridRef, gridBox } from '../src/grid.js';
import { projector } from './geo.mjs';

const f = JSON.parse(readFileSync('data/work/features.json')), all = [...f.buildings.map((b) => ({ ...b, pts: b.outer })), ...f.ways.map((w) => ({ ...w, pts: w.line })), ...f.areas.map((a) => ({ ...a, pts: a.outers.flat() }))];
const ORIGIN = [55.8377321, 13.3051287], [mx, mz] = projector(...ORIGIN)(ORIGIN[0] + 1, ORIGIN[1] + 1), streetView = (x, z) => `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${(ORIGIN[0] + z / mz).toFixed(6)},${(ORIGIN[1] + x / mx).toFixed(6)}`;
const mid = (pts) => [0, 1].map((n) => { const v = pts.map((p) => p[n]); return (Math.min(...v) + Math.max(...v)) / 2; });
const say = (what, x, z) => console.log(`${what}: ${gridRef(x, z) || 'outside the grid'}   ${Math.round(x)},${Math.round(z)}   http://localhost:5198/#${gridRef(x, z)}   ${streetView(x, z)}`);
for (const q of process.argv.slice(2)) {
  const box = gridBox(q), metres = /^(-?[\d.]+),\s*(-?[\d.]+)$/.exec(q);
  if (box) {
    const [x0, z0, x1, z1] = box, inside = all.filter((t) => { const [x, z] = mid(t.pts); return x >= x0 && x < x1 && z >= z0 && z < z1; });
    say(q, (x0 + x1) / 2, (z0 + z1) / 2);
    for (const t of inside.slice(0, 40)) console.log(`   ${t.id} ${t.kind} ${t.name || ''}`);
    if (inside.length > 40) console.log(`   and ${inside.length - 40} more`);
  } else if (metres) say(q, Number(metres[1]), Number(metres[2]));
  else {
    const found = all.filter((t) => t.id === q || t.name?.toLowerCase() === q.toLowerCase());
    for (const t of found) say(`${t.id} ${t.kind} ${t.name || ''}`.trim(), ...mid(t.pts));
    if (!found.length) console.log(`${q}: not found`);
  }
}
