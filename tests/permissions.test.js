// Chạy đúng các file SQL của dự án trên một Postgres thật (pglite, trong bộ nhớ) – không đụng tới Supabase.
import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { savePuts } from '../src/data/records.js'

const sql = (f) => readFileSync(new URL('../supabase/' + f, import.meta.url), 'utf8')
let db
const U = { bao: '00000000-0000-0000-0000-000000000001', tam: '00000000-0000-0000-0000-000000000002', nhung: '00000000-0000-0000-0000-000000000004', boss: '00000000-0000-0000-0000-000000000005', ngoai: '00000000-0000-0000-0000-000000000009' }

const as = async (who, fn) => {
  await db.query(`select set_config('test.uid', $1, false)`, [U[who]])
  await db.exec('set role authenticated')
  try { return await fn() } finally { await db.exec('reset role'); await db.query(`select set_config('test.uid', '', false)`) }
}
// Client tối giản dịch lệnh supabase-js sang đúng câu SQL mà PostgREST chạy
const run = async (q, p) => { try { const r = await db.query(q, p); return { error: null, count: r.affectedRows } } catch (e) { return { error: { message: e.message, code: e.code } } } }
const rowsSql = (rows) => [rows.map((_, i) => `($${i * 4 + 1},$${i * 4 + 2},$${i * 4 + 3}::jsonb,$${i * 4 + 4}::timestamptz)`).join(','), rows.flatMap((r) => [r.kind, r.id, JSON.stringify(r.data), r.updated_at])]
const sb = { from: () => ({
  insert: (r) => { const [v, p] = rowsSql([].concat(r)); return run(`insert into records(kind,id,data,updated_at) values ${v}`, p) },
  upsert: (r) => { const [v, p] = rowsSql([].concat(r)); return run(`insert into records(kind,id,data,updated_at) values ${v} on conflict (kind,id) do update set data=excluded.data, updated_at=excluded.updated_at`, p) },
  update: (d) => ({ match: (m) => run('update records set data=$1::jsonb, updated_at=$2::timestamptz where kind=$3 and id=$4', [JSON.stringify(d.data), d.updated_at, m.kind, m.id]) }),
}) }
const put = (kind, data, x = {}) => ({ op: 'put', kind, data, ...x })
const exists = async (kind, id) => (await db.query('select data from records where kind=$1 and id=$2', [kind, id])).rows[0]?.data

const project = (id, more = {}) => ({ id, name: id, members: [{ userId: 'u_boss', role: 'manager' }, { userId: 'u_tam', role: 'academic_admin' }, { userId: 'u_nhung', role: 'assistant' }], ...more })

beforeAll(async () => {
  db = new PGlite()
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth; create schema storage; create schema cron;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
    grant usage on schema auth to authenticated; 
    create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects(id uuid, bucket_id text, name text, owner uuid);
    create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;
    create table cron.job(name text primary key, schedule text, command text);
    create function cron.schedule(a text, b text, c text) returns bigint language sql as $$ insert into cron.job values (a,b,c) on conflict (name) do update set schedule=excluded.schedule, command=excluded.command; select 1::bigint $$;
    create publication supabase_realtime;`)
  await db.exec(sql('schema.sql'))
  await db.exec(sql('security.sql'))
  await db.exec(sql('patch-2026-12-12-delete-zalo-and-realtime.sql'))
  const seed = [
    ...[['bao', 'admin'], ['tam', 'academic_admin'], ['nhung', 'assistant'], ['boss', 'program_officer'], ['ngoai', 'assistant']].map(([k, role]) => put('users', { id: 'u_' + k, authId: U[k], role, email: k + '@test.local' })),
    put('projects', project('p_rennes')), put('projects', project('p_gialai')),
    put('projects', project('p_khac', { rolePermissions: { academic_admin: { modules: ['grades'] }, assistant: { modules: ['expenses'] } } })),
  ]
  for (const o of seed) await db.query('insert into records(kind,id,data) values ($1,$2,$3::jsonb)', [o.kind, o.data.id, JSON.stringify(o.data)])
  const patch = sql('patch-2026-12-28-van-hanh.sql').replace(/create extension[^;]*;/, '')
  await db.exec(patch); await db.exec(patch) // chạy lại lần hai phải không lỗi
})

describe('giao việc cho người khác', () => {
  const ops = (n) => [put('tasks', { id: 't' + n, projectId: 'p_rennes' }), put('notifications', { id: 'n' + n, userId: 'u_tam', projectId: 'p_rennes' }, { fresh: true })]
  it('cách ghi cũ (gộp một lô UPSERT) bị máy chủ từ chối và mất luôn việc', async () => {
    const r = await as('nhung', () => sb.from().upsert(ops(1).map((o) => ({ kind: o.kind, id: o.data.id, data: o.data, updated_at: new Date().toISOString() }))))
    expect(r.error.message).toMatch(/row-level security/)
    expect(await exists('tasks', 't1')).toBeUndefined()
  })
  it('cách ghi mới lưu được cả việc và thông báo', async () => {
    expect(await as('nhung', () => savePuts(sb, ops(2)))).toEqual({})
    expect(await exists('tasks', 't2')).toBeTruthy()
    expect(await exists('notifications', 'n2')).toBeTruthy()
  })
  it('người nhận đánh dấu đã đọc được', async () => {
    expect(await as('tam', () => savePuts(sb, [put('notifications', { id: 'n2', userId: 'u_tam', read: true })]))).toEqual({})
    expect((await exists('notifications', 'n2')).read).toBe(true)
  })
})

describe('cài đặt dự án', () => {
  it('quản lý dự án (không phải quản trị) lưu được', async () => {
    expect(await as('boss', () => savePuts(sb, [put('projects', project('p_khac2', {}))]))).toHaveProperty('failed') // không được tạo mới
    const p = await exists('projects', 'p_khac')
    expect(await as('boss', () => savePuts(sb, [put('projects', { ...p, name: 'Tên mới' })]))).toEqual({})
    expect((await exists('projects', 'p_khac')).name).toBe('Tên mới')
  })
  it('thành viên thường không sửa được và được báo rõ', async () => {
    const r = await as('nhung', () => savePuts(sb, [put('projects', project('p_khac', { name: 'x' }))]))
    expect(r.failed).toMatch(/không có quyền sửa/)
  })
})

describe('tài chính và điểm', () => {
  const save = (who, projectId, module) => as(who, () => savePuts(sb, [put('items', { id: `${who}-${projectId}-${module}`, projectId, module })]))
  it.each([
    ['nhung', 'p_rennes', 'expenses', true], ['nhung', 'p_rennes', 'grades', true], ['tam', 'p_rennes', 'transfers', true],
    ['nhung', 'p_gialai', 'gl_finance', false], ['nhung', 'p_gialai', 'gl_docs', true], ['boss', 'p_gialai', 'gl_finance', true],
    ['tam', 'p_khac', 'grades', true], ['tam', 'p_khac', 'expenses', false], ['nhung', 'p_khac', 'expenses', true], ['nhung', 'p_khac', 'grades', false],
    ['ngoai', 'p_rennes', 'expenses', false], ['ngoai', 'p_rennes', 'docs', false], ['bao', 'p_khac', 'expenses', true],
  ])('%s sửa %s/%s → %s', async (who, pid, mod, ok) => { expect(!(await save(who, pid, mod)).failed).toBe(ok) })
})

describe('quản trị', () => {
  it('web ghi super_admin thì máy chủ lưu là admin, không bị khóa quyền', async () => {
    const me = await exists('users', 'u_bao')
    expect(await as('bao', () => savePuts(sb, [put('users', { ...me, role: 'super_admin' })]))).toEqual({})
    expect((await exists('users', 'u_bao')).role).toBe('admin')
  })
  it('không tự nâng mình thành quản trị', async () => {
    const me = await exists('users', 'u_nhung')
    for (const role of ['admin', 'super_admin']) expect(await as('nhung', () => savePuts(sb, [put('users', { ...me, role })]))).toHaveProperty('failed')
  })
})

describe('sao lưu', () => {
  it('đủ mọi bản ghi, giữ 30 ngày, có lịch chạy, web không đọc được', async () => {
    await db.query("insert into records_backup(day,kind,id,data) values (current_date - 40,'items','cu','{}')")
    const n = +(await db.query('select backup_records() n')).rows[0].n
    expect(n).toBe(+(await db.query('select count(*) c from records')).rows[0].c)
    expect((await db.query("select 1 from records_backup where id='cu'")).rows).toHaveLength(0)
    expect((await db.query('select * from cron.job')).rows).toHaveLength(1)
    await expect(as('bao', () => db.query('select * from records_backup'))).rejects.toThrow(/permission denied/)
  })
})
