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
