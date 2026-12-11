# Collection (collection.fairclouds.com)

Bourbon wishlist and collection planner. Static site, zero cost, no build step.

- `index.html`, `style.css`, `app.js` - the site
- `verdict.js` - the "Should I buy?" tab (#/buy)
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
- `help.js` / `help.css`: a welcome screen on first visit (remembered in this browser; open it again from Help, or add `?welcome` to the address) and a Help panel from the **?** button in the top bar or **F1**. Esc closes both.

## Passwords
Signed in: sync panel, **Change password** (10+ characters). Signed out: **Forgot your password?** sends a reset link
(PKCE flow; the link must be opened in the same browser that asked for it, and lands on the site with `?code=`, which
`sync.js` exchanges for a session and then asks for the new password). Reset emails go through Supabase's built-in mailer,
which only delivers to project members until a custom SMTP sender is set up (Supabase dashboard > Authentication > SMTP).
