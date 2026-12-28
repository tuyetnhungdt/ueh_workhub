import { todayStr } from '../lib/utils.js'
/* =====================================================================
   TỐI ƯU GHÉP LỚP CHO ĐOÀN GV RENNES (03 Lịch giảng ↔ 06 Hoạt động giảng dạy ↔ 08 Chi phí)
   Ý tưởng: GV đã ký lịch dạy 1 khóa → trong CÙNG NĂM HỌC, các khóa khác (song bằng còn lại,
   khóa liên kết) có học phần nào GV đó dạy được → ghép thêm 1 tuần vào cùng chuyến
   (hoặc dạy chung nếu cùng môn) → tiết kiệm 1 vé khứ hồi + TGV.
   ===================================================================== */
import { MOA, sameName } from './schema.js'
import { courseKey, tripWindow, addDays, dayDiff, surname, termWeek, sessionCohorts, TEACHING_PLAN, K52_RENNES_PLAN } from './links.js'

/* ---------- Môn học chuẩn (gộp tên Việt/Anh của 2 chương trình) ---------- */
export const SUBJECTS = [
  { id: 'MBFM', name: 'Tiền tệ, ngân hàng và thị trường tài chính', en: 'Money, Banking & Financial Markets', alias: ['tien te ngan hang', 'money banking'] },
  { id: 'MACRO', name: 'Kinh tế vĩ mô', en: 'Macroeconomics', alias: ['kinh te vi mo', 'macroeconomics'] },
  { id: 'TS', name: 'Kinh tế lượng chuỗi thời gian', en: 'Econometrics of Time Series', alias: ['chuoi thoi gian', 'time series'] },
  { id: 'IF', name: 'Tài chính quốc tế', en: 'International Finance', alias: ['tai chinh quoc te', 'international finance'] },
  { id: 'DER', name: 'Sản phẩm phái sinh', en: 'Derivatives', alias: ['phai sinh', 'derivative'] },
  { id: 'PANEL', name: 'Kinh tế lượng dữ liệu bảng', en: 'Panel Data Econometrics', alias: ['du lieu bang', 'panel data'] },
  { id: 'FINECO', name: 'Kinh tế lượng tài chính & mô hình hóa', en: 'Financial Econometrics & Modelling', alias: ['kinh te luong tai chinh', 'financial econometrics'] },
  { id: 'MACRO2', name: 'Macroeconomic 2', en: 'Macroeconomic 2', alias: ['macroeconomic 2', 'vi mo 2'] },
  { id: 'MICRO2', name: 'Microeconomic 2', en: 'Microeconomic 2', alias: ['microeconomic 2'] },
  { id: 'R', name: 'Introduction to R', en: 'Introduction to R', alias: ['introduction to r'] },
  { id: 'FORECAST', name: 'Advanced Forecasting Methods', en: 'Advanced Forecasting Methods', alias: ['forecasting'] },
  { id: 'APPMICRO', name: 'Applied Microeconomics', en: 'Applied Microeconomics', alias: ['applied micro'] },
  { id: 'FINMKT', name: 'Financial Market', en: 'Financial Market', alias: ['financial market'] },
  { id: 'PYTHON', name: 'Introduction to Python', en: 'Introduction to Python', alias: ['introduction to python'] },
]
export const SUBJECT = Object.fromEntries(SUBJECTS.map((s) => [s.id, s]))
export function subjectOf(name = '') {
  const k = courseKey(name)
  if (!k) return null
  // "Macroeconomic 2" phải khớp trước "Macroeconomics"
  const hit = SUBJECTS.slice().sort((a, b) => Math.max(...b.alias.map((x) => x.length)) - Math.max(...a.alias.map((x) => x.length))).find((s) => s.alias.some((a) => k.includes(a)))
  return hit?.id || null
}

/* ---------- Nhóm lớp (đơn vị xếp lịch) ---------- */
export const UNITS = [
  { id: 'K50–K51', label: 'K50–51', program: 'Song bằng', cohort: 'K50', cohorts: ['K50', 'K51'], group: 'K50–K51', className: 'FBDPF1 (K50 & K51)' },
  { id: 'K52', label: 'K52', program: 'Song bằng', cohort: 'K52', cohorts: ['K52'], group: 'K52', className: 'FBDPS K52 (K52 · 01)' },
  { id: 'AF003', label: 'AF003', program: 'Liên kết', cohort: 'AF003', cohorts: ['AF003'], group: 'Liên kết', className: 'Applied Finance AF003' },
  { id: 'AF004', label: 'AF004', program: 'Liên kết', cohort: 'AF004', cohorts: ['AF004'], group: 'Liên kết', className: 'Applied Finance AF004' },
  { id: 'AF005', label: 'AF005', program: 'Liên kết', cohort: 'AF005', cohorts: ['AF005'], group: 'Liên kết', className: 'Applied Finance AF005' },
]
export const UNIT = Object.fromEntries(UNITS.map((u) => [u.id, u]))
const unitsOfCohorts = (cs = []) => {
  const out = new Set()
  cs.forEach((c) => { if (c === 'K50' || c === 'K51') out.add('K50–K51'); else if (UNIT[c]) out.add(c) })
  return [...out]
}
const unitsOfText = (t = '') => unitsOfCohorts(['K50', 'K51', 'K52', 'AF003', 'AF004', 'AF005'].filter((c) => t.includes(c)).concat(/K50.?K51|FBDPF1/.test(t) ? ['K50'] : []))

/* ---------- Năm học & học kỳ (UEH: HKC = 07–12, HKĐ = 01–06) ---------- */
export const yearOf = (d) => { if (!d) return ''; const y = +d.slice(0, 4), mo = +d.slice(5, 7); return mo >= 7 ? `${y}–${y + 1}` : `${y - 1}–${y}` }
export const semOf = (d) => (d ? (+d.slice(5, 7) >= 7 ? 'HKC' : 'HKĐ') + d.slice(0, 4) : '')
export const yearRange = (yr) => { const y = +yr.slice(0, 4); return { from: `${y}-07-01`, to: `${y + 1}-06-30` } }
const monday = (iso) => { const d = new Date(iso.slice(0, 10) + 'T00:00:00Z'); const k = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - k); return d.toISOString().slice(0, 10) }
const whenRange = (when = '', phase = '') => {
  const m = when.match(/(\d{2})[–-](\d{2})\/(\d{4})/)
  if (m) { const last = new Date(Date.UTC(+m[3], +m[2], 0)).getUTCDate(); return { from: `${m[3]}-${m[1]}-01`, to: `${m[3]}-${m[2]}-${String(last).padStart(2, '0')}` } }
  if (/Phase 3/.test(phase)) return { from: '2027-03-01', to: '2027-07-31' }
  return { from: '', to: '' }
}
const shiftDT = (dt, n) => (dt ? addDays(dt.slice(0, 10), n) + dt.slice(10) : dt)
export const fmtD = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '')
export const fmtDY = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '')

/* ---------- Năng lực GV: "Học phần phụ trách" (mục 05) + phân công trong kế hoạch Rennes ---------- */
export function competence(lecturerName, lecturers) {
  const out = new Map()
  const lec = lecturers.find((l) => sameName(l.fullName, lecturerName) || (surname(l.fullName) && surname(l.fullName) === surname(lecturerName) && l.side === 'Rennes'))
  String(lec?.courses || '').split(/;\s*/).forEach((c) => { const s = subjectOf(c); if (s) out.set(s, 'Hồ sơ GV (mục 05)') })
  TEACHING_PLAN.filter((p) => p.lecturer && (sameName(p.lecturer, lecturerName) || surname(p.lecturer) === surname(lecturerName))).forEach((p) => { const s = subjectOf(p.course); if (s && !out.has(s)) out.set(s, 'Kế hoạch Rennes') })
  return { lec, subjects: out }
}

/* ---------- Nhu cầu học phần Rennes của từng nhóm lớp ---------- */
export function buildNeeds(items) {
  const trips = items.filter((x) => x.module === 'trips' && x.status !== 'Hủy')
  const sessions = items.filter((x) => x.module === 'sessions' && x.status !== 'Hủy')
  const needs = []
  TEACHING_PLAN.forEach((p) => {
    const subject = subjectOf(p.course)
    unitsOfCohorts(p.cohorts).forEach((u) => {
      if (needs.some((n) => n.unit === u && n.subject === subject)) return
      const r = p.from ? { from: p.from, to: p.to } : whenRange(p.when, p.phase)
      needs.push({ id: `${u}|${subject}`, unit: u, subject, course: p.course, code: '', from: r.from, to: r.to, dated: p.from ? { from: p.from, to: p.to, lecturer: p.lecturer, src: 'Kế hoạch Rennes' } : null, planLecturer: p.lecturer, phase: p.phase, src: 'Kế hoạch giảng Rennes 2026–2027' })
    })
  })
  K52_RENNES_PLAN.forEach((r) => {
    const subject = subjectOf(r.course)
    needs.push({ id: `K52|${subject}`, unit: 'K52', subject, course: r.course, code: r.code, from: r.from, to: r.to, dated: null, hk: r.hk, term: r.term, src: 'CTĐT K52 (DHCQK52FBDPS)' })
  })
  // đã xếp thực tế: buổi học (mục 03) hoặc môn ghép thêm trong đoàn (mục 06)
  needs.forEach((n) => {
    const ss = sessions.filter((s) => subjectOf(s.course) === n.subject && unitsOfText(`${s.teachingGroup || ''} ${s.className || ''}`).includes(n.unit)).map((s) => s.date).filter(Boolean).sort()
    if (ss.length) {
      const s0 = sessions.find((s) => s.date === ss[0] && subjectOf(s.course) === n.subject)
      n.dated = { from: ss[0], to: ss[ss.length - 1], lecturer: s0?.lecturer || n.dated?.lecturer, src: 'Lịch giảng (mục 03)' }
    }
    trips.forEach((t) => (t.extraCourses || []).forEach((x) => { if (x.unit === n.unit && subjectOf(x.course) === n.subject) n.dated = { from: x.from, to: x.to, lecturer: t.lecturer, src: 'Ghép vào đoàn (mục 06)', tripId: t.id } }))
    n.year = yearOf(n.dated?.from || n.from)
    // các học phần cùng 1 GV dự kiến + cùng phase (chưa có ngày) sẽ đi chung 1 chuyến riêng
    n.group = !n.dated && n.planLecturer ? `${surname(n.planLecturer)}|${n.phase || ''}` : n.id
  })
  needs.forEach((n) => { n.groupSize = needs.filter((x) => x.group === n.group).length })
  return needs
}

/* ---------- Đợt giảng (slot): đoàn công tác + đợt đã ký trong kế hoạch chưa có đoàn ---------- */
export function buildSlots(items) {
  const trips = items.filter((x) => x.module === 'trips' && x.status !== 'Hủy')
  const sessions = items.filter((x) => x.module === 'sessions' && x.status !== 'Hủy')
  const slots = trips.map((t) => {
    const w = tripWindow(t)
    const taught = new Map()
    const add = (subject, unit, src) => { if (subject && unit) taught.set(`${unit}|${subject}`, { subject, unit, src }) }
    sessions.filter((s) => sameName(s.lecturer, t.lecturer) && s.date >= w.from && s.date <= w.to).forEach((s) => unitsOfText(`${s.teachingGroup || ''} ${s.className || ''}`).forEach((u) => add(subjectOf(s.course), u, 'session')))
    TEACHING_PLAN.filter((p) => p.from && sameName(p.lecturer, t.lecturer) && p.from <= w.to && p.to >= w.from).forEach((p) => unitsOfCohorts(p.cohorts).forEach((u) => add(subjectOf(p.course), u, 'plan')))
    ;(t.extraCourses || []).forEach((x) => add(subjectOf(x.course), x.unit, 'extra'))
    if (!taught.size) unitsOfText(t.className || '').forEach((u) => add(subjectOf(t.course), u, 'trip'))
    return { id: t.id, kind: 'trip', trip: t, lecturer: t.lecturer, from: t.teachFrom || w.from, to: t.teachTo || w.to, win: w, taught: [...taught.values()], year: yearOf(t.teachFrom || w.from), status: t.status }
  })
  TEACHING_PLAN.filter((p) => p.from && p.lecturer && p.status !== 'Đã dạy' && !trips.some((t) => { const w = tripWindow(t); return sameName(t.lecturer, p.lecturer) && p.from <= w.to && p.to >= w.from })).forEach((p) => {
    slots.push({ id: p.id, kind: 'plan', plan: p, lecturer: p.lecturer, from: p.from, to: p.to, win: { from: p.from, to: p.to }, taught: unitsOfCohorts(p.cohorts).map((u) => ({ subject: subjectOf(p.course), unit: u, src: 'plan' })), year: yearOf(p.from), status: 'Kế hoạch Rennes (chưa có đoàn)' })
  })
  return slots.sort((a, b) => a.from.localeCompare(b.from))
}

/* ---------- Đơn giá từ dữ liệu thực (mục 08 + 06) ---------- */
export function costBasis(items) {
  const exp = items.filter((x) => x.module === 'expenses')
  const trips = items.filter((x) => x.module === 'trips')
  const tickets = exp.filter((e) => e.category === 'Vé máy bay' && +e.amount > 1e7).map((e) => +e.amount)
  const tTickets = trips.map((t) => +t.ticketCost).filter((v) => v > 1e7)
  const arr = tickets.length ? tickets : tTickets
  const ticket = arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : 57000000
  const nights = trips.filter((t) => +t.hotelCost > 0 && t.checkIn && t.checkOut).map((t) => +t.hotelCost / Math.max(1, dayDiff(t.checkIn, t.checkOut)))
  const hotelNight = nights.length ? Math.round(nights.reduce((a, b) => a + b, 0) / nights.length) : 936000
  const fx = MOA.fx
  return { ticket, ticketN: arr.length, ticketSrc: tickets.length ? 'mục 08 – khoản chi vé máy bay' : 'mục 06 – vé của các đoàn', tgv: MOA.tgvMaxEur * fx, hotelNight, perDiemDay: MOA.perDiemEur * fx, fx }
}

/* ---------- Xung đột của 1 tuần đề xuất ---------- */
function weekConflicts(unit, wkFrom, wkTo, lecturer, items, slotId) {
  const out = []
  const u = UNIT[unit]
  items.filter((x) => x.module === 'exams' && x.date >= wkFrom && x.date <= wkTo).forEach((x) => { if (unitsOfText(`${x.className || ''} ${x.teachingGroup || ''}`).includes(unit)) out.push(`${u.label} có lịch thi ${fmtD(x.date)} (${x.course})`) })
  const ses = items.filter((x) => x.module === 'sessions' && x.date >= wkFrom && x.date <= wkTo && x.side === 'Rennes' && unitsOfText(`${x.teachingGroup || ''} ${x.className || ''}`).includes(unit))
  if (ses.length) out.push(`${u.label} đã có ${ses.length} buổi Rennes tuần này (${ses[0].course})`)
  TEACHING_PLAN.filter((p) => p.from && p.from <= wkTo && p.to >= wkFrom && unitsOfCohorts(p.cohorts).includes(unit)).forEach((p) => out.push(`${u.label} học ${p.course} (${p.lecturer}) trùng tuần`))
  items.filter((x) => x.module === 'trips' && x.id !== slotId && x.status !== 'Hủy' && sameName(x.lecturer, lecturer)).forEach((t) => { const w = tripWindow(t); if (w.from <= wkTo && w.to >= wkFrom) out.push(`GV đã có đoàn khác ${fmtD(w.from)}–${fmtD(w.to)}`) })
  return [...new Set(out)]
}

/* ---------- Đề xuất ghép lớp cho 1 đợt giảng ---------- */
export function suggestForSlot(slot, ctx) {
  const { needs, lecturers, items, slots, cost } = ctx
  const comp = competence(slot.lecturer, lecturers)
  const taughtKeys = new Set(slot.taught.map((x) => `${x.unit}|${x.subject}`))
  const taughtUnits = new Set(slot.taught.map((x) => x.unit))
  const taughtSubjects = new Set(slot.taught.map((x) => x.subject))
  const out = []
  needs.filter((n) => n.year === slot.year && comp.subjects.has(n.subject) && !taughtKeys.has(n.id) && !(n.dated && n.dated.to < ctx.today)).forEach((n) => {
    // nhu cầu đang xếp ở đợt khác?
    let other = null
    if (n.dated) {
      other = slots.find((s) => s.id !== slot.id && s.taught.some((x) => x.unit === n.unit && x.subject === n.subject))
      if (!other) return // đã xếp (buổi học) nhưng không thuộc đoàn nào → không đề xuất chuyển
      if (other.taught.length > 1) return // đợt kia còn dạy môn/khóa khác → chuyển không bớt được chuyến
      if (other.to < ctx.today) return // đợt kia đã diễn ra
      if (other.kind === 'trip' && other.trip.status !== 'Dự kiến') return // đoàn kia đã xác nhận → không đề xuất bỏ
      if (sameName(other.lecturer, slot.lecturer) && other.kind === 'trip' && slot.kind === 'trip' && other.from < slot.from) return // tránh đề xuất 2 chiều – giữ 1 chiều
    }
    const same = taughtSubjects.has(n.subject)
    // tuần đề xuất
    let wk = null, conflicts = [], side = 'after'
    if (same) { wk = { from: slot.from, to: slot.to }; conflicts = weekConflicts(n.unit, slot.from, slot.to, slot.lecturer, items, slot.id).filter((c) => !c.startsWith('GV')) ; side = 'same' }
    else {
      const after = { from: addDays(monday(slot.to), 7), to: addDays(monday(slot.to), 12) }
      const before = { from: addDays(monday(slot.from), -7), to: addDays(monday(slot.from), -2) }
      const ca = weekConflicts(n.unit, after.from, after.to, slot.lecturer, items, slot.id)
      const cb = weekConflicts(n.unit, before.from, before.to, slot.lecturer, items, slot.id)
      const lead = addDays(ctx.today, 14)
      const okB = before.from >= lead, okA = after.from >= lead
      if (!okA && !okB) return
      if (!okA || (ca.length && !cb.length && okB)) { wk = before; conflicts = cb; side = 'before' } else { wk = after; conflicts = ca }
    }
    if (wk.from < ctx.today) return // tuần đề xuất đã qua
    const termLbl = (d) => termWeek(UNIT[n.unit].cohort, d)?.term || semOf(d)
    // quan hệ với học kỳ theo CTĐT
    const inTerm = n.from && wk.from >= n.from && wk.from <= n.to
    const rel = !n.from ? 'Chưa có học kỳ cụ thể' : inTerm ? 'Đúng học kỳ theo CTĐT' : wk.from < n.from ? `Học sớm hơn CTĐT (${termLbl(n.from)} → ${termLbl(wk.from)})` : `Học muộn hơn CTĐT (${termLbl(n.from)} → ${termLbl(wk.from)})`
    const saving = cost.ticket + cost.tgv
    const extraCost = same ? 0 : 6 * cost.hotelNight + 6 * cost.perDiemDay
    const tw = termWeek(UNIT[n.unit].cohort, wk.from)
    const score = (same ? 100 : 0) + (inTerm ? 30 : 0) + (other ? -20 : 10) - conflicts.length * 25 + (n.unit === 'K52' || n.unit === 'K50–K51' ? 5 : 0)
    out.push({ id: `${slot.id}|${n.id}`, slot, need: n, type: same ? 'combine' : other ? 'move' : 'add', side, wk, conflicts, rel, inTerm, other, saving, extraCost, tw, compSrc: comp.subjects.get(n.subject), score })
  })
  return out.sort((a, b) => b.score - a.score)
}

export function buildOptimizer(items, year, today = todayStr()) {
  const lecturers = items.filter((x) => x.module === 'lecturers')
  const needs = buildNeeds(items)
  const slots = buildSlots(items)
  const cost = costBasis(items)
  const ctx = { needs, lecturers, items, slots, cost, today }
  const years = [...new Set([...slots.map((s) => s.year), ...needs.map((n) => n.year)].filter(Boolean))].sort()
  const ySlots = slots.filter((s) => s.year === year)
  const bySlot = ySlots.map((s) => ({ slot: s, past: s.to < today, sugg: s.to < today ? [] : suggestForSlot(s, ctx), comp: competence(s.lecturer, lecturers) }))
  // tiết kiệm tối đa: mỗi nhu cầu tính 1 lần (đề xuất tốt nhất, không xung đột)
  const best = new Map()
  bySlot.forEach(({ sugg }) => sugg.forEach((x) => { if (!x.conflicts.length && (!best.has(x.need.id) || best.get(x.need.id).score < x.score)) best.set(x.need.id, x) }))
  const yNeeds = needs.filter((n) => n.year === year)
  const groups = new Map()
  ;[...best.values()].forEach((x) => { const g = groups.get(x.need.group) || []; g.push(x); groups.set(x.need.group, g) })
  const tripsAvoided = [...groups.values()].filter((g) => g.length >= g[0].need.groupSize)
  return { years, needs: yNeeds, slots: ySlots, bySlot, cost, best: [...best.values()], tripsAvoided: tripsAvoided.length, totalSaving: tripsAvoided.length * (cost.ticket + cost.tgv), lecturers }
}

/* ---------- Áp dụng đề xuất: kéo dài đoàn (06) + tạo buổi giảng dự kiến (03) ---------- */
export function applySuggestion(sg) {
  const t = sg.slot.trip
  const n = sg.need
  const u = UNIT[n.unit]
  const shift = sg.side === 'after' ? dayDiff(t.teachTo || sg.slot.to, sg.wk.to) : sg.side === 'before' ? -dayDiff(sg.wk.from, t.teachFrom || sg.slot.from) : 0
  const trip = { ...t }
  if (sg.side === 'after') Object.assign(trip, { teachTo: sg.wk.to, returnAt: shiftDT(t.returnAt, shift), checkOut: t.checkOut ? addDays(t.checkOut, shift) : t.checkOut })
  if (sg.side === 'before') Object.assign(trip, { teachFrom: sg.wk.from, departAt: shiftDT(t.departAt, shift), arriveAt: shiftDT(t.arriveAt, shift), checkIn: t.checkIn ? addDays(t.checkIn, shift) : t.checkIn })
  const extraDays = Math.abs(shift)
  Object.assign(trip, {
    course: t.course && !courseKey(t.course).includes(courseKey(n.course)) ? `${t.course} + ${n.course}` : t.course,
    className: (t.className || '').includes(u.label) ? t.className : `${t.className || ''} + ${u.className}`.replace(/^ \+ /, ''),
    teachHours: (+t.teachHours || 0) + (sg.type === 'combine' ? 0 : MOA.hoursPerCourse),
    perDiemDays: (+t.perDiemDays || 0) + extraDays,
    extraCourses: [...(t.extraCourses || []), { course: n.course, code: n.code || '', unit: n.unit, from: sg.wk.from, to: sg.wk.to, mode: sg.type, at: new Date().toISOString(), saving: sg.saving }],
    steps: [...(t.steps || []), { text: `Rennes & Khoa xác nhận ghép ${n.course} cho ${u.label} (${fmtD(sg.wk.from)}–${fmtD(sg.wk.to)})`, done: false }],
    note: `${t.note ? t.note + '\n' : ''}[Ghép lớp] ${sg.type === 'combine' ? 'Dạy chung' : 'Thêm tuần'} ${n.course} cho ${u.label} ${fmtD(sg.wk.from)}–${fmtDY(sg.wk.to)} · ${sg.rel} · tiết kiệm ≈ ${sg.saving.toLocaleString('vi-VN')} ₫ (1 vé khứ hồi + TGV).`,
  })
  const sessions = []
  if (sg.type !== 'combine') {
    for (let d = 0; d < 6; d++) {
      const date = addDays(sg.wk.from, d)
      ;[['07:10', '10:40'], ['12:45', '16:15']].forEach(([start, end], k) => sessions.push({
        course: n.course, courseCode: n.code || '', lecturer: t.lecturer, side: 'Rennes', className: u.className, teachingGroup: u.group,
        date, start, end, room: '', mode: 'Trực tiếp', status: 'Dự kiến', uehConfirmed: 'Chưa xác nhận', rennesConfirmed: 'Chưa xác nhận',
        scheduleVersion: 'Đề xuất ghép đoàn', note: `Buổi ${d * 2 + k + 1} · ghép vào đoàn ${t.lecturer} (${fmtD(t.teachFrom)}–${fmtD(t.teachTo)}) để tiết kiệm vé`,
      }))
    }
  }
  return { trip, sessions }
}

/* ---------- Tài chính 1 đoàn: dự toán (06) vs thực chi (08) ---------- */
export function tripFinance(trip, items, calc) {
  const trips = items.filter((x) => x.module === 'trips')
  const exps = items.filter((x) => x.module === 'expenses' && x.projectId === trip.projectId)
  const mine = exps.filter((e) => (e.tripId ? e.tripId === trip.id : expenseTripsLite(e, trips).some((t) => t.id === trip.id)))
  // thực chi chỉ cộng khoản VND; ngoại tệ báo riêng, không cộng lẫn
  const isVnd = (e) => (e.currency || 'VND') === 'VND'
  const foreign = mine.filter((e) => !isVnd(e)).reduce((a, e) => { a[e.currency] = (a[e.currency] || 0) + (+e.amount || 0); return a }, {})
  const cat = (re) => mine.filter((e) => isVnd(e) && re.test(e.category || '')).reduce((s, e) => s + (+e.amount || 0), 0)
  const fx = +trip.fx || MOA.fx
  const budget = {
    ticket: +trip.ticketCost || 0, hotel: +trip.hotelCost || 0, other: +trip.otherCost || 0,
    fee: Math.round(((calc?.gross || 0) + (calc?.perDiem || 0) + (+trip.tgvEur || 0)) * fx),
  }
  const actual = { ticket: cat(/Vé máy bay/), hotel: cat(/Khách sạn/), fee: cat(/Thù lao/), other: cat(/^(?!Vé máy bay|Khách sạn|Thù lao).*/) }
  const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0)
  return { expenses: mine, foreign, budget, actual, budgetTotal: sum(budget), actualTotal: sum(actual), settled: mine.filter((e) => e.status === 'Đã quyết toán').length, explicit: mine.filter((e) => e.tripId).length }
}
// bản nhẹ của expenseTrips (tránh import vòng)
function expenseTripsLite(e, trips) {
  const nz = (s = '') => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').toLowerCase()
  const txt = nz([e.item, e.payee, e.note, ...(e.files || []).map((f) => f.name)].join(' '))
  const cands = trips.filter((t) => { const s = surname(t.lecturer); return s.length >= 4 && new RegExp('(^|[^a-z])' + s + '([^a-z]|$)').test(txt) })
  if (cands.length <= 1) return cands
  const names = new Set((e.files || []).map((f) => f.name))
  const byFile = cands.filter((t) => (t.files || []).some((f) => names.has(f.name)))
  if (byFile.length) return byFile
  if (!e.date) return cands
  const dist = (t) => { const w = tripWindow(t); return w.from ? Math.min(Math.abs(dayDiff(e.date, w.from)), Math.abs(dayDiff(e.date, w.to))) : 9999 }
  const b = Math.min(...cands.map(dist))
  return cands.filter((t) => dist(t) === b)
}

/* Tạo buổi giảng (03) từ thời gian giảng của đoàn (06) */
export function sessionsFromTrip(t) {
  if (!t.teachFrom || !t.teachTo) return []
  const units = unitsOfText(t.className || '')
  const u = UNIT[units[0]] || UNIT['K50–K51']
  const out = []
  for (let d = t.teachFrom; d <= t.teachTo; d = addDays(d, 1)) {
    const wd = new Date(d + 'T00:00:00Z').getUTCDay()
    if (wd === 0) continue
    ;[['07:10', '10:40'], ['12:45', '16:15']].forEach(([start, end]) => out.push({
      course: t.course, lecturer: t.lecturer, side: 'Rennes', className: t.className || u.className, teachingGroup: u.group, date: d, start, end,
      room: '', mode: 'Trực tiếp', status: 'Dự kiến', uehConfirmed: 'Chưa xác nhận', rennesConfirmed: 'Chưa xác nhận', scheduleVersion: 'Tạo từ đoàn công tác', note: `Tạo từ đoàn ${t.lecturer}`,
    }))
  }
  return out
}
