#!/usr/bin/env python3
"""What the ground was in a year that is not 1998, and which trees stood there. One class per square metre.

    python3 tools/cover-year.py 1957        (after `node tools/build-map.mjs 1957`, which tells where the houses and streets were)
    python3 tools/cover-year.py 1957 test   learns on the west half, checks on the east half

Out: data/years/<year>-cover-<area>.gz     as tools/cover.py makes it for 1998
     data/years/<year>-trees.json          [x, z, height, crown radius, where from]

1998 is the start, because six sources agree on it. Where the same houses stood, the ground is taken to be as it was in 1998, unless the
photo of the year clearly shows something else. Where they did not stand, only the photo counts, and open land far from any house is a field.
What a street, a lawn and a tree look like in the photo is learned from the streets of that year and from the lawns and trees of 1998.
For 2026 the laser of 2025 knows the trees. For the old years a tree was lower than in 1998, and how much is worked out from how trees grow.
"""
import glob, gzip, json, sys
import numpy as np
from PIL import Image, ImageDraw
import ortho as O
from cover import BALLAST, FIELD, GRASS, GRAVEL, HARD, HOUSE, NAMES, SHRUB, WATER, WOOD, Learner, blur, crowns, grow, pairs, peaks, rough, shrink
from detail import Area

M, AREA = 30, 'i10_to_r19'                                              # the photos reach 30 m outside of what is written
DRIVE = ('residential', 'tertiary', 'secondary', 'primary', 'unclassified', 'living_street')


class Year:
    def __init__(self, year):
        self.year, self.A = year, Area(AREA, 1.0); A = self.A; fine = Area(AREA); self.shape = (A.h, A.w)
        pic = pairs(fine.photo(year) if year < 1998 else fine.lay(sorted(glob.glob('data/raw/recent/*.json')), lambda p, m: np.asarray(Image.open(p[:-5] + '.ppm'))))
        if year < 1998: self.grey = pic.mean(-1) if pic.ndim == 3 else pic; colour = []
        else: s = pic.sum(-1) + 1; self.grey = pic.mean(-1); green, self.warm = (2 * pic[..., 1] - pic[..., 0] - pic[..., 2]) / s, (pic[..., 0] - pic[..., 2]) / s; colour = [green, blur(green, 1), blur(green, 3), self.warm]
        g = self.grey; self.near = np.stack([g, blur(g, 1), blur(g, 3), rough(g, 2)] + colour, -1); self.wide = np.concatenate([self.near, np.stack([blur(g, 4), blur(g, 1) - blur(g, 9), rough(g, 4), rough(g, 9)], -1)], -1)
        self.town, then = (json.load(open(f'data/work/town-{y}.json')) for y in (year, 1998))
        self.houses, houses98 = (self.paint([b['rings'] for b in t['buildings']]) for t in (self.town, then)); self.changed = grow(self.houses ^ houses98, 3)
        self.streets = self.lines([r for r in self.town['roads'] if r['kind'] in DRIVE]); self.ways = self.lines(self.town['roads']); self.rails = self.lines([dict(line=l, width=3) for l in self.town['rails']])
        raw = gzip.open(f'data/years/1998-cover-{AREA}.gz').read(); cut = raw.index(b'\n'); h = json.loads(raw[:cut]); self.c98 = np.zeros(self.shape, np.uint8)
        self.c98[M:-M, M:-M] = np.frombuffer(raw, np.uint8, offset=cut + 1).reshape(h['height'], h['width'])
        self.same = grow(self.houses & houses98, 32) & ~grow(houses98 & ~self.houses, 14)                # where the town was already as in 1998
        self.t98 = [t for t in json.load(open('data/years/1998-trees.json'))['trees'] if self.inside(*t[:2])]

    def inside(self, x, z): return self.A.x0 < x < self.A.x0 + self.A.w and self.A.z0 < z < self.A.z0 + self.A.h
    def blank(self): return np.zeros(self.shape, bool)

    def paint(self, shapes):
        m = self.blank()
        for rings in shapes:
            k = self.A.mask([np.array(r, float) for r in rings])
            if k: m[k[0], k[1]] |= k[2]
        return m

    def lines(self, ways):
        im = Image.new('L', self.shape[::-1]); d = ImageDraw.Draw(im)
        for w in ways: d.line([(x - self.A.x0, z - self.A.z0) for x, z in w['line']], fill=1, width=max(1, round(w['width'] * 0.8)))
        return np.array(im) > 0

    def kind(self, *names): return self.paint([[o] for _, kind, o in self.town['areas'] if kind in names])

    def learn(self, x, yes, no, where=None):
        """Points for `yes` at every cell. With `where`, it learns there and tells how often it is right elsewhere."""
        flat = x.reshape(-1, x.shape[-1]); ok = self.blank() | True if where is None else where; i = np.flatnonzero(((yes | no) & ok).ravel())
        v = Learner(flat[i], yes.ravel()[i])(flat).reshape(self.shape)
        if where is not None: print(f'   right for {100 * (v[yes & ~where] > 0).mean():.0f}% of the one, {100 * (v[no & ~where] < 0).mean():.0f}% of the other')
        return v

    def plants(self, where=None):
        lawn = shrink((self.c98 == GRASS) & self.same & ~grow(self.ways | self.houses | self.rails, 2), 1); return np.clip(self.learn(self.near, lawn, shrink(self.streets, 1), where), -4, 4)

    def trees(self, where=None):
        tall = self.blank()
        for x, z, h, r, _ in self.t98:
            if h > 11: k = max(1, int(r * .6)); i, j = int(z - self.A.z0), int(x - self.A.x0); tall[max(0, i - k):i + k + 1, max(0, j - k):j + k + 1] = True
        return np.clip(self.learn(self.wide, tall & ~grow(self.houses | self.streets, 2) & ~self.changed, self.same & np.isin(self.c98, (GRASS, HARD)) & ~grow(self.c98 == WOOD, 3) & ~grow(self.houses, 2), where), -4, 4)


def younger(h, years):
    """The height of a tree `years` ago that is h metres now: it grows fast at first and stops at about 27 m. 0: it was not there."""
    age = -32 * np.log(1 - min(h, 25.5) / 27); return 27 * (1 - np.exp(-(age - years) / 32)) if age - years > 3 else 0


def old_trees(s, points):
    """Trees of 1998 that the photo shows too, and dark spots in the photo that were felled since."""
    keep = ~grow(s.houses, 1) & ~s.streets & ~grow(s.rails, 2); out = []; mine = s.blank(); seen = blur(points, 2)
    for x, z, h, r, _ in s.t98:
        i, j = int(z - s.A.z0), int(x - s.A.x0); there = younger(h, 1998 - s.year)
        if keep[i, j] and (seen[i, j] > 0.3 or there > 9) and seen[i, j] > -1.5:
            t = max(there, h * 0.55, 3.5); out.append([x, z, round(float(t), 1), round(float(max(1, r * (t / h) ** .7)), 1), 'photo+1998']); k = int(r) + 1; mine[max(0, i - k):i + k + 1, max(0, j - k):j + k + 1] = True
    spots = np.where(keep & ~mine & (blur(s.grey, 1) - blur(s.grey, 9) < -8), blur(points, 1), -4); spot = grow(shrink(spots > 1.4, 1), 1) & (spots > 1)
    tops = peaks(np.where(spot, blur(spots, 2) + 4, 0), 4.2, lambda t: 4); own = crowns(tops, spots, spot, lambda t: 4.5); area = np.bincount(own[own >= 0], minlength=len(tops))
    for (i, j), n in zip(tops, area):
        q = np.sqrt(n / np.pi)
        if n >= 14: out.append([round(float(s.A.x0 + j + .5), 1), round(float(s.A.z0 + i + .5), 1), round(float(4 + 1.6 * q), 1), round(float(min(5, max(1.2, q))), 1), 'photo'])
    return out


def new_trees(s, points):
    """Trees of today: what the laser of 2025 finds high and the photo finds green."""
    fine = Area(AREA); p = fine.laser('25', fine.ground()); p = p[p[:, 3] != 17]; r, c = s.A.cell(p[:, 0], p[:, 1]); s.top = np.zeros(s.shape, np.float32); np.maximum.at(s.top, (r, c), p[:, 2])
    tall = np.where(~grow(s.houses, 1) & ~grow(s.rails, 3), s.top, 0); mask = grow(shrink(tall > 2.8, 1), 1) & (tall > 2); h = np.where(mask, tall, 0)
    tops = peaks(h, 3.2, lambda t: min(6, 1.6 + 0.2 * t)); own = crowns(tops, h, mask, lambda t: min(9, 2.2 + 0.32 * t)); k = own >= 0; n = np.bincount(own[k], minlength=len(tops)); sure = np.bincount(own[k], points[k], len(tops)) / np.maximum(n, 1)
    return [[round(float(s.A.x0 + j + .5), 1), round(float(s.A.z0 + i + .5), 1), round(float(h[i, j]), 1), round(float(min(8, max(0.8, np.sqrt(m / np.pi)))), 1), 'laser'] for (i, j), m, q in zip(tops, n, sure) if m >= 5 and q > -0.5]


def big(m, least):
    """Only the parts of a mask that hang together over at least so many square metres."""
    k = 4; small = m[:m.shape[0] // k * k, :m.shape[1] // k * k].reshape(m.shape[0] // k, k, -1, k).mean((1, 3)) > 0.5; left = small.copy(); keep = np.zeros_like(small)
    for start in zip(*np.nonzero(small)):
        if not left[start]: continue
        part, at = [start], 0; left[start] = False
        while at < len(part):
            i, j = part[at]; at += 1
            for a, b in ((i + 1, j), (i - 1, j), (i, j + 1), (i, j - 1)):
                if 0 <= a < left.shape[0] and 0 <= b < left.shape[1] and left[a, b]: left[a, b] = False; part.append((a, b))
        if len(part) * k * k >= least: keep[tuple(np.array(part).T)] = True
    out = np.zeros_like(m); out[:keep.shape[0] * k, :keep.shape[1] * k] = keep.repeat(k, 0).repeat(k, 1); return grow(out, k) & m


def mapped(s, wanted):
    """The areas of today's map whose tags are wanted, also those that the game has no kind for."""
    return s.paint([[[((g['lon'] - O.ORIGIN[1]) * O.EAST, (O.ORIGIN[0] - g['lat']) * O.NORTH) for g in e['geometry'] if g]] for e in json.loads(gzip.open('data/raw/eslov.osm.json.gz').read())['elements'] if e['type'] == 'way' and len(e['geometry']) > 3 and wanted(e.get('tags', {}))])


def ground(s, plants, trees):
    prior = np.where(np.isin(s.c98, (GRASS, SHRUB, WOOD, FIELD)), 2.0, np.where(np.isin(s.c98, (HARD, GRAVEL, BALLAST)), -2.0, 0)) * (s.same if s.year < 1998 else ~s.changed)
    square = mapped(s, lambda t: 'building' not in t and t.get('leisure') != 'park' and (t.get('place') == 'square' or t.get('name', '').lower().endswith('torg')))      # brown paving is easily taken for withered grass
    v = blur(plants + prior, 1) - 2 * square; c = np.where(v > 0, GRASS, HARD).astype(np.uint8); old = s.year < 1998; bright = blur(s.grey, 4) > np.percentile(s.grey[s.streets], 60 if s.year == 1973 else 35)
    c[(v <= 0) & ~grow(s.streets, 3) & (bright if old else blur(s.warm, 2) > 0.03) & ~s.kind('parking', 'pedestrian')] = GRAVEL
    if old: c[(v <= 0) & ~grow(s.streets, 3) & (s.c98 == GRAVEL)] = GRAVEL
    crown = s.blank()
    for x, z, h, r, _ in trees:
        k = int(np.ceil(r)); i, j = int(z - s.A.z0), int(x - s.A.x0); y, q = np.ogrid[-k:k + 1, -k:k + 1]; a, b = slice(max(0, i - k), i + k + 1), slice(max(0, j - k), j + k + 1); part = crown[a, b]
        if h > 5: part |= (y * y + q * q <= r * r)[max(0, k - i):, max(0, k - j):][:part.shape[0], :part.shape[1]]
    c[crown & (v > -1.5)] = WOOD; c[(blur(crown.astype(np.float32), 7) > 0.3) & (v > -1.5) & ~grow(s.houses, 4)] = WOOD                  # and the ground between trees that stand close
    if old:
        c[(s.c98 == SHRUB) & s.same & (v > 0)] = SHRUB
        # Land far from houses and streets is a field, if there is much of it together and the map has no park, wood or cemetery there.
        kept = s.kind('park', 'forest', 'wood', 'pitch', 'allotments', 'railway', 'playground', 'water', 'garden') | mapped(s, lambda t: t.get('landuse') == 'cemetery') | grow(blur((c == WOOD).astype(np.float32), 6) > 0.4, 4)
        free = ~grow(s.houses, 30) & ~kept & ~grow(s.streets, 6) & ~grow(s.rails, 8) & ~(blur((v < -1).astype(np.float32), 8) > 0.6); c[big(grow(shrink(free, 12), 16) & ~kept & ~grow(s.houses, 16) & ~grow(s.ways | s.rails, 4) & (blur(free.astype(np.float32), 30) > 0.35), 18000) & (c != WOOD)] = FIELD
    else: c[(v > 0) & (s.top > 0.9) & (s.top < 3.2) & ~grow(s.houses, 1) & (c != WOOD)] = SHRUB
    c[s.kind('farmland')] = FIELD
    c[grow(s.rails, 3) & (c != GRASS)] = BALLAST; c[s.kind('railway') & np.isin(c, (HARD, GRAVEL))] = BALLAST; c[grow(s.rails, 2)] = BALLAST; c[s.kind('water')] = WATER
    for _ in range(2): votes = np.stack([blur((c == k).astype(np.float32), 1) + 0.12 * (c == k) for k in range(HOUSE)]); c = votes.argmax(0).astype(np.uint8)
    c[s.streets] = HARD; c[s.houses] = HOUSE; return c


def main(year):
    s = Year(year); points = s.trees(); trees = old_trees(s, points) if year < 1998 else new_trees(s, points); c = ground(s, s.plants(), trees); A = s.A
    if year < 1998: bushes = [[x, z, h] for x, z, h in json.load(open('data/years/1998-trees.json'))['bushes'] if s.inside(x, z) and s.same[int(z - A.z0), int(x - A.x0)] and c[int(z - A.z0), int(x - A.x0)] == SHRUB]
    else: low = np.where(c == SHRUB, np.minimum(s.top, 3), 0); bushes = [[round(float(A.x0 + j + .5), 1), round(float(A.z0 + i + .5), 1), round(float(low[max(0, i - 1):i + 2, max(0, j - 1):j + 2].max()), 1)] for i, j in peaks(low, 0.5, lambda t: 1.6)]
    out = c[M:-M, M:-M]; head = json.dumps(dict(x=A.x0 + M, z=A.z0 + M, width=out.shape[1], height=out.shape[0], classes=NAMES)).encode()
    with gzip.GzipFile(f'data/years/{year}-cover-{AREA}.gz', 'wb', mtime=0) as f: f.write(head + b'\n' + out.tobytes())
    json.dump(dict(about=f'Trees of {year} by tools/cover-year.py: [x, z, height, crown radius, seen by]. Bushes: [x, z, height].' + (' Heights are guessed from those of 1998. "photo" are felled before 1998.' if year < 1998 else ' From the laser of 2025, © Lantmäteriet, CC BY 4.0.'), trees=trees, bushes=bushes), open(f'data/years/{year}-trees.json', 'w'), separators=(',', ':'))
    share = np.bincount(out.ravel(), minlength=len(NAMES)) / out.size * 100; print(f"{year}: {', '.join(f'{n} {p:.0f}%' for n, p in zip(NAMES, share) if p > .3)}. {len(trees)} trees ({sum(t[4] == 'photo' for t in trees)} known from the photo only), {len(bushes)} bushes")


def test(year):
    s = Year(year); west = s.blank(); west[:, :s.shape[1] // 2] = True
    print(f'{year}, plants against streets'); s.plants(west); print(f'{year}, trees against open ground'); s.trees(west)


if __name__ == '__main__': (test if sys.argv[2:] == ['test'] else main)(int(sys.argv[1]))
