"""Stable ids for label-registry products. Must match ids.js exactly (the site recomputes them from brand + name)."""
import re, unicodedata


def norm_key(s):
    s = '' if s is None else str(s)
    raw = re.sub(r'\s+', ' ', s).strip().lower()
    n = unicodedata.normalize('NFKD', s)
    n = ''.join(c for c in n if not unicodedata.combining(c)).lower().replace('&', ' and ')
    n = re.sub(r'[^a-z0-9]+', ' ', n).strip()
    return n or raw


def _units(s):
    b = s.encode('utf-16-le')
    return [b[i] | (b[i + 1] << 8) for i in range(0, len(b), 2)]


def cyrb53(s):
    M = 0xffffffff
    h1, h2 = 0xdeadbeef, 0x41c6ce57
    for ch in _units(s):
        h1 = ((h1 ^ ch) * 2654435761) & M
        h2 = ((h2 ^ ch) * 1597334677) & M
    h1 = ((((h1 ^ (h1 >> 16)) * 2246822507) & M) ^ (((h2 ^ (h2 >> 13)) * 3266489909) & M)) & M
    h2 = ((((h2 ^ (h2 >> 16)) * 2246822507) & M) ^ (((h1 ^ (h1 >> 13)) * 3266489909) & M)) & M
    return 4294967296 * (2097151 & h2) + h1


def b36(n):
    d = '0123456789abcdefghijklmnopqrstuvwxyz'
    if n == 0: return '0'
    out = ''
    while n: n, r = divmod(n, 36); out = d[r] + out
    return out


def cola_id(brand, name):
    return 'c-' + b36(cyrb53(norm_key(brand) + '|' + norm_key(name)))
