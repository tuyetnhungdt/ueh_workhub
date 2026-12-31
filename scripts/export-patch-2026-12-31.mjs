// Sinh supabase/patch-2026-12-31-zalo-gio-hoc.sql từ src/data/update202612.js (chạy: node scripts/export-patch-2026-12-31.mjs)
import { writeFileSync } from 'node:fs'
import { UPDATES, NEW_ITEMS } from '../src/data/update202612.js'
const P = 'p_rennes', AT = '2026-12-31T00:00:00.000Z'
const q = (s) => `'${String(s).replace(/'/g, "''")}'`
const j = (v) => q(JSON.stringify(v)) + '::jsonb'
const rows = UPDATES.map((u) => `  (${j({ ...u.match, projectId: P })}, ${u.half ? q(u.half) : 'null'}, ${j(u.set.map(([k, v, old = []]) => ({ k, v, old })))}, ${u.note ? q(u.note) : 'null'})`)
const news = NEW_ITEMS.map(([module, id, data, by]) => `  (${q(`${P}_${id}`)}, ${j({ ...data, id: `${P}_${id}`, projectId: P, module, createdBy: `@@${by}@@`, updatedBy: `@@${by}@@`, createdAt: AT, updatedAt: AT })})`)
writeFileSync(new URL('../supabase/patch-2026-12-31-zalo-gio-hoc.sql', import.meta.url), `-- CẬP NHẬT (31/12/2026): giờ học thực tế, buổi nghỉ / dạy bù, hợp đồng, đoàn công tác, phòng thi, vi phạm thi, 3 ghi chú vận hành.
-- Chạy trong Supabase → SQL Editor → Run. Chạy lại nhiều lần không sao.
-- Chỉ điền ô trống hoặc thay đúng giá trị cũ đã biết; ô nào đã được sửa tay trên web thì giữ nguyên. Không xóa bản ghi nào.
-- File sinh tự động, không sửa tay.
do $$
declare
  u record; r record; s jsonb; d jsonb; cur jsonb; uid text; hit int; n int := 0;
begin
  create temp table _upd (m jsonb, half text, sets jsonb, note text) on commit drop;
  insert into _upd (m, half, sets, note) values
${rows.join(',\n')};
  for u in select * from _upd loop
    hit := 0;
    for r in select id, data from public.records
      where kind = 'items' and data @> u.m
        and (u.half is null or ((data->>'start') < '12:00') = (u.half = 'am')) loop
      hit := hit + 1;
      d := r.data;
      for s in select * from jsonb_array_elements(u.sets) loop
        cur := d->(s->>'k');
        if cur is null or cur in ('""'::jsonb, 'null'::jsonb) or (s->'old') @> jsonb_build_array(cur) then
          d := d || jsonb_build_object(s->>'k', s->'v');
        end if;
      end loop;
      if u.note is not null and position(u.note in coalesce(d->>'note', '')) = 0 then
        d := d || jsonb_build_object('note', case when coalesce(d->>'note', '') = '' then u.note else (d->>'note') || E'\\n' || u.note end);
      end if;
      if d is distinct from r.data then
        update public.records set data = d, updated_at = now() where kind = 'items' and id = r.id;
        n := n + 1;
      end if;
    end loop;
    if hit = 0 then raise notice 'Không tìm thấy bản ghi: %', u.m; end if;
  end loop;
  raise notice 'Đã cập nhật % bản ghi', n;

  create temp table _new (id text, data jsonb) on commit drop;
  insert into _new (id, data) values
${news.join(',\n')};
  for r in select * from (values ('u2', 'tamnvt@ueh.edu.vn'), ('u3', 'anhhtp@ueh.edu.vn')) as m(seed_id, email) loop
    uid := (select id from public.records where kind = 'users' and lower(data->>'email') = r.email limit 1);
    if uid is not null then
      update _new set data = replace(data::text, '"@@' || r.seed_id || '@@"', to_jsonb(uid)::text)::jsonb;
    end if;
  end loop;
  insert into public.records (kind, id, data, updated_at) select 'items', id, data, now() from _new
  on conflict (kind, id) do nothing;
end $$;

select data->>'date' as ngay, data->>'start' as bat_dau, data->>'end' as ket_thuc, data->>'course' as hoc_phan, data->>'mode' as hinh_thuc, data->>'status' as trang_thai
from public.records where kind = 'items' and data->>'projectId' = '${P}' and data->>'module' = 'sessions' order by 1, 2;
`)
console.log(rows.length, 'cập nhật,', news.length, 'bản ghi mới')
