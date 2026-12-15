#!/usr/bin/env python3
"""Export the crawled TTB label approvals to data/cola.json for the website's lazy-loaded "label registry" catalog.

    python tools\\export_cola.py [--flavored] [--imports]

Default: American bourbon, rye, corn, wheat, malt and other American whiskey; no flavored whiskey, no imports
(Scotch, Irish, Canadian...). One entry per brand + product name (many labels exist per product).
Handbook (curated) bottles are skipped here because the site already has them.

Output rows: [id, name, brand, cat, place, first_year, last_year, labels, latest_ttb_id]

Ids are stable: 'c-' + hash(brand + name) (see product_id.py / ids.js), independent of export order. Every TTB id behind a
product is also written to db/product_ids.csv (not shipped) so a renamed label can be matched back later.
"""
import json, os, re, sys, datetime
from db import connect, DATA_DIR, ROOT, slug, norm, cat_from_class
from product_id import cola_id

US = set('''ALABAMA ALASKA ARIZONA ARKANSAS CALIFORNIA COLORADO CONNECTICUT DELAWARE FLORIDA GEORGIA HAWAII IDAHO ILLINOIS INDIANA IOWA
KANSAS KENTUCKY LOUISIANA MAINE MARYLAND MASSACHUSETTS MICHIGAN MINNESOTA MISSISSIPPI MISSOURI MONTANA NEBRASKA NEVADA
NEW\\ HAMPSHIRE NEW\\ JERSEY NEW\\ MEXICO NEW\\ YORK NORTH\\ CAROLINA NORTH\\ DAKOTA OHIO OKLAHOMA OREGON PENNSYLVANIA RHODE\\ ISLAND
SOUTH\\ CAROLINA SOUTH\\ DAKOTA TENNESSEE TEXAS UTAH VERMONT VIRGINIA WASHINGTON WEST\\ VIRGINIA WISCONSIN WYOMING AMERICAN
DISTRICT\\ OF\\ COLUMBIA PUERTO\\ RICO GUAM'''.replace('\\ ', '_').split())
US = {u.replace('_', ' ') for u in US}
IMPORT_WORDS = ('SCOTCH', 'IRISH', 'CANADIAN', 'IMPORTED')
RANK = ['bourbon', 'rye', 'wheat-whiskey', 'corn-whiskey', 'malt', 'blend', 'american-whiskey']
VALID = re.compile(r'^\d{14}$')


def nice(s):
    s = re.sub(r'\s+', ' ', (s or '').strip())
    if s.isupper():
        s = s.title().replace("'S", "'s")
    return s


def main(argv):
    flavored, imports = '--flavored' in argv, '--imports' in argv
    con = connect()
    curated = {norm(r['name']) for r in con.execute("select name from bottles where curated=1")}
    groups = {}
    skipped = {'import': 0, 'flavored': 0, 'junk': 0}
    for r in con.execute("select ttb_id, class_type, origin, brand, fanciful, date_issued from cola"):
        brand, fanc = nice(r['brand']), nice(r['fanciful'])
        cls = (r['class_type'] or '').upper()
        if not VALID.match(r['ttb_id'] or '') or not brand or not cls or cls[0].isdigit():
            skipped['junk'] += 1; continue
        place = (r['origin'] or '').upper()
        if not imports and (any(w in cls for w in IMPORT_WORDS) or (place and place not in US)):
            skipped['import'] += 1; continue
        if not flavored and 'FLAVORED' in cls:
            skipped['flavored'] += 1; continue
        cat = cat_from_class(cls)
        if cat == 'other': skipped['junk'] += 1; continue
        k = (brand.lower(), fanc.lower())
        g = groups.get(k)
        if not g:
            g = groups[k] = {'brand': brand, 'fanc': fanc, 'cats': {}, 'places': {}, 'years': [], 'n': 0, 'ttb': []}
        g['ttb'].append(r['ttb_id'])
        g['cats'][cat] = g['cats'].get(cat, 0) + 1
        if place: g['places'][place] = g['places'].get(place, 0) + 1
        m = re.search(r'(\d{4})\s*$', r['date_issued'] or '')
        if m: g['years'].append(int(m.group(1)))
        g['n'] += 1

    merged = {}
    for g in sorted(groups.values(), key=lambda g: (g['brand'].lower(), g['fanc'].lower())):
        brand, fanc = g['brand'], g['fanc']
        if not fanc or fanc.lower() == brand.lower(): name = brand
        elif fanc.lower().startswith(brand.lower()): name = fanc
        else: name = brand + ' ' + fanc
        if norm(name) in curated: continue
        pid = cola_id(brand, name)
        m = merged.get(pid)
        if not m:
            merged[pid] = {'id': pid, 'name': name, 'brand': brand, 'cats': dict(g['cats']), 'places': dict(g['places']), 'years': list(g['years']), 'n': g['n'], 'ttb': list(g['ttb'])}
        else:  # two spellings of the same brand + name: one product
            for c, v in g['cats'].items(): m['cats'][c] = m['cats'].get(c, 0) + v
            for c, v in g['places'].items(): m['places'][c] = m['places'].get(c, 0) + v
            m['years'] += g['years']; m['n'] += g['n']; m['ttb'] += g['ttb']
    out = []
    for pid in sorted(merged, key=lambda i: (merged[i]['brand'].lower(), merged[i]['name'].lower(), i)):
        m = merged[pid]
        cat = min(m['cats'], key=lambda c: (RANK.index(c) if c in RANK else 99, -m['cats'][c]))
        place = max(m['places'], key=m['places'].get).title() if m['places'] else ''
        ys = m['years']
        out.append([pid, m['name'], m['brand'], cat, place, min(ys) if ys else 0, max(ys) if ys else 0, m['n'], max(m['ttb'])])
    keys = os.path.join(ROOT, 'db', 'product_ids.csv')
    with open(keys, 'w', encoding='utf-8', newline='') as f:
        f.write('id,name,ttb_ids\n')
        for pid in sorted(merged):
            m = merged[pid]; f.write('%s,"%s",%s\n' % (pid, m['name'].replace('"', '""'), ';'.join(sorted(set(m['ttb'])))))

    path = os.path.join(DATA_DIR, 'cola.json')
    with open(path, 'w', encoding='utf-8') as f:
        json.dump({'v': 1, 'built': datetime.date.today().isoformat(), 'n': len(out), 'b': out}, f, separators=(',', ':'), ensure_ascii=False)
    by = {}
    for r in out: by[r[3]] = by.get(r[3], 0) + 1
    print('wrote %s: %d products (%.2f MB)  %s' % (path, len(out), os.path.getsize(path) / 1e6, by))
    print('skipped labels: %s' % skipped)


if __name__ == '__main__':
    main(sys.argv[1:])
