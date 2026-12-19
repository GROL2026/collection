# Collection (collection.fairclouds.com)

Bourbon wishlist and collection planner. Static site, zero cost, no build step.

- `index.html`, `style.css`, `app.js` - the site
- `shop.js` - the Bottles tab (#/bottles; old #/shop, #/buy and #/catalog links redirect): search-as-you-type, the browse list
  (app.js `browseHtml`, formerly the Catalog tab), bottle card, Claude's live analysis
- `search.js` - forgiving predictive search (typos, nicknames, shorthand); pure functions, tested in `tests/shop.test.js`
- `scan.js` - barcode scanner (camera; native BarcodeDetector, else `vendor/zxing-browser-0.2.1.min.js`, MIT/Apache-2.0, loaded on first use)
- `supabase/functions/identify` - barcode lookup: confirmed codes (`upc_map`), then UPCitemdb / Open Food Facts, then Claude with web search
- `profile.js` - "My collector profile" (Settings) and the "For you" score
- `data/guide.json` - the built-in guide: ~380 expressions with built-in collectability ratings (built by `tools/build_guide.py` from `tools/guide_src.py`)
- `supabase/functions/analyze` - Edge Function that asks Claude about one bottle (see below)
- `shelf.js` - the Shelf tab (#/shelf): one record per physical bottle, photos of the label and receipt (see below)
- `sync.js` - optional sign-in and household sync (Supabase). `vendor/` holds the pinned supabase-js build
- `data/bottles.json` - the bottle catalog (Step 2 will grow this)
- `data/collections.json` - starter collections from The Bourbon Collector's Handbook 2026
- `tools/build_catalog.py` - regenerates both data files from the handbook definitions

Run locally (the page loads JSON, so it needs a web server):

    python -m http.server 8000

then open http://localhost:8000

Your wishlist, ownership and custom collections are stored in the browser (localStorage).
Use Settings > Export backup to save or move them.

Bottle shape (catalog): id, brand, name, producer, cat, proof, age, year, note

## Sync (Supabase)

Sign in from the chip in the header. Have/Want and bottle details are per person; collection status,
notes, custom collections and budget are shared by the household. localStorage stays the working copy,
so the site works offline and without signing in. "Erase my data" clears this browser only; signing in
restores it from the cloud. The Supabase URL and publishable key in `sync.js` are public by design:
row-level security on every table does the protecting.

## Editing collections

The Handbook collections are a starting point. Every collection can be edited: text (completion rule, acquisition
priority, watch for, tip, summary), goals (rename, add, delete, which bottles count), each bottle's scope/role,
and bottles can be removed. Handbook collections can be hidden and restored from Settings, and reset to the Handbook
version from Edit collection. Edits to Handbook collections are stored as an overlay (`cedits`), so fields you did not
change keep following the Handbook. Custom collections are edited in place. Edits sync with the household.

## Welcome screen and help
- `help/index.html`: the full training guide for beginners at collection.fairclouds.com/help (standalone page, no app scripts; lesson ticks are remembered in the browser). Reached from the **?** menu (Quick help, Training guide, Welcome screen), the Help panel, the top of Settings and the page footer.
- `help.js` / `help.css`: a welcome screen on first visit (remembered in this browser; open it again from Help, or add `?welcome` to the address) and a Help panel from the **?** button in the top bar or **F1**. Esc closes both.

## Passwords
Signed in: sync panel, **Change password** (10+ characters). Signed out: **Forgot your password?** sends a reset link
(PKCE flow; the link must be opened in the same browser that asked for it, and lands on the site with `?code=`, which
`sync.js` exchanges for a session and then asks for the new password). Reset emails go through Supabase's built-in mailer,
which only delivers to project members until a custom SMTP sender is set up (Supabase dashboard > Authentication > SMTP).

## TTB label registry (Step 2 data)

`data/cola.json` holds ~22,700 domestic whiskey products (one per brand + product name) taken from the federal label approvals.
It is loaded only when the Bottles tab or "Add bottle" is used. A registry bottle is copied into the household's
own bottles (`customBottles`, which syncs) the first time you tap Have, Want or Add on it, so wishlists and collections never depend on
this file staying the same. It shows what exists, not what is for sale: no price, proof or age.

Rebuild after a crawl (from the `collection` working folder, not this repo): `py tools\export_cola.py`, then copy `data\cola.json` here.

## Bottles tab and Claude's live analysis

Bottles (formerly the separate Shop and Catalog tabs) is built for standing in a store: one search box, with the full
browse list (producer/type filters, label registry) under it when the box is empty (suggestions as you type, typos and nicknames OK), then one card per
bottle with the bottom line (Grab it / Worth a look / Pass), collectability 0-100, "For you" (from the collector profile in
Settings), a price check and how it fits your collections.

- **Built-in rating** (instant, offline, free): `data/guide.json`. Edit `tools/guide_src.py` and run `py tools\build_guide.py`.
- **Collector profile**: stored per person as `U.bottles._profile`, so it syncs through `user_bottles` with no schema change.
- **Claude's live analysis**: only for the bottle someone opens (never for search results or the registry). The browser calls the
  Supabase Edge Function `analyze` (signed-in owner/member only), which calls the Claude API with web search and logs every answer in
  `public.ai_analyses` (tokens and searches, for cost tracking). Same bottle + same profile + same price within 7 days = saved answer,
  no new API call; the browser also keeps answers for 7 days. Daily limit per person: `AI_DAILY_LIMIT` fresh analyses and label reads (100, set Dec 18 2026; 25 if unset).
  - Needs the secret `ANTHROPIC_API_KEY` (Supabase dashboard > Edge Functions > Secrets). Without it the site shows the built-in rating only.
  - Optional secrets: `AI_MODEL` (default `claude-sonnet-5-5`), `AI_DAILY_LIMIT` (25 if unset; set to 100), `AI_MAX_SEARCHES` (3, 0 = no web search), `AI_ALLOW_FRIENDS` (`1`).
  - Usage so far (Supabase SQL editor): `select date(created_at), count(*), sum(input_tokens), sum(output_tokens), sum(searches) from ai_analyses group by 1 order by 1 desc;`

## Barcode scanning

The scan button in the Bottles search box reads a UPC/EAN with the camera (or a typed number) and calls the `identify` Edge Function.
A live read counts only when the same number is read twice within 2 s (curved labels cause misreads that can still pass the check digit).
1. `public.upc_map` - barcodes someone already confirmed -> the bottle opens straight away (free).
2. UPCitemdb (free trial API, about 100 lookups a day) and Open Food Facts -> a product title, matched to bottles with `matchTitle` in search.js.
3. Only if both know nothing: Claude with web search (cached 30 days in `ai_analyses` as `upc:<code>`, counts toward the daily limit).
An unknown barcode offers **Photograph the front label**: the label identifies the bottle and the barcode goes with it.
A barcode is saved to `upc_map` (for everyone; owners and members, not friends) only when someone taps **Yes, remember it** on the bottle
page: nothing is linked silently. Opened from a known barcode, the page says "Opened from barcode ... Wrong bottle?" so a bad link can be fixed.

### Label photos
"Photo of label" in the scanner (or a camera photo when live video is blocked) sends a JPEG of at most 2000 px to `identify`
(action `label`, `images`: up to 3 photos of one bottle). Claude reads them together: brand, producer and town, expression, proof, age,
batch, bottle number, year, barrel and store pick. The camera runs at up to 4K and **Take photo** keeps the sharpest of three frames; a
barcode visible in the photo is decoded too and offered for linking. One photo is normally enough: a side photo is optional (batch and
bottle numbers, or when no match is found), up to 3, one daily-limit use per read.
Matching (`resolveLabel` in shop.js): only bottles from the brand or producer on the label count. One exact match (brand and expression,
or the plain brand bottle when the label shows no expression) opens directly. Otherwise a shortlist of up to 30 same-brand bottles (one per
distinct name, so the registry's repeated filings don't crowd it) goes to `identify` action `pick`, where a small model (`AI_PICK_MODEL`,
default claude-haiku-5-5; not counted toward the daily limit) picks the entry that is the same product; a high or medium pick opens with
"Identified from your label photo. Not right?". Otherwise the choices are shown with **Add "<name>"**. Tests: `tests/scanmatch.test.js`. What was read travels to the bottle
card, to Claude's analysis, and onto a new Shelf record (batch, bottle number, proof, barrel, store pick, size).
Logged in `ai_analyses` as `label:<uuid>`, never cached (every photo is different). Photos are not stored.

## Shelf (physical bottles)

The Shelf tab holds one record per physical bottle, shared by the household: status (sealed, open, left the shelf),
fill level and opened date, location, store pick, barrel, batch, laser code, proof and size, date acquired, where it came from,
all-in cost, replacement value (with an as-of date), a reason when it leaves the shelf (Finished, Gifted, Broken, Lost, Other),
notes, and photos of the front label and the receipt. Export shelf (CSV) is on the tab.

- Records live in `U.shelf` and sync as `household_items` rows of kind `shelf` (migration `supabase/2026-12-18_shelf_items_and_photos.sql`).
- **Have now means "on the shelf".** The first time a browser opens this version it moves the household's old Have marks onto the
  shelf, one bottle each, carrying date, cost, source, location and condition (`migrate` in shelf.js; ids `m-<bottle>`, so two browsers
  doing it at once make the same records). `U.shelf._on` marks the switch and lists what was moved, so a bottle later finished or
  deleted is never re-created. Tapping Have adds a bottle (and takes it off your Want list); tapping it again opens the shelf for it.
- Photos are resized in the browser to about 200 KB JPEG and stored in the private Supabase bucket `shelf-photos`
  (`<household>/<bottle>/<label|receipt>-<stamp>.jpg`); only household members can read them, owners and members can add or delete.
  Signed-in only. Deleting a record deletes its photos.
- **Scan my collection** (#/shelf/scan): inventory mode for going through bottles you already own. Pick a location once, then scan
  barcodes one after another; each bottle goes straight onto the Shelf (no verdict, price check or Claude analysis). An unknown barcode
  falls back to a label photo (or a name search) and the barcode is then remembered for everyone. A bottle whose expression is already
  on the Shelf (e.g. moved from the old Have list) is asked about once: "That bottle" checks it off and fills in location and label details,
  "Another bottle" adds a second one. Session list with Undo. Records get `checked` (date). Label reads count toward `AI_DAILY_LIMIT`
  (set to 100 on Dec 18 2026); barcodes don't.
- Replacement value is for insurance; the app has no sell feature (Ohio does not allow private resale).
- Tests: `node --test tests/*.test.js` (shelf.test.js covers the move from Have, filters, CSV and the sync keys).

## Shelf insights

`#/shelf/insights` (the card at the top of the Shelf): a character line for the shelf, unicorns, trophy case, how rare,
who made it, proof ladder, age, style, flavors, sets in progress, doubles, gaps and store-price value. Worked out in
the browser from the shelf plus `data/guide.json` and the Handbook collections (`insights.js`); no AI call. Tap a bar
to see its bottles. Stoppers count toward sets but not as bottles.

## Claude's reviews (saved)

Every review Claude writes is kept (`public.ai_analyses`, readable by the whole household) and can be read again:
bottle reviews (before or after buying) under "Claude's past reviews" on each bottle card; the latest whole-shelf review
on Shelf insights ("Review my shelf", one Claude call, `analyze` function with `mode: "shelf"`); all of them at
`#/shelf/reviews` (`reviews.js`). Label photo reads and barcode lookups stay private and are not listed.
