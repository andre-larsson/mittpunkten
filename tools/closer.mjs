// A closer look at one area: fetches it from Lantmäteriet's photos of other
// years, at full detail, to see what stood there before and after 1998.
//   npm run closer                            the garden huts
//   npm run closer -- "M11-66 to N11-08"      any area of the town grid, at most 600 m across
//   npm run closer -- M11-87 2004 2010        only these years
// It asks for the Geotorget login. One area is a few MB for each year. It ends
// up in data/raw/closer/, and as extra photos on the review page (key T there).

import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { gridBox } from '../src/grid.js';
import { readPart } from './get-recent.mjs';
import { logIn } from './login.mjs';
import { projector } from './geo.mjs';

const ORIGIN = [55.8377321, 13.3051287], HUTS = 'I7-35 to J8-15', YEARS = [1973, 2004, 2006, 2007, 2010], MARGIN = 30;
const CATALOGUE = process.env.KP_CATALOGUE || 'https://api.lantmateriet.se/stac-bild/v1';

const args = process.argv.slice(2), years = args.filter((a) => /^(19|20)\d\d$/.test(a)).map(Number);
const area = args.filter((a) => !/^(19|20)\d\d$/.test(a)).join(' ').trim() || HUTS, box = gridBox(area);
if (!box) { console.error(`"${area}" is not a square or an area of the town grid, like M11-87 or "I7-35 to J8-15".`); process.exit(1); }
if (box[2] - box[0] > 600 || box[3] - box[1] > 600) { console.error('That is more than 600 m across. Take a smaller area.'); process.exit(1); }
const [x0, z0, x1, z1] = [box[0] - MARGIN, box[1] - MARGIN, box[2] + MARGIN, box[3] + MARGIN];
const [east, south] = projector(...ORIGIN)(ORIGIN[0] + 1, ORIGIN[1] + 1);                    // metres per degree; south is negative
const part = { west: ORIGIN[1] + x0 / east, east: ORIGIN[1] + x1 / east, north: ORIGIN[0] + z0 / south, south: ORIGIN[0] + z1 / south };

const search = await fetch(`${CATALOGUE}/search?bbox=${[part.west, part.south, part.east, part.north].map((v) => v.toFixed(6)).join(',')}&limit=100`);
if (!search.ok) { console.error(`The catalogue does not answer (${search.status}).`); process.exit(1); }
const want = years.length ? years : YEARS, all = (await search.json()).features.filter((f) => want.includes(f.properties.flygar) && f.properties.spektraltyp !== 'cir' && f.assets.data && f.collection !== 'orto-dsm-cog');
// The sharpest photo of each year. More than one file if the area lies across an edge.
const items = want.flatMap((y) => { const of = all.filter((f) => f.properties.flygar === y), best = Math.min(...of.map((f) => f.properties.upplosning)); return of.filter((f) => f.properties.upplosning === best); });
if (!items.length) { console.error('No photo of that area for those years.'); process.exit(1); }
console.log(`${area}: ${items.map((f) => `${f.properties.flygar} (${f.properties.upplosning} m per pixel)`).join(', ')}`);

const login = await logIn(items[0].assets.data.href);
const name = area.toLowerCase().replace(/[^a-z0-9]+/g, '_'), dir = `data/raw/closer/${name}`, failed = [];
mkdirSync(dir, { recursive: true });
for (const f of items) {
  const year = f.properties.flygar, out = `${dir}/${year}-${f.id}`;
  if (existsSync(`${out}.json`)) { console.log(`${year}: already here`); continue; }
  try {
    const got = await readPart(f.assets.data.href, f.properties['proj:code'], login, part, 10, 0);
    if (!got) { console.log(`${year}: ${f.id} lies outside the area`); continue; }
    const { data, ...meta } = got;
    writeFileSync(`${out}.ppm`, Buffer.concat([Buffer.from(`P6\n${meta.width} ${meta.height}\n255\n`), data]));
    writeFileSync(`${out}.json`, JSON.stringify({ id: f.id, year, area, name, box: [x0, z0, x1, z1], ...meta }, null, 1));      // written last: it marks the picture as complete
    console.log(`${year}: ${meta.width} x ${meta.height} pixels at ${meta.res.toFixed(2)} m`);
  } catch (err) { console.error(`${year}: failed (${err.message})`); failed.push(year); }
}
execFileSync('python3', [fileURLToPath(new URL('./closer.py', import.meta.url))], { stdio: 'inherit' });
if (failed.length) { console.error(`Not fetched: ${failed.join(', ')}. Run it again: what is done is kept.`); process.exit(1); }
console.log('Done. Reload the review page and press T over the area. Credit: Lantmäteriet, CC BY 4.0.');
