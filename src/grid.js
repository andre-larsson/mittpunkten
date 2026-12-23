// The town grid: a way to name a spot that is the same in the game, on the
// review page and in a conversation. Squares of 200 m have a letter from west
// to east and a number from north to south: N15. Each is split into 10 x 10
// squares of 20 m, first digit to the east, second to the south: N15-37.
// The station is at the north-west corner of N15.
//
// tools/review/index.html holds a copy of the part between the marks, because it
// is served as one file. tools/check.mjs fails if the two differ.

// <grid>
const GRID = { west: -2600, north: -2800, size: 200, fine: 20, cols: 26, rows: 27 };
// The square of a point in metres from the station, or '' outside the grid.
function gridRef(x, z) {
  const e = x - GRID.west, s = z - GRID.north, col = Math.floor(e / GRID.size), row = Math.floor(s / GRID.size);
  if (!(col >= 0 && row >= 0 && col < GRID.cols && row < GRID.rows)) return '';
  return `${String.fromCharCode(65 + col)}${row + 1}-${Math.floor(e % GRID.size / GRID.fine)}${Math.floor(s % GRID.size / GRID.fine)}`;
}
// What "N15", "N15-37" or "N15-37 to N15-59" covers: [west, north, east, south] in metres, or null.
function gridBox(text) {
  const one = '([a-z])\\s?([1-9]\\d?)(?:-(\\d)(\\d))?', m = new RegExp(`^\\s*${one}(?:\\s*(?:to|\\s)\\s*${one})?\\s*$`, 'i').exec(text);
  if (!m) return null;
  const square = (letter, row, e, s) => {
    if (row > GRID.rows) return null;
    const x = GRID.west + (letter.toUpperCase().charCodeAt(0) - 65) * GRID.size + (e ? e * GRID.fine : 0), z = GRID.north + (row - 1) * GRID.size + (s ? s * GRID.fine : 0), size = e ? GRID.fine : GRID.size;
    return [x, z, x + size, z + size];
  };
  const a = square(...m.slice(1, 5)), b = m[5] ? square(...m.slice(5, 9)) : a;
  return a && b && [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
}
// </grid>

export { GRID, gridRef, gridBox };
