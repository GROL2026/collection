# Collection (collection.fairclouds.com)

Bourbon wishlist and collection planner. Static site, zero cost, no build step.

- `index.html`, `style.css`, `app.js` - the site
- `data/bottles.json` - the bottle catalog (Step 2 will grow this)
- `data/collections.json` - starter collections from The Bourbon Collector's Handbook 2026
- `tools/build_catalog.py` - regenerates both data files from the handbook definitions

Run locally (the page loads JSON, so it needs a web server):

    python -m http.server 8000

then open http://localhost:8000

Your wishlist, ownership and custom collections are stored in the browser (localStorage).
Use Settings > Export backup to save or move them.

Bottle shape (catalog): id, brand, name, producer, cat, proof, age, year, note
