#!/usr/bin/env python3
"""Import CSV files saved from the TTB Public COLA Registry (Search Results -> Save to file).

    python tools/import_cola_csv.py path\\to\\file.csv [more.csv | folder ...]

Header names are matched loosely, so small changes in TTB's column titles are fine.
Rows are keyed by TTB ID, so re-importing overlapping exports never duplicates."""
import csv, glob, json, os, re, sys
from db import connect, now

ALIASES = {
    'ttb_id': ['ttbid', 'ttbidnumber'],
    'status': ['status', 'colastatus'],
    'class_type': ['classtype', 'classtypecode', 'classtypedescription', 'classtypedesc', 'productclasstype'],
    'origin': ['origin', 'origincode', 'origindesc', 'origindescription'],
    'brand': ['brandname', 'brand'],
    'fanciful': ['fancifulname', 'fanciful', 'productname'],
    'applicant': ['applicantname', 'applicant', 'company', 'vendor', 'vendorname'],
    'permit': ['permitno', 'plantregistrybasicpermitbrewersno', 'plantregistry', 'permit', 'permitnumber', 'plantregistrybasicpermitbrewersnumber'],
    'date_issued': ['dateissued', 'issuedate', 'dateapproved', 'datecompleted', 'completeddate', 'approvaldate'],
    'serial': ['serialnumber', 'serial', 'serialno'],
}


def key(h):
    return re.sub(r'[^a-z0-9]', '', (h or '').lower())


def pick(row, name):
    for a in ALIASES[name]:
        if a in row and row[a] not in (None, ''):
            return row[a].strip()
    return ''


def files(args):
    out = []
    for a in args:
        if os.path.isdir(a): out += glob.glob(os.path.join(a, '*.csv'))
        else: out += glob.glob(a)
    return out


def save_row(con, r):
    """Upsert one COLA row (dict with any header names). Returns 'new', 'updated' or None (no TTB ID)."""
    row = {key(k): v for k, v in r.items() if k}
    row = {k: (v or '') for k, v in row.items()}
    tid = pick(row, 'ttb_id')
    if not tid:
        return None
    had = con.execute('select 1 from cola where ttb_id=?', (tid,)).fetchone()
    con.execute("""INSERT INTO cola(ttb_id,status,class_type,origin,brand,fanciful,applicant,permit,date_issued,serial,raw,imported)
                   VALUES(?,?,?,?,?,?,?,?,?,?,?,?)
                   ON CONFLICT(ttb_id) DO UPDATE SET status=excluded.status,class_type=excluded.class_type,origin=excluded.origin,
                   brand=excluded.brand,fanciful=excluded.fanciful,applicant=excluded.applicant,permit=excluded.permit,
                   date_issued=excluded.date_issued,serial=excluded.serial,raw=excluded.raw,imported=excluded.imported""",
                (tid, pick(row, 'status'), pick(row, 'class_type'), pick(row, 'origin'), pick(row, 'brand'), pick(row, 'fanciful'),
                 pick(row, 'applicant'), pick(row, 'permit'), pick(row, 'date_issued'), pick(row, 'serial'), json.dumps(r), now()))
    return 'updated' if had else 'new'


def main(args):
    fs = files(args)
    if not fs:
        sys.exit('No CSV files found. Usage: python tools/import_cola_csv.py file.csv [folder ...]')
    con = connect()
    total = new = skipped = 0
    for f in fs:
        with open(f, newline='', encoding='utf-8-sig', errors='replace') as fh:
            for r in csv.DictReader(fh):
                res = save_row(con, r)
                if res is None: skipped += 1; continue
                total += 1
                if res == 'new': new += 1
        con.execute("INSERT INTO crawl_log(source,query,rows,at,note) VALUES('cola-csv',?,?,?,'')", (os.path.basename(f), total, now()))
    con.commit()
    print('rows read: %d  new: %d  updated: %d  skipped (no TTB ID): %d' % (total, new, total - new, skipped))


if __name__ == '__main__':
    main(sys.argv[1:])
