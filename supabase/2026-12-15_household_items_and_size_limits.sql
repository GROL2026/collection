-- Record of the migration applied to project mgzdloqhlprwyqocctah on 2026-12-15.
-- Step 4: one row per shared item instead of one settings blob per household.
-- Step 6: size limits on stored text/JSON.

create table if not exists public.household_items (
  household_id uuid not null references public.households(id) on delete cascade,
  kind         text not null check (kind in ('bottle','coll','extra','edit','budget')),
  item_id      text not null check (char_length(item_id) between 1 and 200),
  data         jsonb not null default '{}'::jsonb check (octet_length(data::text) <= 100000),
  updated_at   timestamptz not null default now(),
  primary key (household_id, kind, item_id)
);

alter table public.household_items enable row level security;

create policy hi_select on public.household_items for select to authenticated using (private.is_member(household_id));
create policy hi_insert on public.household_items for insert to authenticated with check (private.can_write(household_id));
create policy hi_update on public.household_items for update to authenticated using (private.can_write(household_id)) with check (private.can_write(household_id));
create policy hi_delete on public.household_items for delete to authenticated using (private.can_write(household_id));

alter publication supabase_realtime add table public.household_items;

-- Copy anything already in the old blob (a no-op when the blob is empty).
insert into public.household_items (household_id, kind, item_id, data)
select s.household_id, 'bottle', b->>'id', b from public.household_settings s, jsonb_array_elements(s.custom_bottles) b where b->>'id' is not null
on conflict do nothing;
insert into public.household_items (household_id, kind, item_id, data)
select s.household_id, 'coll', c->>'id', c from public.household_settings s, jsonb_array_elements(s.custom_colls) c where c->>'id' is not null
on conflict do nothing;
insert into public.household_items (household_id, kind, item_id, data)
select s.household_id, 'extra', e.key, jsonb_build_object('v', e.value) from public.household_settings s, jsonb_each(s.extra) e where jsonb_array_length(e.value) > 0
on conflict do nothing;
insert into public.household_items (household_id, kind, item_id, data)
select s.household_id, 'edit', e.key, jsonb_build_object('v', e.value) from public.household_settings s, jsonb_each(s.edits) e where e.value <> '{}'::jsonb
on conflict do nothing;
insert into public.household_items (household_id, kind, item_id, data)
select s.household_id, 'budget', 'budget', jsonb_build_object('v', s.budget) from public.household_settings s where s.budget <> 0
on conflict do nothing;

-- Size limits (checked against existing rows when added).
alter table public.user_bottles    add constraint user_bottles_data_size  check (octet_length(data::text) <= 20000);
alter table public.user_bottles    add constraint user_bottles_note_size  check (char_length(note) <= 5000);
alter table public.household_colls add constraint household_colls_note_size check (char_length(note) <= 5000);
alter table public.members         add constraint members_display_name_size check (char_length(display_name) <= 80);
alter table public.households      add constraint households_name_size check (char_length(name) <= 120);
