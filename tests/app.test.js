import { afterEach, describe, expect, it, vi } from 'vitest'
import { todayISO } from '../src/modules/tripFlow.js'
import { todayStr } from '../src/lib/utils.js'
import { isRennesProject, isGiaLaiProject, rennesProjectId } from '../src/modules/ops.js'
import { isAdmin, canAccessModule } from '../src/data/rbac.js'
import { tripCalc, MODULE } from '../src/modules/schema.js'
import { extractAutoFillData, templateDefaults, TEMPLATES } from '../src/modules/templateEngine.js'

afterEach(() => vi.useRealTimers())

it('trước 7 giờ sáng vẫn ra đúng ngày hôm nay', () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 11, 28, 5, 30)) // 5h30 sáng theo giờ máy
  expect(todayISO()).toBe('2026-12-28')
  expect(todayStr()).toBe('2026-12-28')
})

it('nhận đúng dự án trên cả bản local và bản thật', () => {
  expect(['p1', 'p_rennes', 'p3'].map((id) => isRennesProject({ id }))).toEqual([true, true, false])
  expect(['p3', 'p_gialai', 'p1'].map((id) => isGiaLaiProject({ id }))).toEqual([true, true, false])
  expect(rennesProjectId([{ id: 'p_gialai' }, { id: 'p_rennes' }])).toBe('p_rennes')
})

it('admin và super_admin là một', () => {
  expect(['admin', 'super_admin', 'assistant', undefined].map((role) => isAdmin({ role }))).toEqual([true, true, false, false])
})

it('trợ lý mở được Chi phí của Rennes trên bản thật như bản local', () => {
  const me = { id: 'x', role: 'assistant' }
  for (const id of ['p1', 'p_rennes']) expect(canAccessModule(me, 'expenses', { id, members: [{ userId: 'x', role: 'assistant' }] })).toBe(true)
})

describe('biểu mẫu không tự điền dữ liệu bịa', () => {
  const FAKE = /0908 ?123|115\d+\/HĐTG|28[.,]?000|27[.,]?500|Air France|Bamboo|Vietnam Airlines|Kinh tế lượng/
  it.each(Object.keys(TEMPLATES))('%s: hồ sơ trống', (k) => {
    const auto = extractAutoFillData({ id: 'i', module: 'trips', lecturer: 'Nguyễn Văn A' }, [], [])
    expect(JSON.stringify(templateDefaults(k, auto, { today: '2026-12-28' }))).not.toMatch(FAKE)
  })
})

it('chưa nhập tỷ giá thì không tự quy đổi ra VND', () => {
  const t = { teachHours: 36, rateEur: 104, taxRate: 20, ticketCost: 50000000 }
  expect(tripCalc(t).vnd).toBe('')
  expect(tripCalc({ ...t, fx: 30000 }).vnd).toBe(Math.round(4680 * 30000 + 50000000))
  for (const m of ['trips', 'transfers']) expect(MODULE[m].defaults.fx).toBeUndefined()
})
