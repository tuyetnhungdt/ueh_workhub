import { describe, expect, it } from 'vitest'
import { fetchAllRecords, fetchRecordsSince, savePuts } from '../src/data/records.js'

// Giả lập Supabase: mỗi lần chỉ trả tối đa `cap` dòng, không báo khi bị cắt
const fakeDb = (rows, { cap = 1000, hide = 0 } = {}) => {
  const calls = []
  return {
    calls,
    from: () => {
      let q = [...rows].sort((a, b) => (a.kind + a.id < b.kind + b.id ? -1 : 1))
      const api = {
        select: () => api, order: () => api,
        gt: (k, v) => { q = q.filter((r) => r[k] > v); return api },
        range: async (a, b) => { calls.push([a, b]); const vis = q.slice(0, q.length - hide); return { data: vis.slice(a, Math.min(b + 1, a + cap)), count: q.length, error: null } },
      }
      return api
    },
  }
}
const make = (n) => Array.from({ length: n }, (_, i) => ({ kind: 'items', id: 'i' + i, data: { id: 'i' + i }, updated_at: '2026-01-02' }))

describe('tải đủ dữ liệu', () => {
  for (const n of [0, 1, 999, 1000, 1001, 2000, 3456]) it(`${n} bản ghi`, async () => { expect(await fetchAllRecords(fakeDb(make(n)))).toHaveLength(n) })
  it('máy chủ chỉ trả 300 dòng mỗi lần vẫn đủ', async () => { expect(await fetchAllRecords(fakeDb(make(1234), { cap: 300 }))).toHaveLength(1234) })
  it('thiếu so với tổng số thì báo lỗi, không hiện dữ liệu thiếu', async () => { await expect(fetchAllRecords(fakeDb(make(1500), { hide: 3 }))).rejects.toThrow('1497/1500') })
  it('phần cập nhật mới cũng lấy hết', async () => { expect(await fetchRecordsSince(fakeDb(make(2500)), '2026-01-01')).toHaveLength(2500) })
})

it('lỗi gửi thông báo không làm hỏng việc lưu dữ liệu chính', async () => {
  const saved = []
  const sb = { from: () => ({ upsert: async (r) => { saved.push(...r); return {} }, insert: async () => ({ error: { message: 'mất mạng' } }) }) }
  const r = await savePuts(sb, [{ kind: 'tasks', data: { id: 't' } }, { fresh: true, kind: 'notifications', data: { id: 'n' } }])
  expect(saved.map((x) => x.id)).toEqual(['t'])
  expect(r).toEqual({ notifyFailed: 'mất mạng' })
})
