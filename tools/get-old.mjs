// Downloads the old aerial photos of the whole town from Lantmäteriet, at full detail (half a metre per
// pixel), into data/raw/old/. Run it in a terminal:
//   npm run old                 1957 and 1973
//   npm run old -- 1957         only that one
// It needs a Geotorget account with access to "Ortofoto Nedladdning", and asks for the login. Of each
// file only the part over the town is read: about 100 MB for each year.

import { mkdirSync, writeFileSync, existsSync, renameSync } from 'node:fs';
import { BOX, readPart } from './get-recent.mjs';
import { logIn } from './login.mjs';

const API = process.env.KP_CATALOGUE || 'https://api.lantmateriet.se/stac-bild/v1', REAL = !process.env.KP_CATALOGUE, DIR = 'data/raw/old';      // the other one is for tests
const years = process.argv.slice(2).map(Number), wanted = years.length ? years : [1957, 1973];

let files;
try {
  const res = await fetch(`${API}/search?bbox=${BOX.west},${BOX.south},${BOX.east},${BOX.north}&limit=300`); if (!res.ok) throw new Error(`it answered ${res.status}`);
  files = (await res.json()).features.filter((f) => f.assets.data && wanted.includes(f.properties.flygar) && f.properties.spektraltyp === 'pan');
  for (const f of files) if (REAL && new URL(f.assets.data.href).hostname !== 'dl1.lantmateriet.se') throw new Error(`it names an unknown server for ${f.id}`);      // the login is sent there
} catch (err) { console.error(`Cannot read the catalogue: ${err.message}`); process.exit(1); }
for (const year of wanted) if (!files.some((f) => f.properties.flygar === year)) { console.error(`The catalogue has no black and white photo of Eslöv for ${year}.`); process.exit(1); }

const name = (f) => `${DIR}/${f.properties.flygar}-${f.id}`, left = files.filter((f) => !existsSync(`${name(f)}.json`));
console.log(`${files.length} files for ${wanted.join(' and ')}, ${files.length - left.length} of them already here.`);
if (left.length) {
  const login = await logIn(left[0].assets.data.href), failed = []; mkdirSync(DIR, { recursive: true });
  for (const f of left) {
    try {
      const part = await readPart(f.assets.data.href, f.properties['proj:code'], login, BOX, 60, 0, [0]);
      if (!part) { console.log(`${f.id}: outside the town`); continue; }
      const { data, ...meta } = part; if (data.length !== meta.width * meta.height) throw new Error('the photo is not 8 bits grey, as expected');
      writeFileSync(`${name(f)}.tmp`, Buffer.concat([Buffer.from(`P5\n${meta.width} ${meta.height}\n255\n`), data])); renameSync(`${name(f)}.tmp`, `${name(f)}.pgm`);
      writeFileSync(`${name(f)}.json`, JSON.stringify({ id: f.id, year: f.properties.flygar, flown: f.properties.datetime?.slice(0, 10), ...meta }, null, 1));      // written last: it marks the picture as complete
      console.log(`${f.properties.flygar} ${f.id}: ${meta.width} x ${meta.height} pixels at ${meta.res.toFixed(2)} m`);
    } catch (err) { console.error(`${f.id}: failed (${err.message})`); failed.push(f.id); }
  }
  if (failed.length) { console.error(`${failed.length} of ${files.length} files failed. Run it again: files that are done are kept.`); process.exit(1); }
}
console.log('Done. Credit: Lantmäteriet, CC BY 4.0.');
