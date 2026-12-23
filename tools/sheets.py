#!/usr/bin/env python3
"""Cuts the map into numbered picture sheets, for looking through all of it.

    python3 tools/sheets.py           (after tools/build-map.mjs and tools/ortho.py)

In:  data/work/features.json, the 1998 photo and the recent photo
Out: data/work/sheets/<id>.jpg        four views of one square:
                                        top     1998 | today, bare
                                        bottom  1998 | today, with numbered outlines of today's map
                                                (grey: numbered on another sheet)
     data/work/sheets/index.json      which number is which thing on each sheet

The sheets do not show what the guess or a person has said about a thing, so
whoever looks at them judges the photo and nothing else.
"""
import glob, json, math, os, sys
from multiprocessing import Pool
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageOps

OLD = json.load(open('data/work/ortho-1998.json'))
newest = sorted(f for f in glob.glob('data/work/ortho-*.json') if '1998' not in f)[-1]
NEW = json.load(open(newest))
feats = json.load(open('data/work/features.json'))
old = np.memmap('data/work/ortho-1998.gray', np.uint8, 'r', shape=(OLD['height'], OLD['width']))
OUT = 'data/work/sheets'
PANEL, GAP, MARGIN = 780, 8, 12          # pixels, pixels, metres shown around the square
FENCES = ('hedge', 'fence', 'wall', 'retaining_wall')
GROUND = ('parking', 'playground', 'pitch')          # areas worth judging; lawns and fields are not
FONT = ImageFont.load_default(size=13)
SMALL = ImageFont.load_default(size=11)
COLOUR = {'building': (255, 225, 0), 'way': (0, 225, 255), 'fence': (255, 120, 255), 'area': (120, 255, 120)}


def photo_old(x, z, side):
    """The 1998 photo from (x, z), `side` metres across, with its contrast stretched."""
    x0, z0, n = round(x - OLD['west']), round(z - OLD['north']), round(side)
    out = np.zeros((n, n), np.uint8)
    xs, zs, xe, ze = max(0, x0), max(0, z0), min(OLD['width'], x0 + n), min(OLD['height'], z0 + n)
    if xe > xs and ze > zs:
        out[zs - z0:ze - z0, xs - x0:xe - x0] = old[zs:ze, xs:xe]
    return ImageOps.autocontrast(Image.fromarray(out), cutoff=0.5).convert('RGB').resize((PANEL, PANEL), Image.BICUBIC)


def photo_new(x, z, side):
    s, t = NEW['metresPerPixel'], NEW['tile']
    x0, z0, n = round((x - NEW['west']) / s), round((z - NEW['north']) / s), round(side / s)
    out = Image.new('RGB', (n, n))
    for ty in range(z0 // t, (z0 + n) // t + 1):
        for tx in range(x0 // t, (x0 + n) // t + 1):
            name = f"data/work/ortho-{NEW['year']}/{tx}_{ty}.jpg"
            if os.path.exists(name):
                out.paste(Image.open(name), (tx * t - x0, ty * t - z0))
    return out.resize((PANEL, PANEL), Image.LANCZOS)


# ---------------------------------------------------------------- what lies where
things = []
for b in feats['buildings']:
    things.append(dict(id=b['id'], type='building', kind=b['kind'], rings=[b['outer']], at=[tuple(np.mean(b['outer'], axis=0))]))
for w in feats['ways']:
    if w['kind'] == 'rail':
        continue
    line = np.array(w['line'], float); pts = []
    for a, b in zip(line[:-1], line[1:]):
        n = max(1, int(np.hypot(*(b - a)) // 4))
        pts += [tuple(a + (b - a) * i / n) for i in range(n)]
    pts.append(tuple(line[-1]))
    things.append(dict(id=w['id'], type='fence' if w['kind'] in FENCES else 'way', kind=w['kind'], line=w['line'], at=pts))
for a in feats['areas']:
    if a['kind'] in GROUND:
        things.append(dict(id=a['id'], type='area', kind=a['kind'], rings=a['outers'], at=[tuple(np.mean(a['outers'][0], axis=0))]))


def inside(thing, x, z, size):
    """The points of a thing that lie in a square. A line must run at least 12 m
    in it, or have most of itself there, to be judged on that sheet."""
    pts = [p for p in thing['at'] if x <= p[0] < x + size and z <= p[1] < z + size]
    if thing['type'] in ('way', 'fence') and len(pts) < min(4, math.ceil(len(thing['at']) / 2)):
        return []
    return pts


sheets = []


def split(x, z, size, group):
    here = [(t, p) for t in group if (p := inside(t, x, z, size))]
    if not here:
        return
    houses = sum(t['type'] == 'building' for t, _ in here)
    if (size > 140 and houses > 4) or (size > 70 and len(here) > 36):
        for i in (0, 1):
            for k in (0, 1):
                split(x + i * size / 2, z + k * size / 2, size / 2, [t for t, _ in here])
        return
    sheets.append((x, z, size, here))


SIZE = 280
b = feats['bounds']
for zi in range(math.floor(b['north'] / SIZE), math.ceil(b['south'] / SIZE)):
    for xi in range(math.floor(b['west'] / SIZE), math.ceil(b['east'] / SIZE)):
        split(xi * SIZE, zi * SIZE, SIZE, things)


def touches(t, x0, z0, side):
    for ring in ([t['line']] if 'line' in t else t['rings']):
        xs, zs = zip(*ring)
        if min(xs) < x0 + side and max(xs) > x0 and min(zs) < z0 + side and max(zs) > z0:
            return True
    return False


def draw(sheet_id, x, z, size, here):
    side = size + 2 * MARGIN; x0, z0 = x - MARGIN, z - MARGIN; k = PANEL / side
    P = lambda p: ((p[0] - x0) * k, (p[1] - z0) * k)
    a, c = photo_old(x0, z0, side), photo_new(x0, z0, side)
    marked = [a.copy(), c.copy()]
    numbered = {t['id'] for t, _ in here}
    near = [t for t in things if t['id'] not in numbered and t['type'] != 'area'
            and touches(t, x0, z0, side)]
    listing = []
    here = sorted(here, key=lambda h: ({'building': 0, 'way': 1, 'fence': 2, 'area': 3}[h[0]['type']], round(h[1][0][1] / 15), h[1][0][0]))
    for view in marked:
        d = ImageDraw.Draw(view); taken = []
        for t in near:                                   # numbered on another sheet
            for ring in ([t['line']] if 'line' in t else [q + [q[0]] for q in t['rings']]):
                d.line([P(p) for p in ring], fill=(150, 150, 150), width=1)
        for n, (t, pts) in enumerate(here, 1):
            col = COLOUR[t['type']]
            if 'line' in t:
                d.line([P(p) for p in t['line']], fill=col, width=1)
                for q in (P(t['line'][0]), P(t['line'][-1])):                # a dot where the line ends
                    d.ellipse([q[0] - 3, q[1] - 3, q[0] + 3, q[1] + 3], outline=col)
                spot = P(pts[len(pts) // 2])
            else:
                for ring in t['rings']:
                    d.line([P(p) for p in ring] + [P(ring[0])], fill=col, width=1)
                spot = P(pts[0])
            text = str(n); w = d.textlength(text, font=FONT)
            r = [P(p) for p in t['rings'][0]] if 'rings' in t else []
            small = r and min(max(q[0] for q in r) - min(q[0] for q in r), max(q[1] for q in r) - min(q[1] for q in r)) < 26
            sx, sz = (max(q[0] for q in r) + 2, spot[1] - 8) if small else (spot[0] - w / 2, spot[1] - 8)
            for dx, dz in ((0, 0), (0, 14), (0, -14), (18, 0), (-18, 0), (18, 14), (-18, -14), (0, 28), (0, -28)):      # keep the numbers apart
                if not any(abs(sx + dx - q[0]) < 17 and abs(sz + dz - q[1]) < 13 for q in taken):
                    sx, sz = sx + dx, sz + dz; break
            sx, sz = min(max(sx, 1), PANEL - w - 1), min(max(sz, 0), PANEL - 16)
            taken.append((sx, sz))
            d.text((sx, sz), text, font=FONT, fill=col, stroke_width=2, stroke_fill=(0, 0, 0))
        # a ruler in metres from the top left corner of the view
        for m in range(0, int(side), 20):
            q = m * k
            d.line([(q, 0), (q, 6)], fill=(255, 255, 255)); d.line([(0, q), (6, q)], fill=(255, 255, 255))
            if m % 40 == 0 and m:
                d.text((q + 2, 0), str(m), font=SMALL, fill=(255, 255, 255), stroke_width=1, stroke_fill=(0, 0, 0))
                d.text((8, q - 6), str(m), font=SMALL, fill=(255, 255, 255), stroke_width=1, stroke_fill=(0, 0, 0))
    out = Image.new('RGB', (2 * PANEL + GAP, 2 * PANEL + GAP), (255, 0, 0))
    for i, view in enumerate((a, c, *marked)):
        out.paste(view, ((i % 2) * (PANEL + GAP), (i // 2) * (PANEL + GAP)))
    out.save(f'{OUT}/{sheet_id}.jpg', quality=92, subsampling=0)
    for n, (t, pts) in enumerate(here, 1):
        listing.append(dict(n=n, id=t['id'], type=t['type'], kind=t['kind'], share=round(len(pts) / len(t['at']), 2)))
    return dict(sheet=sheet_id, x=x0, z=z0, side=side, items=listing)


if __name__ == '__main__':
    print(len(sheets), 'sheets;', sum(len(s[3]) for s in sheets), 'things on them;', 'sizes', {s: sum(q[2] == s for q in sheets) for s in {q[2] for q in sheets}})
    covered = {t['id'] for s in sheets for t, _ in s[3]}
    print('on no sheet:', sum(t['id'] not in covered for t in things), 'of', len(things))
    if '--count' in sys.argv:
        sys.exit()
    os.makedirs(OUT, exist_ok=True)
    for f in glob.glob(f'{OUT}/*'):
        os.remove(f)
    with Pool(max(1, (os.cpu_count() or 2) // 2)) as pool:           # half the cores, so the computer stays usable
        index = pool.starmap(draw, [(f's{i:03}', *s) for i, s in enumerate(sheets)], chunksize=8)
    json.dump(index, open(f'{OUT}/index.json', 'w'))
