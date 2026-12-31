// Everything that is known about the town in one year, put together from the files in data/years.
// tools/build-map.mjs asks for a year here, and never needs to know which file says what.
//
// 1998 is the year that has been looked into, so most is told once, for 1998, and holds for every year:
//   data/years/1998.json, 1998-*.json   the town of 1998, and what each house looks like
//   data/years/1998-fronts.json         what photos show of single house fronts. It is laid over the plan of 1984
//   data/years/lives.json               when houses, streets, woods and the like came and went, and the ones that are on no map of today
//   data/years/1998-ages.json           the same for what stands outside the centre, as tools/ages.py found it. lives.json wins over it
//   data/years/<year>-*.json            what was measured or read for another year. It wins over the file of 1998 with the same name
//   data/years/index.json               the years one can go to
// What is made by hand (1998-landmarks.json, 1998-crossings.json, 1998-things.json, 1998-graves.json) can have `stood`: the first and the last year it was there, or null for always.

import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const BASE = 1998, DIR = 'data/years/';
const read = (name, none) => (existsSync(DIR + name) ? JSON.parse(readFileSync(DIR + name)) : none);
export const INDEX = read('index.json');
export const YEARS = INDEX.years.map((y) => y.year);

export const during = (year) => ({ stood = [] }) => (stood[0] ?? 0) <= year && year <= (stood[1] ?? 9999);

export function loadYear(year) {
  const about = INDEX.years.find((y) => y.year === year); if (!about) throw new Error(`no year ${year} in ${DIR}index.json. There is ${YEARS.join(', ')}`);
  const there = during(year), own = (name, none = {}) => read(`${year}-${name}.json`, none), base = (name, none = {}) => read(`${BASE}-${name}.json`, none), both = (name, part) => ({ ...base(name)[part], ...(year === BASE ? {} : own(name)[part]) });
  const then = read(`${BASE}.json`), lives = read('lives.json'), ages = base('ages', { first: {} }).first, uses = both('uses', 'uses');

  // The first year whose photo shows a thing. tools/facades.py found it for the houses of the centre: 1 stood in 1957, 2 in 1973. lives.json knows better about some, and about streets.
  const first = (id) => lives.first[id] ?? ages[id] ?? [0, 0, 1973, BASE][uses[id]?.[1] ?? 0], came = (id) => first(id) <= year, today = year > BASE;
  const gone = new Set(today ? [] : [...then.gone.buildings, ...then.gone.ways, ...then.gone.areas]);
  if (year < BASE) for (const id of new Set([...Object.keys(uses), ...Object.keys(ages), ...Object.keys(lives.first)])) if (!came(id)) gone.add(id);
  for (const [id, last] of Object.entries(lives.last)) if (last < year) gone.add(id);      // the map of today still has some houses that are gone
  if (!today) for (const h of lives.houses) uses[`added-${h.id}`] = [h.use, h.stood[0] <= 1957 ? 1 : 2];
  const layer = {
    added: today ? [] : [...then.added.filter((b) => came(`added-${b.id}`)), ...lives.houses.filter(there)],
    roads: today ? [] : [...then.roads.filter((r) => came(r.id)), ...lives.roads.filter(there)],
    shapes: today ? {} : { ...then.shapes, ...Object.fromEntries(Object.entries(lives.shapes).filter(([, s]) => there(s))) }, grounds: [...(year === BASE ? then.grounds : []), ...lives.grounds.filter(there).map((g) => ({ ...g, over: [1, 2, 4, 6] }))], unsure: then.unsure, tracks: lives.tracks.filter(there), areas: lives.areas.filter(there),
  };
  const parts = new Map(today ? [] : Object.entries(then.parts).filter(([id]) => !then.decided[id]));

  return {
    about, layer, gone, parts, uses, came, past: year < BASE, moved: read('moved.json').moved,
    roofs: both('roofs', 'roofs'), plan84: seen(both('plan84', 'houses'), standing(base('fronts'), there).houses), measured: both('heights', 'buildings'),
    covers: covers(year), relief: relief(year), plants: plants(own),
    crossings: standing(base('crossings'), there), station: standing(base('station'), there), landmarks: standing(base('landmarks'), there), things: things(base('things'), there),
    shops: own('shops', { shops: [] }).shops.length ? own('shops').shops : base('shops').shops.map(([, ...where]) => [null, ...where]),      // where there were shops later is the best guess for where the windows were, but not for what they sold
    graves: standing(base('graves').yards, there), sheds: base('outbuildings').buildings,
  };
}

// What photos show of a front (1998-fronts.json) laid over what the plan of 1984 says of the same house. A house that was
// built after the plan, or that is not in it, has only the photo.
function seen(plan, fronts) {
  const out = { ...plan };
  for (const [id, list] of Object.entries(fronts)) for (const front of list) { const same = (e) => !front.built || e.built === front.built, now = (out[id] ?? []).some(same); out[id] = now ? out[id].map((e) => (same(e) ? { ...e, ...front } : e)) : [front]; }
  return out;
}

// A file without the parts that had not come yet or were gone, however deep in it they are.
function standing(o, there) {
  if (!o || typeof o !== 'object') return o;
  if (Array.isArray(o)) return o.filter((v) => !v?.stood || there(v)).map((v) => standing(v, there));
  return Object.fromEntries(Object.entries(o).filter(([, v]) => !v?.stood || there(v)).map(([k, v]) => [k, standing(v, there)]));
}

// The trees and bushes of a year. The file that ends in -outside has what stands beyond the centre, where there is no laser scan.
function plants(own) {
  const { trees = [], bushes = [] } = own('trees'); return { trees: [...trees, ...own('trees-outside', { trees: [] }).trees], bushes };
}

// What stands on the street: [kind, x, z, stood]. A sign is a word, or { word, stood }.
function things(all, there) {
  const left = standing(all, there); return { ...left, street: left.street.filter(([, , , stood]) => there({ stood: stood ?? [] })), signs: Object.fromEntries(Object.entries(left.signs).map(([id, s]) => [id, s.word ?? s])) };
}

// The ground square metre by square metre, from tools/cover.py or tools/cover-year.py: { x, z, width, height, cells }.
function covers(year) {
  return readdirSync(DIR).filter((n) => n.startsWith(`${year}-cover-`)).sort().map((f) => { const all = gunzipSync(readFileSync(DIR + f)), cut = all.indexOf(10); return { ...JSON.parse(all.subarray(0, cut)), cells: all.subarray(cut + 1) }; });
}

// The heights of the ground, from tools/terrain.py: over the station in cm, every 2 m in the middle of town and every 20 m around it.
function relief(year) {
  const last = readdirSync(DIR).filter((n) => /^\d+-ground\.gz$/.test(n) && parseInt(n) <= year).sort().at(-1);      // nothing was dug between that year and this one
  const all = gunzipSync(readFileSync(DIR + last)), cut = all.indexOf(10), head = JSON.parse(all.subarray(0, cut)); let o = cut + 1;
  const grid = (reach, step) => { const n = 2 * reach / step + 1, cm = new Int16Array(n * n); for (let k = 0; k < n; k++) for (let i = 0, h = 0; i < n; i++, o += 2) cm[k * n + i] = h += all.readInt16LE(o); return { reach, step, n, cm }; };
  return { near: grid(head.reach, head.step), far: grid(head.far, head.wide) };
}
