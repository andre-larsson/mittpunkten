// The walls of the houses: brick, plaster, windows, doors and shopfronts.
// Everything is drawn here, pixel by pixel. Nothing is taken from a photo, and
// no house is a portrait of a real one: they are types, handed out by
// tools/style.mjs after use, age and size.
//
// A wall is one flat face. The shader works out which bay and storey a pixel
// is in and puts the right small picture there, so a hundred windows cost no
// more triangles than none.

import * as THREE from 'three';
import { MATERIALS, REPEAT, BAYS, VARIANTS, EVENING, bay } from './looks.js';
import { nightly } from './light.js';

const M = 128, P = 64;                                       // pixels of a material and of a bay
const rnd = (a, b, c = 0) => { let h = Math.imul(a + 1, 374761393) ^ Math.imul(b + 1, 668265263) ^ Math.imul(c + 1, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// ---------------------------------------------------------------- materials, grey, 128 leaves the wall colour as it is

const wavy = (x, y, n, salt) => {                            // soft blotches that repeat after M pixels
  const s = M / n, gx = x / s, gy = y / s, i = Math.floor(gx), k = Math.floor(gy), f = gx - i, g = gy - k, at = (a, b) => rnd(a % n, b % n, salt), e = f * f * (3 - 2 * f), h = g * g * (3 - 2 * g);
  return (at(i, k) * (1 - e) + at(i + 1, k) * e) * (1 - h) + (at(i, k + 1) * (1 - e) + at(i + 1, k + 1) * e) * h - 0.5;
};
const PAINT = {
  plaster: (x, y) => 128 + wavy(x, y, 4, 1) * 14 + wavy(x, y, 16, 2) * 8 + (rnd(x, y, 3) - 0.5) * 8,
  brick: (x, y) => {                                         // courses of 8 cm, bricks of 25 cm, every other course half a brick on
    const row = Math.floor(y / 4), at = (x + (row % 2) * 6.4) % M, n = Math.floor(at / 12.8), joint = y % 4 === 3 || at - n * 12.8 < 1;
    return joint ? 146 + (rnd(x, y, 4) - 0.5) * 8 : 124 + (rnd(n, row, 5) - 0.5) * 17 + (rnd(x, y, 6) - 0.5) * 8;
  },
  wood: (x, y) => { const n = Math.floor(x / 8), e = x % 8; return (e === 0 ? 92 : e === 1 ? 142 : 130 + (rnd(n, 0, 7) - 0.5) * 12) + (rnd(n, y >> 3, 8) - 0.5) * 8 + (rnd(x, y, 9) - 0.5) * 5; },
  concrete: (x, y) => (y < 2 || x < 2 ? 98 : 128 + wavy(x, y, 3, 10) * 18 + (rnd(x, y, 11) - 0.5) * 9),
  // Half-timbered: dark posts and rails every 1.28 metres with brick between them, and a strut in every other field.
  timber: (x, y) => { const e = x % 64, k = y % 64, up = Math.floor(x / 64) !== Math.floor(y / 64) && Math.abs(e - k) < 6; return e < 9 || k < 8 || up ? 34 + (rnd(x >> 1, y >> 3, 14) - 0.5) * 14 : PAINT.brick(x, y); },
  sheet: (x, y) => { const e = x % 10; return (e < 2 ? 104 : e < 4 ? 144 : 131) + (rnd(x, 0, 12) - 0.5) * 4 + wavy(x, y, 4, 13) * 8; },
};

// ---------------------------------------------------------------- bays, 64 by 64 pixels for about 2.8 by 2.8 metres

const WHITE = [186, 184, 176], FRAME = [150, 148, 142], DARK = [40, 42, 46], METAL = [118, 120, 122], CLOTH = [168, 164, 150];
const DOORS = [[74, 58, 48], [58, 74, 66], [92, 52, 44], [86, 84, 80]], SHOPS = [[62, 72, 64], [98, 52, 46], [54, 62, 82], [150, 140, 116]];

function sheet() {
  const px = new Float32Array(P * P * 4), shine = new Float32Array(P * P), put = (x, y, c, a = 1, light = 0) => {      // `shine` is how much of a lit room shows
    if (x < 0 || y < 0 || x >= P || y >= P) return;
    const o = (y * P + x) * 4; for (let j = 0; j < 3; j++) px[o + j] = px[o + j] * (1 - a) + c[j] * a; px[o + 3] = px[o + 3] * (1 - a) + 255 * a; shine[y * P + x] = shine[y * P + x] * (1 - a) + light * 255 * a;      // colours are stored multiplied by how much they cover
  };
  const box = (x0, y0, x1, y1, c, a = 1) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) put(x, y, c, a); };
  // Glass: a little sky at the top, a dark room below, and what people have in their windows.
  const glass = (x0, y0, x1, y1, inside = 0) => {
    const w = x1 - x0, h = y1 - y0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const f = (y - y0) / h, d = 74 - 40 * f + (rnd(x, y, 21) - 0.5) * 8; let c = [d * 0.92, d, d * 1.05], light = 0.82 + f * 0.18;
      if (inside === 1 && (x - x0 < w * 0.2 || x1 - x <= w * 0.2)) { c = CLOTH.map((v) => v * (0.72 + 0.14 * (x % 2))); light = 0.5 + 0.1 * (x % 2); }        // curtains
      if (inside === 2 && f < 0.45) { c = CLOTH.map((v) => v * (y % 2 ? 0.62 : 0.8)); light = y % 2 ? 0.36 : 0.5; }                                           // a blind, half down
      if (inside === 3 && y - y0 < h * 0.18) { c = CLOTH.map((v) => v * (0.7 + 0.12 * (x % 3))); light = 0.5; }                                // a valance, and a plant
      if (inside === 3 && y1 - y < h * 0.34 && Math.abs(x - (x0 + x1) / 2) < 1 + (y1 - y) % 4) { c = [44, 58, 40]; light = 0.12; }
      put(x, y, c, 1, light);
    }
  };
  // A frame with panes. `cols` and `rows` are where the bars go, as shares of the width and the height.
  const window = (x0, y0, x1, y1, cols, rows, inside, frame = WHITE) => {
    box(x0 - 1, y0 - 1, x1 + 1, y0, [20, 20, 20], 0.45); box(x0 - 1, y0, x0, y1, [20, 20, 20], 0.3);                          // the wall is thicker than the window
    glass(x0, y0, x1, y1, inside); box(x0, y0, x1, y0 + 1, frame); box(x0, y1 - 1, x1, y1, frame); box(x0, y0, x0 + 1, y1, frame); box(x1 - 1, y0, x1, y1, frame);
    for (const c of cols) { const x = Math.round(x0 + (x1 - x0) * c); box(x - 1, y0, x + 1, y1, frame); }
    for (const [r, a = 0, b = 1] of rows) { const y = Math.round(y0 + (y1 - y0) * r); box(Math.round(x0 + (x1 - x0) * a), y, Math.round(x0 + (x1 - x0) * b), y + 1, frame); }
    box(x0 - 2, y1, x1 + 2, y1 + 2, METAL); box(x0 - 1, y1 + 2, x1 + 1, y1 + 4, [20, 20, 20], 0.22);                          // the sill and its shadow
  };
  const door = (x0, y0, x1, y1, c, pane) => { box(x0 - 1, y0 - 1, x1 + 1, P, WHITE); box(x0, y0, x1, y1, c); if (pane) glass(...pane); box(x0, y1, x1, P, [104, 102, 98]); box(x1 - 3, Math.round((y0 + y1) / 2) + 2, x1 - 1, Math.round((y0 + y1) / 2) + 3, [170, 160, 120]); };
  return { px, shine, put, box, glass, window, door };
}

const DRAW = {
  none: () => {},
  casement: (s, v) => s.window(18, 14, 46, 44, [0.5], [[0.3]], v),
  picture: (s, v) => s.window(8, 16, 56, 44, [0.68], [], v),
  tall: (s, v) => s.window(19, 8, 45, 46, [0.5], [[0.3]], v),
  single: (s, v) => s.window(19, 8, 45, 46, [], [[0.3]], v),
  twin: (s, v) => s.window(17, 10, 47, 46, [0.5], [], v),
  transom: (s, v) => { s.window(19, 8, 45, 46, [], [[0.3]], v); s.box(31, 20, 33, 46, WHITE); },
  panes: (s, v) => s.window(17, 10, 47, 46, [0.5], [[0.25], [0.5], [0.75]], v),
  triple: (s, v) => s.window(10, 14, 54, 43, [0.34, 0.67], [], v),
  balcony: (s, v) => {
    s.box(2, 6, 62, 58, [30, 30, 32], 0.55); s.glass(8, 10, 38, 44, v); s.box(7, 9, 39, 10, WHITE); s.box(7, 9, 8, 46, WHITE); s.box(38, 9, 39, 58, WHITE); s.box(22, 10, 23, 44, WHITE);
    s.glass(42, 12, 52, 50, 0); s.box(41, 10, 42, 58, WHITE); s.box(52, 10, 53, 58, WHITE); s.box(41, 10, 53, 11, WHITE);
    const c = [[150, 146, 130], [122, 132, 126], [150, 128, 98], [140, 142, 144]][v]; for (let x = 0; x < P; x++) s.box(x, 36, x + 1, 57, c.map((q) => q * (x % 6 ? 1 : 0.78))); s.box(0, 34, P, 36, METAL); s.box(0, 57, P, 61, [140, 138, 132]); s.box(0, 61, P, P, [20, 20, 20], 0.3);
  },
  ribbon: (s, v) => { s.box(0, 13, P, 45, FRAME); s.glass(1, 14, 31, 44, v); s.glass(33, 14, 63, 44, (v * 3 + 1) % 4 === 3 ? 0 : (v * 3 + 1) % 4); s.box(0, 45, P, 47, METAL); s.box(0, 47, P, 49, [20, 20, 20], 0.2); },
  arch: (s, v) => {
    for (let y = 6; y < 50; y++) for (let x = 17; x < 47; x++) {
      const up = 21 - y, r = Math.hypot(x - 31.5, Math.max(0, up)); if (r > 15) continue;
      const edge = r > 13.6 || y === 49; if (edge) s.put(x, y, [172, 166, 150]); else { const d = 66 - (y - 6) * 0.7 + (rnd(x, y, 22) - 0.5) * 8 + v; s.put(x, y, [d * 0.94, d, d * 1.04]); if ((x - 17) % 7 === 0 || (y - 6) % 9 === 0) s.put(x, y, [104, 100, 92]); }
    }
    s.box(15, 50, 49, 52, [140, 138, 134]);
  },
  high: (s) => { s.box(4, 9, 60, 21, [70, 70, 72]); for (let n = 0; n < 6; n++) s.glass(5 + n * 9, 10, 13 + n * 9, 20, 0); s.box(3, 21, 61, 22, METAL); },
  door: (s, v) => { s.door(22, 14, 42, 61, DOORS[v], v % 2 ? [26, 19, 38, 32, 0] : [29, 18, 35, 28, 0]); s.box(16, 9, 48, 12, [96, 92, 88]); s.box(16, 12, 48, 14, [20, 20, 20], 0.3); },
  stairdoor: (s, v) => { s.door(14, 12, 50, 62, DOORS[v], [17, 16, 47, 46, 0]); s.box(31, 12, 33, 62, DOORS[v]); s.box(10, 6, 54, 10, [120, 118, 114]); s.box(10, 10, 54, 12, [20, 20, 20], 0.35); },
  stairwindow: (s) => { s.box(23, 0, 41, P, [150, 148, 142]); for (let y = 0; y < P; y += 16) { s.glass(24, y + 1, 32, y + 15, 0); s.glass(33, y + 1, 40, y + 15, 0); } },
  shop: (s, v) => { s.box(0, 2, P, 15, SHOPS[v]); s.box(0, 2, P, 3, SHOPS[v].map((c) => c * 1.3)); s.box(0, 15, P, 17, [20, 20, 20], 0.5); s.box(1, 17, 63, 54, METAL); s.glass(2, 18, 62, 53, 0); for (let x = 6; x < 58; x += 1) { const h = 5 + Math.floor(rnd(x >> 3, v, 31) * 13); s.box(x, 53 - h, x + 1, 53, [84, 80, 72].map((c) => c * (0.6 + rnd(x >> 3, v, 32) * 0.7)), 0.75); } s.box(0, 54, P, P, [92, 90, 88]); },
  shopdoor: (s, v) => { s.box(0, 2, P, 15, SHOPS[v]); s.box(0, 2, P, 3, SHOPS[v].map((c) => c * 1.3)); s.box(0, 15, P, 17, [20, 20, 20], 0.5); s.box(1, 17, 63, P, METAL); s.glass(2, 18, 19, 53, 0); s.glass(45, 18, 62, 53, 0); s.box(1, 54, 20, P, [92, 90, 88]); s.box(44, 54, 63, P, [92, 90, 88]); s.glass(22, 18, 42, 60, 0); s.box(38, 38, 40, 46, [170, 166, 150]); s.box(21, 61, 43, P, [104, 102, 98]); },
  garage: (s, v) => { const c = [[172, 168, 156], [112, 76, 60], [120, 128, 122], [150, 142, 124]][v]; s.box(4, 12, 60, P, [70, 68, 66]); for (let x = 5; x < 59; x++) s.box(x, 13, x + 1, 63, c.map((q) => q * (x % 5 ? 1 : 0.8))); s.box(28, 52, 36, 54, DARK); },
  gate: (s, v) => { const c = [[120, 124, 128], [92, 108, 116], [128, 116, 92], [104, 112, 100]][v]; s.box(8, 14, 56, P, [58, 58, 60]); for (let y = 15; y < P; y++) s.box(9, y, 55, y + 1, c.map((q) => q * (y % 6 ? 1 : 0.74))); for (let n = 0; n < 4; n++) s.glass(13 + n * 10, 28, 20 + n * 10, 33, 0); },
  small: (s, v) => s.window(23, 18, 41, 34, [0.5], [], v === 1 ? 0 : v),
  sheddoor: (s, v) => { s.box(20, 10, 44, P, [88, 84, 78]); for (let x = 21; x < 43; x++) s.box(x, 11, x + 1, 63, DOORS[v].map((c) => c * (x % 4 ? 1.1 : 0.8))); s.box(39, 36, 41, 38, METAL); },
  attic: (s, v) => s.window(21, 16, 43, 44, [0.5], [[0.35]], v),
  glass: (s) => { s.box(0, 0, P, P, [150, 152, 148]); for (let n = 0; n < 4; n++) for (let k = 0; k < 3; k++) s.glass(1 + n * 16, 1 + k * 21, 16 + n * 16, 21 + k * 21, 0); },
  maindoor: (s, v) => { s.box(8, 4, 56, P, [140, 138, 134]); s.door(14, 12, 50, 62, DOORS[(v & 1) * 2], [17, 15, 47, 30, 0]); s.box(31, 12, 33, 62, [54, 44, 38]); },
};

function layers(size, count, data, filter, format = THREE.RGBAFormat) {
  const t = new THREE.DataArrayTexture(data, size, size, count); t.format = format;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; t.minFilter = filter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

export function bayPicture(kind, variant, part = 'px') { const s = sheet(); DRAW[kind](s, variant); return s[part]; }
export const materialAt = (kind, x, y) => PAINT[kind](x, y);

// The material for every wall. Four numbers of four bytes come with each wall, see README.md.
export function wallMaterial() {
  const grey = new Uint8Array(M * M * 4 * MATERIALS.length), bays = new Uint8Array(P * P * 4 * BAYS.length * VARIANTS), rooms = new Uint8Array(P * P * BAYS.length * VARIANTS);
  MATERIALS.forEach((name, n) => { for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) { const o = ((n * M + y) * M + x) * 4; grey.fill(Math.round(PAINT[name](x, y)), o, o + 3); grey[o + 3] = 255; } });
  BAYS.forEach((name, n) => { for (let v = 0; v < VARIANTS; v++) { bays.set(Uint8Array.from(bayPicture(name, v), Math.round), (n * VARIANTS + v) * P * P * 4); rooms.set(Uint8Array.from(bayPicture(name, v, 'shine'), Math.round), (n * VARIANTS + v) * P * P); } });
  const uniforms = { wallStuff: { value: layers(M, MATERIALS.length, grey, THREE.LinearMipmapLinearFilter) }, wallBays: { value: layers(P, BAYS.length * VARIANTS, bays, THREE.NearestMipmapLinearFilter) }, wallRooms: { value: layers(P, BAYS.length * VARIANTS, rooms, THREE.NearestMipmapLinearFilter, THREE.RedFormat) } };
  const m = new THREE.MeshBasicMaterial({ vertexColors: true });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
      attribute vec2 spot; attribute vec4 size; attribute vec4 kind; attribute vec4 extra;
      varying vec2 vSpot; flat varying vec4 vSize; flat varying vec4 vKind; flat varying vec4 vExtra;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vSpot = spot / vec2(256.0, 1024.0) - vec2(0.0, 1.0); vSize = size * vec4(0.02, 0.05, 1.0, 0.02); vKind = kind; vExtra = extra;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler2DArray;
      uniform sampler2DArray wallStuff; uniform sampler2DArray wallBays; uniform sampler2DArray wallRooms;
      const float EVENING[${EVENING.length}] = float[](${EVENING.map((v) => v.toFixed(2)).join(', ')});
      varying vec2 vSpot; flat varying vec4 vSize; flat varying vec4 vKind; flat varying vec4 vExtra;
      const float REPEAT[${REPEAT.length}] = float[](${REPEAT.map((r) => r.toFixed(2)).join(', ')});`)
      .replace('#include <color_fragment>', `
      {
        int stuff = int(mod(vKind.x, 16.0) + 0.5); float light = vKind.w / 255.0;
        vec2 metres = vec2(vSpot.x * vSize.x, vSpot.y * vSize.y + vSize.w);
        vec3 wall = vColor.rgb * texture(wallStuff, vec3(metres / REPEAT[stuff], float(stuff))).rgb * 2.0;
        if (vSpot.y < 0.0) wall = vec3(0.42, 0.41, 0.39) * light * texture(wallStuff, vec3(metres / 4.0, 0.0)).rgb * 2.0;        // the plinth
        float top = (vSize.z - vSpot.y) * vSize.y;                                                                               // metres down from the eaves
        if (vKind.x < 15.5 && top > 0.0 && top < 0.2) wall *= 0.66;
        vec2 cell = floor(vSpot), pixel = fract(vSpot); float bay = 0.0;
        if (cell.y >= 0.0 && cell.y < vSize.z) {
          bay = cell.y < 0.5 ? vKind.z : vKind.y;
          float on = cell.x - vExtra.y;
          if (vExtra.x > 0.5 && (abs(on) < 0.5 || (vExtra.z > 0.5 && on > 0.0 && mod(on, vExtra.z) < 0.5))) {
            if (cell.y < 0.5 || vExtra.x == ${bay('balcony')}.0) bay = vExtra.x; else if (vExtra.x == ${bay('stairdoor')}.0) bay = ${bay('stairwindow')}.0;
          }
        }
        if (bay > 0.5) {
          bool same = bay == ${bay('shop')}.0 || bay == ${bay('shopdoor')}.0 || bay == ${bay('balcony')}.0 || bay == ${bay('garage')}.0 || bay == ${bay('gate')}.0;      // these are alike all along a house
          float luck = same ? floor(mod(vExtra.w, 4.0)) : floor(fract(sin(dot(vec3(cell, vExtra.w), vec3(12.9898, 78.233, 37.719))) * 43758.5453) * 4.0);
          vec4 over = textureGrad(wallBays, vec3(pixel.x, 1.0 - pixel.y, bay * 4.0 + luck), dFdx(vSpot) * vec2(1.0, -1.0), dFdy(vSpot) * vec2(1.0, -1.0));
          wall = wall * (1.0 - over.a) + over.rgb * light;
          if (night > 0.0) {                                                                                                     // who is at home
            vec2 room = bay == ${bay('stairwindow')}.0 || bay == ${bay('stairdoor')}.0 ? vec2(cell.x, 0.0) : bay == ${bay('shop')}.0 || bay == ${bay('shopdoor')}.0 ? vec2(floor(cell.x / 3.0), 0.0) : cell;
            float who = fract(sin(dot(vec3(room, vExtra.w), vec3(39.346, 11.135, 83.155))) * 24634.6345), tone = fract(who * 57.31);
            bool shop = bay == ${bay('shop')}.0 || bay == ${bay('shopdoor')}.0;
            if (shop) who = mod(vExtra.w * 73.0 + room.x * 151.0, 251.0) / 251.0;
            float occupancy = shop || bay == ${bay('stairwindow')}.0 || bay == ${bay('stairdoor')}.0 ? 1.0 : home;
            if (who < EVENING[int(bay + 0.5)] * occupancy * smoothstep(0.2, 1.0, night)) {
              vec3 bulb = tone < 0.62 ? vec3(1.0, 0.72, 0.36) : tone < 0.9 ? vec3(1.0, 0.86, 0.6) : vec3(0.34, 0.5, 0.86) * (0.62 + 0.38 * fract(sin(floor(clock * 5.0) + who * 900.0) * 4375.85));      // the last ones are watching television
              if (bay == ${bay('shop')}.0 || bay == ${bay('shopdoor')}.0 || bay == ${bay('stairwindow')}.0 || bay == ${bay('stairdoor')}.0) bulb = vec3(0.86, 0.88, 0.7) * (0.16 + 0.42 * pixel.y * pixel.y);
              ownLight = bulb * textureGrad(wallRooms, vec3(pixel.x, 1.0 - pixel.y, bay * 4.0 + luck), dFdx(vSpot) * vec2(1.0, -1.0), dFdy(vSpot) * vec2(1.0, -1.0)).r * 0.82;
            }
          }
        }
        diffuseColor.rgb = wall;
      }`);
  };
  return nightly(m, 'wall');
}
