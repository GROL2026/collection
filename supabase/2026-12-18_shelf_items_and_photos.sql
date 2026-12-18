-- Record of the migration applied to project mgzdloqhlprwyqocctah on 2026-12-18 (Phase 1: bottle inventory).
-- Physical bottles live in household_items as kind 'shelf' (one row per bottle, shared by the household, synced like
-- custom bottles). Photos of the label and receipt go in the private bucket shelf-photos, path <household_id>/<bottle_id>/<file>.jpg.
alter table public.household_items drop constraint household_items_kind_check;
alter table public.household_items add constraint household_items_kind_check
  check (kind in ('bottle','coll','extra','edit','budget','shelf'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('shelf-photos', 'shelf-photos', false, 1048576, array['image/jpeg'])
on conflict (id) do nothing;

create policy shelf_photos_select on storage.objects for select to authenticated
  using (bucket_id = 'shelf-photos' and private.is_member(((storage.foldername(name))[1])::uuid));
create policy shelf_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'shelf-photos' and private.can_write(((storage.foldername(name))[1])::uuid));
create policy shelf_photos_update on storage.objects for update to authenticated
  using (bucket_id = 'shelf-photos' and private.can_write(((storage.foldername(name))[1])::uuid))
  with check (bucket_id = 'shelf-photos' and private.can_write(((storage.foldername(name))[1])::uuid));
create policy shelf_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'shelf-photos' and private.can_write(((storage.foldername(name))[1])::uuid));
