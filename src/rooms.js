// The inside of places, and other things that were made by hand: tiles, brick,
// boards, doors and signs. The pictures are drawn here, pixel by pixel. The
// light is already in the colours of the corners, from tools/station.mjs.

import * as THREE from 'three';
import { LOOKS, SPAN, WORDS, aspect } from './roomlooks.js';
import { materialAt } from './walls.js';
import { nightly } from './light.js';

const P = 128;
const rnd = (a, b, c = 0) => { let h = Math.imul(a + 1, 374761393) ^ Math.imul(b + 1, 668265263) ^ Math.imul(c + 1, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const grey = (f) => (x, y) => { const v = f(x, y); return [v, v, v]; };
const blot = (x, y, n, salt) => {                            // soft stains that repeat
  const s = P / n, gx = x / s, gy = y / s, i = Math.floor(gx), k = Math.floor(gy), f = gx - i, g = gy - k, at = (a, b) => rnd(a % n, b % n, salt), e = f * f * (3 - 2 * f), h = g * g * (3 - 2 * g);
  return (at(i, k) * (1 - e) + at(i + 1, k) * e) * (1 - h) + (at(i, k + 1) * (1 - e) + at(i + 1, k + 1) * e) * h;
};
const inBox = (x, y, x0, y0, x1, y1) => x >= x0 && x < x1 && y >= y0 && y < y1;
// Glass with bars. `night` is dark glass seen from outside, the other one lets the grey day in.
const panes = (cols, rows, bar, night, edge = 4, thin = 3) => (x, y) => {
  if (x < edge || y < edge || x >= P - edge || y >= P - edge) return bar;
  const fx = (x - 4) * cols / (P - 8), fy = (y - 4) * rows / (P - 8), px = (fx % 1) * (P - 8) / cols, py = (fy % 1) * (P - 8) / rows;
  if (px < thin || py < thin) return bar;
  const v = rnd(Math.floor(fx), Math.floor(fy), 5) * 10 + (rnd(x, y, 6) - 0.5) * 6; return night ? [46 + v, 50 + v, 54 + v] : [206 + v, 214 + v, 216 + v];
};
// Field stones of all sizes, 30 to 60 cm, with dark gaps between them: every pixel belongs to the nearest of a scattered set of points.
const CELLS = 6, field = (x, y) => {
  const s = P / CELLS, i = Math.floor(x / s), k = Math.floor(y / s); let one = 99, two = 99, who = 0;
  for (let a = i - 1; a <= i + 1; a++) for (let b = k - 1; b <= k + 1; b++) { const u = (a + CELLS) % CELLS, v = (b + CELLS) % CELLS, d = Math.hypot((x - (a + 0.5 + (rnd(u, v, 41) - 0.5) * 0.75) * s) * 0.86, y - (b + 0.5 + (rnd(u, v, 42) - 0.5) * 0.7) * s); if (d < one) { two = one; one = d; who = v * CELLS + u; } else if (d < two) two = d; }
  const gap = two - one, tone = rnd(who, 3, 43), round = Math.min(1, gap / 9); if (gap < 1.4) return [40, 38, 35];
  const v = 86 + tone * 44 + round * 22 + (rnd(x, y, 44) - 0.5) * 16; return [v * (1 + (rnd(who, 5, 45) - 0.5) * 0.12), v, v * (1 - (rnd(who, 6, 46) - 0.4) * 0.12)];
};
// A pointed arch that is `r` wide at half its width: how far inside it a pixel is, or less than 0 outside. y goes up from the sill.
const pointed = (x, y, r, spring) => { const h = Math.abs(x - 63.5); return y < spring ? r - h : 2 * r - Math.hypot(h + r, (y - spring) * 1.15); };
const NONE = [128, 128, 128, 0], sashes = (x, y) => { if (x < 9 || y < 5 || x >= P - 9 || y >= P - 5) return [58, 50, 44]; if (y > 84 && y < 89) return [64, 56, 48]; const v = (y / P) * 26 + (rnd(x >> 2, y >> 2, 51) - 0.5) * 5; return [44 + v, 50 + v, 54 + v]; };
const DRAW = {
  // Sheet metal: seams that stand up every 60 cm, and joints that are staggered.
  seams: grey((x, y) => { const e = x % 32, n = x >> 5, k = (y + (n & 1) * 32) % 64; return (e < 2 ? 98 : e < 4 ? 148 : 126 + (rnd(n, (y + (n & 1) * 32) >> 6, 52) - 0.5) * 14 + (blot(x, y, 4, 53) - 0.5) * 12) - (k < 1 ? 20 : 0); }),
  // The church: a window with two lights and a circle over them, boards against the wind before the bells, arches without a window, a rose, a dial and a door.
  lancet: (x, y) => { const d = pointed(x, y, 62, 74); if (d < 0) return NONE; if (d < 9) return [150, 142, 124]; if (y < 6) return [120, 146, 130]; const c = Math.hypot(x - 63.5, (y - 88) * 0.75), h = Math.abs(x - 63.5); if (y > 66 ? Math.abs(c - 23) < 4 || (c > 27 && y < 92) : h < 5 || y > 62) return [146, 138, 120]; const v = (rnd((x + y) >> 3, (x - y + 256) >> 3, 54) - 0.5) * 22; return (x + y) % 12 === 0 || (x - y + 240) % 12 === 0 ? [44, 46, 46] : [70 + v, 78 + v, 80 + v]; },
  louvre: (x, y) => { const d = pointed(x, y, 62, 100); if (d < 0) return NONE; return d < 10 ? [104, 62, 50] : d < 16 ? [70, 42, 36] : (y % 9) < 4 ? [30, 28, 26] : [62 + (rnd(y / 9 | 0, 0, 55) - 0.5) * 12, 54, 46]; },
  blind: (x, y) => { const d = pointed(x, y, 60, 84); if (d < 0) return NONE; const v = d < 8 ? 74 : d < 14 ? 92 : 112 + (rnd(x >> 3, y >> 2, 56) - 0.5) * 12; return [v, v, v]; },
  rose: (x, y) => { const dx = x - 63.5, dy = y - 63.5, r = Math.hypot(dx, dy); if (r > 63) return NONE; const a = Math.abs(((Math.atan2(dy, dx) / Math.PI * 4 + 8) % 1) - 0.5) * r * 0.8; return r > 52 || Math.abs(r - 17) < 4 || (r > 17 && a < 3) ? [150, 142, 124] : [62 + rnd(x >> 3, y >> 3, 57) * 16, 70, 74]; },
  dial: (x, y) => { const dx = x - 63.5, dy = y - 63.5, r = Math.hypot(dx, dy); if (r > 63) return NONE; if (r > 57) return [40, 42, 42]; const a = Math.atan2(dx, dy), t = Math.abs(((a / Math.PI * 6 + 24.5) % 1) - 0.5) * r * Math.PI / 6; if (r > 41 && r < 54 && t < 3) return [30, 30, 32]; const hand = (q, len, w) => { const c = Math.cos(q), n = Math.sin(q), along = dx * n + dy * c; return along > -8 && along < len && Math.abs(dx * c - dy * n) < w; }; return hand(5.655, 50, 2.6) || hand(6.09, 33, 3.6) ? [28, 28, 30] : [226, 222, 206]; },      // six minutes to midnight, or to noon
  portal: (x, y) => { const d = pointed(x, y, 62, 62); if (d < 0) return NONE; if (d < 20) return d % 7 < 3 ? [70, 42, 36] : [126, 74, 60]; if (y > 78) return [112, 66, 54]; const h = Math.abs(x - 63.5); return h < 1.2 ? [26, 20, 16] : Math.abs(y - 18) < 2 || Math.abs(y - 58) < 2 ? [38, 36, 34] : x % 7 === 0 ? [62, 42, 28] : [104 + (rnd(x / 7 | 0, 0, 58) - 0.5) * 16, 72, 46]; },
  // Town arms in low relief: a shield under a crown. Only the shape, the real ones are finer.
  crest: (x, y) => { const h = Math.abs(x - 63.5), v = y < 34 ? 40 * Math.sqrt(Math.max(0, y / 34)) : 40, inside = y < 84 && h < v, crown = y > 90 && y < 122 && h < 38 && (y < 104 || x % 19 < 11); if (!inside && !crown) return y > 4 && h < 58 ? [124, 124, 122] : [112, 112, 110]; if (crown) return y < 95 ? [92, 92, 90] : [146, 146, 142]; return h > v - 4 || y > 80 ? [92, 92, 90] : Math.abs(y - 46 + Math.abs(h - 16)) < 4 ? [156, 156, 152] : [134, 134, 131]; },
  sash: sashes, sashlit: sashes,
  // Rådhuset: green frames. The chapels: pale frames under a round arch, and a pointed arch of pale plaster with a trefoil over a window of wood. Sjöhusgården: thatch.
  greensash: (x, y) => (x < 9 || y < 5 || x >= P - 9 || y >= P - 5 || Math.abs(x - 63.5) < 4 || Math.abs(y - 84) < 3 ? [60, 82, 64] : sashes(x, y).map((v) => Math.min(v, 82))),
  roundglass: (x, y) => { const h = Math.abs(x - 63.5), r = y < 88 ? h / 63.5 : Math.hypot(h / 63.5, (y - 88) / 39.5); if (r > 1) return NONE; return r > 0.86 || y < 5 || Math.abs(h - 21) < 2.5 || Math.abs(y - 46) < 2 || Math.abs(y - 88) < 2 ? [172, 172, 164] : sashes(20 + x % 40, y % 80); },
  gothic: (x, y) => { const d = pointed(x, y, 62, 66), h = Math.abs(x - 63.5); if (d < 0) return NONE; if (d < 11 && y > 60) return [186, 178, 150]; if (y > 74) { const r = Math.min(Math.hypot(h - 13, y - 86), Math.hypot(h, y - 99)); return r < 13 ? [92, 58, 46] : [178, 170, 144]; } if (y > 68) return [186, 178, 150]; return h > 50 && y > 60 ? [120, 74, 62] : h > 48 || y < 5 || y > 63 || h < 3 || Math.abs(h - 26) < 2 || Math.abs(y - 34) < 2 ? [132, 98, 62] : sashes(20 + x % 40, 10 + y % 60); },
  thatch: grey((x, y) => 124 + (rnd(x >> 1, y >> 4, 62) - 0.5) * 34 + (rnd(x, y >> 2, 63) - 0.5) * 18 + (blot(x, y, 4, 64) - 0.5) * 26 - (y % 43 < 3 ? 12 : 0)),
  fieldstone: field, turf: (x, y) => { const v = 122 + (blot(x, y, 5, 47) - 0.5) * 30 + (rnd(x, y, 48) - 0.5) * 34; return [v + blot(x, y, 3, 49) * 10, v, v - 6]; },
  plain: grey((x, y) => 128 + (rnd(x, y, 1) - 0.5) * 8),
  // White glazed bricks of 20 by 10 cm. Some have gone yellow, and a few have fallen off.
  tile: (x, y) => {
    const row = y >> 3, at = (x + (row & 1) * 8) % P, n = at >> 4, joint = (y & 7) === 7 || (at & 15) === 15, luck = rnd(n, row, 2), old = blot(x, y, 4, 3);
    if (luck > 0.988 && !joint) return [104, 84, 58];
    if (joint) return [98 - old * 18, 95 - old * 20, 82 - old * 22];
    const v = 126 + (luck - 0.5) * 12 + ((y & 7) === 0 ? 7 : 0) - Math.max(0, old - 0.6) * 34; return [v, v - 1 - old * 5, v - 4 - old * 16];
  },
  brick: grey((x, y) => materialAt('brick', x, P - 1 - y)), plaster: grey((x, y) => materialAt('plaster', x, y)), concrete: grey((x, y) => 126 + (blot(x, y, 4, 9) - 0.5) * 26 + (blot(x, y, 16, 8) - 0.5) * 12 + (rnd(x, y, 11) - 0.5) * 10),
  asphalt: grey((x, y) => 126 + (blot(x, y, 5, 12) - 0.5) * 22 + (rnd(x, y, 13) - 0.5) * 26),
  stone: grey((x, y) => { const j = x % 32 === 0 || y % 32 === 0; return j ? 100 : 126 + (rnd(x >> 5, y >> 5, 14) - 0.5) * 14 + (rnd(x, y, 15) - 0.5) * 16; }),
  panel: grey((x, y) => { const e = y % 11; return e === 0 ? 86 : e === 1 ? 142 : 127 + (rnd(y / 11 | 0, 0, 16) - 0.5) * 8 + (rnd(x >> 3, y, 17) - 0.5) * 6; }),
  boards: grey((x, y) => { const e = x % 12; return e === 0 ? 84 : 126 + (rnd(x / 12 | 0, 0, 18) - 0.5) * 22 + (rnd(x, y >> 2, 19) - 0.5) * 8; }),
  rooftile: grey((x, y) => { const e = x % 16, f = y % 22; return (f < 3 ? 86 : 118) + Math.sin(e / 16 * Math.PI) * 26 + (rnd(x >> 4, y / 22 | 0, 20) - 0.5) * 18; }),
  skylight: (x, y) => ((x % 32) < 2 || (y % 32) < 2 ? [70, 62, 56] : [204 + rnd(x >> 5, y >> 5, 21) * 24, 210 + rnd(x >> 5, y >> 5, 21) * 22, 210 + rnd(x >> 5, y >> 5, 21) * 20]),
  panes: panes(3, 4, [196, 194, 184], false), darkpanes: panes(3, 4, [198, 196, 188], true), ochrepanes: panes(2, 4, [206, 156, 78], true, 11, 7), ochrelit: panes(2, 4, [206, 156, 78], true, 11, 7), archglass: panes(6, 5, [58, 50, 44], true),
  door: (x, y) => { const h = Math.abs(x - 63.5); if (h < 1) return [22, 18, 16]; const c = h > 58 || y < 4 || y > 122; if (c) return [54, 42, 36]; const u = h % 62; if (inBox(u, y, 12, 62, 50, 112)) return u % 13 < 2 || y % 17 < 2 ? [52, 40, 34] : [86 + rnd(x, y, 22) * 10, 84 + rnd(x, y, 22) * 10, 70]; if (u < 8 && y > 52 && y < 60) return [150, 122, 60]; return inBox(u, y, 12, 12, 50, 50) ? [58, 45, 38] : [68, 53, 44]; },
  steeldoor: (x, y) => { const h = Math.abs(x - 63.5); if (h < 1) return [24, 24, 24]; if (h > 60 || y > 124) return [58, 58, 54]; const rust = Math.max(0, blot(x, y, 6, 23) - 0.6) * 120 + (y < 20 ? (20 - y) * 1.6 : 0), v = 84 + (rnd(x, y, 24) - 0.5) * 8 - (y % 42 < 2 ? 18 : 0); if (inBox(h, y, 2, 58, 12, 66)) return [40, 40, 40]; if (inBox(x, y, 40, 56, 88, 61)) return [112, 108, 98]; return [v + rust * 0.5, v + 4 - rust * 0.1, v - rust * 0.3]; },
  ticket: (x, y) => { if (y < 42) return [92, 52, 40].map((c) => c + (rnd(x >> 3, y >> 2, 25) - 0.5) * 14); if (y < 48) return [120, 116, 108]; const u = x % 32; if (u < 3 || y > 120 || (y > 84 && y < 88)) return [54, 42, 36]; if (inBox(u, y, 8, 50, 28, 82)) return [92 + rnd(x, y, 26) * 10, 88, 66]; return [66, 66, 58]; },
  mesh: (x, y) => ((x % 16) < 3 || (y % 16) < 3 ? [128, 128, 128] : [128, 128, 128, 0]), stripes: grey((x, y) => (x % 64 < 32 ? 126 : 210) + (rnd(x, y, 33) - 0.5) * 8),
  clock: (x, y) => { const dx = x - 63.5, dy = y - 63.5, r = Math.hypot(dx, dy); if (r > 63) return [150, 142, 120]; if (r > 56) return [32, 34, 36]; const a = Math.atan2(dx, dy), t = Math.abs(((a / Math.PI * 6 + 24.5) % 1) - 0.5) * r * Math.PI / 6; if (r > 44 && t < 1.8) return [30, 30, 30]; const hand = (q, len, w) => { const c = Math.cos(q), s = Math.sin(q), along = dx * s + dy * c, off = Math.abs(dx * c - dy * s); return along > -6 && along < len && off < w; }; return hand(0.97, 44, 1.8) || hand(-1.49, 30, 2.6) ? [24, 24, 24] : [214, 210, 196]; },      // it stopped at 9.10
  frieze: (x, y) => { const u = Math.abs((x % 32) - 16) / 16, v = Math.abs((y % 32) - 16) / 16, d = Math.abs(u + v - 0.72); return d < 0.15 ? [196, 188, 166] : [96, 46, 36].map((c) => c + (rnd(x >> 2, y >> 2, 27) - 0.5) * 12); },
};
// Signs: [text, paint, ground, how much of the width the letters take].
const SIGNS = { eslov: ['Eslöv', '#f4f4ee', '#1c3f78', 0.74], exit: ['Utgång', '#f4f4ee', '#1c3f78', 0.8], trains: ['Till tågen', '#f4f4ee', '#1c3f78', 0.86], tickets: ['BILJETTER', '#e8dcb8', '#2c211c', 0.88], luggage: ['RESGODS', '#e8dcb8', '#2c211c', 0.84], waiting: ['VÄNTSAL', '#e8dcb8', '#2c211c', 0.84], toilets: ['TOALETTER', '#e8dcb8', '#2c211c', 0.88], year: ['1914', '#3a2a24', '#8a4a3a', 0.6] };

// Pictures that are easier to draw with lines and letters. The canvas is P by P, and stretched to the size of the thing.
const text = (g, t, x, y, size, ink, wide = 1, align = 'center') => { g.save(); g.translate(x, y); g.scale(1 / wide, 1); g.fillStyle = ink; g.font = `600 ${size}px "Helvetica Neue", Arial, "DejaVu Sans", sans-serif`; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(t, 0, 0); g.restore(); };
const box = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
const LINES = {
  bike: (g) => { g.strokeStyle = '#1c1c1e'; g.lineWidth = 5; for (const x of [27, 101]) { g.beginPath(); g.ellipse(x, 88, 23, 36, 0, 0, 7); g.stroke(); } g.strokeStyle = '#b8b8b8'; g.lineWidth = 6; g.beginPath(); for (const [a, b] of [[[27, 88], [48, 42]], [[48, 42], [86, 38]], [[86, 38], [58, 88]], [[58, 88], [27, 88]], [[58, 88], [46, 28]], [[101, 88], [84, 20]]]) { g.moveTo(...a); g.lineTo(...b); } g.stroke(); g.strokeStyle = '#1c1c1e'; g.lineWidth = 8; g.beginPath(); g.moveTo(36, 25); g.lineTo(56, 25); g.moveTo(74, 17); g.lineTo(92, 17); g.stroke(); },
  pump: (g) => { box(g, '#c9c7bf', 0, 0, P, P); box(g, '#2a2d2e', 14, 8, 100, 34); for (const [n, t] of ['0000,00', '000,00', '7,79'].entries()) text(g, t, 106, 15 + n * 10, 10, '#d6e0a8', 1, 'right'); for (const [n, t] of ['95', '98', 'D'].entries()) { box(g, ['#3f7a4a', '#a83a30', '#3a3a3c'][n], 14 + n * 35, 50, 30, 16); text(g, t, 29 + n * 35, 59, 13, '#f0eee4'); box(g, '#3c3e40', 20 + n * 35, 70, 18, 30); box(g, '#18181a', 25 + n * 35, 74, 8, 22); } box(g, '#8f8d86', 0, 106, P, 2); box(g, '#8f8d86', 0, 122, P, 6); },
  prices: (g) => { box(g, '#ece9dc', 0, 0, P, P); for (const [n, [a, b]] of [['95', '7,79'], ['98', '8,09'], ['DIESEL', '6,29']].entries()) { box(g, '#26282a', 4, 4 + n * 42, 120, 37); text(g, a, 9, 23 + n * 42, a.length > 2 ? 15 : 24, '#f0eee4', 1.15, 'left'); text(g, b, 120, 23 + n * 42, 32, '#f3d65a', 1.15, 'right'); } },
  phonebox: (g) => { g.strokeStyle = '#7e8a84'; g.lineWidth = 7; g.strokeRect(3, 3, P - 6, P - 6); box(g, '#7e8a84', 0, 84, P, 5); box(g, '#77837d', 0, 108, P, 20); g.lineWidth = 1; g.strokeStyle = '#c4cec8'; for (let n = -4; n < 12; n += 3) { g.beginPath(); g.moveTo(n * 14, 84); g.lineTo(n * 14 + 50, 4); g.stroke(); } },
  timetable: (g) => { box(g, '#e6e3d6', 0, 0, P, P); box(g, '#1f4a86', 0, 0, P, 20); for (let y = 28; y < 122; y += 7) for (let x = 8; x < 116; x += 14) if (rnd(x, y, 40) < 0.8) box(g, '#55565a', x, y, 9, 3); },
  posters: (g) => { box(g, '#8d8a80', 0, 0, P, P); for (const [n, [c, d]] of [['#a63a32', '#f0e6c8'], ['#d9cfae', '#2c3a4e'], ['#2f4f6e', '#e8d27a'], ['#c9b45a', '#4a2a24']].entries()) { const x = 4 + (n & 1) * 62, y = 4 + (n >> 1) * 62; box(g, c, x, y, 57, 57); box(g, d, x + 7, y + 8, 43, 9); box(g, d, x + 14, y + 22, 28, 18); for (const k of [45, 50]) box(g, d, x + 9, y + k, 39, 2); } g.clearRect(0, 0, 0, 0); },
  hoop: (g) => { box(g, '#d9d7cc', 0, 0, P, P); g.strokeStyle = '#a8412c'; g.lineWidth = 6; g.strokeRect(5, 5, P - 10, P - 10); g.strokeRect(42, 58, 44, 44); },
  // The cinema: its invented name, Bio Grafen, in neon tubes on nothing, four glass doors with a row of letters over them, and a case with a poster of no film in particular.
  neon: (g) => {
    g.clearRect(0, 0, P, P);
    const TUBES = { B: 'M2 24V104M2 24H14C32 24 32 62 14 62H2M14 62C36 62 36 104 14 104H2', I: 'M2 24V104', O: 'M17 24C-4 24 -4 104 17 104C38 104 38 24 17 24', G: 'M30 38C24 18 2 18 2 64C2 110 30 110 30 84V70H18', R: 'M2 24V104M2 24H14C34 24 34 64 14 64H2M14 64L30 104', A: 'M0 104L15 24L30 104M6 78H24', F: 'M28 24H2V104M2 62H22', E: 'M28 24H2V104H28M2 62H22', N: 'M2 104V24L28 104V24' };
    for (const [word, top, wide, first] of [['BIO', 0, 146, 26], ['GRAFEN', P / 2, 253, 12]]) {
      g.save(); g.translate(0, top); g.scale(P / wide, 0.5); g.translate(first, 0); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#ff4436'; g.lineWidth = 9;
      for (const c of word) { g.stroke(new Path2D(TUBES[c])); g.translate(c === 'I' ? 16 : 40, 0); } g.restore();
    }
  },
  cinemadoors: (g) => {
    box(g, '#1d2a26', 0, 0, P, P); for (const [n, t] of ['B', 'I', 'O'].entries()) { box(g, '#e6e2d8', 3 + n * 31, 4, 28, 30); text(g, t, 17 + n * 31, 20, 27, '#a8261f', 1.05); } box(g, '#e6e2d8', 96, 4, 28, 30); g.fillStyle = '#a8261f'; g.beginPath(); g.arc(110, 19, 11, 0, 7); g.fill(); g.fillStyle = '#e6e2d8'; for (let a = 0; a < 5; a++) { g.beginPath(); g.arc(110 + Math.cos(a * 1.257) * 6, 19 + Math.sin(a * 1.257) * 6, 2.3, 0, 7); g.fill(); }
    for (let n = 0; n < 4; n++) { const x = 4 + n * 31; box(g, '#39413f', x, 40, 26, 82); box(g, '#4a5250', x, 40, 26, 24); for (const [y, c] of [[52, '#c8c4b6'], [70, n % 2 ? '#8a3a34' : '#b9b7a6']]) if (rnd(n, y, 61) < 0.8) box(g, c, x + 7, y, 12, 14); }
    box(g, '#141c19', 63, 38, 2, 90); g.strokeStyle = '#c4c6c6'; g.lineWidth = 3; for (const k of [-1, 1]) { g.beginPath(); g.arc(64 + k * 3, 90, 9, k < 0 ? Math.PI / 2 : -Math.PI / 2, k < 0 ? Math.PI * 1.5 : Math.PI / 2); g.stroke(); }
  },
  showcase: (g) => { box(g, '#22302b', 0, 0, P, P); box(g, '#3c4644', 8, 5, P - 16, P - 10); box(g, '#b9b4a4', 24, 18, 80, 92); box(g, '#27364f', 28, 22, 72, 62); g.fillStyle = '#d8a24a'; g.beginPath(); g.arc(76, 42, 12, 0, 7); g.fill(); g.fillStyle = '#141b28'; g.beginPath(); g.moveTo(28, 84); g.lineTo(28, 66); g.lineTo(46, 52); g.lineTo(58, 68); g.lineTo(72, 58); g.lineTo(100, 78); g.lineTo(100, 84); g.fill(); box(g, '#8e2a24', 34, 88, 60, 8); for (const y of [100, 104]) box(g, '#6a665c', 40, y, 48, 2); },
  plate: (g) => { box(g, '#e4e2d8', 0, 0, P, P); text(g, 'KNP 098', 64, 68, 92, '#1c1c1e', 3.4); },
};
function paint(name) {
  const px = new Uint8Array(P * P * 4), sign = SIGNS[name] ?? WORDS[name];
  if (sign || LINES[name]) {
    const c = document.createElement('canvas'); c.width = c.height = P; const g = c.getContext('2d', { willReadFrequently: true });
    if (LINES[name]) LINES[name](g);
    else {
      const [words, ink, ground, share = 0.88] = sign, wide = SIGNS[name] ? 4 : aspect(name), lines = words.split('|');
      g.fillStyle = ground; g.fillRect(0, 0, P, P); g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '600 24px "Helvetica Neue", Arial, "DejaVu Sans", sans-serif';
      const w = Math.max(...lines.map((t) => g.measureText(t).width)), k = Math.min(share * P * wide / w, 5 / lines.length); lines.forEach((t, n) => { g.setTransform(k / wide, 0, 0, k, P / 2, P * (n + 0.5) / lines.length + 4); g.fillText(t, 0, 0); });
    }
    const d = g.getImageData(0, 0, P, P).data; for (let y = 0; y < P; y++) px.set(d.subarray((P - 1 - y) * P * 4, (P - y) * P * 4), y * P * 4);
    return px;
  }
  for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) { const c = DRAW[name](x, y), o = (y * P + x) * 4; for (let j = 0; j < 3; j++) px[o + j] = Math.max(0, Math.min(255, Math.round(c[j]))); px[o + 3] = c[3] ?? 255; }
  return px;
}

// The material for all of it. `inside` goes to 1 when the player is indoors: then the
// far end of a room fades into the dark and not into the fog of the street.
export function roomMaterial() {
  const data = new Uint8Array(P * P * 4 * LOOKS.length); LOOKS.forEach((name, n) => data.set(paint(name), n * P * P * 4));
  const t = new THREE.DataArrayTexture(data, P, P, LOOKS.length); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  const uniforms = { roomStuff: { value: t }, inside: { value: 0 } }, m = new THREE.MeshBasicMaterial({ vertexColors: true });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
      attribute vec2 place; attribute float look; varying vec2 vPlace; flat varying float vLook; flat varying float vOwn;
      const float SPAN[${SPAN.length}] = float[](${SPAN.map((v) => v.toFixed(2)).join(', ')});`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vOwn = step(127.5, look); vLook = look - 128.0 * vOwn; vPlace = place * 0.01 / SPAN[int(vLook + 0.5)];');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler2DArray;
      uniform sampler2DArray roomStuff; uniform float inside; varying vec2 vPlace; flat varying float vLook; flat varying float vOwn; uniform vec4 tunnelAt; uniform float tunnelEnd; uniform vec3 tubes[8]; uniform float dim;`)
      .replace('#include <color_fragment>', `vec4 stuff = texture(roomStuff, vec3(vPlace, vLook)); if (stuff.a < 0.35) discard; diffuseColor.rgb = min(vec3(1.0), vColor.rgb * stuff.rgb * 2.0);
      int what = int(vLook + 0.5);
      if (vOwn > 0.5) {
        if (what == ${LOOKS.indexOf('panes')} || what == ${LOOKS.indexOf('skylight')}) diffuseColor.rgb *= 1.0 - 0.94 * night;      // no day outside these windows any more
        vec2 to = vWorld.xz - tunnelAt.xy; float along = dot(to, tunnelAt.zw), off = abs(dot(to, vec2(-tunnelAt.w, tunnelAt.z)));
        float here = smoothstep(-5.0, 0.0, along) * (1.0 - smoothstep(2.3, 6.5, off)) * step(vWorld.y, 0.9);      // in the tunnel every tube counts
        if (here > 0.0) {
          float now = 0.5 * dim, built = 0.5; for (int i = 0; i < 8; i++) { float g = 1.0 / (1.0 + (along - tubes[i].x) * (along - tubes[i].x) / 7.0); now += tubes[i].y * g; built += tubes[i].z * g; }
          diffuseColor.rgb *= mix(1.0, now / built, here) * (1.0 - 0.7 * night * smoothstep(tunnelEnd - 9.0, tunnelEnd, along));
        }
      } else if (what >= ${LOOKS.indexOf(Object.keys(WORDS)[0])} || what == ${LOOKS.indexOf('prices')}) ownLight = diffuseColor.rgb * 0.34;      // signs have a lamp of their own
      else if (what == ${LOOKS.indexOf('phonebox')}) ownLight = vec3(0.3, 0.36, 0.3);
      else if (what == ${LOOKS.indexOf('dial')}) ownLight = diffuseColor.rgb * 0.62;      // the dials of the church are lit from behind
      else if (what == ${LOOKS.indexOf('neon')}) ownLight = vec3(1.0, 0.2, 0.14) * 0.95;
      else if (what == ${LOOKS.indexOf('cinemadoors')} || what == ${LOOKS.indexOf('showcase')}) ownLight = diffuseColor.rgb * 0.5 + vec3(0.05, 0.04, 0.02);      // light in the foyer and in the cases
      else if (what == ${LOOKS.indexOf('sashlit')}) ownLight = vec3(0.86, 0.84, 0.62) * 0.5 * smoothstep(0.17, 0.2, stuff.b) * (1.0 - smoothstep(0.34, 0.4, stuff.r));
      else if (what == ${LOOKS.indexOf('archglass')} || what == ${LOOKS.indexOf('darkpanes')} || what == ${LOOKS.indexOf('ochrelit')}) ownLight = vec3(1.0, 0.76, 0.42) * 0.5 * (1.0 - smoothstep(0.24, 0.3, stuff.r));      // the station is lit, and some rooms of the hotel
`)
      .replace('#include <fog_fragment>', 'float gone = smoothstep(fogNear, fogFar, vFogDepth); gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(fogColor, vec3(0.07, 0.065, 0.05), inside), gone);');
  };
  m.userData.inside = uniforms.inside; m.userData.stuff = uniforms.roomStuff;
  return nightly(m, 'room', 'vOwn');
}
