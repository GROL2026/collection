# Bourbon database tools (Step 2)

Local SQLite database: `db/bourbon.db` (not committed). Handbook bottles are "curated" and are never overwritten by crawls.

Run from the project folder in Command Prompt, one command per line:

    python tools\init_db.py
    python tools\import_cola_csv.py path\to\exports
    python tools\export_site.py

1. `init_db.py` creates the database and loads the 269 handbook bottles and 45 collections.
2. `import_cola_csv.py` imports CSV files saved from the TTB Public COLA Registry
   (search, then "Save search results to file"). Overlapping exports are fine (rows are keyed by TTB ID).
3. `export_site.py` rewrites `data/bottles.json` for the website: handbook bottles plus one catalog entry per
   brand + product name from the label approvals (whiskey classes only). Add `--bourbon-only` to keep bourbon only.

Source: TTB Public COLA Registry, https://www.ttbonline.gov/colasonline/publicSearchColasBasic.do
(federal label approvals - authoritative for what exists, with no prices or ratings).

## Crawler: cola_fetch.py

Crawls the TTB Public COLA Registry (whiskey classes, 1996 to today) into `db\bourbon.db`.
Resumable (Ctrl+C is safe), polite (2 s between requests), and splits any window that hits TTB's result cap down to single days.

    python tools\cola_fetch.py probe      first run: checks the site layout, saves db\probe\
    python tools\cola_fetch.py run        full crawl (can take hours; rerun to resume)
    python tools\cola_fetch.py update     last 60 days only (weekly)
    python tools\cola_fetch.py status     progress

Or run everything with `tools\crawl.bat run` (add `--all-classes` to include every spirit).
Windows flagged INCOMPLETE in the `windows` table were single days that still hit the cap.
