-- Record of the migration applied to project mgzdloqhlprwyqocctah on 2026-12-18 as "saved_reviews".
-- Every Claude review is kept and can be read again later:
--   kind       worked out from cache_key, so the identify function needs no change:
--              'label:...' = label photo read, 'upc:...' = barcode lookup, 'shelf:...' = whole-shelf review, else bottle review
--   bottle_id  which bottle a bottle review is about ('' for older rows the app matches by name)
--   by_name    who asked (household display name at the time)
--   context    what was asked with it: shelf price, whether it was on the shelf, the label read
-- Household members can read each other's bottle and shelf reviews; label and barcode reads stay private to the person.

alter table public.ai_analyses
  add column if not exists kind text generated always as (
    case when cache_key like 'label:%' then 'label' when cache_key like 'upc:%' then 'upc'
         when cache_key like 'shelf:%' then 'shelf' else 'bottle' end) stored,
  add column if not exists bottle_id text not null default '' check (char_length(bottle_id) <= 200),
  add column if not exists by_name text not null default '' check (char_length(by_name) <= 80),
  add column if not exists context jsonb not null default '{}'::jsonb check (octet_length(context::text) <= 4000);

create index if not exists ai_analyses_hh_kind_time on public.ai_analyses (household_id, kind, created_at desc);

drop policy if exists ai_select_household on public.ai_analyses;
create policy ai_select_household on public.ai_analyses for select to authenticated
  using (kind in ('bottle', 'shelf') and household_id is not null and private.is_member(household_id));

-- older rows: who asked, and the bottle where the name matches one catalog bottle exactly
update public.ai_analyses a set by_name = m.display_name
  from public.members m where m.user_id = a.user_id and m.household_id = a.household_id and a.by_name = '';
update public.ai_analyses a set bottle_id = v.id
  from (values ('W.L. Weller 12 Year', 'weller-12'), ('Wild Turkey Rare Breed', 'g-rare-breed'), ('Evan Williams Black Label', 'g-evan-williams'),
               ('W.L. Weller C.Y.P.B.', 'weller-cypb'), ('Weller C.Y.P.B.', 'weller-cypb'), ('Old Grand-Dad 114', 'g-ogd-114'),
               ('Old Grand-Dad Bottled-in-Bond', 'g-ogd-bib'), ('W.L. Weller Full Proof', 'weller-full-proof'),
               ('Maker''s Mark Cask Strength', 'mm-cask-strength'), ('Blanton''s Original Single Barrel', 'blantons-original')) as v(name, id)
  where a.kind = 'bottle' and a.bottle_id = '' and a.bottle_name = v.name;

grant update (bottle_id, by_name) on public.ai_analyses to service_role;
