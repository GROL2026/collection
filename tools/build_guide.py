"""Build data/guide.json (the Shop tab's built-in expression list and collectability ratings) from tools/guide_src.py.

    py tools\\build_guide.py

Checks: every id is unique, Handbook ids exist in data/bottles.json, new ids start with 'g-'.
Prints Handbook bottles that have no guide entry (they still work, just without a rating)."""
import json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from guide_src import F

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
hb = {b['id']: b for b in json.load(open(os.path.join(ROOT, 'data', 'bottles.json'), encoding='utf-8'))}
AV = {1: 'Shelf', 2: 'Limited', 3: 'Allocated', 4: 'Very hard to find'}
REL = {'core': 'Core range', 'annual': 'Annual release', 'limited': 'Limited release', 'sb': 'Single barrel / store pick', 'disc': 'Discontinued', 'export': 'Export / overseas'}
FL = set('caramel vanilla butterscotch honey chocolate nutty oak cherry fruit baking-spice rye-spice cinnamon tobacco leather herbal floral'.split())
MASH = set('wheated traditional high-rye rye malt corn wheat blend four-grain'.split())
out, seen, errs = [], set(), []
for key, f in F.items():
    for row in f['rows']:
        id, name, proof, age, av, rel, msrp, sc, take, al = row[:10]
        ov = row[10] if len(row) > 10 else {}
        if id in seen: errs.append('duplicate id ' + id)
        seen.add(id)
        if not id.startswith('g-') and id not in hb: errs.append('not a Handbook id: ' + id)
        if id.startswith('g-') and id in hb: errs.append('g- id collides: ' + id)
        fl = ov.get('fl', f['fl']); mash = ov.get('mash', f['mash'])
        bad = [x for x in fl if x not in FL]
        if bad: errs.append(id + ' bad flavour ' + str(bad))
        if mash not in MASH: errs.append(id + ' bad mash ' + mash)
        if av not in AV or rel not in REL or not (0 <= sc <= 100): errs.append(id + ' bad avail/release/score')
        e = {'id': id, 'n': name, 'br': ov.get('brand', f['brand']), 'p': ov.get('producer', f['producer']), 'c': ov.get('cat', f['cat']),
             'm': mash, 'fl': fl, 'av': av, 'rel': rel, 'sc': sc, 'tk': take}
        if proof: e['pf'] = proof
        if age: e['age'] = age
        if msrp: e['msrp'] = msrp
        a = sorted(set([x.lower() for x in (al or [])] + f['al']))
        if a: e['al'] = a
        if id in hb: e['hb'] = 1
        out.append(e)
if errs:
    print('\n'.join(errs)); sys.exit(1)
missing = [b['name'] for i, b in hb.items() if i not in seen and b.get('cat') != 'accessory']
json.dump({'v': 1, 'built': __import__('datetime').date.today().isoformat(), 'av': AV, 'rel': REL, 'b': out},
          open(os.path.join(ROOT, 'data', 'guide.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(out), 'guide entries;', sum(1 for e in out if e.get('hb')), 'linked to Handbook bottles')
if missing: print('Handbook bottles without a guide entry:', ', '.join(missing))
