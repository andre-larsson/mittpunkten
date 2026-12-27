#!/usr/bin/env python3
"""About when the houses, streets and paths outside the centre came, from the old photos of the whole town.

    python3 tools/ages.py               (after tools/get-old.mjs and tools/build-map.mjs)
    python3 tools/ages.py test          tries it on the centre, where the answers are known

Out: data/years/1998-ages.json          map id -> the first year whose photo shows it: 1973, or 1998 for what is newer still.
                                        What stood in 1957 is not in there. data/years/lives.json wins over it.

A house is found by the edges along its outline, as in tools/facades.py. A street of old was a pale line between darker land, so a
way is found by how much of it is paler or darker than what lies beside it, and by the houses along it that were there.
"""
import json, sys
import numpy as np
from detail import Area, Town
from facades import ages, buildings, edges, register, stood, USES
from PIL import Image, ImageDraw

YEARS, CENTRE, MADE = (1957, 1973), 1000, 'data/years/1998-ages.json'
outside = lambda p: max(abs(p[0]), abs(p[1])) > CENTRE


def houses(A, wanted):
    """Every building of 1998 that is wanted: id, middle, area, use, and how well each photo shows it."""
    where, rows = register(A); grads = [edges(A.photo(y)) for y in YEARS]; out = []
    for i, rings, kind in buildings():
        r = rings[0]; mid = r.mean(0)
        if not wanted(mid) or not (A.x0 + 9 < mid[0] < A.x0 + A.w * A.step - 9 and A.z0 + 9 < mid[1] < A.z0 + A.h * A.step - 9): continue
        x, z = r.T; area = abs(np.dot(x, np.roll(z, -1)) - np.dot(z, np.roll(x, -1))) / 2; k = where[int((mid[1] - A.z0) / A.step), int((mid[0] - A.x0) / A.step)]
        text = f"{rows[k]['andamal1']} {rows[k]['andamal2'] or ''}" if k else ''; use = next((v for t, v in USES if t in text), 'shed' if kind in ('garage', 'garages', 'shed', 'hut') or area < 45 else 'other')
        out.append((i, mid, area, use, [stood(A, g, r) for g in grads]))
    return out


def along(line, step=2):
    l = np.array(line, float); s = np.r_[0, np.cumsum(np.hypot(*np.diff(l, axis=0).T))]; t = np.arange(step / 2, max(s[-1], step), step); p = np.c_[np.interp(t, s, l[:, 0]), np.interp(t, s, l[:, 1])]
    d = np.gradient(p, axis=0) if len(p) > 1 else np.array([l[-1] - l[0]]); return p, np.c_[-d[:, 1], d[:, 0]] / (np.hypot(*d.T)[:, None] + 1e-9)


def seen(A, photo, line, width):
    """How a way stands out: the share of its length that is paler than both sides, at the best place up to 3 m beside the line."""
    p, n = along(line); at = lambda o: photo[np.clip(((p[:, 1] + n[:, 1] * o - A.z0) / A.step).astype(int), 0, A.h - 1), np.clip(((p[:, 0] + n[:, 0] * o - A.x0) / A.step).astype(int), 0, A.w - 1)].astype(float)
    half = max(0.5, width / 2 - 0.5); best = 0
    for shift in (-3, -2, -1, 0, 1, 2, 3):
        mid = np.mean([at(shift + o) for o in (-half * .6, 0, half * .6)], 0); left, right = (np.mean([at(shift + k * (half + o)) for o in (2, 3, 4)], 0) for k in (-1, 1))
        if len(mid) >= 5: mid, left, right = (np.convolve(np.pad(v, 2, mode='edge'), np.ones(5) / 5, 'valid') for v in (mid, left, right))
        best = max(best, float(((mid - left > 6) & (mid - right > 6)).mean()) + 0.5 * float((np.minimum(mid - left, mid - right) > -2).mean()))
    return best


def ways(A, wanted):
    town = json.load(open('data/work/town-1998.json')); photos = [A.photo(y) for y in YEARS]
    return [(r['id'], r['kind'], np.array(r['line'], float), [seen(A, p, r['line'], r['width']) for p in photos]) for r in town['roads'] if wanted(np.mean(r['line'], axis=0))]


if __name__ == '__main__' and sys.argv[1:] == ['test']:
    A = Town(); inside = lambda p: not outside(p); known = json.load(open('data/years/1998-uses.json'))['uses']; lives = json.load(open('data/years/lives.json'))['first']
    truth = lambda i: 1957 if i not in lives else lives[i]
    H = houses(A, inside); built = ages([h[3] for h in H], np.array([h[1] for h in H]), np.array([h[4] for h in H])); ok = [(b, known[h[0]][1]) for h, b in zip(H, built) if h[0] in known]
    print('houses', len(ok), 'as known:', round(np.mean([a == b for a, b in ok]), 3), '| table', [[sum(a == i and b == j for a, b in ok) for j in (1, 2, 3)] for i in (1, 2, 3)])
    W = ways(A, inside)
    for y, k in ((1957, 0), (1973, 1)):
        for kinds in (('residential', 'tertiary', 'secondary', 'primary', 'unclassified', 'living_street'), ('service', 'track'), ('footway', 'cycleway', 'path')):
            v = [(w[3][k], truth(w[0]) <= y) for w in W if w[1] in kinds]; a, b = [np.percentile([s for s, t in v if t == q] or [0], (10, 25, 50, 75, 90)).round(2) for q in (True, False)]
            best = max(((np.mean([(s > c) == t for s, t in v]), c) for c in np.arange(0, 1.5, .05))); print(y, kinds[0], len(v), 'there', a, 'not', b, 'best limit', [round(float(q), 2) for q in best], 'share there', round(np.mean([t for _, t in v]), 2))
elif __name__ == '__main__':
    A = Town(); H = houses(A, outside); mid = np.array([h[1] for h in H]); built = ages([h[3] for h in H], mid, np.array([h[4] for h in H])); first = {h[0]: YEARS[1] if b == 2 else 1998 for h, b in zip(H, built) if b > 1}
    # How clearly a way must show, by kind: [1957, 1973]. The limits come from the test on the centre. A way with houses along it needs less.
    MAIN, LANE, PATH = ('residential', 'tertiary', 'secondary', 'primary', 'unclassified', 'living_street'), ('service', 'track'), (0.5, 0.35); W = ways(A, outside)
    for i, kind, line, got in W:
        p, _ = along(line, 10); near = [np.hypot(*(mid[:, None] - p[None]).transpose(2, 0, 1)).min(1) < 32 if len(mid) else [] for _ in (0,)][0]; when = 1998
        for y, k in ((1973, 1), (1957, 0)):
            there = ((built <= k + 1) & near & np.array([h[2] > 45 for h in H])).sum() * 100 / max(100, len(p) * 10); limit = PATH[k] - min(0.3, 0.1 * there) if kind in MAIN else (0.95, 0.65)[k] - min(0.2, 0.08 * there) if kind in LANE else (1.4, 0.8)[k] + (0.15 if kind == 'cycleway' else 0)
            if got[k] > limit and (k or when == 1973): when = y
            elif k: break
        if when > 1957: first[i] = when
    # A way that hangs together with no road of its time is a furrow or a ditch.
    lives = json.load(open('data/years/lives.json'))['first']; all_ways = [(r['id'], r['kind'], r['line']) for r in json.load(open('data/work/town-1998.json'))['roads']]
    for y, later in ((1973, 1998), (1957, 1973)):
        stay = [w for w in all_ways if (lives.get(w[0]) or first.get(w[0]) or 0) <= y]; at = {}
        for n, (_, _, l) in enumerate(stay):
            for q in l: at.setdefault((round(q[0], 1), round(q[1], 1)), []).append(n)
        part = list(range(len(stay)))
        def root(n):
            while part[n] != n: part[n] = part[part[n]]; n = part[n]
            return n
        for same in at.values():
            for n in same[1:]: part[root(n)] = root(same[0])
        roads = {}
        for n, (_, kind, l) in enumerate(stay):
            if kind in MAIN: roads[root(n)] = roads.get(root(n), 0) + np.hypot(*np.diff(np.array(l), axis=0).T).sum()
        for n, (i, _, l) in enumerate(stay):
            if roads.get(root(n), 0) < 1200 and outside(np.mean(l, axis=0)): first[i] = max(first.get(i, 0), later if not (y == 1957 and first.get(i) == 1998) else 1998)
    json.dump({'note': 'Made by tools/ages.py from the photos of 1957 and 1973: the first year whose photo shows a thing outside the centre, 1973 or 1998. What is not here stood in 1957.', 'first': first}, open(MADE, 'w'), indent=0, separators=(',', ':'))
    print(len(H), 'houses, before 1957, 1957-1973, later:', [int((built == k).sum()) for k in (1, 2, 3)], '|', len(W), 'ways:', [sum(first.get(w[0], 1957) == y for w in W) for y in (1957, 1973, 1998)])
