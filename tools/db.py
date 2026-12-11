"""Shared helpers for the bourbon database (SQLite, one local file: db/bourbon.db)."""
import os, re, sqlite3, json, datetime

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
DB_PATH = os.path.join(ROOT, 'db', 'bourbon.db')
DATA_DIR = os.path.join(ROOT, 'data')

SCHEMA = """
CREATE TABLE IF NOT EXISTS bottles(
  id TEXT PRIMARY KEY, brand TEXT, name TEXT NOT NULL, producer TEXT, cat TEXT DEFAULT 'bourbon',
  proof REAL, age TEXT, year INTEGER, note TEXT,
  source TEXT NOT NULL,            -- handbook | cola | manual | ...
  curated INTEGER DEFAULT 0,       -- 1 = hand-curated (handbook); never overwritten by crawls
  updated TEXT);
CREATE TABLE IF NOT EXISTS cola(
  ttb_id TEXT PRIMARY KEY, status TEXT, class_type TEXT, origin TEXT, brand TEXT, fanciful TEXT,
  applicant TEXT, permit TEXT, date_issued TEXT, serial TEXT, raw TEXT, imported TEXT);
CREATE INDEX IF NOT EXISTS cola_brand ON cola(brand, fanciful);
CREATE TABLE IF NOT EXISTS collections(id TEXT PRIMARY KEY, json TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS crawl_log(id INTEGER PRIMARY KEY, source TEXT, query TEXT, rows INTEGER, at TEXT, note TEXT);
"""


def now():
    return datetime.datetime.now().replace(microsecond=0).isoformat()


def connect():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    con = sqlite3.connect(DB_PATH)
    con.row_factory = sqlite3.Row
    con.executescript(SCHEMA)
    return con


def slug(s):
    return re.sub(r'[^a-z0-9]+', '-', (s or '').lower()).strip('-')


def norm(s):
    """Normalized key for matching names across sources."""
    s = (s or '').lower().replace('&', 'and')
    s = re.sub(r"[^a-z0-9 ]+", '', s)
    s = re.sub(r'\b(kentucky|straight|bourbon|whiskey|whisky|the)\b', ' ', s)
    return re.sub(r'\s+', ' ', s).strip()


def cat_from_class(text):
    t = (text or '').upper()
    if 'BOURBON' in t: return 'bourbon'
    if 'RYE' in t: return 'rye'
    if 'WHEAT' in t: return 'wheat-whiskey'
    if 'CORN' in t: return 'corn-whiskey'
    if 'MALT' in t: return 'malt'
    if 'BLEND' in t: return 'blend'
    if 'WHISK' in t: return 'american-whiskey'
    return 'other'
