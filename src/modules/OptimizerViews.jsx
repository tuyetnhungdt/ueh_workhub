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
const m1 = (v) => ((+v || 0) / 1e6).toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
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

const shortConf = (c) => c.replace(/^(K50–51|K52|AF00\d) /, '').replace(/ \(.*?\)/g, '').replace('đã có ', '').replace(' tuần này', '').replace(' trùng tuần', '')
function SuggRow({ sg, onApply, onCreateTrip }) {
  const n = sg.need, u = UNIT[n.unit]
  const [lbl, tone] = TYPE[sg.type]
  return (
    <div className={'opt-sg' + (sg.conflicts.length ? ' bad' : '')}>
      <div className="opt-sg-body">
        <div className="opt-sg-main">
          <span className={'opt-type ' + tone}>{lbl}</span>
          <span className={'opt-unit ' + (u.program === 'Liên kết' ? 'lk' : 'sb')}>{u.label}</span>
          <b className="ellipsis">{n.course}</b>
        </div>
        <div className="opt-sg-meta">
          <span className="opt-when"><L.CalendarDays size={12} />{sg.type === 'combine' ? 'Cùng tuần giảng' : `${fmtD(sg.wk.from)}–${fmtD(sg.wk.to)}`}{sg.tw ? ` · ${sg.tw.term} T${sg.tw.week}` : ''}</span>
          <span className={'opt-rel ' + (sg.inTerm ? 'ok' : 'warn')}>{sg.inTerm ? 'Đúng học kỳ' : sg.rel.replace(' CTĐT', '')}</span>
          {sg.other && <span className="opt-rel warn">Chuyển từ đợt {Sur(sg.other.lecturer)} {fmtD(sg.other.from)}</span>}
          {n.groupSize > 1 && <span className="opt-rel muted" title={`Nhóm ${n.groupSize} học phần dự kiến đi chung đợt ${Sur(n.planLecturer)} ${n.phase}: ghép đủ mới bỏ được chuyến đó`}>Nhóm {n.groupSize} HP · {Sur(n.planLecturer)}</span>}
        </div>
        {sg.conflicts.length > 0 && <div className="opt-conf"><L.AlertTriangle size={12} />Trùng: {sg.conflicts.map(shortConf).join(' · ')}</div>}
      </div>
      <div className="opt-sg-act">
        <span className="opt-save" title={`1 vé khứ hồi trung bình + TGV €150`}><L.PiggyBank size={13} />{tr(sg.saving)}</span>
        {sg.slot.kind === 'trip'
          ? <button type="button" className="btn sm primary" onClick={() => onApply(sg)}>Áp dụng</button>
          : onCreateTrip ? <button type="button" className="btn sm" onClick={() => onCreateTrip(sg)}>Tạo đoàn gộp</button> : null}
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
  const lecNames = [...new Set(data.bySlot.filter((x) => !x.past).map((x) => Sur(x.slot.lecturer)))].sort()
  const slots = data.bySlot.filter((x) => !x.past && (!lec || Sur(x.slot.lecturer) === lec))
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
          </div>
          <div className="row wrap" style={{ gap: 8 }}>
            <label className="small muted">Năm học <select className="select sm" value={year} onChange={(e) => setYear(e.target.value)}>{years.map((y) => <option key={y}>{y}</option>)}</select></label>
            <label className="small muted">GV <select className="select sm" value={lec} onChange={(e) => setLec(e.target.value)}><option value="">Tất cả</option>{lecNames.map((n) => <option key={n}>{n}</option>)}</select></label>
            <label className="row small" style={{ gap: 5, cursor: 'pointer' }}><input type="checkbox" checked={onlyOk} onChange={(e) => setOnlyOk(e.target.checked)} />Không trùng lịch</label>
          </div>
        </div>
        <div className="opt-kpis">
          <div><span>Đợt giảng trong năm học</span><b>{data.slots.length}</b></div>
          <div><span>Học phần cần học</span><b>{data.needs.length}</b><small>{data.needs.filter((n) => !n.dated).length} chưa xếp lịch</small></div>
          <div><span>Ghép được, không trùng lịch</span><b>{data.best.length}</b><small>học phần</small></div>
          <div className="hl" title={`Vé khứ hồi TB ${vnd(data.cost.ticket)} + TGV €150 / chuyến`}><span>Tiết kiệm tối đa ước tính</span><b>{tr(data.totalSaving)}</b><small>bỏ được {data.tripsAvoided} chuyến</small></div>
        </div>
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
                  <td className="opt-subj">{s.name}</td>
                  {UNITS.map((u) => {
                    const n = data.needs.find((x) => x.unit === u.id && x.subject === s.id)
                    if (!n) return <td key={u.id} className="faint m-hide">—</td>
                    const pairable = data.best.find((b) => b.need.id === n.id)
                    return (
                      <td key={u.id} data-l={u.label} className={n.dated ? (n.dated.to < today ? 'done' : 'set') : pairable ? 'pair' : 'open'}>
                        {n.dated ? <><b className="nowrap">{fmtD(n.dated.from)}–{fmtD(n.dated.to)}</b><div className="small">{Sur(n.dated.lecturer)}</div></>
                          : <><b>Chưa xếp</b><div className="small">{n.term || n.phase || ''}</div></>}
                        {pairable && <div className="opt-pairtag" title={`Ghép vào đoàn ${pairable.slot.lecturer} tuần ${fmtD(pairable.wk.from)}`}><L.Link2 size={11} />{Sur(pairable.slot.lecturer)} {fmtD(pairable.wk.from)}</div>}
                      </td>
                    )
                  })}
                  <td className="small" data-l="GV">{canTeach(s.id).join(', ') || <span className="faint">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {slots.map(({ slot: s, sugg, past, comp }) => {
        const list = onlyOk ? sugg.filter((x) => !x.conflicts.length) : sugg
        return (
          <div key={s.id} className={'card card-pad opt-slot' + (past ? ' past' : '')}>
            <div className="opt-slot-head">
              <div style={{ minWidth: 0 }}>
                <div className="row wrap" style={{ gap: 8 }}>
                  <b style={{ fontSize: 15 }}>{s.lecturer}</b>
                  <span className={'opt-kind opt-kind-' + s.kind}>{s.kind === 'trip' ? 'Đoàn công tác' : 'Chưa có đoàn'}</span>
                  <span className="small muted">{fmtD(s.from)} – {fmtDY(s.to)}</span>
                </div>
                <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>
                  <span className="small muted">Đang dạy:</span>
                  {s.taught.map((x) => <span key={x.unit + x.subject} className="opt-taught">{UNIT[x.unit]?.label} · {subjShort(x.subject)}</span>)}
                </div>
                <div className="row wrap small" style={{ gap: 6, marginTop: 4 }}>
                  <span className="muted">Dạy được:</span>{[...comp.subjects.keys()].map((k) => <span key={k} className="chip">{subjShort(k)}</span>)}
                  {!comp.subjects.size && <span className="faint">—</span>}
                </div>
              </div>
              {s.kind === 'trip' && <button type="button" className="btn sm ghost" onClick={() => onOpenTrip(s.trip)}><L.ArrowRight size={13} />Mở đoàn</button>}
            </div>
            <div className="opt-sgs">
              {list.length ? list.map((sg) => <SuggRow key={sg.id} sg={sg} onApply={(x) => apply(x, project.id)} onCreateTrip={createTrip} />)
                : <div className="small faint">Không có học phần phù hợp để ghép.</div>}
            </div>
          </div>
        )
      })}
      {!slots.length && <div className="card card-pad faint">Không có đợt giảng sắp tới trong năm học {year}.</div>}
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
        <div className="tlb-h"><L.Calculator size={14} />Chi phí đoàn</div>
        <table className="tlb-fin">
          <thead><tr><th>triệu ₫</th><th>Dự toán</th><th>Thực chi</th><th>Chênh</th></tr></thead>
          <tbody>
            {rows.map(([lbl, k]) => { const d = fin.actual[k] - fin.budget[k]; return (
              <tr key={k}><td>{lbl}</td><td>{m1(fin.budget[k])}</td><td>{m1(fin.actual[k])}</td><td className={d > 0 ? 'over' : d < 0 ? 'under' : ''}>{d ? (d > 0 ? '+' : '') + m1(d) : '—'}</td></tr>
            ) })}
            <tr className="tot"><td>Tổng</td><td>{m1(fin.budgetTotal)}</td><td>{m1(fin.actualTotal)}</td><td className={fin.actualTotal > fin.budgetTotal ? 'over' : 'under'}>{m1(fin.actualTotal - fin.budgetTotal)}</td></tr>
          </tbody>
        </table>
        <div className="small muted" style={{ margin: '6px 0' }}>{fin.expenses.length} khoản chi · {fin.settled} đã quyết toán</div>
        <button type="button" className="btn sm" onClick={() => { onClose && onClose(); go(`/projects/${project.id}/work/expenses?newTrip=${trip.id}`) }}><L.Plus size={13} />Thêm khoản chi cho đoàn</button>
      </div>
      <div className="tlb-col">
        <div className="tlb-h"><L.CalendarDays size={14} />Buổi giảng</div>
        <div className="tlb-big">{ses.length} buổi · {Math.round(hours * 10) / 10}<span className="small muted"> / {trip.teachHours || 0} giờ</span></div>
        {(() => { const k = ses.filter((s) => s.rennesConfirmed !== 'Đã xác nhận' || s.uehConfirmed !== 'Đã xác nhận').length; return <div className="small muted" style={{ marginBottom: 6 }}>{k ? `${k} buổi chờ xác nhận` : 'Đã xác nhận đủ'}</div> })()}
        {ses.length === 0
          ? <button type="button" className="btn sm" onClick={createSessions}><L.CalendarPlus size={13} />Tạo lịch buổi giảng từ đoàn</button>
          : <button type="button" className="btn sm ghost" onClick={() => { onClose && onClose(); go(`/projects/${project.id}/work/sessions?view=${encodeURIComponent('Lịch tháng')}`) }}><L.ArrowRight size={13} />Xem lịch tháng</button>}
        {(trip.extraCourses || []).length > 0 && <div className="small" style={{ marginTop: 8 }}><b>Đã ghép:</b> {trip.extraCourses.map((x) => `${UNIT[x.unit]?.label} · ${x.course} (${fmtD(x.from)}–${fmtD(x.to)})`).join('; ')}</div>}
      </div>
      <div className="tlb-col wide">
        <div className="tlb-h"><L.Combine size={14} />Ghép thêm khóa ({yearOf(trip.teachFrom || w.from)})</div>
        {mine?.past ? <div className="small faint">Đoàn đã diễn ra.</div>
          : sugg.length ? sugg.map((sg) => <SuggRow key={sg.id} sg={sg} onApply={(x) => apply(x, project.id, onClose)} />)
          : <div className="small faint">Không có học phần phù hợp để ghép.</div>}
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
        <h4 style={{ margin: 0, display: 'flex', gap: 8, alignItems: 'center' }}><L.Plane size={16} color="var(--teal-700)" />Quyết toán theo đoàn</h4>
        <span className="small muted">Đơn vị: triệu ₫ · Dự toán {m1(sumB)} · Thực chi {m1(sumA)}</span>
      </div>
      <div className="ctb-scroll">
        <table className="tbl opt-exp">
          <thead><tr><th>Đoàn công tác</th><th className="num">Dự toán</th><th className="num">Vé</th><th className="num">Khách sạn</th><th className="num">Thù lao</th><th className="num">Thực chi</th><th className="num">Chênh</th><th className="num">Đã QT</th><th /></tr></thead>
          <tbody>
            {rows.map(({ t, fin }) => (
              <Fragment key={t.id}>
                <tr className="clickable" onClick={() => setOpen({ ...open, [t.id]: !open[t.id] })}>
                  <td className="opt-exp-trip"><b className="ellipsis">{t.lecturer}</b><div className="small muted ellipsis">{fmtD(t.teachFrom)}–{fmtDY(t.teachTo)} · {t.course}</div></td>
                  <td className="num" data-l="Dự toán">{m1(fin.budgetTotal)}</td><td className="num" data-l="Vé">{m1(fin.actual.ticket)}</td><td className="num" data-l="KS">{m1(fin.actual.hotel)}</td><td className="num" data-l="Thù lao">{m1(fin.actual.fee)}</td>
                  <td className="num" data-l="Thực chi"><b>{m1(fin.actualTotal)}</b></td>
                  <td data-l="Chênh" className={'num ' + (fin.actualTotal > fin.budgetTotal ? 'over' : 'under')}>{m1(fin.actualTotal - fin.budgetTotal)}</td>
                  <td className="num" data-l="Đã QT">{fin.settled}/{fin.expenses.length}</td>
                  <td className="nowrap">
                    <button type="button" className="iconbtn" title="Mở đoàn" onClick={(e) => { e.stopPropagation(); go(`/projects/${project.id}/work/trips?item=${t.id}`) }}><L.ArrowUpRight size={14} /></button>
                    <button type="button" className="iconbtn" title="Thêm khoản chi cho đoàn" onClick={(e) => { e.stopPropagation(); go(`/projects/${project.id}/work/expenses?newTrip=${t.id}`) }}><L.Plus size={14} /></button>
                  </td>
                </tr>
                {open[t.id] && (
                  <tr className="sub"><td colSpan={9}>
                    {fin.expenses.length ? fin.expenses.map((e) => { const l = itemLabel(e); return (
                      <button key={e.id} type="button" className="rel-chip" onClick={() => onOpenExpense(e)}>
                        <span className="rel-date">{fmtD(e.date)}</span><span className="ellipsis">{l.title}</span><span className="faint">{vnd(e.amount)}</span>
                      </button>
                    ) }) : <span className="small faint">Chưa có khoản chi.</span>}
                  </td></tr>
                )}
              </Fragment>
            ))}
            {loose.length > 0 && (
              <tr className="sub"><td colSpan={9}><span className="small muted">Không thuộc đoàn ({loose.length}): </span>{loose.slice(0, 12).map((e) => <button key={e.id} type="button" className="rel-chip" onClick={() => onOpenExpense(e)}><span className="ellipsis">{e.item}</span></button>)}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
