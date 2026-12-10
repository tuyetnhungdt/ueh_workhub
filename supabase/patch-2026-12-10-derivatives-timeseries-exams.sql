-- CẬP NHẬT RIÊNG (10/12/2026): 2 đề thi mới lấy từ thư mục Drive cập nhật cùng ngày
-- (Sản phẩm phái sinh – giữa kỳ, GV Martin; Kinh tế lượng chuỗi thời gian – cuối kỳ, GV Tavera)
-- + sửa hồ sơ GV Franck Martin: bỏ 1 file từng gắn nhầm vào "Syllabus" — nội dung thật là đề thi giữa kỳ Phái sinh,
--   nay đã đưa đúng vào mục Khảo thí (đề thi exams_245 bên dưới). CHỈ sửa đúng field syllabi, không đụng field nào khác
--   của hồ sơ Martin (để không ghi đè nếu ai đó đã tự cập nhật hồ sơ này trên web).
-- An toàn chạy nhiều lần (ON CONFLICT DO UPDATE theo id cho 2 đề thi; UPDATE có điều kiện cho hồ sơ Martin).
-- Chạy trong Supabase → SQL Editor → Run.

do $$
declare
  r record;
  uid text;
begin
  create temp table _real (kind text, id text, data jsonb) on commit drop;
  insert into _real (kind, id, data) values
  ('items', 'p_rennes_i_exams_245', '{"id":"p_rennes_i_exams_245","projectId":"p_rennes","module":"exams","createdBy":"@@u2@@","updatedBy":"@@u2@@","createdAt":"2026-11-14T00:00:00.000Z","updatedAt":"2026-11-14T00:00:00.000Z","course":"Sản phẩm phái sinh","examType":"Giữa kỳ","className":"K50–K51","date":"2026-12-04","grader":"Franck Martin","status":"","paperStatus":"Đã nhận đề từ GV","steps":[],"files":[{"name":"MTE Derivatives 2026 en.docx","rel":"Lịch giảng và Học liệu phía Rennes/Lịch giảng và Học liệu phía Rennes/Derivatives - Prof. Martin/MTE Derivatives 2026 en.docx","type":"application/vnd.openxmlformats-officedocument.wordprocessingml.document","at":"2026-11-14T00:00:00.000Z"}],"note":"Tiêu đề đề thi: \"Mid Term Exam, 04.12.2026, 2 hours\" (thang 21 điểm; MCQ đúng/sai + bài tập định giá quyền chọn theo mô hình Black–Scholes)."}'::jsonb),
  ('items', 'p_rennes_i_exams_246', '{"id":"p_rennes_i_exams_246","projectId":"p_rennes","module":"exams","createdBy":"@@u2@@","updatedBy":"@@u2@@","createdAt":"2026-11-14T00:00:00.000Z","updatedAt":"2026-11-14T00:00:00.000Z","course":"Kinh tế lượng chuỗi thời gian","examType":"Cuối kỳ","className":"K50–K51","date":"","grader":"Christophe Tavera","status":"","paperStatus":"Đã nhận đề từ GV","steps":[],"files":[{"name":"FINAL EXAM UEH TIME SERIES.docx","rel":"Lịch giảng và Học liệu phía Rennes/Lịch giảng và Học liệu phía Rennes/Time series econometrics - Tavera 11.2026/FINAL EXAM UEH TIME SERIES.docx","type":"application/vnd.openxmlformats-officedocument.wordprocessingml.document","at":"2026-11-14T00:00:00.000Z"}],"note":"Tên file \"FINAL EXAM UEH TIME SERIES.docx\" nhưng tiêu đề trong file lại ghi \"Time Series Econometrics - MID TERM EXAM – Nov 2026 (2h)\" (khác bài giữa kỳ đã có ở trên, bài đó ghi \"(1h)\" và dùng Simple Exponential Smoothing; bài này dùng Double Exponential Smoothing) – cần Rennes xác nhận đây đúng là đề thi cuối kỳ trước khi dùng để tổ chức thi."}'::jsonb);

  for r in select * from (values
    ('u2', 'tamnvt@ueh.edu.vn')
  ) as m(seed_id, email) loop
    uid := (select id from public.records where kind = 'users' and lower(data->>'email') = r.email limit 1);
    if uid is not null then
      update _real set data = replace(data::text, '"@@' || r.seed_id || '@@"', to_jsonb(uid)::text)::jsonb;
    end if;
  end loop;

  insert into public.records (kind, id, data, updated_at)
  select kind, id, data, now() from _real
  on conflict (kind, id) do update set data = excluded.data, updated_at = now();

  -- Sửa đúng 1 field của hồ sơ Martin, giữ nguyên mọi field khác (kể cả nếu ai đã sửa trên web)
  update public.records
    set data = jsonb_set(data, '{syllabi}', '[]'::jsonb), updated_at = now()
    where kind = 'items' and id = 'p_rennes_i_lecturers_44'
      and data->'syllabi' @> '[{"rel":"MTE Derivatives 2026 en.docx"}]'::jsonb;
end $$;

select id, data->>'course' as hoc_phan, data->>'examType' as loai, data->>'grader' as gv from public.records where id in ('p_rennes_i_exams_245', 'p_rennes_i_exams_246');
select id, data->'syllabi' as syllabi from public.records where id = 'p_rennes_i_lecturers_44';
