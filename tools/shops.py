#!/usr/bin/env python3
"""Where there have been shops, restaurants and banks, for the shopfronts.

    python3 tools/shops.py              those of 1998, as far as anyone knows
    python3 tools/shops.py 2026         those of today

In:   data/raw/eslov-shops.osm.json.gz     places in OpenStreetMap in 2013, 2020, 2023 and 2026 (data/raw/shops.overpassql)
Out:  data/years/<year>-shops.json         [word for the sign or null, x, z, the house, the first year]

The building register only knows "Verksamhet", which is any kind of business. So a
house gets a shopfront in two cases: one of these points is in it, or it has a
business and stands on a street where these points gather (tools/build-map.mjs).
No list of the shops of 1998 has been found, so the oldest that is known of each
place has to do. Shop windows that nothing is known about get no sign.
"""
import gzip, json, math, sys
WORD = {'restaurant': 'restaurang', 'fast_food': 'gatukok', 'cafe': 'cafe', 'pharmacy': 'apotek', 'bank': 'bank', 'supermarket': 'livsmedel', 'convenience': 'livs', 'kiosk': 'kiosk', 'tobacco': 'tobak', 'clothes': 'klader', 'shoes': 'skor', 'electronics': 'radio', 'toys': 'leksaker', 'books': 'bocker',
        'optician': 'optik', 'bicycle': 'cykel', 'furniture': 'mobler', 'second_hand': 'antikt', 'charity': 'antikt', 'confectionery': 'godis', 'houseware': 'jarn', 'variety_store': 'lagpris', 'bakery': 'bageri', 'hairdresser': 'frisor', 'florist': 'blommor', 'sports': 'sport', 'pet': 'zoo', 'pub': 'pub', 'bar': 'pub', 'bed': 'mobler', 'alcohol': None, 'craft': None, 'mall': None, 'cinema': None, 'yes': None}
def inside(p, r):
    c = False
    for (a, b), (d, e) in zip(r, r[1:] + r[:1]):
        if (b > p[1]) != (e > p[1]) and p[0] < (d - a) * (p[1] - b) / (e - b) + a: c = not c
    return c
def edge(p, r):
    m = 1e9
    for (a, b), (d, e) in zip(r, r[1:] + r[:1]):
        l = (d - a) ** 2 + (e - b) ** 2 or 1; u = max(0, min(1, ((p[0] - a) * (d - a) + (p[1] - b) * (e - b)) / l)); m = min(m, math.hypot(p[0] - a - (d - a) * u, p[1] - b - (e - b) * u))
    return m

def main(year):
    today = year > 1998
    raw = json.loads(gzip.open('data/raw/eslov-shops.osm.json.gz').read()); layer = json.load(open('data/years/1998.json')); gone = set() if today else set(sum(layer['gone'].values(), [])); houses = [b for b in json.load(open('data/work/features.json'))['buildings'] if b['id'] not in gone and b['id'][0] != 'b'] + [dict(id=f"added-{b['id']}", outer=b['outer']) for b in layer['added'] if not today]; out, skipped = [], 0
    for e in sorted(raw['places'], key=lambda e: e['first']):                                  # the oldest first: that is closest to 1998
        t = e['tags']; kind = t.get('shop') or t.get('amenity') or t.get('disused:shop')
        if kind not in WORD or (today and e['last'] < year): continue                                                          # garages, dentists and offices have no shop window
        p = ((e['lon'] - 13.3051287) * 111320 * math.cos(math.radians(55.8377321)), -(e['lat'] - 55.8377321) * 110574 * 1.0067)
        near = sorted((0 if inside(p, b['outer']) else edge(p, b['outer']), b['id']) for b in houses if any(abs(c[0] - p[0]) < 90 and abs(c[1] - p[1]) < 90 for c in b['outer']))
        if not near or near[0][0] > 6: skipped += 1; continue                                  # its house was not there in 1998
        if any(math.hypot(o[1] - p[0], o[2] - p[1]) < 5 for o in out): continue                 # something newer in the same rooms
        word = 'pizzeria' if 'pizza' in t.get('cuisine', '') else WORD[kind]; out.append([word, round(p[0], 1), round(p[1], 1), near[0][1], e['first']])
    json.dump(dict(note='Made by tools/shops.py from OpenStreetMap, ODbL. Each row: word for the sign, x, z, house, the first year it is known from.', shops=out), open(f'data/years/{year}-shops.json', 'w'), ensure_ascii=False, indent=1); print(f"{len(out)} shops and restaurants in {len(set(o[3] for o in out))} houses that stood in {year}, {sum(o[4] < 2020 for o in out)} known since 2013; {skipped} in houses that did not stand")
if __name__ == '__main__': main(int(sys.argv[1]) if sys.argv[1:] else 1998)
