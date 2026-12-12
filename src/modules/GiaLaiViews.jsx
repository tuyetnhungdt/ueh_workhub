// Các kiểu hiển thị riêng cho dự án Quỹ đầu tư mạo hiểm Gia Lai: mỗi mục dùng một kiểu khác nhau
// (dòng thời gian, hội thảo có chương trình, phân cấp pháp lý, ma trận dữ liệu, bảng điều phối góp ý…).
// Đọc dữ liệu từ các bản ghi đã nhập; không có số liệu nào được viết cứng trong file này.
import { useMemo, useState } from 'react'
import * as L from 'lucide-react'
import { fmtDate, todayStr, daysUntil } from '../lib/utils.js'
import { openFile } from './io.js'
import { STATUS_TONE } from './schema.js'

const TONES = { ok: ['#1e8a4c', '#e2f4e9'], warn: ['#b45309', '#fff4e0'], danger: ['#c62828', '#fdeaea'], info: ['#1d4ed8', '#e5eefe'], muted: ['#5d7275', '#eef3f3'] }
const Pill = ({ v }) => { if (!v) return null; const [c, b] = TONES[STATUS_TONE[v] || 'muted']; return <span className="chip2" style={{ color: c, background: b }}>{v}</span> }

/** Tên kiểu xem của từng mục (kiểu đầu tiên là mặc định). 'Bảng' = thẻ/bảng chung của hệ thống. */
export const GL_VIEWS = {
  docs: ['Dòng thời gian', 'Theo cơ quan', 'Bảng'],
  gl_legal_lib: ['Phân cấp pháp lý'],
  gl_surveys: ['Ma trận dữ liệu', 'Bảng'],
  gl_drafts: ['Tổng quan Đề án', 'Dòng phiên bản', 'Bảng'],
  gl_meetings: ['Lịch trình dự án', 'Bảng'],
  gl_experts: ['Nhóm tư vấn', 'Bảng'],
  gl_feedback: ['Tổng hợp góp ý', 'Bảng'],
}
export const isGlProject = (p) => p?.id === 'p_gialai'

const CSS = `
.gl{--g:#03616a;--gl:#e1f1f2;font-size:13px;color:#10282b}
.gl .muted{color:#5d7275}.gl .sm{font-size:12px}
.gl .row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.gl .kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:14px}
.gl .kpi{background:#fff;border:1px solid var(--border,#dfe8e9);border-radius:10px;padding:10px 12px}
.gl .kpi b{display:block;font-size:20px;line-height:1.2}.gl .kpi span{font-size:11.5px;color:#5d7275}
.gl .card2{background:#fff;border:1px solid var(--border,#dfe8e9);border-radius:12px;padding:14px 16px}
.gl .chip2{display:inline-flex;align-items:center;gap:5px;padding:2px 9px;border-radius:99px;font-size:11.5px;font-weight:600;background:#eef3f3;color:#35585c}
.gl .fbtn{border:1px solid var(--border,#dfe8e9);background:#fff;border-radius:8px;padding:3px 9px;font-size:12px;cursor:pointer;display:inline-flex;gap:5px;align-items:center;color:#03616a}
.gl .fbtn:hover{background:#e1f1f2}
.gl .tl{position:relative;margin-left:96px;padding-left:26px;border-left:2px solid #cfe0e2}
.gl .tl-m{margin:22px 0 8px -26px;font-weight:700;color:#03616a;font-size:12.5px;text-transform:uppercase;letter-spacing:.04em}
.gl .tl-i{position:relative;margin:0 0 10px}
.gl .tl-d{position:absolute;left:-124px;width:84px;text-align:right;top:8px;font-size:12px;font-weight:600;color:#35585c}
.gl .tl-dot{position:absolute;left:-33px;top:12px;width:12px;height:12px;border-radius:50%;border:2px solid #fff;box-shadow:0 0 0 2px var(--c,#03616a);background:var(--c,#03616a)}
.gl .tl-i.big .tl-dot{width:16px;height:16px;left:-35px;top:10px}
.gl .tl-card{background:#fff;border:1px solid var(--border,#dfe8e9);border-left:4px solid var(--c,#03616a);border-radius:10px;padding:8px 12px;cursor:pointer}
.gl .tl-card:hover{box-shadow:0 2px 10px rgba(3,97,106,.12)}
.gl .tl-i.big .tl-card{padding:12px 14px;background:#f7fbfb}
.gl .today{margin:14px 0 14px -26px;display:flex;align-items:center;gap:8px;color:#c62828;font-weight:700;font-size:12px}
.gl .today:before{content:'';width:12px;height:12px;border-radius:50%;background:#c62828;margin-left:-7px}
.gl .today:after{content:'';flex:1;border-top:2px dashed #e7b4b4}
.gl .agenda{display:grid;grid-template-columns:128px 1fr;gap:0}
.gl .ag-t{white-space:nowrap;padding:8px 10px;font-weight:700;color:#03616a;border-right:3px solid #b8d7da;font-variant-numeric:tabular-nums}
.gl .ag-c{padding:8px 12px;border-bottom:1px dashed #e3ecec}
.gl .hero{background:linear-gradient(135deg,#03616a,#0b7f8a);color:#fff;border-radius:14px;padding:16px 18px;margin-bottom:14px}
.gl .hero .chip2{background:rgba(255,255,255,.18);color:#fff}
.gl .grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px}
.gl .bar{display:flex;height:16px;border-radius:99px;overflow:hidden;background:#eef3f3}
.gl .tier{display:grid;grid-template-columns:150px 1fr;border:1px solid var(--border,#dfe8e9);border-radius:12px;overflow:hidden;margin-bottom:10px;background:#fff}
.gl .tier-h{padding:12px;color:#fff;font-weight:700;display:flex;flex-direction:column;justify-content:center;gap:2px}
.gl .tier-h small{font-weight:500;opacity:.85}
.gl .lrow{display:grid;grid-template-columns:150px 1fr 56px 30px;gap:10px;padding:7px 12px;border-bottom:1px solid #eef3f3;align-items:center}
.gl .lrow:last-child{border-bottom:0}
.gl .pt{display:grid;grid-template-columns:1.2fr auto 1.6fr;gap:10px;padding:7px 0;border-top:1px dashed #e3ecec;align-items:start}
.gl .lane{position:relative;height:54px;border-bottom:1px dashed #e3ecec;margin-left:170px}
.gl .lane-n{position:absolute;left:-170px;width:160px;top:14px;font-weight:600;font-size:12px}
.gl .lane-dot{position:absolute;top:12px;transform:translateX(-50%);cursor:pointer;text-align:center;width:90px}
.gl .lane-dot i{display:block;width:14px;height:14px;border-radius:50%;margin:0 auto 2px;background:var(--c);box-shadow:0 0 0 3px #fff,0 0 0 4px var(--c)}
.gl .lane-dot span{font-size:10.5px;line-height:1.15;display:block;color:#35585c}
`

const TYPE_COLOR = { 'Công văn đi': '#2563eb', 'Công văn đến': '#059669', 'Quyết định': '#7c3aed', 'Biên bản họp': '#d97706', 'Khác': '#64748b', 'Kế hoạch': '#0891b2' }
const toDay = (s) => (s || '').slice(0, 10)
const timeOf = (s) => (s && s.length > 10 ? s.slice(11, 16) : '')
const plural = (n, s) => `${n} ${s}`
const FileBtns = ({ files = [] }) => (
  <>{files.slice(0, 3).map((f, i) => (
    <button key={i} className="fbtn" title={f.name} onClick={(e) => { e.stopPropagation(); openFile(f).catch(() => alert('Không mở được file')) }}>
      <L.Paperclip size={12} />{(f.name || '').length > 28 ? f.name.slice(0, 26) + '…' : f.name}
    </button>
  ))}{files.length > 3 && <span className="chip2">+{files.length - 3} file</span>}</>
)
const Empty2 = ({ text }) => <div className="card2 muted" style={{ textAlign: 'center', padding: 30 }}>{text}</div>

/* ---------- Giấy mời / hội thảo: chương trình, thành phần mời ---------- */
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
const GROUP_COLOR = { 'Cơ quan nhà nước': '#03616a', 'Quỹ của tỉnh': '#7c3aed', 'Hội, đoàn thể, hiệp hội': '#d97706', 'Trường đại học, cao đẳng': '#2563eb', 'Doanh nghiệp, quỹ đầu tư, tổ chức hỗ trợ khởi nghiệp': '#059669', 'Nhóm tư vấn UEH': '#c2410c' }

function MeetingHero({ r, onOpen }) {
  const d = toDay(r.meetingDate)
  const left = daysUntil(d)
  const agenda = parseAgenda(r.agenda)
  const inv = (r.invitees || '').split('\n').map((x) => x.trim()).filter(Boolean)
  const groups = GROUP_ORDER.map((g) => [g, inv.filter((n) => inviteeGroup(n) === g)]).filter(([, a]) => a.length)
  const [showInv, setShowInv] = useState(false)
  return (
    <div style={{ marginBottom: 18 }}>
      <div className="hero">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <span className="chip2"><L.CalendarClock size={13} />{left == null ? '' : left > 0 ? `Còn ${left} ngày` : left === 0 ? 'Hôm nay' : 'Đã diễn ra'}</span>
          <button className="fbtn" onClick={() => onOpen(r)}><L.Pencil size={12} />Mở / sửa</button>
        </div>
        <div style={{ fontSize: 18, fontWeight: 800, margin: '8px 0 10px', lineHeight: 1.3 }}>{r.meetingTitle}</div>
        <div className="row" style={{ gap: 18, fontSize: 13 }}>
          <span><L.Clock size={14} style={{ verticalAlign: -2 }} /> {fmtDate(d)} · {timeOf(r.meetingDate) || '—'}</span>
          <span><L.MapPin size={14} style={{ verticalAlign: -2 }} /> {r.location}</span>
        </div>
        <div className="row" style={{ gap: 8, marginTop: 10 }}>
          {r.chair && <span className="chip2"><L.UserCog size={12} />Chủ trì: {r.chair}</span>}
          {r.online && <span className="chip2"><L.Video size={12} />{r.online}</span>}
          {r.contact && <span className="chip2"><L.Phone size={12} />{r.contact}</span>}
          {inv.length > 0 && <span className="chip2"><L.Users size={12} />{inv.length} đơn vị / đại biểu được mời</span>}
        </div>
      </div>
      <div className="grid2">
        {agenda.length > 0 && (
          <div className="card2">
            <div style={{ fontWeight: 700, marginBottom: 6 }}><L.ListOrdered size={14} style={{ verticalAlign: -2 }} /> Chương trình</div>
            <div className="agenda">
              {agenda.map(([t, c, who], i) => (
                <div key={i} style={{ display: 'contents' }}>
                  <div className="ag-t">{t}</div>
                  <div className="ag-c"><b>{c}</b>{who && <div className="muted sm">{who}</div>}</div>
                </div>
              ))}
            </div>
          </div>
        )}
        {inv.length > 0 && (
          <div className="card2">
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
              <b><L.Users size={14} style={{ verticalAlign: -2 }} /> Thành phần mời</b>
              <button className="fbtn" onClick={() => setShowInv(!showInv)}>{showInv ? 'Thu gọn' : 'Xem danh sách'}</button>
            </div>
            <div className="bar" style={{ marginBottom: 8 }}>{groups.map(([g, a]) => <div key={g} title={`${g}: ${a.length}`} style={{ width: `${(a.length / inv.length) * 100}%`, background: GROUP_COLOR[g] }} />)}</div>
            {groups.map(([g, a]) => (
              <div key={g} style={{ marginBottom: 8 }}>
                <div className="row sm" style={{ gap: 6 }}><i style={{ width: 9, height: 9, borderRadius: 3, background: GROUP_COLOR[g], display: 'inline-block' }} /><b>{g}</b><span className="muted">({a.length})</span></div>
                {showInv && <div className="row" style={{ gap: 4, margin: '5px 0 0 15px' }}>{a.map((n) => <span key={n} className="chip2" style={{ fontWeight: 500 }}>{n}</span>)}</div>}
              </div>
            ))}
          </div>
        )}
      </div>
      {r.outcomes && <div className="card2 muted" style={{ marginTop: 12, whiteSpace: 'pre-wrap' }}>{r.outcomes}</div>}
    </div>
  )
}

/* ---------- Dòng thời gian: họp/hội thảo + văn bản ---------- */
function Timeline({ rows, items, onOpen, mode }) {
  const [flt, setFlt] = useState('Tất cả')
  const meetings = mode === 'docs' ? [] : rows
  const docs = mode === 'docs' ? rows : items.filter((x) => x.module === 'docs')
  const ev = useMemo(() => {
    const out = []
    meetings.forEach((r) => out.push({ r, d: toDay(r.meetingDate), kind: 'meet', color: '#c2410c', title: r.meetingTitle, sub: [timeOf(r.meetingDate), r.location].filter(Boolean).join(' · '), big: true, tag: r.kind || 'Họp / trao đổi' }))
    const mDays = new Set(meetings.map((r) => toDay(r.meetingDate)))
    docs.filter((r) => !(mode !== 'docs' && !r.number && !r.files?.length && mDays.has(toDay(r.date)))).forEach((r) => out.push({ r, d: toDay(r.date), kind: 'doc', color: TYPE_COLOR[r.docType] || '#64748b', title: r.title, sub: [r.number, r.partner].filter(Boolean).join(' · '), tag: r.docType, big: false }))
    return out
  }, [meetings, docs])
  const shown = ev.filter((e) => flt === 'Tất cả' || (flt === 'Họp & hội thảo' ? e.kind === 'meet' : e.kind === 'doc'))
  const dated = shown.filter((e) => e.d).sort((a, b) => a.d.localeCompare(b.d))
  const undated = shown.filter((e) => !e.d)
  const today = todayStr()
  let todayDone = false
  const blocks = []
  let lastM = ''
  dated.forEach((e) => {
    if (!todayDone && e.d > today) { blocks.push({ today: true }); todayDone = true }
    const m = e.d.slice(0, 7)
    if (m !== lastM) { blocks.push({ month: m }); lastM = m }
    blocks.push({ e })
  })
  if (!todayDone && dated.length) blocks.push({ today: true })
  return (
    <div>
      <div className="row" style={{ marginBottom: 12 }}>
        {mode !== 'docs' && ['Tất cả', 'Họp & hội thảo', 'Văn bản'].map((f) => <button key={f} className="fbtn" style={flt === f ? { background: '#03616a', color: '#fff' } : {}} onClick={() => setFlt(f)}>{f}</button>)}
        <span className="row sm muted" style={{ marginLeft: 'auto', gap: 12 }}>
          {mode === 'docs' ? [['Công văn đi', 'UEH gửi đi'], ['Công văn đến', 'Gửi đến UEH'], ['Quyết định', 'Quyết định'], ['Khác', 'Khác']].map(([k, l]) => <span key={k}><i style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 9, background: TYPE_COLOR[k], marginRight: 4 }} />{l}</span>)
            : <><span><i style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 9, background: '#c2410c', marginRight: 4 }} />Họp / hội thảo</span><span><i style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 9, background: '#2563eb', marginRight: 4 }} />Văn bản</span></>}
        </span>
      </div>
      {!dated.length ? <Empty2 text="Chưa có mốc nào có ngày." /> : (
        <div className="tl">
          {blocks.map((b, i) => b.today ? <div key={i} className="today">Hôm nay · {fmtDate(today)}</div>
            : b.month ? <div key={i} className="tl-m">Tháng {b.month.slice(5)}/{b.month.slice(0, 4)}</div>
              : (
                <div key={i} className={`tl-i ${b.e.big ? 'big' : ''}`} style={{ '--c': b.e.color }}>
                  <div className="tl-d">{fmtDate(b.e.d).slice(0, 5)}</div>
                  <div className="tl-dot" />
                  <div className="tl-card" onClick={() => onOpen(b.e.r)}>
                    <div className="row" style={{ gap: 6, justifyContent: 'space-between' }}>
                      <b style={{ lineHeight: 1.35 }}>{b.e.title}</b>
                      <span className="chip2" style={{ background: b.e.color + '1f', color: b.e.color, flexShrink: 0 }}>{b.e.tag}</span>
                    </div>
                    {b.e.sub && <div className="muted sm" style={{ marginTop: 2 }}>{b.e.sub}</div>}
                    {b.e.big && b.e.r.participants && <div className="sm" style={{ marginTop: 4 }}><L.Users size={12} style={{ verticalAlign: -2 }} /> {b.e.r.participants}</div>}
                    {b.e.r.files?.length > 0 && <div className="row" style={{ marginTop: 6, gap: 5 }}><FileBtns files={b.e.r.files} /></div>}
                  </div>
                </div>
              ))}
        </div>
      )}
      {undated.length > 0 && (
        <div className="card2" style={{ marginTop: 16 }}>
          <b>Chưa có ngày trong file ({undated.length})</b>
          <div className="row" style={{ gap: 6, marginTop: 8 }}>{undated.map((e, i) => <button key={i} className="fbtn" onClick={() => onOpen(e.r)}>{e.title.length > 60 ? e.title.slice(0, 58) + '…' : e.title}</button>)}</div>
        </div>
      )}
    </div>
  )
}

function Meetings({ rows, items, onOpen }) {
  const today = todayStr()
  const upcoming = rows.filter((r) => r.agenda || (toDay(r.meetingDate) >= today && r.status === 'Sắp diễn ra')).sort((a, b) => toDay(a.meetingDate).localeCompare(toDay(b.meetingDate)))
  return (
    <div>
      {upcoming.map((r) => <MeetingHero key={r.id} r={r} onOpen={onOpen} />)}
      <div style={{ fontWeight: 800, fontSize: 14, margin: '4px 0 12px' }}>Lịch trình dự án</div>
      <Timeline rows={rows.filter((r) => !upcoming.includes(r))} items={items} onOpen={onOpen} mode="all" />
    </div>
  )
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
            {['Công văn đi', 'Công văn đến', 'Quyết định', 'Khác'].map((t) => { const n = list.filter((x) => x.docType === t).length; return n ? <span key={t} className="chip2" style={{ background: TYPE_COLOR[t] + '1f', color: TYPE_COLOR[t] }}>{t} · {n}</span> : null })}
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
  ['Tài liệu TW', 'Đảng & Trung ương', '#7f1d1d'],
  ['Luật (Quốc hội)', 'Luật – Quốc hội', '#9a3412'],
  ['Nghị định (Chính phủ)', 'Nghị định – Chính phủ', '#b45309'],
  ['Văn bản Tỉnh', 'Văn bản của Tỉnh', '#03616a'],
  ['Nghị quyết HĐND tỉnh', 'Nghị quyết HĐND', '#0e7490'],
  ['Đề án thực tiễn', 'Đề án địa phương khác', '#2563eb'],
  ['Báo cáo nghiên cứu', 'Báo cáo nghiên cứu', '#7c3aed'],
  ['Kinh nghiệm quốc tế', 'Kinh nghiệm quốc tế', '#475569'],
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
      {[...TIERS.map(([k, label, c]) => [k, label, c, rows.filter((r) => r.legalScope === k)]), ['', 'Chưa phân loại', '#64748b', other]].filter((t) => t[3].length).map(([k, label, c, list]) => (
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
  const col = { 'Đã nhận số liệu': '#16a34a', 'Đang tổng hợp': '#d97706', 'Đã gửi phiếu': '#2563eb', 'Cần thu thập thêm': '#c62828' }
  const [open, setOpen] = useState({})
  return (
    <div>
      <div className="kpis">{st.map((s) => <div key={s} className="kpi" style={{ borderTop: `3px solid ${col[s]}` }}><b>{rows.filter((r) => r.status === s).length}</b><span>{s}</span></div>)}</div>
      <div className="bar" style={{ marginBottom: 16 }}>{st.map((s) => { const n = rows.filter((r) => r.status === s).length; return n ? <div key={s} title={`${s}: ${n}`} style={{ width: `${(n / rows.length) * 100}%`, background: col[s] }} /> : null })}</div>
      <div className="card2" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="pt" style={{ gridTemplateColumns: '170px 1fr 130px 90px', background: '#f3f8f8', padding: '8px 14px', border: 0, fontWeight: 700 }}><span>Nguồn cung cấp</span><span>Chỉ tiêu & nội dung chính</span><span>Trạng thái</span><span>Tài liệu</span></div>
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

/* ---------- Tổng quan Đề án (thông số lấy từ project.facts) + dòng phiên bản ---------- */
function Overview({ project, rows }) {
  const facts = project.facts || []
  const groups = [...new Set(facts.map((f) => f.group || 'Khác'))]
  return (
    <div>
      {!facts.length && <Empty2 text="Chưa nhập thông số của Đề án." />}
      {groups.map((g) => (
        <div key={g} style={{ marginBottom: 14 }}>
          <div style={{ fontWeight: 700, margin: '0 0 8px', color: '#03616a' }}>{g}</div>
          <div className="kpis" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(210px,1fr))' }}>
            {facts.filter((f) => (f.group || 'Khác') === g).map((f, i) => (
              <div key={i} className="kpi"><span>{f.label}</span><b style={{ fontSize: f.value.length > 10 ? 15 : 20 }}>{f.value}</b>{f.note && <span style={{ display: 'block', marginTop: 3 }}>{f.note}</span>}</div>
            ))}
          </div>
        </div>
      ))}
      {facts.length > 0 && <div className="muted sm">Nguồn: {project.factsSource || 'Dự thảo Đề án (Lần 1)'}. Các thông số là đề xuất của nhóm tư vấn, chưa phải quyết định phê duyệt.</div>}
      <div style={{ fontWeight: 700, margin: '18px 0 8px', color: '#03616a' }}>{rows.length} bản thảo & tài liệu hội thảo</div>
    </div>
  )
}
const DRAFT_COLOR = { 'Đề cương chi tiết': '#7c3aed', 'Dự thảo Đề án': '#03616a', 'Dự thảo Điều lệ Quỹ': '#2563eb', 'Slide & báo cáo hội thảo': '#c2410c', 'Tổng hợp góp ý & giải trình': '#059669' }
function VersionLanes({ rows, onOpen }) {
  const dated = rows.filter((r) => r.updatedAt)
  if (!dated.length) return <Empty2 text="Chưa có bản thảo nào có ngày." />
  const ts = dated.map((r) => +new Date(r.updatedAt))
  const min = Math.min(...ts), max = Math.max(...ts), span = Math.max(max - min, 86400000)
  const types = [...new Set(dated.map((r) => r.docType || 'Khác'))]
  return (
    <div className="card2" style={{ paddingRight: 60 }}>
      <div className="row sm muted" style={{ marginLeft: 170, justifyContent: 'space-between', marginBottom: 8 }}><span>{fmtDate(new Date(min).toISOString().slice(0, 10))}</span><span>{fmtDate(new Date(max).toISOString().slice(0, 10))}</span></div>
      {types.map((t) => (
        <div key={t} className="lane">
          <div className="lane-n" style={{ color: DRAFT_COLOR[t] || '#64748b' }}>{t}</div>
          {dated.filter((r) => (r.docType || 'Khác') === t).map((r) => (
            <div key={r.id} className="lane-dot" style={{ left: `${((+new Date(r.updatedAt) - min) / span) * 100}%`, '--c': DRAFT_COLOR[t] || '#64748b' }} title={`${r.docTitle} · ${fmtDate(r.updatedAt)}`} onClick={() => onOpen(r)}>
              <i /><span>{r.versionCode}</span>
            </div>
          ))}
        </div>
      ))}
      <div className="muted sm" style={{ marginTop: 10 }}>Ngày lấy theo ngày sửa file gần nhất của bản thảo. Bấm vào chấm để mở bản ghi.</div>
    </div>
  )
}

/* ---------- Nhóm tư vấn ---------- */
function Team({ rows, onOpen }) {
  const lead = rows.filter((r) => !/Trợ lý/.test(r.role || '')), asst = rows.filter((r) => /Trợ lý/.test(r.role || ''))
  const card = (r, c) => (
    <div key={r.id} className="card2" style={{ display: 'flex', gap: 12, cursor: 'pointer', borderTop: `3px solid ${c}` }} onClick={() => onOpen(r)}>
      <div style={{ width: 44, height: 44, borderRadius: '50%', background: c, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, flexShrink: 0 }}>{(r.fullName || '?').split(' ').slice(-1)[0][0]}</div>
      <div><b>{r.fullName}</b><div className="sm" style={{ color: c, fontWeight: 600 }}>{r.role}</div>{r.note && <div className="muted sm" style={{ marginTop: 3 }}>{r.note}</div>}</div>
    </div>
  )
  return (
    <div>
      <div style={{ fontWeight: 700, margin: '0 0 8px' }}>Nhóm tư vấn UEH</div>
      <div className="grid2" style={{ marginBottom: 16 }}>{lead.map((r) => card(r, '#03616a'))}</div>
      <div style={{ fontWeight: 700, margin: '0 0 8px' }}>Trợ lý khoa học</div>
      <div className="grid2">{asst.map((r) => card(r, '#c2410c'))}</div>
    </div>
  )
}

/* ---------- Góp ý của sở, ban, ngành ---------- */
const LVL = (t) => (/chờ/i.test(t) ? ['#2563eb', 'Chờ phản hồi'] : /giải trình/i.test(t) ? ['#6b7280', 'Giải trình'] : /một phần/i.test(t) ? ['#d97706', 'Tiếp thu một phần'] : /điều chỉnh/i.test(t) ? ['#0e7490', 'Tiếp thu có điều chỉnh'] : ['#16a34a', 'Tiếp thu'])
const parsePts = (s) => (s || '').split('\n').map((l) => l.split('‖').map((x) => x.trim())).filter((a) => a[0])
function Feedback({ rows, onOpen }) {
  const S = ['Có góp ý cụ thể', 'Thống nhất, không góp ý', 'Chưa có văn bản phản hồi']
  const C = { 'Có góp ý cụ thể': '#d97706', 'Thống nhất, không góp ý': '#16a34a', 'Chưa có văn bản phản hồi': '#c62828' }
  const pts = rows.flatMap((r) => parsePts(r.points).map((p) => LVL(p[1] || '')[1]))
  const lv = ['Chờ phản hồi', 'Tiếp thu', 'Tiếp thu có điều chỉnh', 'Tiếp thu một phần', 'Giải trình']
  const lc = { 'Chờ phản hồi': '#2563eb', 'Tiếp thu': '#16a34a', 'Tiếp thu có điều chỉnh': '#0e7490', 'Tiếp thu một phần': '#d97706', 'Giải trình': '#6b7280' }
  const [openId, setOpenId] = useState(null)
  return (
    <div>
      <div className="kpis">
        <div className="kpi"><b>{rows.length}</b><span>đơn vị được lấy ý kiến</span></div>
        {S.map((s) => <div key={s} className="kpi" style={{ borderTop: `3px solid ${C[s]}` }}><b>{rows.filter((r) => r.stance === s).length}</b><span>{s}</span></div>)}
        <div className="kpi"><b>{pts.length}</b><span>ý kiến chính đã tổng hợp</span></div>
      </div>
      <div className="bar" style={{ marginBottom: 6 }}>{S.map((s) => { const n = rows.filter((r) => r.stance === s).length; return n ? <div key={s} title={`${s}: ${n}`} style={{ width: `${(n / rows.length) * 100}%`, background: C[s] }} /> : null })}</div>
      <div className="row sm muted" style={{ marginBottom: 14 }}>{lv.map((l) => <span key={l}><i style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 3, background: lc[l], marginRight: 4 }} />{l}: <b>{pts.filter((x) => x === l).length}</b></span>)}</div>
      {rows.filter((r) => r.stance === S[0]).map((r) => {
        const p = parsePts(r.points)
        const isOpen = openId === r.id
        return (
          <div key={r.id} className="card2" style={{ marginBottom: 10 }}>
            <div className="row" style={{ justifyContent: 'space-between', cursor: 'pointer' }} onClick={() => setOpenId(isOpen ? null : r.id)}>
              <span><b>{r.agency}</b><div className="muted sm">{[r.docNo && `CV ${r.docNo}`, r.docDate && fmtDate(r.docDate)].filter(Boolean).join(' · ')}</div></span>
              <span className="row" style={{ gap: 4 }}>
                {lv.map((l) => { const n = p.filter((x) => LVL(x[1] || '')[1] === l).length; return n ? <span key={l} className="chip2" style={{ background: lc[l] + '22', color: lc[l] }}>{n} {l.toLowerCase()}</span> : null })}
                <FileBtns files={r.files || []} />
                <L.ChevronDown size={16} style={{ transform: isOpen ? 'rotate(180deg)' : 'none' }} />
              </span>
            </div>
            {isOpen && (
              <div style={{ marginTop: 8 }}>
                {p.map((x, i) => { const [c, l] = LVL(x[1] || ''); return (
                  <div key={i} className="pt"><span>{x[0]}</span><span className="chip2" style={{ background: c + '22', color: c }}>{l}</span><span className="muted">{x[2]}</span></div>
                ) })}
                <button className="fbtn" style={{ marginTop: 8 }} onClick={() => onOpen(r)}><L.Pencil size={12} />Mở / sửa bản ghi</button>
              </div>
            )}
          </div>
        )
      })}
      <div className="grid2" style={{ marginTop: 14 }}>
        {[S[1], S[2]].map((s) => (
          <div key={s} className="card2" style={{ borderTop: `3px solid ${C[s]}` }}>
            <b>{s} ({rows.filter((r) => r.stance === s).length})</b>
            <div className="row" style={{ gap: 5, marginTop: 8 }}>{rows.filter((r) => r.stance === s).map((r) => <span key={r.id} className="chip2" style={{ cursor: 'pointer', fontWeight: 500 }} onClick={() => onOpen(r)}>{r.agency}</span>)}</div>
            {s === S[2] && <div className="muted sm" style={{ marginTop: 8 }}>Đề nghị Sở KH&CN tiếp tục theo dõi; chưa ghi nhận các đơn vị này là đã thống nhất.</div>}
          </div>
        ))}
      </div>
    </div>
  )
}

/** Điểm vào: chọn kiểu xem theo tên. */
export default function GiaLaiView({ name, m, rows, project, items, onOpen }) {
  let body = null
  if (m.id === 'docs' && name === 'Dòng thời gian') body = <Timeline rows={rows} items={items} onOpen={onOpen} mode="docs" />
  else if (m.id === 'docs' && name === 'Theo cơ quan') body = <ByAgency rows={rows} onOpen={onOpen} />
  else if (m.id === 'gl_legal_lib') body = <LegalTiers rows={rows} onOpen={onOpen} />
  else if (m.id === 'gl_surveys') body = <DataMatrix rows={rows} onOpen={onOpen} />
  else if (m.id === 'gl_drafts' && name === 'Tổng quan Đề án') body = <Overview project={project} rows={rows} />
  else if (m.id === 'gl_drafts') body = <VersionLanes rows={rows} onOpen={onOpen} />
  else if (m.id === 'gl_meetings') body = <Meetings rows={rows} items={items} onOpen={onOpen} />
  else if (m.id === 'gl_experts') body = <Team rows={rows} onOpen={onOpen} />
  else if (m.id === 'gl_feedback') body = <Feedback rows={rows} onOpen={onOpen} />
  return <div className="gl"><style>{CSS}</style>{body}{m.id === 'gl_drafts' && name === 'Tổng quan Đề án' && <VersionLanes rows={rows} onOpen={onOpen} />}</div>
}
