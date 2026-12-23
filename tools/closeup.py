#!/usr/bin/env python3
"""Enlarges some things of the sheets, many in one picture.

    python3 tools/closeup.py <out.jpg> s123:4,7 w22768700 ...     sheet and numbers, or map ids

Each one is shown three times: 1998 bare, 1998 with the outline, today with the outline.
"""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sheets as S


def view_of(shape, room, cap=120):
    """The square around a shape: x, z of its top left corner and half its side, in metres."""
    P = np.array([p for ring in shape for p in ring], float); lo, hi = P.min(0), P.max(0)
    half = max(24, min(cap, (hi - lo).max() / 2 + room)); x, z = (lo + hi) / 2 - half
    return x, z, half


def closeups(wanted, out, size=310, cols=2, ruler=False, room=14, cap=120):
    """wanted: list of (label, rings or lines, closed), and with a fourth part, a shape to draw in blue on the 1998 photo. Gives back where each view lies: x, z of its top left corner and its side, in metres."""
    cells, views = [], []
    for label, shape, closed, *second in wanted:
        x, z, half = view_of(shape, room, cap); k = size / (2 * half)
        old, new = (v.resize((size, size), Image.LANCZOS) for v in (S.photo_old(x, z, 2 * half), S.photo_new(x, z, 2 * half)))
        marked = old.copy()
        for view in (marked, new):
            for ring in shape:
                ImageDraw.Draw(view).line([((p[0] - x) * k, (p[1] - z) * k) for p in (ring + [ring[0]] if closed else ring)], fill=(255, 225, 0))
            if second and view is marked:
                for ring in second[0]:
                    ImageDraw.Draw(view).line([((p[0] - x) * k, (p[1] - z) * k) for p in (ring + [ring[0]] if closed else ring)], fill=(0, 225, 255), width=2)
            if ruler:
                for m in range(10, int(2 * half), 10):
                    q = m * k; d = ImageDraw.Draw(view); long = 7 if m % 20 == 0 else 4
                    d.line([(q, 0), (q, long)], fill=(255, 255, 255)); d.line([(0, q), (long, q)], fill=(255, 255, 255))
                    if m % 20 == 0:
                        d.text((q - 6, 6), str(m), font=S.SMALL, fill=(255, 255, 255), stroke_width=1, stroke_fill=(0, 0, 0))
                        d.text((9, q - 6), str(m), font=S.SMALL, fill=(255, 255, 255), stroke_width=1, stroke_fill=(0, 0, 0))
        views.append(dict(x=round(x, 2), z=round(z, 2), side=round(2 * half, 2)))
        cell = Image.new('RGB', (3 * size + 4, size + 16))
        for j, v in enumerate((old, marked, new)):
            cell.paste(v, (j * (size + 2), 16))
        ImageDraw.Draw(cell).text((3, 1), f'{label}   {2 * half:.0f} m across', fill=(255, 255, 255), font=S.FONT)
        cells.append(cell)
    w, h = cells[0].size; cols = min(cols, len(cells)); rows = -(-len(cells) // cols)
    page = Image.new('RGB', (cols * (w + 8), rows * (h + 4)), (120, 0, 0))
    for j, c in enumerate(cells):
        page.paste(c, ((j % cols) * (w + 8), (j // cols) * (h + 4)))
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    page.save(out, quality=92)
    return views


if __name__ == '__main__':
    index = {s['sheet']: s for s in json.load(open(f'{S.OUT}/index.json'))}
    by = {t['id']: t for t in S.things}; wanted = []
    for a in sys.argv[2:]:
        for label, i in [(f'{a.split(":")[0]} no. {n}', index[a.split(':')[0]]['items'][int(n) - 1]['id']) for n in a.split(':')[1].split(',')] if ':' in a else [(a, a)]:
            t = by[i]; wanted.append((f'{label}  {t["kind"] if t["type"] != "building" else "building"}', [t['line']] if 'line' in t else t['rings'], 'rings' in t))
    closeups(wanted, sys.argv[1]); print(len(wanted), 'things in', sys.argv[1])
