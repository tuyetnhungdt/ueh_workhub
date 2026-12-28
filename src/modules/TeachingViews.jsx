import { todayStr } from '../lib/utils.js'
import { titled } from './schema.js'
import { useMemo, useState } from 'react'
import * as L from 'lucide-react'
import { useUI } from '../App.jsx'
import { MODULE, sameName, prefsText } from './schema.js'
import {
  relatedOf, itemLabel, lecturerDocs, tripWindow, tripCohortCoverage, termWeek, sessionCohorts, addDays, dayDiff, surname,
  COHORTS, COHORT_TERMS, TEACHING_PLAN, K52_RENNES_PLAN, K52_HK1, courseKey,
} from './links.js'
import './teaching.css'

const fmtD = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '')
const fmtDY = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '')
const monday = (iso) => { const d = new Date(iso.slice(0, 10) + 'T00:00:00Z'); const k = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - k); return d.toISOString().slice(0, 10) }
const SHORT = [
  [/phai sinh|derivative/, 'Phái sinh'], [/tai chinh quoc te|international finance/, 'TC quốc tế'], [/chuoi thoi gian|time series/, 'Chuỗi thời gian'],
  [/vi mo 2|macroeconomic 2/, 'Macro 2'], [/vi mo|macroeconom/, 'Vĩ mô'], [/tien te|money banking/, 'Tiền tệ–NH'], [/du lieu bang|panel/, 'Dữ liệu bảng'],
  [/kinh te luong tai chinh|financial econometrics/, 'KTL tài chính'], [/introduction to r/, 'Intro R'], [/forecast/, 'Dự báo NC'],
  [/applied micro/, 'Vi mô UD'], [/microeconomic 2/, 'Micro 2'], [/financial market/, 'Thị trường TC'], [/python/, 'Python'],
]
const shortCourse = (c = '') => { const k = courseKey(c); return SHORT.find(([re]) => re.test(k))?.[1] || c.slice(0, 14) }

/* ===================== KHUNG LIÊN KẾT DỮ LIỆU (trong form bản ghi) ===================== */
export function RelatedPanel({ item, items, projectId }) {
  const { go } = useUI()
  const [open, setOpen] = useState(false) // thu gọn mặc định: bấm để xem các bản ghi liên quan
  const [more, setMore] = useState({})
  const groups = useMemo(() => relatedOf(item, items), [item, items])
  const lec = item.module === 'trips' ? items.find((x) => x.module === 'lecturers' && sameName(x.fullName, item.lecturer)) : null
  const passports = lec ? lecturerDocs(lec, items).filter((f) => f.kind === 'passport') : []
  if (!item.id || (!groups.length && !lec)) return null
  const total = groups.reduce((s, g) => s + g.items.length, 0)
  const goItem = (r) => {
    if (r.module === 'lecturers') go(`/projects/${projectId}/lecturers?lec=${r.id}`)
    else go(`/projects/${projectId}/work/${r.module}?item=${r.id}`)
  }
  return (
    <div className="rel-panel">
      <button type="button" className="rel-head" onClick={() => setOpen(!open)}>
        <L.Link2 size={15} />
        <b>Liên kết dữ liệu</b>
        <span className="rel-count">{total} bản ghi · {groups.length} phân hệ</span>
        <span className="grow" />
        {open ? <L.ChevronUp size={15} /> : <L.ChevronDown size={15} />}
      </button>
      {open && (
        <div className="rel-body">
          {lec && (
            <div className="rel-shared">
              <div className="rel-g-title"><L.IdCard size={14} />Từ hồ sơ giảng viên</div>
              <div className="rel-kv">
                <span>Hộ chiếu</span><b>{[lec.passport, lec.passportIssued].filter(Boolean).join(' · ') || (passports.length ? 'Có bản scan' : '—')}</b>
                <span>Số HĐ thỉnh giảng</span><b>{lec.contractNo || item.contractNo || '—'}{lec.contractStatus ? ` · ${lec.contractStatus}` : ''}</b>
                <span>Email</span><b>{lec.email || '—'}</b>
                {prefsText(lec) && <><span>Yêu cầu riêng</span><b>{prefsText(lec)}</b></>}
              </div>
              {passports.length > 0 && <div className="rel-files">{passports.map((f) => <span key={f.name} className="chip"><L.BookUser size={12} />{f.name}</span>)}</div>}
              <button type="button" className="btn sm ghost" onClick={() => goItem(lec)}><L.UserRound size={13} />Mở hồ sơ {lec.fullName}</button>
            </div>
          )}
          {groups.map((g) => {
            const shown = more[g.module] ? g.items : g.items.slice(0, 8)
            const sum = g.module === 'expenses' ? g.items.reduce((s, r) => s + (+r.amount || 0), 0) : 0
            return (
              <div key={g.module} className="rel-group">
                <div className="rel-g-title">
                  <span className="rel-mod">{MODULE[g.module]?.name || g.module}</span>
                  <span className="muted">· {g.items.length} {MODULE[g.module]?.item || 'bản ghi'}{sum ? ` · ${sum.toLocaleString('vi-VN')} ₫` : ''}</span>
                </div>
                <div className="rel-chips">
                  {shown.map((r) => {
                    const t = itemLabel(r)
                    return (
                      <button key={r.id} type="button" className="rel-chip" title={`Mở ${t.title}`} onClick={() => goItem(r)}>
                        {t.date && <span className="rel-date">{fmtD(t.date)}</span>}
                        <span className="ellipsis">{t.title}</span>
                        {t.sub && <span className="faint">{t.sub}</span>}
                        <L.ArrowUpRight size={12} />
                      </button>
                    )
                  })}
                  {g.items.length > 8 && <button type="button" className="btn sm ghost" onClick={() => setMore({ ...more, [g.module]: !more[g.module] })}>{more[g.module] ? 'Thu gọn' : `+${g.items.length - 8} nữa`}</button>}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

/* ===================== LỊCH ĐOÀN CÔNG TÁC THEO KHÓA ===================== */
export function CohortTripBoard({ rows, items, onOpen, onCreateTrip }) {
  const data = useMemo(() => buildBoard(rows, items), [rows, items])
  const { blocks, examWeeks, coverage, unplanned } = data
  const today = todayStr()
  const list = coverage.map(({ trip: t, cov }) => {
    const w = cov.window
    const weeks = []
    if (w.from) for (let d = monday(w.from); d <= w.to; d = addDays(d, 7)) weeks.push(d)
    const cells = Object.fromEntries(COHORTS.map((co) => {
      const have = cov.cohorts.find((c) => c.cohort === co.id)
      const exam = weeks.some((d) => examWeeks[co.id]?.[d])
      if (have) return [co.id, { kind: have.src === 'session' ? 'session' : 'plan', tw: have.tw, courses: have.courses, exam }]
      // ghép thêm được: đợt cùng giảng viên sát chuyến (≤ 10 ngày), hoặc gợi ý cho K52 trong cùng đợt
      const near = cov.near.find((x) => x.plan.cohorts.includes(co.id))
      if (near) return [co.id, { kind: 'suggest', note: `${near.plan.course} (${fmtD(near.plan.from)}–${fmtD(near.plan.to)}, cách ${near.gap} ngày)`, exam }]
      const sug = weeks.flatMap((d) => blocks[co.id]?.[d] || []).find((x) => x.src === 'suggest')
      if (sug) return [co.id, { kind: 'suggest', note: `${sug.course}. ${sug.note}`, exam }]
      return [co.id, null]
    }))
    const state = w.to < today ? 'past' : w.from <= today ? 'now' : 'next'
    return { t, w, cells, n: cov.cohorts.length, state }
  })
  const multi = list.filter((x) => x.n >= 2).length
  return (
    <div className="stack" style={{ gap: 14 }}>
      <div className="card cov">
        <div className="cov-head">
          <div>
            <h4><L.CalendarRange size={16} />Mỗi đợt giảng viên sang dạy được những khóa nào · 2026–2027</h4>
            <p>Mỗi hàng là một đợt tại UEH, mỗi cột là một khóa. Đợt dạy càng nhiều khóa càng tiết kiệm chi phí đi lại. Bấm một hàng để mở chuyến.</p>
          </div>
          <div className="cov-sum">
            <span><b>{list.length}</b> đợt</span>
            <span><b>{multi}</b> đợt dạy từ 2 khóa</span>
            <span className={unplanned.length ? 'warn' : ''}><b>{unplanned.length}</b> đợt chưa có đoàn</span>
          </div>
        </div>
        {list.length ? (
          <div className="cov-scroll">
            <div className="cov-grid">
              <div className="cov-row cov-th">
                <div>Đợt công tác</div>
                {COHORTS.map((co) => <div key={co.id} title={co.note}><b>{co.id}</b><small>{co.program}</small></div>)}
                <div>Số khóa</div>
              </div>
              {list.map(({ t, w, cells, n, state }) => (
                <button key={t.id} type="button" className={'cov-row ' + state} onClick={() => onOpen(t)}>
                  <div className="cov-trip">
                    <span><b>{fmtD(w.from)} – {fmtD(w.to)}</b>{state === 'now' && <em>Đang ở UEH</em>}</span>
                    <span className="cov-lec">{titled(t.lecturer)}</span>
                    <small title={t.course}>{t.course}</small>
                  </div>
                  {COHORTS.map((co) => {
                    const c = cells[co.id]
                    if (!c) return <div key={co.id} className="cov-cell"><i className="cov-none" /></div>
                    const tip = c.kind === 'suggest'
                      ? `Có thể ghép thêm ${co.id}: ${c.note}`
                      : `${co.id}: ${c.courses.join(', ')}${c.tw ? `\n${c.tw.term} · tuần ${c.tw.week}` : ''}\n${c.kind === 'session' ? 'Đã xếp buổi học' : 'Theo kế hoạch Rennes, chưa xếp buổi'}`
                    return (
                      <div key={co.id} className="cov-cell">
                        <span className={'cov-tag ' + c.kind} title={tip + (c.exam ? '\nTrùng tuần thi của khóa' : '')}>
                          {c.kind === 'suggest' ? <><L.Plus size={12} />Ghép</> : c.tw ? <>Tuần {c.tw.week}</> : 'Có dạy'}
                          {c.exam && <i className="cov-exam" />}
                        </span>
                      </div>
                    )
                  })}
                  <div className="cov-cell"><span className={'cov-n' + (n >= 2 ? '' : n === 1 ? ' warn' : ' danger')}>{n}</span></div>
                </button>
              ))}
            </div>
          </div>
        ) : <div className="cov-empty">Chưa có đoàn công tác.</div>}
        <div className="cov-legend">
          <span><i className="cov-tag session" />Đã xếp buổi học</span>
          <span><i className="cov-tag plan" />Theo kế hoạch, chưa xếp buổi</span>
          <span><i className="cov-tag suggest" />Có thể ghép thêm</span>
          <span><i className="cov-exam" />Trùng tuần thi</span>
          <span className="muted">“Tuần 4” là tuần thứ 4 trong học kỳ của khóa đó</span>
        </div>
      </div>

      {unplanned.length > 0 && (
        <div className="card card-pad">
          <h4 style={{ margin: '0 0 8px', display: 'flex', gap: 8, alignItems: 'center' }}><L.CalendarPlus size={16} color="var(--orange-600)" />Đợt giảng trong kế hoạch Rennes chưa có đoàn công tác ({unplanned.length})</h4>
          <table className="tbl ctb-plan">
            <thead><tr><th>Thời gian</th><th>Học phần</th><th>Khóa</th><th>GV</th><th>Ghép được với</th><th /></tr></thead>
            <tbody>
              {unplanned.map((p) => (
                <tr key={p.id}>
                  <td className="nowrap">{p.from ? `${fmtD(p.from)} – ${fmtDY(p.to)}` : <span className="muted">{p.when}</span>}</td>
                  <td data-l="Học phần">{p.course}</td>
                  <td data-l="Khóa">{p.cohorts.join(', ')}</td>
                  <td data-l="GV">{titled(p.lecturer) || <span className="muted">chưa phân công</span>}</td>
                  <td className={'small' + (p.pair ? '' : ' m-hide')} data-l="Ghép">{p.pair || <span className="faint">—</span>}</td>
                  <td>{onCreateTrip && p.lecturer && <button type="button" className="btn sm" onClick={() => onCreateTrip(p)}><L.Plus size={13} />Tạo đoàn</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <details className="card cov-more">
        <summary><L.GraduationCap size={16} />Khóa K52 · học phần GV Rennes giảng theo CTĐT DHCQK52FBDPS<L.ChevronDown size={16} className="cov-chev" /></summary>
        <div className="cov-more-body">
          <div className="small" style={{ marginBottom: 10 }}><b>HK1 – HKC2026 (UEH giảng, {K52_HK1.reduce((s, x) => s + x[2], 0)} TC):</b> {K52_HK1.map((x) => `${x[1]} (${x[0]})`).join(' · ')}</div>
          <table className="tbl ctb-plan">
          <thead><tr><th>Học kỳ</th><th>Mã HP</th><th>Học phần do GV Rennes giảng</th><th>TC</th><th>Ghép đoàn đề xuất</th></tr></thead>
          <tbody>
            {data.k52.map((r) => (
              <tr key={r.code}>
                <td className="nowrap">{r.hk} · {r.term}</td>
                <td className="nowrap" data-l="Mã">{r.code}</td>
                <td data-l="Học phần">{r.course}</td>
                <td data-l="TC">{r.credits}</td>
                <td className="small" data-l="Ghép">{r.pair ? <span className="ctb-pair"><L.Link2 size={12} />{r.pair}</span> : <span className="faint">Chờ kế hoạch Rennes năm sau</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </details>
    </div>
  )
}

const surnameLabel = (name = '') => { const s = surname(name); return s ? s[0].toUpperCase() + s.slice(1) : name }

function buildBoard(trips, items) {
  const sessions = items.filter((x) => x.module === 'sessions' && (x.side === 'Rennes' || /rennes|gs\.|prof/i.test(x.lecturer || '')))
  const exams = items.filter((x) => x.module === 'exams')
  // phạm vi tuần: năm học 2026–2027
  const dates = [
    ...trips.flatMap((t) => { const w = tripWindow(t); return [w.from, w.to] }),
    ...TEACHING_PLAN.flatMap((p) => [p.from, p.to]),
  ].filter((d) => d && d >= '2026-06-01' && d <= '2027-08-31').sort()
  const start = monday(dates[0] || '2026-07-06'), end = monday(dates[dates.length - 1] || '2027-07-01')
  const weeks = []
  for (let w = start; w <= end; w = addDays(w, 7)) weeks.push(w)
  const blocks = {}, tripWeeks = {}, examWeeks = {}
  const put = (co, w, b) => { const arr = ((blocks[co] ||= {})[w] ||= []); if (!arr.some((x) => courseKey(x.course) === courseKey(b.course) && x.src === b.src)) arr.push(b) }
  const tripOf = (lecturer, date) => trips.find((t) => sameName(t.lecturer, lecturer) && date >= addDays(tripWindow(t).from, -1) && date <= addDays(tripWindow(t).to, 1))
  // đoàn công tác
  trips.forEach((t) => {
    const w = tripWindow(t)
    if (!w.from) return
    for (let d = monday(w.from); d <= w.to; d = addDays(d, 7)) (tripWeeks[d] ||= []).push(t)
  })
  // buổi học thực tế
  sessions.forEach((s) => sessionCohorts(s).forEach((co) => put(co, monday(s.date), { course: s.course, lecturer: s.lecturer, src: 'session', tripId: tripOf(s.lecturer, s.date)?.id })))
  // kế hoạch Rennes (chưa có buổi học tương ứng)
  TEACHING_PLAN.filter((p) => p.from).forEach((p) => {
    for (let d = monday(p.from); d <= p.to; d = addDays(d, 7)) {
      p.cohorts.forEach((co) => {
        const has = (blocks[co]?.[d] || []).some((b) => b.src === 'session' && sameName(b.lecturer, p.lecturer))
        if (!has) put(co, d, { course: p.course, lecturer: p.lecturer, src: 'plan', note: `${p.phase} · kế hoạch Rennes ${fmtD(p.from)}–${fmtD(p.to)}`, tripId: tripOf(p.lecturer, d)?.id })
      })
    }
  })
  // tuần thi
  exams.forEach((x) => {
    if (!x.date) return
    const t = `${x.className || ''} ${x.teachingGroup || ''}`
    COHORTS.forEach((co) => { if (t.includes(co.id) || (/K50.?K51|FBDPF1/.test(t) && (co.id === 'K50' || co.id === 'K51'))) (examWeeks[co.id] ||= {})[monday(x.date)] = true })
  })
  // K52: gợi ý ghép học phần Rennes vào đoàn sẵn có trong cùng học kỳ
  const datedPlan = TEACHING_PLAN.filter((p) => p.from && p.cohorts.some((c) => c === 'K50' || c === 'K51'))
  const k52 = K52_RENNES_PLAN.map((r) => {
    const own = sessions.filter((x) => sessionCohorts(x).includes('K52') && courseKey(x.course) === courseKey(r.course)).map((x) => x).sort((a, b) => a.date.localeCompare(b.date))
    if (own.length) return { ...r, pair: `Đã xếp ${fmtD(own[0].date)}–${fmtDY(own[own.length - 1].date)} · ${surnameLabel(own[0].lecturer)}` }
    const cand = datedPlan.filter((p) => p.from >= r.from && p.from <= r.to)
    if (!cand.length) return { ...r }
    const p = cand[0]
    const wk = monday(p.from)
    if (weeks.includes(wk)) put('K52', wk, { course: r.course, lecturer: '', src: 'suggest', note: `Đề xuất: dạy K52 cùng đợt ${surnameLabel(p.lecturer)} ${fmtD(p.from)}–${fmtD(p.to)} (${r.hk})` })
    return { ...r, pair: `Cùng đợt ${surnameLabel(p.lecturer)} ${fmtD(p.from)}–${fmtDY(p.to)} (${p.cohorts.join('+')})` }
  })
  // độ phủ khóa của từng đoàn
  const coverage = [...trips].sort((a, b) => (tripWindow(a).from || '').localeCompare(tripWindow(b).from || '')).map((t) => ({ trip: t, cov: tripCohortCoverage(t, items) }))
  // đợt trong kế hoạch chưa có đoàn
  const unplanned = [...TEACHING_PLAN].sort((a, b) => (a.from || '9').localeCompare(b.from || '9')).filter((p) => !(p.from && trips.some((t) => { const w = tripWindow(t); return sameName(t.lecturer, p.lecturer) && p.from <= w.to && p.to >= w.from })))
    .filter((p) => p.status !== 'Đã dạy')
    .map((p) => {
      const near = p.from && trips.find((t) => { const w = tripWindow(t); return w.from && Math.min(Math.abs(dayDiff(p.to, w.from)), Math.abs(dayDiff(w.to, p.from))) <= 10 && sameName(t.lecturer, p.lecturer) })
      const same = p.from && trips.find((t) => { const w = tripWindow(t); return w.from && p.from <= w.to && p.to >= w.from })
      return { ...p, pair: near ? `Liền kề đoàn ${near.lecturer} (${fmtD(tripWindow(near).from)}–${fmtD(tripWindow(near).to)}) → gộp 1 chuyến` : same ? `Trùng tuần đoàn ${same.lecturer} (${shortCourse(same.course)}) – dùng chung xe đón, khách sạn` : '' }
    })
  return { blocks, examWeeks, coverage, unplanned, k52 }
}
