#!/usr/bin/env python3
"""The trees of 1998 and 2026 outside the centre, from the photos alone: the laser scans that we have end a kilometre from the station.

    python3 tools/outer-trees.py          (after tools/ortho.py and tools/build-map.mjs)
    python3 tools/outer-trees.py test     learns on one half of the centre and counts trees on the other, where the laser knows them

Out: data/years/<year>-trees-outside.json     [x, z, height, crown radius, where from]

What a tree looks like in each photo is learned in the centre, from the trees that the laser found, and what a field looks like from the farmland. A tall tree leans away from the
middle of the photo, so its crown is a metre or two from its foot. How much is measured in the centre, and taken off again.
The photo of 2026 is from April, before the leaves, and that of 1998 is grey. So each photo helps the other: a tree that both show is
more likely to be one. A tree that stands in both years keeps its place and has grown. Heights follow from how wide the crown is.
"""
import json, os, sys
from concurrent.futures import ThreadPoolExecutor
os.environ.setdefault('OPENBLAS_NUM_THREADS', '1')                    # the steps are so small that more threads only wait for each other
import numpy as np
from cover import Learner, blur, crowns, grow, pairs, peaks, rough, shrink
from detail import Ortho

YEARS, REACH = (1998, 2026), 1000                                       # the centre: metres from the station
LEAST = {1998: 1.6, 2026: 1.5}                                          # how sure the photo must be of a tree
YOUNG = {1998: [[[-640, 1845], [-600, 1824], [-575, 1845], [-540, 1840], [-508, 1815], [-530, 1885], [-572, 2005], [-630, 2080], [-655, 1955], [-640, 1900]]]}    # a wood that had just been planted: rows of small trees, by eye
A = Ortho()


def widest(v, n):
    """The highest value within n cells, sideways and up and down."""
    for axis in (0, 1):
        reach = 1
        while reach < 2 * n + 1: step = min(reach, 2 * n + 1 - reach); v = np.maximum(v, np.roll(v, -step, axis)); reach += step
        v = np.roll(v, n, axis)
    return v


class Year:
    def __init__(self, year):
        self.year = year; t = json.load(open(f'data/work/town-{year}.json')); self.known = json.load(open(f'data/years/{year}-trees.json'))
        self.houses = A.paint([b['rings'] for b in t['buildings']]); self.roads = A.lines(t['roads']); self.rails = A.lines([dict(line=l, width=3) for l in t['rails']])
        self.kind = lambda *names: A.paint([[o] for _, kind, o in t['areas'] if kind in names]); self.x = np.stack(self.features(A.photo(year)), -1).astype(np.float32)
        self.shut = grow(self.houses, 1) | self.roads | grow(self.rails, 2)
        # The centre has no crops, and their rows look a little like trees. Of the farmland around the town only a few hundredths are trees, so a
        # sample of it can teach what is no tree. The few trees in it do no harm.
        self.crops = self.kind('farmland') & ~middle() & (np.random.default_rng(1).random((A.h, A.w)) < .2)

    def features(self, pic):
        g = pic.astype(np.float32) if pic.ndim == 2 else pairs(pic).mean(-1); self.grey = g
        out = [g, blur(g, 1), blur(g, 3), rough(g, 1), rough(g, 3), rough(g, 6), blur(g, 1) - blur(g, 6), blur(g, 2) - blur(g, 14), blur(g, 6)]
        if pic.ndim == 2: return out
        p = pairs(pic); s = p.sum(-1) + 1; green, warm = (2 * p[..., 1] - p[..., 0] - p[..., 2]) / s, (p[..., 0] - p[..., 2]) / s; fine = pairs(rough(pic.astype(np.float32).mean(-1), 1))
        return out[:-1] + [blur(v, n) for v, ns in ((fine, (1, 3)), (green, (1, 4)), (warm, (1, 4))) for n in ns]

    def lesson(self, lean, others):
        """Where the crowns are in the photo of the centre, and where there is surely none."""
        self.lean = lean; tall, near = (np.zeros((A.h, A.w), bool) for _ in range(2)); y, q = np.ogrid[-10:11, -10:11]; d = np.hypot(y, q)
        for own, trees in ((True, self.known['trees']), (False, others)):
            for x, z, h, r, _ in trees:
                i, j = int(z - A.z0 + lean[0]), int(x - A.x0 + lean[1]); part = np.s_[i - 10:i + 11, j - 10:j + 11]; near[part] |= d < r + 1.5
                if own and h > 5: tall[part] |= d < max(1, r * .75)
        self.yes, self.no = tall & ~self.shut, ~near & ~grow(self.houses, 1)

    def learn(self, x, where, part=np.s_[:, :]):
        """Points for (+) or against (-) a tree in every cell of a part of the town, learned where it says."""
        i = np.flatnonzero((((self.yes | self.no) & where) | self.crops).ravel()); flat = x.reshape(-1, x.shape[-1]); teach = Learner(flat[i], (self.yes & ~self.crops).ravel()[i], hidden=32, rounds=3000)
        out = np.full((A.h, A.w), -4, np.float32); room = x[part]; out[part] = teach(room.reshape(-1, x.shape[-1])).reshape(room.shape[:2]); return out

    def felled(self):
        """Trees of 1998 that are gone in 2026 have only the grey photo to speak for them. In a field, or far from any house, it is believed
        only where the spot is darker than the ground on both sides of it. Else every dark field, or its edge, would be full of trees."""
        g = blur(self.grey, 1); open_ = self.kind('farmland') | ~grow(self.houses, 30); dark = -widest(-widest(g, 20), 20) - g > 16
        mean = (self.points + self.alone) / 2
        self.points = np.where(open_, np.where(dark, np.maximum(self.points, mean) + .8, np.minimum(self.points, mean) - .4), np.maximum(self.points - .4, mean))

    def leans(self, points, where):
        """How far south and east of its foot a tall tree has its crown, in cells."""
        c = np.clip(blur(points, 1), -4, 4); feet = [(int(z - A.z0), int(x - A.x0)) for x, z, h, _, _ in self.known['trees'] if h > 9]; i, j = np.array([f for f in feet if where[f]]).T
        return max(((c[i + a, j + b].sum(), a, b) for a in range(-6, 7) for b in range(-6, 7)))[1:]


CENTRE = np.s_[int(-REACH - A.z0):int(REACH - A.z0), int(-REACH - A.x0):int(REACH - A.x0)]


def judge(where, part):
    """Points for a tree in a part of the town, for both years, learned where it says."""
    with ThreadPoolExecutor(2) as pool:
        both = list(pool.map(Year, YEARS)); each = list(zip(both, both[::-1]))
        def alone(two): s, other = two; s.lesson((0, 0), other.known['trees']); s.lesson(s.leans(s.learn(s.x, where, CENTRE), where), other.known['trees']); s.alone = s.learn(s.x, where, part)
        def helped(two):
            s, other = two; o = np.roll(np.clip(other.alone, -6, 6), np.subtract(s.lean, other.lean), (0, 1))
            s.points = s.learn(np.concatenate([s.x, np.stack([s.alone, blur(o, 1), blur(o, 3)], -1)], -1), where, part)
        list(pool.map(alone, each)); list(pool.map(helped, each))
    both[0].felled(); return both


def find(s, where, wood=None):
    """Crowns that stand alone: row, column and radius."""
    v = np.where(s.shut | ~where, -4, blur(s.points, 1)); least = LEAST[s.year]
    if wood is not None: v[wood] = -4
    spot = grow(shrink(v > least, 1), 1) & (v > least - .4); tops = peaks(np.where(spot, blur(v, 1) + 4, 0), 3.6 + least, lambda t: 3.5); own = crowns(tops, v, spot, lambda t: 5); size = np.bincount(own[own >= 0], minlength=len(tops))
    return [(a, b, np.sqrt(n / np.pi)) for (a, b), n in zip(tops, size) if n >= 9]


def middle(): z, x = np.ogrid[:A.h, :A.w]; return (abs(z + A.z0 + .5) < REACH) & (abs(x + A.x0 + .5) < REACH)


def test():
    west = middle(); west[:, int(-A.x0):] = False
    for name, where in (('west', west), ('east', middle() & ~west)):
        print(f'learned in the {name}'); rest = middle() & ~where
        for s in judge(where, CENTRE):
            f = np.array([(a - s.lean[0], b - s.lean[1]) for a, b, _ in find(s, rest)], float); k = np.array([(z - A.z0, x - A.x0, r) for x, z, h, r, _ in s.known['trees'] if h > 5 and rest[int(z - A.z0), int(x - A.x0)]])
            close = np.hypot(f[:, None, 0] - k[None, :, 0], f[:, None, 1] - k[None, :, 1]) < np.maximum(4, k[:, 2] + 1); print(f'   {s.year}: {len(f)} found where the laser has {len(k)}. {100 * close.any(1).mean():.0f}% of them are trees, and {100 * close.any(0).mean():.0f}% of the trees are found')


def older(h, years):
    """The height of a tree `years` later, the other way round from tools/cover-year.py."""
    return 27 * (1 - np.exp((32 * np.log(1 - min(h, 25.5) / 27) - years) / 32))


def trees(s):
    """The trees of one year outside the centre: x, z, height, radius. What is chance comes from where a tree stands, so it is the same every time."""
    k = s.known['trees']; fit = np.polyfit([t[3] for t in k], [t[2] for t in k], 1)                 # how high a tree is for its crown
    out = ~grow(middle(), 30) & ~s.kind('water', 'pitch', 'cemetery', 'grave_yard'); out[:5] = out[-5:] = out[:, :5] = out[:, -5:] = False; wood = s.kind('forest', 'wood') & out; young = A.paint([[o] for o in YOUNG.get(s.year, [])]); all_ = []
    def add(i, j, high, r):
        if young[i, j]: high, r = 2.5 + high / 20, .9
        all_.append([round(float(A.x0 + j + .5 - s.lean[1]), 1), round(float(A.z0 + i + .5 - s.lean[0]), 1), float(high), round(float(r), 1)])
    luck = lambda i, j: np.random.default_rng(int(i) * 7919 + int(j)).random(2)
    # In a wood every crown touches the next. There the light tops are taken, wherever it is not a clearing. In summer (1998) a clearing is pale.
    full = blur(s.grey, 3) < 85 if s.year == 1998 else blur(s.points, 3) > 0
    for i, j in peaks(np.where(wood & ~s.shut & full, 1 + blur(s.grey, 1) / 256, 0), 1, lambda t: 6.5): q = luck(i, j); add(i, j, 11 + 7 * q[0], 3 + 1.2 * q[1])
    for i, j, r in find(s, out, wood): add(i, j, np.clip(np.polyval(fit, r) * (.85 + .3 * luck(i, j)[0]), 4, 24), min(6, r))
    return all_


def main():
    both = judge(middle(), np.s_[:, :]); then, now = map(trees, both); a, b = (np.array([t[:2] for t in v]) for v in (then, now)); same = 0
    for t, p in zip(then, a):                                          # the same tree in both: one place, and it has grown
        d = np.hypot(*(b - p).T); i = int(d.argmin())
        if d[i] < 3: t[:2] = now[i][:2]; now[i][2] = max(now[i][2], older(t[2], 28)); now[i][3] = max(now[i][3], t[3]); same += 1
    for s, list_ in zip(both, (then, now)):
        json.dump(dict(about=f'Trees of {s.year} outside the centre by tools/outer-trees.py: [x, z, height, crown radius, seen by]. Read from the aerial photos of 1998 and 2026, © Lantmäteriet, CC BY 4.0. Heights are guessed from how wide the crown is.',
            trees=[[*t[:2], round(t[2], 1), t[3], 'photo'] for t in list_]), open(f'data/years/{s.year}-trees-outside.json', 'w'), ensure_ascii=False, separators=(',', ':'))
        print(f'{s.year}: {len(list_)} trees. The crowns lean {s.lean[1]} m east and {s.lean[0]} m south')
    print(f'{same} stand in both years')


if __name__ == '__main__': test() if sys.argv[1:] == ['test'] else main()
