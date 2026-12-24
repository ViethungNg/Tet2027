-- Chính sách hiện tại cho dự án đã có bảng và RLS. Đã áp dụng, không cần chạy lại.
begin;
alter table public."ThietBi" alter column fingerprint set default encode(sha256(convert_to(gen_random_uuid()::text,'UTF8')),'hex'), add column "userId" uuid unique references auth.users(id);
grant select("userId",duyet) on public."ThietBi" to authenticated;
grant select on public."Nhanvien",public."BanLuuTet",public."AnhNenTet" to authenticated;
grant insert(id,parent,event,settings) on public."BanLuuTet" to authenticated;
grant insert(id,image) on public."AnhNenTet" to authenticated;
-- Visitors automatically obtain a Supabase Auth anonymous session.
-- No UPDATE or DELETE permissions. Each write only appends a version.
create policy approved_roster on public."Nhanvien" for select to authenticated using ((select auth.uid()) is not null);
create policy approved_versions on public."BanLuuTet" for select to authenticated using ((select auth.uid()) is not null);
create policy approved_photos on public."AnhNenTet" for select to authenticated using ((select auth.uid()) is not null);
create policy append_photo on public."AnhNenTet" for insert to authenticated with check ((select auth.uid()) is not null);
alter table public."BanLuuTet" add column previous_id uuid generated always as (nullif(parent,'00000000-0000-0000-0000-000000000000'::uuid)) stored references public."BanLuuTet"(id);
create policy append_version on public."BanLuuTet" for insert to authenticated with check (
 (select auth.uid()) is not null and id<>parent and id<>'00000000-0000-0000-0000-000000000000'::uuid
 and jsonb_typeof(event->'employees')='array' and jsonb_typeof(event->'prizes')='array' and jsonb_typeof(event->'results')='array'
 and event ?& array['employees','prizes','results'] and jsonb_typeof(settings)='object'
 and jsonb_array_length(event->'prizes')>0 and jsonb_array_length(event->'employees')>0
);
commit;