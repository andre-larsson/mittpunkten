// The names of the wall materials and of what can be in one bay of a wall. The
// map build writes their numbers into the pack and src/walls.js draws them.

export const MATERIALS = ['plaster', 'brick', 'wood', 'concrete', 'sheet'];
export const REPEAT = [4, 2.56, 2.56, 3, 2.56];              // metres until a material starts again

// One bay of one storey. 'none' is a bare wall.
export const BAYS = ['none', 'casement', 'picture', 'tall', 'triple', 'balcony', 'ribbon', 'arch', 'high', 'door', 'stairdoor', 'stairwindow', 'shop', 'shopdoor', 'garage', 'gate', 'small', 'sheddoor', 'attic', 'glass', 'maindoor'];
export const VARIANTS = 4;                                   // of each: other curtains, or other colours for shops and doors

export const material = (name) => { const n = MATERIALS.indexOf(name); if (n < 0) throw new Error(`no material ${name}`); return n; };
export const bay = (name) => { const n = BAYS.indexOf(name); if (n < 0) throw new Error(`no bay ${name}`); return n; };
