// Fetches what tells us more about an area than one photo can: heights from two
// laser scans, the shape of the ground, today's buildings and land cover from
// the registers, photos of 1957, 1973 and 2004, and an infrared one of 2007.
//   npm run detail                            the centre, 2 x 2 km around the station
//   npm run detail -- "M9-00 to N11-99"       another area of the town grid, at most 2.4 km across
//   npm run laser                             only the laser scans and the ground heights, for the eight parts round the centre
//   npm run laser -- "A10 to H19"             the same for one area
// With --list it only says what there is, how much, and what is here already. That needs no login.
// It asks for the Geotorget login. The account needs access to these products,
// and what it cannot reach yet is left out and named at the end:
//   Ortofoto Nedladdning, Markhöjdmodell Nedladdning, Laserdata Nedladdning (skog),
//   Byggnader Nedladdning (vektor), Marktäcke Nedladdning (vektor)
// All of it is CC BY 4.0. It ends up in data/raw/detail/<area>/, and the three
// older photos in data/raw/closer/ too, so that the review page shows them.

import { mkdirSync, writeFileSync, existsSync, renameSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { gridBox } from '../src/grid.js';
import { readPart } from './get-recent.mjs';
import { readLaser } from './laser.mjs';
import { logIn } from './login.mjs';
import { projector, sweref99tm } from './geo.mjs';

const ORIGIN = [55.8377321, 13.3051287], CENTRE = 'I10 to R19', MARGIN = 30, MUNICIPALITY = '1285';
const API = process.env.KP_CATALOGUE || 'https://api.lantmateriet.se', REAL = !process.env.KP_CATALOGUE;      // the other one is for tests

// The town grid without the centre, the parts with the most houses first.
const ROUND = ['A10 to H19', 'I1 to R9', 'A1 to H9', 'I20 to R27', 'S10 to Z19', 'S20 to Z27', 'A20 to H27', 'S1 to Z9'], LASER = new Set(['Laser scan', 'Ground heights']);
const words = process.argv.slice(2), flag = (name) => words.includes(name), onlyLaser = flag('--laser'), asked = words.filter((w) => !w.startsWith('--')).join(' ').trim(), areas = asked ? [asked] : onlyLaser ? ROUND : [CENTRE];
if (words.some((w) => w.startsWith('--') && w !== '--laser' && w !== '--list')) { console.error('The options are --laser and --list.'); process.exit(1); }

// What there is to fetch for one area, and how.
async function jobsOf(area) {
  const box = gridBox(area);
  if (!box) { console.error(`"${area}" is not a square or an area of the town grid, like M11 or "I10 to R19".`); process.exit(1); }
  if (box[2] - box[0] > 2400 || box[3] - box[1] > 2400) { console.error(`${area} is more than 2.4 km across. Take a smaller area.`); process.exit(1); }
  const [x0, z0, x1, z1] = [box[0] - MARGIN, box[1] - MARGIN, box[2] + MARGIN, box[3] + MARGIN];
  const [mx, mz] = projector(...ORIGIN)(ORIGIN[0] + 1, ORIGIN[1] + 1);                          // metres per degree; mz is negative
  const part = { west: ORIGIN[1] + x0 / mx, east: ORIGIN[1] + x1 / mx, north: ORIGIN[0] + z0 / mz, south: ORIGIN[0] + z1 / mz };
  const corners = [[part.north, part.west], [part.north, part.east], [part.south, part.west], [part.south, part.east]].map(([a, b]) => sweref99tm(a, b));
  const bounds = [Math.floor(Math.min(...corners.map((c) => c[0]))), Math.floor(Math.min(...corners.map((c) => c[1]))), Math.ceil(Math.max(...corners.map((c) => c[0]))), Math.ceil(Math.max(...corners.map((c) => c[1])))];

  async function find(path) {
    const res = await fetch(`${API}/${path}bbox=${[part.west, part.south, part.east, part.north].map((v) => v.toFixed(6)).join(',')}&limit=100`);
    if (!res.ok) throw new Error(`the catalogue answered ${res.status} for ${path}`);
    const files = (await res.json()).features.filter((f) => f.assets.data);
    for (const f of files) if (REAL && new URL(f.assets.data.href).hostname !== 'dl1.lantmateriet.se') throw new Error(`the catalogue names an unknown server for ${f.id}`);      // the login is sent there
    return files;
  }
  let photos, heights, laser, buildings, cover;
  try {
    [photos, heights, laser, buildings, cover] = await Promise.all([find('stac-bild/v1/search?'), find('stac-hojd/v1/collections/dtm-cog/items?'), find('stac-hojd/v1/collections/dsm-skoglig-copc/items?'),
      find('stac-vektor/v1/collections/byggnader/items?'), find('stac-vektor/v1/collections/marktacke/items?')]);
  } catch (err) { console.error(`Cannot read the catalogue: ${err.message}`); process.exit(1); }

  const name = area.toLowerCase().replace(/[^a-z0-9]+/g, '_'), dir = `data/raw/detail/${name}`, photoDir = `data/raw/closer/${name}`;
  const photo = (year, kind) => photos.filter((f) => f.properties.flygar === year && f.properties.spektraltyp === kind && f.collection !== 'orto-dsm-cog');
  // Written under another name first, so that a run that is cut off never leaves half a file behind.
  const save = (path, data) => { writeFileSync(`${path}.tmp`, data); renameSync(`${path}.tmp`, path); };
  const savePart = (out, f, got, extra) => { const { data, ...meta } = got; save(extra.format === 'float32' ? `${out}.f32` : `${out}.ppm`, extra.format === 'float32' ? data : Buffer.concat([Buffer.from(`P6\n${meta.width} ${meta.height}\n255\n`), data])); save(`${out}.json`, JSON.stringify({ id: f.id, area, name, box: [x0, z0, x1, z1], ...meta, ...extra }, null, 1)); };

  const picture = (year, to) => async (f, login) => {
    const got = await readPart(f.assets.data.href, f.properties['proj:code'], login, part, 10, 0);
    if (!got) return 'outside the area';
    savePart(`${to}/${year}-${f.id}`, f, got, { year });
    return `${got.width} x ${got.height} pixels at ${got.res.toFixed(2)} m`;
  };
  const all = [
    { what: 'Photo of 1957', product: 'Ortofoto Nedladdning', files: photo(1957, 'pan'), done: (f) => `${photoDir}/1957-${f.id}.json`, get: picture(1957, photoDir) },
    { what: 'Photo of 1973', product: 'Ortofoto Nedladdning', files: photo(1973, 'pan'), done: (f) => `${photoDir}/1973-${f.id}.json`, get: picture(1973, photoDir) },
    { what: 'Photo of 2004', product: 'Ortofoto Nedladdning', files: photo(2004, 'rgb'), done: (f) => `${photoDir}/2004-${f.id}.json`, get: picture(2004, photoDir) },
    { what: 'Infrared photo of 2007', product: 'Ortofoto Nedladdning', files: photo(2007, 'cir'), done: (f) => `${dir}/infrared-2007-${f.id}.json`, get: picture('infrared-2007', dir) },
    { what: 'Ground heights', product: 'Markhöjdmodell Nedladdning', files: heights, done: (f) => `${dir}/ground-${f.id}.json`, get: async (f, login) => {
      const got = await readPart(f.assets.data.href, 'EPSG:5845', login, part, 10, 0, [0]);
      if (!got) return 'outside the area';
      if (got.data.length !== got.width * got.height * 4) throw new Error('the heights are not 32-bit numbers, as expected');
      savePart(`${dir}/ground-${f.id}`, f, got, { format: 'float32', nodata: -9999 });
      return `${got.width} x ${got.height} heights at ${got.res.toFixed(2)} m`;
    } },
    { what: 'Laser scan', product: 'Laserdata Nedladdning, skog', files: laser, done: (f) => `${dir}/laser-${f.id}.json`, get: async (f, login) => {
      const got = await readLaser(f.assets.data.href, login, bounds, (n, of) => { if (process.stdout.isTTY) process.stdout.write(`\r  ${f.id}: ${n} of ${of} pieces `); });
      if (process.stdout.isTTY) process.stdout.write('\r');
      const { data, ...meta } = got;
      save(`${dir}/laser-${f.id}.pts`, data); save(`${dir}/laser-${f.id}.json`, JSON.stringify({ id: f.id, flown: f.properties.datetime.slice(0, 10), crs: 'EPSG:5845', ...meta }, null, 1));
      return `${got.points.toLocaleString('en')} points`;
    } },
    ...[['Building register', 'Byggnader Nedladdning, vektor', buildings, 'buildings'], ['Land cover', 'Marktäcke Nedladdning, vektor', cover, 'landcover']].map(([what, product, files, to]) => (
      { what, product, files: files.filter((f) => String(f.id) === MUNICIPALITY), done: () => `${dir}/${to}.zip`, get: async (f, login) => {
        const res = await fetch(f.assets.data.href, { headers: { Authorization: `Basic ${Buffer.from(login).toString('base64')}` } });
        if (!res.ok) throw new Error(`the server answered ${res.status}`);
        const data = Buffer.from(await res.arrayBuffer());
        if (data.readUInt32LE(0) !== 0x04034b50) throw new Error('what came is not a zip file');
        save(`${dir}/${to}.zip`, data); return `${(data.length / 1e6).toFixed(1)} MB`;
      } })),
  ];

  // How many points of a scan lie in the area, about: they are spread evenly over a file.
  const share = (f) => { const b = f.properties['proj:bbox'], side = (n) => Math.max(0, Math.min(b[n + 2], bounds[n + 2]) - Math.max(b[n], bounds[n])); return b ? side(0) * side(1) / ((b[2] - b[0]) * (b[3] - b[1])) * (f.properties['pc:count'] ?? 0) : 0; };
  const jobs = onlyLaser ? all.filter((j) => LASER.has(j.what)) : all, left = (what) => jobs.find((j) => j.what === what)?.files.filter((f) => !existsSync(jobs.find((j) => j.what === what).done(f))) ?? [];
  const size = left('Laser scan').reduce((sum, f) => sum + share(f) * 8, 0) + (left('Ground heights').length ? (x1 - x0) * (z1 - z0) * 4 : 0);
  return { area, dir, photoDir, jobs, size, km: `${(box[2] - box[0]) / 1000} x ${(box[3] - box[1]) / 1000} km`, key: all.find((j) => j.files.length)?.files[0].assets.data.href };
}

const plans = []; for (const area of areas) plans.push(await jobsOf(area));
const mb = (bytes) => `${Math.round(bytes / 1e6)} MB`;
for (const p of plans) {
  const have = p.jobs.filter((j) => j.files.length && j.files.every((f) => existsSync(j.done(f)))).length;
  console.log(`${p.area}: ${p.km}${p.size ? `, about ${mb(p.size)} on the disk for laser and ground` : ''}${have ? `, ${have} of ${p.jobs.length} kinds are here already` : ''}`);
  if (flag('--list')) for (const j of p.jobs) for (const f of j.files) console.log(`   ${j.what} ${f.properties.datetime?.slice(0, 10) ?? f.properties.flygar ?? ''} (${f.id})${existsSync(j.done(f)) ? ', here' : ''}`);
}
if (plans.length > 1) console.log(`Together about ${mb(plans.reduce((sum, p) => sum + p.size, 0))} on the disk.`);
if (flag('--list')) process.exit(0);
const todo = plans.filter((p) => p.jobs.some((j) => !j.files.length || j.files.some((f) => !existsSync(j.done(f)))));
if (!todo.length) { console.log('All of it is here already.'); process.exit(0); }
console.log('Files that are done are kept if you stop and run it again.');
const login = await logIn(todo[0].key), auth = { Authorization: `Basic ${Buffer.from(login).toString('base64')}` };
const failed = [], order = new Set();
for (const { area, dir, photoDir, jobs } of todo) {
  if (todo.length > 1) console.log(`\n${area}`);
  mkdirSync(dir, { recursive: true }); if (!onlyLaser) mkdirSync(photoDir, { recursive: true });
  for (const job of jobs) {
    if (!job.files.length) { console.log(`${job.what}: the catalogue has none here`); failed.push(`${job.what} of ${area}`); continue; }
    const left = job.files.filter((f) => !existsSync(job.done(f)));
    if (!left.length) { console.log(`${job.what}: already here`); continue; }
    let status;
    try { status = (await fetch(left[0].assets.data.href, { headers: { ...auth, Range: 'bytes=0-15' } })).status; } catch (err) { console.error(`${job.what}: failed (${err.message})`); failed.push(`${job.what} of ${area}`); continue; }
    if (status === 401 || status === 403) { console.log(`${job.what}: no access yet`); order.add(job.product); continue; }
    for (const f of left) {
      try { console.log(`${job.what} (${f.id}): ${await job.get(f, login)}`); }
      catch (err) { console.error(`${job.what} (${f.id}): failed (${err.message})`); failed.push(`${job.what} (${f.id}) of ${area}`); }
    }
  }
}
if (!onlyLaser) execFileSync('python3', [fileURLToPath(new URL('./closer.py', import.meta.url))], { stdio: 'inherit' });
if (order.size) console.log(`\nNo access yet to these. Order them in Geotorget (https://geotorget.lantmateriet.se) and run this again:\n${[...order].map((p) => `  ${p}`).join('\n')}`);
if (failed.length) console.error(`\nNot fetched: ${failed.join(', ')}. Run it again: what is done is kept.`);
if (order.size || failed.length) process.exit(1);
console.log(`Done.${onlyLaser ? '' : ' Reload the review page to see the new years.'} Credit: Lantmäteriet, CC BY 4.0.`);
