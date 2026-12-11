#!/usr/bin/env python3
"""Create db/bourbon.db and load the handbook catalog (data/bottles.json + data/collections.json).
Safe to re-run: handbook rows are refreshed; crawled rows are untouched."""
import json, os
from db import connect, DATA_DIR, now


def main():
    con = connect()
    bottles = json.load(open(os.path.join(DATA_DIR, 'bottles.json'), encoding='utf-8'))
    n = 0
    for b in bottles:
        if b.get('src') == 'cola':       # exported crawl rows come back from the DB, not the JSON
            continue
        con.execute("""INSERT INTO bottles(id,brand,name,producer,cat,proof,age,year,note,source,curated,updated)
                       VALUES(?,?,?,?,?,?,?,?,?,'handbook',1,?)
                       ON CONFLICT(id) DO UPDATE SET brand=excluded.brand,name=excluded.name,producer=excluded.producer,
                       cat=excluded.cat,proof=excluded.proof,age=excluded.age,year=excluded.year,note=excluded.note,updated=excluded.updated
                       WHERE bottles.curated=1""",
                    (b['id'], b.get('brand'), b['name'], b.get('producer'), b.get('cat', 'bourbon'), b.get('proof'),
                     b.get('age'), b.get('year'), b.get('note'), now()))
        n += 1
    cj = json.load(open(os.path.join(DATA_DIR, 'collections.json'), encoding='utf-8'))
    for c in cj['collections']:
        con.execute("INSERT INTO collections(id,json) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET json=excluded.json",
                    (c['id'], json.dumps(c)))
    con.execute("INSERT OR REPLACE INTO meta(k,v) VALUES('edition',?)", (cj.get('edition', ''),))
    con.commit()
    print('handbook bottles: %d, collections: %d -> %s' % (n, len(cj['collections']), con.execute('pragma database_list').fetchone()[2]))


if __name__ == '__main__':
    main()
