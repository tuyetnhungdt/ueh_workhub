/* =====================================================================
   CẢNH BÁO TỰ TÍNH – màn hình "Hôm nay"
   Không dựa vào checklist tự tick: đọc thẳng dữ liệu (đoàn, chi phí,
   học phí, lịch giảng, công việc) để suy ra việc còn thiếu.
   4 nhóm: Quá hạn / Hôm nay / Còn thiếu / Sắp tới. Gom theo người hoặc theo đợt.
   ===================================================================== */
import { addDays, dayDiff, tripWindow, lecturerDocs, expenseTrips } from './links.js'
import { sameName } from './schema.js'
import { stayCheck, staleFiles, tripStageInfo, expenseFlow, transferRecon, ddmm, todayISO, docStatus, DOC_COLS, roleGroup } from './tripFlow.js'
import { getUserProjectRole } from '../data/rbac.js'

export const GROUPS = [
  { k: 'overdue', label: 'Quá hạn', icon: 'AlarmClock', tone: 'danger' },
  { k: 'today', label: 'Hôm nay', icon: 'Sun', tone: 'warn' },
  { k: 'missing', label: 'Còn thiếu', icon: 'CircleDashed', tone: 'info' },
  { k: 'upcoming', label: 'Sắp tới', icon: 'CalendarClock', tone: 'muted' },
]
export const STALE_DAYS = 60 // quá hạn lâu hơn mức này → xếp vào "Tồn đọng lâu", không chen vào danh sách chính
const d10 = (s) => (s ? String(s).slice(0, 10) : '')
const hm = (s) => (s && String(s).length > 11 ? String(s).slice(11, 16) : '')

// hạn chót → nhóm: đã qua = quá hạn, hôm nay, còn lại = "còn thiếu" (lỗ hổng dữ liệu) hoặc "sắp tới" (sự kiện)
const bucket = (due, today, gap = true) => {
  if (due && due < today) return { group: 'overdue', age: dayDiff(due, today) }
  if (due && due === today) return { group: 'today', age: 0 }
  return { group: gap ? 'missing' : 'upcoming', age: 0 }
}

export function computeAlerts(state, me, opts = {}) {
  const today = opts.today || todayISO()
  const out = []
  const projects = state.projects.filter((p) => (p.members || []).some((m) => m.userId === me.id) || roleGroup(me.role) === 'manager')
  for (const p of projects) {
    const role = getUserProjectRole(p, me) || 'member'
    const items = state.items.filter((x) => x.projectId === p.id)
    const by = (m) => items.filter((x) => x.module === m)
    const trips = by('trips'), expenses = by('expenses'), students = by('students'), lecturers = by('lecturers')
    const link = (module, id, field) => `/projects/${p.id}/work/${module}?item=${id}${field ? '&field=' + field : ''}`
    const push = (a) => out.push({ projectId: p.id, projectName: p.name, myRole: role, ...a })

    /* ---------- Đoàn công tác ---------- */
    for (const t of trips) {
      if (t.status === 'Hủy') continue
      const w = tripWindow(t)
      const subj = { key: 'trip:' + t.id, label: t.lecturer || 'Đoàn công tác', sub: `Đoàn ${ddmm(w.from)} – ${ddmm(w.to)}${t.course ? ' · ' + t.course : ''}`, icon: 'Plane' }
      const tripExp = expenses.filter((e) => expenseTrips(e, trips)[0]?.id === t.id)
      const info = tripStageInfo(t, role, { today, expenses: tripExp })
      const done = info.index === 5
      const prepDue = w.from ? addDays(w.from, -14) : '' // hạn chuẩn bị: 2 tuần trước khi đoàn tới
      const add = (k, a) => push({ key: `trip:${t.id}:${k}`, subject: subj, module: 'trips', itemId: t.id, ...a })

      if (!done) {
        const noOut = !t.outFlight || !t.arriveAt, noBack = !t.returnFlight || !t.returnAt
        if (noOut || noBack) add('flight', { ...bucket(prepDue, today), title: noOut && noBack ? 'Chưa có chuyến bay đến và về' : noOut ? 'Chưa có chuyến bay đến' : 'Chưa có chuyến bay về', detail: prepDue ? `Cần xong trước ${ddmm(prepDue)}` : '', role: 'assistant', action: { label: 'Nhập chuyến bay', to: link('trips', t.id, noOut ? 'outFlight' : 'returnFlight') } })
        stayCheck(t).issues.forEach((x, i) => add('stay' + i, { ...bucket(w.from && w.from <= today ? w.from : prepDue, today), title: x.text, detail: x.kind === 'extra' ? 'Đang trả tiền phòng cho đêm không ở' : 'Giảng viên chưa có chỗ ngủ đêm đó', role: 'assistant', action: { label: 'Sửa ngày phòng', to: link('trips', t.id, x.field) } }))
        if (t.hotel && !['Đã duyệt', 'Đã xác nhận'].includes(t.hotelStatus)) add('hotel', { ...bucket(prepDue, today), title: `Đặt phòng đang "${t.hotelStatus || 'Chưa đặt'}"`, detail: t.hotel, role: 'assistant', action: { label: 'Cập nhật đặt phòng', to: link('trips', t.id, 'hotelStatus') } })
        if (!t.hotel && w.from) add('nohotel', { ...bucket(prepDue, today), title: 'Chưa có khách sạn', role: 'assistant', action: { label: 'Nhập khách sạn', to: link('trips', t.id, 'hotel') } })
        if (t.visa === 'Đang làm visa') add('visa', { ...bucket(w.from ? addDays(w.from, -21) : '', today), title: 'Visa chưa cấp', role: 'officer', action: { label: 'Cập nhật visa', to: link('trips', t.id, 'visa') } })
        staleFiles(t).forEach((x) => add('stale-' + x.kind, { group: 'missing', age: 0, title: x.text, detail: `Đổi lúc ${ddmm(d10(x.changedAt))}`, role: 'assistant', action: { label: 'Tải tệp mới', to: link('trips', t.id, 'files') } }))
        // giấy tờ còn thiếu khi đoàn sắp tới (≤ 30 ngày)
        if (w.from && dayDiff(today, w.from) <= 30) {
          const lec = lecturers.find((l) => sameName(l.fullName, t.lecturer))
          const ds = docStatus(t, lec ? lecturerDocs(lec, []) : [])
          const miss = DOC_COLS.filter((c) => ds[c.k].state === 'missing' && ['invite', 'contract', 'passport'].includes(c.k)).map((c) => c.label.toLowerCase())
          if (miss.length) add('docs', { ...bucket(prepDue, today), title: `Thiếu giấy tờ: ${miss.join(', ')}`, role: 'assistant', action: { label: 'Xem hồ sơ giấy tờ', to: `/projects/${p.id}/work/trips?view=${encodeURIComponent('Hồ sơ giấy tờ')}` } })
        }
        // bước tiếp theo đã đủ điều kiện
        if (info.next && !info.blockers.length) {
          const isApprove = info.next.key === 'Đã duyệt'
          add('stage', { group: 'today', age: 0, title: `Đủ điều kiện chuyển sang "${info.next.key}"`, detail: `Vai trò được bấm: ${info.whoNext}`, role: isApprove ? 'manager' : 'officer', action: { label: isApprove ? 'Duyệt đoàn' : 'Chuyển bước', to: link('trips', t.id, 'status') } })
        }
        // đợt đã kết thúc nhưng chưa hoàn tất
        const end = d10(t.returnAt) || w.to
        if (end && end < today) {
          const why = info.blockers.filter((b) => !/Chưa tới ngày/.test(b.text)).map((b) => b.text.toLowerCase())
          add('close', { group: 'overdue', age: dayDiff(end, today), title: `Đợt đã kết thúc ${dayDiff(end, today)} ngày, chưa hoàn tất`, detail: why.length ? 'Còn: ' + why.join('; ') : 'Bấm Hoàn tất', role: 'officer', action: { label: 'Quyết toán đợt', to: link('trips', t.id, why.length ? info.blockers[0]?.field || 'payStatus' : 'status') } })
        }
      }
      // sự kiện sắp tới (thông tin)
      const arr = d10(t.arriveAt), dep = d10(t.returnAt)
      if (arr && arr >= today && dayDiff(today, arr) <= 7) add('arrive', { group: arr === today ? 'today' : 'upcoming', age: 0, date: arr, title: `Hạ cánh ${ddmm(arr)} ${hm(t.arriveAt)}`, detail: [t.outFlight?.split('(')[0].trim(), t.pickup].filter(Boolean).join(' · '), role: 'assistant', action: { label: 'Mở đoàn', to: link('trips', t.id) } })
      if (dep && dep >= today && dayDiff(today, dep) <= 7) add('depart', { group: dep === today ? 'today' : 'upcoming', age: 0, date: dep, title: `Bay về ${ddmm(dep)} ${hm(t.returnAt)}`, detail: t.returnFlight?.split('(')[0].trim() || '', role: 'assistant', action: { label: 'Mở đoàn', to: link('trips', t.id) } })
    }

    /* ---------- Khoản chi ---------- */
    for (const e of expenses) {
      const f = expenseFlow(e, role)
      if (!f.next && !f.rejected) continue
      const t = expenseTrips(e, trips)[0]
      const subj = t ? { key: 'trip:' + t.id, label: t.lecturer, sub: `Đoàn ${ddmm(tripWindow(t).from)} – ${ddmm(tripWindow(t).to)}`, icon: 'Plane' } : { key: 'exp:' + p.id, label: 'Chi phí & quyết toán', sub: p.name, icon: 'Calculator' }
      const base = { key: `exp:${e.id}`, subject: subj, module: 'expenses', itemId: e.id }
      const name = (e.item || 'Khoản chi').slice(0, 70)
      if (f.rejected) { push({ ...base, group: 'missing', age: 0, title: `Bị từ chối: ${name}`, detail: e.rejectReason ? 'Lý do: ' + e.rejectReason : 'Sửa và gửi lại', role: 'assistant', action: { label: 'Sửa & gửi lại', to: link('expenses', e.id, 'rejectReason') } }); continue }
      const limit = { 'Đã duyệt': 3, 'Đã chi': 7, 'Đã quyết toán': 30 }[f.next.key]
      const late = f.waitDays > limit
      const verb = { 'Đã duyệt': 'Chờ duyệt', 'Đã chi': 'Chờ chi', 'Đã quyết toán': 'Chờ quyết toán' }[f.next.key]
      push({ ...base, group: late ? 'overdue' : 'today', age: late ? f.waitDays - limit : 0, title: `${verb} ${f.waitDays} ngày: ${name}`, detail: [`${(+e.amount || 0).toLocaleString('vi-VN')} ${e.currency || 'VND'}`, f.blockers.map((b) => b.text).join('; ')].filter(Boolean).join(' · '), role: f.next.who[0], action: { label: f.next.key === 'Đã duyệt' ? 'Duyệt / từ chối' : f.next.key === 'Đã chi' ? 'Ghi đã chi' : 'Quyết toán', to: link('expenses', e.id, f.blockers[0]?.field || 'status') } })
    }

    /* ---------- Học phí chuyển Rennes ---------- */
    for (const r of by('transfers')) {
      const rc = transferRecon(r, students)
      const subj = { key: 'tf:' + r.id, label: (r.term || 'Đợt chuyển học phí').slice(0, 80), sub: `${rc.count} SV · € ${rc.total.toLocaleString('vi-VN')}`, icon: 'Coins' }
      const add = (k, a) => push({ key: `tf:${r.id}:${k}`, subject: subj, module: 'transfers', itemId: r.id, ...a })
      if (rc.changed) add('list', { group: 'missing', age: 0, title: `Danh sách SV đổi sau khi lập đề nghị: ${rc.added.length ? '+' + rc.added.length : ''}${rc.added.length && rc.removed.length ? ' / ' : ''}${rc.removed.length ? '−' + rc.removed.length : ''}`, detail: [...rc.added.map((s) => '+ ' + s.fullName), ...rc.removed.map((s) => '− ' + s.fullName)].slice(0, 4).join(', '), role: 'officer', action: { label: 'Đối soát danh sách', to: link('transfers', r.id, 'cohortScope') } })
      if (rc.debt > 0 && ['Đã chuyển', 'Rennes đã xác nhận'].includes(r.status)) add('debt', { group: 'missing', age: 0, title: `Rennes nhận thiếu, còn nợ € ${rc.debt.toLocaleString('vi-VN')}`, detail: rc.received != null ? `Đã nhận € ${rc.received.toLocaleString('vi-VN')} / € ${rc.total.toLocaleString('vi-VN')}` : '', role: 'officer', action: { label: 'Đối soát công nợ', to: link('transfers', r.id, 'receivedEur') } })
      const since = (k) => (r[k] ? dayDiff(r[k], today) : 0)
      if (r.status === 'Đề nghị') add('approve', { group: since('requestDate') > 7 ? 'overdue' : 'today', age: Math.max(0, since('requestDate') - 7), title: `Chờ duyệt đề nghị chuyển tiền ${since('requestDate')} ngày`, role: 'manager', action: { label: 'Duyệt', to: link('transfers', r.id, 'status') } })
      if (r.status === 'Đã duyệt') add('send', { group: since('approvedAt') > 7 ? 'overdue' : 'today', age: Math.max(0, since('approvedAt') - 7), title: `Đã duyệt ${since('approvedAt')} ngày, chưa chuyển tiền`, role: 'officer', action: { label: 'Ghi đã chuyển', to: link('transfers', r.id, 'transferDate') } })
      if (r.status === 'Đã chuyển') add('confirm', { group: since('transferDate') > 14 ? 'overdue' : 'upcoming', age: Math.max(0, since('transferDate') - 14), title: `Chờ Rennes xác nhận đã nhận (${since('transferDate')} ngày)`, role: 'officer', action: { label: 'Nhập số Rennes nhận', to: link('transfers', r.id, 'receivedEur') } })
    }

    /* ---------- Lịch giảng: hai phía xác nhận theo phiên bản ---------- */
    const unconf = {}
    for (const s of by('sessions')) {
      if (s.status === 'Hủy' || !s.date || s.date < today) continue
      const needU = s.uehConfirmed !== 'Đã xác nhận', needR = s.rennesConfirmed !== 'Đã xác nhận'
      if (!needU && !needR) continue
      const k = (s.lecturer || '') + '|' + (s.course || '')
      const g = (unconf[k] ||= { lecturer: s.lecturer, course: s.course, list: [], u: 0, r: 0, v: 1 })
      g.list.push(s); if (needU) g.u++; if (needR) g.r++; g.v = Math.max(g.v, s.version || 1)
    }
    Object.values(unconf).forEach((g, i) => {
      const first = g.list.map((s) => s.date).sort()[0]
      const who = [g.u && `UEH (${g.u})`, g.r && `Rennes (${g.r})`].filter(Boolean).join(', ')
      push({ key: `sess:${p.id}:${g.lecturer}:${g.course}`, subject: { key: 'sess:' + p.id, label: 'Lịch giảng chờ xác nhận', sub: p.name, icon: 'CalendarCheck' }, module: 'sessions', itemId: g.list[0].id, ...bucket(first ? addDays(first, -7) : '', today), title: `${g.course}${g.v > 1 ? ` · lịch v${g.v}` : ''}: ${g.list.length} buổi chưa được ${who} xác nhận`, detail: `${g.lecturer || ''} · buổi gần nhất ${ddmm(first)}`, role: 'officer', action: { label: 'Mở lịch', to: link('sessions', g.list.sort((a, b) => a.date.localeCompare(b.date))[0].id, g.r ? 'rennesConfirmed' : 'uehConfirmed') } })
      void i
    })

    /* ---------- Công việc được giao cho tôi ---------- */
    for (const t of state.tasks) {
      if (t.projectId !== p.id || t.isStream || t.status === 'done' || !(t.assigneeIds || []).includes(me.id) || !t.dueDate) continue
      const d = dayDiff(today, t.dueDate)
      if (d > 7) continue
      push({ key: 'task:' + t.id, subject: { key: 'tasks:' + p.id, label: 'Công việc được giao', sub: p.name, icon: 'ListTodo' }, taskId: t.id, group: d < 0 ? 'overdue' : d === 0 ? 'today' : 'upcoming', age: Math.max(0, -d), date: t.dueDate, title: t.title, detail: `Hạn ${ddmm(t.dueDate)}`, role: roleGroup(role), action: { label: 'Mở việc', task: t.id } })
    }
  }
  // một khóa chỉ một dòng
  const seen = new Set()
  return out.filter((a) => !seen.has(a.key) && seen.add(a.key))
}

/* Hoãn có lý do: lưu như bản ghi (module alert_snooze) để mọi máy đều thấy và có nhật ký */
export const activeSnoozes = (state, today = todayISO()) => {
  const m = {}
  state.items.filter((x) => x.module === 'alert_snooze' && !x.cleared && x.until >= today).forEach((x) => { m[x.alertKey] = x })
  return m
}
