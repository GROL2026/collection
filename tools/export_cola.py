#!/usr/bin/env python3
"""Export the crawled TTB label approvals to data/cola.json for the website's lazy-loaded "label registry" catalog.

    python tools\\export_cola.py [--flavored] [--imports]

Default: American bourbon, rye, corn, wheat, malt and other American whiskey; no flavored whiskey, no imports
(Scotch, Irish, Canadian...). One entry per brand + product name (many labels exist per product).
Handbook (curated) bottles are skipped here because the site already has them.

Output rows: [id, name, brand, cat, place, first_year, last_year, labels]
"""
import json, os, re, sys, datetime
from db import connect, DATA_DIR, slug, norm, cat_from_class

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
            g = groups[k] = {'brand': brand, 'fanc': fanc, 'cats': {}, 'places': {}, 'years': [], 'n': 0}
        g['cats'][cat] = g['cats'].get(cat, 0) + 1
        if place: g['places'][place] = g['places'].get(place, 0) + 1
        m = re.search(r'(\d{4})\s*$', r['date_issued'] or '')
        if m: g['years'].append(int(m.group(1)))
        g['n'] += 1

    out, used = [], set()
    for g in sorted(groups.values(), key=lambda g: (g['brand'].lower(), g['fanc'].lower())):
        brand, fanc = g['brand'], g['fanc']
        if not fanc or fanc.lower() == brand.lower(): name = brand
        elif fanc.lower().startswith(brand.lower()): name = fanc
        else: name = brand + ' ' + fanc
        if norm(name) in curated: continue
        cat = min(g['cats'], key=lambda c: (RANK.index(c) if c in RANK else 99, -g['cats'][c]))
        place = max(g['places'], key=g['places'].get).title() if g['places'] else ''
        i = base = 'c-' + slug(name)[:60]
        if i in used and place: i = base + '-' + slug(place)
        n = 2
        while i in used: i = '%s-%d' % (base, n); n += 1
        used.add(i)
        ys = g['years']
        out.append([i, name, brand, cat, place, min(ys) if ys else 0, max(ys) if ys else 0, g['n']])

    path = os.path.join(DATA_DIR, 'cola.json')
    with open(path, 'w', encoding='utf-8') as f:
        json.dump({'v': 1, 'built': datetime.date.today().isoformat(), 'n': len(out), 'b': out}, f, separators=(',', ':'), ensure_ascii=False)
    by = {}
    for r in out: by[r[3]] = by.get(r[3], 0) + 1
    print('wrote %s: %d products (%.2f MB)  %s' % (path, len(out), os.path.getsize(path) / 1e6, by))
    print('skipped labels: %s' % skipped)


if __name__ == '__main__':
    main(sys.argv[1:])
