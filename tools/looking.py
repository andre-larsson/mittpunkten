#!/usr/bin/env python3
"""Hands out the sheets of tools/sheets.py in batches and collects the answers.

    python3 tools/looking.py batches <run> <how many> [sheet ...]    write data/work/looking/<run>/batch-NN.txt
    python3 tools/looking.py check <answer.json>                     is every number answered once?
    python3 tools/looking.py merge <run> [<run> ...]                 write data/work/looking/merged.json: one verdict per thing,
                                                                     and the buildings the map lacks, in map coordinates
    python3 tools/looking.py second                                  close-ups of everything in merged.json that would change
                                                                     the year layer, for a second pair of eyes
    python3 tools/looking.py apply                                   keep what both looks agree on: data/years/1998-agents.json,
                                                                     and the drawn buildings in data/years/1998.json. Run guess.py after it.
"""
import glob, json, math, os, re, sys
from collections import defaultdict
from multiprocessing import Pool
import numpy as np
from PIL import Image, ImageDraw

index = {s['sheet']: s for s in json.load(open('data/work/sheets/index.json'))}
ROOT = 'data/work/looking'
MARGIN = 12                # as in sheets.py


def spans(items):
    """'1-9 building, 10 footway' from a list of things."""
    out = []
    for i in items:
        word = i['kind'] if i['type'] != 'building' else 'building'
        if out and out[-1][2] == word:
            out[-1][1] = i['n']
        else:
            out.append([i['n'], i['n'], word])
    return ', '.join(f"{a}-{b} {w}" if a != b else f"{a} {w}" for a, b, w in out)


def batches(run, count, names):
    names = names or list(index)
    weight = {n: len(index[n]['items']) + 6 for n in names}
    share = sum(weight.values()) / count
    folder = f'{ROOT}/{run}'; os.makedirs(folder, exist_ok=True)
    groups, total = [[] for _ in range(count)], 0
    for n in names:                                  # in map order, so neighbours stay together
        groups[min(count - 1, int((total + weight[n] / 2) // share))].append(n); total += weight[n]
    for k, group in enumerate(groups):
        with open(f'{folder}/batch-{k:02}.txt', 'w') as f:
            for n in group:
                f.write(f"{os.path.abspath(f'data/work/sheets/{n}.jpg')}\n  {n}: {spans(index[n]['items'])}\n")
    print(count, 'batches of', min(map(len, groups)), 'to', max(map(len, groups)), 'sheets in', folder)


def problems(path):
    folder, name = os.path.split(path)
    wanted = re.findall(r'^  (s\d+):', open(os.path.join(folder, name.split('.')[0].split('_')[0] + '.txt')).read(), re.M)
    answer = json.load(open(path)); found = []
    for s in wanted:
        if s not in answer:
            found.append(f'{s}: no answer'); continue
        given = [n for k in ('there', 'not_there', 'cant_tell', 'reshaped') for n in answer[s].get(k, [])]
        have = {i['n'] for i in index[s]['items']}
        if missing := sorted(have - set(given)): found.append(f'{s}: no verdict for {missing}')
        if extra := sorted(set(given) - have): found.append(f'{s}: there is no number {extra}')
        if twice := sorted({n for n in given if given.count(n) > 1}): found.append(f'{s}: more than one verdict for {twice}')
        for l in answer[s].get('lacks', []):
            c = l.get('corners', [])
            if len(c) < 4 or any(not -5 <= v <= index[s]['side'] + 5 for p in c for v in p):
                found.append(f'{s}: corners outside the sheet or fewer than four: {c}')
    return found


def problems_second(path):
    wanted = re.findall(r'^  ([cl]\d+):', open(path.replace('.json', '.txt')).read(), re.M)
    answer, where, found = json.load(open(path)), json.load(open(f'{ROOT}/second/index.json')), []
    for n in wanted:
        a = answer.get(n)
        if a is None: found.append(f'{n}: no answer')
        elif n[0] == 'c' and a not in ('there', 'not_there', 'reshaped', 'cant_tell'): found.append(f'{n}: not one of the four verdicts: {a}')
        elif n[0] == 'l':
            c = a.get('corners', [])
            if a.get('verdict') not in ('right', 'wrong', 'redraw'): found.append(f'{n}: not one of the three verdicts')
            elif a['verdict'] == 'redraw' and (len(c) < 4 or any(not -3 <= v <= where[n]['side'] + 3 for p in c for v in p)): found.append(f"{n}: corners outside the view ({where[n]['side']} m) or fewer than four")
    return found


def overlap(a, b):
    """How much of the smaller of two outlines the other one covers."""
    (ax, az), (aX, aZ), (bx, bz), (bX, bZ) = np.min(a, 0), np.max(a, 0), np.min(b, 0), np.max(b, 0)
    if ax > bX or bx > aX or az > bZ or bz > aZ:
        return 0
    P = np.array(a + b); x, z = P.min(0) - 1; w, h = np.ceil((P.max(0) - (x, z) + 1) * 2).astype(int)
    masks = []
    for ring in (a, b):
        m = Image.new('1', (int(w), int(h))); ImageDraw.Draw(m).polygon([((p[0] - x) * 2, (p[1] - z) * 2) for p in ring], fill=1); masks.append(np.asarray(m))
    return (masks[0] & masks[1]).sum() / max(1, min(m.sum() for m in masks))


def in_ring(p, ring):
    """Which of the points p (n x 2) lie in the ring."""
    inside = np.zeros(len(p), bool)
    for (x1, z1), (x2, z2) in zip(ring, ring[1:] + ring[:1]):
        if z1 != z2:
            inside ^= ((z1 > p[:, 1]) != (z2 > p[:, 1])) & (p[:, 0] < (x2 - x1) * (p[:, 1] - z1) / (z2 - z1) + x1)
    return inside


def clear_of(ring, points):
    """The ring, moved by at most 5 m so that no road or track runs through it. The drawing is only good to a few metres."""
    c = np.mean(ring, 0); near = points[np.hypot(*(points - c).T) < max(math.dist(c, p) for p in ring) + 6]
    if not in_ring(near, ring).any():
        return ring, 'clear'
    for step in (1, 2, 3, 4, 5):
        for k in range(16):
            dx, dz = step * math.cos(k * math.pi / 8), step * math.sin(k * math.pi / 8)
            moved = [[round(x + dx, 1), round(z + dz, 1)] for x, z in ring]
            if not in_ring(near, moved).any():
                return moved, 'moved clear of a road or track'
    return ring, 'still on a road or track'


def size_of(ring):
    x, z = np.array(ring).T
    return abs(np.dot(x, np.roll(z, 1)) - np.dot(z, np.roll(x, 1))) / 2


def merge(runs):
    votes, lacks, where_not = defaultdict(lambda: defaultdict(float)), [], defaultdict(list)
    for run in runs:
        for path in sorted(glob.glob(f'{ROOT}/{run}/batch-*_a.json')):
            for name, answer in json.load(open(path)).items():
                sheet = index[name]
                for k in ('there', 'not_there', 'cant_tell', 'reshaped'):
                    for n in answer.get(k, []):
                        i = sheet['items'][n - 1]; votes[i['id']][k] += max(i['share'], 0.01)
                        if k == 'not_there': where_not[i['id']].append([round(sheet['x'] + MARGIN, 1), round(sheet['z'] + MARGIN, 1), round(sheet['side'] - 2 * MARGIN, 1)])
                for l in answer.get('lacks', []):
                    ring = [[round(sheet['x'] + x, 1), round(sheet['z'] + z, 1)] for x, z in l['corners']]
                    lacks.append(dict(sheet=name, outer=ring, today=bool(l.get('today')), cut=bool(l.get('cut')), what=l.get('what', '')))
    things = {}
    for i, v in votes.items():
        # A line on several sheets gets the verdict of most of its length. What
        # nobody could see does not count, as long as a fair part was seen.
        seen = {k: q for k, q in v.items() if k != 'cant_tell'}
        if not seen or sum(seen.values()) < 0.25 * sum(v.values()):
            things[i] = 'cant_tell'; continue
        stood = seen.get('there', 0) + seen.get('reshaped', 0); gone = seen.get('not_there', 0)
        things[i] = 'not_there' if gone > stood else 'reshaped' if seen.get('reshaped', 0) > seen.get('there', 0) else 'there'
    mixed = sorted(i for i, v in votes.items() if min(v.get('there', 0) + v.get('reshaped', 0), v.get('not_there', 0)) > 0.2 * sum(v.values()))
    # the same building seen from two sheets: keep the whole one, or the larger
    lacks.sort(key=lambda l: (l['cut'], -size_of(l['outer']))); kept = []
    for l in lacks:
        near = [k for k in kept if math.dist(np.mean(k['outer'], 0), np.mean(l['outer'], 0)) < 80]
        if not any(overlap(l['outer'], k['outer']) > 0.3 for k in near):
            kept.append(l)
    json.dump({'things': things, 'mixed': mixed, 'parts': {i: where_not[i] for i in mixed}, 'lacks': kept}, open(f'{ROOT}/merged.json', 'w'), indent=1)
    count = defaultdict(int)
    for v in things.values(): count[v] += 1
    print(len(things), 'things:', dict(count)); print(len(mixed), 'lines there in one part and not in another')
    print(len(lacks), 'reports of a building the map lacks,', len(kept), 'after joining double ones,', sum(l['today'] for l in kept), 'of them stand today,', sum(l['cut'] for l in kept), 'cut by a sheet edge')


def second(per_page=12):
    from closeup import closeups, S
    merged = json.load(open(f'{ROOT}/merged.json')); layer = json.load(open('data/years/1998.json'))
    gone, decided = {i for k in layer['gone'].values() for i in k}, layer['decided']
    by = {t['id']: t for t in S.things}; order = {t['id']: n for n, t in enumerate(S.things)}
    changes = [i for i, v in merged['things'].items() if i not in decided and v != 'cant_tell' and (v == 'not_there') != (i in gone)]
    changes = sorted(set(changes) | {i for i in merged['mixed'] if i not in decided}, key=order.get)
    # a building the map lacks must not lie where a building of the map stays
    stays = [t for t in S.things if t['type'] == 'building' and (decided.get(t['id']) or merged['things'].get(t['id'], 'there')) not in ('not_there', 'gone')]
    lacks, dropped = [], 0
    for l in merged['lacks']:
        c = np.mean(l['outer'], 0)
        if any(math.dist(c, t['at'][0]) < 120 and overlap(l['outer'], t['rings'][0]) > 0.4 for t in stays):
            dropped += 1; continue
        lacks.append(l)
    folder = f'{ROOT}/second'; os.makedirs(folder, exist_ok=True)
    for f in glob.glob(f'{folder}/*.jpg'): os.remove(f)
    where, pages, jobs = {}, defaultdict(list), []
    for letter, group in (('c', changes), ('l', lacks)):
        for k in range(0, len(group), per_page):
            part = group[k:k + per_page]; page = f'{letter}{k // per_page:02}'
            labels = [f'{letter}{k + j:03}' for j in range(len(part))]
            if letter == 'c':
                want = [(f"{n}  {by[i]['kind'] if by[i]['type'] != 'building' else 'building'}", [by[i]['line']] if 'line' in by[i] else by[i]['rings'], 'rings' in by[i]) for n, i in zip(labels, part)]
            else:
                want = [(f"{n}  {l['what'][:60]}{' (CUT)' if l['cut'] else ''}", [l['outer']], True) for n, l in zip(labels, part)]
            jobs.append((want, f'{folder}/{page}.jpg', 310, 2, letter == 'l', 14 if letter == 'c' else 40 if any(l['cut'] for l in part) else 18))
            pages[letter].append((page, labels, part))
    with Pool(max(1, (os.cpu_count() or 2) // 2)) as pool:
        views = iter(pool.starmap(closeups, jobs))
    for letter in pages:
        for page, labels, part in pages[letter]:
            for n, thing, v in zip(labels, part, next(views)):
                where[n] = dict(v, **({'id': thing} if letter == 'c' else {'lack': thing}))
        pages[letter] = [page for page, _, _ in pages[letter]]
    json.dump(where, open(f'{folder}/index.json', 'w'), indent=1)
    seen_on = defaultdict(list)
    for name, sheet in index.items():
        for i in sheet['items']: seen_on[i['id']].append(f"{name} no. {i['n']}")
    for letter, count in (('c', 7), ('l', 5)):           # one list for each agent
        for k in range(count):
            with open(f'{folder}/{letter}-{k}.txt', 'w') as f:
                for page in pages[letter][k * len(pages[letter]) // count:(k + 1) * len(pages[letter]) // count]:
                    f.write(f"{os.path.abspath(f'{folder}/{page}.jpg')}\n")
                    first = int(page[1:]) * per_page
                    for n in (f'{letter}{j:03}' for j in range(first, first + per_page)):
                        if n in where:
                            w = where[n]; f.write(f"  {n}: {', '.join(seen_on[w['id']][:4]) if 'id' in w else w['lack']['sheet']}\n")
    print(len(changes), 'changes on', len(pages['c']), 'pages;', len(lacks), 'lacking buildings on', len(pages['l']), 'pages;', dropped, 'dropped because a mapped building stands there')


def apply():
    from sheets import things as all_things
    whole = json.load(open(f'{ROOT}/merged.json')); merged = whole['things']; where = json.load(open(f'{ROOT}/second/index.json'))
    layer = json.load(open('data/years/1998.json')); decided = layer['decided']; gone = {i for k in layer['gone'].values() for i in k}
    second = {}
    for f in glob.glob(f'{ROOT}/second/[cl]-*.json'): second.update(json.load(open(f)))
    side = lambda v: None if v == 'cant_tell' else 'gone' if v == 'not_there' else 'there'
    # A verdict stands if it is what the layer says already, or if the second look says the same.
    checked = {w['id']: side(second[n]) for n, w in where.items() if n[0] == 'c'}
    states, split = {}, []
    for i, v in merged.items():
        a, now = side(v), 'gone' if i in gone else 'there'
        if a is None: continue
        if i in checked and checked[i] != a:
            split.append(i); continue                                  # the two looks differ: leave it as it is
        if a == now or i in checked: states[i] = a
    # A long line that was there on one sheet and not on another is there, less the squares where it was not.
    # Main roads stay whole: where one was not there, a junction has been rebuilt, and half a roundabout is worse than a whole one.
    kinds = {i['id']: i['kind'] for sheet in index.values() for i in sheet['items']}
    main = lambda i: kinds[i].split('_')[0] in ('primary', 'secondary', 'tertiary')
    states.update({i: 'there' for i in whole['parts'] if main(i)})
    parts = {i: q for i, q in whole['parts'].items() if i not in decided and not main(i)}
    states.update({i: 'there' for i in parts}); split = [i for i in split if i not in parts]
    final = lambda i: decided.get(i) or states.get(i) or ('gone' if i in gone else 'there')
    stays = [t for t in all_things if t['type'] == 'building' and final(t['id']) == 'there']
    drawn, count = [], defaultdict(int)
    for n, w in sorted(where.items()):
        if n[0] != 'l': continue
        a = second[n]; count[a['verdict']] += 1
        if a['verdict'] == 'wrong': continue
        ring = [[round(w['x'] + x, 1), round(w['z'] + z, 1)] for x, z in a['corners']] if a['verdict'] == 'redraw' else w['lack']['outer']
        drawn.append(dict(outer=ring, what=w['lack']['what'], today=w['lack']['today'], label=n))
    points = []                                          # every metre of the roads and tracks that stay
    for w in json.load(open('data/work/features.json'))['ways']:
        if w['kind'] in ('hedge', 'fence', 'wall', 'retaining_wall') or w.get('level') or final(w['id']) == 'gone': continue
        for a, b in zip(w['line'], w['line'][1:]):
            t = np.linspace(0, 1, int(math.dist(a, b)) + 2)[:, None]; q = np.array(a) + (np.array(b) - a) * t
            for x, z, size in parts.get(w['id'], []): q = q[~((q[:, 0] >= x) & (q[:, 0] < x + size) & (q[:, 1] >= z) & (q[:, 1] < z + size))]
            points.append(q)
    points = np.concatenate(points)
    for b in drawn:
        b['outer'], how = clear_of(b['outer'], points); count[how] += 1
    drawn.sort(key=lambda b: -size_of(b['outer'])); added = []
    for b in drawn:
        c = np.mean(b['outer'], 0); near = lambda ring: math.dist(c, np.mean(ring, 0)) < 150
        if any(near(t['rings'][0]) and overlap(b['outer'], t['rings'][0]) > 0.4 for t in stays): count['under a mapped building that stays'] += 1
        elif any(near(o['outer']) and overlap(b['outer'], o['outer']) > 0.3 for o in added): count['drawn twice'] += 1
        elif size_of(b['outer']) < 35: count['too small'] += 1
        else: added.append(b)
    mine = [a for a in layer['added'] if a.get('from') != 'photo check']
    first = max([a['id'] for a in mine], default=0) + 1000
    layer['added'] = mine + [dict(id=first + k, kind='yes', outer=b['outer'], what=b['what'], today=b['today'], **{'from': 'photo check'}) for k, b in enumerate(added)]
    json.dump(layer, open('data/years/1998.json', 'w'), ensure_ascii=False, indent=1)
    json.dump({'about': 'Verdicts of agents who looked at every thing of the map in the 1998 photo. Changes were looked at twice. '
                        'They win over the guess, and a person wins over them. "split" is what the two looks did not agree on: left as the guess has it.',
               'states': dict(sorted(states.items())), 'parts': parts, 'split': sorted(split), 'cant_tell': sorted(i for i, v in merged.items() if v == 'cant_tell'),
               'reshaped': sorted(i for i, v in merged.items() if v == 'reshaped' and final(i) == 'there'),
               'against_a_person': {i: states.get(i) or side(merged.get(i, 'cant_tell')) for i in decided if side(merged.get(i, 'cant_tell')) not in (None, decided[i])}},
              open('data/years/1998-agents.json', 'w'), indent=1)
    change = [i for i, v in states.items() if i not in decided and (v == 'gone') != (i in gone)]
    print(len(change), 'changes confirmed,', len(split), 'not confirmed;', len(added), 'buildings drawn;', dict(count))


if __name__ == '__main__':
    if sys.argv[1] == 'batches':
        batches(sys.argv[2], int(sys.argv[3]), sys.argv[4:])
    elif sys.argv[1] == 'check':
        p = (problems_second if '/second/' in sys.argv[2] else problems)(sys.argv[2]); print('\n'.join(p) or 'complete'); sys.exit(bool(p))
    elif sys.argv[1] == 'merge':
        merge(sys.argv[2:])
    elif sys.argv[1] == 'second':
        second()
    elif sys.argv[1] == 'apply':
        apply()
