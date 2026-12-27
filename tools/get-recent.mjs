// Downloads a recent aerial photo of Eslöv from Lantmäteriet, at reduced
// detail, into data/raw/recent/. Run it in a terminal:
//   node tools/get-recent.mjs          (the 2026 flight)
//   node tools/get-recent.mjs 2024
// It needs a Geotorget account with access to "Ortofoto Nedladdning", and asks
// for the login. The full photo is 9 files of about 600 MB at 16 cm per pixel.
// Each file also holds smaller copies of itself, and this reads the copy at
// about 64 cm per pixel, and only the part over the play box: about 150 MB.

import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { fromUrl } from 'geotiff';
import { GRIDS } from './geo.mjs';
import { logIn } from './login.mjs';

export const BOX = { south: 55.815, west: 13.265, north: 55.862, east: 13.345 };      // the same box as tools/build-map.mjs
const CATALOGUE = 'https://api.lantmateriet.se/stac-bild/v1', COARSEST = 0.7;  // metres per pixel: the smallest copy that is at least this fine

// The file server drops a connection now and then, and one picture takes
// several hundred small requests. So: at most four requests at a time, and a
// request that fails on the way is sent again, up to six times.
const plainFetch = globalThis.fetch, waiting = [];
let running = 0;
const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
globalThis.fetch = async (...args) => {
  if (running >= 4) await new Promise((ok) => waiting.push(ok)); else running++;      // a finished request hands its place to the next in line
  try {
    for (let attempt = 1; ; attempt++) {
      try {
        const answer = await plainFetch(...args);
        if (answer.status < 500 && answer.status !== 429) return new Response(await answer.arrayBuffer(), { status: answer.status, headers: answer.headers });      // the body too: a connection can break in the middle of it
        if (attempt >= 6) return answer;
      } catch (err) {
        if (attempt >= 6) throw new Error(`${err.message}${err.cause ? `: ${err.cause.code || err.cause.message}` : ''}`, { cause: err });
      }
      await pause(400 * 2 ** attempt);
    }
  } finally {
    const next = waiting.shift();
    if (next) next(); else running--;
  }
};

// The part of one photo file that lies over the box, as RGB bytes. With `coarsest` 0 it is read at full detail.
// `bands` takes other bands than the first three: [0] of a height grid gives its numbers, as they are in the file.
export async function readPart(href, crs, login, box = BOX, margin = 150, coarsest = COARSEST, bands = null) {
  const tiff = await fromUrl(href, { headers: { Authorization: `Basic ${Buffer.from(login).toString('base64')}` } });
  const full = await tiff.getImage(0), [x0, yTop] = full.getOrigin(), res0 = full.getResolution()[0], count = await tiff.getImageCount();
  let image = full, res = res0;
  for (let i = 1; i < count; i++) {                                  // the smaller copies, largest first
    const next = await tiff.getImage(i), r = res0 * full.getWidth() / next.getWidth();
    if (r > coarsest || next.getWidth() >= image.getWidth()) continue;
    image = next; res = r;
  }
  if (coarsest && res < 0.4 && full.getWidth() > 8000) throw new Error('the file holds no smaller copy of itself, and the full picture is too large to fetch this way');
  const grid = GRIDS[crs];
  if (!grid) throw new Error(`no projection for ${crs}`);
  const corners = [[box.north, box.west], [box.north, box.east], [box.south, box.west], [box.south, box.east]].map(([lat, lon]) => grid(lat, lon));
  const west = Math.min(...corners.map((c) => c[0])) - margin, east = Math.max(...corners.map((c) => c[0])) + margin;
  const south = Math.min(...corners.map((c) => c[1])) - margin, north = Math.max(...corners.map((c) => c[1])) + margin;
  const left = Math.max(0, Math.floor((west - x0) / res)), right = Math.min(image.getWidth(), Math.ceil((east - x0) / res));
  const top = Math.max(0, Math.floor((yTop - north) / res)), bottom = Math.min(image.getHeight(), Math.ceil((yTop - south) / res));
  if (right <= left || bottom <= top) return null;                   // this file lies outside the box
  bands ||= image.getSamplesPerPixel() >= 3 ? [0, 1, 2] : [0, 0, 0];
  const data = await image.readRasters({ window: [left, top, right, bottom], samples: bands, interleave: true });
  return { crs, west: x0 + left * res, north: yTop - top * res, res, width: right - left, height: bottom - top, data: Buffer.from(data.buffer, data.byteOffset, data.byteLength) };
}

async function main() {
  const year = Number(process.argv[2]) || 2026, dir = 'data/raw/recent';
  const search = await fetch(`${CATALOGUE}/search?collections=orto-a2-${year}&bbox=${BOX.west},${BOX.south},${BOX.east},${BOX.north}&limit=100`);
  const items = search.ok ? (await search.json()).features : [];
  if (!items.length) { console.error(`The catalogue has no photo of Eslöv for ${year}.`); process.exit(1); }
  console.log(`${items.length} files, flown ${items[0].properties.start_datetime.slice(0, 10)}, ${items[0].properties.upplosning} m per pixel.`);
  const login = await logIn(items[0].assets.data.href);
  mkdirSync(dir, { recursive: true });
  const failed = [];
  for (const item of items) {
    const out = `${dir}/${item.id}`;
    if (existsSync(`${out}.json`)) { console.log(`${item.id}: already here`); continue; }
    let part;
    try { part = await readPart(item.assets.data.href, item.properties['proj:code'], login); }
    catch (err) { console.error(`${item.id}: failed (${err.message})`); failed.push(item.id); continue; }
    if (!part) { console.log(`${item.id}: outside the box`); continue; }
    const { data, ...meta } = part;
    writeFileSync(`${out}.ppm`, Buffer.concat([Buffer.from(`P6\n${meta.width} ${meta.height}\n255\n`), data]));
    writeFileSync(`${out}.json`, JSON.stringify({ id: item.id, year, flown: item.properties.start_datetime.slice(0, 10), ...meta }, null, 1));      // written last: it marks the picture as complete
    console.log(`${item.id}: ${meta.width} x ${meta.height} pixels at ${meta.res.toFixed(2)} m`);
  }
  if (failed.length) { console.error(`${failed.length} of ${items.length} files failed. Run it again: files that are done are kept.`); process.exit(1); }
  console.log(`Done. Now run: npm run rollback    Credit: Lantmäteriet, CC BY 4.0.`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main();
