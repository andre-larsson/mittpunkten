// How map tags become shapes and colours. This is the file to tune.
// Colours are the bytes that reach the screen. Heights are in metres.
// Almost every height here is a default, because the map gives storeys for
// about one building in six and real heights for almost none.

import { hash01 } from './geo.mjs';
import { material, bay, trimBytes } from '../src/looks.js';

export const GROUND = [98, 96, 76];              // where the map says nothing: open fields

// Flat areas. `order` is the painting order, low first.
const AREAS = {
  'landuse=farmland': [108, 100, 76, 1], 'landuse=residential': [94, 106, 80, 1],
  'landuse=industrial': [126, 124, 118, 1], 'landuse=commercial': [130, 128, 122, 1], 'landuse=retail': [130, 128, 122, 1],
  'landuse=railway': [106, 100, 94, 1], 'landuse=military': [100, 104, 84, 1], 'landuse=farmyard': [118, 110, 94, 2],
  'landuse=meadow': [100, 114, 82, 2], 'landuse=grass': [96, 118, 84, 3], 'landuse=forest': [62, 82, 62, 2], 'natural=wood': [62, 82, 62, 2],
  'natural=scrub': [80, 96, 70, 2], 'natural=grassland': [102, 112, 82, 2], 'natural=wetland': [84, 100, 90, 2],
  'landuse=cemetery': [88, 108, 84, 2], 'amenity=grave_yard': [88, 108, 84, 2], 'landuse=allotments': [104, 110, 80, 2], 'landuse=orchard': [92, 110, 78, 2],
  'landuse=flowerbed': [104, 104, 82, 4], 'leisure=park': [90, 116, 82, 3], 'leisure=garden': [92, 114, 82, 3], 'leisure=common': [96, 116, 84, 3],
  'leisure=golf_course': [96, 122, 84, 2], 'leisure=dog_park': [98, 112, 82, 3], 'leisure=pitch': [84, 124, 86, 4], 'leisure=track': [150, 96, 80, 4],
  'leisure=playground': [148, 136, 110, 4], 'amenity=parking': [90, 90, 94, 4], 'amenity=bicycle_parking': [118, 116, 112, 4],
  'natural=water': [70, 86, 102, 5], 'leisure=swimming_pool': [96, 130, 150, 5],
  'place=square': [146, 142, 134, 6], 'highway=pedestrian': [146, 142, 134, 6], 'highway=footway': [134, 130, 122, 6], 'highway=cycleway': [112, 108, 106, 6],
  'highway=platform': [140, 138, 132, 7], 'railway=platform': [140, 138, 132, 7], 'public_transport=platform': [140, 138, 132, 7],
};

export function areaStyle(tags) {
  for (const key of ['highway', 'railway', 'public_transport', 'place', 'natural', 'leisure', 'amenity', 'landuse']) {
    const s = tags[key] && AREAS[`${key}=${tags[key]}`];
    if (s) return { colour: s.slice(0, 3), order: s[3] };
  }
  return null;
}

// The ground where tools/cover.py has mapped it: [colour, how much single square metres differ]. In the order of its classes.
export const COVER = [[94, 106, 80, 6], [92, 112, 76, 9], [74, 92, 62, 10], [72, 80, 58, 11], [112, 111, 108, 3], [104, 98, 92, 10], [128, 121, 106, 6], [108, 100, 76, 8], [62, 78, 92, 3], [100, 98, 94, 3]];

// Lines on the ground. `order` is the painting order, low first.
const ASPHALT = [84, 84, 87], MAIN = [78, 78, 82], PAVING = [124, 122, 118], GRAVEL = [126, 116, 94];
const ROADS = {
  primary: [9, MAIN, 6, true], primary_link: [6, MAIN, 6], secondary: [8, MAIN, 6, true], secondary_link: [6, MAIN, 6],
  tertiary: [7, ASPHALT, 6, true], tertiary_link: [5.5, ASPHALT, 6], unclassified: [6, ASPHALT, 5], residential: [6, ASPHALT, 5, true],
  living_street: [5, [92, 90, 90], 5], pedestrian: [6, [146, 142, 134], 5], service: [3.6, [92, 92, 93], 4],
  track: [2.8, GRAVEL, 3], cycleway: [2.6, [104, 102, 100], 3], footway: [1.8, PAVING, 3], steps: [1.8, PAVING, 3],
  path: [1.4, GRAVEL, 3], bridleway: [2, GRAVEL, 3], platform: [2.6, [140, 138, 132], 3],
};

export const isRoad = (kind) => kind in ROADS;

// Returns the strips to paint for one road: the road, and under it a pavement
// where the road looks like a town street.
export function roadStyle(tags) {
  const r = ROADS[tags.highway];
  if (!r) return null;
  let [width, colour, order, town] = r;
  if (tags.service === 'parking_aisle') width = 5;
  if (tags.service === 'driveway') width = 3;
  if (/gravel|unpaved|compacted|ground|dirt|woodchips|grass/.test(tags.surface || '') && order <= 4) colour = GRAVEL;
  if (/sett|paving_stones|pebblestone/.test(tags.surface || '')) colour = [106, 104, 102];      // grey granite and concrete, a shade lighter than asphalt
  if (/bricks/.test(tags.surface || '')) colour = [124, 112, 102];
  const strips = [{ width, colour, order }];
  const slow = Number(tags.maxspeed) <= 50 || tags.lit === 'yes';
  if (town && tags.sidewalk !== 'no' && (tags.highway === 'residential' || slow) && !tags.tunnel && !tags.bridge) strips.unshift({ width: width + 3.6, colour: PAVING, order: 2 });
  return strips;
}

export const RAIL = { ballast: { width: 3.4, colour: [104, 98, 92], order: 0 }, rail: { width: 0.12, colour: [52, 48, 46], order: 8 }, gauge: 1.435 };
export const WATERWAY = { stream: { width: 2.5, colour: [70, 86, 102], order: 1 }, ditch: { width: 1.2, colour: [74, 88, 96], order: 1 } };

// Things that stand along a line.
export const BARRIERS = {
  hedge: { width: 0.9, height: 1.4, colour: [58, 80, 56] }, wall: { width: 0.3, height: 1.5, colour: [146, 138, 126] },
  retaining_wall: { width: 0.4, height: 1.2, colour: [140, 134, 124] }, fence: { width: 0.08, height: 1.2, colour: [104, 96, 86] },
};

const WALLS = { redBrick: [142, 96, 80], darkRed: [124, 80, 68], yellowBrick: [170, 150, 112], brownBrick: [114, 88, 74], whiteBrick: [174, 170, 158],
  plaster: [178, 174, 162], cream: [184, 172, 142], ochre: [180, 156, 106], rose: [172, 146, 128], sage: [146, 152, 132], ash: [148, 147, 143], pale: [156, 148, 132],
  concrete: [150, 150, 148], sheet: [146, 150, 154], blueSheet: [112, 128, 142], tanSheet: [156, 146, 124], wood: [128, 70, 58], whiteWood: [176, 174, 166], greyWood: [126, 128, 126], blue: [128, 142, 156], brownPlaster: [126, 108, 90], redPlaster: [150, 98, 80], yellowWood: [180, 158, 104], brownWood: [96, 76, 62], plain: [144, 140, 134] };
export const ROOF_COLOURS = { tile: [122, 64, 50], dark: [70, 66, 66], brown: [98, 82, 72], felt: [84, 84, 88], copper: [96, 128, 112], grey: [100, 98, 96], light: [122, 122, 119], paleTile: [140, 128, 98] };
const ROOFS = ROOF_COLOURS;
const pick = (list, id, salt) => list[Math.floor(hash01(id, salt) * list.length)];

// The few buildings that the town is recognised by. These heights are GUESSES
// and should be replaced by measured ones.
const LANDMARKS = {
  'Eslövs stationshus': { wall: 8, roof: 'hip', pitch: 30, wallCol: WALLS.redBrick, roofCol: ROOFS.tile },
  'Sten Stensson Sten': { roofCol: ROOFS.copper },
};

const HOUSE = ['house', 'detached', 'semi', 'semidetached_house', 'farm', 'bungalow', 'terrace', 'cabin'];
const SMALL = ['garage', 'garages', 'shed', 'carport', 'farm_auxiliary', 'service', 'hut', 'greenhouse'];
const BIG = { industrial: 8, warehouse: 8, hangar: 7, retail: 5.5, commercial: 6, office: 10, school: 6, kindergarten: 4, church: 11, chapel: 6,
  train_station: 8, hotel: 10, fire_station: 7, stadium: 8, construction: 6, apartments: 9.5, residential: 9.5 };

// What one building looks like: wall height, roof kind, roof pitch in
// degrees, colours, and whether the player bumps into it.
// `seen` is the roof that the aerial photos show, see tools/roofs.py. Without it the colour is drawn by lot.
export function buildingStyle(tags, id, area, corners, seen) {
  const kind = tags.building, levels = parseFloat(tags['building:levels']), shape = tags['roof:shape'];
  const s = { wall: 6, roof: 'flat', pitch: 35, wallCol: WALLS.plain, roofCol: ROOFS.felt, collide: true };
  const houseLike = HOUSE.includes(kind) || (kind === 'yes' && area >= 60 && area < 240);
  const smallLike = SMALL.includes(kind) || (kind === 'yes' && area < 60);

  if (kind === 'roof' || kind === 'carport') return { ...s, wall: kind === 'roof' ? 4.6 : 2.4, roof: 'slab', collide: false };
  if (smallLike) Object.assign(s, { wall: area < 30 ? 2.3 : 2.6, roof: corners === 4 ? 'gable' : 'flat', pitch: 22, wallCol: pick([WALLS.plaster, WALLS.wood, WALLS.pale, WALLS.plain], id, 1), roofCol: pick([ROOFS.dark, ROOFS.felt, ROOFS.tile], id, 2) });
  else if (houseLike) Object.assign(s, { wall: 3.3, roof: 'gable', pitch: 36 + hash01(id, 3) * 8, wallCol: pick([WALLS.yellowBrick, WALLS.redBrick, WALLS.plaster, WALLS.pale, WALLS.wood], id, 1), roofCol: pick([ROOFS.tile, ROOFS.tile, ROOFS.dark, ROOFS.brown], id, 2) });
  else if (BIG[kind]) Object.assign(s, { wall: BIG[kind], wallCol: /industrial|warehouse|hangar|retail|commercial/.test(kind) ? pick([WALLS.sheet, WALLS.concrete, WALLS.plain], id, 1) : pick([WALLS.yellowBrick, WALLS.redBrick, WALLS.pale], id, 1) });
  else Object.assign(s, { wall: area < 700 ? 6.5 : 7.5, wallCol: pick([WALLS.yellowBrick, WALLS.redBrick, WALLS.pale, WALLS.concrete, WALLS.plain], id, 1) });
  if (kind === 'church' || kind === 'chapel') Object.assign(s, { roof: 'gable', pitch: 50, roofCol: ROOFS.dark });

  if (levels > 0) s.wall = levels * 2.9 + 0.6;
  if (parseFloat(tags.height) > 0) s.wall = parseFloat(tags.height);
  if (shape === 'flat') s.roof = 'flat';
  else if (shape === 'gabled' || shape === 'gambrel' || shape === 'half-hipped') s.roof = 'gable';
  else if (shape === 'hipped' || shape === 'pyramidal' || shape === 'mansard') s.roof = 'hip';
  if (s.roof !== 'flat' && s.roofCol === ROOFS.felt) s.roofCol = pick([ROOFS.tile, ROOFS.dark, ROOFS.brown], id, 2);
  if (ROOFS[seen]) s.roofCol = ROOFS[seen];
  if (tags.name && LANDMARKS[tags.name]) Object.assign(s, LANDMARKS[tags.name]);
  s.wall *= 0.96 + hash01(id, 4) * 0.08;
  return s;
}

// ---------------------------------------------------------------- walls
//
// What a house of this use, age and size often looks like in this town. `built` is 1 before 1957, 2 until 1973, 3 later,
// and 0 where nobody has looked. Every line is [share, material, colour]. The shares of the oldest houses are counted
// in the plan of 1984: of 124 town houses 69% are brick and 22% plaster, of 97 villas 78% plaster and 21% brick. It
// chose houses worth keeping, so the shares are pulled a little towards the rest of the town. The others are guesses.
const FACES = {
  small: { 1: [[24, 'brick', 'redBrick'], [4, 'brick', 'darkRed'], [5, 'brick', 'yellowBrick'], [26, 'plaster', 'plaster'], [16, 'plaster', 'cream'], [9, 'plaster', 'ochre'], [4, 'plaster', 'ash'], [4, 'plaster', 'rose'], [4, 'plaster', 'sage'], [4, 'wood', 'whiteWood']],
    2: [[34, 'brick', 'yellowBrick'], [30, 'brick', 'redBrick'], [14, 'brick', 'brownBrick'], [14, 'brick', 'whiteBrick'], [8, 'plaster', 'plaster']],
    3: [[36, 'brick', 'redBrick'], [16, 'brick', 'brownBrick'], [16, 'brick', 'yellowBrick'], [8, 'wood', 'wood'], [8, 'wood', 'whiteWood'], [6, 'wood', 'yellowWood'], [4, 'wood', 'greyWood'], [6, 'plaster', 'plaster']] },
  block: { 1: [[54, 'brick', 'redBrick'], [5, 'brick', 'darkRed'], [11, 'brick', 'yellowBrick'], [3, 'brick', 'whiteBrick'], [12, 'plaster', 'plaster'], [6, 'plaster', 'cream'], [3, 'plaster', 'ash'], [2, 'plaster', 'ochre'], [2, 'plaster', 'sage'], [2, 'plaster', 'rose']],
    2: [[48, 'brick', 'yellowBrick'], [28, 'brick', 'redBrick'], [12, 'plaster', 'ash'], [12, 'brick', 'whiteBrick']],
    3: [[44, 'brick', 'redBrick'], [22, 'brick', 'yellowBrick'], [20, 'plaster', 'cream'], [14, 'plaster', 'rose']] },
  industry: { 1: [[70, 'brick', 'redBrick'], [30, 'plaster', 'pale']], 2: [[34, 'brick', 'yellowBrick'], [26, 'concrete', 'concrete'], [40, 'sheet', 'sheet']], 3: [[40, 'sheet', 'sheet'], [22, 'sheet', 'blueSheet'], [22, 'sheet', 'tanSheet'], [16, 'concrete', 'concrete']] },
  public: { 1: [[80, 'brick', 'redBrick'], [20, 'plaster', 'cream']], 2: [[50, 'brick', 'yellowBrick'], [40, 'brick', 'redBrick'], [10, 'concrete', 'concrete']], 3: [[60, 'brick', 'redBrick'], [40, 'brick', 'yellowBrick']] },
  shed: { 1: [[34, 'plaster', 'plaster'], [30, 'wood', 'wood'], [18, 'brick', 'redBrick'], [18, 'wood', 'greyWood']], 2: [[34, 'wood', 'brownWood'], [26, 'brick', 'yellowBrick'], [22, 'plaster', 'plaster'], [18, 'wood', 'whiteWood']], 3: [[40, 'wood', 'wood'], [30, 'wood', 'whiteWood'], [30, 'wood', 'greyWood']] },
};
const LIKE = { terrace: 'small', shop: 'public', school: 'public', church: 'public', station: 'public' };
const KIND_USE = { house: 'small', detached: 'small', semi: 'terrace', semidetached_house: 'terrace', bungalow: 'small', farm: 'small', cabin: 'shed', terrace: 'terrace', garage: 'shed', garages: 'shed', shed: 'shed', carport: 'shed', hut: 'shed', service: 'shed', farm_auxiliary: 'industry',
  apartments: 'block', residential: 'block', industrial: 'industry', warehouse: 'industry', hangar: 'industry', retail: 'shop', commercial: 'shop', office: 'public', school: 'school', kindergarten: 'school', church: 'church', chapel: 'church', train_station: 'station', hotel: 'block', fire_station: 'public' };

// The colour of the window frames. The first line is counted in the plan of 1984, the others are guesses.
const FRAMES = { 1: [[48, 'white'], [36, 'brown'], [6, 'lightBrown'], [6, 'green'], [2, 'blueGrey'], [2, 'greyBlack']], 2: [[72, 'white'], [28, 'brown']], 3: [[46, 'white'], [48, 'brown'], [6, 'blue']] };
const draw = (list, u) => { let at = u * list.reduce((n, l) => n + l[0], 0); return (list.find((l) => (at -= l[0]) < 0) ?? list[0])[1]; };

// What the front is trimmed with: arches or frames round the windows, courses between the floors, what is under the
// eaves, the plinth. That old brick houses have arches, courses and a corbelled eave, and plastered ones frames and a
// moulded eave, is what photos of the town show (see "Fronts" in README.md). Which house has which is drawn by lot,
// unless `told.trim` says what a photo shows.
function trimming(f, colour, roll, told) {
  const brick = f.stuff === 'brick', plaster = f.stuff === 'plaster', old = f.age === 1, town = /^(block|public|shop|school)$/.test(f.use), before = told?.built ? told.built < 1912 : roll(21) < (town ? 0.7 : 0.35);
  const t = { frame: draw(FRAMES[f.age], roll(20)), accent: 'own', head: 'none', band: 0, eaves: 'line', base: draw([[5, 'grey'], [3, 'granite'], [2, 'dark']], roll(22)), cellar: false, pipe: false, piers: false };
  if (f.use === 'shed' || f.use === 'industry' || f.use === 'church' || f.use === 'station') { if (f.use === 'industry' && old && brick) t.eaves = 'corbel'; if (f.use === 'station') t.frame = 'white'; return t; }
  t.pipe = true;
  if (old && brick) {
    t.accent = colour === 'yellowBrick' ? draw([[6, 'darkBrick'], [4, 'redBrick']], roll(23)) : colour === 'whiteBrick' ? 'redBrick' : draw([[55, 'own'], [20, 'darkBrick'], [12, 'yellowBrick'], [13, 'white']], roll(23));
    t.head = before ? draw([[8, 'arch'], [2, 'lintel']], roll(24)) : draw([[6, 'lintel'], [4, 'none']], roll(24));
    t.band = town ? draw(before ? [[35, 1], [40, 2], [25, 3]] : [[6, 0], [4, 1]], roll(25)) : 0; t.eaves = before || town ? 'corbel' : 'boards';
  } else if (old && plaster) {
    t.accent = draw([[7, 'white'], [2, 'cream'], [1, 'grey']], roll(23)); t.head = town ? draw(before ? [[5, 'surround'], [3, 'hood'], [2, 'none']] : [[3, 'surround'], [7, 'none']], roll(24)) : draw([[3, 'surround'], [7, 'none']], roll(24));
    t.band = town && roll(25) < 0.7 ? 1 : 0; t.eaves = town ? 'moulded' : 'boards'; t.base = draw([[4, 'grey'], [3, 'brown'], [2, 'dark'], [1, 'tar']], roll(22));
  } else if (f.stuff === 'timber') Object.assign(t, { frame: 'natural', base: 'granite', eaves: 'line' });
  else if (f.stuff === 'wood') Object.assign(t, { accent: colour === 'whiteWood' ? 'own' : 'white', head: 'surround', eaves: 'boards' });
  else if (!town) Object.assign(t, { accent: f.age === 3 ? draw([[6, 'redBrown'], [4, 'white']], roll(23)) : 'white', eaves: 'boards' });
  if (old) t.cellar = f.plinth >= 0.5 && (told?.cellar || roll(26) < (town ? 0.5 : 0.6));
  t.piers = f.age === 1 && roll(27) < 0.6;                    // the others have had a new shopfront, as wide as the house
  return t;
}

// What the walls of one building are made of and what is in them. `known` is [use, built] from tools/facades.py.
// `family` is the same number for houses that were built as one estate, so that they look alike.
// `told` is what the plan of 1984 says about this very house, see 1998-plan84.json. It wins over the lot.
// Town houses from before 1957 are 4.4 m a storey and 0.8 m more up to the eaves: that fits 74 of the 98 houses in the
// plan whose height has been measured. A storey itself is 4 m at most, and what is left over is bare wall.
const OLD = { storey: 4.4, eaves0: 0.8, cap: 4, plinth: 0.6 }, FORMS = [[52, 'tall'], [24, 'twin'], [18, 'single'], [6, 'transom']];      // forms of windows, as counted there
export function facade(tags, id, area, H, known, family, told) {
  let [use, built] = known ?? ['other', 0]; if (told?.built) built = told.built < 1957 ? 1 : told.built < 1973 ? 2 : 3; const kind = tags.building, roll = (salt) => hash01(family, salt);
  if (use === 'other' || (use === 'shed' && area > 250)) use = KIND_USE[kind] ?? (area < 60 ? 'shed' : area < 260 && H < 5.5 ? 'small' : H < 5.5 || area > 900 ? 'industry' : 'block');
  if (['garage', 'garages', 'shed', 'hut'].includes(kind) && area < 250) use = 'shed';
  if (use === 'block+shop') use = 'block';                     // which walls have shop windows is decided by tools/build-map.mjs
  if (use === 'small' && H > 8 && area > 250) use = 'block';
  const age = built || (use === 'block' || use === 'industry' ? 2 : 1 + Math.floor(roll(11) * 3)), all = FACES[LIKE[use] ?? use][age], same = told?.wall && !told.wall[1] ? all.filter((l) => l[1] === told.wall[0]) : [], list = same.length ? same : all;
  let at = roll(12) * list.reduce((n, l) => n + l[0], 0); const [, stuff, colour] = list.find((l) => (at -= l[0]) < 0) ?? list[0];
  const f = { use, age, shop: false, stuff, wallCol: WALLS[colour], storey: 2.8, cap: Infinity, plinth: 0.3, wide: 2.9, upper: 'casement', ground: 'casement', door: 'door', every: 0, balcony: false, attic: 'attic', seed: Math.floor(roll(13) * 250) };
  if (use === 'small' || use === 'terrace') { if (age >= 2) Object.assign(f, { upper: roll(14) < 0.5 ? 'picture' : 'triple', wide: 3.6 }); else Object.assign(f, { plinth: 0.5, storey: 3.1, eaves0: 1 }); f.ground = f.upper; f.cap = 3.2; }
  else if (use === 'block') Object.assign(f, age === 1 ? { upper: draw(FORMS, roll(15)), wide: 2.6, ...OLD, door: 'maindoor', every: 9 } : { upper: 'triple', ground: 'triple', wide: 3.2, plinth: 0.5, door: 'stairdoor', every: 6, balcony: true });
  else if (use === 'industry') Object.assign(f, { upper: 'high', ground: 'high', wide: 4.5, storey: 5.5, plinth: 0.3, door: 'gate', every: 5, attic: 'none' });
  else if (use === 'shed') Object.assign(f, { upper: 'small', ground: 'small', wide: 2.8, plinth: 0.1, door: area >= 15 && H >= 2 ? 'garage' : 'sheddoor', every: area > 45 ? 1 : 0, attic: 'none' });
  else if (use === 'church') Object.assign(f, { upper: 'arch', ground: 'arch', wide: 3.8, storey: 12, plinth: 0.6, door: 'none', attic: 'none' });
  else if (use === 'station') Object.assign(f, { upper: 'arch', ground: 'arch', wide: 3.2, storey: 4.6, plinth: 0.8, door: 'maindoor', every: 7 });
  else Object.assign(f, age === 1 ? { upper: draw(FORMS, roll(15)), wide: 2.6, ...OLD, door: 'maindoor' } : { upper: 'ribbon', ground: 'ribbon', wide: 3.2, storey: 3.2, plinth: 0.3, door: 'stairdoor' });
  if (f.eaves0 !== undefined) f.ground = f.upper;
  if (use === 'shop' && (age > 1 || area > 900)) Object.assign(f, area > 900 ? { ground: 'high', upper: 'high', wide: 4, storey: 3.6 } : { ground: 'ribbon', upper: 'ribbon', wide: 3.2, storey: 3.4 });      // any kind of business
  if (kind === 'greenhouse') Object.assign(f, { stuff: 'sheet', wallCol: WALLS.sheet, upper: 'glass', ground: 'glass', door: 'none', plinth: 0.1, storey: 2.6, attic: 'none' });
  if (told?.wall) { if (told.wall[1]) Object.assign(f, { stuff: told.wall[0], wallCol: WALLS[told.wall[1]] }); else if (f.stuff !== told.wall[0]) Object.assign(f, { stuff: told.wall[0], wallCol: WALLS[{ brick: 'redBrick', wood: 'whiteWood', timber: 'redBrick' }[told.wall[0]] ?? 'plaster'] }); }
  if (told?.window) Object.assign(f, { upper: told.window, ground: told.window });
  if (told?.bays) f.wide = told.bays;
  if (told?.cellar) f.plinth = 1.1;
  if (told?.storeys) Object.assign(f, { storeys: told.storeys, tall: H, cap: 4 });      // the lower parts of the house, as the wings in the yard, get as many as fit
  if (told?.storey) f.storey = told.storey;
  if (told?.high) f.cap = told.high;
  if (told?.fascia !== undefined) f.seed += told.fascia - f.seed % 4;      // the colour of the band over the shop windows
  if (tags.name && WALLS_OF[tags.name]) { const w = { ...WALLS_OF[tags.name] }; if (w.colour) w.wallCol = WALLS[w.colour]; Object.assign(f, w); }
  f.trim = { ...trimming(f, Object.keys(WALLS).find((name) => WALLS[name] === f.wallCol), roll, told), ...(told?.frame ? { frame: told.frame } : {}), ...told?.trim }; if (told?.attic) f.under = told.attic; if (told?.balustrade) f.parapet = true;
  return f;
}

// The landmarks. The station is red brick on granite with arched windows: so the county describes it. The rest here is a
// GUESS and should be checked against pictures of our own. The church and others are made by hand, by tools/portraits.mjs and tools/towers.mjs.
const WALLS_OF = {
  'Eslövs stationshus': { use: 'station', stuff: 'brick', colour: 'redBrick' },
  'Eslövs Stadshus': { use: 'public', stuff: 'brick', colour: 'redBrick', upper: 'ribbon', ground: 'ribbon', shop: false },
  'Sten Stensson Sten': { use: 'public', stuff: 'concrete', colour: 'concrete', upper: 'ribbon', ground: 'ribbon', storey: 3.8, balcony: false },      // the older part, for the white one see landmarks.mjs
};

// The trim of a piece of wall that goes down into the ground, and the material of a mansard.
export const bareTrim = (f) => trimBytes({ base: f.trim.base }), mansard = material('sheet');

// How one wall is divided. `role` is 'street' (faces a street), 'front' (the wall with the door), 'back', 'side' or 'blind'.
// Returns what the shader needs, see README.md, and the number of bays.
export function wallLayout(f, length, H, role) {
  // As many storeys as the plan says, or as fit. What is left under the eaves is bare, or if it is high enough a low storey with small windows, which the plan does not count.
  const plinth = Math.min(f.plinth, H * 0.2), fits = Math.max(1, Math.min(60, Math.round((H - (f.eaves0 ?? plinth)) / f.storey))), storeys = f.storeys ? Math.min(f.storeys, H < f.tall * 0.8 ? fits : Math.max(1, Math.floor((H - plinth) / 2.4))) : fits;
  const storey = Math.min(f.cap, (H - plinth) / storeys), over = H - plinth - storeys * storey, attic = f.under !== 'none' && over > (f.under ? 0.8 : 2.05) ? over : 0, left = attic ? 0 : over;
  const bare = role === 'blind' || length < 1.9, bays = bare ? Math.max(1, Math.round(length / 3)) : Math.max(1, Math.round(length / f.wide)), size = length / bays;
  let upper = bare ? 'none' : f.upper, ground = bare ? 'none' : f.ground, special = 'none', first = 0, every = 0;
  if (!bare) {
    if (f.shop && (role === 'front' || role === 'street')) { ground = 'shop'; special = 'shopdoor'; first = Math.min(bays - 1, f.seed % 3); every = 4; }
    else if (role === 'front') { special = f.door; first = f.every === 1 ? 0 : f.every ? Math.min(Math.floor(f.every / 2), bays >> 1) : Math.min(bays - 1, Math.floor(bays * (0.3 + (f.seed % 5) * 0.1))); every = f.every; if (f.use === 'shed' && f.door === 'garage' && size < 2.2) special = 'sheddoor'; }
    else if (role === 'back' && f.balcony && length > 11 && storeys > 1) { special = 'balcony'; first = 1; every = 3; }
    else if (f.use === 'shed' && length < 4) ground = 'none';
  }
  const trim = trimBytes({ ...f.trim, pipe: f.trim.pipe && (role === 'front' || role === 'street') }, left), small = bare || upper === 'none' ? 0 : bay(over < 2.6 ? 'small' : 'attic');
  return { bays, storey, plinth, attic, storeys, trim, size: [Math.round(Math.min(255, size / 0.02)), Math.round(Math.min(255, storey / 0.05)), storeys, Math.round(plinth / 0.02)], kind: [material(f.stuff), bay(upper), bay(ground)], extra: [bay(special), first, Math.min(255, every), f.seed],
    under: attic && { size: [Math.round(Math.min(255, size / 0.02)), Math.round(attic / 0.05), 1, 0], kind: [material(f.stuff), small, small], extra: [0, 0, 0, f.seed], trim: trimBytes({ ...f.trim, band: 0, head: 'none', pipe: false }) } };
}

// The gable over a wall: one or two windows in the middle if there is room for them.
export function gableLayout(f, length, rise, role) {
  const wide = (h) => length * (1 - h / rise), storey = 2.5, roomy = f.attic !== 'none' && role !== 'blind' && rise > 2.4;
  const two = roomy && wide(1.9) > 5.5, one = roomy && !two && wide(1.9) > 1.4; let bays = Math.max(1, Math.round(length / 2.6)); if (bays % 2 === (two ? 1 : 0)) bays++;
  return { bays, storey, trim: trimBytes({ ...f.trim, band: 0, pipe: false }), size: [Math.round(Math.min(255, length / bays / 0.02)), 50, 1, 0], kind: [material(f.stuff) + 16, 0, 0], extra: one || two ? [bay(f.attic), two ? bays / 2 - 1 : (bays - 1) / 2, two ? 1 : 0, f.seed] : [0, 0, 0, f.seed], two };
}

// Places with a number key in the viewer, by their name on the map.
export const PLACES = ['Eslövs stationshus', 'Stora torg', 'Eslövs kyrka', 'Medborgarhuset', 'Eslövs Stadshus', 'Gamla Vattentornet', 'Nya Vattentornet', 'Eslövshallen'];
// What to call a place in the town of 1998, if the name it has today is newer or not known to be as old.
export const THEN = { Eslövshallen: 'Sporthall' };
