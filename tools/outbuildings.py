#!/usr/bin/env python3
"""Garages and sheds. OpenStreetMap has a third of them, the building register has them all.

In:   data/raw/detail/i10_to_r19/buildings.zip     Lantmäteriet's register of the whole municipality, from "npm run detail"
      public/map/photo-<year>.jpg                  the aerial photos, from "npm run photos"
      data/work/features.json, data/years/1998.json
Out:  data/years/1998-outbuildings.json            every one that the map lacks, and whether it stood in 1998

The register is of today. Whether a shed stood in 1998 is judged from how well its
outline fits a roof in the photo of 1998 (and in the centre those of 1973 and 2004), and from
the houses around it. The rule learns from the small buildings that were judged one by one.
A person has the last word: the review page shows them like any other building.
"""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
Image.MAX_IMAGE_PIXELS = None
STEP, HALF = 0.5, 24                                          # metres per cell, and cells from the middle to the edge of a patch

def load(year):
    p = next(q for q in json.load(open('public/map/photos.json')) if q['year'] == year); im = Image.open('public/map/' + p['file']).convert('L')
    return dict(a=np.asarray(im, np.float32), west=p['west'], north=p['north'], k=im.width / p['wide'], wide=p['wide'], high=p['high'])

def patch(photo, c):
    """The ground around c, 24 x 24 m, or None where the photo does not reach."""
    g = (np.arange(-HALF, HALF) + 0.5) * STEP; x, z = (c[0] + g - photo['west']) * photo['k'] - 0.5, (c[1] + g - photo['north']) * photo['k'] - 0.5; a = photo['a']
    if x[0] < 0 or z[0] < 0 or x[-1] >= a.shape[1] - 1 or z[-1] >= a.shape[0] - 1: return None
    i, k = x.astype(int), z.astype(int); u, v = (x - i)[None, :], (z - k)[:, None]
    return (a[np.ix_(k, i)] * (1 - u) + a[np.ix_(k, i + 1)] * u) * (1 - v) + (a[np.ix_(k + 1, i)] * (1 - u) + a[np.ix_(k + 1, i + 1)] * u) * v

def masks(ring, c, others):
    im = Image.new('L', (HALF * 2, HALF * 2), 0); T = lambda r: [((x - c[0]) / STEP + HALF, (z - c[1]) / STEP + HALF) for x, z in r]
    ImageDraw.Draw(im).polygon(T(ring), fill=1); inside = np.asarray(im) > 0; o = Image.new('L', im.size, 0)
    for r in others: ImageDraw.Draw(o).polygon(T(r), fill=1)
    def grow(m, n):
        for _ in range(n): q = m.copy(); q[1:] |= m[:-1]; q[:-1] |= m[1:]; q[:, 1:] |= m[:, :-1]; q[:, :-1] |= m[:, 1:]; m = q
        return m
    near = grow(inside, 1); return inside, grow(near, 4) & ~near & ~(np.asarray(o) > 0), near & ~inside

def fit(p, m):
    """How much the best place within 2 m stands out from the ground around it, how even it is inside, and how sharp its edge."""
    inside, around, edge = m; best = (0, 0, 0)
    if p is None or inside.sum() < 8 or around.sum() < 20: return None
    gy, gx = np.gradient(p); g = np.hypot(gx, gy); base = g.mean() + 1
    for dy in range(-4, 5, 2):
        for dx in range(-4, 5, 2):
            q = np.roll(p, (dy, dx), (0, 1)); a, b = q[inside], q[around]; d = abs(a.mean() - b.mean()) / (np.sqrt((a.var() + b.var()) / 2) + 4)
            if d > best[0]: best = (d, a.std() / (b.std() + 4), np.roll(g, (dy, dx), (0, 1))[edge].mean() / base)
    return best

def main():
    from detail import Area
    f = json.load(open('data/work/features.json')); layer = json.load(open('data/years/1998.json')); gone = set(sum(layer['gone'].values(), [])); B = f['bounds']; mapped = [b for b in f['buildings'] if b['id'][0] != 'b']
    area = lambda r: abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(r, r[1:] + r[:1]))) / 2; mid = lambda r: (sum(p[0] for p in r) / len(r), sum(p[1] for p in r) / len(r))
    # What the map lacks: an outline that is mostly free of the buildings it has, those of 1998 too.
    N = 6000; full = Image.new('L', (N * 2, N * 2), 0); d = ImageDraw.Draw(full)
    for r in [b['outer'] for b in mapped] + [b['outer'] for b in layer['added']]: d.polygon([((x + N / 2) * 2, (z + N / 2) * 2) for x, z in r], fill=1)
    full = np.asarray(full); A = Area(step=1.0); A.x0, A.z0, A.w, A.h = -N // 2, -N // 2, N, N; new, seen = [], set()
    for a, rings in A.register('buildings', 'byggnad'):
        if a['objekttyp'] != 'Komplementbyggnad': continue
        r = [[round(float(x), 2), round(float(z), 2)] for x, z in rings[0]]; r = r[:-1] if r[0] == r[-1] else r; c = mid(r)
        if len(r) < 3 or not (B['west'] < c[0] < B['east'] and B['north'] < c[1] < B['south']) or not 7 <= area(r) <= 220: continue
        x0, z0 = [math.floor(min(p[j] for p in r)) - 1 for j in (0, 1)]; w = int(max(max(p[0] for p in r) - x0, max(p[1] for p in r) - z0)) + 3; k = Image.new('L', (w * 2, w * 2), 0); ImageDraw.Draw(k).polygon([((x - x0) * 2, (z - z0) * 2) for x, z in r], fill=1); k = np.asarray(k) > 0
        o = full[(z0 + N // 2) * 2:(z0 + N // 2 + w) * 2, (x0 + N // 2) * 2:(x0 + N // 2 + w) * 2]
        if o.shape != k.shape or (o[k] > 0).mean() > 0.3: continue
        n = int(a['objektidentitet'].replace('-', '')[:8], 16)
        while n in seen: n += 1
        seen.add(n); new.append(dict(id=f'b{n}', area=round(area(r)), outer=r))
    print(f'{len(new)} garages and sheds that the map lacks')
    houses = [(mid(b['outer']), b['area'], b['id'] in gone, b['outer']) for b in mapped] + [(mid(b['outer']), area(b['outer']), False, b['outer']) for b in layer['added']]; H = np.array([h[0] for h in houses]); big = np.array([h[1] > 60 for h in houses]); left = np.array([h[2] for h in houses])
    photos = {y: load(y) for y in (1998, 2004, 1973)}
    def measure(b):
        c = mid(b['outer']); d = np.hypot(*(H - c).T); near = [houses[i][3] for i in np.where(d < 45)[0] if houses[i][3] is not b['outer']]; m = masks(b['outer'], c, near); close = np.where(big & (d < 60) & (d > 0.01))[0]; close = close[np.argsort(d[close])][:3]
        row = [1.0, float(left[close[0]]) if len(close) else 0.5, float(left[close].mean()) if len(close) else 0.5, math.log(b['area'])]
        for y in photos: v = fit(patch(photos[y], c), m); row += [min(v[0], 4), min(v[1], 3), min(v[2], 4), 0.0] if v else [0, 0, 0, 1.0]
        return row
    known = [b for b in mapped if 7 <= b['area'] <= 90 and b['id'] not in layer['unsure']]; X = np.array([measure(b) for b in known]); y = np.array([b['id'] not in gone for b in known], float); mean, sd = X.mean(0), X.std(0) + 1e-6; mean[0], sd[0] = 0, 1
    def learn(X, y):
        w = np.zeros(X.shape[1]); weigh = np.where(y > 0, 0.5 / y.mean(), 0.5 / (1 - y.mean()))
        for _ in range(60): p = 1 / (1 + np.exp(-X @ w)); s = p * (1 - p) * weigh + 1e-6; w += np.linalg.solve(X.T @ (X * s[:, None]) + np.eye(len(w)) * 2, X.T @ ((y - p) * weigh) - 2 * w)
        return w
    Z = (X - mean) / sd; fold = np.random.default_rng(1).integers(0, 8, len(y)); p = np.zeros(len(y))
    for k in range(8): p[fold == k] = 1 / (1 + np.exp(-Z[fold == k] @ learn(Z[fold != k], y[fold != k])))
    ok = p > 0.5; order = np.argsort(p); rank = np.empty(len(p)); rank[order] = np.arange(len(p)); auc = (rank[y > 0].mean() - (y.sum() - 1) / 2) / (len(y) - y.sum())
    print(f'learnt from {len(known)} small buildings: of those that stood it finds {ok[y > 0].mean():.0%}, of those that did not it drops {(~ok)[y == 0].mean():.0%}, ranking {auc:.2f}')
    w = learn(Z, y); print('weights', dict(zip(['one', 'next house new', 'houses new', 'size', '98 contrast', '98 even', '98 edge', '-', '04 contrast', '04 even', '04 edge', 'no 04', '73 contrast', '73 even', '73 edge', 'no 73'], w.round(2).tolist())))
    q = 1 / (1 + np.exp(-(np.array([measure(b) for b in new]) - mean) / sd @ w))
    for b, v, r in zip(new, q, [measure(b) for b in new]): b['stood'] = bool(v > (0.35 if b['area'] >= 14 and r[1] == 0 else 0.5));      # a garage beside a house that stood gets the benefit of the doubt
    for b, v in zip(new, q): b['sure'] = round(float(abs(v - 0.5) * 2), 2)
    print(f"{sum(b['stood'] for b in new)} stood in 1998, {sum(not b['stood'] for b in new)} did not; {sum(b['sure'] < 0.3 for b in new)} close calls")
    head = dict(note='Made by tools/outbuildings.py. Outlines from the building register, © Lantmäteriet, CC BY 4.0. "stood" is judged from the aerial photos.'); open('data/years/1998-outbuildings.json', 'w').write(json.dumps(head, ensure_ascii=False)[:-1] + ',"buildings":[\n' + ',\n'.join(json.dumps(b, separators=(',', ':')) for b in new) + '\n]}\n')

if __name__ == '__main__': main()
