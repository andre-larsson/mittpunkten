// What the names on the map of the town stand for: a line or two, the sources, and how sure it is.
//
// data/years/1998-places.json has the text. For a name that only says what a house is used for, a school or a
// kiosk, it is joined with what the map of today calls it. tools/build-map.mjs writes the result to
// public/map/1998/places.json, in the order of the names on the map, and src/places.js shows it.

import { readFileSync } from 'node:fs';
import * as G from './geo.mjs';

const KINDS = { w: 'way', r: 'relation', n: 'node' };

// `marks` are [name, x, z, id on the map of today, house], `places` are { name, x, z }, `answers(id)` gives the score and `named(id, x, z)` the name on the map of today.
export function tellPlaces(year, { marks, places, answers, named }) {
  const told = JSON.parse(readFileSync(`data/years/${year}-places.json`)), same = (a, b) => a.toLowerCase() === b.toLowerCase(), used = new Set();
  const tell = (name, x, z, id, house) => {
    const own = told.places.find((p) => p.names.some((n) => same(n, name)) && (!p.at || G.dist(p.at, [x, z]) < 60));
    if (own) { used.add(own); return { name, at: [Math.round(x), Math.round(z)], what: [own.what], links: [...own.links, [told.always]], score: answers(own.scored ?? house) }; }
    if (!told.words[name]) { console.warn(`  nobody has written what ${name} at ${Math.round(x)}, ${Math.round(z)} is`); return { name, at: [Math.round(x), Math.round(z)], what: [], links: [], score: null }; }
    const today = named(id, x, z), link = today?.id ?? id, kind = KINDS[link?.[0]];
    return { name, at: [Math.round(x), Math.round(z)], what: [told.words[name], ...(today ? [`On the map of today: ${today.name}.`] : []), told.unchecked], links: [...(kind ? [['This place on OpenStreetMap', `https://www.openstreetmap.org/${kind}/${link.slice(1)}`]] : []), [told.always]], score: answers(house) };
  };
  const page = { levels: answers.levels, questions: answers.questions, places: [...marks.map(([name, x, z, id, house]) => tell(name, x, z, id, house)), ...places.map((p) => tell(p.name, p.x, p.z))] };
  for (const p of told.places) if (!used.has(p)) console.warn(`  ${p.names[0]} is told of, but is not on the map`);
  return page;
}
