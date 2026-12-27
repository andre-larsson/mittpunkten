#!/usr/bin/env python3
"""Reads what tools/get-detail.mjs fetched, in the game's coordinates.

Used by the measuring scripts. x is metres east of the station, z metres SOUTH.
Everything here is on one raster: `Area.step` metres per cell, row 0 is north.
"""
import glob, json, os, sqlite3, struct, zipfile, tempfile
import numpy as np
from PIL import Image, ImageDraw
import ortho as O

Image.MAX_IMAGE_PIXELS = None                                # the old photos are large

POINT = np.dtype([('x', '<u2'), ('y', '<u2'), ('h', '<u2'), ('cls', 'u1'), ('ret', 'u1')])


class Area:
    def __init__(self, name='i10_to_r19', step=0.5):
        self.dir, self.photos, self.name, self.step = f'data/raw/detail/{name}/', f'data/raw/closer/{name}/', name, step
        m = json.load(open(glob.glob(self.dir + 'ground-*.json')[0])); self.x0, self.z0, x1, z1 = m['box']
        self.w, self.h = round((x1 - self.x0) / step), round((z1 - self.z0) / step)
        self.turn(x1, z1)

    def turn(self, x1, z1):
        # The Swedish grid to local metres. Over a few km it is a flat, slightly turned copy, so three points settle it.
        q = np.array([[self.x0, self.z0], [x1, self.z0], [self.x0, z1], [x1, z1]], float)
        e, n = O.grid('EPSG:3006', O.ORIGIN[0] - q[:, 1] / O.NORTH, O.ORIGIN[1] + q[:, 0] / O.EAST)
        self.e0, self.n0 = e.mean(), n.mean()
        self.to_local = np.linalg.lstsq(np.c_[e - self.e0, n - self.n0, np.ones(4)], q, rcond=None)[0]

    def local(self, e, n):
        return (np.c_[np.asarray(e) - self.e0, np.asarray(n) - self.n0, np.ones(len(e))] @ self.to_local).T

    def cells(self):
        return np.meshgrid(self.x0 + (np.arange(self.w) + .5) * self.step, self.z0 + (np.arange(self.h) + .5) * self.step)

    def lay(self, metas, load, rows=1000):
        """Files in a Swedish grid, laid onto the raster (nearest cell, or between cells for heights), some rows at a time to spare the memory."""
        files = [(m, load(path, m)) for path in metas for m in [json.load(open(path))]]; out = None; x = self.x0 + (np.arange(self.w) + .5) * self.step
        for top in range(0, self.h, rows):
            x_, z_ = np.meshgrid(x, self.z0 + (np.arange(top, min(self.h, top + rows)) + .5) * self.step); grids = {}
            for m, pic in files:
                if m['crs'] not in grids: grids[m['crs']] = O.grid(m['crs'], O.ORIGIN[0] - z_ / O.NORTH, O.ORIGIN[1] + x_ / O.EAST)
                e, n = grids[m['crs']]; c, r = np.floor((e - m['west']) / m['res']).astype(int), np.floor((m['north'] - n) / m['res']).astype(int)
                ok = (c >= 0) & (r >= 0) & (c < pic.shape[1]) & (r < pic.shape[0])
                if out is None: out = np.zeros((self.h, self.w) + pic.shape[2:], pic.dtype)
                out[top:top + rows][ok] = pic[r[ok], c[ok]]
        return out

    def ground(self):
        return self.lay(sorted(glob.glob(self.dir + 'ground-*.json')), lambda p, m: np.fromfile(p[:-5] + '.f32', '<f4').reshape(m['height'], m['width']))

    def infrared(self):
        """2007: near infrared, red, green."""
        return self.lay(sorted(glob.glob(self.dir + 'infrared-*.json')), lambda p, m: np.asarray(Image.open(p[:-5] + '.ppm')))

    def photo(self, year):
        return self.lay(sorted(glob.glob(f'{self.photos}{year}-*.json')), lambda p, m: np.asarray(Image.open(p[:-5] + '.ppm')))

    def town(self, year):
        """The photo of the whole town, grey."""
        i = json.load(open(f'data/work/ortho-{year}.json')); g = np.fromfile(f'data/work/ortho-{year}.gray', np.uint8).reshape(i['height'], i['width'])
        x, z = self.cells(); s = i['metresPerPixel']
        return g[np.clip(((z - i['north']) / s).astype(int), 0, g.shape[0] - 1), np.clip(((x - i['west']) / s).astype(int), 0, g.shape[1] - 1)]

    def laser(self, flight, ground):
        """Points of one flight ('18' or '25'): x, z, height above ground, class, last return or not."""
        out = []
        for path in sorted(glob.glob(f'{self.dir}laser-{flight}a*.json')):
            m = json.load(open(path)); p = np.fromfile(path[:-5] + '.pts', POINT); p = p[p['cls'] != 7]; p = p[p['cls'] != 18]
            x, z = self.local(m['west'] + (p['x'] + .5) * m['step'], m['south'] + (p['y'] + .5) * m['step'])
            c, r = ((x - self.x0) / self.step).astype(int), ((z - self.z0) / self.step).astype(int)
            ok = (x >= self.x0) & (z >= self.z0) & (c < self.w) & (r < self.h)
            x, z, c, r, p = x[ok], z[ok], c[ok], r[ok], p[ok]
            out.append(np.c_[x, z, p['h'] / 100 + m['base'] - ground[r, c], p['cls'], (p['ret'] & 15) == (p['ret'] >> 4)].astype(np.float32))
        return np.concatenate(out)

    def cell(self, x, z):
        """Row and column of points."""
        return np.clip(((z - self.z0) / self.step).astype(int), 0, self.h - 1), np.clip(((x - self.x0) / self.step).astype(int), 0, self.w - 1)

    def register(self, what, table):
        """Rows of a register: (attributes, [ring, ...]) with rings in local metres."""
        z = zipfile.ZipFile(f'{self.dir}{what}.zip'); name = [n for n in z.namelist() if n.endswith('.gpkg')][0]
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, 'x.gpkg'); open(path, 'wb').write(z.read(name))
            db = sqlite3.connect(path); db.row_factory = sqlite3.Row
            geo = db.execute('select column_name from gpkg_geometry_columns where table_name=?', (table,)).fetchone()[0]
            for row in db.execute(f'select * from "{table}"'):
                rings = [self.local(*np.array(r).T).T for r in polygons(row[geo])]
                if any(r[:, 0].max() > self.x0 and r[:, 0].min() < self.x0 + self.w * self.step and r[:, 1].max() > self.z0 and r[:, 1].min() < self.z0 + self.h * self.step for r in rings):
                    yield {k: row[k] for k in row.keys() if k != geo}, rings
            db.close()

    def mask(self, rings, grow=0):
        """The cells inside a polygon (first ring minus the others), as (row slice, column slice, bool array)."""
        a = np.concatenate([np.asarray(r, float) for r in rings]); s = self.step
        c0, r0 = max(0, int((a[:, 0].min() - self.x0) / s) - 2), max(0, int((a[:, 1].min() - self.z0) / s) - 2)
        c1, r1 = min(self.w, int((a[:, 0].max() - self.x0) / s) + 3), min(self.h, int((a[:, 1].max() - self.z0) / s) + 3)
        if c1 <= c0 or r1 <= r0: return None
        im = Image.new('L', (c1 - c0, r1 - r0)); d = ImageDraw.Draw(im)
        for i, r in enumerate(rings): d.polygon([((x - self.x0) / s - c0 - .5, (z - self.z0) / s - r0 - .5) for x, z in r], fill=0 if i else 1)
        return slice(r0, r1), slice(c0, c1), np.array(im, bool)


    def paint(self, shapes):
        """The cells inside any of the shapes. A shape is a list of rings: the outline first, then the holes."""
        out = np.zeros((self.h, self.w), bool)
        for rings in shapes:
            k = self.mask([np.array(r, float) for r in rings])
            if k: out[k[0], k[1]] |= k[2]
        return out

    def lines(self, ways):
        """The cells under streets, paths or tracks: { line, width }."""
        im = Image.new('L', (self.w, self.h)); d = ImageDraw.Draw(im)
        for w in ways: d.line([((x - self.x0) / self.step, (z - self.z0) / self.step) for x, z in w['line']], fill=1, width=max(1, round(w['width'] * 0.8 / self.step)))
        return np.array(im) > 0


def polygons(blob):
    """The rings of a GeoPackage polygon or multipolygon."""
    flags = blob[3]; at = 8 + {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}[(flags >> 1) & 7]; out = []

    def read(at):
        e = '<' if blob[at] else '>'; kind = struct.unpack_from(e + 'I', blob, at + 1)[0]; dims = 2 + (kind // 1000 in (1, 2)) + 2 * (kind // 1000 == 3); at += 5
        n = struct.unpack_from(e + 'I', blob, at)[0]; at += 4
        for _ in range(n):
            if kind % 1000 == 6: at = read(at); continue
            k = struct.unpack_from(e + 'I', blob, at)[0]; at += 4
            out.append(np.frombuffer(blob, e + 'f8', k * dims, at).reshape(k, dims)[:, :2]); at += k * dims * 8
        return at
    read(at); return out


class Town(Area):
    """The whole town, for the old photos that tools/get-old.mjs fetched. Nothing was measured outside the centre, so there is no ground and no laser."""
    def __init__(self, step=0.5, box=(-2560, -2760, 2560, 2600)):
        self.dir, self.photos, self.name, self.step = 'data/raw/detail/i10_to_r19/', 'data/raw/old/', 'town', step
        self.x0, self.z0, x1, z1 = box; self.w, self.h = round((x1 - self.x0) / step), round((z1 - self.z0) / step); self.turn(x1, z1)

    def photo(self, year):
        kept = f'data/work/town-{year}-{self.step}.npy'
        if not os.path.exists(kept): np.save(kept, self.lay(sorted(glob.glob(f'{self.photos}{year}-*.json')), lambda p, m: np.asarray(Image.open(p[:-5] + '.pgm'))))
        return np.load(kept)


class Ortho(Area):
    """The whole town in the photos of 1998 and 2026, as tools/ortho.py laid them out. One metre to a cell."""
    def __init__(self):
        m = json.load(open('data/work/ortho-1998.json')); self.name, self.step, self.x0, self.z0, self.w, self.h = 'town', 1.0, m['west'], m['north'], m['width'], m['height']

    def photo(self, year):
        """1998 in grey, one value to a cell. 2026 in colour, two by two."""
        if year == 1998: return np.fromfile('data/work/ortho-1998.gray', np.uint8).reshape(self.h, self.w)
        out = np.zeros((self.h * 2, self.w * 2, 3), np.uint8); size = json.load(open(f'data/work/ortho-{year}.json'))['tile']
        for p in glob.glob(f'data/work/ortho-{year}/[0-9]*_[0-9]*.jpg'):
            i, j = (int(n) * size for n in os.path.basename(p)[:-4].split('_')); room = out[j:j + size, i:i + size]; t = np.asarray(Image.open(p).convert('RGB')); room[:t.shape[0], :t.shape[1]] = t[:room.shape[0], :room.shape[1]]
        return out
