#!/usr/bin/env python3
"""The houses of today that did not stand in 1998: how high they are, what their roofs look like and what they are used for.

    python3 tools/newer.py              (after npm run detail, npm run laser, npm run recent and tools/build-map.mjs)

Out: data/years/2026-heights.json, 2026-roofs.json, 2026-uses.json     as those of 1998, which tell about all other houses

The measuring is that of tools/heights.py, but only the laser of 2025 counts: some of these houses are newer than the scan of 2018.
The use comes from the building register, which is here for the centre only. The colour of the roof comes from the photo of today alone.
"""
import json
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image
import glob
from detail import Area
from facades import USES, register
from heights import CENTRE, Points, measure, parts_of_town, size, treetop

YEAR = 2026


def roof(colours, small):
    """The lighter half of a roof, as in tools/roofs.py."""
    if len(colours) < 20: return None
    light = colours.mean(1); c = colours[np.argsort(light)[len(light) // 2:]].mean(0); red, light = c[0] - (c[1] + c[2]) / 2, c.mean()
    return 'tile' if red > 12 else 'brown' if red > 2 else 'light' if light > 150 else 'grey' if light > 105 else 'felt' if light > 75 else 'dark'


def work(job): i, rings, p = job; return i, measure(p, rings[0], rings[1:], False)


def main():
    newer = set(json.load(open('data/years/1998.json'))['gone']['buildings']); jobs, roofs, uses = [], {}, {}
    for name in parts_of_town(): look(name, newer, jobs, roofs, uses)
    out = {}
    with ProcessPoolExecutor(8) as ex:
        for i, m in ex.map(work, jobs, chunksize=12):
            if m and not treetop(i, m): out[i] = dict(parts=[dict(wall=round(q['wall'], 1), rise=round(q['rise'], 1), roof=q['roof'], **{k: q[k] for k in ('up', 'reach') if k in q and k == {'shed': 'up', 'hip': 'reach'}.get(q['roof'])}, **({'rings': q['rings']} if len(m['parts']) > 1 else {})) for q in m['parts']], sure=1)
    say = 'Made by tools/newer.py for houses that were built after 1998. '
    for name, body in (('heights', dict(about=say + 'Laser scan of 2025 © Lantmäteriet, CC BY 4.0. Metres.', buildings=out)), ('roofs', dict(about=say + 'Aerial photo of 2026 © Lantmäteriet, CC BY 4.0.', roofs=roofs)), ('uses', dict(note=say + 'Building register © Lantmäteriet, CC BY 4.0.', uses=uses))):
        json.dump(body, open(f'data/years/{YEAR}-{name}.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    print(f'{len(jobs)} houses newer than 1998, {len(out)} measured,', dict(Counter(roofs.values())), dict(Counter(u for u, _ in uses.values())))


def look(name, newer, jobs, roofs, uses):
    done = {j[0] for j in jobs}
    A = Area(name); laser = Points(A, A.laser('25', A.ground())); where, rows = register(A) if name == CENTRE else (None, None); photo = A.lay(sorted(glob.glob('data/raw/recent/*.json')), lambda p, m: np.asarray(Image.open(p[:-5] + '.ppm'))).astype(np.float32)
    for b in json.load(open('data/work/features.json'))['buildings']:
        rings = [np.array(r, float) for r in [b['outer']] + b['holes']]; lo, hi = rings[0].min(0), rings[0].max(0)
        if b['id'] not in newer or b['id'] in done or lo[0] < A.x0 or lo[1] < A.z0 or hi[0] > A.x0 + A.w * A.step or hi[1] > A.z0 + A.h * A.step: continue
        r, c, m = A.mask(rings); jobs.append((b['id'], rings, laser.within(rings)))
        if (kind := roof(photo[r, c][m], size(rings) < 260)): roofs[b['id']] = kind
        if rows is None: continue
        hit = np.bincount(where[r, c][m]); k = int(hit[1:].argmax()) + 1 if len(hit) > 1 and hit[1:].max() > 0.35 * m.sum() else 0
        text = f"{rows[k]['andamal1']} {rows[k]['andamal2'] or ''}" if k else ''; use = next((v for t, v in USES if t in text), 'other'); uses[b['id']] = ['block+shop' if use == 'block' and 'Verksamhet' in text else use, 3]


if __name__ == '__main__': main()
