#!/usr/bin/env python3
"""The ground of 1998 or another year, from today's measured ground.

    python3 tools/terrain.py [year]     (after tools/get-detail.mjs)

In:  data/raw/detail/<area>/ground-*    Lantmäteriet's ground heights, 1 m grid
     data/years/1998-crossings.json     cuttings that were dug and banks that were heaped up later, with the years in which the ground was still whole there
Out: data/years/<year>-ground.gz        a line of JSON, then heights in cm over the station, int16, each less the one
                                        before it in the row: first the measured area every 2 m, then the whole map every 20 m

A cutting is filled, and a bank taken away, by letting the ground run evenly from edge to edge, held up
at the height of the track where one crosses. Outside the measured area nothing
is known: there the heights at its edge run out evenly, which is INVENTED.
"""
import gzip, json, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from detail import Area

REACH, STEP, FAR, WIDE = 1000, 2, 3200, 20
ZERO = 65.98                                                # metres over the sea: the ground at the station, from which the game counts


def even(h, known, rounds):
    """Fills what is not known so that every cell is the mean of its neighbours."""
    for _ in range(rounds):
        p = np.pad(h, 1, mode='edge'); h = np.where(known, h, (p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:]) / 4)
    return h


def dense(line, step=0.5):
    l = np.array(line, float); s = np.r_[0, np.cumsum(np.hypot(*np.diff(l, axis=0).T))]; t = np.arange(0, s[-1] + step, step)
    return np.c_[np.interp(t, s, l[:, 0]), np.interp(t, s, l[:, 1])]


def fill(A, g, hole, rails):
    p = dense(hole['line'], 2); c0, r0 = int(p[:, 0].min() - A.x0 - hole['half'] - 3), int(p[:, 1].min() - A.z0 - hole['half'] - 3); c1, r1 = int(p[:, 0].max() - A.x0 + hole['half'] + 3), int(p[:, 1].max() - A.z0 + hole['half'] + 3)
    x, z = np.meshgrid(np.arange(c0, c1) + A.x0 + .5, np.arange(r0, r1) + A.z0 + .5); w = g[r0:r1, c0:c1].copy()
    d = np.min([np.hypot(x - a, z - b) for a, b in p], axis=0); inside = d < hole['half']; known = ~inside
    for q in rails:                                         # the track kept its height: it is that of the ground at both ends of the cutting
        k = np.array([0 <= int(a - A.x0) - c0 < c1 - c0 and 0 <= int(b - A.z0) - r0 < r1 - r0 and inside[int(b - A.z0) - r0, int(a - A.x0) - c0] for a, b in q])
        if k.sum() < 8: continue
        i = np.flatnonzero(k); at = lambda n: g[int(q[n][1] - A.z0), int(q[n][0] - A.x0)]; lo, hi = at(max(0, i[0] - 2)), at(min(len(q) - 1, i[-1] + 2))
        for n in i:
            m = np.hypot(x - q[n][0], z - q[n][1]) < 2.2; w[m] = lo + (hi - lo) * (n - i[0]) / max(1, i[-1] - i[0]); known |= m
    w[~known] = w[known & (d < hole['half'] + 3)].mean(); before = g[r0:r1, c0:c1].copy(); g[r0:r1, c0:c1] = even(w, known, 2500)
    print(f"filled {hole['name']}: {int(inside.sum())} m2, up to {float((g[r0:r1, c0:c1] - before).max()):.1f} m deep")


def cut(A, g, ramp):
    p = dense(ramp['line'], 1); s = np.arange(len(p)); zero = ZERO
    c0, r0, c1, r1 = int(p[:, 0].min() - A.x0) - 9, int(p[:, 1].min() - A.z0) - 9, int(p[:, 0].max() - A.x0) + 10, int(p[:, 1].max() - A.z0) + 10
    x, z = np.meshgrid(np.arange(c0, c1) + A.x0 + .5, np.arange(r0, r1) + A.z0 + .5); d = np.hypot(x[..., None] - p[:, 0], z[..., None] - p[:, 1]); k = d.argmin(-1)
    floor = zero + ramp['from'] + (ramp['to'] - ramp['from']) * np.minimum(1, s[k] / ramp['length']); ahead = (x - p[0, 0]) * (p[3, 0] - p[0, 0]) + (z - p[0, 1]) * (p[3, 1] - p[0, 1]) >= 0      # nothing behind the mouth
    g[r0:r1, c0:c1] = np.where(ahead, np.minimum(g[r0:r1, c0:c1], floor + np.maximum(0, d.min(-1) - ramp['half']) * ramp['side']), g[r0:r1, c0:c1])
    print('cut', ramp['name'])


def beds(A, g, lines):
    """A track does not go up and down with every bump that the scan saw. Where the ground falls away under a bridge it is left alone."""
    new, n = g.copy(), 0
    for q in lines:
        r, c = (q[:, 1] - A.z0).astype(int), (q[:, 0] - A.x0).astype(int); ok = (r > 4) & (c > 4) & (r < A.h - 5) & (c < A.w - 5)
        if ok.sum() < 80: continue
        q, r, c = q[ok], r[ok], c[ok]; h = g[r, c]; d = np.gradient(q, axis=0); d /= np.hypot(*d.T)[:, None] + 1e-9
        side = np.min([g[(q[:, 1] + d[:, 0] * k - A.z0).astype(int), (q[:, 0] - d[:, 1] * k - A.x0).astype(int)] for k in (-2, -1, 1, 2)], axis=0); h = np.where((h - side > .25) & (h - side < .9), side, h)      # the platforms of today are wider, and lie on some of these tracks
        pad = np.pad(h, 30, mode='edge'); mid = np.median(np.lib.stride_tricks.sliding_window_view(pad, 61), axis=1); even_h = np.convolve(np.pad(mid, 20, mode='edge'), np.ones(41) / 41, 'valid')
        good = abs(h - even_h) < 0.4; n += int(good.sum())
        for off in np.arange(-2.6, 2.61, .5):
            a, b = (q[:, 1] + d[:, 0] * off - A.z0).astype(int), (q[:, 0] - d[:, 1] * off - A.x0).astype(int); k = good & (abs(g[a, b] - even_h) < 0.8); new[a[k], b[k]] = even_h[k]
    g[:] = new; print(f'even beds under {n // 2000} km of track')


def platforms(A, g, D, tracks):
    """The ground between two tracks runs level: the platforms that stand on it are built by tools/station.mjs."""
    o0, u = np.array(D['at']), np.array(D['along']); v = np.array([-u[1], u[0]]); at = lambda s, o: g[(o0[1] + u[1] * s + v[1] * o - A.z0).astype(int), (o0[0] + u[0] * s + v[0] * o - A.x0).astype(int)]
    course = {k: np.array(sorted(((np.array(l) - o0) @ np.c_[u, v]).tolist(), key=lambda p: p[1])) for k, l in tracks.items()}; new = g.copy()
    for P in D['platforms']:
        o = np.arange(P['from'] - 3, P['to'] + 3, .5); lo, hi = (np.full(len(o), P['s'][0] - 1.6), np.full(len(o), P['s'][1] + 1.6)) if 's' in P else (np.interp(o, course[P[k]][:, 1], course[P[k]][:, 0]) for k in ('west', 'east'))
        a, b = at(lo, o), at(hi, o)
        for t in np.arange(0, 1.001, .025):
            s = lo + (hi - lo) * t; r, c = (o0[1] + u[1] * s + v[1] * o - A.z0).astype(int), (o0[0] + u[0] * s + v[0] * o - A.x0).astype(int); new[r, c] = np.minimum(new[r, c], a + (b - a) * t)
    g[:] = new; print(f"level ground under {len(D['platforms'])} platforms")


def main(year):
    there = lambda c: (c['stood'][0] or 0) <= year <= (c['stood'][1] or 9999)
    A = Area(step=1.0); g = A.ground().astype(np.float64); C = json.load(open('data/years/1998-crossings.json'))
    f = json.load(open('data/work/features.json')); gone = set(json.load(open('data/years/1998.json'))['gone']['ways'])
    lines = {}                                              # tracks that are drawn in pieces, joined end to end
    tracks = [w['line'] for w in f['ways'] if w['kind'] == 'rail' and w['id'] not in gone]
    while tracks:
        l = tracks.pop()
        while True:
            for k, o in enumerate(tracks):
                if o[0] == l[-1]: l = l + o[1:]
                elif o[-1] == l[0]: l = o[:-1] + l
                else: continue
                tracks.pop(k); break
            else: break
        lines[len(lines)] = dense(l)
    for hole in filter(there, C['fill']): fill(A, g, hole, lines.values())
    for ramp in filter(there, C['cut']): cut(A, g, ramp)
    beds(A, g, lines.values())
    platforms(A, g, json.load(open('data/years/1998-station.json')), {w['id']: w['line'] for w in f['ways'] if w['kind'] == 'rail'})
    zero = ZERO
    n = np.arange(-REACH, REACH + 1, STEP); c, r = (n - A.x0).astype(int), (n - A.z0).astype(int)
    pick = lambda a, b: g[np.ix_(a, b)]; near = (pick(r, c) + pick(r - 1, c) + pick(r, c - 1) + pick(r - 1, c - 1)) / 4 - zero
    m = 2 * FAR // WIDE + 1; far = np.zeros((m, m)); a = (FAR - REACH) // WIDE; b = a + 2 * REACH // WIDE + 1; known = np.zeros((m, m), bool); known[a:b, a:b] = True
    far[a:b, a:b] = near[::WIDE // STEP, ::WIDE // STEP]; i = np.clip(np.arange(m), a, b - 1); far = even(far[np.ix_(i, i)], known, 3000)
    near, far = (np.round(q * 100).astype(np.int32) for q in (near, far))
    head = {'note': 'Made by tools/terrain.py from ground heights © Lantmäteriet, CC BY 4.0.', 'zero': round(zero, 2), 'reach': REACH, 'step': STEP, 'far': FAR, 'wide': WIDE}
    data = b''.join(np.diff(q, axis=1, prepend=0).astype('<i2').tobytes() for q in (near, far))
    open(f'data/years/{year}-ground.gz', 'wb').write(gzip.compress(json.dumps(head, ensure_ascii=False).encode() + b'\n' + data, 9, mtime=0))
    print(f'the station is {zero:.1f} m over the sea; the ground goes from {near.min() / 100:.1f} to {near.max() / 100:.1f} m; {os.path.getsize(f"data/years/{year}-ground.gz") // 1024} kB')


if __name__ == '__main__':
    main(int(sys.argv[1]) if sys.argv[1:] else 1998)
