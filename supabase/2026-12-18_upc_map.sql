-- Record of the migration applied to project mgzdloqhlprwyqocctah on 2026-12-18 (migration upc_map).
-- Barcodes confirmed by users: which bottle a UPC/EAN is. Shared by every user of the site; written only by the
-- "identify" Edge Function (service role), readable by signed-in users.
create table if not exists public.upc_map (
  upc          text primary key check (upc ~ '^[0-9]{8,14}$'),
  bottle_id    text not null check (char_length(bottle_id) between 1 and 200),
  name         text not null default '' check (char_length(name) <= 300),
  brand        text not null default '' check (char_length(brand) <= 200),
  lookup_title text not null default '' check (char_length(lookup_title) <= 300),
  confirmed_by uuid references auth.users(id) on delete set null,
  household_id uuid references public.households(id) on delete set null,
  confirmations integer not null default 1,
  updated_at   timestamptz not null default now()
);
alter table public.upc_map enable row level security;
create policy upc_select on public.upc_map for select to authenticated using (true);
grant select on public.upc_map to authenticated;
grant select, insert, update on public.upc_map to service_role;
