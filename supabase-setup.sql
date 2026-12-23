-- Chỉ chạy khi quản trị viên quyết định bật đồng bộ. Các bảng riêng đã tồn tại trên dự án hiện tại.
begin;
alter table public."ThietBi" alter column fingerprint set default encode(sha256(convert_to(gen_random_uuid()::text,'UTF8')),'hex'), add column "userId" uuid unique references auth.users(id);
grant select("userId",duyet) on public."ThietBi" to authenticated;
grant select on public."Nhanvien",public."BanLuuTet",public."AnhNenTet" to authenticated;
grant insert(id,parent,event,settings) on public."BanLuuTet" to authenticated;
grant insert(id,image) on public."AnhNenTet" to authenticated;
create policy own_approved on public."ThietBi" for select to authenticated using (duyet and "userId"=(select auth.uid()));
create policy approved_roster on public."Nhanvien" for select to authenticated using (exists(select 1 from public."ThietBi" where duyet and "userId"=(select auth.uid())));
create policy approved_versions on public."BanLuuTet" for select to authenticated using (exists(select 1 from public."ThietBi" where duyet and "userId"=(select auth.uid())));
create policy append_version on public."BanLuuTet" for insert to authenticated with check (
  exists(select 1 from public."ThietBi" where duyet and "userId"=(select auth.uid())) and id<>parent
  and parent=coalesce((select id from public."BanLuuTet" order by "createdAt" desc limit 1),'00000000-0000-0000-0000-000000000000'::uuid)
);
create policy approved_photos on public."AnhNenTet" for select to authenticated using (exists(select 1 from public."ThietBi" where duyet and "userId"=(select auth.uid())));
create policy append_photo on public."AnhNenTet" for insert to authenticated with check (exists(select 1 from public."ThietBi" where duyet and "userId"=(select auth.uid())));

commit;
