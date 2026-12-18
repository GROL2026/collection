-- Record of the migration applied to project mgzdloqhlprwyqocctah on 2026-12-18.
-- Live Claude analysis (Shop tab). One row per analysis the "analyze" Edge Function produced.
-- Used as a cache (same bottle + same profile + same question within 7 days = no new API call),
-- as the per-person daily limit, and as a usage log (tokens and web searches) for keeping an eye on cost.
-- Only the Edge Function (service role) writes here; people can read their own rows.

create table if not exists public.ai_analyses (
  id            bigint generated always as identity primary key,
  user_id       uuid not null references auth.users(id) on delete cascade,
  household_id  uuid references public.households(id) on delete cascade,
  cache_key     text not null check (char_length(cache_key) <= 128),
  bottle_name   text not null default '' check (char_length(bottle_name) <= 300),
  model         text not null default '' check (char_length(model) <= 80),
  result        jsonb not null default '{}'::jsonb check (octet_length(result::text) <= 40000),
  sources       jsonb not null default '[]'::jsonb check (octet_length(sources::text) <= 20000),
  input_tokens  integer not null default 0,
  output_tokens integer not null default 0,
  searches      integer not null default 0,
  cached        boolean not null default false,
  created_at    timestamptz not null default now()
);

create index if not exists ai_analyses_user_time on public.ai_analyses (user_id, created_at desc);
create index if not exists ai_analyses_key_time on public.ai_analyses (user_id, cache_key, created_at desc);

alter table public.ai_analyses enable row level security;

create policy ai_select_own on public.ai_analyses for select to authenticated using (user_id = (select auth.uid()));
-- no insert/update/delete policies: only the Edge Function (service role) writes.

-- This project grants no table privileges by default, so the Edge Function's server role needs explicit grants
-- (applied 2026-12-18 as migration ai_analyses_grants).
grant select on public.members to service_role;
grant select, insert on public.ai_analyses to service_role;
grant select on public.ai_analyses to authenticated;   -- row-level security still limits people to their own rows
