import { Fragment, useMemo, useState } from 'react'
import * as L from 'lucide-react'
import { useUI } from '../App.jsx'
import { useStore } from '../data/store.jsx'
import { useToast } from '../components/ui.jsx'
import { tripCalc, sameName } from './schema.js'
import { tripWindow, surname, itemLabel } from './links.js'
import { buildOptimizer, applySuggestion, tripFinance, sessionsFromTrip, SUBJECT, SUBJECTS, UNITS, UNIT, competence, yearOf, fmtD, fmtDY } from './optimizer.js'
import './teaching.css'

const vnd = (v) => (Math.round(+v || 0)).toLocaleString('vi-VN') + ' ₫'
const tr = (v) => ((+v || 0) / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + ' tr ₫'
const Sur = (n = '') => { const s = surname(n); return s ? s[0].toUpperCase() + s.slice(1) : n }
const subjShort = (id) => SUBJECT[id]?.name || id
const TYPE = { combine: ['Dạy chung', 'ok'], add: ['Thêm 1 tuần', 'info'], move: ['Chuyển từ đợt khác', 'warn'] }

/* Áp dụng 1 đề xuất (dùng chung cho tab tối ưu & form đoàn) */
function useApply() {
  const { saveItem, saveItems } = useStore()
  const toast = useToast()
  return (sg, projectId, after) => {
    const n = sg.need, u = UNIT[n.unit]
    const msg = sg.type === 'combine'
      ? `Ghép ${u.label} học chung “${n.course}” trong đoàn ${sg.slot.lecturer} (${fmtD(sg.wk.from)}–${fmtD(sg.wk.to)})?`
      : `Kéo dài đoàn ${sg.slot.lecturer} thêm tuần ${fmtD(sg.wk.from)}–${fmtDY(sg.wk.to)} để dạy “${n.course}” cho ${u.label}?\n\n• Mục 06: cập nhật ngày giảng/bay/khách sạn, +${6} ngày phụ cấp, +36 giờ giảng\n• Mục 03: tạo 12 buổi giảng “Dự kiến” (chờ UEH & Rennes xác nhận)\n• Ước tính tiết kiệm ≈ ${tr(sg.saving)} (1 vé khứ hồi + TGV)`
    if (!confirm(msg)) return
    const { trip, sessions } = applySuggestion(sg)
    saveItem(projectId, 'trips', trip, `ghép ${n.course} (${u.label}) vào đoàn ${trip.lecturer}`)
    if (sessions.length) saveItems(projectId, 'sessions', sessions, `tạo ${sessions.length} buổi giảng dự kiến ${n.course} – ${u.label} (ghép đoàn ${trip.lecturer})`)
    toast(`Đã ghép ${n.course} cho ${u.label} vào đoàn ${Sur(trip.lecturer)}${sessions.length ? ` · tạo ${sessions.length} buổi dự kiến` : ''}`)
    after && after()
  }
}

function SuggRow({ sg, onApply, onCreateTrip }) {
  const n = sg.need, u = UNIT[n.unit]
  const [lbl, tone] = TYPE[sg.type]
  return (
    <div className={'opt-sg' + (sg.conflicts.length ? ' bad' : '')}>
      <div className="opt-sg-main">
        <span className={'opt-type ' + tone}>{lbl}</span>
        <span className={'opt-unit ' + (u.program === 'Liên kết' ? 'lk' : 'sb')}>{u.label}</span>
        <b className="ellipsis">{n.course}</b>
        <span className="small muted nowrap">{sg.type === 'combine' ? 'cùng tuần giảng' : `tuần ${fmtD(sg.wk.from)}–${fmtD(sg.wk.to)}`}{sg.tw ? ` · ${sg.tw.term} tuần ${sg.tw.week}` : ''}</span>
      </div>
      <div className="opt-sg-meta">
        <span className={'opt-rel ' + (sg.inTerm ? 'ok' : 'warn')}>{sg.rel}</span>
        {sg.other && <span className="opt-rel warn">đang xếp: {Sur(sg.other.lecturer)} {fmtD(sg.other.from)}–{fmtD(sg.other.to)}</span>}
        {n.groupSize > 1 && <span className="opt-rel warn" title="Các học phần này dự kiến đi chung 1 chuyến riêng; chỉ bỏ được chuyến đó khi ghép đủ">cùng nhóm {n.groupSize} HP đợt {Sur(n.planLecturer)} {n.phase} – ghép đủ mới bỏ được chuyến</span>}
        <span className="small faint">GV dạy được theo {sg.compSrc}</span>
        {sg.conflicts.map((c) => <span key={c} className="opt-conf"><L.AlertTriangle size={12} />{c}</span>)}
        <span className="grow" />
        <span className="opt-save" title={`1 vé khứ hồi TB + TGV ${'€'}150. Chi phí thêm tuần (khách sạn + phụ cấp) ≈ ${tr(sg.extraCost)} – khoản này đằng nào cũng phát sinh nếu đi đợt riêng.`}><L.PiggyBank size={13} />tiết kiệm ≈ {tr(sg.saving)}</span>
        {sg.slot.kind === 'trip'
          ? <button type="button" className="btn sm primary" onClick={() => onApply(sg)}><L.Wand2 size={13} />Áp dụng</button>
          : onCreateTrip && <button type="button" className="btn sm" onClick={() => onCreateTrip(sg)}><L.Plus size={13} />Tạo đoàn gộp</button>}
      </div>
    </div>
  )
}

/* ===================== TAB: TỐI ƯU GHÉP LỚP (mục 06 & 03) ===================== */
export function PairingOptimizer({ project, items, onOpenTrip, onCreateTrip }) {
  const today = new Date().toISOString().slice(0, 10)
  const [year, setYear] = useState(yearOf(today))
  const [lec, setLec] = useState('')
  const [onlyOk, setOnlyOk] = useState(false)
  const apply = useApply()
  const data = useMemo(() => buildOptimizer(items, year, today), [items, year, today])
  const years = data.years.length ? data.years : [year]
  const rennesLecs = data.lecturers.filter((l) => l.side === 'Rennes')
  const lecNames = [...new Set(data.slots.map((s) => Sur(s.lecturer)))].sort()
  const slots = data.bySlot.filter((x) => !lec || Sur(x.slot.lecturer) === lec)
  const needSubjects = SUBJECTS.filter((s) => data.needs.some((n) => n.subject === s.id))
  const canTeach = (sid) => rennesLecs.filter((l) => competence(l.fullName, data.lecturers).subjects.has(sid)).map((l) => Sur(l.fullName))
  const createTrip = (sg) => {
    const p = sg.slot.plan, n = sg.need, u = UNIT[n.unit]
    const from = sg.wk.from < p.from ? sg.wk.from : p.from, to = sg.wk.to > p.to ? sg.wk.to : p.to
    onCreateTrip && onCreateTrip({ lecturer: p.lecturer, course: `${p.course} + ${n.course}`, className: `${p.cohorts.join(' + ')} + ${u.className}`, teachFrom: from, teachTo: to, teachHours: 72, perDiemDays: 13,
      note: `Đoàn gộp (Tối ưu ghép lớp): ${p.course} cho ${p.cohorts.join('+')} ${fmtD(p.from)}–${fmtD(p.to)} + ${n.course} cho ${u.label} ${fmtD(sg.wk.from)}–${fmtD(sg.wk.to)} · tiết kiệm ≈ ${tr(sg.saving)}` })
  }
  return (
    <div className="stack" style={{ gap: 14 }}>
      <div className="card card-pad">
        <div className="row between wrap" style={{ gap: 10 }}>
          <div style={{ minWidth: 0 }}>
            <h4 style={{ margin: 0, display: 'flex', gap: 8, alignItems: 'center' }}><L.Combine size={17} color="var(--teal-700)" />Tối ưu ghép lớp cho đoàn GV Rennes</h4>
            <div className="small muted" style={{ marginTop: 3, maxWidth: 760 }}>
              Với mỗi đợt GV đã ký lịch dạy, hệ thống tìm trong <b>cùng năm học</b> các học phần của khóa song bằng còn lại và khóa liên kết mà GV đó dạy được (theo “Học phần phụ trách” ở mục 05) → đề xuất dạy chung hoặc thêm 1 tuần vào cùng chuyến để tiết kiệm vé máy bay. Bấm <b>Áp dụng</b>: đoàn (06) tự kéo dài, buổi giảng dự kiến (03) tự tạo, chi phí (08) tự gắn theo đoàn.
            </div>
          </div>
          <div className="row wrap" style={{ gap: 8 }}>
            <label className="small muted">Năm học <select className="select sm" value={year} onChange={(e) => setYear(e.target.value)}>{years.map((y) => <option key={y}>{y}</option>)}</select></label>
            <label className="small muted">GV <select className="select sm" value={lec} onChange={(e) => setLec(e.target.value)}><option value="">Tất cả</option>{lecNames.map((n) => <option key={n}>{n}</option>)}</select></label>
            <label className="row small" style={{ gap: 5, cursor: 'pointer' }}><input type="checkbox" checked={onlyOk} onChange={(e) => setOnlyOk(e.target.checked)} />Chỉ đề xuất không trùng lịch</label>
          </div>
        </div>
        <div className="opt-kpis">
          <div><span>Đợt giảng trong năm học</span><b>{data.slots.length}</b></div>
          <div><span>Học phần Rennes các khóa cần học</span><b>{data.needs.length}</b><small>{data.needs.filter((n) => !n.dated).length} chưa xếp lịch</small></div>
          <div><span>Ghép được (không trùng lịch)</span><b>{data.best.length}</b><small>học phần</small></div>
          <div className="hl"><span>Tiết kiệm tối đa ước tính</span><b>{tr(data.totalSaving)}</b><small>bỏ được {data.tripsAvoided} chuyến riêng (vé khứ hồi + TGV)</small></div>
        </div>
        <div className="faint small">Đơn giá: vé khứ hồi TB {vnd(data.cost.ticket)} (từ {data.cost.ticketN} chứng từ – {data.cost.ticketSrc}) + TGV €150 ≈ {vnd(data.cost.tgv)}. Khách sạn TB {vnd(data.cost.hotelNight)}/đêm; phụ cấp €120/ngày.</div>
      </div>

      <div className="card card-pad">
        <h4 style={{ margin: '0 0 8px', display: 'flex', gap: 8, alignItems: 'center' }}><L.Grid3x3 size={16} color="var(--teal-700)" />Học phần Rennes các khóa cần học – năm học {year}</h4>
        <div className="ctb-scroll">
          <table className="tbl opt-matrix">
            <thead>
              <tr><th rowSpan={2}>Học phần</th><th colSpan={2} className="grp sb">Song bằng</th><th colSpan={3} className="grp lk">Liên kết (Applied Finance)</th><th rowSpan={2}>GV dạy được</th></tr>
              <tr>{UNITS.map((u) => <th key={u.id}>{u.label}</th>)}</tr>
            </thead>
            <tbody>
              {needSubjects.map((s) => (
                <tr key={s.id}>
                  <td><b>{s.name}</b>{s.en !== s.name && <div className="faint small">{s.en}</div>}</td>
                  {UNITS.map((u) => {
                    const n = data.needs.find((x) => x.unit === u.id && x.subject === s.id)
                    if (!n) return <td key={u.id} className="faint">—</td>
                    const pairable = data.best.find((b) => b.need.id === n.id)
                    return (
                      <td key={u.id} className={n.dated ? (n.dated.to < today ? 'done' : 'set') : pairable ? 'pair' : 'open'}>
                        {n.dated ? <><b>{fmtD(n.dated.from)}–{fmtD(n.dated.to)}</b><div className="small">{Sur(n.dated.lecturer)}{n.dated.to < today ? ' · đã dạy' : ''}</div></>
                          : <><b>Chưa xếp</b><div className="small">{n.term || n.phase || ''}{n.from ? ` (${fmtD(n.from)}–${fmtD(n.to)})` : ''}</div></>}
                        {pairable && <div className="opt-pairtag"><L.Link2 size={11} />ghép đoàn {Sur(pairable.slot.lecturer)} {fmtD(pairable.wk.from)}</div>}
                      </td>
                    )
                  })}
                  <td className="small">{canTeach(s.id).join(', ') || <span className="faint">chưa có GV</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="faint small" style={{ marginTop: 6 }}>K50–51 & liên kết: theo kế hoạch giảng Rennes 2026–2027; K52: theo CTĐT DHCQK52FBDPS (HK02 → HK06). Ô cam = chưa xếp lịch, có thể ghép vào một đoàn đã ký.</div>
      </div>

      {slots.map(({ slot: s, sugg, past, comp }) => {
        const list = onlyOk ? sugg.filter((x) => !x.conflicts.length) : sugg
        return (
          <div key={s.id} className={'card card-pad opt-slot' + (past ? ' past' : '')}>
            <div className="row between wrap" style={{ gap: 8, alignItems: 'flex-start' }}>
              <div style={{ minWidth: 0 }}>
                <div className="row wrap" style={{ gap: 8 }}>
                  <b style={{ fontSize: 15 }}>{s.lecturer}</b>
                  <span className={'opt-kind ' + s.kind}>{s.kind === 'trip' ? 'Đoàn công tác' : 'Kế hoạch Rennes – chưa có đoàn'}</span>
                  <span className="small muted">{fmtDY(s.from)} → {fmtDY(s.to)} · {s.status}</span>
                </div>
                <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>
                  <span className="small muted">Đang dạy:</span>
                  {s.taught.map((x) => <span key={x.unit + x.subject} className="opt-taught">{UNIT[x.unit]?.label} · {subjShort(x.subject)}</span>)}
                </div>
                <div className="row wrap small" style={{ gap: 6, marginTop: 4 }}>
                  <span className="muted">Dạy được:</span>{[...comp.subjects.keys()].map((k) => <span key={k} className="chip">{subjShort(k)}</span>)}
                  {!comp.subjects.size && <span className="faint">chưa khai “Học phần phụ trách” ở mục 05</span>}
                </div>
              </div>
              {s.kind === 'trip' && <button type="button" className="btn sm ghost" onClick={() => onOpenTrip(s.trip)}><L.ArrowRight size={13} />Mở đoàn</button>}
            </div>
            <div className="opt-sgs">
              {past ? <div className="small faint">Đợt đã diễn ra.</div>
                : list.length ? list.map((sg) => <SuggRow key={sg.id} sg={sg} onApply={(x) => apply(x, project.id)} onCreateTrip={createTrip} />)
                : <div className="small faint">Không có học phần nào của khóa khác trong năm học {year} mà GV này dạy được{onlyOk ? ' (không trùng lịch)' : ''}.</div>}
            </div>
          </div>
        )
      })}
      {!slots.length && <div className="card card-pad faint">Không có đợt giảng nào trong năm học {year}.</div>}
    </div>
  )
}

/* ===================== HỘP TRONG FORM ĐOÀN: 08 chi phí + 03 buổi giảng + ghép lớp ===================== */
export function TripLinkBox({ trip, items, project, onClose }) {
  const { go } = useUI()
  const { saveItems } = useStore()
  const toast = useToast()
  const apply = useApply()
  const fin = useMemo(() => tripFinance(trip, items, tripCalc(trip)), [trip, items])
  const w = tripWindow(trip)
  const ses = items.filter((s) => s.module === 'sessions' && sameName(s.lecturer, trip.lecturer) && s.date >= w.from && s.date <= w.to)
  const hours = ses.reduce((h, s) => { if (!s.start || !s.end) return h; const [a, b] = s.start.split(':').map(Number), [c, d] = s.end.split(':').map(Number); return h + (c * 60 + d - a * 60 - b) / 60 }, 0)
  const opt = useMemo(() => buildOptimizer(items, yearOf(trip.teachFrom || w.from)), [items, trip.id])
  const mine = opt.bySlot.find((x) => x.slot.id === trip.id)
  const sugg = (mine?.sugg || []).slice(0, 4)
  const rows = [['Vé máy bay', 'ticket'], ['Khách sạn', 'hotel'], ['Thù lao + phụ cấp + TGV', 'fee'], ['Khác', 'other']]
  const createSessions = () => {
    const list = sessionsFromTrip(trip)
    if (!list.length) return toast('Đoàn chưa có ngày giảng (Giảng từ/đến ngày)')
    if (!confirm(`Tạo ${list.length} buổi giảng “Dự kiến” ở mục 03 cho ${trip.course} (${fmtD(trip.teachFrom)}–${fmtD(trip.teachTo)})?`)) return
    saveItems(project.id, 'sessions', list, `tạo ${list.length} buổi giảng từ đoàn ${trip.lecturer}`)
    toast(`Đã tạo ${list.length} buổi giảng ở mục 03`)
  }
  return (
    <div className="tlb">
      <div className="tlb-col">
        <div className="tlb-h"><L.Calculator size={14} />Chi phí đoàn – dự toán (06) vs thực chi (08)</div>
        <table className="tlb-fin">
          <thead><tr><th /><th>Dự toán</th><th>Thực chi</th><th>Chênh</th></tr></thead>
          <tbody>
            {rows.map(([lbl, k]) => { const d = fin.actual[k] - fin.budget[k]; return (
              <tr key={k}><td>{lbl}</td><td>{tr(fin.budget[k])}</td><td>{tr(fin.actual[k])}</td><td className={d > 0 ? 'over' : d < 0 ? 'under' : ''}>{d ? (d > 0 ? '+' : '') + tr(d) : '—'}</td></tr>
            ) })}
            <tr className="tot"><td>Tổng</td><td>{tr(fin.budgetTotal)}</td><td>{tr(fin.actualTotal)}</td><td className={fin.actualTotal > fin.budgetTotal ? 'over' : ''}>{tr(fin.actualTotal - fin.budgetTotal)}</td></tr>
          </tbody>
        </table>
        <div className="small muted" style={{ margin: '6px 0' }}>{fin.expenses.length} khoản chi · {fin.settled} đã quyết toán{fin.expenses.length - fin.explicit > 0 ? ` · ${fin.expenses.length - fin.explicit} khoản tự nhận theo tên GV` : ''}</div>
        <button type="button" className="btn sm" onClick={() => { onClose && onClose(); go(`/projects/${project.id}/work/expenses?newTrip=${trip.id}`) }}><L.Plus size={13} />Thêm khoản chi cho đoàn</button>
      </div>
      <div className="tlb-col">
        <div className="tlb-h"><L.CalendarDays size={14} />Buổi giảng (03)</div>
        <div className="tlb-big">{ses.length} buổi · {Math.round(hours * 10) / 10} giờ <span className="small muted">/ {trip.teachHours || 0} giờ theo đoàn</span></div>
        <div className="small muted" style={{ marginBottom: 6 }}>{ses.filter((s) => s.rennesConfirmed !== 'Đã xác nhận' || s.uehConfirmed !== 'Đã xác nhận').length} buổi chờ xác nhận</div>
        {ses.length === 0
          ? <button type="button" className="btn sm" onClick={createSessions}><L.CalendarPlus size={13} />Tạo lịch buổi giảng từ đoàn</button>
          : <button type="button" className="btn sm ghost" onClick={() => { onClose && onClose(); go(`/projects/${project.id}/work/sessions?view=${encodeURIComponent('Lịch tháng')}`) }}><L.ArrowRight size={13} />Xem lịch tháng</button>}
        {(trip.extraCourses || []).length > 0 && <div className="small" style={{ marginTop: 8 }}><b>Đã ghép:</b> {trip.extraCourses.map((x) => `${UNIT[x.unit]?.label} · ${x.course} (${fmtD(x.from)}–${fmtD(x.to)})`).join('; ')}</div>}
      </div>
      <div className="tlb-col wide">
        <div className="tlb-h"><L.Combine size={14} />Ghép thêm khóa trong năm học {yearOf(trip.teachFrom || w.from)} để tiết kiệm vé</div>
        {mine?.past ? <div className="small faint">Đoàn đã diễn ra.</div>
          : sugg.length ? sugg.map((sg) => <SuggRow key={sg.id} sg={sg} onApply={(x) => apply(x, project.id, onClose)} />)
          : <div className="small faint">Không có học phần nào của khóa khác trong năm học mà {Sur(trip.lecturer)} dạy được.</div>}
      </div>
    </div>
  )
}

/* ===================== MỤC 08: QUYẾT TOÁN THEO ĐOÀN ===================== */
export function ExpensesByTrip({ project, items, onOpenExpense }) {
  const { go } = useUI()
  const [open, setOpen] = useState({})
  const trips = items.filter((x) => x.module === 'trips').sort((a, b) => (a.teachFrom || '').localeCompare(b.teachFrom || ''))
  const rows = useMemo(() => trips.map((t) => ({ t, fin: tripFinance(t, items, tripCalc(t)) })), [items])
  const used = new Set(rows.flatMap((r) => r.fin.expenses.map((e) => e.id)))
  const loose = items.filter((x) => x.module === 'expenses' && !used.has(x.id))
  const sumB = rows.reduce((s, r) => s + r.fin.budgetTotal, 0), sumA = rows.reduce((s, r) => s + r.fin.actualTotal, 0)
  return (
    <div className="card card-pad">
      <div className="row between wrap" style={{ gap: 8, marginBottom: 8 }}>
        <h4 style={{ margin: 0, display: 'flex', gap: 8, alignItems: 'center' }}><L.Plane size={16} color="var(--teal-700)" />Quyết toán theo đoàn công tác (06 ↔ 08)</h4>
        <span className="small muted">Dự toán {tr(sumB)} · Thực chi {tr(sumA)}</span>
      </div>
      <div className="ctb-scroll">
        <table className="tbl opt-exp">
          <thead><tr><th>Đoàn</th><th>Dự toán</th><th>Vé</th><th>Khách sạn</th><th>Thù lao/SHP</th><th>Khác</th><th>Thực chi</th><th>Chênh</th><th>Chứng từ</th><th /></tr></thead>
          <tbody>
            {rows.map(({ t, fin }) => (
              <Fragment key={t.id}>
                <tr className="clickable" onClick={() => setOpen({ ...open, [t.id]: !open[t.id] })}>
                  <td><b>{t.lecturer}</b><div className="small muted">{fmtD(t.teachFrom)}–{fmtDY(t.teachTo)} · {t.course}</div></td>
                  <td>{tr(fin.budgetTotal)}</td><td>{tr(fin.actual.ticket)}</td><td>{tr(fin.actual.hotel)}</td><td>{tr(fin.actual.fee)}</td><td>{tr(fin.actual.other)}</td>
                  <td><b>{tr(fin.actualTotal)}</b></td>
                  <td className={fin.actualTotal > fin.budgetTotal ? 'over' : 'under'}>{tr(fin.actualTotal - fin.budgetTotal)}</td>
                  <td className="small">{fin.expenses.length} · {fin.settled} đã QT</td>
                  <td className="nowrap">
                    <button type="button" className="iconbtn" title="Mở đoàn" onClick={(e) => { e.stopPropagation(); go(`/projects/${project.id}/work/trips?item=${t.id}`) }}><L.ArrowUpRight size={14} /></button>
                    <button type="button" className="iconbtn" title="Thêm khoản chi cho đoàn" onClick={(e) => { e.stopPropagation(); go(`/projects/${project.id}/work/expenses?newTrip=${t.id}`) }}><L.Plus size={14} /></button>
                  </td>
                </tr>
                {open[t.id] && (
                  <tr className="sub"><td colSpan={10}>
                    {fin.expenses.length ? fin.expenses.map((e) => { const l = itemLabel(e); return (
                      <button key={e.id} type="button" className="rel-chip" onClick={() => onOpenExpense(e)}>
                        <span className="rel-date">{fmtD(e.date)}</span><span className="ellipsis">{l.title}</span><span className="faint">{vnd(e.amount)} · {e.status}</span>{!e.tripId && <span className="faint" title="Tự nhận theo tên GV – mở khoản chi để gắn chính thức">(tự nhận)</span>}
                      </button>
                    ) }) : <span className="small faint">Chưa có khoản chi nào – bấm + để thêm.</span>}
                  </td></tr>
                )}
              </Fragment>
            ))}
            {loose.length > 0 && (
              <tr className="sub"><td colSpan={10}><b>Không thuộc đoàn nào</b> ({loose.length} khoản · {tr(loose.reduce((s, e) => s + (+e.amount || 0), 0))}): {loose.slice(0, 12).map((e) => <button key={e.id} type="button" className="rel-chip" onClick={() => onOpenExpense(e)}><span className="ellipsis">{e.item}</span></button>)}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
