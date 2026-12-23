// How map tags become shapes and colours. This is the file to tune.
// Colours are the bytes that reach the screen. Heights are in metres.
// Almost every height here is a default, because the map gives storeys for
// about one building in six and real heights for almost none.

import { hash01 } from './geo.mjs';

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

const WALLS = { yellowBrick: [170, 150, 112], redBrick: [142, 96, 80], plaster: [178, 174, 162], pale: [156, 148, 132], concrete: [150, 150, 148], sheet: [146, 150, 154], wood: [128, 70, 58], plain: [144, 140, 134] };
export const ROOF_COLOURS = { tile: [122, 64, 50], dark: [70, 66, 66], brown: [98, 82, 72], felt: [84, 84, 88], copper: [96, 128, 112], grey: [100, 98, 96], light: [122, 122, 119] };
const ROOFS = ROOF_COLOURS;
const pick = (list, id, salt) => list[Math.floor(hash01(id, salt) * list.length)];

// The few buildings that the town is recognised by. These heights are GUESSES
// and should be replaced by measured ones.
const LANDMARKS = {
  'Eslövs kyrka': { wall: 13, roof: 'gable', pitch: 55, wallCol: WALLS.redBrick, roofCol: ROOFS.dark },
  'Nya Vattentornet': { wall: 34, roof: 'flat', wallCol: WALLS.concrete },
  'Gamla Vattentornet': { wall: 24, roof: 'hip', pitch: 45, wallCol: WALLS.redBrick, roofCol: ROOFS.copper },
  'Medborgarhuset': { wall: 14, roof: 'flat', wallCol: WALLS.plaster },
  'Eslövs stationshus': { wall: 8, roof: 'hip', pitch: 30, wallCol: WALLS.yellowBrick, roofCol: ROOFS.dark },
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

// Places with a number key in the viewer, by their name on the map.
export const PLACES = ['Eslövs stationshus', 'Stora torg', 'Eslövs kyrka', 'Medborgarhuset', 'Eslövs Stadshus', 'Eslövs Stadsbibliotek', 'Gamla Vattentornet', 'Nya Vattentornet', 'Eslövshallen'];
