// Reads the laser points of one area out of a point cloud file on a server
// (COPC: a LAZ file sorted into cubes), without fetching the rest of the file.
import { Copc } from 'copc';

export const POINT = 8;                                  // bytes for one point in what this returns
const FINE = 0.04;                                       // metres: the step of x and y

// `bounds` is [west, south, east, north] in the file's own grid. A point is x and
// y from the south-west corner in steps of 4 cm, the height in cm above `base`
// (all uint16), its class, and its number in the pulse + 16 times how many there were.
export async function readLaser(href, login, bounds, onProgress = () => {}) {
  const headers = login ? { Authorization: `Basic ${Buffer.from(login).toString('base64')}` } : {};
  const get = async (begin, end) => {
    const res = await fetch(href, { headers: { ...headers, Range: `bytes=${begin}-${end - 1}` } });
    if (res.status !== 206) throw new Error(`the server answered ${res.status}`);
    const got = new Uint8Array(await res.arrayBuffer());
    if (got.length !== end - begin) throw new Error(`asked for ${end - begin} bytes and got ${got.length}`);
    return got;
  };
  const [w, s, e, n] = bounds;
  if (Math.max(e - w, n - s) > 65535 * FINE) throw new Error('the area is too large for one point file');
  const copc = await Copc.create(get), [cx0, cy0, , cx1] = copc.info.cube, side = cx1 - cx0;
  const over = (key) => { const [d, x, y] = key.split('-').map(Number), size = side / 2 ** d, x0 = cx0 + x * size, y0 = cy0 + y * size; return x0 <= e && x0 + size >= w && y0 <= n && y0 + size >= s; };
  // The list of cubes comes in pages, and a page can point to further pages.
  const nodes = [], pages = [copc.info.rootHierarchyPage];
  while (pages.length) {
    const page = await Copc.loadHierarchyPage(get, pages.pop());
    for (const [key, node] of Object.entries(page.nodes)) if (node?.pointCount && over(key)) nodes.push(node);
    for (const [key, next] of Object.entries(page.pages)) if (next && over(key)) pages.push(next);
  }
  const base = Math.floor(copc.header.min[2]) - 1, chunks = [];
  let done = 0, points = 0, next = 0;
  const worker = async () => {
    while (next < nodes.length) {
      const node = nodes[next++];
      const view = await Copc.loadPointDataView(get, copc, node, { include: ['X', 'Y', 'Z', 'Classification', 'ReturnNumber', 'NumberOfReturns'] });
      const [X, Y, Z, C, R, N] = ['X', 'Y', 'Z', 'Classification', 'ReturnNumber', 'NumberOfReturns'].map((d) => view.getter(d));
      const out = Buffer.alloc(view.pointCount * POINT); let k = 0;
      for (let i = 0; i < view.pointCount; i++) {
        const x = X(i), y = Y(i);
        if (x < w || x >= e || y < s || y >= n) continue;
        out.writeUInt16LE(Math.floor((x - w) / FINE), k); out.writeUInt16LE(Math.floor((y - s) / FINE), k + 2);
        out.writeUInt16LE(Math.max(0, Math.min(65535, Math.round((Z(i) - base) * 100))), k + 4);
        out[k + 6] = C(i); out[k + 7] = Math.min(15, R(i)) + 16 * Math.min(15, N(i)); k += POINT;
      }
      if (k) chunks.push(out.subarray(0, k));
      points += k / POINT; onProgress(++done, nodes.length);
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  return { west: w, south: s, step: FINE, base, points, data: Buffer.concat(chunks) };
}
