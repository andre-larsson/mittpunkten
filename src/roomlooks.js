// What the things made by hand can look like, and how many metres one
// picture covers. Shared by the map build and the game. The pictures that show
// one whole thing (a door, a window, a sign) have 1: they are fitted to a face.
const FIRST = ['plain', 'tile', 'brick', 'plaster', 'concrete', 'asphalt', 'stone', 'panel', 'boards', 'rooftile', 'skylight',
  'panes', 'darkpanes', 'archglass', 'door', 'steeldoor', 'ticket', 'clock', 'frieze', 'eslov', 'exit', 'trains', 'tickets', 'luggage', 'waiting', 'toilets', 'year',
  'fieldstone', 'turf', 'ochrepanes', 'ochrelit',             // Stenberget and the hotel
  'seams', 'lancet', 'louvre', 'blind', 'rose', 'dial', 'portal', 'crest', 'sash', 'sashlit',      // the church and the other houses of tools/portraits.mjs
  'neon', 'cinemadoors', 'showcase',                        // the cinema
  'greensash', 'roundglass', 'gothic', 'thatch'];           // the houses of tools/houses.mjs
// Outdoors. A mesh and a bicycle have holes in them.
const THINGS = ['mesh', 'bike', 'pump', 'prices', 'stripes', 'phonebox', 'timetable', 'posters', 'hoop', 'plate'];
// Signs: what is written, the paint and the ground. Plain words for what a place is. The hotel and the cinema have invented names, made by tools/landmarks.mjs and `neon` in src/rooms.js.
const BLUE = '#1f4a86', RED = '#9c2b26', GREEN = '#28573c', PALE = '#e9e4d2', DARK = '#26221f', OCHRE = '#c79a3a', WHITE = '#f4f2ea';
export const WORDS = {
  bageri: ['BAGERI', PALE, '#6d3f28'], konditori: ['KONDITORI', DARK, '#e3cfa6'], skor: ['SKOR', WHITE, RED], tobak: ['TOBAK', '#f2d36a', '#23303f'], frisor: ['FRISÖR', DARK, PALE], blommor: ['BLOMMOR', WHITE, GREEN], foto: ['FOTO', '#f0c93c', '#2b2b2f'],
  radio: ['RADIO TV', WHITE, '#3b3f48'], cykel: ['CYKLAR', WHITE, '#2c5f7c'], ur: ['UR GULD', '#e2c066', '#1f2a3a'], klader: ['KLÄDER', DARK, '#dcd6c8'], farg: ['FÄRG', RED, '#ece3c8'], jarn: ['JÄRN', WHITE, '#46545c'], optik: ['OPTIK', WHITE, BLUE], leksaker: ['LEKSAKER', '#f4d24a', '#8d2f3c'],
  sport: ['SPORT', WHITE, '#2d5c4a'], zoo: ['ZOO', DARK, '#c9c08a'], pub: ['PUB', '#e6c878', '#2b3a2e'],
  godis: ['GODIS', '#f4e4c0', '#a23a5a'], tyger: ['TYGER', WHITE, '#6a4a66'], bocker: ['BÖCKER', PALE, '#3d4a35'], pizzeria: ['PIZZERIA', WHITE, '#2f6b45'], video: ['VIDEO', '#f2e35c', '#4b2f63'], musik: ['MUSIK', DARK, OCHRE], mobler: ['MÖBLER', WHITE, '#70452e'], restaurang: ['RESTAURANG', '#e8d49a', '#4c2424'], cafe: ['CAFÉ', DARK, '#e6d8b4'], bank: ['BANK', WHITE, '#2c4a66'], resor: ['RESOR', WHITE, '#2f7393'], apotek: ['APOTEK', WHITE, GREEN], tvatt: ['KEMTVÄTT', BLUE, '#e4e8e6'], antikt: ['ANTIKT', PALE, '#4d3c2c'],
  kiosk: ['KIOSK', RED, '#efe6c4'], livs: ['LIVS', WHITE, RED], livsmedel: ['LIVSMEDEL', WHITE, RED], lagpris: ['LÅGPRIS', '#f5dc4a', '#28457c'], kopcentrum: ['KÖPCENTRUM', WHITE, '#4a5a52'], gatukok: ['GATUKÖK', '#f3d65a', RED], lantbruk: ['LANTBRUK', WHITE, GREEN], bygg: ['BYGGVAROR', DARK, OCHRE], butik: ['BUTIK', WHITE, BLUE],
  bensin: ['BENSIN', WHITE, BLUE], skola: ['SKOLA', DARK, PALE], daghem: ['DAGHEM', '#2f4f7a', '#e8d9a0'], gymnasium: ['GYMNASIUM', DARK, PALE], folkhogskola: ['FOLKHÖGSKOLA', DARK, PALE], stadshus: ['STADSHUS', DARK, '#cfc9ba'], medborgarhuset: ['MEDBORGARHUSET', DARK, '#cfc9ba'], vardcentral: ['VÅRDCENTRAL', WHITE, '#2f6f8a'], lakarhus: ['LÄKARHUS', WHITE, '#2f6f8a'], brandstation: ['BRANDSTATION', WHITE, RED],
  badhus: ['BADHUS', WHITE, '#2a6c8c'], tennishall: ['TENNISHALL', WHITE, '#4d6a3c'], bio: ['BIO', '#f6e27a', '#7a1f2a'], hotell: ['HOTELL', '#f1dfa4', '#27324a'],
  bus: ['BUSS', WHITE, BLUE], parking: ['P', WHITE, BLUE], telefon: ['TELEFON', DARK, '#d9d6cb'], brev: ['BREV', DARK, '#dcae2c'], rea: ['REA', WHITE, '#b52a24'], oppet: ['ÖPPET', '#2c6b45', '#efece0'], lunch: ['LUNCH|55:-', '#f3efe2', '#2d3a33'], glass: ['GLASS', '#a02d4c', '#f2ead2'], uthyres: ['UTHYRES', DARK, '#e8e2cd'],
};
export const LOOKS = [...FIRST, ...THINGS, ...Object.keys(WORDS)];
const WIDE = { plain: 4, tile: 1.6, brick: 3.2, plaster: 4, concrete: 4, asphalt: 4, stone: 2.4, panel: 1.6, boards: 1.6, rooftile: 2, skylight: 1.6, frieze: 1.28, mesh: 0.8, stripes: 1.2, fieldstone: 2.8, turf: 3, seams: 2.4, thatch: 2.4 };
export const SPAN = LOOKS.map((name) => WIDE[name] ?? 1);
export const look = (name) => { const n = LOOKS.indexOf(name); if (n < 0) throw new Error(`no look called ${name}`); return n; };
// How many times wider than high a sign is.
const SHAPE = { parking: 1, bus: 1, brev: 2, bensin: 3, rea: 1.3, oppet: 1.5, uthyres: 1.5, lunch: 0.8, glass: 0.8, bio: 2.4, pub: 2.4, zoo: 2.4 };
export const aspect = (name) => SHAPE[name] ?? 4;
