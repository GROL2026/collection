#!/usr/bin/env python3
"""Crawl the TTB Public COLA Registry into db/bourbon.db - built to be left running and to yield the most data.

How it gets everything
  * Splits the registry into windows: one per whiskey class/type code x calendar year (from --from-year).
  * If a window returns too much (result cap / "too many results"), it is split in half, down to single days.
  * Every window is stored in the database, so you can stop and resume at any time (Ctrl+C is safe).
  * Polite: pauses between requests, backs off on errors, waits out TTB maintenance windows.
  * 'update' mode re-crawls only the recent past, so a weekly run picks up new label approvals.

Commands (run from the project folder, one per line):
    python tools\\cola_fetch.py probe        first run: saves what the site looks like to db\\probe\\ (checks the setup)
    python tools\\cola_fetch.py run          full crawl (resumable)
    python tools\\cola_fetch.py update       only the last 60 days
    python tools\\cola_fetch.py status       progress
    python tools\\cola_fetch.py repair       clean up damaged rows from earlier runs, then re-queue them (then run 'run')

Options: --from-year 1996  --delay 2.0  --all-classes (every spirits class, not only whiskey)  --cap N

Standard library only. Source: https://www.ttbonline.gov/colasonline/publicSearchColasAdvanced.do
"""
import argparse, csv, datetime, http.cookiejar, io, json, os, re, sys, time, urllib.error, urllib.parse, urllib.request
from html.parser import HTMLParser
import ssl
try:                                   # use the Windows certificate store (fixes "unable to get local issuer certificate")
    import truststore; truststore.inject_into_ssl()
except Exception:
    pass
from db import connect, now, ROOT
from import_cola_csv import save_row, key, ttb_csv_rows

BASE = os.environ.get('COLA_BASE', 'https://www.ttbonline.gov/colasonline/')
SEARCH_PAGE = 'publicSearchColasAdvanced.do'
CLASS_LOOKUP = 'lookupProductClassTypeCode.do?action=search&display=all'
CLASS_SELECT = 'searchCriteria.classTypeCodeArrayByCode'
UA = 'Mozilla/5.0 (compatible; BourbonCollectionCatalog/1.0; personal research; contact webmaster@fairclouds.com)'
WHISKEY_WORDS = ('WHISK', 'BOURBON', 'RYE', 'MALT', 'CORN')
PROBE_DIR = os.path.join(ROOT, 'db', 'probe')


class Down(Exception):
    pass


# ------------------------------------------------------------------ html helpers
class Page(HTMLParser):
    """Collects forms, links and tables from an HTML page."""
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.forms, self.links, self.tables = [], [], []
        self._form = self._a = self._tbl = self._row = self._cell = self._sel = None
        self._opt = None

    def handle_starttag(self, tag, a):
        a = {k: (v or '') for k, v in a}
        if tag == 'form':
            self._form = {'action': a.get('action', ''), 'method': a.get('method', 'get').lower(), 'fields': [], 'selects': {}}
            self.forms.append(self._form)
        elif tag == 'input' and self._form is not None and a.get('name'):
            t = a.get('type', 'text').lower()
            if t in ('checkbox', 'radio') and 'checked' not in a and True:
                self._form['fields'].append((a['name'], a.get('value', ''), t + '-unchecked'))
            else:
                self._form['fields'].append((a['name'], a.get('value', ''), t))
        elif tag == 'select' and self._form is not None and a.get('name'):
            self._sel = a['name']
            self._form['selects'][self._sel] = []
        elif tag == 'option' and self._sel:
            self._opt = [a.get('value', ''), '', 'selected' in a]
            self._form['selects'][self._sel].append(self._opt)
        elif tag == 'a':
            self._a = [a.get('href', ''), '']
            self.links.append(self._a)
        elif tag == 'table':
            self._tbl = []
            self.tables.append(self._tbl)
        elif tag == 'tr' and self._tbl is not None:
            self._row = []
            self._tbl.append(self._row)
        elif tag in ('td', 'th') and self._row is not None:
            self._cell = ['']
            self._row.append(self._cell)

    def handle_endtag(self, tag):
        if tag == 'form': self._form = None
        elif tag == 'select': self._sel = None
        elif tag == 'option': self._opt = None
        elif tag == 'a': self._a = None
        elif tag in ('td', 'th'): self._cell = None
        elif tag == 'tr': self._row = None
        elif tag == 'table': self._tbl = None

    def handle_data(self, d):
        if self._a is not None: self._a[1] += d
        if self._cell is not None: self._cell[0] += d
        if self._opt is not None: self._opt[1] += d


def parse(html):
    p = Page()
    p.feed(html)
    for t in p.tables:
        for i, r in enumerate(t):
            t[i] = [re.sub(r'\s+', ' ', c[0]).strip() for c in r]
    p.links = [(h, re.sub(r'\s+', ' ', t).strip()) for h, t in p.links]
    return p


def result_rows(p):
    """Rows of the results table (the one with a 'TTB ID' header) as dicts."""
    best = []
    for t in p.tables:
        for i, r in enumerate(t):
            if any(key(c) == 'ttbid' for c in r):
                hdr = r
                rows = [dict(zip(hdr, x)) for x in t[i + 1:] if len(x) == len(hdr) and re.search(r'\d{8,}', ' '.join(x))]
                if len(rows) > len(best): best = rows
    return best


# ------------------------------------------------------------------ http
class Client:
    def __init__(self, delay):
        self.delay = delay
        self.jar = http.cookiejar.CookieJar()
        hs = [urllib.request.HTTPCookieProcessor(self.jar)]
        if os.environ.get('COLA_INSECURE') == '1':     # last resort only; TTB data is public, nothing secret is sent
            ctx = ssl.create_default_context(); ctx.check_hostname = False; ctx.verify_mode = ssl.CERT_NONE
            hs.append(urllib.request.HTTPSHandler(context=ctx))
        self.op = urllib.request.build_opener(*hs)
        self.op.addheaders = [('User-Agent', UA), ('Accept', 'text/html,text/csv,*/*')]
        self.last = 0.0
        self.n = 0

    def _wait(self):
        gap = time.time() - self.last
        if gap < self.delay: time.sleep(self.delay - gap)

    def fetch(self, url, data=None, tries=4):
        if data is not None and not isinstance(data, bytes):
            data = urllib.parse.urlencode(data, doseq=True).encode()
        for k in range(tries):
            self._wait()
            try:
                with self.op.open(url, data, timeout=60) as r:
                    body = r.read().decode(r.headers.get_content_charset() or 'utf-8', 'replace')
                    self.last = time.time(); self.n += 1
                    return body, r.geturl()
            except urllib.error.HTTPError as e:
                self.last = time.time()
                if e.code in (503, 502, 504):
                    if k == tries - 1: raise Down('HTTP %d (maintenance?)' % e.code)
                    time.sleep(30 * (k + 1)); continue
                if e.code == 429:
                    time.sleep(120); continue
                raise
            except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
                self.last = time.time()
                if k == tries - 1: raise Down(str(e))
                time.sleep(15 * (k + 1))
        raise Down('gave up')


# ------------------------------------------------------------------ site logic
class Cola:
    def __init__(self, delay, cap):
        self.c = Client(delay)
        self.cap = cap
        self.seen_max = {}      # observed row count -> times seen (to learn the site's result cap)
        self.form = None

    def open_form(self):
        html, url = self.c.fetch(urllib.parse.urljoin(BASE, SEARCH_PAGE))
        p = parse(html)
        form = None
        for f in p.forms:
            names = ' '.join(n for n, _, _ in f['fields']).lower()
            if 'datecompletedfrom' in names: form = f; break
        if not form:
            raise SystemExit('Could not find the search form on %s (run "probe" and send me db\\probe).' % url)
        form['url'] = urllib.parse.urljoin(url, form['action'] or SEARCH_PAGE)
        self.form = form
        return form

    def field(self, pattern):
        for n, v, t in self.form['fields']:
            if re.search(pattern, n, re.I): return n
        for n in self.form['selects']:
            if re.search(pattern, n, re.I): return n
        return None

    def classes(self, all_classes):
        """(code, description) for whiskey classes, read from the search form's by-code drop-down
        (options look like '101 - STRAIGHT BOURBON WHISKY'). Whiskey = codes 100-199."""
        out = []
        sel = self.form['selects'].get(CLASS_SELECT) if self.form else None
        for v, t, _ in (sel or []):
            v = v.strip()
            if not v: continue
            desc = re.sub(r'^\s*\w+\s*-\s*', '', t).strip() or t.strip()
            out.append((v, desc))
        if not out:
            try:
                html, _ = self.c.fetch(urllib.parse.urljoin(BASE, CLASS_LOOKUP))
                for t in parse(html).tables:
                    for r in t:
                        if len(r) >= 2 and re.fullmatch(r'\d{1,4}', r[0] or ''):
                            out.append((r[0], r[1]))
            except Exception as e:
                print('class lookup failed (%s)' % e)
        if not all_classes:    # whiskey classes 100-199, minus imports (Scotch, Irish, Canadian, other imported) and flavored whiskey
            out = [(c, d) for c, d in out if c.isdigit() and 100 <= int(c) <= 199 and not any(w in d.upper() for w in ('SCOTCH', 'IRISH', 'CANADIAN', 'IMPORTED', 'FLAVORED'))]
        else:
            out = [(c, d) for c, d in out if c.strip('0')]          # drop the 0/00/000 admin-withdrawal codes
        return out

    def submit(self, code, d1, d2):
        f = self.form
        skip = ('submit', 'button', 'image', 'checkbox-unchecked', 'radio-unchecked', 'reset')
        data = [(n, v) for n, v, t in f['fields'] if t not in skip and n != 'searchCriteria.classTypeDesired']
        # drop-downs: send only ones that have a real selection (the multi-selects default to the '--Select--' placeholder)
        for n, opts in f['selects'].items():
            sel = [v for v, _, s in opts if s and v]
            for v in sel: data.append((n, v))
        def setf(name, value):
            data[:] = [(n, v) for n, v in data if n != name]
            data.append((name, value))
        def need(pattern):
            nm = self.field(pattern)
            if not nm: raise SystemExit('Search form has no field matching %r (run "probe").' % pattern)
            return nm
        setf(need(r'datecompletedfrom'), d1.strftime('%m/%d/%Y'))
        setf(need(r'datecompletedto'), d2.strftime('%m/%d/%Y'))
        setf('searchCriteria.classTypeDesired', 'code')          # search by class/type code
        setf(CLASS_SELECT, code)
        if f['method'] == 'get':
            return self.c.fetch(f['url'] + '?' + urllib.parse.urlencode(data))
        return self.c.fetch(f['url'], data)

    def collect(self, code, d1, d2):
        """Fetch every result row for one window. Returns (rows, overflow)."""
        html, url = self.submit(code, d1, d2)
        p = parse(html)
        text = re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', html))
        rows = result_rows(p)
        overflow = bool(re.search(r'(more than|exceed|too many|limit|maximum|truncat|refine your|narrow)[^.]{0,80}(result|record|row)', text, re.I))
        m = re.search(r'Total Matching Records:\s*(\d[\d,]*)', text, re.I) or re.search(r'\bof\s+(\d[\d,]*)\s*\(', text) or re.search(r'(\d[\d,]*)\s+(?:results?|records?)\b', text, re.I)
        total = int(m.group(1).replace(',', '')) if m else None
        # best path: the "Save Search Results To File" popup URL returns the whole result set as one CSV
        got_export = False
        m_exp = re.search(r"popup\('(publicSaveSearchResultsToFile\.do[^']*)'", html)
        if m_exp and rows:
            try:
                body, _ = self.c.fetch(urllib.parse.urljoin(url, m_exp.group(1)))
                if re.search(r'ttb\s*id', body[:400], re.I) and ',' in body[:400]:
                    crows = ttb_csv_rows(body)
                    for r in crows:
                        for k in list(r):
                            if k and key(k) == 'ttbid': r[k] = (r[k] or '').strip("'\" ")
                    if len(crows) >= len(rows):
                        rows, got_export = crows, True
            except Exception as e:
                print('  (export failed: %s; paging instead)' % e)
        # fallback: page through with "Next >" (20 rows a page)
        if (len(rows) < total) if total is not None else not got_export:
            seen = {(r.get('TTB ID') or '').strip("'") for r in rows}
            pages = 0
            while pages < 3000 and (total is None or len(rows) < total):
                nxt = next((h for h, t in p.links if 'pgfcn=nextset' in h or re.fullmatch(r'next\W*', t, re.I)), None)
                if not nxt: break
                html, url = self.c.fetch(urllib.parse.urljoin(url, nxt))
                p = parse(html)
                more = [r for r in result_rows(p) if r.get('TTB ID') not in seen]
                if not more: break
                seen.update(r.get('TTB ID') for r in more)
                rows += more
                pages += 1
        if total is not None and len(rows) < total: overflow = True
        n = len(rows)
        if total is None and n >= self.cap: overflow = True        # no total shown: fall back to the row cap
        return rows, overflow


# ------------------------------------------------------------------ crawl state (windows table)
def init_windows(con):
    con.execute("""CREATE TABLE IF NOT EXISTS windows(
        id INTEGER PRIMARY KEY, class_code TEXT, class_desc TEXT, d1 TEXT, d2 TEXT, status TEXT DEFAULT 'pending',
        rows INTEGER DEFAULT 0, note TEXT, at TEXT, UNIQUE(class_code, d1, d2))""")
    con.commit()


def seed(con, classes, from_year, to_date, only_after=None):
    today = to_date
    for code, desc in classes:
        if not only_after:
            con.execute("INSERT OR IGNORE INTO windows(class_code,class_desc,d1,d2) VALUES(?,?,?,?)", (code, desc, datetime.date(from_year, 1, 1).isoformat(), today.isoformat()))
            continue
        for y in range(from_year, today.year + 1):
            d1 = datetime.date(y, 1, 1); d2 = min(datetime.date(y, 12, 31), today)
            if only_after:
                if d2 < only_after: continue
                d1 = max(d1, only_after)
            con.execute("INSERT OR IGNORE INTO windows(class_code,class_desc,d1,d2) VALUES(?,?,?,?)", (code, desc, d1.isoformat(), d2.isoformat()))
    con.commit()


def status(con):
    init_windows(con)
    r = {k: v for k, v in con.execute("select status, count(*) from windows group by status")}
    n = con.execute("select count(*) from cola").fetchone()[0]
    print('windows: %s' % (', '.join('%s=%d' % kv for kv in sorted(r.items())) or 'none yet'))
    print('COLA rows in database: %d' % n)
    for row in con.execute("select class_type, count(*) c from cola group by class_type order by c desc limit 8"):
        print('  %-45s %d' % (row[0], row[1]))


def _crawl(con, cola, args, only_after, prog):
    cola.open_form()
    todo = con.execute("select count(*) from windows where status in ('pending','running')").fetchone()[0]
    if not todo or only_after:
        classes = cola.classes(args.all_classes)
        if not classes: raise SystemExit('No whiskey class/type codes found (run "probe").')
        print('classes:', ', '.join('%s %s' % c for c in classes))
        seed(con, classes, args.from_year, datetime.date.today(), only_after)
    done = 0
    while True:
        w = con.execute("select * from windows where status in ('pending','running') order by d1 desc, class_code limit 1").fetchone()
        if not w: break
        d1, d2 = datetime.date.fromisoformat(w['d1']), datetime.date.fromisoformat(w['d2'])
        con.execute("update windows set status='running', at=? where id=?", (now(), w['id'])); con.commit()
        if cola.c.n and cola.c.n % 400 == 0: cola.open_form()   # refresh the session now and then
        rows, overflow = cola.collect(w['class_code'], d1, d2)
        if overflow and d1 < d2:
            mid = d1 + (d2 - d1) // 2
            con.execute("INSERT OR IGNORE INTO windows(class_code,class_desc,d1,d2) VALUES(?,?,?,?)", (w['class_code'], w['class_desc'], d1.isoformat(), mid.isoformat()))
            con.execute("INSERT OR IGNORE INTO windows(class_code,class_desc,d1,d2) VALUES(?,?,?,?)", (w['class_code'], w['class_desc'], (mid + datetime.timedelta(days=1)).isoformat(), d2.isoformat()))
            con.execute("update windows set status='split', rows=? where id=?", (len(rows), w['id']))
            # keep what we did get - it is still valid data
        new = 0
        for r in rows:
            if save_row(con, r) == 'new': new += 1
        if not (overflow and d1 < d2):
            con.execute("update windows set status='done', rows=?, note=? where id=?",
                        (len(rows), 'INCOMPLETE: single-day window hit the cap' if overflow else '', w['id']))
        con.commit()
        done += 1; prog['done'] += 1
        left = con.execute("select count(*) from windows where status in ('pending','running')").fetchone()[0]
        print('%s %s..%s  rows=%d new=%d%s  | queue=%d total=%d' % (w['class_code'], w['d1'], w['d2'], len(rows), new, ' SPLIT' if overflow and d1 < d2 else '',
              left, con.execute('select count(*) from cola').fetchone()[0]))
    print('Crawl finished.')


def run(args, only_after=None):
    """Crawl with automatic retries: if TTB drops the connection, wait, start a fresh session and carry on."""
    con = connect(); init_windows(con)
    fails = 0
    while True:
        cola = Cola(args.delay, args.cap)
        prog = {'done': 0}
        try:
            _crawl(con, cola, args, only_after, prog)
            return
        except Down as e:
            con.execute("update windows set status='pending' where status='running'"); con.commit()
            if prog['done']: fails = 0
            fails += 1
            if fails > 12:
                print('\nTTB keeps refusing connections (%s). Progress is saved - run this again later.' % e)
                return
            wait = min(60 * fails, 600)
            print('\nTTB dropped the connection (%s). Waiting %d s, then retrying (%d of 12)...' % (e, wait, fails))
            try: time.sleep(wait)
            except KeyboardInterrupt:
                print('\nStopped. Progress is saved - run the same command again to resume.'); return
        except KeyboardInterrupt:
            con.execute("update windows set status='pending' where status='running'"); con.commit()
            print('\nStopped. Progress is saved - run the same command again to resume.')
            return


def repair(args):
    """Remove garbage/damaged rows left by the old CSV parser and retire stale crawl windows, so the next 'run' re-crawls cleanly."""
    con = connect(); init_windows(con)
    ok = "ttb_id GLOB '" + '[0-9]' * 14 + "'"
    bad = "(class_type is null or class_type='' or class_type GLOB '[0-9]*' or brand is null or brand='')"
    n1 = con.execute("delete from cola where not (%s)" % ok).rowcount
    n2 = con.execute("delete from cola where %s" % bad).rowcount
    if n1 + n2:      # damaged rows were found: everything fetched with the old parser is suspect
        con.execute("update windows set status='superseded' where status in ('done','split')")
    stale = con.execute("update windows set status='superseded' where status in ('pending','running')").rowcount
    con.commit()
    print('removed %d garbage and %d damaged rows; retired %d old crawl windows' % (n1, n2, stale))


def probe(args):
    os.makedirs(PROBE_DIR, exist_ok=True)
    cola = Cola(args.delay, args.cap)
    html, url = cola.c.fetch(urllib.parse.urljoin(BASE, SEARCH_PAGE))
    open(os.path.join(PROBE_DIR, 'search_page.html'), 'w', encoding='utf-8').write(html)
    form = cola.open_form()
    info = {'form_url': form['url'], 'method': form['method'], 'fields': form['fields'],
            'selects': {k: v[:30] for k, v in form['selects'].items()}}
    classes = cola.classes(False)
    info['whiskey_classes'] = classes
    # test windows: the last 90 days of the main bourbon / rye / whiskey classes, stopping at the first that returns rows
    if classes:
        today = datetime.date.today()
        by = dict(classes)
        order = [c for c in ('101', '141', '111', '102', '100') if c in by] or [classes[0][0]]
        info['tried'] = []
        for code in order:
            html, url = cola.submit(code, today - datetime.timedelta(days=90), today)
            p = parse(html)
            rows = result_rows(p)
            info['tried'].append({'class': code, 'rows': len(rows), 'no_results_msg': 'No results were found' in html})
            open(os.path.join(PROBE_DIR, 'sample_results.html'), 'w', encoding='utf-8').write(html)
            info['sample_rows'] = rows[:3]
            info['sample_links'] = p.links[:40]
            info['sample_tables'] = [t[:4] for t in p.tables if len(t) > 2][:3]
            print('class %s: %d rows parsed%s' % (code, len(rows), ' (site says no results)' if 'No results were found' in html else ''))
            if rows:
                nxt = next((h for h, t in p.links if 'pgfcn=nextset' in h), None)
                info['next_link'] = nxt
                if nxt:
                    h2, _ = cola.c.fetch(urllib.parse.urljoin(url, nxt))
                    r2 = result_rows(parse(h2))
                    info['page2'] = {'rows': len(r2), 'first_id': r2[0].get('TTB ID') if r2 else None, 'page1_first_id': rows[0].get('TTB ID')}
                    print('page 2: %d rows, first id %s (page 1 started %s)' % (len(r2), info['page2']['first_id'], info['page2']['page1_first_id']))
                m = re.search(r"popup\('(publicSaveSearchResultsToFile\.do[^']*)'", html)
                if m:
                    sp, _ = cola.c.fetch(urllib.parse.urljoin(url, m.group(1)))
                    open(os.path.join(PROBE_DIR, 'save_page.html'), 'w', encoding='utf-8').write(sp)
                    info['save_page_url'] = m.group(1)
                    print('saved the Save-To-File page too (save_page.html)')
                break
    json.dump(info, open(os.path.join(PROBE_DIR, 'probe.json'), 'w', encoding='utf-8'), indent=1)
    print('Saved probe files to', PROBE_DIR)
    print('form:', form['url'], form['method'])
    print('whiskey classes found:', len(classes))
    if classes: print('sample rows parsed:', len(info.get('sample_rows', [])))
    print('If rows parsed is 0 but the site did return results, send db\\probe\\sample_results.html and probe.json.')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('cmd', choices=['probe', 'run', 'update', 'status', 'repair'])
    ap.add_argument('--from-year', type=int, default=1996)
    ap.add_argument('--delay', type=float, default=2.0)
    ap.add_argument('--cap', type=int, default=1000, help='treat this many rows in one window as "truncated" (auto-learned too)')
    ap.add_argument('--all-classes', action='store_true')
    a = ap.parse_args()
    if a.cmd == 'status': return status(connect())
    if a.cmd == 'probe':
        try: return probe(a)
        except Down as e: sys.exit('TTB is not answering: %s\nIf this is a certificate error: py -m pip install truststore' % e)
    if a.cmd == 'repair': return repair(a)
    if a.cmd == 'update': return run(a, only_after=datetime.date.today() - datetime.timedelta(days=60))
    return run(a)


if __name__ == '__main__':
    main()
