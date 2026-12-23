// The height of the ground. Each tile has a square grid of heights, and between
// them the ground is flat triangles: the same ones for the picture, for the feet
// of the player, and for the map build that puts the houses on it.

// u and v go from 0 to 1 across the tile, east and south. n is the number of heights in a row.
export function heightIn(grid, n, u, v) {
  const x = Math.max(0, Math.min(n - 1, u * (n - 1))), z = Math.max(0, Math.min(n - 1, v * (n - 1)));
  const i = Math.min(n - 2, Math.floor(x)), k = Math.min(n - 2, Math.floor(z)), a = x - i, b = z - k;
  const p = grid[k * n + i], q = grid[k * n + i + 1], r = grid[(k + 1) * n + i], s = grid[(k + 1) * n + i + 1];
  return a + b < 1 ? p + (q - p) * a + (r - p) * b : s + (r - s) * (1 - a) + (q - s) * (1 - b);
}

// Corners and triangles of one tile, `size` metres wide and centred on 0, 0. Heights are in cm.
// A skirt hangs from the edges, because the neighbour can have a coarser grid.
export function groundMesh(grid, n, size, skirt = 1.5) {
  const pos = [], uv = [], col = [], idx = [], step = size / (n - 1), at = (i, k) => grid[k * n + i] / 100;
  for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) {
    const dx = (at(Math.min(n - 1, i + 1), k) - at(Math.max(0, i - 1), k)) / (step * (i && i < n - 1 ? 2 : 1)), dz = (at(i, Math.min(n - 1, k + 1)) - at(i, Math.max(0, k - 1))) / (step * (k && k < n - 1 ? 2 : 1));
    const light = (-dx * -0.45 + 0.8 - dz * 0.4) / Math.hypot(dx, 1, dz) / 0.8, shade = Math.max(0.55, Math.min(1.12, 0.35 + 0.65 * light));       // level ground keeps its colour
    pos.push(i * step - size / 2, at(i, k), k * step - size / 2); uv.push(i / (n - 1), 1 - k / (n - 1)); col.push(shade, shade, shade);
    if (i < n - 1 && k < n - 1) { const a = k * n + i; idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
  }
  const edge = [...Array(n).keys()], rims = [edge, edge.map((i) => i * n + n - 1), edge.map((i) => n * n - 1 - i), edge.map((i) => (n - 1 - i) * n)];
  for (const rim of rims) for (let j = 0; j < n - 1; j++) {
    const o = pos.length / 3;
    for (const [c, down] of [[rim[j], 0], [rim[j + 1], 0], [rim[j], skirt], [rim[j + 1], skirt]]) { pos.push(pos[c * 3], pos[c * 3 + 1] - down, pos[c * 3 + 2]); uv.push(uv[c * 2], uv[c * 2 + 1]); col.push(col[c * 3], col[c * 3 + 1], col[c * 3 + 2]); }
    idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
  }
  return { pos, uv, col, idx };
}
