#!/usr/bin/env python3
"""What the ground was in 1998: grass, paving, gravel, trees. One class per square metre.

    python3 tools/cover.py           (after tools/heights.py)
    python3 tools/cover.py test      learns on the west half, checks on the east half

Out: data/years/1998-cover-<area>.gz     one byte per square metre, row by row from the north-west corner
     data/years/1998-trees.json          [x, z, height, crown radius, where from]

No photo settles it alone. The infrared photo of 2007 and the colours of 2004
show what is a plant and what is not, nearly without doubt, but six and nine
years late. The photo of 1998 has the right year and only shades of grey. So
each gives points for and against, the later ones only a limited number, and
where 1998 clearly shows something else, 1998 wins. Shadows are worked out from
the measured heights, and a photo has no say where its shadow lies.
What a plant looks like in each photo is learned from the places the map names
(roads, car parks, parks, lawns) and from the laser (trees).
"""
import gzip, json, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image, ImageDraw
import ortho as O
from detail import Area
from heights import Points, buildings, size

NOTHING, GRASS, SHRUB, WOOD, HARD, BALLAST, GRAVEL, FIELD, WATER, HOUSE = range(10)
NAMES = ['nothing', 'grass', 'shrubs', 'under trees', 'hard', 'ballast', 'gravel', 'field', 'water', 'house']
SUN = {'1998': (334, 0.90), '2004': (60, 1.03), '2007': (320, 1.03)}         # where shadows fall (compass) and how long they are per metre of height


def pairs(a, how='mean'): b = a.reshape((a.shape[0] // 2, 2, a.shape[1] // 2, 2) + a.shape[2:]); return b.astype(np.float32).mean((1, 3)) if how == 'mean' else b.max((1, 3))
def grow(m, n):
    """Every cell within a square of 2n+1 around one that is set. Counted with running sums, so a wide one takes no longer."""
    p = np.pad(m, ((n + 1, n), (n + 1, n)), 'edge').cumsum(0, dtype=np.int32).cumsum(1, dtype=np.int32); k = 2 * n + 1
    return p[k:, k:] - p[:-k, k:] - p[k:, :-k] + p[:-k, :-k] > 0
def shrink(m, n): return ~grow(~m, n)


def blur(a, n):
    """Mean over a square of 2n+1 cells."""
    p = np.pad(a.astype(np.float64), ((n + 1, n), (n + 1, n)), 'edge').cumsum(0).cumsum(1); k = 2 * n + 1
    return ((p[k:, k:] - p[:-k, k:] - p[k:, :-k] + p[:-k, :-k]) / k ** 2).astype(np.float32)


def rough(a, n): m = blur(a, n); return np.sqrt(np.maximum(blur(a.astype(np.float32) ** 2, n) - m * m, 0))


def shadow(tall, year):
    az, k = SUN[year]; dx, dz = np.sin(np.radians(az)) * k, -np.cos(np.radians(az)) * k; out = np.zeros(tall.shape, bool)
    for h in np.arange(1.0, 32): out |= np.roll(tall, (round(dz * h), round(dx * h)), (0, 1)) >= h
    return out


class Learner:
    """A small network that turns what a photo shows into points for (+) or against (-)."""
    def __init__(self, x, y, seed=1, hidden=20, rounds=1500):
        r = np.random.default_rng(seed); self.m, self.s = x.mean(0), x.std(0) + 1e-6; x = (x - self.m) / self.s
        yes, no = np.flatnonzero(y), np.flatnonzero(~y); W = [r.normal(0, .5, (x.shape[1], hidden)), np.zeros(hidden), r.normal(0, .3, hidden), np.zeros(1)]; M = [np.zeros_like(w) for w in W]; V = [np.zeros_like(w) for w in W]
        for t in range(1, rounds + 1):                                # as many of each kind in every round, so that 0 means undecided
            i = np.r_[r.choice(yes, 400), r.choice(no, 400)]; a, b = x[i], np.r_[np.ones(400), np.zeros(400)]
            h = np.tanh(a @ W[0] + W[1]); p = 1 / (1 + np.exp(-(h @ W[2] + W[3]))); e = (p - b) / 800; back = (e[:, None] * W[2]) * (1 - h * h)
            for k, g in enumerate((a.T @ back, back.sum(0), h.T @ e, np.array([e.sum()]))):
                M[k] = .9 * M[k] + .1 * g; V[k] = .99 * V[k] + .01 * g * g; W[k] = W[k] - .01 * (M[k] / (1 - .9 ** t)) / (np.sqrt(V[k] / (1 - .99 ** t)) + 1e-8)
        self.W = W

    def __call__(self, x):
        out = []
        for part in np.array_split(x, max(1, len(x) // 400000)): h = np.tanh(((part - self.m) / self.s) @ self.W[0] + self.W[1]); out.append(h @ self.W[2] + self.W[3])
        return np.concatenate(out).astype(np.float32)


def load(job):
    """One layer of an area, on the raster of one metre. In its own process: together they would take half a minute."""
    name, what = job; fine = Area(name)
    if what == 1998: return pairs(fine.town(1998))
    if what == 2004: return pairs(fine.photo(2004))
    if what == 2007: return pairs(fine.infrared())
    A = Area(name, 1.0); p = fine.laser(what, fine.ground()); p = p[p[:, 3] != 17]; r, c = A.cell(p[:, 0], p[:, 1]); t = np.zeros((A.h, A.w), np.float32); np.maximum.at(t, (r, c), p[:, 2])
    return t                                                         # the highest point in every cell, bridges left out


class Scene:
    """All layers of an area on a raster of one metre."""
    def __init__(self, name='i10_to_r19'):
        self.A = A = Area(name, 1.0); self.shape = (A.h, A.w); self.name = name
        with ProcessPoolExecutor(5) as ex: a, b, self.g98, c04, ir = ex.map(load, [(name, k) for k in ('18', '25', 1998, 2004, 2007)])
        self.top = {'18': a, '25': b}; self.c04 = c04
        ndvi = (ir[..., 0] - ir[..., 1]) / (ir[..., 0] + ir[..., 1] + 1); exg = (2 * c04[..., 1] - c04[..., 0] - c04[..., 2]) / (c04.sum(-1) + 1); warm = (c04[..., 0] - c04[..., 2]) / (c04.sum(-1) + 1); light = c04.mean(-1)
        self.warm, self.light, self.ndvi = warm, light, ndvi
        wide = lambda a: [blur(a, 4), blur(a, 1) - blur(a, 9), rough(a, 4)]                      # a tree is a dark, rough spot in lighter surroundings
        self.seen = {'1998': [self.g98, blur(self.g98, 1), blur(self.g98, 3), rough(self.g98, 2)],
                     '2004': [exg, blur(exg, 1), light, blur(light, 1), warm, rough(light, 2)],
                     '2007': [ndvi, blur(ndvi, 1), ir[..., 1], ir[..., 0], rough(ir[..., 0], 2)]}
        self.seen_wide = {'1998': wide(self.g98), '2004': wide(light) + [blur(exg, 3)], '2007': wide(ir[..., 1]) + [blur(ndvi, 3), rough(ndvi, 2)]}
        f = json.load(open('data/work/features.json')); self.layer = L = json.load(open('data/years/1998.json')); gone = set(sum(L['gone'].values(), []))
        self.old, every = self.blank(), self.blank()                  # houses of 1998, and all houses of any year
        for i, ring, holes, b in buildings(): self.paint(self.old, [ring] + [np.array(h) for h in holes])
        for b in f['buildings']: self.paint(every, [b['outer']] + b['holes'])
        self.houses = every | self.old; self.newer = grow(every & ~self.old, 1)       # where the later photos show a house that was not there yet
        self.areas, self.ways = {}, {}
        for a in f['areas']:
            if a['id'] not in gone:
                for o in [L['shapes'][a['id']]['outer']] if L['shapes'].get(a['id'], {}).get('outer') else a['outers']: self.paint(self.areas.setdefault(a['kind'], self.blank()), [o])
        for w in f['ways']:
            if w['id'] not in gone and not w.get('level'): self.line(self.ways.setdefault(w['kind'], self.blank()), L['shapes'].get(w['id'], {}).get('line') or w['line'], w['width'] * 0.7)
        for w in L['roads']: self.line(self.ways.setdefault(w['kind'], self.blank()), w['line'], 3)
        self.rail = self.ways.get('rail', self.blank()); roofs = np.where(self.houses, np.maximum(self.top['18'], self.top['25']), 0); trees = np.where(self.houses, 0, self.top['18'])
        self.dark = {y: shadow(np.maximum(roofs, trees), y) & ~(np.maximum(roofs, trees) > 2) for y in SUN}
        tall = np.minimum(self.top['18'], self.top['25']); near = grow(self.houses, 2); low = np.maximum(self.top['18'], self.top['25']) < 0.6
        get = lambda *n: np.logical_or.reduce([self.areas.get(k, self.ways.get(k, self.blank())) for k in n])
        streets = get('residential_', 'tertiary', 'secondary', 'unclassified') | self.streets(f, gone)
        self.streets_ = streets
        self.plant = shrink(get('park', 'grass', 'pitch', 'meadow') & ~streets & ~get('footway', 'cycleway', 'path', 'service', 'playground', 'parking'), 2) & low & ~near
        self.paved = (streets | shrink(get('parking'), 1)) & low & ~near
        self.crown = grow(shrink(tall > 9, 1), 1) & (tall > 8) & ~near & ~grow(self.rail, 5); self.open = low & ~near      # high enough to have stood in 1998

    def blank(self): return np.zeros(self.shape, bool)

    def paint(self, m, rings):
        k = self.A.mask(rings)
        if k: m[k[0], k[1]] |= k[2]

    def line(self, m, line, width):
        im = Image.fromarray(m.astype(np.uint8)); ImageDraw.Draw(im).line([((x - self.A.x0), (z - self.A.z0)) for x, z in line], fill=1, width=max(1, round(width))); m |= np.array(im) > 0

    def streets(self, f, gone):
        m = self.blank()
        for w in f['ways']:
            if w['kind'] in ('residential', 'tertiary', 'secondary', 'unclassified', 'living_street') and w['id'] not in gone and not w.get('level'): self.line(m, w['line'], 3)
        return m

    def squares(self):
        """The town squares. The map often has them as a name and a shape, without saying what they are."""
        m = self.blank()
        for e in json.loads(gzip.open('data/raw/eslov.osm.json.gz').read())['elements']:
            t = e.get('tags', {})
            if e['type'] == 'way' and (t.get('place') == 'square' or t.get('name', '').lower().endswith('torg')) and 'building' not in t and len(e['geometry']) > 3:
                self.paint(m, [[((g['lon'] - O.ORIGIN[1]) * O.EAST, (O.ORIGIN[0] - g['lat']) * O.NORTH) for g in e['geometry']]])
        return m

    def points(self, year, yes, no, where, wide=False):
        """What this photo says at every cell, learned from `where`."""
        x = np.stack([a.ravel() for a in self.seen[year] + (self.seen_wide[year] if wide else [])], 1); ok = (where & ~self.dark[year]).ravel(); y, n = yes.ravel() & ok, no.ravel() & ok; i = np.flatnonzero(y | n)
        return Learner(x[i], y[i])(x).reshape(self.shape)

    def judge(self, yes, no, where, late=2.5, now=4.0, wide=False):
        """Points for `yes` in 1998, from all three photos."""
        p = {y: self.points(y, yes, no, where, wide) for y in SUN}; self.last = p
        a, b = (np.where(self.dark[y], 0, np.clip(p[y], -4, 4)) for y in ('2004', '2007'))
        return np.where(self.newer, 0, np.clip(a + b, -late, late)) + np.where(self.dark['1998'], 0, np.clip(p['1998'], -now, now))


def peaks(height, least, reach):
    """The tops in a height raster, highest first, none closer to a higher one than reach(height)."""
    h = blur(height, 1)
    n = np.pad(h, 1); around = np.max([n[1 + a:n.shape[0] - 1 + a, 1 + b:n.shape[1] - 1 + b] for a in (-1, 0, 1) for b in (-1, 0, 1) if a or b], axis=0)
    r, c = np.nonzero((h >= around) & (h > least)); o = np.argsort(-h[r, c]); free = np.ones(h.shape, bool); out = []
    for i in o:
        a, b = r[i], c[i]
        if not free[a, b]: continue
        q = reach(h[a, b]); k = int(q) + 1; y0, x0 = max(0, a - k), max(0, b - k); yy, xx = np.ogrid[y0:min(h.shape[0], a + k + 1), x0:min(h.shape[1], b + k + 1)]
        free[y0:a + k + 1, x0:b + k + 1] &= (yy - a) ** 2 + (xx - b) ** 2 > q * q; out.append((a, b))
    return np.array(out).reshape(-1, 2)


def crowns(tops, height, mask, most):
    """Shares the cells of a mask out among the tops, the nearest one for its size gets each. Returns the owner of every cell (-1: none)."""
    owner, best = np.full(mask.shape, -1), np.full(mask.shape, np.inf, np.float32)
    for i, (a, b) in enumerate(tops):
        q = most(height[a, b]); k = int(q) + 1; y0, x0 = max(0, a - k), max(0, b - k); s = np.s_[y0:a + k + 1, x0:b + k + 1]; yy, xx = np.ogrid[y0:min(mask.shape[0], a + k + 1), x0:min(mask.shape[1], b + k + 1)]
        d = np.hypot(yy - a, xx - b) / q; new = (d < best[s]) & (d < 1) & mask[s]; owner[s][new] = i; best[s][new] = d[new]
    return owner


def find_trees(s):
    """Trees of 1998: those the laser saw and the photos confirm, and those only the photos know."""
    v = s.judge(s.crown, s.open, ~s.blank(), wide=True); free = ~grow(s.houses, 1) & ~grow(s.rail, 3); out = []
    tall = np.where(free, s.top['18'], 0); mask = grow(shrink(tall > 2.8, 1), 1) & (tall > 2); h = np.where(mask, tall, 0)
    reach = lambda t: min(6, 1.6 + 0.2 * t); tops = peaks(h, 3.2, reach); own = crowns(tops, h, mask, lambda t: min(9, 2.2 + 0.32 * t)); n = len(tops)
    k = own >= 0; area = np.bincount(own[k], minlength=n); sure = np.bincount(own[k], np.clip(v[k], -5, 5), n) / np.maximum(area, 1); high = h[tops[:, 0], tops[:, 1]]; high = np.maximum(high, blur(h, 1)[tops[:, 0], tops[:, 1]])
    s.tree_points = v; laser = [(a, b, t, np.sqrt(m / np.pi), p) for (a, b), t, m, p in zip(tops, high, area, sure) if m >= 5]
    # Felled since: the photos of 1998 AND of 2004 or 2007 show a tree, and the laser finds open ground.
    late = np.maximum(*(np.where(s.dark[y], -1, s.last[y]) for y in ('2004', '2007'))); old = np.where(s.dark['1998'], -1, s.last['1998'])
    spots = blur(s.g98, 1) - blur(s.g98, 9) < -8                      # darker than its surroundings, or it is only a dark lawn
    lost = np.where(free & spots & (s.top['18'] < 2) & ~grow(mask, 1), np.minimum(np.clip(blur(old, 1), -4, 4), np.clip(blur(late, 1), -4, 4)), -4)
    spot = grow(shrink(lost > 1.4, 1), 1) & (lost > 1); tops = peaks(np.where(spot, blur(lost, 2) + 4, 0), 4.2, lambda t: 4); own = crowns(tops, lost, spot, lambda t: 4.5); area = np.bincount(own[own >= 0], minlength=len(tops))
    return laser, [(a, b, np.sqrt(m / np.pi), float(lost[a, b])) for (a, b), m in zip(tops, area) if m >= 12]


def test():
    s = Scene(); west = s.blank(); west[:, :s.shape[1] // 2] = True
    for what, yes, no in (('plants against paving', s.plant, s.paved), ('trees against open ground', s.crown, s.open)):
        both = s.judge(yes, no, west, wide=what.startswith('trees')); print(what)
        for n, v, shade in [(y, s.last[y], s.dark[y]) for y in SUN] + [('together', both, s.blank())]:
            k = ~west & ~shade; print(f'   {n:9} right for {100 * (v[k & yes] > 0).mean():.1f}% of the one, {100 * (v[k & no] < 0).mean():.1f}% of the other')


def ground(s):
    """One class for every square metre."""
    v = blur(s.judge(s.plant, s.paved, ~s.blank()), 1); get = lambda *n: np.logical_or.reduce([s.areas.get(k, s.ways.get(k, s.blank())) for k in n])
    both = np.minimum(s.top['18'], s.top['25']); once = np.maximum(s.top['18'], s.top['25']); c = np.where(v > 0, GRASS, HARD).astype(np.uint8)
    town = get('square', 'parking', 'pedestrian') | s.squares() | grow(s.streets_, 6)                         # paved for sure, whatever its colour
    c[(v <= 0) & (blur(s.warm, 2) > 0.004) & ~town] = GRAVEL                                     # gravel and bare soil are a little redder than asphalt
    c[(v <= 0) & (get('railway') | grow(s.rail, 3)) & (c != GRASS)] = BALLAST
    c[(v > 0) & (both > 0.9) & (once < 3.2) & ~grow(s.houses, 1)] = SHRUB
    c[(v > 0) & (s.top['18'] > 3.2) & (s.tree_points > 0) & ~grow(s.houses, 1)] = WOOD
    c[get('farmland')] = FIELD; c[get('water')] = WATER
    for _ in range(2):                                               # single odd cells go with their neighbours
        votes = np.stack([blur((c == k).astype(np.float32), 1) + 0.12 * (c == k) for k in range(HOUSE)]); c = votes.argmax(0).astype(np.uint8)
    c[s.old] = HOUSE
    return c, v


def was(h):
    """A guess at the height in 1998 of a tree that is h metres high in 2018: young ones grew more."""
    return max(2.5, h - (5.5 if h < 14 else 5.5 - (h - 14) * 0.35 if h < 24 else 2.0) * min(1, h / 12))


def main():
    s = Scene(); laser, felled = find_trees(s); c, v = ground(s); m = 30; A = s.A; at = lambda r, k: (round(float(A.x0 + k + .5), 1), round(float(A.z0 + r + .5), 1))
    trees = [[*at(r, k), round(float(was(h)), 1), round(float(min(8, max(0.8, q * was(h) / h))), 1), 'laser'] for r, k, h, q, p in laser if p > 0]
    trees += [[*at(r, k), round(float(4 + 1.6 * q), 1), round(float(min(5, max(1.2, q))), 1), 'photo'] for r, k, q, p in felled]
    low = np.where((c == SHRUB), np.minimum(s.top['18'], 3), 0); bushes = [[*at(r, k), round(float(low[max(0, r - 1):r + 2, max(0, k - 1):k + 2].max()), 1)] for r, k in peaks(low, 0.5, lambda t: 1.6)]
    out = c[m:-m, m:-m]; head = json.dumps(dict(x=A.x0 + m, z=A.z0 + m, width=out.shape[1], height=out.shape[0], classes=NAMES)).encode()
    with gzip.GzipFile(f'data/years/1998-cover-{s.name}.gz', 'wb', mtime=0) as f: f.write(head + b'\n' + out.tobytes())
    json.dump(dict(about='Trees of 1998 by tools/cover.py: [x, z, height, crown radius, seen by]. Heights are those of 2018 (laser, © Lantmäteriet, CC BY 4.0) less a guess at the growth. "photo" are felled since, with a guessed height. Bushes: [x, z, height], from 2018, where 1998 shows plants.',
        trees=trees, bushes=bushes), open('data/years/1998-trees.json', 'w'), separators=(',', ':'))
    share = np.bincount(out.ravel(), minlength=len(NAMES)) / out.size * 100; print(', '.join(f'{n} {p:.0f}%' for n, p in zip(NAMES, share) if p > .3)); print(f'unsure (close call): {100 * (np.abs(v[m:-m, m:-m]) < .7).mean():.0f}% of the ground')
    print(f"{len(trees)} trees ({sum(t[4] == 'photo' for t in trees)} felled since), {len(laser) + len(felled) - len(trees)} are younger, {len(bushes)} bushes")
    return s, c


if __name__ == '__main__':
    test() if sys.argv[1:] == ['test'] else main()
