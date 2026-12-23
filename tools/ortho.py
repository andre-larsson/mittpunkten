#!/usr/bin/env python3
"""Lays Lantmäteriet's aerial photos into the game's coordinates.

    python3 tools/ortho.py

In:  data/raw/ortho/o02c*_c98.tif      four 5 km tiles in RT90 2.5 gon V, 1 m per pixel
     data/raw/recent/*.ppm + *.json    optional: a recent colour photo, from tools/get-recent.mjs
Out: data/work/ortho-1998.gray         one byte per metre over the whole play box, rows from north to south
     data/work/ortho-1998.json         its size and where its corner is
     data/work/ortho-1998/             the same picture as JPEG tiles for the review page
     data/work/ortho-2026.json, ortho-2026/    the same for the recent photo, at half a metre per pixel

Needs Pillow and numpy. The numbers for the origin and the box must match
tools/build-map.mjs, and the two projections must match tools/geo.mjs.
"""
import glob, json, math, os
import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
ORIGIN = (55.8377321, 13.3051287)
BOX = dict(south=55.815, west=13.265, north=55.862, east=13.345)
TILE = 512

# Metres per degree around the origin: the same local projection as geo.mjs.
A, F = 6378137.0, 1 / 298.257223563
E2 = F * (2 - F)
p0 = math.radians(ORIGIN[0]); w0 = math.sqrt(1 - E2 * math.sin(p0) ** 2)
EAST = (A / w0) * math.cos(p0) * math.pi / 180
NORTH = (A * (1 - E2) / w0 ** 3) * math.pi / 180


def grid(crs, lat, lon):
    """Latitude and longitude (arrays, degrees) to easting and northing in a Swedish map grid."""
    lon0, k0, north0, east0 = {'EPSG:3021': (15 + 48 / 60 + 22.624306 / 3600, 1.00000561024, -667.711, 1500064.274),      # RT90 2.5 gon V
                               'EPSG:3006': (15.0, 0.9996, 0.0, 500000.0)}['EPSG:3006' if crs == 'EPSG:5845' else crs]                                           # SWEREF 99 TM
    a, f = 6378137.0, 1 / 298.257222101
    e2 = f * (2 - f); n = f / (2 - f); ahat = a / (1 + n) * (1 + n * n / 4 + n ** 4 / 64)
    aa, bb, cc, dd = e2, (5 * e2 ** 2 - e2 ** 3) / 6, (104 * e2 ** 3 - 45 * e2 ** 4) / 120, 1237 * e2 ** 4 / 1260
    beta = [n / 2 - 2 * n * n / 3 + 5 * n ** 3 / 16 + 41 * n ** 4 / 180, 13 * n * n / 48 - 3 * n ** 3 / 5 + 557 * n ** 4 / 1440,
            61 * n ** 3 / 240 - 103 * n ** 4 / 140, 49561 * n ** 4 / 161280]
    p = np.radians(lat); s2 = np.sin(p) ** 2; dl = np.radians(lon - lon0)
    conformal = p - np.sin(p) * np.cos(p) * (aa + bb * s2 + cc * s2 ** 2 + dd * s2 ** 3)
    xi = np.arctan(np.tan(conformal) / np.cos(dl)); eta = np.arctanh(np.cos(conformal) * np.sin(dl))
    x, y = xi.copy(), eta.copy()
    for i, b in enumerate(beta):
        m = 2 * (i + 1)
        x += b * np.sin(m * xi) * np.cosh(m * eta); y += b * np.cos(m * xi) * np.sinh(m * eta)
    return k0 * ahat * y + east0, k0 * ahat * x + north0


def old_tiles():
    """The 1998 photo: grey GeoTIFFs in RT90, 1 m per pixel."""
    tiles = []
    for path in sorted(glob.glob('data/raw/ortho/*_c98.tif')):
        im = Image.open(path)
        tie, scale = im.tag_v2[33922], im.tag_v2[33550]
        assert scale[0] == scale[1], f'{path}: pixels are not square'
        tiles.append((tie[3], tie[4], scale[0], np.asarray(im)))
    return tiles, 'EPSG:3021'


def recent_tiles(folder='data/raw/recent'):
    """A recent photo: colour pictures with a small file each that says where they lie."""
    tiles, crs, flown = [], None, None
    for path in sorted(glob.glob(f'{folder}/*.json')):
        meta = json.load(open(path)); crs, flown = meta['crs'], meta
        tiles.append((meta['west'], meta['north'], meta['res'], np.asarray(Image.open(path[:-5] + '.ppm'))))
    return tiles, crs, flown


def mosaic(tiles):
    """All tiles in one array, with the grid position of its top left corner and its metres per pixel."""
    res = tiles[0][2]
    assert all(abs(t[2] - res) < 1e-6 for t in tiles), 'the tiles differ in detail'
    west, north = min(t[0] for t in tiles), max(t[1] for t in tiles)
    east, south = max(t[0] + t[3].shape[1] * res for t in tiles), min(t[1] - t[3].shape[0] * res for t in tiles)
    full = np.zeros((round((north - south) / res), round((east - west) / res)) + tiles[0][3].shape[2:], np.uint8)
    for e, n, _, pixels in tiles:
        r, c = round((north - n) / res), round((e - west) / res)
        full[r:r + pixels.shape[0], c:c + pixels.shape[1]] = pixels
    return full, west, north, res


def lay_out(year, tiles, crs, step, credit, flown=None):
    """Resamples a photo into the game's coordinates, `step` metres per pixel, and cuts it into tiles."""
    full, west0, north0, res = mosaic(tiles)
    full = full.astype(np.float32)
    x0, x1 = (BOX['west'] - ORIGIN[1]) * EAST, (BOX['east'] - ORIGIN[1]) * EAST
    z0, z1 = -(BOX['north'] - ORIGIN[0]) * NORTH, -(BOX['south'] - ORIGIN[0]) * NORTH
    width, height = math.ceil((x1 - x0) / step), math.ceil((z1 - z0) / step)
    out = np.zeros((height, width) + full.shape[2:], np.uint8)
    xs = x0 + (np.arange(width) + 0.5) * step
    for top in range(0, height, 256):                      # in bands, to keep the memory small
        zs = z0 + (np.arange(top, min(top + 256, height)) + 0.5) * step
        x, z = np.meshgrid(xs, zs)
        e, n = grid(crs, ORIGIN[0] - z / NORTH, ORIGIN[1] + x / EAST)
        col, row = (e - west0) / res - 0.5, (north0 - n) / res - 0.5       # pixel centres
        c0, r0 = np.floor(col).astype(int), np.floor(row).astype(int)
        fc, fr = col - c0, row - r0
        ok = (c0 >= 0) & (r0 >= 0) & (c0 < full.shape[1] - 1) & (r0 < full.shape[0] - 1)
        c0, r0 = np.clip(c0, 0, full.shape[1] - 2), np.clip(r0, 0, full.shape[0] - 2)
        if full.ndim == 3:
            fc, fr, ok = fc[..., None], fr[..., None], ok[..., None]
        v = full[r0, c0] * (1 - fc) * (1 - fr) + full[r0, c0 + 1] * fc * (1 - fr) + full[r0 + 1, c0] * (1 - fc) * fr + full[r0 + 1, c0 + 1] * fc * fr
        out[top:top + len(zs)] = np.where(ok, np.round(v), 0).astype(np.uint8)

    folder = f'data/work/ortho-{year}'
    os.makedirs(folder, exist_ok=True)
    for old in glob.glob(f'{folder}/*.jpg'):
        os.remove(old)
    # The guess reads this one: grey, 1 m per pixel, the same grid for every year.
    n = round(1 / step)
    gw, gh = math.ceil((x1 - x0) / 1), math.ceil((z1 - z0) / 1)
    grey = out if out.ndim == 2 else (out[..., :3] @ np.array([0.299, 0.587, 0.114], np.float32))
    grey = np.pad(grey, ((0, gh * n - height), (0, gw * n - width)), mode='edge').reshape(gh, n, gw, n).mean(axis=(1, 3))
    np.round(grey).astype(np.uint8).tofile(f'data/work/ortho-{year}.gray')
    info = dict(year=year, flown=flown, width=width, height=height, west=x0, north=z0, metresPerPixel=step, tile=TILE, overview=round(4 / step), credit=credit)
    json.dump(info, open(f'data/work/ortho-{year}.json', 'w'), indent=1)
    picture = Image.fromarray(out)
    for ty in range(0, height, TILE):
        for tx in range(0, width, TILE):
            picture.crop((tx, ty, min(tx + TILE, width), min(ty + TILE, height))).save(f'{folder}/{tx // TILE}_{ty // TILE}.jpg', quality=82)
    picture.resize((width // info['overview'], height // info['overview']), Image.LANCZOS).save(f'{folder}/overview.jpg', quality=85)
    missing = np.count_nonzero(out.reshape(height, width, -1).max(axis=2) == 0) / (width * height) * 100
    print(f'{year}: {width} x {height} pixels at {step} m, {missing:.1f}% without photo, {len(os.listdir(folder))} pictures in {folder}/')


def main():
    tiles, crs = old_tiles()
    if not tiles:
        raise SystemExit('No photo tiles in data/raw/ortho/. Run tools/get-ortho.sh first.')
    lay_out(1998, tiles, crs, 1, 'Aerial photo 1998 © Lantmäteriet, CC BY 4.0')
    tiles, crs, meta = recent_tiles()
    if tiles:                                              # optional: from tools/get-recent.mjs
        lay_out(meta['year'], tiles, crs, 0.5, f'Aerial photo {meta["year"]} © Lantmäteriet, CC BY 4.0', meta['flown'])


if __name__ == '__main__':
    main()
