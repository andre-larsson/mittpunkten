#!/usr/bin/env python3
"""Measures the buildings of the town from the laser scans of 2018 and 2025.

    python3 tools/heights.py            (after npm run detail, npm run laser, tools/guess.py and tools/build-map.mjs)

It takes every part of the town that has laser scans in data/raw/detail, the centre first.

Out: data/years/1998-heights.json       map id -> parts and sure
     parts  one, or several for a building with wings or steps, which then have their own outline (rings):
            wall  height at the eaves above the ground, metres
            rise  from the eaves to the ridge
            roof  flat, gable (ridge along the long side), across (along the short side), shed (one slope, "up" is where it is high),
                  hip (rises from every wall, up to "reach" metres in), or spire (a tower with a pointed top)
     sure   2: both flights agree; 1: only one flight, or a rough fit
Buildings that both flights missed (torn down before 2018) are not in the list.
"""
import glob, json, os
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from detail import Area

LOW = 1.6                                                # below this a point is ground, a car or a hedge, not a roof


class Points:
    """The points of a flight, sorted by raster row so that those of one building are quick to find."""
    def __init__(self, area, p):
        r, c = area.cell(p[:, 0], p[:, 1]); o = np.argsort(r, kind='stable')
        self.a, self.p, self.c, self.r = area, p[o], c[o], r[o]; self.start = np.searchsorted(self.r, np.arange(area.h + 1))

    def within(self, rings):
        m = self.a.mask(rings)
        if m is None: return np.zeros((0, 5), np.float32)
        rs, cs, inside = m; s = slice(self.start[rs.start], self.start[rs.stop]); c, r = self.c[s], self.r[s]
        ok = (c >= cs.start) & (c < cs.stop); i = np.flatnonzero(ok)
        i = i[inside[r[i] - rs.start, c[i] - cs.start]]
        return self.p[s][i]


def axis(ring):
    """The direction most of the walls run in, as a unit vector, and the size along and across it."""
    e = np.roll(ring, -1, 0) - ring; l = np.hypot(*e.T); a = np.arctan2(e[:, 1], e[:, 0]) * 4
    t = np.arctan2((l * np.sin(a)).sum(), (l * np.cos(a)).sum()) / 4; u = np.array([np.cos(t), np.sin(t)]); v = np.array([-u[1], u[0]])
    size = [np.ptp(ring @ u), np.ptp(ring @ v)]
    return (u, v, size) if size[0] >= size[1] else (v, -u, size[::-1])


def inwards(q, ring):
    """How far points lie from the nearest wall."""
    a, b = ring, np.roll(ring, -1, 0); d = b - a; best = np.full(len(q), 1e9)
    for i in range(len(a)):
        t = np.clip(((q - a[i]) @ d[i]) / max(1e-9, d[i] @ d[i]), 0, 1); best = np.minimum(best, np.hypot(*(q - a[i] - t[:, None] * d[i]).T))
    return best


def fit(x, h):
    """h = a + b x, without the points that do not belong (chimneys, branches, lower parts). Returns a, b and the typical error."""
    keep = np.ones(len(h), bool); a = b = 0.0
    for limit in (3, 1.5, 0.8, 0.6):
        X = np.c_[np.ones(keep.sum()), x[keep]]; (a, b) = np.linalg.lstsq(X, h[keep], rcond=None)[0]
        e = np.abs(h - a - b * x); keep = e < max(limit, np.median(e) * 1.5)
        if keep.sum() < 6: break
    return a, b, float(np.median(np.abs(h - a - b * x)))


def size(rings):
    return abs(sum(np.sum(r[:, 0] * np.roll(r[:, 1], -1) - np.roll(r[:, 0], -1) * r[:, 1]) for r in rings)) / 2


def model(q, h, rings, quick=False, wing=False):
    """The roof that fits points over one simple part best: dict with the wall, the rise, the kind and the typical error.

    The walls of real houses end level, except under a gable at the narrow end. A slope to one side, or a ridge across,
    fits many odd corners a little better and looks wrong from the street. So those are only for small whole buildings,
    and never for a wing, a part that was cut from a larger building."""
    ring = rings[0]; u, v, (long, wide) = axis(ring); level = float(np.median(h))
    mid = np.array([(ring @ u).max() + (ring @ u).min(), (ring @ v).max() + (ring @ v).min()]) / 2
    options = [dict(cost=float(np.minimum(np.abs(h - level), 3).mean()) + 0.06, wall=level, rise=0.0, roof='flat')]
    err = lambda e: float(np.minimum(np.abs(e), 3).mean())
    if len(h) >= 12 and wide > 2:
        full = size(rings) > 0.75 * long * wide
        if full:
            for d, m, half, name in ((q @ v, mid[1], wide / 2, 'gable'), (q @ u, mid[0], long / 2, 'across'))[:1 if wing or long > 1.5 * wide else 2]:
                for off in ((0,) if quick else np.arange(-1.5, 1.51, 0.5)):       # today's outline can lie a little beside the roof
                    x = np.abs(d - m - off); a, b, _ = fit(x, h)
                    if b < -0.12: options.append(dict(cost=err(h - a - b * x) + 0.05 + 0.05 * (name == 'across'), wall=a + b * half, rise=-b * half, roof=name))
            for d, m, half, way in () if wing else ((q @ v, mid[1], wide / 2, v), (q @ u, mid[0], long / 2, u)):
                a, b, _ = fit(d - m, h)
                if 0.05 < abs(b) < 0.5 and 2 * abs(b) * half < 2.6 and level < 6.5: options.append(dict(cost=err(h - a - b * (d - m)) + 0.05, wall=a - abs(b) * half, rise=2 * abs(b) * half, roof='shed', up=[round(float(t), 3) for t in way * np.sign(b)]))
        if not quick:                                               # any outline: rises from every wall
            d = np.min([inwards(q, r) for r in rings], axis=0); deep = np.percentile(d, 98)
            for reach in (deep * k for k in (0.45, 0.65, 0.85)):     # slopes up to here, and is flat from there on
                if reach < 1: continue
                x = np.minimum(d, reach); a, b, _ = fit(x, h)
                if b > 0.12: options.append(dict(cost=err(h - a - b * x) + 0.05, wall=a, rise=b * reach, roof='hip', reach=round(float(reach), 2)))
    best = min(options, key=lambda o: o['cost'])
    if best['roof'] != 'flat' and (best['rise'] < 0.6 or best['rise'] / max(wide, 1) < 0.06): best = options[0]      # a slope nobody would see
    top = float(np.percentile(h, 98)); wall, rise = best['wall'], best['rise']
    if wall < 1.8 and best['roof'] != 'flat': rise, wall = max(0.0, wall + rise - 1.8), 1.8
    return {**best, 'wall': float(wall), 'rise': float(min(rise, max(0, top - wall + 0.4)))}


def cut(rings, n, at):
    """Cuts a polygon (outer ring, then holes) along the line q.n = at. Returns the pieces on both sides, each a list of rings."""
    t = np.array([-n[1], n[0]]); rings = [r if (np.sum(r[:, 0] * np.roll(r[:, 1], -1) - np.roll(r[:, 0], -1) * r[:, 1]) > 0) != bool(i) else r[::-1] for i, r in enumerate(rings)]
    while any(np.any(np.abs(r @ n - at) < 1e-6) for r in rings): at += 1.7e-5                     # never exactly through a corner
    marks = sorted(float((a + (b - a) * ((at - a @ n) / ((b - a) @ n))) @ t) for r in rings for a, b in zip(r, np.roll(r, -1, 0)) if (a @ n > at) != (b @ n > at))
    pieces = []
    for side in (1, -1):
        links = {}; put = lambda a, b: links.__setitem__(tuple(np.round(a, 5)), b)
        for r in rings:
            for a, b in zip(r, np.roll(r, -1, 0)):
                ina, inb = (a @ n - at) * side > 0, (b @ n - at) * side > 0
                if ina and inb: put(a, b)
                elif ina or inb:
                    m = a + (b - a) * ((at - a @ n) / ((b - a) @ n)); m = n * at + t * (m @ t)
                    if ina: put(a, m)
                    else: put(m, b)
        for lo, hi in zip(marks[::2], marks[1::2]):
            a, b = n * at + t * lo, n * at + t * hi
            put(*((b, a) if side > 0 else (a, b)))                   # the inside stays on the left
        loops = []
        while links:
            start = k = next(iter(links)); loop = []
            while k in links: p = links.pop(k); loop.append(p); k = tuple(np.round(p, 5))
            if k != start: return []                                 # should not happen; then the building stays whole
            if len(loop) >= 3: loops.append(np.array(loop))
        turn = [np.sum(r[:, 0] * np.roll(r[:, 1], -1) - np.roll(r[:, 0], -1) * r[:, 1]) for r in loops]
        outs = [[r] for r, s in zip(loops, turn) if s > 0]
        for r, s in zip(loops, turn):
            if s < 0:
                for o in outs:
                    if len(outs) == 1 or inside(r[:1], o[0])[0]: o.append(r); break
        pieces += outs
    return pieces


def inside(q, ring):
    a, b = ring, np.roll(ring, -1, 0); x, y = q[:, :1], q[:, 1:]
    hit = ((a[:, 1] > y) != (b[:, 1] > y)) & (x < (b[:, 0] - a[:, 0]) * (y - a[:, 1]) / np.where(b[:, 1] == a[:, 1], 1e-12, b[:, 1] - a[:, 1]) + a[:, 0])
    return hit.sum(1) % 2 == 1


def within(q, rings):
    ok = inside(q, rings[0])
    for r in rings[1:]: ok &= ~inside(q, r)
    return ok


def split(q, h, rings, most=7):
    """Parts of a building that each have one simple roof: a list of (rings, model). A cut has to pay for itself."""
    parts = [(rings, q, h, model(q, h, rings))]; whole = size(rings); rng = np.random.default_rng(1); one = parts[0][3]
    while len(parts) < most:
        best = None
        for k, (rs, pq, ph, m) in enumerate(parts):
            if m['cost'] < 0.28 or size(rs) < 30 or len(ph) < 40: continue
            u, v, _ = axis(rs[0]); s = rng.permutation(len(ph))[:500]; sq, sh = pq[s], ph[s]; every = np.concatenate(rs)
            now = model(sq, sh, rs, True, True)['cost']
            for n in (u, v):
                lo, hi = (rs[0] @ n).min(), (rs[0] @ n).max(); d = sq @ n
                bins = np.arange(lo, hi, 1.0); med = np.array([np.median(sh[(d >= b) & (d < b + 1)]) if ((d >= b) & (d < b + 1)).sum() > 3 else np.nan for b in bins])
                jumps = bins[1:][np.abs(np.diff(med)) > 0.8]                      # steps in the roof, and the corners of the outline
                for at in sorted({round(float(x), 1) for x in np.r_[every @ n, jumps]}):
                    if at < lo + 4 or at > hi - 4: continue
                    side = d > at; w = side.mean()
                    if min(side.sum(), (~side).sum()) < 12: continue
                    # Quick score first: each side as one roof over the box of its own points.
                    c = sum(f * model(sq[g], sh[g], [box(sq[g], u, v)], True, True)['cost'] for g, f in ((side, w), (~side, 1 - w)))
                    gain = (now - c) * size(rs)
                    if best is None or gain > best[0]: best = (gain, k, n, at)
        if best is None or best[0] < max(6, 0.02 * whole): break
        _, k, n, at = best; rs, pq, ph, m = parts[k]; new = []
        for r in cut(rs, n, at):
            g = within(pq, r)
            if g.sum() >= 8 and size(r) >= 20 and min(axis(r[0])[2]) >= 3.5: new.append((r, pq[g], ph[g], model(pq[g], ph[g], r, wing=True)))
            else: new = None; break                              # no slivers
        area = sum(size(r[0]) for r in new) if new else 1
        if not new or sum(size(r[0]) * r[3]['cost'] for r in new) / area > m['cost'] - 0.04 or area < 0.9 * size(rs): parts[k] = (rs, pq, ph, {**m, 'cost': min(m['cost'], 0.27), 'rough': True}); continue
        parts[k:k + 1] = new
    if len(parts) == 1: return [(rings, one)]
    # One roof over all of it is what most blocks have. Parts only where the building really has steps.
    if one['roof'] == 'hip' and one['cost'] < sum(size(p[0]) * p[3]['cost'] for p in parts) / whole + 0.15: return [(rings, one)]
    level([p[3] for p in parts], [size(p[0]) for p in parts])
    return [(p[0], p[3]) for p in parts]


def level(models, areas, near=1.0):
    """Eaves that differ by less than a metre are one eaves, and so are ridges."""
    ends = [(lambda m: m['wall'], 'wall'), (lambda m: m['wall'] + m['rise'], 'top')]; found = []
    for get, _ in ends:
        o = sorted(range(len(models)), key=lambda i: get(models[i])); value = {}; group = [o[0]]
        for i in o[1:] + [None]:
            if i is not None and get(models[i]) - get(models[group[0]]) < near: group.append(i); continue
            mean = sum(get(models[j]) * areas[j] for j in group) / sum(areas[j] for j in group); value.update({j: mean for j in group}); group = [i]
        found.append(value)
    for i, m in enumerate(models): m['wall'] = found[0][i]; m['rise'] = max(0.0, found[1][i] - found[0][i]) if m['roof'] != 'flat' else 0.0


def box(q, u, v):
    a, b = q @ u, q @ v; a0, a1, b0, b1 = a.min(), a.max(), b.min(), b.max()
    return np.array([u * a0 + v * b0, u * a1 + v * b0, u * a1 + v * b1, u * a0 + v * b1])


def measure(p, ring, holes, church=False):
    """The parts of one building, or None when nothing stands there."""
    if len(p) < 6: return None
    h = p[:, 2]; up = h > LOW
    if up.mean() < 0.45 or up.sum() < 6: return None
    # A hut under a tree: many points on a low roof, and the rest far above it.
    low = (h > 2) & (h < 4.5); hut = size([ring]) < 90 and low.sum() >= 12 and low.sum() > 0.25 * up.sum() and np.median(h[up]) > 1.7 * np.median(h[low])
    if hut: up = low
    q, h = p[up, :2].astype(float), h[up].astype(float); parts = split(q, h, [ring] + holes); whole = sum(size(r) for r, _ in parts)
    mean = lambda f: float(sum(size(r) * f(m) for r, m in parts) / whole)
    s = spire(p, ring, [m for _, m in parts]) if church else None
    return dict(parts=[dict(rings=[np.round(x, 2).tolist() for x in r], **m) for r, m in parts] + ([{**s, 'rise': s['tip'] - s['wall']}] if s else []), err=mean(lambda m: m['cost']), n=int(len(h)), hut=bool(hut), height=mean(lambda m: m['wall'] + m['rise'] / 2), cover=float(up.mean()))


def spire(p, ring, parts):
    """The tower of a church: a square part with a pointed top, or None. On other houses it would be a tree that leans over."""
    top = max(m['wall'] + m['rise'] for m in parts); q = p[p[:, 2] > top + 3]
    if len(q) < 12: return None
    c = np.median(q[:, :2], 0); near = np.hypot(*(p[:, :2] - c).T) < 6; h = p[near, 2]; high = p[near & (p[:, 2] > top + 1)]
    if (np.hypot(*(q[:, :2] - c).T) < 6).mean() < 0.8 or len(high) < 12: return None      # a few may belong to a turret on the ridge
    u, v, _ = axis(ring); half = float(np.clip(np.percentile(np.abs((high[:, :2] - c) @ np.c_[u, v]), 92), 1.5, 5)); tip = float(np.percentile(high[:, 2], 99.5))
    return dict(wall=float(max(top, np.percentile(h[h > LOW], 45))), rise=0.0, roof='spire', cost=0.2, tip=tip, rings=[np.round([c + u * a + v * b for a, b in ((-half, -half), (half, -half), (half, half), (-half, half))], 2).tolist()])


def buildings():
    """Every building of the 1998 layer with the outline it has in the game: id, outer ring, holes, map entry."""
    f = json.load(open('data/work/features.json')); L = json.load(open('data/years/1998.json')); gone = set(L['gone']['buildings'])
    for b in f['buildings']:
        if b['id'] in gone: continue
        s = L['shapes'].get(b['id'], {}).get('outer')
        yield b['id'], np.array(s or b['outer'], float), [] if s else b['holes'], b
    for a in L['added']: yield f"added-{a['id']}", np.array(a['outer'], float), [], a


def replaced(ring, others):
    """Does a building of today, one that is newer than 1998, stand on this one's place?"""
    lo, hi = ring.min(0), ring.max(0); x, z = np.meshgrid(np.arange(lo[0], hi[0], 0.7), np.arange(lo[1], hi[1], 0.7)); q = np.c_[x.ravel(), z.ravel()]; q = q[inside(q, ring)]
    if not len(q): return False
    return sum(inside(q, o).mean() for o in others if (o.max(0) > lo).all() and (o.min(0) < hi).all()) > 0.25


def work(job):
    i, ring, holes, church, p = job
    return i, {k: measure(x, ring, holes, church) for k, x in p.items()}


CENTRE = 'i10_to_r19'


def treetop(i, m):
    """A shed or a garage of the building register (their ids begin with b) that seems to be higher than any of them is: the laser hit the tree above it."""
    return i[0] == 'b' and max(q['wall'] for q in m['parts']) > 4.5


def parts_of_town():
    """The folders with laser scans. They overlap by 60 m, so a building is taken from the first one that has all of it."""
    names = sorted({os.path.basename(os.path.dirname(p)) for p in glob.glob('data/raw/detail/*/laser-*.json')}); return sorted(names, key=lambda n: n != CENTRE)


def main():
    os.makedirs('data/work/detail', exist_ok=True); raw, over, seen = {}, set(), set()
    for name in parts_of_town(): measure_part(name, raw, over, seen)
    write(raw, over, seen)


def measure_part(name, raw, over, seen):
    A = Area(name); g = A.ground(); flights = {k: Points(A, A.laser(k, g)) for k in ('18', '25')}
    f = json.load(open('data/work/features.json')); gone = set(json.load(open('data/years/1998.json'))['gone']['buildings']); newer = [np.array(b['outer'], float) for b in f['buildings'] if b['id'] in gone]
    x1, z1 = A.x0 + A.w * A.step, A.z0 + A.h * A.step; jobs = []
    for i, ring, holes, b in buildings():
        lo, hi = ring.min(0), ring.max(0)
        if i in seen or lo[0] < A.x0 or lo[1] < A.z0 or hi[0] > x1 or hi[1] > z1: continue
        seen.add(i); holes = [np.array(h, float) for h in holes]
        if i.startswith('added') and (not b.get('today') or replaced(ring, newer)): over.add(i); continue      # what the laser saw there is something else
        jobs.append((i, ring, holes, b.get('kind') in ('church', 'chapel') or 'kyrka' in (b.get('name') or '').lower(), {k: x.within([ring] + holes) for k, x in flights.items()}))
    with ProcessPoolExecutor(12) as ex: raw.update(ex.map(work, jobs, chunksize=12))
    print(name, len(jobs), 'buildings', flush=True)


def write(raw, over, seen):
    out, hidden = {}, 0
    for i, m in raw.items():
        a, c = m['18'], m['25']
        if not a and not c: continue
        agree = bool(a and c and abs(a['height'] - c['height']) < 0.6)
        if not (agree and min(a['err'], c['err']) < 0.5): a, c = (k if k and not treetop(i, k) else None for k in (a, c)); agree = agree and bool(a and c)
        if not a and not c: hidden += 1; continue
        best = min((a, c), key=lambda k: k['err']) if agree else (a or c)                  # when they differ, the older flight is nearer to 1998
        best = next((k for k in (a, c) if k and k['hut']), best); parts = []
        for q in best['parts']:
            part = dict(wall=round(q['wall'], 1), rise=round(q['rise'], 1), roof=q['roof'])
            if q['roof'] == 'shed': part['up'] = q['up']
            if q['roof'] == 'hip': part['reach'] = q['reach']
            if len(best['parts']) > 1: part['rings'] = q['rings']
            parts.append(part)
        out[i] = dict(parts=parts, sure=2 if agree and best['err'] < 0.5 else 1)
    json.dump({'about': 'Measured from the laser scans of 2018 and 2025 (© Lantmäteriet, CC BY 4.0) by tools/heights.py. Metres.', 'buildings': out}, open('data/years/1998-heights.json', 'w'), separators=(',', ':'))
    json.dump(raw, open('data/work/detail/heights-raw.json', 'w')); kinds = Counter(p['roof'] for b in out.values() for p in b['parts'])
    print(f"{len(seen)} buildings, {len(out)} measured ({sum(b['sure'] == 2 for b in out.values())} sure), {len(over)} known to be gone today, {hidden} sheds under trees left out, {len(seen) - len(out) - len(over) - hidden} not found | {sum(len(b['parts']) > 1 for b in out.values())} in several parts, {sum(kinds.values())} roofs:", dict(kinds))


if __name__ == '__main__': main()
