// Sinh supabase/real-data.sql từ dữ liệu khởi tạo (chỉ dữ liệu thật trong src/data/seed.js + rennesReal.js).
// Chạy:  node scripts/export-real-sql.mjs
// Rồi dán supabase/real-data.sql vào Supabase SQL Editor → Run (chạy SAU seed-rennes.sql). Chạy lại nhiều lần không tạo trùng.
import fs from 'node:fs'
import { buildSeed } from '../src/data/seed.js'

const PID = 'p_rennes'
const seed = buildSeed()
const emailOf = Object.fromEntries(seed.users.map((u) => [u.id, u.email]))
const tok = (uid) => (uid && emailOf[uid] ? `@@${uid}@@` : uid)
const pre = (id) => `${PID}_${id}`

const rows = []
const add = (kind, data) => rows.push({ kind, id: data.id, data })

// 34 việc từ gói bàn giao + các đợt có thật (đầu việc thường xuyên s01..s40 đã có từ seed-rennes.sql)
seed.tasks.filter((t) => t.projectId === 'p1' && !t.isStream).forEach((t) => add('tasks', {
  ...t, id: pre(t.id), projectId: PID, parentId: t.parentId ? pre(t.parentId) : null,
  createdBy: tok(t.createdBy), assigneeIds: (t.assigneeIds || []).map(tok),
  checklist: (t.checklist || []).map((c) => ({ ...c, id: pre(c.id) })),
}))
// 56 dòng checklist đối soát K50–K51
seed.checklist.forEach((c) => add('checklist', { ...c, id: pre(c.id), projectId: PID }))
// Văn bản, giảng viên, lịch giảng, khảo thí, đoàn công tác, chi phí
seed.items.filter((i) => i.projectId === 'p1').forEach((i) => add('items', {
  ...i, id: pre(i.id), projectId: PID, createdBy: tok(i.createdBy), updatedBy: tok(i.updatedBy),
  ...(i.tripId ? { tripId: pre(i.tripId) } : {}),
  ...(typeof i.owner === 'string' && emailOf[i.owner] ? { owner: tok(i.owner) } : {}),
}))

const q = (s) => "'" + String(s).replace(/'/g, "''") + "'"
const values = rows.map((r) => `  (${q(r.kind)}, ${q(r.id)}, ${q(JSON.stringify(r.data))}::jsonb)`).join(',\n')
const userMap = Object.entries(emailOf).map(([id, email]) => `    (${q(id)}, ${q(email.toLowerCase())})`).join(',\n')

const sql = `-- UEH WorkHub – NẠP DỮ LIỆU THẬT dự án Song bằng UEH – Rennes và DỌN dữ liệu mẫu
-- Sinh tự động bởi scripts/export-real-sql.mjs (${new Date().toISOString().slice(0, 10)}). Chạy SAU schema.sql, security.sql, add-admin.sql, seed-rennes.sql.
-- Nội dung: ${rows.filter((r) => r.kind === 'tasks').length} công việc, ${rows.filter((r) => r.kind === 'checklist').length} dòng checklist, ${rows.filter((r) => r.kind === 'items').length} bản ghi phân hệ (văn bản, GV, lịch giảng, khảo thí, đoàn, chi phí).
-- Bản ghi đã có cùng id sẽ được GHI ĐÈ bằng dữ liệu nguồn. Dữ liệu mọi người tự nhập trên web (id khác) không bị đụng tới.

do $$
declare
  admin_id text := (select id from public.records where kind = 'users' and data->>'role' in ('admin', 'super_admin') order by updated_at limit 1);
  r record;
  uid text;
begin
  if not exists (select 1 from public.records where kind = 'projects' and id = '${PID}') then
    raise exception 'Chưa có dự án ${PID}. Hãy chạy seed-rennes.sql trước.';
  end if;

  -- 1) Dọn nhân sự mẫu của bản demo cũ (nếu từng được thêm vào)
  delete from public.records where kind = 'users' and (
    lower(data->>'email') like '%@ueh.demo' or lower(data->>'email') like '%@external.partner.vn');

  -- 2) Nạp dữ liệu thật
  create temp table _real (kind text, id text, data jsonb) on commit drop;
  insert into _real (kind, id, data) values
${values};

  -- 3) Gắn đúng người theo email (người chưa có tài khoản → quản trị)
  for r in select * from (values
${userMap}
  ) as m(seed_id, email) loop
    uid := coalesce((select id from public.records where kind = 'users' and lower(data->>'email') = r.email limit 1), admin_id);
    update _real set data = replace(data::text, '"@@' || r.seed_id || '@@"', coalesce(to_jsonb(uid)::text, 'null'))::jsonb;
  end loop;

  insert into public.records (kind, id, data, updated_at)
  select kind, id, data, now() from _real
  on conflict (kind, id) do update set data = excluded.data, updated_at = now();
end $$;

select kind, data->>'module' as phan_he, count(*) from public.records
where data->>'projectId' = '${PID}' group by 1, 2 order by 1, 2;
`
fs.writeFileSync(new URL('../supabase/real-data.sql', import.meta.url), sql)
console.log(`supabase/real-data.sql: ${rows.length} bản ghi`)
