-- Applied to the live "collection" Supabase project on 2026-12-15 (record only; do not re-run blindly).
-- 2. Last owner can't leave or be removed by a signed-in user (admin/cascade deletes with no auth.uid() are unaffected)
create or replace function public.members_last_owner_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and old.role = 'owner'
     and exists (select 1 from public.households h where h.id = old.household_id)
     and not exists (select 1 from public.members m where m.household_id = old.household_id and m.role = 'owner' and m.user_id <> old.user_id) then
    raise exception 'a household must keep at least one owner';
  end if;
  return old;
end $$;
revoke all on function public.members_last_owner_guard() from public, anon, authenticated;
drop trigger if exists members_last_owner_guard on public.members;
create trigger members_last_owner_guard before delete on public.members
for each row execute function public.members_last_owner_guard();

-- 3. Friends are read-only on shared data
create or replace function private.can_write(hid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members m where m.household_id = hid and m.user_id = (select auth.uid()) and m.role in ('owner','member'));
$$;
drop policy if exists hc_all on public.household_colls;
create policy hc_select on public.household_colls for select to authenticated using (private.is_member(household_id));
create policy hc_insert on public.household_colls for insert to authenticated with check (private.can_write(household_id));
create policy hc_update on public.household_colls for update to authenticated using (private.can_write(household_id)) with check (private.can_write(household_id));
create policy hc_delete on public.household_colls for delete to authenticated using (private.can_write(household_id));
drop policy if exists hs_all on public.household_settings;
create policy hs_select on public.household_settings for select to authenticated using (private.is_member(household_id));
create policy hs_insert on public.household_settings for insert to authenticated with check (private.can_write(household_id));
create policy hs_update on public.household_settings for update to authenticated using (private.can_write(household_id)) with check (private.can_write(household_id));
create policy hs_delete on public.household_settings for delete to authenticated using (private.can_write(household_id));
