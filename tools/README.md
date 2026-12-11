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
