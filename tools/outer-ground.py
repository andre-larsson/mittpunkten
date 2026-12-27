#!/usr/bin/env python3
"""What the ground was in 1998 and 2026 outside the centre: grass, paving, gravel, fields, wood floor. One class per square metre.

    python3 tools/outer-ground.py          (after tools/outer-trees.py and `node tools/build-map.mjs`)
    python3 tools/outer-ground.py test     learns on one half of the centre and checks on the other

Out: data/years/<year>-cover-town.gz       as tools/cover.py makes it for the centre, which is left empty here

What grass and paving look like in each photo is learned in the centre, from the ground that tools/cover.py and tools/cover-year.py found with more
to go by. The photo of 1998 is grey and that of 2026 is from April, when much grass is still brown. So each photo helps the other, but
not where something has been built or torn down in between.
The files of the centre have the sand pitches as grass (`grounds` in lives.json puts that right later), so what is as pale as sand there counts as bare when it teaches.
What the map knows for sure is taken from the map: fields, water, railways, streets and houses.
"""
import gzip, json, os, sys
from concurrent.futures import ThreadPoolExecutor
os.environ.setdefault('OPENBLAS_NUM_THREADS', '1')                    # the steps are so small that more threads only wait for each other
import numpy as np
from cover import BALLAST, FIELD, GRASS, GRAVEL, HARD, HOUSE, NAMES, SHRUB, WATER, WOOD, Learner, blur, grow, pairs, rough
from detail import Ortho

YEARS, REACH = (1998, 2026), 1000                                       # the centre: metres from the station
TOWN = (-2600, -2800, 2600, 2600)                                       # what is written: whole tiles, with fields where the photo ends
DRIVE = ('residential', 'tertiary', 'secondary', 'primary', 'trunk', 'unclassified', 'living_street', 'service')
GREEN = ('park', 'grass', 'meadow', 'grassland', 'golf_course', 'common', 'garden', 'orchard', 'cemetery', 'grave_yard', 'scrub', 'forest', 'wood', 'wetland', 'dog_park')
LOOSE = -.012                                                           # gravel, sand and bare soil are redder than this in the photo of 2026, asphalt is bluer
A = Ortho()
PALE, GREENISH = {1998: 175, 2026: 132}, .032                           # grass is darker than this, or greener. Sand is neither
GREENNESS, WARMTH = 7, 10                                               # which of the features of a colour photo say how green and how red the ground is
CENTRE = np.s_[round(-REACH - A.z0):round(REACH - A.z0), round(-REACH - A.x0):round(REACH - A.x0)]


def features(pic):
    """What a photo shows at every cell: how light it is, how rough, and in colour also how green and how red."""
    g = pic.astype(np.float32) if pic.ndim == 2 else pairs(pic).mean(-1); out = [g, blur(g, 1), blur(g, 3), rough(g, 1), rough(g, 3), blur(g, 1) - blur(g, 6), blur(g, 9)]
    if pic.ndim == 2: return out
    p = pairs(pic); s = p.sum(-1) + 1; green, warm = (2 * p[..., 1] - p[..., 0] - p[..., 2]) / s, (p[..., 0] - p[..., 2]) / s
    return out + [blur(v, n) for v in (green, warm) for n in (0, 1, 4)] + [pairs(rough(pic.astype(np.float32).mean(-1), 1))]


class Year:
    def __init__(self, year):
        self.year = year; t = json.load(open(f'data/work/town-{year}.json')); self.trees = [t for name in ('trees', 'trees-outside') for t in json.load(open(f'data/years/{year}-{name}.json'))['trees']]
        self.houses = A.paint([b['rings'] for b in t['buildings']]); self.streets = A.lines([r for r in t['roads'] if r['kind'] in DRIVE]); self.ways = A.lines(t['roads']); self.rails = A.lines([dict(line=l, width=3) for l in t['rails']])
        self.kind = lambda *names: A.paint([[o] for _, kind, o in t['areas'] if kind in names]); self.x = features(A.photo(year))
        raw = gzip.open(f'data/years/{year}-cover-i10_to_r19.gz').read(); cut = raw.index(b'\n'); h = json.loads(raw[:cut]); c = np.frombuffer(raw, np.uint8, offset=cut + 1).reshape(h['height'], h['width'])
        self.known = np.zeros((A.h, A.w), np.uint8); self.known[CENTRE] = c[round(-REACH - h['z']):, round(-REACH - h['x']):][:2 * REACH, :2 * REACH]

    def learn(self, x, yes, no, where, need):
        """Points for `yes` (+) or against it (-) in the cells that need it, learned where it says."""
        i = np.flatnonzero(((yes | no) & where).ravel()); teach = Learner(np.stack([f.ravel()[i] for f in x], 1), yes.ravel()[i], hidden=32, rounds=3000); out = np.zeros(A.h * A.w, np.float32)
        def tell(at): out[at] = teach(np.stack([f.ravel()[at] for f in x], 1))
        with ThreadPoolExecutor(4) as pool: list(pool.map(tell, np.array_split(np.flatnonzero(need.ravel()), 60)))
        return out.reshape(A.h, A.w)


def judge(where, need):
    """For both years: points for a plant (+) or against one (-). Learned where it says."""
    with ThreadPoolExecutor(2) as pool:
        both = list(pool.map(Year, YEARS)); a, b = both; built = grow(a.houses ^ b.houses, 8) | grow(a.streets ^ b.streets, 2); need = need(both) | where
        def alone(s):
            grass = s.known == GRASS; sand = grass & (s.x[2] > PALE[s.year]) & ((s.year == 1998) | (blur(b.x[GREENNESS], 3) < GREENISH)); s.plant, s.bare = grass & ~sand, np.isin(s.known, (HARD, GRAVEL)) | sand
            s.alone = s.learn(s.x, s.plant, s.bare, where, need)
        def helped(two): s, o = two; h = np.where(built, 0, np.clip(o.alone, -4, 4)); s.points = s.learn(s.x + [h, blur(h, 1)], s.plant, s.bare, where, need)
        list(pool.map(alone, both)); list(pool.map(helped, ((a, b), (b, a))))
    for s in both: s.warm, s.built = blur(b.x[WARMTH], 2), built & (s is a)                        # only the photo of 2026 has colours, and they say nothing of what was torn down or built over
    return both


def middle(): z, x = np.ogrid[:A.h, :A.w]; return (abs(z + A.z0 + .5) < REACH) & (abs(x + A.x0 + .5) < REACH)


def test():
    west = middle(); west[:, int(-A.x0):] = False
    for name, where in (('west', west), ('east', middle() & ~west)):
        rest = middle() & ~where; print(f'learned in the {name}')
        for s in judge(where, lambda both: middle()):
            v = blur(s.points, 1); print(f'   {s.year}: right for {100 * (v[s.plant & rest] > 0).mean():.0f}% of the grass and {100 * (v[s.bare & rest] < 0).mean():.0f}% of the paving')


def crowns(s):
    """The ground under the trees. Those of the centre reach a few metres out of it."""
    out = np.zeros((A.h, A.w), bool)
    for x, z, h, r, _ in s.trees:
        k = int(np.ceil(r)); i, j = int(z - A.z0), int(x - A.x0); y, q = np.ogrid[-k:k + 1, -k:k + 1]; part = out[max(0, i - k):i + k + 1, max(0, j - k):j + k + 1]
        if h > 5: part |= (y * y + q * q <= r * r)[max(0, k - i):, max(0, k - j):][:part.shape[0], :part.shape[1]]
    return out


def ground(s):
    """One class for every square metre."""
    town = s.kind('residential', 'industrial', 'commercial', 'retail') | grow(s.streets, 6); laid = s.kind('parking', 'pedestrian') | grow(s.streets, 3); far = ~grow(s.houses, 40) & ~grow(s.ways, 6); crown = crowns(s)
    v = blur(s.points, 1) + 1.0 * s.kind(*GREEN) + 1.0 * far - 1.0 * s.kind('parking', 'pedestrian')                          # dry grass is as light as gravel, but far from any house there is hardly any gravel
    c = np.where(v > 0, GRASS, HARD).astype(np.uint8); c[(v <= 0) & ~laid & np.where(s.built, ~town, s.warm > LOOSE)] = GRAVEL
    c[s.kind('scrub') & (v > 0)] = SHRUB
    near = blur(crown.astype(np.float32), 9); c[crown & (v > -1.5)] = WOOD; c[((near > .3) & (v > -1.5) | s.kind('forest', 'wood') & (near > .12)) & ~grow(s.houses, 4)] = WOOD      # and the ground between trees that stand close
    c[s.kind('farmland') & ~s.kind('farmyard', 'residential') & ~grow(s.houses, 12) & (c != WOOD)] = FIELD; c[s.kind('water')] = WATER
    c[(grow(s.rails, 3) & (c != GRASS)) | (s.kind('railway') & np.isin(c, (HARD, GRAVEL))) | grow(s.rails, 2)] = BALLAST
    for _ in range(2): votes = np.stack([blur((c == k).astype(np.float32), 1) + 0.12 * (c == k) for k in range(HOUSE)]); c = votes.argmax(0).astype(np.uint8)      # single odd cells go with their neighbours
    c[s.streets] = HARD; c[s.houses] = HOUSE; c[middle()] = 0; return c


def main():
    def need(both): return ~np.logical_and.reduce([s.kind('farmland') & ~grow(s.houses, 20) for s in both])                        # what is surely a field needs no photo
    def write(s):
        c = ground(s); sheet = np.full((TOWN[3] - TOWN[1], TOWN[2] - TOWN[0]), FIELD, np.uint8); i, j = round(A.z0 - TOWN[1]), round(A.x0 - TOWN[0]); sheet[i:i + A.h, j:j + A.w] = c
        head = json.dumps(dict(x=TOWN[0], z=TOWN[1], width=sheet.shape[1], height=sheet.shape[0], classes=NAMES)).encode()
        with gzip.GzipFile(f'data/years/{s.year}-cover-town.gz', 'wb', mtime=0) as f: f.write(head + b'\n' + sheet.tobytes())
        n = np.bincount(c.ravel(), minlength=len(NAMES)); return f"{s.year}: {', '.join(f'{name} {k / n[1:].sum() * 100:.1f}%' for name, k in list(zip(NAMES, n))[1:])}"
    with ThreadPoolExecutor(2) as pool: print('\n'.join(pool.map(write, judge(middle(), need))))


if __name__ == '__main__': test() if sys.argv[1:] == ['test'] else main()
