-- UEH WorkHub – TẠO SẴN TÀI KHOẢN cho 4 người phụ trách Song bằng UEH – Rennes
-- Chạy trong Supabase → SQL Editor → Run (SAU schema.sql, security.sql, seed-rennes.sql). Chạy lại nhiều lần không tạo trùng.
--
-- • Mỗi người được 1 MÃ KÍCH HOẠT ngẫu nhiên (in ra ở bảng kết quả cuối). Quản trị gửi riêng mã cho từng người.
-- • Lần đầu đăng nhập: email + mã kích hoạt → web BẮT BUỘC đặt mật khẩu riêng (mã hết hiệu lực).
-- • Sau đó mỗi người tự đổi mật khẩu trong menu tài khoản → "Đổi mật khẩu".
-- • Tài khoản đã có sẵn thì KHÔNG bị đổi. Ai quên mật khẩu: thêm email vào v_reset rồi Run lại → cấp mã kích hoạt mới.
-- • Mã chỉ hiện MỘT LẦN ở bảng kết quả; database chỉ lưu bản băm, không xem lại được.
-- Sau khi chạy file này, chạy tiếp supabase/real-data.sql để gắn công việc/dữ liệu đúng người.

create temp table if not exists _ma_kich_hoat (ten text, email text, ma_kich_hoat text, ghi_chu text) on commit preserve rows;
truncate _ma_kich_hoat;

do $$
declare
  v_reset text[] := array[]::text[];  -- ← VD: array['tamnvt@ueh.edu.vn'] để cấp lại mã cho người quên mật khẩu
  p record;
  v_uid uuid;
  v_code text;
  v_pid text;
  v_role text;
begin
  for p in select * from (values
    ('TS. Tô Công Nguyên Bảo',    'baotcn@ueh.edu.vn',       'Quản lý dự án',  'admin',           'manager',         '#03616a'),
    ('ThS. Nguyễn Văn Thiện Tâm', 'tamnvt@ueh.edu.vn',       'Nhân sự chính',  'academic_admin',  'academic_admin',  '#d4712f'),
    ('ThS. Hoàng Thị Phương Anh', 'anhhtp@ueh.edu.vn',       'Nhân sự chính',  'program_officer', 'program_officer', '#2563eb'),
    ('Đào Thị Tuyết Nhung',       'tuyetnhungdt@ueh.edu.vn', 'Trợ lý',         'assistant',       'assistant',       '#0891b2')
  ) as t(name, email, title, sys_role, proj_role, color) loop

    v_code := upper(encode(extensions.gen_random_bytes(5), 'hex'));  -- 10 ký tự 0-9A-F
    select id into v_uid from auth.users where lower(email) = p.email limit 1;

    if v_uid is null then
      -- 1) Tạo tài khoản đăng nhập (email đã xác nhận, không cần thư xác nhận)
      v_uid := gen_random_uuid();
      insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
        confirmation_token, email_change, email_change_token_new, recovery_token)
      values ('00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated', p.email,
        extensions.crypt(v_code, extensions.gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}'::jsonb,
        jsonb_build_object('name', p.name, 'title', p.title, 'must_change_password', true), now(), now(),
        '', '', '', '');
      insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
      values (gen_random_uuid(), v_uid, v_uid::text,
        jsonb_build_object('sub', v_uid::text, 'email', p.email, 'email_verified', true), 'email', now(), now(), now());
      insert into _ma_kich_hoat values (p.name, p.email, v_code, 'Tài khoản mới');
    elsif p.email = any(v_reset) then
      update auth.users
         set encrypted_password = extensions.crypt(v_code, extensions.gen_salt('bf')),
             raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || '{"must_change_password": true}'::jsonb,
             updated_at = now()
       where id = v_uid;
      insert into _ma_kich_hoat values (p.name, p.email, v_code, 'Cấp lại mã (quên mật khẩu)');
    else
      insert into _ma_kich_hoat values (p.name, p.email, '—', 'Đã có tài khoản, giữ nguyên mật khẩu');
    end if;

    -- 2) Hồ sơ người dùng trong web: gắn với tài khoản; hồ sơ đã có thì giữ nguyên quyền
    select id into v_pid from public.records where kind = 'users' and lower(data->>'email') = p.email limit 1;
    if v_pid is null then
      v_pid := 'u_' || substr(md5(p.email), 1, 10);
      insert into public.records (kind, id, data) values ('users', v_pid, jsonb_build_object(
        'id', v_pid, 'name', p.name, 'email', p.email, 'title', p.title, 'role', p.sys_role,
        'status', 'active', 'color', p.color, 'authId', v_uid::text));
    else
      update public.records set data = data || jsonb_build_object('authId', v_uid::text, 'status', 'active'), updated_at = now()
       where kind = 'users' and id = v_pid;
    end if;

    -- 3) Thành viên dự án Song bằng UEH – Rennes
    update public.records
       set data = jsonb_set(data, '{members}', coalesce(data->'members', '[]'::jsonb) || jsonb_build_array(jsonb_build_object('userId', v_pid, 'role', p.proj_role))),
           updated_at = now()
     where kind = 'projects' and id = 'p_rennes'
       and not (coalesce(data->'members', '[]'::jsonb) @> jsonb_build_array(jsonb_build_object('userId', v_pid)));
  end loop;
end $$;

-- Mã kích hoạt (chỉ hiện lần này). Gửi riêng cho từng người, KHÔNG gửi chung nhóm.
select * from _ma_kich_hoat;
