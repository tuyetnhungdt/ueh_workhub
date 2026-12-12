// Các kiểu hiển thị riêng cho dự án Quỹ đầu tư mạo hiểm Gia Lai.
// Bảng timeline và lịch tháng dùng đúng kiểu của Lịch giảng (ct-row / cal), chỉ 3 màu chủ đạo: xanh – cam – xám.
// Đọc dữ liệu từ các bản ghi đã nhập; không có số liệu nào được viết cứng trong file này.
import { useMemo, useState } from 'react'
import * as L from 'lucide-react'
import { cx, fmtDate, todayStr, toISODate, daysUntil } from '../lib/utils.js'
import { openFile } from './io.js'
import { Modal, Avatar, StatusCircle } from '../components/ui.jsx'

const TEAL = '#03616a', ORANGE = '#d4712f'

/** Tên kiểu xem của từng mục (kiểu đầu tiên là mặc định). 'Bảng' = thẻ/bảng chung của hệ thống. */
export const GL_VIEWS = {
  gl_drafts: ['Tiến độ biên soạn', 'Bảng'],
  gl_meetings: ['Timeline', 'Lịch tháng', 'Bảng'],
  gl_experts: ['Danh bạ', 'Bảng'],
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
.gl .card2{background:#fff;border:1px solid var(--border,#dfe8e9);border-radius:12px;padding:14px 16px}
.gl .fbtn{border:1px solid var(--border,#dfe8e9);background:#fff;border-radius:8px;padding:3px 9px;font-size:12px;cursor:pointer;display:inline-flex;gap:5px;align-items:center;color:#03616a}
.gl .fbtn:hover{background:#e1f1f2}
.gl .sec{display:flex;align-items:center;gap:8px;padding:8px 12px;background:#f7fafa;border-radius:8px;border-left:4px solid;margin:6px 0 4px}
.gl .sec .n{margin-left:auto;background:#e3eaeb;color:#5d7275;font-size:11px;font-weight:600;padding:2px 8px;border-radius:99px}
.gl .axis{position:relative;height:18px;font-size:10.5px;color:#8fa1a3}
.gl .axis span{position:absolute;top:2px;white-space:nowrap;border-left:1px solid #d5dfe0;padding-left:3px}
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

/* ---------- Soạn thảo: đầu việc sản xuất nội dung theo tiến độ (cùng kiểu bảng Kanban của web) ---------- */
const DRAFT_COLS = [['Bản thảo', 'todo'], ['Đang phản biện', 'review'], ['Bản hoàn thiện', 'done']]
function DraftBoard({ rows, onOpen }) {
  const other = rows.filter((r) => !DRAFT_COLS.some(([s]) => s === r.status))
  const cols = DRAFT_COLS.map(([label, icon]) => ({ label, icon, list: rows.filter((r) => r.status === label) }))
  if (other.length) cols.push({ label: 'Chưa ghi trạng thái', icon: 'todo', list: other })
  return (
    <div className="board" style={{ gridTemplateColumns: `repeat(${cols.length}, minmax(240px, 1fr))` }}>
      {cols.map((c) => (
        <div key={c.label} className="col">
          <div className="col-head">
            <StatusCircle status={c.icon} size={17} />
            {c.label}
            <span className="n">{c.list.length}</span>
          </div>
          {c.list.map((r) => (
            <div key={r.id} className="tcard" onClick={() => onOpen(r)}>
              <span className="badge" style={{ background: 'var(--teal-100)', color: TEAL }}>{r.docType || 'Khác'}</span>
              <div className="t" style={{ fontWeight: 500 }}>{r.docTitle}</div>
              <div className="foot muted">
                {r.updatedAt && <span><L.Calendar size={12} style={{ verticalAlign: -2 }} /> {fmtDate(toDay(r.updatedAt))}</span>}
                {r.files?.length > 0 && <span style={{ marginLeft: 'auto' }}><L.Paperclip size={12} style={{ verticalAlign: -2 }} /> {r.files.length} file</span>}
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

/* ---------- Nhóm chuyên gia: danh bạ người (cùng kiểu thẻ hồ sơ của web) ---------- */
function Team({ rows, onOpen }) {
  const isAsst = (r) => /Trợ lý/.test(r.role || '')
  const groups = [
    { title: 'Nhóm tư vấn UEH', Icon: L.Users, color: TEAL, list: rows.filter((r) => !isAsst(r)) },
    { title: 'Trợ lý khoa học', Icon: L.UserCheck, color: ORANGE, list: rows.filter(isAsst) },
  ]
  return (
    <div className="ws-card-view">
      {groups.filter((g) => g.list.length).map((g) => (
        <div key={g.title} className="ws-card-group">
          <div className="ws-card-group-head">
            <div className="ws-card-group-title">
              <div className="grp-icon"><g.Icon size={18} color={g.color} /></div>
              <div><b>{g.title}</b><span className="sub">{g.list.length} người</span></div>
            </div>
          </div>
          <div className="ws-item-grid">
            {g.list.map((r) => (
              <div key={r.id} className="ws-item-card" onClick={() => onOpen(r)} title="Bấm để xem hồ sơ">
                <div className="wc-head">
                  <Avatar user={{ name: (r.fullName || '?').replace(/^(PGS\.TS\.|TS\.|ThS\.|GS\.)\s*/, ''), color: g.color }} size={38} />
                  <div className="grow" style={{ minWidth: 0 }}>
                    <b className="wc-title">{r.fullName}</b>
                    <div className="wc-sub">{r.role}</div>
                  </div>
                </div>
                {r.note && <div className="wc-line"><L.Briefcase size={16} color="var(--teal-700)" /><div className="grow">{r.note}</div></div>}
                {r.email && <div className="wc-line"><L.Mail size={16} color="var(--orange-600)" /><div className="grow ellipsis">{r.email}</div></div>}
                {r.phone && <div className="wc-line"><L.Phone size={16} color="var(--orange-600)" /><div className="grow">{r.phone}</div></div>}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

/** Điểm vào: chọn kiểu xem theo tên. Các mục khác dùng thẻ/bảng chung của hệ thống. */
export default function GiaLaiView({ name, m, rows, onOpen }) {
  let body = null
  if (m.id === 'gl_meetings') body = <Meetings view={name} rows={rows} onOpen={onOpen} />
  else if (m.id === 'gl_drafts') body = <DraftBoard rows={rows} onOpen={onOpen} />
  else if (m.id === 'gl_experts') body = <Team rows={rows} onOpen={onOpen} />
  if (!rows.length) body = <Empty2 text="Không có mục nào phù hợp." />
  return <div className="gl"><style>{CSS}</style>{body}</div>
}
