#!/usr/bin/env python3
"""Finds things that stood in 1998 with another shape than today, see tools/shapes.md.

    python3 tools/shapes.py pages                                    pages of everything the game keeps, and lists for agents
    python3 tools/shapes.py look <out.jpg> <label> ...               some of them large, with a ruler
    python3 tools/shapes.py draw <out.jpg> <answer.json> <label> ... the same with the drawn shape
    python3 tools/shapes.py check <answer.json>                      is the answer complete and sound?
    python3 tools/shapes.py places                                   pictures of the places where roads ran differently
    python3 tools/shapes.py roads <out.jpg> <answer.json> <place>    one place with the drawn roads
    python3 tools/shapes.py apply [<label> ...]                      write data/years/1998-shapes.json, without the labels given. Run guess.py after it.
"""
import glob, json, math, os, sys
from collections import Counter, defaultdict
from multiprocessing import Pool
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import closeup
from closeup import S, closeups, view_of
from looking import size_of, overlap

ROOT = 'data/work/shapes'
ROOM, CAP = 16, 260                        # of the views with a ruler
BY = {t['id']: t for t in S.things}
shape = lambda i: [BY[i]['line']] if 'line' in BY[i] else BY[i]['rings']
closed = lambda i: 'rings' in BY[i]
name = lambda i: BY[i]['kind'] if BY[i]['type'] != 'building' else 'building'


def load():
    return json.load(open(f'{ROOT}/labels.json'))


def pages(agents=14):
    layer = json.load(open('data/years/1998.json')); gone = {i for k in layer['gone'].values() for i in k}
    keep = [t for t in S.things if t['id'] not in gone and (t['type'] == 'area' or t['type'] == 'building' and size_of(t['rings'][0]) >= 40)]
    extent = lambda t: max(np.ptp(np.array([p for r in t['rings'] for p in r]), axis=0))
    place = lambda t: (round(t['at'][0][1] / 200), round(t['at'][0][0] / 200), t['at'][0][1])        # neighbours together
    small, large = sorted((t for t in keep if extent(t) <= 45), key=place), sorted((t for t in keep if extent(t) > 45), key=place)
    os.makedirs(ROOT, exist_ok=True)
    for f in glob.glob(f'{ROOT}/p*.jpg'): os.remove(f)
    labels, jobs, lists, n = {}, [], defaultdict(list), 0
    for group, per, size, cols in ((small, 21, 206, 3), (large, 12, 310, 2)):
        for k in range(0, len(group), per):
            page, want = f'p{len(jobs):03}', []
            for t in group[k:k + per]:
                labels[f'a{n:04}'] = t['id']; want.append((f'a{n:04} {name(t["id"])}', t['rings'], True)); n += 1
            jobs.append((want, f'{ROOT}/{page}.jpg', size, cols, False, 12, CAP)); lists['a'].append((page, want))
    with Pool(max(1, (os.cpu_count() or 2) // 2)) as pool:
        pool.starmap(closeups, jobs)
    json.dump(labels, open(f'{ROOT}/labels.json', 'w'))
    # a page of large things takes about as long as one of small things
    turns = [lists['a'][k * len(lists['a']) // agents:(k + 1) * len(lists['a']) // agents] for k in range(agents)]
    for k, turn in enumerate(turns):
        with open(f'{ROOT}/list-{k:02}.txt', 'w') as f:
            for page, want in turn:
                f.write(f"{os.path.abspath(f'{ROOT}/{page}.jpg')}   {want[0][0].split()[0]} to {want[-1][0].split()[0]}\n")
    print(len(small), 'small and', len(large), 'large things on', len(lists['a']), 'pages;', len(turns), 'lists')


def drawn(label, a, i):
    """The answer's shape in map coordinates, or None."""
    x, z, _ = view_of(shape(i), ROOM, CAP)
    put = lambda q: [[round(x + p[0], 1), round(z + p[1], 1)] for p in q]
    return put(a['outer']) if 'outer' in a else None


def look(out, names, answer=None):
    labels, want = load(), []
    for n in names:
        i = labels[n]; x, z, half = view_of(shape(i), ROOM, CAP)
        extra = []
        if answer and n in answer and (q := drawn(n, answer[n], i)): extra = [[q]]
        want.append((f'{n} {name(i)}', shape(i), closed(i), *extra))
        if not answer: print(n, f'view {2 * half:.0f} m, map outline:', [[round(float(p[0] - x), 1), round(float(p[1] - z), 1)] for p in shape(i)[0]])
    closeups(want, out, 420, 1 if len(want) < 2 else 2, True, ROOM, CAP)
    print('wrote', out)


def check(path):
    answer, labels, found = json.load(open(path)), load(), []
    number = os.path.basename(path).split('.')[0]
    wanted = [os.path.basename(l.split('.jpg')[0]) for l in open(f'{ROOT}/list-{number}.txt')]
    if missing := sorted(set(wanted) - set(answer.get('pages', []))): found.append(f'pages not looked at: {missing}')
    for n, a in answer.get('changed', {}).items():
        if n not in labels: found.append(f'{n}: no such label'); continue
        ok = ('smaller', 'larger', 'different', 'not_there')
        v = a.get('verdict')
        if v not in ok: found.append(f'{n}: verdict must be one of {ok}'); continue
        need = None if v == 'not_there' else 'outer'
        if need and need not in a: found.append(f'{n}: "{need}" is missing'); continue
        if need == 'outer':
            q, i = drawn(n, a, labels[n]), labels[n]
            if len(q) < 3: found.append(f'{n}: fewer than three corners'); continue
            now, then = size_of(shape(i)[0]), size_of(q)
            if overlap(q, shape(i)[0]) < 0.3: found.append(f'{n}: the drawn shape hardly touches the outline: are the numbers metres from the top left corner of the view that "look" gives?')
            if v == 'smaller' and then > now * 0.97: found.append(f'{n}: "smaller", but the drawn shape has {then:.0f} m² and the outline {now:.0f} m²')
            if v == 'larger' and then < now * 1.03: found.append(f'{n}: "larger", but the drawn shape has {then:.0f} m² and the outline {now:.0f} m²')
    return found


# ---------------------------------------------------------------- roads: a place at a time

# Sheets on which the first look saw a road or a path of 1998 that the map lacks.
LACKING = ('s076', 's289', 's311', 's393', 's416', 's465', 's708', 's743', 's744', 's774')


def places():
    layer = json.load(open('data/years/1998.json')); gone = {i for k in layer['gone'].values() for i in k}
    ways = [t for t in S.things if t['type'] == 'way' and t['id'] not in gone]
    reshaped = [i for i in json.load(open('data/years/1998-agents.json'))['reshaped'] if i not in gone]
    boxes = []
    for i in reshaped:
        P = np.array(BY[i]['line']); boxes.append([*P.min(0), *P.max(0)])
    joined = True
    while joined:                                      # pieces of one junction belong together
        joined = False
        for a in range(len(boxes)):
            for b in range(a + 1, len(boxes)):
                A, B = boxes[a], boxes[b]; both = [min(A[0], B[0]), min(A[1], B[1]), max(A[2], B[2]), max(A[3], B[3])]
                if A[0] < B[2] + 25 and B[0] < A[2] + 25 and A[1] < B[3] + 25 and B[1] < A[3] + 25 and max(both[2] - both[0], both[3] - both[1]) < 280:
                    boxes[a] = both; del boxes[b]; joined = True; break
            if joined: break
    index = {s['sheet']: s for s in json.load(open('data/work/sheets/index.json'))}
    squares = [((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, min(300, max(130, max(b[2] - b[0], b[3] - b[1]) + 70))) for b in boxes]
    squares += [(index[n]['x'] + index[n]['side'] / 2, index[n]['z'] + index[n]['side'] / 2, index[n]['side'] - 2 * S.MARGIN) for n in LACKING]
    S.OUT = f'{ROOT}/places'; os.makedirs(S.OUT, exist_ok=True)
    jobs = []
    for k, (x, z, size) in enumerate(squares):
        corner = (x - size / 2, z - size / 2); here = [(t, p) for t in ways if (p := S.inside(t, *corner, size))]
        jobs.append((f'j{k:02}', *corner, size, here))
    with Pool(max(1, (os.cpu_count() or 2) // 2)) as pool:
        views = pool.starmap(S.draw, jobs)
    for v in views: v['asked'] = [i['n'] for i in v['items'] if i['id'] in reshaped]
    json.dump({v['sheet']: v for v in views}, open(f'{S.OUT}/index.json', 'w'))
    for k in range(3):                                # a list for each of three agents: r0 to r2
        with open(f'{S.OUT}/r{k}.txt', 'w') as f:
            for v in views[k * len(views) // 3:(k + 1) * len(views) // 3]:
                f.write(f"{os.path.abspath(S.OUT)}/{v['sheet']}.jpg   {v['sheet']}, {v['side']:.0f} m: {', '.join(str(i['n']) + ' ' + i['kind'] for i in v['items']) or 'no lines'}. "
                        + (f"Said to have run differently: {v['asked']}\n" if v['asked'] else 'A road or path of 1998 is said to be missing here.\n'))
    for v in views: print(v['sheet'], f"{v['side']:.0f} m", 'asked about', v['asked'], '| all:', ', '.join(f"{i['n']} {i['kind']}" for i in v['items']))


def roads(out, answer, place):
    from PIL import Image, ImageDraw
    v = json.load(open(f'{ROOT}/places/index.json'))[place]; a = json.load(open(answer))[place]; side, k = v['side'], 900 / v['side']
    old = S.photo_old(v['x'], v['z'], side).resize((900, 900), Image.LANCZOS); marked = old.copy(); d = ImageDraw.Draw(marked)
    P = lambda q: [(p[0] * k, p[1] * k) for p in q]
    for i in v['items']:
        d.line(P([[p[0] - v['x'], p[1] - v['z']] for p in BY[i['id']]['line']]), fill=(255, 60, 60) if i['n'] in a.get('drop', []) else (255, 225, 0), width=1)
    for q in a.get('roads', []): d.line(P(q['line']), fill=(0, 225, 255), width=2)
    page = Image.new('RGB', (1806, 900)); page.paste(old, (0, 0)); page.paste(marked, (906, 0)); page.save(out, quality=92); print('wrote', out)


def check_roads(path):
    index, answer, found = json.load(open(f'{ROOT}/places/index.json')), json.load(open(path)), []
    wanted = [w.split(',')[0].split()[-1] for w in open(path.replace('.json', '.txt'))]
    for n in wanted:
        v, a = index[n], answer.get(n)
        if a is None: found.append(f'{n}: no answer'); continue
        if extra := set(a.get('drop', [])) - {i['n'] for i in v['items']}: found.append(f'{n}: no such number {sorted(extra)}')
        for q in a.get('roads', []):
            if q.get('kind') not in KINDS: found.append(f"{n}: kind must be one of {', '.join(KINDS)}")
            if len(q.get('line', [])) < 2 or any(not -2 <= c <= v['side'] + 2 for p in q['line'] for c in p): found.append(f'{n}: a line needs two points or more, all inside the view')
    return found


KINDS = ('primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'service', 'track', 'cycleway', 'footway', 'path')


# ---------------------------------------------------------------- putting it into the 1998 layer

def to_line(p, line):
    """How far the points p (n x 2) are from a line."""
    best = np.full(len(p), 1e9)
    for a, b in zip(line, line[1:]):
        a, d = np.array(a, float), np.array(b, float) - a; u = np.clip(((p - a) @ d) / max(d @ d, 1e-9), 0, 1)
        best = np.minimum(best, np.hypot(*(p - a - u[:, None] * d).T))
    return best


def along(line, step=2):
    return np.concatenate([np.array(a) + (np.array(b) - a) * np.linspace(0, 1, max(2, int(math.dist(a, b) // step) + 1))[:, None] for a, b in zip(line, line[1:])])


def joined_parts(outline, then):
    """The parts that stood beside today's outline, if the outline itself was all there. Else None."""
    from looking import in_ring
    ring = outline + outline[:1]; P = np.array(outline)
    if not (in_ring(P, then) | (to_line(P, then + then[:1]) < 1)).all(): return None
    off = to_line(np.array(then), ring) > 1; n = len(then)
    if off.all() or not off.any(): return None
    start = next(i for i in range(n) if not off[i]); parts, run = [], []
    for k in range(start, start + n + 1):
        q = then[k % n]
        if off[k % n]: run.append(q)
        elif run:
            parts.append([before] + run + [q]); run = []
        if not off[k % n]: before = q
    return [q for q in parts if len(q) >= 3]


def follow(line, kept, view):
    """Carries a drawn road on where the picture cut it off, as long as the 1998 photo shows a road."""
    pic = np.asarray(S.old).astype(np.float32); H, W = pic.shape
    def light(p): x, z = int(round(p[0] - S.OLD['west'])), int(round(p[1] - S.OLD['north'])); return pic[max(0, z - 1):z + 2, max(0, x - 1):x + 2].mean() if 3 < x < W - 3 and 3 < z < H - 3 else None
    def shows(p, d):                                 # lighter than the ground on both sides
        side = np.array([-d[1], d[0]]); c = light(p); l, r = light(p - side * 6), light(p + side * 6)
        return -99 if None in (c, l, r) else min(c - l, c - r)
    edge = lambda p: min(p[0] - view['x'], p[1] - view['z'], view['x'] + view['side'] - p[0], view['z'] + view['side'] - p[1]) < 4
    for end in (0, -1):
        if not edge(line[end]): continue
        pts = [np.array(q, float) for q in (line if end else line[::-1])]; went, poor = [], 0
        d = pts[-1] - pts[-2]; d /= np.hypot(*d); p = pts[-1]
        for _ in range(250):
            options = []
            for turn in np.radians((-20, -12, -6, 0, 6, 12, 20)):
                e = np.array([d[0] * math.cos(turn) - d[1] * math.sin(turn), d[0] * math.sin(turn) + d[1] * math.cos(turn)])
                options.append((np.mean([shows(p + e * m, e) for m in (4, 8, 12)]) - abs(turn) * 8, e))
            score, e = max(options, key=lambda o: o[0]); d = e; p = p + d * 4; poor = 0 if score > 14 else poor + 1; went.append(p)
            if poor >= 4: went = went[:-4]; break
            if len(went) > 4 and np.hypot(*(kept - p).T).min() < 4.5: break
        if len(went) >= 4:
            more = [[round(float(q[0]), 1), round(float(q[1]), 1)] for q in went[::4] + went[-1:]]
            line = line + more if end else more[::-1] + line
    return line


# Seen by eye: roads (place, which) that must not be carried on, because a yard or trees led it astray, and one that only repeats a street.
STOP = {('j01', 2), ('j03', 6), ('j06', 4), ('j18', 4)}
REPEATS = {('j02', 4)}


def apply(leave_out=()):
    labels = load(); layer = json.load(open('data/years/1998.json')); decided = layer['decided']; gone = {i for k in layer['gone'].values() for i in k}
    found = {}
    for f in sorted(glob.glob(f'{ROOT}/[01][0-9].json')): found.update(json.load(open(f))['changed'])
    shapes, out, added, count = {}, [], [], Counter()
    others = [a for a in layer['added'] if a.get('from') != 'shape check']; replaced = set()
    for n, a in sorted(found.items()):
        i = labels[n]
        if n in leave_out: count['left out by me'] += 1; continue
        if a['verdict'] == 'not_there':
            if decided.get(i) != 'there': out.append(i); count['not there'] += 1
            continue
        q = drawn(n, a, i); parts = joined_parts(BY[i]['rings'][0], q) if a['verdict'] == 'larger' and BY[i]['type'] == 'building' else None
        if parts is not None and all(12 <= size_of(z) <= 110 for z in parts):
            for z in parts:                                # a joined garage: low, and its own building
                if any(math.dist(z[0], o['outer'][0]) < 120 and overlap(z, o['outer']) > 0.3 for o in others): count['part drawn before'] += 1; continue
                added.append(dict(id=5000 + len(added), kind='garage', outer=z, what='part joined to the building beside it', today=True, **{'from': 'shape check'})); count['joined parts'] += 1
            continue
        shapes[i] = {'outer': q, 'from': 'shape check'}; count[f"{a['verdict']} {BY[i]['type']}"] += 1
        for o in others:                                   # a loose drawing of the same building is not needed any more
            if BY[i]['type'] == 'building' and math.dist(q[0], o['outer'][0]) < 200 and overlap(q, o['outer']) > 0.4: replaced.add(o['id'])
    index = json.load(open(f'{ROOT}/places/index.json')); answers = {}
    for f in glob.glob(f'{ROOT}/places/r[0-9].json'): answers.update(json.load(open(f)))
    for n, a in answers.items():
        out += [i['id'] for i in index[n]['items'] if i['n'] in a.get('drop', []) and decided.get(i['id']) != 'there']
    kept = np.concatenate([along(t['line'], 3) for t in S.things if t['type'] == 'way' and t['id'] not in gone and t['id'] not in out])
    roads, twice = [], 0
    for n in sorted(answers):
        v = index[n]
        for k, q in enumerate(answers[n].get('roads', [])):
            if (n, k) in REPEATS: continue
            line = [[round(v['x'] + x, 1), round(v['z'] + z, 1)] for x, z in q['line']]
            longer = line if (n, k) in STOP else follow(line, kept, v)
            p = along(longer); near = np.min([to_line(p, o['line']) for o in roads], axis=0) if roads else np.full(len(p), 99.0)
            if (near < 5).mean() > 0.7: twice += 1; continue
            if (near < 5).any() and longer is not line:    # the end of it was drawn from another picture
                p = p[near >= 5]; longer = [[round(float(x), 1), round(float(z), 1)] for x, z in p[::6]] + [[round(float(p[-1][0]), 1), round(float(p[-1][1]), 1)]]
            kept = np.concatenate([kept, along(longer, 3)])
            roads.append(dict(id=f'{n}-{len(roads)}', kind=q['kind'], line=longer, **{'from': 'shape check'}))
    json.dump({'about': 'Things that stood in 1998 with another shape than today, drawn by agents from the 1998 photo and looked through once more, see tools/shapes.py. '
                        '"gone" is lines of today that ran elsewhere then, "roads" is how they ran and roads that are gone, "added" is parts joined to a building.',
               'shapes': shapes, 'gone': sorted(set(out)), 'roads': roads, 'added': added, 'replaced': sorted(replaced)}, open('data/years/1998-shapes.json', 'w'), indent=1)
    long = lambda q: sum(math.dist(a, b) for a, b in zip(q, q[1:]))
    print(len(shapes), 'things in their 1998 shape;', dict(count)); print(len(set(out)), 'things out;', len(roads), f'roads drawn, {sum(long(o["line"]) for o in roads) / 1000:.1f} km,', twice, 'drawn twice;', len(replaced), 'loose drawings replaced')


if __name__ == '__main__':
    what = sys.argv[1]
    if what == 'pages': pages()
    elif what == 'look': look(sys.argv[2], sys.argv[3:])
    elif what == 'draw': look(sys.argv[2], sys.argv[4:], json.load(open(sys.argv[3]))['changed'])
    elif what == 'places': places()
    elif what == 'apply': apply(sys.argv[2:])
    elif what == 'roads': roads(*sys.argv[2:5])
    elif what == 'check':
        p = (check_roads if '/places/' in sys.argv[2] else check)(sys.argv[2]); print('\n'.join(p) or 'complete'); sys.exit(bool(p))
