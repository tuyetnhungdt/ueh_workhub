// Các bảng tra cứu dựng từ file gốc trong thư mục hồ sơ Rennes (chỉ đọc):
// kế hoạch giảng dạy 2026–2027, đối chiếu chương trình đào tạo K50–K52, Thu – Chi Đề án.
import { titled } from './schema.js'
import { Fragment, useMemo, useState } from 'react'
import * as L from 'lucide-react'
import { TEACHING_PLAN_2627, THU_CHI, CTDT_K50_K52 } from '../data/rennesPlan.js'
import './teaching.css'

const vnd = (v) => (v === '' || v == null ? '' : (+v).toLocaleString('vi-VN'))
const Src = ({ file }) => <div className="small faint" style={{ marginTop: 10 }}><L.FileSpreadsheet size={12} style={{ verticalAlign: -2 }} /> Nguồn: {file.split('/').pop()}</div>
const tag = (bg, fg) => ({ fontSize: 11, fontWeight: 700, padding: '1px 7px', borderRadius: 999, background: bg, color: fg, whiteSpace: 'nowrap' })

/* ---------- Kế hoạch giảng dạy 2026–2027 ---------- */
export function TeachingPlanView() {
  const P = TEACHING_PLAN_2627
  return (
    <div className="card card-pad">
      <div className="row between wrap" style={{ gap: 8 }}>
        <h3 style={{ margin: 0 }}>Kế hoạch giảng dạy UEH – Rennes 2026–2027</h3>
        <span className="small muted">{P.note}</span>
      </div>
      {P.programs.map((prog) => (
        <div key={prog.name} style={{ marginTop: 18 }}>
          <h4 style={{ margin: '0 0 8px' }}>{prog.name}</h4>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
            {prog.phases.map((ph) => (
              <div key={ph.name} style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 10, background: ph.courses.length ? '#fff' : '#f7fafa' }}>
                <div className="row between" style={{ marginBottom: 6 }}><b>{ph.name}</b><span className="small muted">{ph.span}</span></div>
                {ph.courses.map((c, i) => (
                  <div key={i} style={{ padding: '6px 0', borderTop: i ? '1px dashed var(--border)' : 'none' }}>
                    <div className="row between" style={{ gap: 6, alignItems: 'flex-start' }}>
                      <span style={{ fontWeight: 600 }}>{c.course}</span>
                      {c.done && <span style={tag('var(--success-bg)', 'var(--success)')}>Đã dạy</span>}
                    </div>
                    <div className="small muted">{c.classes} · {c.professor || 'Chưa phân công'}</div>
                    <div className="small" style={{ color: c.period ? 'var(--teal-700)' : 'var(--muted)' }}><L.CalendarDays size={12} style={{ verticalAlign: -2 }} /> {c.period || 'Chưa có lịch'}</div>
                  </div>
                ))}
                {ph.note && <div className="small muted" style={{ marginTop: 6, fontStyle: 'italic' }}>{ph.note}</div>}
              </div>
            ))}
          </div>
          {prog.benefit && <div className="small muted" style={{ marginTop: 6 }}>{prog.benefit}</div>}
        </div>
      ))}
      <Src file={P.source} />
    </div>
  )
}

/* ---------- Đối chiếu chương trình đào tạo K50 – K51 – K52 ---------- */
const keyOf = (s) => s.toLowerCase().normalize('NFC').replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim()
const RENNES = ['kinh tế vĩ mô', 'tiền tệ ngân hàng và thị trường tài chính', 'kinh tế lượng chuỗi thời gian', 'sản phẩm phái sinh', 'tài chính quốc tế', 'dữ liệu bảng', 'kinh tế lượng tài chính']
export function CurriculumCompare() {
  const [onlyDiff, setOnlyDiff] = useState(false)
  const [showZero, setShowZero] = useState(false)
  const K = CTDT_K50_K52
  const rows = useMemo(() => {
    const map = new Map()
    K.forEach((p) => p.courses.forEach((c) => {
      const k = keyOf(c.name)
      if (!map.has(k)) map.set(k, { name: c.name, by: {} })
      map.get(k).by[p.key] = c
    }))
    return [...map.values()].map((r) => {
      const has = K.map((p) => r.by[p.key])
      const hks = new Set(has.filter(Boolean).map((c) => c.hk))
      const codes = new Set(has.filter(Boolean).map((c) => c.code))
      const tcs = new Set(has.filter(Boolean).map((c) => c.tc))
      const diff = []
      if (has.some((c) => !c)) diff.push(K.filter((p, i) => has[i]).map((p) => p.key).join(', ').replace(/^/, 'Chỉ có ở '))
      if (hks.size > 1) diff.push('Khác học kỳ')
      if (tcs.size > 1) diff.push('Khác số tín chỉ')
      if (codes.size > 1) diff.push('Khác mã HP')
      const minHk = Math.min(...has.filter(Boolean).map((c) => c.hk))
      return { ...r, diff, minHk, zero: has.filter(Boolean).every((c) => !+c.tc), rennes: RENNES.some((x) => keyOf(r.name).includes(x)) }
    }).sort((a, b) => a.minHk - b.minHk || a.name.localeCompare(b.name, 'vi'))
  }, [K])
  const shown = rows.filter((r) => (showZero || !r.zero) && (!onlyDiff || r.diff.length))
  const sumTc = (p) => p.courses.reduce((s, c) => s + (+c.tc || 0), 0)
  return (
    <div className="card card-pad">
      <div className="row between wrap" style={{ gap: 8, marginBottom: 10 }}>
        <h3 style={{ margin: 0 }}>Đối chiếu chương trình đào tạo K50 – K51 – K52</h3>
        <div className="row wrap" style={{ gap: 12 }}>
          <label className="small row" style={{ gap: 4 }}><input type="checkbox" checked={onlyDiff} onChange={(e) => setOnlyDiff(e.target.checked)} />Chỉ học phần khác nhau</label>
          <label className="small row" style={{ gap: 4 }}><input type="checkbox" checked={showZero} onChange={(e) => setShowZero(e.target.checked)} />Hiện sinh hoạt lớp (0 TC)</label>
        </div>
      </div>
      <div className="row wrap" style={{ gap: 8, marginBottom: 10 }}>
        {K.map((p) => (
          <div key={p.key} style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '6px 10px', flex: '1 1 220px' }}>
            <b>{p.key}</b> <span className="small muted">· {p.code}</span>
            <div className="small muted ellipsis" title={p.title}>{p.title}</div>
            <div className="small">{p.courses.filter((c) => +c.tc).length} học phần · {sumTc(p)} tín chỉ</div>
          </div>
        ))}
      </div>
      <div className="ctb-scroll">
        <table className="tbl">
          <thead><tr><th>Học phần</th>{K.map((p) => <th key={p.key}>{p.key}<div className="small faint">HK · TC · mã</div></th>)}<th>Khác biệt</th></tr></thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.name} style={r.diff.length ? { background: '#fff4e0' } : undefined}>
                <td><span style={{ fontWeight: 600 }}>{r.name}</span> {r.rennes && <span style={tag('#e1f1f2', '#03616a')}>Rennes</span>}</td>
                {K.map((p) => {
                  const c = r.by[p.key]
                  return <td key={p.key} className="small">{c ? <>HK{c.hk} · {c.tc} TC<div className="faint">{c.code}{c.lang && c.lang !== 'Tiếng Việt' ? ` · ${c.lang}` : ''}</div></> : <span className="faint">—</span>}</td>
                })}
                <td className="small">{r.diff.join(' · ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="small faint" style={{ marginTop: 8 }}>{shown.length}/{rows.length} học phần · ghép theo tên học phần; nền vàng = có khác biệt giữa các khóa. Nguồn: {K.map((p) => p.file).join(', ')}</div>
    </div>
  )
}

/* ---------- Thu – Chi Đề án ---------- */
const amt = (v) => (v === '' || v == null ? '' : <span style={{ color: +v < 0 ? 'var(--orange-600)' : +v > 0 ? 'var(--teal-800)' : undefined }}>{vnd(v)}</span>)
const money0 = (v) => (+v || 0).toLocaleString('vi-VN') + ' ₫'
const stTone = (s) => (/^đã thu/i.test(s) ? ['var(--success-bg)', 'var(--success)'] : /chưa/i.test(s) ? ['#fff4e0', '#b45309'] : null)

// Đọc sheet "Tài chính & Thanh toán": nguồn thu, tổng chi, cải tạo Khoa (tổng chi + nguồn tài trợ)
function parseFund(rows) {
  const thu = [], reno = []
  let sec = '', totalThu = 0, totalChi = 0, balance = 0, cur = null
  rows.forEach((r) => {
    if (r.level === 'total') { balance = r.amount; return }
    if (r.level === 'h1') {
      if (/^DÒNG\s+THU/i.test(r.label)) { sec = 'thu'; totalThu = r.amount }
      else if (/^DÒNG CHI/i.test(r.label)) { sec = 'chi'; totalChi = r.amount }
      else if (/cải tạo/i.test(r.label)) { sec = 'reno'; cur = { name: `Giai đoạn ${reno.length + 1}`, spent: Math.abs(+r.amount || 0), sources: [] }; reno.push(cur) }
      return
    }
    if (sec === 'thu' && r.level === 'item') thu.push(r)
    if (sec === 'reno' && r.level === 'h2' && /^Nguồn kinh phí/i.test(r.label)) { cur.srcMode = true; return }
    if (sec === 'reno' && r.level === 'h2') { cur.srcMode = false; return }
    if (sec === 'reno' && cur?.srcMode && r.level === 'item') cur.sources.push(r)
  })
  return { thu, reno, totalThu, totalChi: Math.abs(+totalChi || 0), balance }
}

export function ThuChiView() {
  const [open, setOpen] = useState(false)
  const T = THU_CHI
  const F = useMemo(() => parseFund(T.fund), [T])
  const got = F.thu.filter((r) => /^đã thu/i.test(r.status)).reduce((s, r) => s + (+r.amount || 0), 0)
  const teach = T.teaching.filter((t) => t.lecturer)
  const tline = (t, k) => t.lines.find((l) => l.item === k)?.vnd
  const Kpi = ({ label, value, sub }) => (
    <div style={{ minWidth: 0 }}>
      <div className="small muted">{label}</div>
      <div style={{ fontSize: 17, fontWeight: 800, color: 'var(--teal-800)', marginTop: 2, whiteSpace: 'nowrap' }}>{money0(value)}</div>
      {sub && <div className="small muted" style={{ marginTop: 2 }}>{sub}</div>}
    </div>
  )
  return (
    <div className="ws-card-group" style={{ marginBottom: 16 }}>
      <div className="ws-card-group-head">
        <div className="ws-card-group-title">
          <div className="grp-icon"><L.Wallet size={18} color="var(--teal-700)" /></div>
          <div><b>Quỹ Đề án</b><span className="sub">Thu – chi của chương trình năm 2026</span></div>
        </div>
        <button type="button" className="btn sm" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Thu gọn' : 'Xem chi tiết'}{open ? <L.ChevronUp size={14} /> : <L.ChevronDown size={14} />}</button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 14, padding: '12px 14px', background: '#fff', border: '1px solid var(--border)', borderRadius: 10 }}>
        <Kpi label="Tổng thu" value={F.totalThu} sub={<>Đã thu {money0(got)}{F.totalThu > got && <> · <span style={{ color: 'var(--orange-600)' }}>chưa thu {money0(F.totalThu - got)}</span></>}</>} />
        <Kpi label="Chi thực tế" value={F.totalChi} sub="Từ quỹ Đề án" />
        <Kpi label="Còn lại" value={F.balance} sub="Tổng thu − chi thực tế" />
      </div>

      {open && <div className="card card-pad" style={{ marginTop: 10 }}>
      <h4 style={{ margin: '0 0 8px' }}>Nguồn thu</h4>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 10, marginBottom: 16 }}>
        {F.thu.map((r, i) => {
          const tone = stTone(r.status || '')
          return (
            <div key={i} style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 10, background: r.amount === '' ? '#f8fafc' : '#fff' }}>
              <div style={{ fontWeight: 500, lineHeight: 1.35 }}>{r.label.replace(/[.:]\s*$/, '')}</div>
              <div className="row between" style={{ marginTop: 6, gap: 6 }}>
                <b style={{ color: r.amount === '' ? 'var(--muted)' : 'var(--teal-800)' }}>{r.amount === '' ? 'Chưa có số tiền' : money0(r.amount)}</b>
                {tone && <span style={tag(tone[0], tone[1])}>{r.status}</span>}
              </div>
              {(r.source || r.month) && <div className="small muted" style={{ marginTop: 2 }}>{[r.source && `Nguồn: ${r.source}`, r.month && `Tháng ${r.month.split('-').reverse().join('/')}`].filter(Boolean).join(' · ')}</div>}
            </div>
          )
        })}
      </div>

      <h4 style={{ margin: '0 0 8px' }}>Cải tạo Khoa Tài chính</h4>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 10, marginBottom: 16 }}>
        {F.reno.map((g) => (
          <div key={g.name} style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 10 }}>
            <div className="row between"><b>{g.name}</b><span style={{ color: 'var(--teal-800)', fontWeight: 700 }}>{money0(g.spent)}</span></div>
            <div className="small muted" style={{ margin: '6px 0 4px' }}>Nguồn kinh phí</div>
            {g.sources.map((s, i) => (
              <div key={i} className="row between small" style={{ padding: '3px 0', borderTop: i ? '1px dashed var(--border)' : 'none' }}>
                <span>{s.label}{s.status && !/^đã thu$/i.test(s.status) ? <span className="muted"> · {s.status}</span> : null}</span>
                <span>{s.amount === '' ? '—' : money0(s.amount)}</span>
              </div>
            ))}
          </div>
        ))}
      </div>

      <h4 style={{ margin: '0 0 8px' }}>Giảng dạy & đón tiếp theo học phần</h4>
      <div className="ctb-scroll">
        <table className="tbl">
          <thead><tr><th>Học phần</th><th>Giảng viên</th><th>Thời gian</th><th className="num">Thu</th><th className="num">Tổng chi</th><th>Quỹ</th></tr></thead>
          <tbody>
            {teach.map((t, i) => (
              <tr key={i}>
                <td>{t.course}</td><td>{titled(t.lecturer)}</td><td className="small">{t.period}</td>
                <td className="num">{tline(t, 'Thu') ? amt(tline(t, 'Thu')) : <span className="faint">—</span>}</td>
                <td className="num">{tline(t, 'Chi') ? amt(tline(t, 'Chi')) : <span className="faint">—</span>}</td>
                <td className="small">{t.fund}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Src file={T.source} />
      </div>}
    </div>
  )
}
