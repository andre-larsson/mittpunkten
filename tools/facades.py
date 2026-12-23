#!/usr/bin/env python3
"""What each building is and about when it was built, so that tools/style.mjs can give it fitting walls.

    python3 tools/facades.py            (after tools/get-detail.mjs and tools/build-map.mjs)

In:  the building register, and the photos of 1957 and 1973, for the area that was fetched
Out: data/years/1998-uses.json          map id -> [use, built]
                                        use:   small, terrace, block, shop, industry, public, school, church, station, shed, other
                                        built: 1 before 1957, 2 between 1957 and 1973 or a post-war slab, 3 after 1973, 0 not known

The register knows today's use, which can differ from that of 1998. The age
comes from the photos: a building that stood has edges where its outline is,
and stronger ones there than a few metres to the side. One house can be read
wrong, so its neighbours of the same kind have a say.
"""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from detail import Area

USES = [('Småhus friliggande', 'small'), ('Småhus med flera', 'small'), ('Småhus kedjehus', 'terrace'), ('Småhus radhus', 'terrace'), ('Flerfamiljshus', 'block'), ('Industri', 'industry'), ('Skola', 'school'),
        ('Samfund', 'church'), ('Järnvägsstation', 'station'), ('Samhällsfunktion', 'public'), ('Verksamhet', 'shop'), ('Komplementbyggnad', 'shed'), ('Ekonomibyggnad', 'shed')]


def buildings():
    """Everything that stood in 1998, with its outline of then: (id, [ring, ...], kind)."""
    f = json.load(open('data/work/features.json')); L = json.load(open('data/years/1998.json')); gone = set(L['gone']['buildings'])
    for b in f['buildings']:
        if b['id'] in gone: continue
        then = L['shapes'].get(b['id'], {}).get('outer'); yield b['id'], [np.array(then or b['outer'], float)] + ([] if then else [np.array(h, float) for h in b['holes']]), b.get('kind')
    for b in L['added']: yield f"added-{b['id']}", [np.array(b['outer'], float)], b.get('kind')


def register(A):
    """A picture of the area with the row number of the register's building in every cell, and the rows."""
    im = Image.new('I', (A.w, A.h), 0); d = ImageDraw.Draw(im); rows = [None]
    for a, rings in A.register('buildings', 'byggnad'):
        rows.append(a); d.polygon([((x - A.x0) / A.step, (z - A.z0) / A.step) for x, z in rings[0]], fill=len(rows) - 1)
    return np.asarray(im), rows


def edges(photo):
    g = photo.astype(np.float32); g = g.mean(2) if g.ndim == 3 else g
    g = (g[:-1, :-1] + g[1:, :-1] + g[:-1, 1:] + g[1:, 1:]) / 4; dz, dx = np.gradient(g); return dx, dz


def outline(A, ring):
    """Points half a metre apart along the walls, with the direction each wall faces."""
    p, n = [], []
    for a, b in zip(ring, np.roll(ring, -1, 0)):
        l = np.hypot(*(b - a))
        if l < 1: continue
        t = np.arange(0.25, l, 0.5)[:, None] / l; p.append(a + (b - a) * t); n.append(np.repeat([[(b - a)[1] / l, -(b - a)[0] / l]], len(t), 0))
    return (np.concatenate(p), np.concatenate(n)) if p else (None, None)


SHIFTS = [(x, z) for x in range(-3, 4) for z in range(-3, 4) if np.hypot(x, z) <= 3.2] + [(np.sin(a) * r, np.cos(a) * r) for r in (4.5, 6, 7.5) for a in np.arange(12) * np.pi / 6]


def stood(A, grad, ring):
    """(how strong the edges are along the outline at the best place within 3 m, that place compared with the places around it)"""
    p, n = outline(A, ring)
    if p is None: return 0, 0
    dx, dz = grad; got = []
    for sx, sz in SHIFTS:
        c = np.clip(((p[:, 0] + sx - A.x0) / A.step).astype(int), 0, dx.shape[1] - 1); r = np.clip(((p[:, 1] + sz - A.z0) / A.step).astype(int), 0, dx.shape[0] - 1)
        got.append(np.minimum(np.abs(dx[r, c] * n[:, 0] + dz[r, c] * n[:, 1]), 40).mean())
    got = np.array(got); near = np.array([np.hypot(*s) <= 3.2 for s in SHIFTS]); best = got[near].max(); rest = got[~near]
    return float(best), float((best - rest.mean()) / (rest.std() + 0.4))


def main():
    A = Area(); where, rows = register(A); B = [(i, r, k) for i, r, k in buildings() if A.x0 <= r[0][:, 0].mean() < A.x0 + A.w * A.step and A.z0 <= r[0][:, 1].mean() < A.z0 + A.h * A.step]
    grads = {y: edges(A.photo(y)) for y in (1957, 1973)}; use, seen, mid, size = [], [], [], []
    for i, rings, kind in B:
        r = rings[0]; x, z = r.T; area = abs(np.dot(x, np.roll(z, -1)) - np.dot(z, np.roll(x, -1))) / 2
        c0, r0 = int((x.min() - A.x0) / A.step), int((z.min() - A.z0) / A.step); w, h = int(np.ptp(x) / A.step) + 2, int(np.ptp(z) / A.step) + 2
        m = Image.new('1', (w, h)); ImageDraw.Draw(m).polygon([((a - A.x0) / A.step - c0, (b - A.z0) / A.step - r0) for a, b in r], fill=1)
        cut = where[max(0, r0):r0 + h, max(0, c0):c0 + w]; m = np.asarray(m, bool)[max(0, -r0):, max(0, -c0):][:cut.shape[0], :cut.shape[1]]; hit = np.bincount(cut[m]) if m.any() else np.zeros(1)
        k = int(hit[1:].argmax()) + 1 if len(hit) > 1 and hit[1:].max() > 0.35 * m.sum() else 0
        text = f"{rows[k]['andamal1']} {rows[k]['andamal2'] or ''}" if k else ''; u = next((v for t, v in USES if t in text), 'other')
        if u == 'block' and 'Verksamhet' in text: u = 'block+shop'
        use.append(u); mid.append(r.mean(0)); size.append(area); seen.append([stood(A, grads[y], r) for y in (1957, 1973)])
    return A, B, use, np.array(mid), np.array(size), np.array(seen)


def ages(use, mid, seen, reach=60):
    """1, 2 or 3 for every building. The limits were set by eye on 96 outlines, spread over all scores."""
    kind = np.array([u.split('+')[0] for u in use]); stood_in = []
    for y, limit in ((0, 18.0), (1, 12.5)):
        own = np.clip((seen[:, y, 0] + 2 * seen[:, y, 1] - limit) / 2.5, -3, 3); both = own.copy()
        for n in range(len(own)):
            d = np.hypot(*(mid - mid[n]).T); near = (d < reach) & (kind == kind[n]); near[n] = False
            if near.sum() >= 2 and kind[n] in ('small', 'terrace', 'shed'): both[n] += 0.7 * own[near].mean()
        stood_in.append(both > 0)
    return np.where(stood_in[0], 1, np.where(stood_in[1], 2, 3))


if __name__ == '__main__':
    from collections import Counter
    A, B, use, mid, size, seen = main(); built = ages(use, mid, seen)
    # Tall houses lean and stand in each other's shadow in the old photos. Those that the measure could not settle were looked at.
    looked = 'data/years/1998-ages-looked.json'; looked = json.load(open(looked))['ages'] if os.path.exists(looked) else {}
    for n, b in enumerate(B): built[n] = looked.get(b[0], built[n])
    if '--unsure' in sys.argv:
        big = [n for n, u in enumerate(use) if u.split('+')[0] in ('block', 'shop', 'public', 'school', 'church') and size[n] > 120 and seen[n, 0, 0] > 7 and built[n] > 1 and B[n][0] not in looked]
        json.dump([[B[n][0], use[n], int(built[n])] for n in sorted(big, key=lambda n: (round(mid[n][1] / 150), mid[n][0]))], open('data/work/detail/ages-unsure.json', 'w')); print(len(big), 'to look at')
    json.dump({'note': 'Made by tools/facades.py. Use from the building register, Lantmäteriet, CC BY 4.0: today\'s use. Age from the photos of 1957 and 1973.',
               'uses': {b[0]: [u, int(a)] for b, u, a in zip(B, use, built)}}, open('data/years/1998-uses.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    print(len(B), 'buildings |', dict(Counter(use).most_common()), '| before 1957, 1957-1973, later:', [int((built == k).sum()) for k in (1, 2, 3)])
