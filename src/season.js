// The year in Eslöv: when the leaves come, turn and fall, and what grows on the fields.
//
// This file only has the rules, so that they can be tested without a screen.
// src/year.js puts them on the town, and src/light.js paints them.

// What a day looks like. Tones are what a colour of the map is multiplied with: all ones is the map as it is painted, which is late summer, just after the
// harvest. `leaves` is how many are on the trees, `litter` how many lie on the grass, `blossom` how far the fruit trees are, all from 0 to 1. Each tree has a
// tone between `leafA` and `leafB`. `crops` are three kinds of fields: winter wheat, rape, and what is sown in spring.
const ONE = [1, 1, 1], look = (own) => ({ leaves: 1, litter: 0, blossom: 0, leafA: ONE, leafB: ONE, grass: ONE, hedge: ONE, crops: [ONE, ONE, ONE], ...own });
const WINTER = look({ leaves: 0, litter: 0.12, leafA: [1.5, 0.95, 0.55], leafB: [1.4, 0.75, 0.5], grass: [1.0, 0.89, 0.84], hedge: [1.02, 0.88, 0.86], crops: [[0.81, 0.98, 0.82], [0.78, 0.93, 0.82], [0.72, 0.66, 0.71]] });
const YEAR = [                                               // month, day, look. Between two of them the look goes evenly from one to the other
  [1, 15, WINTER],
  [3, 20, look({ ...WINTER, litter: 0.05, grass: [0.98, 0.96, 0.84] })],
  [4, 20, look({ leaves: 0.3, blossom: 0.5, leafA: [1.2, 1.3, 0.75], leafB: [1.35, 1.2, 0.8], grass: [0.95, 1.04, 0.83], crops: [[0.72, 1.08, 0.7], [0.8, 1.15, 0.65], [0.9, 0.8, 0.85]] })],
  [5, 10, look({ blossom: 1, leafA: [1.12, 1.3, 0.72], leafB: [1.3, 1.28, 0.8], grass: [0.95, 1.07, 0.82], hedge: [1.05, 1.16, 0.85], crops: [[0.69, 1.12, 0.68], [1.8, 1.74, 0.5], [1.0, 0.9, 0.93]] })],
  [6, 15, look({ leafA: [0.98, 1.1, 0.86], leafB: [1.06, 1.08, 0.9], grass: [0.97, 1.05, 0.88], hedge: [1, 1.06, 0.92], crops: [[0.89, 1.2, 0.86], [0.88, 1.14, 0.84], [0.68, 1.06, 0.66]] })],
  [8, 10, look({})],
  [9, 15, look({ leafA: [1.12, 1.04, 0.85], leafB: ONE, grass: [1, 0.99, 0.92], crops: [[0.95, 0.88, 0.9], [0.85, 1.05, 0.85], [0.72, 1.02, 0.7]] })],
  [10, 15, look({ leaves: 0.85, litter: 0.75, leafA: [2.0, 1.45, 0.45], leafB: [1.7, 0.78, 0.45], grass: [1.02, 0.97, 0.84], hedge: [1.06, 0.96, 0.88], crops: [[0.89, 0.8, 0.82], [0.78, 1.08, 0.79], [1.05, 0.98, 0.88]] })],
  [11, 10, look({ leaves: 0.3, litter: 1, leafA: [1.8, 1.15, 0.45], leafB: [1.5, 0.75, 0.45], grass: [1.0, 0.92, 0.84], hedge: [1.03, 0.9, 0.86], crops: [[0.8, 0.88, 0.8], [0.78, 1.0, 0.8], [0.75, 0.68, 0.72]] })],
  [12, 5, look({ ...WINTER, litter: 0.45 })],
];

// The four that one can choose. The game begins in summer.
export const SEASONS = { summer: [8, 10], autumn: [10, 15], winter: [1, 15], spring: [5, 10] };
export const ORDER = Object.keys(SEASONS);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const seasonOf = ([month]) => ['winter', 'spring', 'summer', 'autumn'][Math.floor(month % 12 / 3)];
export const dateWords = ([month, day]) => `${day} ${MONTHS[month - 1]}`;

const LENGTH = 366, dayOf = ([month, day]) => (Date.UTC(2000, month - 1, day) - Date.UTC(2000, 0, 1)) / 86400000;      // a leap year has them all
const mix = (a, b, k) => (Array.isArray(a) ? a.map((v, j) => mix(v, b[j], k)) : a + (b - a) * k);
export const blend = (a, b, k) => Object.fromEntries(Object.keys(a).map((key) => [key, mix(a[key], b[key], k)]));
export function lookOf(date) {
  const day = dayOf(date), n = YEAR.findLastIndex((y) => dayOf(y) <= day), a = YEAR.at(n), b = YEAR[(n + 1) % YEAR.length], from = dayOf(a) - (n < 0 ? LENGTH : 0), to = dayOf(b) + (n === YEAR.length - 1 ? LENGTH : 0);
  return blend(a[2], b[2], (day - from) / (to - from));
}

// The clock and the calendar on the wall in Eslöv.
const WALL = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Stockholm', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' });
const wall = (ms) => { const p = Object.fromEntries(WALL.formatToParts(ms).map((q) => [q.type, Number(q.value)])); return [p.year, p.month, p.day, p.hour, p.minute, p.second]; };
export const dateOf = (ms) => wall(ms).slice(1, 3);
// The moment on another day of the same year when the clock in Eslöv shows the same time. Summer time counts.
export function onDate(ms, [month, day]) {
  const [year, , , ...time] = wall(ms), shown = Date.UTC(year, month - 1, day, ...time); let at = shown - 3600000;
  for (let n = 0; n < 2; n++) { const [y, m, d, ...t] = wall(at); at += shown - Date.UTC(y, m - 1, d, ...t); }
  return at;
}
