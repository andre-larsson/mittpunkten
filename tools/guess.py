#!/usr/bin/env python3
"""A first guess at what in today's map was not there in 1998.

    python3 tools/guess.py            (after tools/build-map.mjs and tools/ortho.py)

In:  data/work/features.json          today's buildings, roads and areas, from the map build
     data/work/ortho-1998.gray        the 1998 photo in the game's coordinates
Out: data/years/1998.json             what to leave out, what is unsure, and what a person has decided
     data/work/guess-1998.png         a picture of the guess, to look at

The guess only knows one thing: new estates were built on fields, and a field
is smooth in the photo. So it finds buildings and roads that lie on smooth
ground. It cannot see a house that replaced another house. A person's
decisions in the year file are never changed by this script.
"""
import glob, json, os
import numpy as np
from PIL import Image, ImageDraw

YEAR = 1998
SMOOTH = 9            # below this local contrast, a pixel is "field"
info = json.load(open(f'data/work/ortho-{YEAR}.json'))
feats = json.load(open('data/work/features.json'))
W, H = info['width'], info['height']
photo = np.fromfile(f'data/work/ortho-{YEAR}.gray', np.uint8).reshape(H, W).astype(np.float32)


def box(a, r):
    """Mean over a square of 2r+1 pixels."""
    c = np.cumsum(np.cumsum(np.pad(a, ((r + 1, r), (r + 1, r)), mode='edge'), 0), 1)
    n = 2 * r + 1
    return (c[n:, n:] - c[:-n, n:] - c[n:, :-n] + c[:-n, :-n]) / (n * n)


mean = box(photo, 4)
texture = np.sqrt(np.maximum(box(photo * photo, 4) - mean * mean, 0))      # local contrast over 9 m
gy, gx = np.gradient(photo)
edges = np.hypot(gx, gy)
px = lambda p: (p[0] - info['west'], p[1] - info['north'])


def window(ring, pad):
    xs, zs = zip(*[px(p) for p in ring])
    x0, x1, z0, z1 = int(min(xs)) - pad, int(max(xs)) + pad + 1, int(min(zs)) - pad, int(max(zs)) + pad + 1
    if x0 < 0 or z0 < 0 or x1 >= W or z1 >= H:
        return None
    return x0, z0, x1 - x0, z1 - z0, [(x - x0, z - z0) for x, z in zip(xs, zs)]


def building(b):
    """'gone', 'unsure' or 'there' for one outline."""
    win = window(b['outer'], 8)
    if not win:
        return 'there'
    x0, z0, w, h, pts = win
    near = Image.new('L', (w, h), 0); d = ImageDraw.Draw(near)
    d.polygon(pts, fill=1); d.line(pts + [pts[0]], fill=1, width=13)          # the outline and 6 m around it
    band = Image.new('L', (w, h), 0); ImageDraw.Draw(band).line(pts + [pts[0]], fill=1, width=5)
    near, band = np.asarray(near, bool), np.asarray(band, bool)
    tex = texture[z0:z0 + h, x0:x0 + w][near].mean()
    edge = edges[z0:z0 + h, x0:x0 + w][band].mean()                            # is there a line where the wall is?
    if tex < 15 or (tex < 24 and edge < 8.5):
        return 'gone'
    if tex < 24 and edge < 12:
        return 'unsure'
    return 'there'


soft = box(photo, 1)
PATHS = ('footway', 'path', 'cycleway', 'track', 'steps', 'bridleway', 'platform')
ribbons, shown, plain = {}, {}, set()      # plain: lines that the photos plainly do not show

# A recent photo, if tools/get-recent.mjs has fetched one. It shows where each
# road and path of today's map really lies, so the 1998 photo can be asked
# about that exact place and not about anything within 6 m.
recent = sorted(f for f in glob.glob('data/work/ortho-*.gray') if f != f'data/work/ortho-{YEAR}.gray')
soft_now = box(np.fromfile(recent[-1], np.uint8).reshape(H, W).astype(np.float32), 1) if recent else None
SHIFTS = (-6, -4, -2, 0, 2, 4, 6)


def ribbon_masks(picture, w, x, z):
    """For each sideways shift, where along the line the picture shows a ribbon:
    a strip that is lighter or darker than the ground on BOTH of its sides."""
    dx, dz = np.gradient(x), np.gradient(z); n = np.hypot(dx, dz) + 1e-9
    nx, nz, half = -dz / n, dx / n, w['width'] / 2
    look = lambda off: picture[np.clip(np.round(z + nz * off).astype(int), 0, H - 1), np.clip(np.round(x + nx * off).astype(int), 0, W - 1)]
    masks = []
    for shift in SHIFTS:
        c, l, r = look(shift), (look(shift - half - 3) + look(shift - half - 6)) / 2, (look(shift + half + 3) + look(shift + half + 6)) / 2
        masks.append(np.where(np.sign(c - l) == np.sign(c - r), np.minimum(abs(c - l), abs(c - r)), 0) > 8)
    return np.array(masks)


def longest(mask):
    best = run = 0
    for v in mask:
        run = run + 1 if v else 0; best = max(best, run)
    return best


def ribbon(w, x, z):
    """What the photos show of one line, sampled every metre.
    seen       share of the line that shows as a ribbon in the old photo, within 6 m of the map's line
    seen_open  the same, of the part where trees or deep shadow do not cover the ground
    in_open    how much of the line is in the open
    kept       with a recent photo: of the part that shows today and is in the open,
               the share that shows in the old photo in the same place (within 2 m). Else None.
    gap        with a recent photo: the longest stretch in the open that the old photo does not show, in metres"""
    old = ribbon_masks(soft, w, x, z)
    best = old[int(old.mean(axis=1).argmax())]
    zi, xi = z.astype(int), x.astype(int)
    open_ = ~((soft[zi, xi] < 70) & (texture[zi, xi] > 12))          # dark and rough: trees or deep shadow cover the ground
    out = dict(seen=float(best.mean()), seen_open=float(best[open_].mean()) if open_.sum() > 5 else 1.0, in_open=float(open_.mean()), kept=None, gap=0)
    if soft_now is not None:
        now = ribbon_masks(soft_now, w, x, z); k = int(now.mean(axis=1).argmax())
        if now[k].mean() >= 0.4:                                     # today's photo shows the line, so its place is known
            then = max((old[j] for j in (k - 1, k, k + 1) if 0 <= j < len(SHIFTS)), key=lambda m: m.mean())
            both = now[k] & open_
            if both.sum() >= 15:
                out.update(kept=float(then[both].mean()), gap=longest(open_ & ~then))
    return out


def way(w):
    if w['kind'] == 'rail':
        return 'there'
    line = np.array(w['line']); seg = np.hypot(*np.diff(line, axis=0).T)
    if seg.sum() < 6:
        return 'there'
    t = np.concatenate([[0], np.cumsum(seg)]); s = np.linspace(0, t[-1], int(seg.sum()) + 1)
    x = np.interp(s, t, line[:, 0]) - info['west']; z = np.interp(s, t, line[:, 1]) - info['north']
    inside = (x >= 0) & (z >= 0) & (x < W) & (z < H)
    if inside.sum() < 6:
        return 'there'
    smooth = (texture[z[inside].astype(int), x[inside].astype(int)] < SMOOTH).mean()
    if w['kind'] in ('hedge', 'fence', 'wall', 'retaining_wall'):
        return 'gone' if smooth > 0.7 else 'unsure' if smooth > 0.45 else 'there'
    r = ribbon(w, x[inside], z[inside]); seen, seen_open, kept = r['seen'], r['seen_open'], r['kept']
    ribbons[w['id']] = seen
    # Where the ground can be seen, a road or a path must show. Under trees,
    # in a tunnel or on a bridge it cannot, and short pieces say too little.
    judge = r['in_open'] >= 0.5 and not w.get('level') and seg.sum() >= 30
    if judge:
        shown[w['id']] = seen_open if kept is None else kept
    if judge and seen_open < 0.2:
        plain.add(w['id']); return 'gone'
    if judge and kept is not None and seen_open < 0.42:
        # The two photos side by side: the old photo shows little in the place
        # where the line runs today, and little within 6 m of it. The second
        # part spares a pavement beside a street and a lane in a paved yard,
        # which no photo at 1 m can tell from the paving around them.
        # Only paths and drives are removed on this: a street that does not
        # show where it runs today has most often been moved a little, for a
        # roundabout, and was there all the same.
        if w['kind'] in PATHS and w['kind'] != 'platform' and (kept < 0.2 or (kept < 0.3 and r['gap'] >= 50)):
            plain.add(w['id']); return 'gone'
        if w['kind'] == 'service' and kept < 0.2 and r['gap'] >= 30:
            plain.add(w['id']); return 'gone'
    if w['kind'] in PATHS:                           # a path over a lawn is smooth too, so paths need more to count as gone
        state = 'there' if seen >= 0.5 else 'gone' if smooth > 0.9 else 'unsure' if smooth > 0.6 else 'there'
    elif smooth > 0.7 and seen < 0.5:
        state = 'gone'
    elif seen >= 0.6:
        state = 'there'
    elif seen <= 0.2 and smooth >= 0.45:             # no road to see, and half of it lies in a field
        state = 'gone'
    else:
        state = 'unsure' if smooth > 0.45 else 'there'
    if state != 'there' and judge and kept is not None and kept >= 0.7:
        return 'there'                               # it shows in 1998 in the very place where it runs today
    if state == 'there' and judge and seen_open < 0.32:
        return 'unsure'                              # in the open, and only a third of it shows
    return state


BUILT = ('residential', 'industrial', 'commercial', 'retail', 'parking', 'playground', 'farmyard', 'bicycle_parking')


def area(a):
    if a['kind'] not in BUILT:                        # a lawn or a field is smooth and still there
        return 'there'
    total = smooth = 0
    for ring in a['outers']:
        win = window(ring, 1)
        if not win:
            return 'there'
        x0, z0, w, h, pts = win
        m = Image.new('L', (w, h), 0); ImageDraw.Draw(m).polygon(pts, fill=1); m = np.asarray(m, bool)
        total += m.sum(); smooth += (texture[z0:z0 + h, x0:x0 + w][m] < SMOOTH).sum()
    share = smooth / max(total, 1)
    return 'gone' if share > 0.8 else 'unsure' if share > 0.6 else 'there'


guess = {'buildings': {b['id']: building(b) for b in feats['buildings']},
         'ways': {w['id']: way(w) for w in feats['ways']},
         'areas': {a['id']: area(a) for a in feats['areas']}}

# ---------------------------------------------------------------- what the surroundings say
# The photo alone leaves much unsure. These rules use what is next to a thing.
# They only ever settle something that is unsure, except the first one.

FENCES = ('hedge', 'fence', 'wall', 'retaining_wall')
centre = {b['id']: np.mean(b['outer'], axis=0) for b in feats['buildings']}
cells = {}
for b in feats['buildings']:
    c = centre[b['id']]
    cells.setdefault((int(c[0] // 40), int(c[1] // 40)), []).append(b['id'])


def houses_near(points, reach):
    """The states of the buildings within `reach` metres of any of the points."""
    found = set()
    for q in points:
        for i in range(int((q[0] - reach) // 40), int((q[0] + reach) // 40) + 1):
            for k in range(int((q[1] - reach) // 40), int((q[1] + reach) // 40) + 1):
                for bid in cells.get((i, k), []):
                    if np.hypot(*(centre[bid] - q)) < reach:
                        found.add(bid)
    return [guess['buildings'][bid] for bid in found]


def along(line, step=10):
    line = np.array(line)
    return [a + (b - a) * t for a, b in zip(line[:-1], line[1:]) for t in np.linspace(0, 1, int(np.hypot(*(b - a)) // step) + 2)]


new_share = lambda states: states.count('gone') / len(states)

# 1. A street or a hedge whose houses are all new is new. One that the photo
#    calls new but that lies among old houses is at most unsure.
for w in feats['ways']:
    states = houses_near(along(w['line']), 30)
    if w['kind'] == 'rail' or len(states) < 2:
        continue
    if new_share(states) >= 0.8:                     # but a street that shows clearly was laid out before its houses were built
        if shown.get(w['id'], 0) < 0.7:
            guess['ways'][w['id']] = 'gone' if shown.get(w['id'], 0) < 0.5 else 'unsure'
    elif new_share(states) <= 0.2 and len(states) >= 3 and guess['ways'][w['id']] == 'gone' and w['id'] not in plain:
        guess['ways'][w['id']] = 'unsure'

# 2. An unsure building among new buildings is new.
for b in feats['buildings']:
    if guess['buildings'][b['id']] == 'unsure':
        states = houses_near([centre[b['id']]], 80)          # includes itself
        if len(states) >= 4 and (states.count('gone')) / (len(states) - 1) >= 0.5:
            guess['buildings'][b['id']] = 'gone'

# 3. An unsure building that shares a wall with one that is there is there:
#    one house in a terrace has no edges of its own in the photo.
corner = {}
for b in feats['buildings']:
    for p in b['outer']:
        corner.setdefault(tuple(p), []).append(b['id'])
for _ in range(20):
    moved = False
    for b in feats['buildings']:
        if guess['buildings'][b['id']] == 'unsure' and any(guess['buildings'][o] == 'there' for p in b['outer'] for o in corner[tuple(p)]):
            guess['buildings'][b['id']] = 'there'; moved = True
    if not moved:
        break

# 4. Roads join up. An unsure piece that runs between two roads that are
#    there, or that carries on from one, is there, if the photo shows at
#    least some road along it or it is short. One that only meets new roads
#    is new.
roads = [w for w in feats['ways'] if w['kind'] != 'rail' and w['kind'] not in FENCES]
at = {}
for w in roads:
    for p in w['line']:
        at.setdefault(tuple(p), []).append(w)


length = lambda w: float(np.hypot(*np.diff(np.array(w['line']), axis=0).T).sum())


def heading(w, end):
    a, b = (w['line'][0], w['line'][1]) if end == 0 else (w['line'][-1], w['line'][-2])
    d = np.array(b) - np.array(a)
    return d / (np.hypot(*d) or 1)


def carries_on(w, end, other):
    """Is `other` the same road going on past this end of w?"""
    p = tuple(w['line'][0 if end == 0 else -1])
    if w.get('name') and w.get('name') == other.get('name'):
        return True
    if other['kind'] != w['kind']:
        return False
    for oend in (0, -1):
        if tuple(other['line'][oend]) == p and np.dot(heading(w, end), heading(other, oend)) < -0.82:     # within 35 degrees of straight on
            return True
    return False


for _ in range(20):
    moved = False
    for w in roads:
        if guess['ways'][w['id']] != 'unsure':
            continue
        ends = [[o for o in at[tuple(w['line'][e])] if o is not w] for e in (0, -1)]
        there = [[o for o in group if guess['ways'][o['id']] == 'there'] for group in ends]
        touching = [o for p in w['line'] for o in at[tuple(p)] if o is not w]
        seen, short = ribbons.get(w['id'], 0) >= 0.3, length(w) < 60
        if (there[0] and there[1] and (seen or short)) or (seen and any(carries_on(w, e, o) for e in (0, 1) for o in there[e])):
            guess['ways'][w['id']] = 'there'; moved = True
        elif touching and all(guess['ways'][o['id']] == 'gone' for o in touching):
            guess['ways'][w['id']] = 'gone'; moved = True
    if not moved:
        break

# 5. A short piece that only meets things that are gone is gone with them.
for w in roads:
    if guess['ways'][w['id']] == 'there' and length(w) < 30 and not w.get('level'):
        touching = [o for p in w['line'] for o in at[tuple(p)] if o is not w]
        if touching and all(guess['ways'][o['id']] == 'gone' for o in touching):
            guess['ways'][w['id']] = 'gone'

# 6. What is still unsure goes with the houses around it, if they agree.
for w in feats['ways']:
    if guess['ways'][w['id']] == 'unsure':
        states = houses_near(along(w['line']), 30 if w['kind'] not in FENCES else 20)
        if len(states) >= 2 and new_share(states) >= 0.5:
            guess['ways'][w['id']] = 'gone'
        elif len(states) >= 3 and new_share(states) <= 0.1 and states.count('unsure') <= len(states) / 3 and w['kind'] not in PATHS:
            guess['ways'][w['id']] = 'there'                 # not paths: new paths are laid among old houses all the time
for a in feats['areas']:
    if guess['areas'][a['id']] == 'unsure':
        states = houses_near([q for ring in a['outers'] for q in along(ring, 15)], 25)
        if len(states) >= 2 and new_share(states) >= 0.5:
            guess['areas'][a['id']] = 'gone'
        elif len(states) >= 3 and new_share(states) <= 0.1:
            guess['areas'][a['id']] = 'there'

# 7. Things that were looked at one by one in the photo, kept in a small file.
hints_path = f'data/years/{YEAR}-looked.json'
if os.path.exists(hints_path):
    for i, state in json.load(open(hints_path))['states'].items():
        for kind in guess:
            if i in guess[kind]:
                guess[kind][i] = state

# 8. What agents saw when they went through the whole map sheet by sheet, see tools/looking.py.
agents_path, parts, agents = f'data/years/{YEAR}-agents.json', {}, {}
if os.path.exists(agents_path):
    agents = json.load(open(agents_path)); parts = agents.get('parts', {})
    for i, state in agents['states'].items():
        for kind in guess:
            if i in guess[kind]:
                guess[kind][i] = state

# 9. Things that stood then with another shape, and roads that ran differently, see tools/shapes.py.
shapes_path, then = f'data/years/{YEAR}-shapes.json', {'shapes': {}, 'roads': [], 'gone': [], 'added': [], 'replaced': []}
if os.path.exists(shapes_path):
    then = json.load(open(shapes_path))
    for i in then['gone']:
        for kind in guess:
            if i in guess[kind]:
                guess[kind][i] = 'gone'

# Streets that met the railway in another way than today, see 1998-crossings.json.
cross_path = f'data/years/{YEAR}-crossings.json'
if os.path.exists(cross_path):
    cross = json.load(open(cross_path)); then['roads'] = then['roads'] + [{**r, 'from': 'crossings'} for r in cross['roads']]
    for i in cross['gone']: guess['ways'][i] = 'gone'

path = f'data/years/{YEAR}.json'
old = json.load(open(path)) if os.path.exists(path) else {}
decided = old.get('decided', {})                       # id -> 'gone' or 'there', set by a person
final = lambda kind: {i: decided.get(i, g) for i, g in guess[kind].items()}
# 10. Areas that were looked at more closely, with sharper photos of the years around, see tools/closer.mjs.
closer_path, closer = f'data/years/{YEAR}-closer.json', {'shapes': {}, 'added': [], 'ask': {}}
if os.path.exists(closer_path):
    closer = json.load(open(closer_path))
    then['shapes'].update(closer['shapes']); then['added'] += closer['added']

# 11. Garages and sheds that only the building register has. tools/outbuildings.py has judged them, with a measure of their own.
shed_path = f'data/years/{YEAR}-outbuildings.json'
if os.path.exists(shed_path):
    for b in json.load(open(shed_path))['buildings']:
        if b['id'] in guess['buildings']: guess['buildings'][b['id']] = 'there' if b['stood'] else 'gone'

# 12. Houses that were left out by mistake: the plan of 1984 has them, or the photos of 1973 and 2004 show the same roof. See 1998-plan84.json.
plan_path = f'data/years/{YEAR}-plan84.json'
if os.path.exists(plan_path):
    plan = json.load(open(plan_path)); then['replaced'] = then['replaced'] + plan['replaced']
    for i in plan['there']: guess['buildings'][i] = 'there'

# What the closer look (10) found to be newer. It comes after the rest, because somebody has gone through these one by one.
for i in closer.get('gone', {}):
    guess[next((kind for kind in guess if i in guess[kind]), 'ways')][i] = 'gone'                                   # ditches are in none of the lists

# What to ask a person. A thing is asked about once: an answer that keeps it as it is is an answer too.
to_ask = {**{i: 'two looks at the photo did not agree' for i in agents.get('split', []) if i not in decided},
          **{i: f"you set \"{'not there' if decided[i] == 'gone' else 'there'}\", the photo was read as \"{'not there' if s == 'gone' else 'there'}\""
             for i, s in agents.get('against_a_person', {}).items() if decided.get(i) not in (None, s)},
          **{i: why for i, why in closer['ask'].items() if decided.get(i) == 'there'}}
# Buildings where the laser scans and the photos of other years speak against 1998.
laser_path = f'data/years/{YEAR}-laser.json'
if os.path.exists(laser_path):
    to_ask.update({i: why for i, why in json.load(open(laser_path))['ask'].items() if final('buildings').get(i) != 'gone'})
asked = set(old.get('asked', []))
layer = {
    'year': YEAR,
    'about': 'What to leave out of the map of today to get the town of this year. "gone" is used by the build. '
             '"unsure" is guessed and not yet looked at. "decided" is what a person has set, and wins over the guess. '
             '"added" is buildings that stood then and that the map of today lacks. "parts" is lines that were there on a part of their length: '
             'the squares (x, z, size in metres) where they were not. "check" is what the review page asks a person to look at. "shapes" is things that stood then with another outline or course, "roads" is roads that the map of today lacks, "dropped" is drawings that a person has taken away again. Ids are OpenStreetMap ids: w for way, r for relation.',
    'source': 'Aerial photo 1998, Lantmäteriet (CC BY 4.0), compared with OpenStreetMap of 2026-12-23',
    'gone': {k: sorted(i for i, s in final(k).items() if s == 'gone') for k in guess},
    'unsure': sorted(i for k in guess for i, s in final(k).items() if s == 'unsure'),
    'decided': decided,
    'added': [a for a in old.get('added', []) if a.get('from') not in ('shape check', 'closer look') and a['id'] not in then['replaced']] + [a for a in then['added'] if f"added-{a['id']}" not in old.get('dropped', [])],
    'parts': {i: q for i, q in parts.items() if i not in decided},
    'shapes': {**{i: s for i, s in then['shapes'].items() if i not in old.get('dropped', [])}, **{i: s for i, s in old.get('shapes', {}).items() if s.get('from') == 'hand'}},
    'roads': [r for r in then['roads'] if r['id'] not in old.get('dropped', [])] + [r for r in old.get('roads', []) if r.get('from') == 'hand'],
    'dropped': old.get('dropped', []),
    'grounds': closer.get('grounds', []),
    'check': {i: why for i, why in to_ask.items() if i not in asked or i in old.get('check', {})},
    'asked': sorted(asked | set(to_ask)),
}
os.makedirs('data/years', exist_ok=True)
json.dump(layer, open(path, 'w'), ensure_ascii=False, indent=1)

# A picture of the result: red is left out, yellow is unsure.
scale = 0.25
im = Image.fromarray(photo.astype(np.uint8)).convert('RGB').resize((int(W * scale), int(H * scale)), Image.LANCZOS)
d = ImageDraw.Draw(im)
P = lambda p: ((p[0] - info['west']) * scale, (p[1] - info['north']) * scale)
RED, YELLOW = (255, 60, 60), (255, 220, 0)
states = {k: final(k) for k in guess}
for w in feats['ways']:
    s = states['ways'][w['id']]
    d.line([P(p) for p in w['line']], fill=RED if s == 'gone' else YELLOW if s == 'unsure' else (60, 170, 255), width=1)
for b in feats['buildings']:
    s = states['buildings'][b['id']]
    if s != 'there':
        d.polygon([P(p) for p in b['outer']], fill=RED if s == 'gone' else YELLOW)
im.save(f'data/work/guess-{YEAR}.png')

# A decision by hand always wins, but a slip of the mouse is a decision too.
for i, state in decided.items():
    if state == 'gone' and shown.get(i, 0) >= 0.9:
        print(f'check {i}: set to "not there" by hand, but the photo shows it clearly')
    if state == 'there' and i in plain:
        print(f'check {i}: set to "there" by hand, but the photo does not show it')

for k in guess:
    v = list(final(k).values())
    print(f'{k:10} {len(v):5} today   {v.count("gone"):4} left out   {v.count("unsure"):4} unsure')
print(f'{len(decided)} decided by a person. Wrote {path} and data/work/guess-{YEAR}.png')
