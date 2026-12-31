// The Confidence Score: how good the evidence is for each house, road, cemetery and thing on the street.
//
// Three questions are asked of each: was it there in 1998, are its size and place right, does it look right. Each
// answer is a level from 0 (made up) to 3 (well supported) and a line that says why. The rules below read them out of
// the files the town is built from. data/years/1998-confidence.json has what was looked into one by one, and wins.
// It scores the evidence. How often a level is right, only somebody who remembers the town can tell.
//
// tools/build-map.mjs calls scoreTown and writes public/map/1998/confidence.json, which src/score.js shows on the map.
// `npm run confidence` prints what more research would lift the score the most.

import { readFileSync } from 'node:fs';
import * as G from './geo.mjs';
import { GRID, gridRef } from '../src/grid.js';

const THING = 10;                                            // a thing on the street counts as much as 10 square metres of house or road
const KIND = { shed: 'Shed or garage', small: 'House', terrace: 'Terraced houses', block: 'Block of flats', 'block+shop': 'Flats with shops', industry: 'Industry', shop: 'Shop', public: 'Public building', school: 'School', church: 'Church', garage: 'Shed or garage', garages: 'Shed or garage', hut: 'Garden hut', house: 'House', detached: 'House', apartments: 'Block of flats', industrial: 'Industry' };
const ROAD = { motorway: 'Main road', trunk: 'Main road', primary: 'Main road', secondary: 'Main road', tertiary: 'Main road', service: 'Drive or yard road', footway: 'Footpath', path: 'Footpath', bridleway: 'Footpath', cycleway: 'Cycle path', track: 'Track', steps: 'Steps', pedestrian: 'Pedestrian street' };
const SKIP = new Set(['gravestone', 'shop without a sign', 'shop to let']);      // no things of their own: they belong to a cemetery or a house

// `town` has houses [{ id, kind, rings }], roads [{ id, kind, width, line }], things [[kind, x, z]] and yards, as they are built. `use` gives the use of a house.
export function scoreTown(year, town) {
  const read = (name) => JSON.parse(readFileSync(`data/years/${year}${name}.json`)), layer = read(''), agents = read('-agents'), heights = read('-heights').buildings, plan84 = read('-plan84'), photos = read('-fronts').houses, then = read('-shapes'), closer = read('-closer'), looked = read('-looked').states, roofs = read('-roofs').roofs, hand = read('-confidence');
  const sheds = new Map(read('-outbuildings').buildings.map((b) => [b.id, b.sure])), first = (v) => (Array.isArray(v) ? v[0] : v), unsettled = new Set([...agents.split.map(first), ...agents.cant_tell.map(first), ...Object.keys(layer.check)]), against = new Set([...Object.keys(agents.against_a_person), ...Object.keys(closer.ask)]);
  const moved = JSON.parse(readFileSync('data/years/moved.json')).moved;
  const redrawn = (id) => id in layer.shapes || id in then.shapes || id in closer.shapes;

  function wasThere(id) {
    if (against.has(id)) return [1, 'Set by hand, but the aerial photos seem to say something else.'];
    if (layer.decided[id] === 'there') return [3, 'Judged by a person, with the photo of 1998.'];
    if (id in plan84.houses && agents.states[id] === 'there') return [3, 'In the plan of 1984 and in the photo of 1998.'];
    if (plan84.there.includes(id)) return [3, 'In the plan of 1984 and in the photos of 1973 and 2004.'];
    if (id in closer.shapes) return [3, 'Compared one by one in the photos of 1998, 2004, 2006 and 2010.'];
    if (unsettled.has(id)) return [1, 'The photo of 1998 is not clear here.'];
    if (id.startsWith('added-')) return [2, 'Drawn from the photo of 1998. It is not on the map of today.'];
    if (agents.states[id] === 'there' || looked[id] === 'there') return [2, 'Seen in the aerial photo of 1998.'];
    if (sheds.has(id)) return sheds.get(id) >= 0.6 ? [2, 'A program found it in the aerial photos.'] : [1, 'A program judged it from the aerial photos, and it was a close call.'];
    return [1, 'On the map of today. The photo of 1998 could not settle it.'];
  }
  function sizeOf(id) {
    const sure = heights[id]?.sure;
    if (sure && redrawn(id)) return [2, 'Drawn from the photo of 1998, with heights from the laser scans of 2018 and 2025.'];
    if (sure === 2) return [3, 'Laser scans of 2018 and 2025 agree. A change before 2018 would not show.'];
    if (sure) return [2, 'Measured by laser, but in one scan only or with a rough fit.'];
    if (id in moved) return [2, 'The map of today has it in the wrong place. The building register and the photos of 1998 and 2026 have it here. The height is a guess from the kind of house.'];
    return [1, redrawn(id) || id.startsWith('added-') ? 'Drawn from the photo of 1998, good to 1 to 3 m. The height is a guess from the kind of house.' : 'The outline is that of today. The height is a guess from the kind of house.'];
  }
  function lookOf(id) {
    const told = plan84.houses[id];
    if (photos[id]) return told ? [3, 'The plan of 1984 and a photo with a free licence agree on the front.'] : [2, 'The front follows a photo that is later than 1998.'];
    if (told?.some((t) => t.storeys || t.bays)) return [2, 'Walls, roof and windows as the plan of 1984 describes them.'];
    if (told) return [1, 'The walls are from the plan of 1984. The windows are made up by rule.'];
    return [0, id in roofs ? 'Walls and windows are made up by rule. Only the roof follows the aerial photos.' : 'Walls, roof and windows are made up by rule.'];
  }
  const given = (id) => hand.buildings[id] ?? hand.buildings[id.replace(/-\d+$/, '-*')] ?? {}, three = (own, rule) => hand.questions.map(({ key }) => own[key] ?? rule[key]());

  // Equal answers are kept once: a set is three levels, the score and three reasons.
  const reasons = [], sets = [], kinds = [], index = (list, seen, key, make) => { if (!seen.has(key)) { seen.set(key, list.length); list.push(make()); } return seen.get(key); }, seenR = new Map(), seenS = new Map(), seenK = new Map();
  const kindOf = (word) => index(kinds, seenK, word, () => word), all = hand.questions.reduce((s, q) => s + q.weight, 0);
  const setOf = (answers) => { const why = answers.map(([, text]) => index(reasons, seenR, text, () => text)), levels = answers.map(([l]) => l); return index(sets, seenS, [...levels, ...why].join(), () => [...levels, Math.round(levels.reduce((s, l, n) => s + l / 3 * hand.questions[n].weight, 0) / all * 100), ...why]); };

  // Every square of the grid, and the town as a whole, is the mean of what lies in it, each by the ground it covers.
  const cells = new Map(), whole = { sum: [0, 0, 0, 0], weight: 0, count: [0, 0, 0] }, groups = new Map();
  function count(set, p, weight, what, once = true) {
    const ref = gridRef(...p).split('-')[0], s = sets[set], v = [s[3], ...s.slice(0, 3).map((l) => l / 3 * 100)]; if (ref && !cells.has(ref)) cells.set(ref, { sum: [0, 0, 0, 0], weight: 0, count: [0, 0, 0] });
    for (const c of ref ? [cells.get(ref), whole] : [whole]) { v.forEach((n, i) => { c.sum[i] += n * weight; }); c.weight += weight; if (once) c.count[what]++; }
    s.slice(0, 3).forEach((l, n) => { const key = `${n},${s[4 + n]}`, g = groups.get(key) ?? { question: n, why: reasons[s[4 + n]], level: l, lost: 0, many: 0 }; g.lost += (1 - l / 3) * hand.questions[n].weight / all * 100 * weight; if (once) g.many++; groups.set(key, g); });
  }

  const names = {}, list = [];
  const houses = town.houses.map(({ id, kind, rings }, n) => {
    const own = given(id), set = setOf(three(own, { there: () => wasThere(id), size: () => sizeOf(id), look: () => lookOf(id) })), area = Math.abs(G.signedArea(rings[0])), c = G.centroid(rings[0]), use = town.use(id) ?? kind; if (own.name) names[n] = own.name;
    count(set, c, area, 0); list.push({ id, use, name: own.name, area: Math.round(area), at: c.map(Math.round), set }); return [set, kindOf(KIND[use] ?? 'Building')];
  });
  const roads = town.roads.map(({ id, kind, width, line }) => {
    const there = id === 'graves' ? [2, 'Shows in the photo of 1998.'] : /^j/.test(id) ? [2, 'Drawn from the photo of 1998. It is not on the map of today.'] : wasThere(id), drawn = id === 'graves' || /^j/.test(id) || redrawn(id);
    const set = setOf([there, there[0] < 2 ? [1, 'The course is that of today. The width is a guess from the kind of road.'] : [2, drawn ? 'The course is read off the photo of 1998, good to 1 to 3 m. The width goes by the kind of road.' : 'The course of today fits the photo of 1998. The width goes by the kind of road.'], [1, 'Asphalt, gravel or paving by the kind of road, not checked for 1998.']]);
    G.subdivide(line, 20).forEach((p, i, l) => { if (i) count(set, G.mid(l[i - 1], p), G.dist(l[i - 1], p) * width, 1, i === 1); }); return [set, kindOf(ROAD[kind] ?? 'Street')];
  });
  const yards = town.yards.flatMap((y) => { const own = hand.yards[y.id], set = setOf(three(own, {})); return y.quarters.map((q) => { const { at, along: [ux, uz] } = y.frames[q.frame], ring = q.ring.map(([s, o]) => [at[0] + ux * s - uz * o, at[1] + uz * s + ux * o]); count(set, G.centroid(ring), Math.abs(G.signedArea(ring)), 2); return { set, name: y.name, ring }; }); });
  const things = town.things.filter(([kind]) => !SKIP.has(kind)).map(([kind, x, z]) => {
    const rule = hand.things[kind] ?? (kind.startsWith('sign: ') ? hand.things['sign: *'] : hand.things['*']), own = hand.near.find((n) => n.kind === kind && G.dist(n.at, [x, z]) < 3) ?? {}, set = setOf(hand.questions.map(({ key }) => own[key] ?? rule[key]));
    count(set, [x, z], THING, 2); return [set, kindOf(kind.startsWith('sign: ') ? `Sign: ${kind.slice(6)}` : kind[0].toUpperCase() + kind.slice(1)), x, z, 0];
  });
  for (const s of hand.spots) { const set = setOf(three(s, {})); count(set, s.at, Math.max(THING, Math.PI * (s.r ?? 0) ** 2), 2); things.push([set, kindOf(s.name), ...s.at, s.r ?? 0]); }

  // What is known of one house or of a spot with a name: the score, and a level and a reason for each question.
  const setsOf = new Map([...list.map((h) => [h.id, h.set]), ...hand.spots.map((s, n) => [s.name, things.at(n - hand.spots.length)[0]])]);
  const answers = Object.assign((id) => { const s = sets[setsOf.get(id)]; return s ? [s[3], ...s.slice(0, 3).map((l, n) => [l, reasons[s[4 + n]]])] : null; }, { levels: hand.levels, questions: hand.questions.map((q) => q.name) });

  const mean = (c) => [...c.sum.map((n) => Math.round(n / c.weight)), ...c.count], lost = [...groups.values()].map((g) => ({ ...g, lost: g.lost / whole.weight })).sort((a, b) => b.lost - a.lost);
  const unknown = Object.keys(hand.buildings).filter((id) => !town.houses.some((h) => h.id === id || h.id.replace(/-\d+$/, '-*') === id)); if (unknown.length) console.warn(`  a Confidence Score for houses that are not there: ${unknown.join(', ')}`);
  return { page: { year, levels: hand.levels, questions: hand.questions.map((q) => q.name), reasons, sets, kinds, names, houses, roads, yards, things, squares: Object.fromEntries([...cells].map(([ref, c]) => [ref, mean(c)])), town: mean(whole) }, work: { list, lost, sets }, answers };
}

// What to look into next.
if (process.argv[1]?.endsWith('confidence.mjs')) {
  const page = JSON.parse(readFileSync('public/map/1998/confidence.json')), { list, lost, sets } = JSON.parse(readFileSync('data/work/confidence.json')), ask = page.questions, pad = (v, n) => String(v).padStart(n);
  console.log(`Confidence Score of the whole town: ${page.town[0]} of 100\n  ${ask.map((q, n) => `${q} ${page.town[n + 1]}`).join('   ')}\n\nWhat costs the most points, and so what research would lift the score:`);
  for (const g of lost.slice(0, 8)) console.log(`  ${pad(g.lost.toFixed(1), 5)}  ${ask[g.question].padEnd(15)} ${g.why} (${g.many})`);
  console.log('\nWeakest squares with at least 15 buildings:');
  console.log(`  ${Object.entries(page.squares).filter(([, v]) => v[4] >= 15).sort((a, b) => a[1][0] - b[1][0]).slice(0, 12).map(([ref, v]) => `${ref} ${v[0]}`).join('   ')}`);
  console.log('\nThe largest shops, schools, churches and public buildings whose looks are made up:');
  for (const h of list.filter((q) => /shop|public|school|church/.test(q.use) && sets[q.set][2] === 0).sort((a, b) => b.area - a.area).slice(0, 15)) console.log(`  ${gridRef(...h.at).padEnd(7)} ${pad(h.area, 6)} m²  ${(KIND[h.use] ?? h.use).padEnd(17)} ${h.id}`);
  console.log(`\nSquares are ${GRID.size} m wide. Write what you find in data/years/${page.year}-confidence.json and run npm run map.`);
}
