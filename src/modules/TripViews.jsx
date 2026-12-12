import { titled } from './schema.js'
import { useMemo, useState } from 'react'
import * as L from 'lucide-react'
import { useStore } from '../data/store.jsx'
import { getUserProjectRole } from '../data/rbac.js'
import { useToast, Empty } from '../components/ui.jsx'
import { cx, fmtDate } from '../lib/utils.js'
import { STATUS_TONE, sameName, prefsText } from './schema.js'
import { addDays, dayDiff, tripWindow, lecturerDocs, expenseTrips } from './links.js'
import { fileUrl } from './io.js'
import { TRIP_STAGES, tripStageInfo, tripFinance, stayCheck, staleFiles, groupDelegations, nightsWithoutRoom, docStatus, DOC_COLS, ddmm, todayISO } from './tripFlow.js'
import './flow.css'

const TONE = { ok: ['#1e8a4c', '#e2f4e9'], warn: ['#b45309', '#fff4e0'], danger: ['#c62828', '#fdecec'], info: ['#03616a', '#e1f1f2'], muted: ['#5d7275', '#eef3f3'] }
const Pill = ({ v }) => { if (!v) return null; const [c, b] = TONE[STATUS_TONE[v] || 'muted']; return <span className="badge" style={{ color: c, background: b }}>{v}</span> }
const fmtDT = (s) => (s ? `${fmtDate(s.slice(0, 10))} ${s.slice(11, 16)}` : '')
const eur = (n) => '€ ' + (Math.round((+n || 0) * 100) / 100).toLocaleString('vi-VN')

/* ---------- Thẻ chuyến: gom theo đoàn, có tiến trình 6 bước, tách EUR/VND ---------- */
export function TripCards({ rows, onOpen, project, lecturers = [] }) {
  const { state, me } = useStore()
  const role = getUserProjectRole(project, me) || 'member'
  const allTrips = state.items.filter((x) => x.projectId === project.id && x.module === 'trips')
  const expenses = state.items.filter((x) => x.projectId === project.id && x.module === 'expenses')
  if (!rows.length) return <div className="card"><Empty icon="Plane" text="Chưa có chuyến công tác." /></div>

  // các đoàn nhiều GV có tiêu đề riêng; các chuyến lẻ liền nhau gom chung một lưới
  const blocks = []
  groupDelegations(rows).reverse().forEach((g) => { // đợt mới nhất lên trên
    g = { ...g, trips: [...g.trips].reverse() }
    if (g.trips.length > 1) blocks.push(g)
    else { const last = blocks[blocks.length - 1]; if (last && !last.title) last.trips.push(...g.trips); else blocks.push({ ...g, title: '' }) }
  })

  const Card = ({ r }) => {
    const info = tripStageInfo(r, role, { expenses: expenses.filter((e) => expenseTrips(e, allTrips)[0]?.id === r.id) })
    const fin = tripFinance(r)
    const warns = [...stayCheck(r).issues, ...staleFiles(r)]
    const lec = lecturers.find((x) => sameName(x.fullName, r.lecturer))
    const pref = prefsText(lec)
    return (
      <div className="card trip" onClick={() => onOpen(r)}>
        <div className="row between" style={{ alignItems: 'flex-start', gap: 8 }}>
          <div style={{ minWidth: 0 }}><b style={{ fontSize: 15 }}>{titled(r.lecturer)}</b><div className="small muted">{r.course}</div></div>
          <Pill v={r.status === 'Đã xác nhận' ? 'Đã đặt xong' : r.status} />
        </div>
        {!info.cancelled && (
          <>
            <div className="trip-stage" title={TRIP_STAGES.map((s) => s.key).join(' → ')}>{TRIP_STAGES.map((s, i) => <i key={s.key} className={i < info.index ? 'on' : i === info.index ? 'cur' : ''} />)}</div>
            {info.next && (
              <div className="trip-next">
                <L.ArrowRight size={13} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>Tiếp: <b>{info.next.key}</b> · {info.blockers.length ? <span style={{ color: 'var(--warn)' }}>còn {info.blockers.length} việc: {info.blockers[0].text.toLowerCase()}</span> : <span style={{ color: 'var(--success)' }}>đủ điều kiện – {info.whoNext} bấm</span>}</span>
              </div>
            )}
          </>
        )}
        <div className="flight">
          <L.PlaneLanding size={16} color="var(--teal-700)" />
          <div className="grow"><b>{r.outFlight || '—'}</b><div className="small muted">Khởi hành {fmtDT(r.departAt) || '—'} → đến {fmtDT(r.arriveAt) || '—'}</div></div>
        </div>
        <div className="flight">
          <L.PlaneTakeoff size={16} color="var(--orange-600)" />
          <div className="grow"><b>{r.returnFlight || '—'}</b><div className="small muted">Bay về {fmtDT(r.returnAt) || '—'}</div></div>
        </div>
        <div className="flight">
          <L.Hotel size={16} color="var(--teal-700)" />
          <div className="grow"><b>{r.hotel || '—'}</b><div className="small muted">{fmtDate(r.checkIn)} → {fmtDate(r.checkOut)} · Visa: {r.visa || '—'}</div></div>
        </div>
        {warns.map((w, i) => <div key={i} className="trip-warn"><L.TriangleAlert size={13} />{w.text}</div>)}
        {pref && <div className="pref-line" style={{ marginTop: 8 }}><L.Utensils size={14} />{pref}</div>}
        <div className="trip-tot">
          <div title="Thù lao (gross-up) + phụ cấp + TGV"><span>EUR · thù lao, phụ cấp, TGV</span><b>{eur(fin.eurTotal)}</b></div>
          <div title="Vé máy bay + khách sạn + chi phí khác"><span>VND · vé, khách sạn, khác</span><b>{fin.vndTotal.toLocaleString('vi-VN')}</b></div>
        </div>
        <div className="row between small" style={{ marginTop: 8 }}>
          <span className="row" style={{ gap: 6 }}><span className="muted">Đặt phòng:</span><Pill v={r.hotelStatus} /></span>
          <span className="row" style={{ gap: 8 }}><Pill v={r.payStatus} />{(r.files || []).length > 0 && <span className="row" style={{ gap: 4, color: 'var(--teal-700)' }}><L.Paperclip size={13} />{r.files.length}</span>}</span>
        </div>
      </div>
    )
  }

  return (
    <div>
      {blocks.map((g, i) => (
        <div key={i} className="deleg">
          {g.title && (
            <div className="deleg-head">
              <L.UsersRound size={17} color="var(--orange-600)" />
              <b>{g.title}</b>
              <span className="chip">{g.trips.length} giảng viên</span>
              <span className="small muted">{g.trips.map((t) => titled(t.lecturer)).join(' · ')}</span>
            </div>
          )}
          <div className="trip-grid">{g.trips.map((r) => <Card key={r.id} r={r} />)}</div>
        </div>
      ))}
    </div>
  )
}

/* ---------- Hồ sơ giấy tờ: giảng viên × loại giấy, tải trọn bộ .zip ---------- */
export function DocMatrix({ rows, onOpen, lecturers = [] }) {
  const toast = useToast()
  const [busy, setBusy] = useState(null)
  const today = todayISO()
  const list = rows.filter((t) => t.status !== 'Hủy').sort((a, b) => (tripWindow(a).from || '').localeCompare(tripWindow(b).from || ''))
  const data = list.map((t) => {
    const lec = lecturers.find((x) => sameName(x.fullName, t.lecturer))
    const lecFiles = lec ? lecturerDocs(lec, []) : []
    return { t, lec, lecFiles, ds: docStatus(t, lecFiles) }
  })
  const download = async (row) => {
    const files = [...(row.t.files || []), ...row.lecFiles]
    if (!files.length) return toast('Chưa có tệp nào')
    setBusy(row.t.id)
    try {
      const entries = []
      for (const f of files) {
        try { const { url } = await fileUrl(f); const buf = new Uint8Array(await (await fetch(url)).arrayBuffer()); entries.push({ name: f.name || 'tep', data: buf }) } catch { /* bỏ qua tệp lỗi */ }
      }
      const blob = makeZip(entries)
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `Ho-so_${(row.t.lecturer || 'GV').replace(/[^\p{L}\p{N}]+/gu, '_')}_${(tripWindow(row.t).from || '').slice(0, 7)}.zip`
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 4000)
      toast(`Đã đóng gói ${entries.length} tệp`)
    } finally { setBusy(null) }
  }
  if (!list.length) return <div className="card"><Empty icon="FolderOpen" text="Chưa có đoàn công tác." /></div>
  const cell = (c, st) => {
    if (st.state === 'na') return <span className="dm na" title="Không cần">—</span>
    if (st.state === 'missing') return <span className="dm miss" title="Chưa có tệp"><L.X size={13} />Thiếu</span>
    if (st.state === 'stale') return <span className="dm stale" title="Tệp tải lên trước lần đổi chuyến bay / phòng gần nhất"><L.RefreshCw size={12} />Cũ</span>
    return <span className="dm ok" title={st.files.map((f) => f.name).join('\n')}><L.Check size={13} />{st.files.length > 1 ? st.files.length : ''}</span>
  }
  return (
    <div className="card tbl-wrap">
      <table className="tbl dm-tbl">
        <thead><tr><th>Giảng viên · đợt</th>{DOC_COLS.map((c) => <th key={c.k}>{c.label}</th>)}<th /></tr></thead>
        <tbody>
          {data.map((row) => {
            const w = tripWindow(row.t)
            const soon = w.from && w.from >= today && dayDiff(today, w.from) <= 30
            const miss = DOC_COLS.filter((c) => ['missing', 'stale'].includes(row.ds[c.k].state)).length
            return (
              <tr key={row.t.id} className={cx(w.to && w.to < today && 'done-row')}>
                <td><button type="button" className="linkbtn" style={{ fontSize: 13.5, textDecoration: 'none', color: 'var(--text)' }} onClick={() => onOpen(row.t)}>{titled(row.t.lecturer)}</button><div className="small muted">{ddmm(w.from)} – {ddmm(w.to)}{soon && miss ? <span style={{ color: 'var(--danger)', fontWeight: 600 }}> · sắp tới, thiếu {miss}</span> : ''}</div></td>
                {DOC_COLS.map((c) => <td key={c.k} data-l={c.label} onClick={() => onOpen(row.t)} style={{ cursor: 'pointer' }}>{cell(c, row.ds[c.k])}</td>)}
                <td><button type="button" className="btn sm" disabled={busy === row.t.id} onClick={() => download(row)}>{busy === row.t.id ? <L.Loader2 size={13} className="fp-rot" /> : <L.FileArchive size={13} />}.zip</button></td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <div className="small muted" style={{ padding: '8px 14px' }}><b>Cũ</b> = tệp tải lên trước lần đổi chuyến bay / đặt phòng gần nhất, cần tải bản mới. Tệp lấy từ đoàn công tác (mục 06) và hồ sơ giảng viên (mục 05).</div>
    </div>
  )
}

/* ZIP không nén (store) – đủ để đóng gói PDF/ảnh, không cần thư viện ngoài */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0 } return t })()
const crc32 = (d) => { let c = 0xffffffff; for (let i = 0; i < d.length; i++) c = CRC[(c ^ d[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
function makeZip(entries) {
  const enc = new TextEncoder()
  const parts = [], central = []
  let offset = 0
  const used = new Set()
  for (const e of entries) {
    let name = e.name; let i = 1
    while (used.has(name)) name = e.name.replace(/(\.[^.]*)?$/, `_${i++}$1`)
    used.add(name)
    const nb = enc.encode(name), crc = crc32(e.data), size = e.data.length
    const h = new DataView(new ArrayBuffer(30))
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true)
    h.setUint32(14, crc, true); h.setUint32(18, size, true); h.setUint32(22, size, true); h.setUint16(26, nb.length, true)
    parts.push(new Uint8Array(h.buffer), nb, e.data)
    const c = new DataView(new ArrayBuffer(46))
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true)
    c.setUint32(16, crc, true); c.setUint32(20, size, true); c.setUint32(24, size, true); c.setUint16(28, nb.length, true); c.setUint32(42, offset, true)
    central.push(new Uint8Array(c.buffer), nb)
    offset += 30 + nb.length + size
  }
  const cSize = central.reduce((a, b) => a + b.length, 0)
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true); end.setUint32(12, cSize, true); end.setUint32(16, offset, true)
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: 'application/zip' })
}

/* ---------- Ai đang ở đâu: ngày ở Việt Nam theo chuyến bay, ngày giảng, đêm chưa có phòng ---------- */
export function WhoWhere({ rows, onOpen, sessions = [] }) {
  const today = todayISO()
  const [off, setOff] = useState(0)
  const base = new Date(); base.setDate(1); base.setMonth(base.getMonth() + off)
  const y = base.getFullYear(), mo = base.getMonth()
  const first = `${y}-${String(mo + 1).padStart(2, '0')}-01`
  const nDays = new Date(y, mo + 1, 0).getDate()
  const days = Array.from({ length: nDays }, (_, i) => addDays(first, i))
  const last = days[days.length - 1]
  const list = useMemo(() => rows.filter((t) => t.status !== 'Hủy').map((t) => {
    const s = stayCheck(t)
    const from = s.arr || tripWindow(t).from, to = (t.returnAt || '').slice(0, 10) || tripWindow(t).to
    return { t, s, from, to, noRoom: new Set(nightsWithoutRoom(t)), teach: new Set(sessions.filter((x) => sameName(x.lecturer, t.lecturer) && x.status !== 'Hủy').map((x) => x.date)) }
  }).filter((x) => x.from && x.to && x.from <= last && x.to >= first).sort((a, b) => a.from.localeCompare(b.from)), [rows, sessions, first, last])
  const here = list.filter((x) => x.from <= today && x.to >= today)
  const col = (d) => days.indexOf(d) + 1
  const dayCls = (d) => cx([0, 6].includes(new Date(d + 'T00:00:00').getDay()) && 'we', d === today && 'today')
  return (
    <div className="card ww">
      <div className="ww-head">
        <b className="ww-title"><L.MapPin size={15} />Ai đang ở đâu</b>
        <div className="ww-nav">
          <button type="button" className="iconbtn" onClick={() => setOff(off - 1)} aria-label="Tháng trước"><L.ChevronLeft size={16} /></button>
          <b>Tháng {mo + 1}/{y}</b>
          <button type="button" className="iconbtn" onClick={() => setOff(off + 1)} aria-label="Tháng sau"><L.ChevronRight size={16} /></button>
          {off !== 0 && <button type="button" className="btn sm" onClick={() => setOff(0)}>Tháng này</button>}
        </div>
        <div className="ww-now">{here.length ? <>Hôm nay ở Việt Nam: {here.map((x) => <button key={x.t.id} type="button" onClick={() => onOpen(x.t)}>{titled(x.t.lecturer)}</button>)}</> : 'Hôm nay không có giảng viên nào ở Việt Nam'}</div>
      </div>
      {list.length ? (
        <div className="ww-scroll">
          <div className="ww-body" style={{ '--n': nDays }}>
            <div className="ww-row ww-days">
              <div className="ww-name">Giảng viên</div>
              <div className="ww-track">{days.map((d, i) => <span key={d} className={cx('ww-num', dayCls(d), d < today && 'past')} style={{ gridColumn: i + 1 }}>{i + 1}</span>)}</div>
            </div>
            {list.map(({ t, s, from, to, noRoom, teach }) => {
              const a = from < first ? first : from, b = to > last ? last : to
              return (
                <button type="button" key={t.id} className="ww-row" onClick={() => onOpen(t)}>
                  <div className="ww-name"><b>{titled(t.lecturer)}</b><small>{ddmm(from)} – {ddmm(to)} · {dayDiff(from, to) + 1} ngày</small></div>
                  <div className="ww-track">
                    {days.map((d, i) => <span key={d} className={cx('ww-bg', dayCls(d))} style={{ gridColumn: i + 1 }} title={fmtDate(d)} />)}
                    <span className={cx('ww-bar', from < first && 'cutl', to > last && 'cutr', to < today && 'past')} style={{ gridColumn: `${col(a)} / ${col(b) + 1}` }} />
                    {days.filter((d) => d >= from && d <= to).map((d) => {
                      const tip = [fmtDate(d), d === s.arr && `Hạ cánh ${(t.arriveAt || '').slice(11, 16)}`, d === to && `Bay về ${(t.returnAt || '').slice(11, 16)}`, teach.has(d) && 'Có buổi giảng', noRoom.has(d) && 'Đêm này chưa có phòng'].filter(Boolean).join(' · ')
                      return (
                        <span key={'m' + d} className={cx('ww-mark', teach.has(d) && 'teach', noRoom.has(d) && 'noroom', d < today && 'past')} style={{ gridColumn: col(d) }} title={tip}>
                          {d === s.arr ? <L.PlaneLanding size={13} /> : d === to ? <L.PlaneTakeoff size={13} /> : null}
                        </span>
                      )
                    })}
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      ) : <div className="ww-none">Tháng này không có giảng viên Rennes nào ở Việt Nam.</div>}
      {list.length > 0 && (
        <div className="ww-legend">
          <span><i className="ww-key stay" />Ở Việt Nam</span><span><i className="ww-key teach" />Ngày giảng</span><span><i className="ww-key noroom" />Đêm chưa có phòng</span><span><L.PlaneLanding size={13} />Hạ cánh</span><span><L.PlaneTakeoff size={13} />Bay về</span>
        </div>
      )}
    </div>
  )
}
