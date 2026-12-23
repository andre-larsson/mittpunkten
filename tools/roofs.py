#!/usr/bin/env python3
"""Reads the roof of every building off the two aerial photos.

    python3 tools/roofs.py            (after tools/build-map.mjs and tools/ortho.py)

Out: data/years/1998-roofs.json       map id -> one of the roofs in tools/style.mjs

The 1998 photo is black and white, so it says how light a roof was and nothing
about its colour. The recent photo is in colour. If a roof is as light now as
it was then, compared with all other roofs, it is taken to be the same roof and
gets its colour of today. If not, the roof was changed since, and it gets a
grey, brown or light roof after how light it was in 1998.
"""
import glob, json, os, sys
from collections import Counter
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sheets as S
from looking import size_of

old = np.asarray(S.old).astype(np.float32)


def new_photo():
    """The recent photo at 1 m per pixel, in colour, on the same grid as the old one."""
    n = round(1 / S.NEW['metresPerPixel']); t = S.NEW['tile']
    out = np.zeros((S.OLD['height'], S.OLD['width'], 3), np.float32)
    for f in glob.glob(f"data/work/ortho-{S.NEW['year']}/[0-9]*_[0-9]*.jpg"):
        tx, ty = map(int, os.path.basename(f)[:-4].split('_')); a = Image.open(f).convert('RGB')
        w, h = a.width // n, a.height // n
        a = np.asarray(a.resize((w, h), Image.BOX), np.float32); z, x = ty * t // n, tx * t // n
        out[z:z + h, x:x + w] = a[:out.shape[0] - z, :out.shape[1] - x]
    return out


def lit(values, light):
    """The mean of the lighter half: a pitched roof has a bright side and a side in shadow."""
    order = np.argsort(light); return values[order[len(order) // 2:]].mean(axis=0)


def read(rings, new):
    """How light a roof was in 1998 and its colour now, or None if the photo does not cover it."""
    P = np.array(rings) - (S.OLD['west'], S.OLD['north']); x0, z0 = np.floor(P.min(0)).astype(int) - 1; w, h = np.ceil(P.max(0)).astype(int) + 2 - (x0, z0)
    if x0 < 0 or z0 < 0 or x0 + w >= S.OLD['width'] or z0 + h >= S.OLD['height']: return None
    m = Image.new('L', (int(w), int(h))); d = ImageDraw.Draw(m); q = [(p[0] - x0, p[1] - z0) for p in P]
    d.polygon(q, fill=1); whole = np.asarray(m, bool).copy()
    d.line(q + [q[0]], fill=0, width=3); inner = np.asarray(m, bool)            # not the walls and what is beside them
    m = inner if inner.sum() >= 12 else whole
    if m.sum() < 6: return None
    a, b = old[z0:z0 + h, x0:x0 + w][m], new[z0:z0 + h, x0:x0 + w][m]
    return float(lit(a, a)), lit(b, b.sum(1))


def kind(grey, colour, house, lost):
    """(roof, whether it was changed since). The limits come from the houses of Eslöv: of those with a
    red roof today 97% are lighter than 135 in the 1998 photo, and of all houses lighter than 195 there,
    two in three to four in five are red today. Dark roofs in 1998 are almost never red today."""
    red, light = colour[0] - (colour[1] + colour[2]) / 2, colour.mean()
    if lost: red, light = 0, 0                             # the photo of today shows something else there
    by_grey = 'tile' if grey >= 190 and house else 'light' if grey >= 165 else 'grey' if grey >= 135 else 'felt' if grey >= 105 else 'dark'
    if red > 12: return ('tile', False) if grey >= 135 else (by_grey, True)
    if red > -4 and not lost: return ('brown', False) if grey < 180 else ('tile', True) if house else ('light', False)
    if light > 125: return ('light', False) if grey >= 135 else (by_grey, True)
    return by_grey, not lost and by_grey in ('tile', 'light')


if __name__ == '__main__':
    new = new_photo(); layer = json.load(open('data/years/1998.json')); gone = set(layer['gone']['buildings'])
    seen = {}
    for t in S.things:
        if t['type'] == 'building' and t['id'] not in gone:
            ring = layer.get('shapes', {}).get(t['id'], {}).get('outer') or t['rings'][0]
            if (r := read(ring, new)) is not None: seen[t['id']] = r
    then = {f"added-{a['id']}": r for a in layer['added'] if (r := read(a['outer'], new)) is not None}
    seen.update(then); house = {f"added-{a['id']}": size_of(a['outer']) < 260 for a in layer['added']}
    house.update({t['id']: size_of(t['rings'][0]) < 260 for t in S.things if t['type'] == 'building'})
    roofs = {i: kind(g, c, house[i], i in then) for i, (g, c) in seen.items()}
    json.dump({'about': 'Roofs read off the aerial photos of 1998 and today by tools/roofs.py. "changed" is roofs that were lighter or darker '
                        'in 1998 than the roof of today would be: their colour is a guess from how light they were.',
               'roofs': {i: r for i, (r, _) in sorted(roofs.items())}, 'changed': sorted(i for i, (_, was) in roofs.items() if was)},
              open('data/years/1998-roofs.json', 'w'), indent=0)
    print(len(roofs), 'roofs:', dict(Counter(r for r, _ in roofs.values())), '|', sum(w for _, w in roofs.values()), 'changed since 1998')
