// Các bảng tra cứu dựng từ file gốc trong thư mục hồ sơ Rennes (chỉ đọc):
// kế hoạch giảng dạy 2026–2027, đối chiếu chương trình đào tạo K50–K52, Thu – Chi Đề án.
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
const amt = (v) => (v === '' || v == null ? '' : <span style={{ color: +v < 0 ? '#c62828' : +v > 0 ? 'var(--success)' : undefined }}>{vnd(v)}</span>)
export function ThuChiView() {
  const T = THU_CHI
  return (
    <div className="card card-pad">
      <h3 style={{ margin: '0 0 4px' }}>Thu – Chi Đề án</h3>
      <div className="small muted" style={{ marginBottom: 12 }}>Số liệu theo file Thu – Chi của Ban quản lý chương trình (đơn vị ₫; số âm là khoản chi).</div>

      <h4 style={{ margin: '0 0 6px' }}>Quỹ chương trình & cải tạo Khoa</h4>
      <div className="ctb-scroll">
        <table className="tbl">
          <thead><tr><th>Khoản</th><th className="num">Số tiền</th><th>Nguồn</th><th>Tình trạng / ghi chú</th><th>Tháng</th></tr></thead>
          <tbody>
            {T.fund.map((r, i) => (
              <tr key={i} style={r.level === 'h1' ? { background: '#eef3f3', fontWeight: 700 } : r.level === 'h2' ? { fontWeight: 600, fontStyle: 'italic' } : r.level === 'total' ? { background: '#e2f4e9', fontWeight: 700 } : undefined}>
                <td style={{ paddingLeft: r.level === 'item' ? 22 : undefined }}>{r.label}</td>
                <td className="num">{amt(r.amount)}</td>
                <td className="small">{r.source || ''}</td>
                <td className="small">{r.status || r.note || ''}</td>
                <td className="small">{r.month ? r.month.split('-').reverse().join('/') : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h4 style={{ margin: '18px 0 6px' }}>Giảng dạy & đón tiếp theo học phần</h4>
      <div style={{ display: 'grid', gap: 10 }}>
        {T.teaching.map((t, i) => (
          <div key={i} style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 10 }}>
            <div className="row between wrap" style={{ gap: 6 }}>
              <b>{t.course}</b>
              <span className="small muted">{[t.period, t.lecturer, t.fund && `Nguồn: ${t.fund}`].filter(Boolean).join(' · ')}</span>
            </div>
            {t.lines.length ? (
              <table className="tbl" style={{ marginTop: 6 }}>
                <thead><tr><th>Hạng mục</th><th className="num">Ngoại tệ</th><th className="num">VND</th><th>Nguồn</th><th>Tình trạng</th><th>Ghi chú</th></tr></thead>
                <tbody>
                  {t.lines.map((l, j) => {
                    const head = l.item === 'Thu' || l.item === 'Chi'
                    return (
                      <tr key={j} style={head ? { background: '#f7fafa', fontWeight: 600 } : undefined}>
                        <td>{[l.group, l.item].filter(Boolean).join(' – ')}</td>
                        <td className="num small">{l.foreign !== '' ? `${(+l.foreign).toLocaleString('vi-VN')} ${l.cur}` : ''}{l.rate ? <div className="faint">tỷ giá {(+l.rate).toLocaleString('vi-VN')}</div> : null}</td>
                        <td className="num">{amt(l.vnd)}</td>
                        <td className="small">{l.source}</td>
                        <td className="small">{l.status}</td>
                        <td className="small">{l.note}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            ) : <div className="small faint">Chưa có dòng thu chi.</div>}
          </div>
        ))}
      </div>

      {T.duties.length > 0 && (
        <Fragment>
          <h4 style={{ margin: '18px 0 6px' }}>Việc đào tạo & học vụ (sheet "Đào tạo & Học vụ")</h4>
          <table className="tbl">
            <thead><tr><th>STT</th><th>Công việc</th><th>Sản phẩm</th></tr></thead>
            <tbody>{T.duties.map((d) => <tr key={d.no}><td>{d.no}</td><td>{d.task}</td><td className="small">{d.product}</td></tr>)}</tbody>
          </table>
        </Fragment>
      )}
      <Src file={T.source} />
    </div>
  )
}
