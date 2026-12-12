// Các kiểu hiển thị riêng cho dự án Quỹ đầu tư mạo hiểm Gia Lai.
// Bảng timeline và lịch tháng dùng đúng kiểu của Lịch giảng (ct-row / cal), chỉ 3 màu chủ đạo: xanh – cam – xám.
// Đọc dữ liệu từ các bản ghi đã nhập; không có số liệu nào được viết cứng trong file này.
import { useMemo, useState } from 'react'
import * as L from 'lucide-react'
import { cx, fmtDate, todayStr, toISODate, daysUntil } from '../lib/utils.js'
import { openFile } from './io.js'
import { STATUS_TONE } from './schema.js'
import { Modal } from '../components/ui.jsx'

const TEAL = '#03616a', ORANGE = '#d4712f', GREY = '#8fa1a3'
const TONES = { ok: [TEAL, '#e1f1f2'], warn: ['#b85a1d', '#fcebdc'], danger: ['#b85a1d', '#fcebdc'], info: ['#5d7275', '#eef3f3'], muted: ['#5d7275', '#eef3f3'] }
const Pill = ({ v }) => { if (!v) return null; const [c, b] = TONES[STATUS_TONE[v] || 'muted']; return <span className="chip2" style={{ color: c, background: b }}>{v}</span> }

/** Tên kiểu xem của từng mục (kiểu đầu tiên là mặc định). 'Bảng' = thẻ/bảng chung của hệ thống. */
export const GL_VIEWS = {
  docs: ['Dòng thời gian', 'Theo cơ quan', 'Bảng'],
  gl_legal_lib: ['Phân cấp pháp lý'],
  gl_surveys: ['Ma trận dữ liệu', 'Bảng'],
  gl_drafts: ['Bản đồ đầu việc', 'Bảng'],
  gl_meetings: ['Timeline', 'Lịch tháng', 'Bảng'],
  gl_experts: ['Nhóm tư vấn', 'Bảng'],
}
export const isGlProject = (p) => p?.id === 'p_gialai'

const CSS = `
.gl{font-size:13px;color:#10282b}
.gl b{font-weight:500}
.gl .sec b,.gl .tier-h,.gl .ct-info b{font-weight:600}
.gl .ct-info b{font-size:13px;line-height:1.35;display:block}
.gl .ct-prog b{font-size:13px;font-weight:600}
.gl .small{font-size:11.5px}
.gl .cal .ev.sess .ev-l1{font-weight:400}.gl .cal .ev.sess .ev-l1 .t{font-weight:600}
.gl .muted{color:#5d7275}.gl .sm{font-size:12px}
.gl .row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.gl .kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:14px}
.gl .kpi{background:#fff;border:1px solid var(--border,#dfe8e9);border-radius:10px;padding:10px 12px}
.gl .kpi b{display:block;font-size:17px;line-height:1.2}.gl .kpi span{font-size:11.5px;color:#5d7275}
.gl .card2{background:#fff;border:1px solid var(--border,#dfe8e9);border-radius:12px;padding:14px 16px}
.gl .chip2{display:inline-flex;align-items:center;gap:5px;padding:2px 9px;border-radius:99px;font-size:11.5px;font-weight:500;background:#eef3f3;color:#35585c}
.gl .fbtn{border:1px solid var(--border,#dfe8e9);background:#fff;border-radius:8px;padding:3px 9px;font-size:12px;cursor:pointer;display:inline-flex;gap:5px;align-items:center;color:#03616a}
.gl .fbtn:hover{background:#e1f1f2}
.gl .grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px}
.gl .bar{display:flex;height:16px;border-radius:99px;overflow:hidden;background:#eef3f3}
.gl .tier{display:grid;grid-template-columns:150px 1fr;border:1px solid var(--border,#dfe8e9);border-radius:12px;overflow:hidden;margin-bottom:10px;background:#fff}
.gl .tier-h{padding:12px;color:#fff;font-weight:700;display:flex;flex-direction:column;justify-content:center;gap:2px;font-size:12.5px}
.gl .tier-h small{font-weight:500;opacity:.85}
.gl .lrow{display:grid;grid-template-columns:150px 1fr 56px 30px;gap:10px;padding:7px 12px;border-bottom:1px solid #eef3f3;align-items:center}
.gl .lrow:last-child{border-bottom:0}
.gl .pt{display:grid;grid-template-columns:1.2fr auto 1.6fr;gap:10px;padding:7px 0;border-top:1px dashed #e3ecec;align-items:start}
.gl .sec{display:flex;align-items:center;gap:8px;padding:8px 12px;background:#f7fafa;border-radius:8px;border-left:4px solid;margin:6px 0 4px}
.gl .sec .n{margin-left:auto;background:#e3eaeb;color:#5d7275;font-size:11px;font-weight:600;padding:2px 8px;border-radius:99px}
.gl .axis{position:relative;height:18px;font-size:10.5px;color:#8fa1a3}
.gl .axis span{position:absolute;top:2px;white-space:nowrap;border-left:1px solid #d5dfe0;padding-left:3px}
.gl .axis .mk{color:#d4712f;border-left-color:#d4712f}
.gl .mark{position:absolute;top:-2px;bottom:-2px;border-left:2px dashed #d4712f;opacity:.55}
.gl .ct-row{grid-template-columns:minmax(200px,320px) 1fr 78px}
.gl .ct-row.pick{cursor:pointer}.gl .ct-row.pick:hover{background:#f7fafa}
.gl .empty-t{position:absolute;inset:0;display:flex;align-items:center;padding-left:14px;color:#5d7275;font-size:11px;font-style:italic;pointer-events:none}
.gl-m .ag{display:grid;grid-template-columns:118px 1fr;border-bottom:1px dashed #e3ecec}
.gl-m .ag>div{padding:7px 8px}.gl-m .ag>div:first-child{font-weight:600;color:#03616a;white-space:nowrap;border-right:3px solid #b9dde0}
.gl-m h4{margin:16px 0 6px;font-size:13px;font-weight:600;color:#03616a}
.gl-m .chips{display:flex;flex-wrap:wrap;gap:4px}
.gl-m .chips span{background:#eef3f3;border-radius:99px;padding:2px 9px;font-size:11.5px}
`

const toDay = (s) => (s || '').slice(0, 10)
const timeOf = (s) => (s && s.length > 10 ? s.slice(11, 16) : '')
const plural = (n, s) => `${n} ${s}`
const TYPE_COLOR = { 'Công văn đi': TEAL, 'Công văn đến': ORANGE, 'Quyết định': GREY, 'Biên bản họp': GREY, 'Khác': GREY, 'Kế hoạch': GREY }
const open1 = (f) => openFile(f).catch(() => alert('Không mở được file'))
const FileBtns = ({ files = [], max = 3 }) => (
  <>{files.slice(0, max).map((f, i) => (
    <button key={i} type="button" className="fbtn" title={f.name} onClick={(e) => { e.stopPropagation(); open1(f) }}>
      <L.Paperclip size={12} />{(f.name || '').length > 34 ? f.name.slice(0, 32) + '…' : f.name}
    </button>
  ))}{files.length > max && <span className="chip2">+{files.length - max} file</span>}</>
)
const Empty2 = ({ text }) => <div className="card2 muted" style={{ textAlign: 'center', padding: 30 }}>{text}</div>

/* ---------- Bảng timeline (cùng kiểu Lịch giảng) ---------- */
const DAY = 864e5
const at = (d) => new Date(d + 'T00:00:00')
function Timeline({ groups, marks = [], legend, defaultMode = 'quarter' }) {
  const [mode, setMode] = useState(defaultMode) // 'quarter' | 'all'
  const [off, setOff] = useState(0)
  const today = todayStr()
  const all = groups.flatMap((g) => g.rows.flatMap((r) => r.dots.map((d) => d.d))).filter(Boolean).sort()
  let min, max
  if (mode === 'all') {
    const a = at(all[0] && all[0] < today ? all[0] : today), b = at(all.at(-1) > today ? all.at(-1) : today)
    const pad = Math.max(3, (b - a) / DAY * 0.02) * DAY
    min = new Date(+a - pad); max = new Date(+b + pad)
  } else {
    const t = at(today)
    min = new Date(t.getFullYear(), t.getMonth() - 2 + off, 1)
    max = new Date(t.getFullYear(), t.getMonth() + 1 + off, 0)
  }
  const span = Math.max(1, (max - min) / DAY)
  const pos = (d) => ((at(d) - min) / DAY / span) * 100
  const inside = (p) => p >= 0 && p <= 100
  const months = []
  for (let m = new Date(min.getFullYear(), min.getMonth(), 1); m <= max; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) {
    const p = pos(toISODate(m))
    if (inside(p)) months.push({ p, label: span > 120 ? `${m.getMonth() + 1}/${String(m.getFullYear()).slice(2)}` : `Tháng ${m.getMonth() + 1}/${m.getFullYear()}` })
  }
  const tpos = pos(today)
  return (
    <div className="card card-pad">
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
        <div className="row" style={{ gap: 8 }}>
          <div className="seg sm">
            <button type="button" className={mode === 'quarter' ? 'on' : ''} onClick={() => { setMode('quarter'); setOff(0) }}>3 tháng</button>
            <button type="button" className={mode === 'all' ? 'on' : ''} onClick={() => setMode('all')}>Toàn dự án</button>
          </div>
          {mode === 'quarter' && (
            <div className="row" style={{ gap: 4 }}>
              <button type="button" className="iconbtn" onClick={() => setOff(off - 1)} aria-label="Lùi 1 tháng"><L.ChevronLeft size={16} /></button>
              <button type="button" className="btn sm" style={off === 0 ? { borderColor: ORANGE, color: ORANGE, fontWeight: 600 } : {}} onClick={() => setOff(0)}>Hôm nay</button>
              <button type="button" className="iconbtn" onClick={() => setOff(off + 1)} aria-label="Tiến 1 tháng"><L.ChevronRight size={16} /></button>
            </div>
          )}
        </div>
        <div className="row sm muted" style={{ gap: 12 }}>
          {legend}
          <span style={{ color: ORANGE }}>● Hôm nay ({fmtDate(today)})</span>
        </div>
      </div>
      <div className="ct-row" style={{ padding: '0 0 2px', border: 0 }}>
        <div />
        <div className="axis">
          {months.map((m) => <span key={m.label} style={{ left: m.p + '%' }}>{m.label}</span>)}
          {marks.filter((k) => inside(pos(k.d))).map((k) => <span key={k.d} className="mk" style={{ left: pos(k.d) + '%', top: -12 }}>{k.label}</span>)}
        </div>
        <div />
      </div>
      {groups.filter((g) => g.rows.length).map((g) => (
        <div key={g.label} style={{ marginBottom: 14 }}>
          <div className="sec" style={{ borderLeftColor: g.color }}>
            {g.Icon && <g.Icon size={16} color={g.color} />}
            <b>{g.label}</b>
            <span className="n">{g.rows.length} {g.unit}</span>
          </div>
          {g.rows.map((r) => {
            const vis = r.dots.filter((d) => d.d && inside(pos(d.d)))
            return (
              <div key={r.key} className="ct-row pick" onClick={r.onClick}>
                <div className="ct-info">
                  <b>{r.title}</b>
                  {r.meta.filter(Boolean).map((t, i) => <div key={i} className={i ? 'small faint' : 'small muted'}>{t}</div>)}
                </div>
                <div className="ct-track">
                  {inside(tpos) && <div className="ct-today" style={{ left: tpos + '%' }} />}
                  {marks.filter((k) => inside(pos(k.d))).map((k) => <div key={k.d} className="mark" style={{ left: pos(k.d) + '%' }} />)}
                  {!vis.length && <div className="empty-t">{!r.dots.some((d) => d.d) ? 'Chưa có ngày' : r.dots.every((d) => d.d && pos(d.d) < 0) ? 'Đã diễn ra trước khoảng thời gian này' : 'Ngoài khoảng thời gian đang xem'}</div>}
                  {vis.map((d, i) => (
                    <span key={i} className="ct-dot" title={d.title} style={{ left: pos(d.d) + '%', zIndex: d.fill ? 4 : 3, borderColor: d.color, background: d.fill ? d.color : '#fff' }}
                      onClick={d.onClick ? (e) => { e.stopPropagation(); d.onClick() } : undefined} />
                  ))}
                </div>
                <div className="ct-prog">{r.right}</div>
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}
const Right = ({ big, small, color }) => <><b style={color ? { color } : undefined}>{big}</b><span className="small faint">{small}</span></>

/* ---------- Lịch làm việc: chỉ nêu lịch trình, bấm vào mới xem chi tiết ---------- */
const parseAgenda = (s) => (s || '').split('\n').map((l) => l.split('|').map((x) => x.trim())).filter((a) => a[0] && a[1])
function inviteeGroup(n) {
  if (/Đại học Kinh tế|UEH/.test(n)) return 'Nhóm tư vấn UEH'
  if (/^(Đại học|Cao đẳng)/.test(n)) return 'Trường đại học, cao đẳng'
  if (/^(Quỹ)/.test(n) && !/Công ty/.test(n)) return 'Quỹ của tỉnh'
  if (/^(Văn phòng|Thanh tra|Sở |Ban )/.test(n)) return 'Cơ quan nhà nước'
  if (/^(Hội|Tỉnh đoàn|Hiệp hội)/.test(n)) return 'Hội, đoàn thể, hiệp hội'
  return 'Doanh nghiệp, quỹ đầu tư, tổ chức hỗ trợ khởi nghiệp'
}
const GROUP_ORDER = ['Cơ quan nhà nước', 'Quỹ của tỉnh', 'Hội, đoàn thể, hiệp hội', 'Trường đại học, cao đẳng', 'Doanh nghiệp, quỹ đầu tư, tổ chức hỗ trợ khởi nghiệp', 'Nhóm tư vấn UEH']
const isUpcoming = (r) => toDay(r.meetingDate) >= todayStr()

function MeetingModal({ r, onClose, onEdit }) {
  const agenda = parseAgenda(r.agenda)
  const inv = (r.invitees || '').split('\n').map((x) => x.trim()).filter(Boolean)
  const line = (Icon, v) => v ? <div style={{ display: 'flex', gap: 8, padding: '3px 0' }}><Icon size={15} color={TEAL} style={{ flexShrink: 0, marginTop: 2 }} /><span>{v}</span></div> : null
  return (
    <Modal title="Chi tiết lịch làm việc" width={820} onClose={onClose}
      footer={<><button type="button" className="btn" onClick={onClose}>Đóng</button><button type="button" className="btn primary" onClick={onEdit}><L.Pencil size={14} /> Sửa</button></>}>
      <div className="gl gl-m" style={{ padding: '4px 2px' }}>
        <style>{CSS}</style>
        <div style={{ fontSize: 14.5, fontWeight: 600, marginBottom: 8, lineHeight: 1.35 }}>{r.meetingTitle}</div>
        {line(L.Clock, [fmtDate(toDay(r.meetingDate)), timeOf(r.meetingDate)].filter(Boolean).join(' · '))}
        {line(L.MapPin, r.location)}
        {line(L.UserCog, r.chair && 'Chủ trì: ' + r.chair)}
        {line(L.Video, r.online)}
        {line(L.Phone, r.contact)}
        {line(L.Users, r.participants)}
        {agenda.length > 0 && <><h4>Chương trình</h4>{agenda.map(([t, c, who], i) => <div key={i} className="ag"><div>{t}</div><div><b>{c}</b>{who && <div className="muted sm">{who}</div>}</div></div>)}</>}
        {inv.length > 0 && (
          <>
            <h4>Thành phần mời ({inv.length})</h4>
            {GROUP_ORDER.map((g) => [g, inv.filter((n) => inviteeGroup(n) === g)]).filter(([, a]) => a.length).map(([g, a]) => (
              <details key={g} style={{ marginBottom: 4 }}><summary style={{ cursor: 'pointer', fontWeight: 500 }}>{g} ({a.length})</summary><div className="chips" style={{ margin: '6px 0 4px' }}>{a.map((n) => <span key={n}>{n}</span>)}</div></details>
            ))}
          </>
        )}
        {r.outcomes && <><h4>Nội dung & ghi chú</h4><div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{r.outcomes}</div></>}
        {r.minutesFile?.length > 0 && <><h4>Tài liệu</h4><div className="row" style={{ gap: 6 }}><FileBtns files={r.minutesFile} max={12} /></div></>}
      </div>
    </Modal>
  )
}

function MeetingTimeline({ rows, onPick }) {
  const make = (r) => {
    const d = toDay(r.meetingDate), up = isUpcoming(r), left = daysUntil(d), c = up ? ORANGE : TEAL
    return {
      key: r.id, title: r.meetingTitle, onClick: () => onPick(r),
      meta: [[r.kind, d && fmtDate(d), timeOf(r.meetingDate)].filter(Boolean).join(' · '), r.location],
      dots: [{ d, color: c, fill: true, title: r.meetingTitle }],
      right: up ? <Right color={ORANGE} big={left === 0 ? 'Hôm nay' : left} small={left === 0 ? '' : 'ngày nữa'} /> : <Right color={TEAL} big="✓" small="đã qua" />,
    }
  }
  const by = (a, b) => (a.meetingDate || '').localeCompare(b.meetingDate || '')
  return <Timeline groups={[
    { label: 'Sắp diễn ra', color: ORANGE, Icon: L.CalendarClock, unit: 'lịch', rows: rows.filter(isUpcoming).sort(by).map(make) },
    { label: 'Đã diễn ra', color: TEAL, Icon: L.CalendarCheck, unit: 'lịch', rows: rows.filter((r) => !isUpcoming(r)).sort((a, b) => by(b, a)).map(make) },
  ]} />
}

function MeetingCalendar({ rows, onPick }) {
  const [off, setOff] = useState(0)
  const base = new Date(); base.setDate(1); base.setMonth(base.getMonth() + off)
  const y = base.getFullYear(), mo = base.getMonth()
  const start = new Date(y, mo, 1 - ((new Date(y, mo, 1).getDay() + 6) % 7))
  const cells = Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d })
  const by = {}; rows.forEach((r) => r.meetingDate && (by[toDay(r.meetingDate)] ||= []).push(r))
  const today = todayStr()
  return (
    <div className="card">
      <div className="row" style={{ justifyContent: 'space-between', padding: '12px 16px' }}>
        <div className="row" style={{ gap: 6 }}>
          <button type="button" className="iconbtn" onClick={() => setOff(off - 1)} aria-label="Tháng trước"><L.ChevronLeft size={18} /></button>
          <button type="button" className="btn sm" onClick={() => setOff(0)}>Tháng này</button>
          <button type="button" className="iconbtn" onClick={() => setOff(off + 1)} aria-label="Tháng sau"><L.ChevronRight size={18} /></button>
          <b style={{ marginLeft: 8 }}>Tháng {mo + 1} năm {y}</b>
        </div>
        <div className="row sm muted" style={{ gap: 12 }}>
          <span><i className="lg" style={{ background: ORANGE }} /> Sắp diễn ra</span>
          <span><i className="lg" style={{ background: TEAL }} /> Đã diễn ra</span>
        </div>
      </div>
      <div className="cal">
        {['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'CN'].map((d) => <div key={d} className="dow">{d}</div>)}
        {cells.map((d) => {
          const iso = toISODate(d)
          return (
            <div key={iso} className={cx('cell', d.getMonth() !== mo && 'out', iso === today && 'today', iso < today && 'past')}>
              <span className="dn">{d.getDate()}</span>
              {(by[iso] || []).map((r) => {
                const c = isUpcoming(r) ? ORANGE : TEAL
                return (
                  <div key={r.id} className="ev sess" style={{ borderLeftColor: c, background: c + '14' }} onClick={() => onPick(r)} title={r.meetingTitle}>
                    <div className="ev-l1">{timeOf(r.meetingDate) && <span className="t">{timeOf(r.meetingDate)}</span>}<span className="c">{r.meetingTitle}</span></div>
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function Meetings({ view, rows, onOpen }) {
  const [pick, setPick] = useState(null)
  return (
    <>
      {view === 'Lịch tháng' ? <MeetingCalendar rows={rows} onPick={setPick} /> : <MeetingTimeline rows={rows} onPick={setPick} />}
      {pick && <MeetingModal r={pick} onClose={() => setPick(null)} onEdit={() => { setPick(null); onOpen(pick) }} />}
    </>
  )
}

/* ---------- Văn bản theo thời gian ---------- */
function DocTimeline({ rows, onOpen }) {
  const make = (color) => (r) => ({
    key: r.id, title: r.title, onClick: () => onOpen(r),
    meta: [[r.number, r.date && fmtDate(r.date)].filter(Boolean).join(' · '), r.partner],
    dots: [{ d: r.date, color, fill: true, title: r.title }],
    right: <Right big={r.files?.length || '—'} small={r.files?.length ? 'file' : 'chưa có file'} />,
  })
  const by = (a, b) => (b.date || '').localeCompare(a.date || '')
  const g = (label, color, Icon, f) => ({ label, color, Icon, unit: 'văn bản', rows: rows.filter(f).sort(by).map(make(color)) })
  return <Timeline groups={[
    g('Công văn đến', ORANGE, L.Inbox, (r) => r.docType === 'Công văn đến'),
    g('Công văn đi', TEAL, L.Send, (r) => r.docType === 'Công văn đi'),
    g('Quyết định, hồ sơ khác', GREY, L.FileText, (r) => r.docType !== 'Công văn đến' && r.docType !== 'Công văn đi'),
  ]} />
}

/* ---------- Soạn thảo: bản đồ các đầu việc sản xuất nội dung ---------- */
const DRAFT_GROUPS = [['Dự thảo Đề án', L.BookOpenCheck], ['Dự thảo Điều lệ Quỹ', L.Scale], ['Slide & báo cáo hội thảo', L.Presentation], ['Tổng hợp góp ý & giải trình', L.MessagesSquare], ['Đề cương chi tiết', L.ListOrdered]]
function DraftMap({ rows, items, onOpen }) {
  const next = items.filter((x) => x.module === 'gl_meetings' && x.agenda && toDay(x.meetingDate) >= todayStr()).sort((a, b) => a.meetingDate.localeCompare(b.meetingDate))[0]
  const make = (r) => {
    const files = [...(r.files || [])].filter((f) => f.at).sort((a, b) => a.at.localeCompare(b.at))
    const last = files.at(-1)
    return {
      key: r.id, title: r.docTitle, onClick: () => onOpen(r),
      meta: [[files.length && `${files.length} file`, last && `mới nhất ${fmtDate(toDay(last.at))}`].filter(Boolean).join(' · ')],
      dots: files.map((f) => ({ d: toDay(f.at), color: f === last ? ORANGE : GREY, fill: f === last, title: `${fmtDate(toDay(f.at))} · ${f.name} (bấm để mở)`, onClick: () => open1(f) })),
      right: <Pill v={r.status} />,
    }
  }
  const known = DRAFT_GROUPS.map((x) => x[0])
  const groups = [...DRAFT_GROUPS, ['Khác', L.FileText]].map(([label, Icon]) => ({
    label, Icon, color: TEAL, unit: 'đầu việc',
    rows: rows.filter((r) => (label === 'Khác' ? !known.includes(r.docType) : r.docType === label)).map(make),
  }))
  return <Timeline groups={groups}
    marks={next ? [{ d: toDay(next.meetingDate), label: `Hội thảo ${fmtDate(toDay(next.meetingDate)).slice(0, 5)}` }] : []}
    legend={<><span><i className="lg" style={{ background: '#fff', border: `2px solid ${GREY}` }} /> Bản trước</span><span><i className="lg" style={{ background: ORANGE }} /> Bản mới nhất</span></>} />
}

/* ---------- Văn bản theo cơ quan ---------- */
function ByAgency({ rows, onOpen }) {
  const groups = useMemo(() => {
    const m = new Map()
    rows.forEach((r) => { const k = r.partner || 'Chưa ghi cơ quan'; if (!m.has(k)) m.set(k, []); m.get(k).push(r) })
    return [...m.entries()].sort((a, b) => b[1].length - a[1].length)
  }, [rows])
  return (
    <div className="grid2">
      {groups.map(([k, list]) => (
        <div key={k} className="card2">
          <div className="row" style={{ justifyContent: 'space-between' }}><b>{k}</b><span className="chip2">{plural(list.length, 'văn bản')}</span></div>
          <div className="row" style={{ gap: 4, margin: '6px 0' }}>
            {['Công văn đến', 'Công văn đi', 'Quyết định', 'Khác'].map((t) => { const n = list.filter((x) => x.docType === t).length; return n ? <span key={t} className="chip2" style={{ background: TYPE_COLOR[t] + '1f', color: TYPE_COLOR[t] }}>{t} · {n}</span> : null })}
          </div>
          {list.sort((a, b) => (b.date || '').localeCompare(a.date || '')).map((r) => (
            <div key={r.id} className="pt" style={{ gridTemplateColumns: '66px 1fr', cursor: 'pointer' }} onClick={() => onOpen(r)}>
              <span className="muted sm">{r.date ? fmtDate(r.date).slice(0, 10) : '—'}</span>
              <span><b className="sm">{r.title}</b>{r.number && <span className="muted sm"> · {r.number}</span>}</span>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

/* ---------- Thư viện pháp lý: phân cấp ---------- */
const TIERS = [
  ['Tài liệu TW', 'Đảng & Trung ương', '#013f45'],
  ['Luật (Quốc hội)', 'Luật – Quốc hội', '#03616a'],
  ['Nghị định (Chính phủ)', 'Nghị định – Chính phủ', '#0b7480'],
  ['Văn bản Tỉnh', 'Văn bản của Tỉnh', '#d4712f'],
  ['Nghị quyết HĐND tỉnh', 'Nghị quyết HĐND', '#b85a1d'],
  ['Đề án thực tiễn', 'Đề án địa phương khác', '#2a8d97'],
  ['Báo cáo nghiên cứu', 'Báo cáo nghiên cứu', '#5d7275'],
  ['Kinh nghiệm quốc tế', 'Kinh nghiệm quốc tế', '#8fa1a3'],
]
function LegalTiers({ rows, onOpen }) {
  const known = TIERS.map((t) => t[0])
  const other = rows.filter((r) => !known.includes(r.legalScope))
  return (
    <div>
      <div className="kpis">
        <div className="kpi"><b>{rows.length}</b><span>văn bản & tài liệu</span></div>
        <div className="kpi"><b>{rows.filter((r) => r.docGroup === 'Văn bản pháp lý các cấp').length}</b><span>văn bản pháp lý</span></div>
        <div className="kpi"><b>{rows.filter((r) => r.docGroup !== 'Văn bản pháp lý các cấp').length}</b><span>tài liệu tham khảo</span></div>
        <div className="kpi"><b>{rows.reduce((s, r) => s + (r.files?.length || 0), 0)}</b><span>file gốc</span></div>
      </div>
      {[...TIERS.map(([k, label, c]) => [k, label, c, rows.filter((r) => r.legalScope === k)]), ['', 'Chưa phân loại', '#8fa1a3', other]].filter((t) => t[3].length).map(([k, label, c, list]) => (
        <div key={k || 'x'} className="tier">
          <div className="tier-h" style={{ background: c }}>{label}<small>{list.length} tài liệu</small></div>
          <div>
            {list.map((r) => (
              <div key={r.id} className="lrow" style={{ cursor: 'pointer' }} onClick={() => onOpen(r)}>
                <b className="sm" style={{ color: c }}>{r.number || '—'}</b>
                <span>{r.docTitle}{r.keyApplication && <div className="muted sm">↳ {r.keyApplication}</div>}</span>
                <span className="muted sm">{r.yearIssued}</span>
                <span title={`${r.files?.length || 0} file`}>{r.files?.length ? <L.Paperclip size={14} color="#03616a" /> : ''}</span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

/* ---------- Ma trận dữ liệu đầu vào ---------- */
function DataMatrix({ rows, onOpen }) {
  const st = ['Đã nhận số liệu', 'Đang tổng hợp', 'Đã gửi phiếu', 'Cần thu thập thêm']
  const col = { 'Đã nhận số liệu': TEAL, 'Đang tổng hợp': '#2a8d97', 'Đã gửi phiếu': GREY, 'Cần thu thập thêm': ORANGE }
  const [open, setOpen] = useState({})
  return (
    <div>
      <div className="kpis">{st.map((s) => <div key={s} className="kpi" style={{ borderTop: `3px solid ${col[s]}` }}><b>{rows.filter((r) => r.status === s).length}</b><span>{s}</span></div>)}</div>
      <div className="bar" style={{ marginBottom: 16 }}>{st.map((s) => { const n = rows.filter((r) => r.status === s).length; return n ? <div key={s} title={`${s}: ${n}`} style={{ width: `${(n / rows.length) * 100}%`, background: col[s] }} /> : null })}</div>
      <div className="card2" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="pt" style={{ gridTemplateColumns: '170px 1fr 130px 90px', background: '#f3f8f8', padding: '8px 14px', border: 0, fontWeight: 600 }}><span>Nguồn cung cấp</span><span>Chỉ tiêu & nội dung chính</span><span>Trạng thái</span><span>Tài liệu</span></div>
        {rows.map((r) => (
          <div key={r.id} className="pt" style={{ gridTemplateColumns: '170px 1fr 130px 90px', padding: '10px 14px' }}>
            <span><b>{r.source || '—'}</b><div className="muted sm">{r.code}{r.dataType ? ` · ${r.dataType.split(':')[0]}` : ''}</div></span>
            <span style={{ cursor: 'pointer' }} onClick={() => setOpen({ ...open, [r.id]: !open[r.id] })}>
              <b>{r.dataTitle}</b>
              {r.reportedContent && <div className="sm" style={{ marginTop: 3, color: '#35585c', ...(open[r.id] ? {} : { display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }) }}>{r.reportedContent}</div>}
              {r.note && open[r.id] && <div className="muted sm" style={{ marginTop: 4 }}>{r.note}</div>}
            </span>
            <span><Pill v={r.status} />{r.updatedDate && <div className="muted sm" style={{ marginTop: 3 }}>{fmtDate(r.updatedDate)}</div>}</span>
            <span><FileBtns files={(r.files || []).slice(0, 1)} />{(r.files?.length || 0) > 1 && <span className="muted sm">+{r.files.length - 1}</span>}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ---------- Nhóm tư vấn ---------- */
function Team({ rows, onOpen }) {
  const lead = rows.filter((r) => !/Trợ lý/.test(r.role || '')), asst = rows.filter((r) => /Trợ lý/.test(r.role || ''))
  const card = (r, c) => (
    <div key={r.id} className="card2" style={{ display: 'flex', gap: 12, cursor: 'pointer', borderTop: `3px solid ${c}` }} onClick={() => onOpen(r)}>
      <div style={{ width: 44, height: 44, borderRadius: '50%', background: c, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 600, flexShrink: 0 }}>{(r.fullName || '?').split(' ').slice(-1)[0][0]}</div>
      <div><b>{r.fullName}</b><div className="sm" style={{ color: c, fontWeight: 600 }}>{r.role}</div>{r.note && <div className="muted sm" style={{ marginTop: 3 }}>{r.note}</div>}</div>
    </div>
  )
  return (
    <div>
      <div style={{ fontWeight: 600, margin: '0 0 8px' }}>Nhóm tư vấn UEH</div>
      <div className="grid2" style={{ marginBottom: 16 }}>{lead.map((r) => card(r, TEAL))}</div>
      <div style={{ fontWeight: 600, margin: '0 0 8px' }}>Trợ lý khoa học</div>
      <div className="grid2">{asst.map((r) => card(r, ORANGE))}</div>
    </div>
  )
}

/** Điểm vào: chọn kiểu xem theo tên. */
export default function GiaLaiView({ name, m, rows, items, onOpen }) {
  let body = null
  if (m.id === 'docs' && name === 'Dòng thời gian') body = <DocTimeline rows={rows} onOpen={onOpen} />
  else if (m.id === 'docs') body = <ByAgency rows={rows} onOpen={onOpen} />
  else if (m.id === 'gl_legal_lib') body = <LegalTiers rows={rows} onOpen={onOpen} />
  else if (m.id === 'gl_surveys') body = <DataMatrix rows={rows} onOpen={onOpen} />
  else if (m.id === 'gl_drafts') body = <DraftMap rows={rows} items={items} onOpen={onOpen} />
  else if (m.id === 'gl_meetings') body = <Meetings view={name} rows={rows} onOpen={onOpen} />
  else if (m.id === 'gl_experts') body = <Team rows={rows} onOpen={onOpen} />
  if (!rows.length) body = <Empty2 text="Không có mục nào phù hợp." />
  return <div className="gl"><style>{CSS}</style>{body}</div>
}
