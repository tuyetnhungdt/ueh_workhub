/* =====================================================================
   QUY TRÌNH CÓ ĐIỀU KIỆN (học từ Faculty Flow, thiết kế lại cho WorkHub)
   - Đoàn công tác: 6 bước, mỗi bước có điều kiện + vai trò được bấm
   - Kiểm tra chuyến bay ↔ khách sạn (thừa / thiếu đêm)
   - Tài chính đợt: tách riêng EUR và VND, có cột "Căn cứ"
   - Khoản chi: Đề nghị → Duyệt/Từ chối → Đã chi → Quyết toán
   - Học phí chuyển Rennes: số SV lấy từ danh sách, đối soát công nợ
   ===================================================================== */
import { addDays, dayDiff, tripWindow } from './links.js'
import { tripCalc } from './schema.js'
import { todayStr } from '../lib/utils.js'

const d10 = (s) => (s ? String(s).slice(0, 10) : '')
const hm = (s) => (s && String(s).length > 11 ? String(s).slice(11, 16) : '')
export const ddmm = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '')
// ngày theo giờ máy người dùng (VN); toISOString() là giờ UTC nên trước 7h sáng sẽ ra hôm qua
export const todayISO = todayStr
const eur = (n) => '€ ' + (Math.round((+n || 0) * 100) / 100).toLocaleString('vi-VN')
const vnd = (n) => Math.round(+n || 0).toLocaleString('vi-VN')

/* ---------- Vai trò ---------- */
// manager: Quản lý dự án · officer: Nhân sự chính · assistant: Trợ lý
export const ROLE_GROUP = { manager: 'manager', program_officer: 'officer', academic_admin: 'officer', assistant: 'assistant', member: 'assistant', super_admin: 'manager' }
export const ROLE_LABEL = { manager: 'Quản lý dự án', officer: 'Nhân sự chính', assistant: 'Trợ lý' }
export const roleGroup = (role) => ROLE_GROUP[role] || 'assistant'
// ai được bấm: danh sách nhóm vai trò; quản lý luôn được
export const roleAllowed = (role, allowed) => roleGroup(role) === 'manager' || allowed.includes(roleGroup(role))

/* ---------- Chuyến bay ↔ khách sạn ---------- */
// Cần nhận phòng đúng ngày hạ cánh; cần trả phòng đúng ngày bay về
// (bay về trước 06:00 thì đêm hôm trước đã rời khách sạn → trả phòng sớm 1 ngày)
export function stayCheck(t) {
  const arr = d10(t.arriveAt), dep = d10(t.returnAt)
  const out = { arr, dep, needIn: arr, needOut: dep, nightsVN: 0, issues: [] }
  if (dep && hm(t.returnAt) && hm(t.returnAt) < '06:00') out.needOut = addDays(dep, -1)
  if (arr && out.needOut) out.nightsVN = Math.max(0, dayDiff(arr, out.needOut))
  if (!t.checkIn || !t.checkOut) return out
  if (arr) {
    const d = dayDiff(arr, t.checkIn)
    if (d > 0) out.issues.push({ kind: 'missing', field: 'checkIn', nights: d, text: `Hạ cánh ${ddmm(arr)} nhưng nhận phòng ${ddmm(t.checkIn)}: thiếu ${d} đêm` })
    // hạ cánh trước 12:00 thì giữ phòng từ đêm trước để nhận phòng sớm là hợp lệ
    const early = hm(t.arriveAt) && hm(t.arriveAt) < '12:00' ? 1 : 0
    if (d < -early) out.issues.push({ kind: 'extra', field: 'checkIn', nights: -d - early, text: `Nhận phòng ${ddmm(t.checkIn)} trước ngày hạ cánh ${ddmm(arr)}: thừa ${-d - early} đêm` })
  }
  if (out.needOut) {
    const d = dayDiff(t.checkOut, out.needOut)
    if (d > 0) out.issues.push({ kind: 'missing', field: 'checkOut', nights: d, text: `Trả phòng ${ddmm(t.checkOut)} nhưng bay về ${ddmm(dep)}${hm(t.returnAt) ? ' ' + hm(t.returnAt) : ''}: thiếu ${d} đêm` })
    if (d < 0) out.issues.push({ kind: 'extra', field: 'checkOut', nights: -d, text: `Trả phòng ${ddmm(t.checkOut)} sau ngày bay về ${ddmm(dep)}: thừa ${-d} đêm` })
  }
  return out
}

// Đêm ở Việt Nam chưa có phòng (dùng cho dải "Ai đang ở đâu")
export function nightsWithoutRoom(t) {
  const s = stayCheck(t)
  if (!s.arr || !s.needOut) return []
  const out = []
  for (let d = s.arr; d < s.needOut; d = addDays(d, 1)) {
    if (!t.checkIn || !t.checkOut || d < t.checkIn || d >= t.checkOut) out.push(d)
  }
  return out
}

/* ---------- Tệp đã cũ: tải vé/phiếu phòng trước lần đổi chuyến bay/phòng gần nhất ---------- */
const FLIGHT_FIELDS = ['outFlight', 'departAt', 'arriveAt', 'returnFlight', 'returnAt']
const HOTEL_FIELDS = ['hotel', 'checkIn', 'checkOut', 'bookingCode']
export const TICKET_RE = /\bve\b|ve may bay|ticket|e-?ticket|boarding|itinerary|hanh trinh|\bair\s?france\b|vietnam airlines|booking.*(af|vn)\d/
export const HOTEL_RE = /khach san|hotel|reservation|dat phong|phong|booking|invoice_bk|bk\d/
const nz = (s = '') => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase()
const lastChange = (t, keys) => keys.map((k) => t.fieldAt?.[k]).filter(Boolean).sort().pop() || ''
export function staleFiles(t) {
  const files = t.files || []
  const out = []
  const fl = lastChange(t, FLIGHT_FIELDS), ho = lastChange(t, HOTEL_FIELDS)
  const tickets = files.filter((f) => TICKET_RE.test(nz(f.name)) && !HOTEL_RE.test(nz(f.name)))
  const rooms = files.filter((f) => HOTEL_RE.test(nz(f.name)))
  if (fl && tickets.length && tickets.every((f) => f.at && f.at < fl)) out.push({ kind: 'ticket', field: 'files', changedAt: fl, text: 'Chuyến bay đã đổi sau khi tải vé lên – cần tải vé mới' })
  if (ho && rooms.length && rooms.every((f) => f.at && f.at < ho)) out.push({ kind: 'room', field: 'files', changedAt: ho, text: 'Đặt phòng đã đổi sau khi tải phiếu phòng – cần tải phiếu mới' })
  return out
}

/* ---------- Đoàn công tác: 6 bước ---------- */
export const TRIP_STAGES = [
  { key: 'Dự kiến', who: ['officer', 'assistant'], hint: 'Đã có tên giảng viên và học phần' },
  { key: 'Chốt lịch', who: ['officer', 'assistant'], hint: 'Ngày giảng và số giờ đã chốt với Rennes' },
  { key: 'Đã đặt xong', who: ['officer', 'assistant'], hint: 'Vé đi/về, khách sạn đã xác nhận, khớp đêm, visa xong' },
  { key: 'Đã duyệt', who: ['manager'], hint: 'Quản lý dự án duyệt đoàn và dự toán' },
  { key: 'Đang công tác', who: ['officer', 'assistant'], hint: 'Giảng viên đã hạ cánh' },
  { key: 'Hoàn tất', who: ['officer'], hint: 'Đã bay về, đã thanh toán, đã hoàn ứng' },
]
const LEGACY = { 'Đã xác nhận': 'Đã đặt xong' }
export const tripStageIndex = (t) => { const s = LEGACY[t.status] || t.status; const i = TRIP_STAGES.findIndex((x) => x.key === s); return i < 0 ? 0 : i }

// Điều kiện để VÀO bước i (trả về danh sách còn vướng, mỗi mục có ô cần sửa)
export function stageBlockers(t, i, ctx = {}) {
  const b = []
  const need = (ok, text, field) => { if (!ok) b.push({ text, field }) }
  const today = ctx.today || todayISO()
  if (i >= 1) {
    need(t.teachFrom && t.teachTo, 'Chưa có ngày giảng', 'teachFrom')
    need(+t.teachHours > 0, 'Chưa có số giờ giảng', 'teachHours')
  }
  if (i >= 2) {
    need(t.outFlight && t.arriveAt, 'Chưa có chuyến bay đến', 'outFlight')
    need(t.returnFlight && t.returnAt, 'Chưa có chuyến bay về', 'returnFlight')
    need(t.hotel && t.checkIn && t.checkOut, 'Chưa có khách sạn / ngày nhận – trả phòng', 'hotel')
    need(['Đã duyệt', 'Đã xác nhận'].includes(t.hotelStatus), `Đặt phòng đang "${t.hotelStatus || 'Chưa đặt'}"`, 'hotelStatus')
    need(t.visa !== 'Đang làm visa', 'Visa chưa cấp', 'visa')
    stayCheck(t).issues.forEach((x) => b.push({ text: x.text, field: x.field }))
  }
  if (i >= 3) need(t.contractNo, 'Chưa có số hợp đồng thỉnh giảng', 'contractNo')
  if (i >= 4) need(d10(t.arriveAt) && d10(t.arriveAt) <= today, `Chưa tới ngày hạ cánh (${ddmm(d10(t.arriveAt)) || '—'})`, 'arriveAt')
  if (i >= 5) {
    need(d10(t.returnAt) && d10(t.returnAt) <= today, `Chưa tới ngày bay về (${ddmm(d10(t.returnAt)) || '—'})`, 'returnAt')
    need(t.payStatus === 'Đã thanh toán', 'Chưa thanh toán thù lao', 'payStatus')
    need(t.advanceStatus !== 'Đã tạm ứng', 'Còn tạm ứng chưa hoàn', 'advanceStatus')
    const open = (ctx.expenses || []).filter((e) => !['Đã chi', 'Đã quyết toán', 'Từ chối'].includes(e.status))
    if (open.length) b.push({ text: `${open.length} khoản chi của đoàn chưa chi xong`, field: null })
  }
  return b
}

// Ô cần viền cam trên form đoàn: thông tin bước tiếp theo còn thiếu / chưa đạt (không tính việc chỉ chờ tới ngày)
const GROUPED = { teachFrom: ['teachFrom', 'teachTo'], hotel: ['hotel', 'checkIn', 'checkOut'], outFlight: ['outFlight', 'arriveAt'], returnFlight: ['returnFlight', 'returnAt'] }
export function missingFields(t) {
  const out = {}
  if (t.status === 'Hủy') return out
  const i = tripStageIndex(t)
  const list = [...(i < TRIP_STAGES.length - 1 ? stageBlockers(t, i + 1) : []), ...(i >= 2 ? [...stayCheck(t).issues, ...staleFiles(t)] : [])]
  for (const b of list) {
    if (!b.field) continue
    if (/^Chưa tới ngày/.test(b.text) && t[b.field]) continue
    for (const k of GROUPED[b.field] ? GROUPED[b.field].filter((x) => !t[x]) : [b.field]) out[k] = b.text
  }
  return out
}

export function tripStageInfo(t, role, ctx = {}) {
  if (t.status === 'Hủy') return { cancelled: true, index: -1 }
  const index = tripStageIndex(t)
  const done = index >= TRIP_STAGES.length - 1
  const next = done ? null : TRIP_STAGES[index + 1]
  const blockers = done ? [] : stageBlockers(t, index + 1, ctx)
  const canClick = !!next && roleAllowed(role, next.who)
  return { index, stage: TRIP_STAGES[index], next, blockers, canClick, whoNext: next ? next.who.map((w) => ROLE_LABEL[w]).join(' / ') : '' }
}

/* ---------- Gom đoàn: các chuyến trùng thời gian → 1 đoàn nhiều giảng viên ---------- */
export function groupDelegations(trips) {
  const list = trips.map((t) => ({ t, w: tripWindow(t) })).sort((a, b) => (a.w.from || '9').localeCompare(b.w.from || '9'))
  const groups = []
  for (const x of list) {
    const key = x.t.delegation?.trim()
    let g = key ? groups.find((y) => y.key === key) : groups.find((y) => !y.key && y.to && x.w.from && x.w.from <= y.to)
    if (!g) { g = { key: key || '', from: x.w.from, to: x.w.to, trips: [] }; groups.push(g) }
    g.trips.push(x.t)
    if (x.w.from && (!g.from || x.w.from < g.from)) g.from = x.w.from
    if (x.w.to && (!g.to || x.w.to > g.to)) g.to = x.w.to
  }
  return groups.map((g) => ({ ...g, title: g.key || (g.trips.length > 1 ? `Đoàn ${ddmm(g.from)} – ${ddmm(g.to)}` : '') }))
}

/* ---------- Tài chính của đợt: tách tiền tệ, có căn cứ ---------- */
export function tripFinance(t) {
  const c = tripCalc(t)
  const s = stayCheck(t)
  const hours = +t.teachHours || 0, rate = +t.rateEur || 0, tax = +t.taxRate || 0
  const days = +t.perDiemDays || 0, pdr = +t.perDiemRate || 0
  const hotelNights = t.checkIn && t.checkOut ? Math.max(0, dayDiff(t.checkIn, t.checkOut)) : 0
  const pdFromFlight = s.arr && s.dep ? dayDiff(s.arr, s.dep) + 1 : 0
  const eurRows = [
    { k: 'Thù lao thực nhận', v: c.net, basis: `${hours.toLocaleString('vi-VN')} giờ × ${eur(rate)}` },
    { k: 'Thuế TNCN (gross-up)', v: c.taxAmt, basis: `${eur(c.net)} ÷ (1 − ${tax}%) − ${eur(c.net)}` },
    { k: 'Phụ cấp lưu trú', v: c.perDiem, basis: `${days} ngày × ${eur(pdr)}`, warn: pdFromFlight && pdFromFlight !== days ? `Theo chuyến bay ${ddmm(s.arr)} → ${ddmm(s.dep)} là ${pdFromFlight} ngày` : '' , note: pdFromFlight === days && pdFromFlight ? `khớp chuyến bay ${ddmm(s.arr)} → ${ddmm(s.dep)}` : '' },
    { k: 'TGV Rennes – CDG', v: +t.tgvEur || 0, basis: 'Theo vé, tối đa € 150 (MOA)' },
  ]
  const vndRows = [
    { k: 'Vé máy bay', v: +t.ticketCost || 0, basis: [t.outFlight, t.returnFlight].filter(Boolean).map((x) => x.split('(')[0].trim()).join(' / ') || '—' },
    { k: 'Khách sạn', v: +t.hotelCost || 0, basis: hotelNights ? `${hotelNights} đêm (${ddmm(t.checkIn)} → ${ddmm(t.checkOut)})${t.hotelCost ? ' · ' + vnd(t.hotelCost / hotelNights) + '/đêm' : ''}` : '—' },
    { k: 'Chi phí khác', v: +t.otherCost || 0, basis: 'In ấn, đưa đón…' },
  ]
  const eurTotal = c.eurTotal
  const vndTotal = vndRows.reduce((a, r) => a + r.v, 0)
  return { eurRows, vndRows, eurTotal, vndTotal, fx: +t.fx || 0, fxRef: Math.round(eurTotal * (+t.fx || 0)) }
}

/* ---------- Khoản chi: Đề nghị → Duyệt/Từ chối → Đã chi → Quyết toán ---------- */
export const EXP_STEPS = [
  { key: 'Đề nghị', at: 'createdAt', who: ['officer', 'assistant'] },
  { key: 'Đã duyệt', at: 'approvedAt', who: ['manager'] },
  { key: 'Đã chi', at: 'paidAt', who: ['officer'] },
  { key: 'Đã quyết toán', at: 'settledAt', who: ['officer'] },
]
export function expenseFlow(e, role) {
  const rejected = e.status === 'Từ chối'
  const index = rejected ? 0 : Math.max(0, EXP_STEPS.findIndex((x) => x.key === (e.status || 'Đề nghị')))
  const sinceIso = (rejected ? e.rejectedAt : e[EXP_STEPS[index].at]) || e.fieldAt?.status || e.date || e.createdAt
  const waitDays = sinceIso ? Math.max(0, dayDiff(d10(sinceIso), todayISO())) : 0
  const next = rejected || index >= EXP_STEPS.length - 1 ? null : EXP_STEPS[index + 1]
  const blockers = []
  if (next?.key === 'Đã chi' && !e.voucher) blockers.push({ text: 'Cần số chứng từ (phiếu chi / UNC)', field: 'voucher' })
  if (next?.key === 'Đã quyết toán') {
    const open = (e.checks || []).filter((c) => !c.done).length
    if (open) blockers.push({ text: `Còn ${open} mục kiểm tra chứng từ`, field: 'checks' })
    if (!e.settleBatch) blockers.push({ text: 'Chưa gán đợt quyết toán', field: 'settleBatch' })
  }
  return { index, rejected, next, waitDays, blockers, canClick: !!next && roleAllowed(role, next.who), whoNext: next ? next.who.map((w) => ROLE_LABEL[w]).join(' / ') : '' }
}
export const expenseCurrency = (e) => e.currency || 'VND'

/* ---------- Học phí chuyển Rennes ---------- */
export const COHORT_SCOPES = ['K50 & K51', 'K50', 'K51', 'K52', 'Tất cả khóa']
export function scopeStudents(scope, students) {
  const pick = (s) => s.dualDegree !== 'Không' && !['Thôi học', 'Bảo lưu'].includes(s.academicStatus)
  const ok = scope === 'Tất cả khóa' ? () => true : (s) => (scope || '').split('&').map((x) => x.trim()).includes(s.cohort)
  return students.filter((s) => pick(s) && ok(s))
}
export function transferRecon(r, students) {
  const cur = r.cohortScope ? scopeStudents(r.cohortScope, students) : null
  const snap = r.studentIds || null
  const count = snap ? snap.length : cur ? cur.length : +r.studentCount || 0
  const total = count * (+r.feePerStudent || 0)
  const added = snap && cur ? cur.filter((s) => !snap.includes(s.id)) : []
  const removed = snap && cur ? snap.filter((id) => !cur.some((s) => s.id === id)).map((id) => students.find((s) => s.id === id) || { id, fullName: '(đã xóa khỏi danh sách)' }) : []
  const received = r.receivedEur === '' || r.receivedEur == null ? null : +r.receivedEur
  const debt = received == null ? +r.debt || 0 : Math.max(0, Math.round((total - received) * 100) / 100)
  return { cur, snap, count, total, added, removed, changed: added.length + removed.length > 0, received, debt }
}

/* ---------- Hồ sơ giấy tờ giảng viên × loại giấy ---------- */
export const DOC_COLS = [
  { k: 'invite', label: 'Thư mời', re: /thu moi|invitation|lettre d.?invitation|cong van moi/ },
  { k: 'passport', label: 'Hộ chiếu', re: /passport|ho chieu|passeport/ },
  { k: 'visa', label: 'Visa', re: /visa|thi thuc|e-?visa/ },
  { k: 'ticket', label: 'Vé máy bay', re: TICKET_RE },
  { k: 'room', label: 'Đặt phòng', re: HOTEL_RE },
  { k: 'contract', label: 'Hợp đồng', re: /hop dong|hdtg|contract|agreement|thinh giang/ },
]
export const PAY_ROW = { k: 'pay', label: 'Bảng kê thanh toán', re: /bang ke thanh toan|bang ke/ }
export const docName = (s) => nz(String(s || ''))
// lecFiles: file trong hồ sơ GV (mục 05); trả về { [k]: { state: 'ok'|'missing'|'stale'|'na', files } }
export function docStatus(trip, lecFiles = []) {
  const all = [...(trip.files || []).map((f) => ({ ...f, src: 'trip' })), ...lecFiles.map((f) => ({ ...f, src: 'lec' }))]
  const stale = staleFiles(trip)
  const out = {}
  for (const c of DOC_COLS) {
    let files = all.filter((f) => c.re.test(nz(f.name || '')))
    if (c.k === 'ticket') files = files.filter((f) => !HOTEL_RE.test(nz(f.name || '')))
    let state = files.length ? 'ok' : 'missing'
    if (c.k === 'visa' && !files.length && (!trip.visa || trip.visa === 'Không cần')) state = 'na'
    if (c.k === 'passport' && !files.length && trip.visa === 'Không cần') state = 'missing'
    if (c.k === 'ticket' && files.length && stale.some((s) => s.kind === 'ticket')) state = 'stale'
    if (c.k === 'room' && files.length && stale.some((s) => s.kind === 'room')) state = 'stale'
    out[c.k] = { state, files }
  }
  return out
}
