-- CẬP NHẬT (12/12/2026): sửa lỗi "xóa tin Zalo xong tải lại vẫn thấy" và bật đồng bộ thời gian thực.
-- Nguyên nhân: chính sách xóa cũ chỉ cho Quản lý dự án xóa tin/việc, và không ai xóa được "activities"/"notifications" -> Supabase âm thầm bỏ qua lệnh xóa.
-- Chạy trong Supabase -> SQL Editor -> Run. An toàn chạy lại nhiều lần.

-- 1) Thành viên dự án được xóa tin Zalo, việc tạo từ tin Zalo, nhật ký hoạt động; mỗi người xóa được thông báo và bình luận của chính mình
drop policy if exists "delete zalo cleanup" on public.records;
create policy "delete zalo cleanup" on public.records for delete to authenticated using (
  (kind = 'items' and data->>'box' = 'Zalo nhóm' and public.is_member(data->>'projectId'))
  or (kind = 'tasks' and data ? 'fromItem' and public.is_member(data->>'projectId'))
  or (kind = 'activities' and public.is_member(data->>'projectId'))
  or (kind = 'notifications' and data->>'userId' = public.my_profile_id())
  or (kind = 'comments' and data->>'userId' = public.my_profile_id())
);

-- 2) Bật thời gian thực cho bảng records (nếu chưa bật)
alter table public.records replica identity full;
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'records') then
    alter publication supabase_realtime add table public.records;
  end if;
end $$;

select policyname, cmd from pg_policies where tablename = 'records' and cmd = 'DELETE';
