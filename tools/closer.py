#!/usr/bin/env python3
"""Lays the areas that tools/closer.mjs fetched into the game's coordinates.

    python3 tools/closer.py

In:  data/raw/closer/<area>/<year>-<file>.ppm + .json
Out: data/work/ortho-<year>/<area>.jpg and data/work/ortho-<year>.json, which the
     review page shows on top of the 1998 photo, at a quarter of a metre per pixel.
It writes no .gray files, so the guess and the sheets do not see these years.
"""
import glob, json, os
import numpy as np
from PIL import Image
import ortho as O

STEP = 0.25


def lay_out(metas):
    """One area of one year, from one or more files."""
    x0, z0, x1, z1 = metas[0][1]['box']; w, h = round((x1 - x0) / STEP), round((z1 - z0) / STEP)
    x, z = np.meshgrid(x0 + (np.arange(w) + 0.5) * STEP, z0 + (np.arange(h) + 0.5) * STEP)
    out = np.zeros((h, w, 3), np.uint8)
    for path, m in metas:
        pic = np.asarray(Image.open(path)).astype(np.float32)
        e, n = O.grid(m['crs'], O.ORIGIN[0] - z / O.NORTH, O.ORIGIN[1] + x / O.EAST)
        col, row = (e - m['west']) / m['res'] - 0.5, (m['north'] - n) / m['res'] - 0.5
        c, r = np.floor(col).astype(int), np.floor(row).astype(int); fc, fr = (col - c)[..., None], (row - r)[..., None]
        ok = (c >= 0) & (r >= 0) & (c < pic.shape[1] - 1) & (r < pic.shape[0] - 1)
        c, r = np.clip(c, 0, pic.shape[1] - 2), np.clip(r, 0, pic.shape[0] - 2)
        v = pic[r, c] * (1 - fc) * (1 - fr) + pic[r, c + 1] * fc * (1 - fr) + pic[r + 1, c] * (1 - fc) * fr + pic[r + 1, c + 1] * fc * fr
        out[ok] = np.round(v[ok]).astype(np.uint8)
    return out


def main():
    found = {}
    for path in sorted(glob.glob('data/raw/closer/*/*.json')):
        m = json.load(open(path)); found.setdefault((m['year'], m['name']), []).append((path[:-5] + '.ppm', m))
    parts = {}
    for (year, name), metas in sorted(found.items()):
        if os.path.exists(f'data/work/ortho-{year}.gray'):
            print(f'{year}: there is a photo of the whole town already, left alone'); continue
        os.makedirs(f'data/work/ortho-{year}', exist_ok=True)
        pic = lay_out(metas); Image.fromarray(pic).save(f'data/work/ortho-{year}/{name}.jpg', quality=90)
        x0, z0, x1, z1 = metas[0][1]['box']
        parts.setdefault(year, []).append(dict(name=name, area=metas[0][1]['area'], west=x0, north=z0, size=[x1 - x0, z1 - z0]))
        print(f'{year} {metas[0][1]["area"]}: {pic.shape[1]} x {pic.shape[0]} pixels, {(pic.max(axis=2) == 0).mean() * 100:.1f}% without photo')
    for year, p in parts.items():
        json.dump(dict(year=year, metresPerPixel=STEP, credit=f'Aerial photo {year} © Lantmäteriet, CC BY 4.0', parts=p), open(f'data/work/ortho-{year}.json', 'w'), indent=1)


if __name__ == '__main__':
    main()
