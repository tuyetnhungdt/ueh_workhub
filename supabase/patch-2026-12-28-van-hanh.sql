-- CẬP NHẬT (28/12/2026): chuẩn bị vận hành chính thức. Chạy trong Supabase → SQL Editor → Run. Chạy lại nhiều lần không sao.
--   1) Thống nhất vai trò quản trị: 'admin' và 'super_admin' là một
--   2) Quyền sửa Tài chính và Điểm chặn ngay trên máy chủ, khớp với quyền trên màn hình
--   3) Sao lưu tự động mỗi ngày, giữ 30 ngày
-- Không xóa, không sửa dữ liệu nghiệp vụ nào.

-- ---------- 1) Quản trị ----------
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.records
    where kind = 'users' and data->>'authId' = auth.uid()::text and data->>'role' in ('admin', 'super_admin')
  )
$$;

create or replace function public.guard_records() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- auth.uid() null = chạy từ SQL Editor/dashboard → cho phép
  if auth.uid() is not null and new.kind = 'users' and not public.is_admin() then
    if new.data->>'role' in ('admin', 'super_admin')
       and (tg_op = 'INSERT' or coalesce(old.data->>'role', '') not in ('admin', 'super_admin')) then
      raise exception 'Chỉ quản trị mới cấp được quyền quản trị';
    end if;
  end if;
  return new;
end
$$;

-- ---------- 2) Quyền sửa Tài chính (transfers, expenses, gl_finance) và Điểm (grades) ----------
-- • Quản trị, quản lý dự án: sửa được hết
-- • Song bằng Rennes: cả ban điều hành (mọi thành viên dự án) sửa được hết, đúng như màn hình đang cho
-- • Dự án khác: theo mục được bật cho vai trò trong Cài đặt dự án; chưa cài thì theo mặc định của web
-- Các mục khác: mọi thành viên dự án vẫn sửa được như trước.
create or replace function public.can_edit_module(pid text, mod text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  p jsonb;
  r text;
  mods jsonb;
begin
  if not public.is_member(pid) then return false; end if;
  if mod is null or mod not in ('transfers', 'expenses', 'gl_finance', 'grades') then return true; end if;
  if pid = 'p_rennes' or public.is_manager(pid) then return true; end if;
  select data into p from public.records where kind = 'projects' and id = pid;
  select m->>'role' into r from jsonb_array_elements(coalesce(p->'members', '[]'::jsonb)) m
   where m->>'userId' = public.my_profile_id() limit 1;
  if p->'rolePermissions'->r->>'isManager' = 'true' then return true; end if;
  if jsonb_typeof(p->'rolePermissions') = 'object' then
    mods := coalesce(p->'rolePermissions'->r->'modules', '[]'::jsonb);
  else
    mods := case r when 'program_officer' then '["transfers", "expenses", "gl_finance"]'::jsonb
                   when 'academic_admin' then '["grades"]'::jsonb
                   else '[]'::jsonb end;
  end if;
  return mods ? '*' or mods ? mod or (mod = 'gl_finance' and mods ? 'expenses');
end
$$;

drop policy if exists "insert scoped" on public.records;
create policy "insert scoped" on public.records for insert to authenticated with check (
  (kind = 'users' and (data->>'authId' = auth.uid()::text or public.is_admin()))
  or (kind = 'projects' and public.is_admin())
  or (kind in ('tasks', 'comments', 'activities') and public.is_member(data->>'projectId'))
  or (kind = 'items' and public.can_edit_module(data->>'projectId', data->>'module'))
  or (kind = 'notifications')
);

drop policy if exists "update scoped" on public.records;
create policy "update scoped" on public.records for update to authenticated
using (
  (kind = 'users' and (
      data->>'authId' = auth.uid()::text
      or public.is_admin()
      or (data->>'authId' is null and lower(data->>'email') = lower(auth.jwt()->>'email'))  -- gắn tài khoản với hồ sơ khai báo sẵn
  ))
  or (kind = 'projects' and public.is_manager(id))
  or (kind in ('tasks', 'comments', 'activities') and public.is_member(data->>'projectId'))
  or (kind = 'items' and public.can_edit_module(data->>'projectId', data->>'module'))
  or (kind = 'notifications' and data->>'userId' = public.my_profile_id())
)
with check (
  (kind = 'users' and (data->>'authId' = auth.uid()::text or public.is_admin()))
  or (kind = 'projects' and public.is_manager(id))
  or (kind in ('tasks', 'comments', 'activities') and public.is_member(data->>'projectId'))
  or (kind = 'items' and public.can_edit_module(data->>'projectId', data->>'module'))
  or (kind = 'notifications')
);

-- ---------- 3) Sao lưu mỗi ngày (bảng riêng, web không đọc/ghi được) ----------
create table if not exists public.records_backup (
  day date not null,
  kind text not null,
  id text not null,
  data jsonb not null,
  updated_at timestamptz,
  primary key (day, kind, id)
);
alter table public.records_backup enable row level security;
revoke all on public.records_backup from public, anon, authenticated;

create or replace function public.backup_records() returns bigint
language plpgsql security definer set search_path = public as $$
declare
  d date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  n bigint;
begin
  -- không ghi bản sao rỗng đè lên lịch sử khi bảng chính vừa bị xóa nhầm
  if not exists (select 1 from public.records) then raise exception 'Bảng records đang trống, không sao lưu'; end if;
  delete from public.records_backup where day = d;
  insert into public.records_backup (day, kind, id, data, updated_at) select d, kind, id, data, updated_at from public.records;
  get diagnostics n = row_count;
  delete from public.records_backup where day < d - 30;
  return n;
end
$$;
revoke all on function public.backup_records() from public, anon, authenticated;

create extension if not exists pg_cron;
select cron.schedule('ueh-sao-luu-hang-ngay', '0 18 * * *', 'select public.backup_records()');  -- 18:00 UTC = 01:00 sáng giờ Việt Nam

-- Chạy ngay bản sao lưu đầu tiên và xem kết quả
select public.backup_records() as so_ban_ghi_da_sao_luu;
select kind, data->>'module' as phan_he, count(*) as so_ban_ghi from public.records group by 1, 2 order by 1, 2;

-- KHI CẦN KHÔI PHỤC (bỏ dấu -- rồi sửa ngày; chỉ lấy lại bản ghi bị mất hoặc bị sửa sai, không xóa dữ liệu mới):
-- insert into public.records (kind, id, data, updated_at)
--   select kind, id, data, now() from public.records_backup where day = '2026-12-28' and kind = 'items'
--   on conflict (kind, id) do update set data = excluded.data, updated_at = now();
