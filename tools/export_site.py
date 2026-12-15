#!/usr/bin/env python3
"""Export the database to the website's data/bottles.json.

Curated handbook bottles are always included. COLA label approvals are collapsed to one catalog entry per
brand + product name (many labels exist for the same product) and added if they are whiskey of interest.

    python tools/export_site.py [--bourbon-only] [--with-cola]   (--with-cola folds the label registry into bottles.json; normally use export_cola.py instead)
"""
import json, os, sys
from db import connect, DATA_DIR, slug, norm, cat_from_class

KEEP = ('bourbon',)  # with --bourbon-only; default keeps all American whiskey classes


def main(argv):
    bourbon_only = '--bourbon-only' in argv
    con = connect()
    out = []
    seen = set()
    for r in con.execute("select * from bottles where curated=1 order by id"):
        d = {k: r[k] for k in ('id', 'brand', 'name', 'producer', 'cat', 'proof', 'age', 'year', 'note') if r[k] not in (None, '')}
        out.append(d)
        seen.add(norm(r['name']))
    added = 0
    q = """select brand, fanciful, group_concat(distinct class_type) ct, group_concat(distinct applicant) ap,
                  min(date_issued) first_issued, count(*) labels
           from cola where status like '%APPROVED%' or status='' or status is null
           group by lower(brand), lower(fanciful)"""
    for r in (con.execute(q) if '--with-cola' in argv else []):      # the registry now loads separately (data/cola.json, see export_cola.py)
        brand, fanc = (r['brand'] or '').strip(), (r['fanciful'] or '').strip()
        if not brand: continue
        cat = cat_from_class((r['ct'] or '').split(',')[0])
        if cat == 'other' or (bourbon_only and cat not in KEEP): continue
        if not fanc or fanc.lower() == brand.lower(): name = brand
        elif fanc.lower().startswith(brand.lower()): name = fanc
        else: name = brand + ' ' + fanc
        if name.isupper(): name = name.title().replace("'S", "'s")
        if brand.isupper(): brand = brand.title().replace("'S", "'s")
        k = norm(name)
        if k in seen: continue
        seen.add(k)
        out.append({'id': 'c-' + slug(name)[:70], 'brand': brand, 'name': name, 'producer': (r['ap'] or '').split(',')[0] or brand,
                    'cat': cat, 'src': 'cola', 'note': 'Federal label approvals on file: %d.' % r['labels']})
        added += 1
    # ids must be unique
    ids = set(); fixed = []
    for b in out:
        i = b['id']; n = 2
        while i in ids: i = '%s-%d' % (b['id'], n); n += 1
        b['id'] = i; ids.add(i); fixed.append(b)
    path = os.path.join(DATA_DIR, 'bottles.json')
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(fixed, f, separators=(',', ':'), ensure_ascii=False)
    print('wrote %s: %d curated + %d crawled = %d bottles (%.1f MB)' % (path, len(fixed) - added, added, len(fixed), os.path.getsize(path) / 1e6))


if __name__ == '__main__':
    main(sys.argv[1:])
