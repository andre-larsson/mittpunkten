// The names of the wall materials and of what can be in one bay of a wall. The
// map build writes their numbers into the pack and src/walls.js draws them.

export const MATERIALS = ['plaster', 'brick', 'wood', 'concrete', 'sheet', 'timber'];
export const REPEAT = [4, 2.56, 2.56, 3, 2.56, 2.56];              // metres until a material starts again

// One bay of one storey. 'none' is a bare wall.
export const BAYS = ['none', 'casement', 'picture', 'tall', 'triple', 'balcony', 'ribbon', 'arch', 'high', 'door', 'stairdoor', 'stairwindow', 'shop', 'shopdoor', 'garage', 'gate', 'small', 'sheddoor', 'attic', 'glass', 'maindoor', 'single', 'twin', 'transom', 'panes'];
export const VARIANTS = 4;                                   // of each: other curtains, or other colours for shops and doors

export const material = (name) => { const n = MATERIALS.indexOf(name); if (n < 0) throw new Error(`no material ${name}`); return n; };
export const bay = (name) => { const n = BAYS.indexOf(name); if (n < 0) throw new Error(`no bay ${name}`); return n; };
// How many of the windows of each kind are lit on a late evening.
const LIT = { casement: 0.3, picture: 0.34, tall: 0.3, single: 0.3, twin: 0.3, transom: 0.3, panes: 0.3, triple: 0.26, balcony: 0.34, attic: 0.2, small: 0.05, door: 0.2, maindoor: 0.4, stairdoor: 0.85, stairwindow: 0.85, shop: 0.45, shopdoor: 0.45, ribbon: 0.05, high: 0.03 };
export const EVENING = BAYS.map((name) => LIT[name] ?? 0);

// ---------------------------------------------------------------- what a front is trimmed with
//
// Four bytes for every wall, see "The pack" in README.md. The colours are what the plan of 1984 calls the window
// frames, and what the bricks and mouldings of old houses in the town have in photos.
export const FRAMES = { white: [186, 184, 176], brown: [84, 60, 46], lightBrown: [128, 98, 70], natural: [116, 88, 60], green: [66, 92, 74], lightGreen: [128, 146, 122], blueGrey: [112, 126, 136], blue: [74, 96, 124], greyBlack: [56, 58, 60], black: [38, 38, 40], lightGrey: [158, 158, 153], yellow: [176, 152, 98], redBrown: [104, 56, 44], cream: [186, 176, 148] };
export const ACCENTS = { own: [0, 0, 0], darkBrick: [70, 54, 50], redBrick: [142, 92, 76], yellowBrick: [172, 152, 114], white: [190, 188, 180], cream: [188, 178, 152], grey: [142, 140, 134], redBrown: [92, 56, 48], sandstone: [160, 146, 120], terracotta: [164, 118, 100] };      // own: the wall itself, a shade darker
export const PLINTHS = { grey: [107, 105, 99], granite: [122, 114, 108], dark: [72, 70, 70], brown: [112, 92, 82], pale: [140, 137, 128], tar: [46, 44, 44] };
export const HEADS = ['none', 'arch', 'surround', 'lintel', 'hood', 'toothed'];      // what is around a window: a flat arch of brick, a frame of plaster, upright bricks, a frame with a ledge on top, an arch and jambs of another brick
export const EAVES = ['line', 'corbel', 'moulded', 'boards', 'frieze'];              // what is under the roof
const of = (list, name, what) => { const n = (Array.isArray(list) ? list : Object.keys(list)).indexOf(name); if (n < 0) throw new Error(`no ${what} ${name}`); return n; };
// `band`: 0 none, 1 a course over the ground floor, 2 one at every floor, 3 thin ones at the windows as well. `left` is how much wall there is over the top storey, in metres.
export const trimBytes = ({ frame = 'white', accent = 'own', head = 'none', band = 0, eaves = 'line', base = 'grey', cellar, pipe, piers }, left = 0) => [
  of(FRAMES, frame, 'frame') + 16 * of(ACCENTS, accent, 'accent'), of(HEADS, head, 'head') + 8 * band + 32 * of(EAVES, eaves, 'eaves'),
  of(PLINTHS, base, 'plinth') + (cellar ? 8 : 0) + (pipe ? 16 : 0) + (piers ? 32 : 0), Math.max(0, Math.min(255, Math.round(left / 0.02)))];

// Windows keep their size, however wide the bay is: where each picture has its window, in pixels of 64, and the narrowest bay in metres that it fits into.
export const WINDOWS = { casement: [18, 14, 46, 44], picture: [8, 16, 56, 44], tall: [19, 8, 45, 46], single: [19, 8, 45, 46], twin: [17, 10, 47, 46], transom: [19, 8, 45, 46], panes: [17, 10, 47, 46], triple: [10, 14, 54, 43], small: [23, 18, 41, 34], attic: [21, 16, 43, 44] };
export const NATURAL = 2.8;
export const FITS = BAYS.map((name) => (WINDOWS[name] ? (WINDOWS[name][2] - WINDOWS[name][0] + 10) / 64 * NATURAL : name === 'door' ? 1.5 : name === 'sheddoor' ? 1.3 : 0));      // 0: the picture fills its bay
