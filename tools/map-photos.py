#!/usr/bin/env python3
"""Makes the aerial photos that the game can show on its map and on the ground.

In:   data/work/ortho-<year>*         laid out by tools/ortho.py and tools/closer.py
      data/raw/old/<year>-*           the old photos of the whole town, from tools/get-old.mjs
Out:  public/map/photo-<year>.jpg     north up, in the game's metres
      public/map/photos.json          where each one lies

The photos are © Lantmäteriet, CC BY 4.0. These files are in git, because the photos
they come from are not. Without them the game simply has no photo buttons.
"""
import glob, json, os
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
from cover import pairs
from detail import Town
Image.MAX_IMAGE_PIXELS = None

def whole(year, m):
    """The whole town, at 1 m per pixel."""
    w, h, s = m['width'], m['height'], m['metresPerPixel']; parts = glob.glob(f'data/work/ortho-{year}/[0-9]*_[0-9]*.jpg')
    if s >= 1 and os.path.exists(f'data/work/ortho-{year}.gray'): im = Image.fromarray(np.fromfile(f'data/work/ortho-{year}.gray', np.uint8).reshape(h, w))
    else:
        k = round(1 / s); im = Image.new('RGB', (w // k, h // k))
        def put(p):
            i, j = map(int, os.path.basename(p)[:-4].split('_')); t = Image.open(p).convert('RGB'); return t.resize((max(1, t.width // k), max(1, t.height // k)), Image.BOX), (i * m['tile'] // k, j * m['tile'] // k)
        with ThreadPoolExecutor(4) as pool:
            for t, at in pool.map(put, parts): im.paste(t, at)
    return im, m['west'], m['north'], w * s, h * s

def part(year, m):
    """The largest piece, at half a metre per pixel."""
    p = max(m['parts'], key=lambda q: q['size'][0]); im = Image.open(f"data/work/ortho-{year}/{p['name']}.jpg"); im = im.resize((p['size'][0] * 2, p['size'][1] * 2), Image.LANCZOS)
    return im, p['west'], p['north'], *p['size']

def old(year):
    """The whole town in an old photo, at 1 m per pixel."""
    t = Town(); return Image.fromarray(pairs(t.photo(year)).round().astype(np.uint8)), t.x0, t.z0, t.w * t.step, t.h * t.step

def main():
    os.makedirs('public/map', exist_ok=True); out = []
    for f in sorted(glob.glob('data/work/ortho-[12]???.json')):
        m = json.load(open(f)); year = m['year']
        if 'parts' in m and max(q['size'][0] for q in m['parts']) < 1000: continue                # only a corner of the town
        im, west, north, wide, high = old(year) if glob.glob(f'data/raw/old/{year}-*.json') else part(year, m) if 'parts' in m else whole(year, m); name = f'photo-{year}.jpg'; im.save(f'public/map/{name}', quality=80, progressive=False)
        out.append(dict(year=year, file=name, west=round(west, 2), north=round(north, 2), wide=wide, high=high, credit=m['credit'])); print(f"{year}  {im.width} x {im.height}  {os.path.getsize('public/map/' + name) / 1e6:.1f} MB")
    json.dump(out, open('public/map/photos.json', 'w'), ensure_ascii=False)

if __name__ == '__main__': main()
