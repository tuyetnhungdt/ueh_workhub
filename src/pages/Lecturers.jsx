import { useEffect, useMemo, useState, useRef } from 'react'
import * as L from 'lucide-react'
import { useStore, visibleProjects, projectRole } from '../data/store.jsx'
import { useUI } from '../App.jsx'
import { useToast, Empty, Modal } from '../components/ui.jsx'
import { MODULE, tripCalc, prefsText, sameName } from '../modules/schema.js'
import { ItemForm, FilePreview, Pill, money, newItem } from '../modules/Workspace.jsx'
import { openFile, isPdf, isImage, uploadFile, removeFile, fmtSize, docSource, isOffice } from '../modules/io.js'
import { lecturerDocs, docKind } from '../modules/links.js'
import { DOC_COLS, docStatus, PAY_ROW } from '../modules/tripFlow.js'
import { cx, fmtDate, initials, normalize, toISODate, todayStr, daysUntil } from '../lib/utils.js'

const M = MODULE.lecturers
const COLORS = ['#0b7480', '#d4712f', '#7c3aed', '#2563eb', '#16a34a', '#db2777', '#ca8a04', '#64748b']
const PROBLEM = ['Hủy', 'Dời lịch']
const fmtDT = (s) => (s ? `${fmtDate(s.slice(0, 10))} ${s.slice(11, 16)}` : '—')
const eur = (n) => '€ ' + (+n || 0).toLocaleString('vi-VN', { maximumFractionDigits: 2 })
const hoursOf = (s) => { if (!s.start || !s.end) return 0; const [a, b] = s.start.split(':').map(Number); const [c, d] = s.end.split(':').map(Number); return (c * 60 + d - a * 60 - b) / 60 }

function formatLecturerNameWithTitle(l) {
  if (!l) return ''
  const name = (l.fullName || '').trim()
  if (/^(Prof\.|Dr\.|TS\.|ThS\.|PGS\.|GS\.)/i.test(name)) {
    return name
  }
  const title = (l.academicTitle || l.degree || '').trim()
  if (title.includes('GS') || title.includes('Giáo sư')) return `GS. ${name}`
  if (title.includes('PGS') || title.includes('Phó Giáo sư')) return `PGS. ${name}`
  if (title.includes('Tiến sĩ') || title.includes('TS')) return `TS. ${name}`
  if (title.includes('Thạc sĩ') || title.includes('ThS')) return `ThS. ${name}`
  return name
}

/* Bộ lọc & chọn giảng viên trực tiếp tại tiêu đề tên giảng viên */
function LecturerHeaderPicker({ curLec, lecs, onSelect }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [side, setSide] = useState('') // '' | 'Rennes' | 'UEH'
  const containerRef = useRef(null)
  const inputRef = useRef(null)

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutsideClick)
    return () => document.removeEventListener('mousedown', handleOutsideClick)
  }, [])

  useEffect(() => {
    if (open && inputRef.current) {
      inputRef.current.focus()
    }
  }, [open])

  const filtered = useMemo(() => {
    return (lecs || []).filter((l) => {
      if (side && l.side !== side) return false
      if (q.trim() && !normalize(`${l.fullName} ${l.courses || ''} ${l.academicTitle || ''} ${l.email || ''}`).includes(normalize(q))) return false
      return true
    })
  }, [lecs, side, q])

  return (
    <div ref={containerRef} style={{ position: 'relative', display: 'inline-block' }}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 7,
          background: open ? '#eef3f3' : 'transparent',
          border: '1.5px solid',
          borderColor: open ? 'var(--teal-600, #0b7480)' : 'transparent',
          borderRadius: 8,
          padding: '2px 8px 2px 4px',
          cursor: 'pointer',
          transition: 'all 0.15s ease',
          margin: 0,
        }}
        onMouseEnter={(e) => {
          if (!open) {
            e.currentTarget.style.background = '#f7fafa'
            e.currentTarget.style.borderColor = '#c3cfd0'
          }
        }}
        onMouseLeave={(e) => {
          if (!open) {
            e.currentTarget.style.background = 'transparent'
            e.currentTarget.style.borderColor = 'transparent'
          }
        }}
        title="Bấm để tìm kiếm hoặc đổi hồ sơ giảng viên khác (66 GV)"
      >
        <h2 style={{ fontSize: 20, margin: 0, color: '#10282b', fontWeight: 700, letterSpacing: '-0.01em' }}>
          {curLec?.fullName || 'Chọn giảng viên'}
        </h2>
        <L.ChevronDown
          size={18}
          style={{
            color: '#5d7275',
            transform: open ? 'rotate(180deg)' : 'none',
            transition: 'transform 0.15s ease',
          }}
        />
      </button>

      {open && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: 0,
            width: 380,
            maxWidth: '92vw',
            background: '#ffffff',
            borderRadius: 12,
            border: '1px solid #c3cfd0',
            boxShadow: '0 12px 28px rgba(0,0,0,0.12), 0 4px 10px rgba(0,0,0,0.06)',
            zIndex: 1000,
            padding: 10,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          {/* Ô tìm kiếm */}
          <div className="search sm" style={{ width: '100%', margin: 0 }}>
            <L.Search size={14} style={{ color: '#5d7275' }} />
            <input
              ref={inputRef}
              className="input"
              placeholder="Gõ để tìm tên GV, học phần, email..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
              style={{ width: '100%', fontSize: 13 }}
            />
            {q && (
              <button
                type="button"
                className="iconbtn sm"
                onClick={() => setQ('')}
                style={{ padding: 2 }}
              >
                <L.X size={12} />
              </button>
            )}
          </div>

          {/* Tab chọn trường */}
          <div className="row" style={{ gap: 4, paddingBottom: 6, borderBottom: '1px solid #eef3f3' }}>
            {[
              ['', `Tất cả (${lecs.length})`],
              ['Rennes', `ĐH Rennes (${lecs.filter((x) => x.side === 'Rennes').length})`],
              ['UEH', `UEH (${lecs.filter((x) => x.side === 'UEH').length})`],
            ].map(([k, label]) => (
              <button
                key={k}
                type="button"
                className={cx('btn xs', side === k ? 'primary' : 'ghost')}
                onClick={() => setSide(k)}
                style={{ fontSize: 11, padding: '2px 8px', height: 22 }}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Danh sách cuộn */}
          <div
            style={{
              maxHeight: 280,
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: 2,
            }}
          >
            {filtered.map((lec) => {
              const isSelected = lec.id === curLec?.id
              return (
                <div
                  key={lec.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    onSelect(lec.id)
                    setOpen(false)
                    setQ('')
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '7px 8px',
                    borderRadius: 7,
                    cursor: 'pointer',
                    background: isSelected ? 'var(--teal-50, #f1f8f8)' : 'transparent',
                    border: isSelected ? '1px solid var(--teal-200, #b9dde0)' : '1px solid transparent',
                  }}
                  onMouseEnter={(e) => {
                    if (!isSelected) e.currentTarget.style.background = '#f7fafa'
                  }}
                  onMouseLeave={(e) => {
                    if (!isSelected) e.currentTarget.style.background = 'transparent'
                  }}
                >
                  <span
                    className="lec-av sm"
                    style={{
                      width: 28,
                      height: 28,
                      fontSize: 11,
                      flexShrink: 0,
                      background: lec.side === 'Rennes' ? '#d4712f' : '#03616a',
                      color: '#fff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: 6,
                      fontWeight: 700,
                    }}
                  >
                    {initials(lec.fullName.replace(/^(Prof\.|Dr\.|TS\.|ThS\.|PGS\.|GS\.)\s*/, ''))}
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="row between" style={{ gap: 4, alignItems: 'center' }}>
                      <b style={{ fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {lec.fullName}
                      </b>
                      <span
                        className="badge"
                        style={{
                          fontSize: 9,
                          padding: '1px 5px',
                          background: lec.side === 'Rennes' ? 'rgba(212, 113, 47, 0.12)' : 'var(--teal-100)',
                          color: lec.side === 'Rennes' ? '#b45309' : 'var(--teal-800)',
                          flexShrink: 0,
                        }}
                      >
                        {lec.side === 'Rennes' ? 'UR' : 'UEH'}
                      </span>
                    </div>
                    <div style={{ fontSize: 11, color: '#5d7275', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {lec.courses || lec.specialization || '—'}
                    </div>
                  </div>
                  {isSelected && <L.Check size={14} style={{ color: 'var(--teal-700)', flexShrink: 0 }} />}
                </div>
              )
            })}
            {!filtered.length && (
              <div style={{ padding: '24px 8px', textAlign: 'center', color: '#5d7275', fontSize: 12 }}>
                Không tìm thấy giảng viên nào phù hợp.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default function Lecturers({ projectId, embedded = false, initialLecturerId, onOpenDocStudio, onOpenFlightWorkflow }) {
  const { state, me, saveItem, deleteItems } = useStore()
  const { go } = useUI()
  const toast = useToast()
  const projects = visibleProjects(state, me).filter((p) => !projectId || p.id === projectId)
  const proj = projectId && projects[0]
  const pids = new Set(projects.map((p) => p.id))
  const items = state.items.filter((x) => pids.has(x.projectId))
  const lecs = items.filter((x) => x.module === 'lecturers').sort((a, b) => (a.fullName || '').localeCompare(b.fullName || ''))
  const [side, setSide] = useState('')
  const [q, setQ] = useState('')
  const [cur, setCur] = useState(() => initialLecturerId || new URLSearchParams(window.location.hash.split('?')[1] || '').get('lec') || lecs.find((l) => l.side === 'Rennes')?.id || lecs[0]?.id)
  const [tab, setTab] = useState('profile')
  const [edit, setEdit] = useState(null)
  const [hidden, setHidden] = useState([])
  const [focusedLecId, setFocusedLecId] = useState(null)
  const [view, setView] = useState('profile') // 'profile' | 'schedule'
  const [listOpen, setListOpen] = useState(true) // Thu gọn / mở rộng danh sách

  // Đồng bộ khi đổi giảng viên từ bên ngoài (ví dụ từ Bảng danh sách)
  useEffect(() => {
    if (initialLecturerId) {
      setCur(initialLecturerId)
    }
  }, [initialLecturerId])
  const colorOf = (id) => COLORS[Math.max(0, lecs.findIndex((x) => x.id === id)) % COLORS.length]
  const list = lecs.filter((l) => (!side || l.side === side) && (!q || normalize(`${l.fullName} ${l.courses} ${l.email}`).includes(normalize(q))))
  const l = lecs.find((x) => x.id === cur) || lecs[0]
  const curIndex = lecs.findIndex((x) => x.id === l?.id)
  const prevLec = curIndex > 0 ? lecs[curIndex - 1] : null
  const nextLec = curIndex >= 0 && curIndex < lecs.length - 1 ? lecs[curIndex + 1] : null
  const project = l && state.projects.find((p) => p.id === l.projectId)
  const isMgr = project && projectRole(project, me) === 'manager'
  const users = (project?.members || []).map((m) => state.users.find((u) => u.id === m.userId)).filter(Boolean)
  const sessionsOf = (x) => (!x ? [] : items.filter((s) => s.module === 'sessions' && sameName(s.lecturer, x.fullName)))
  const tripsOf = (x) => (!x ? [] : items.filter((t) => t.module === 'trips' && sameName(t.lecturer, x.fullName)))
  const canAdd = projects.some((p) => projectRole(p, me) === 'manager')

  const save = (d) => { saveItem(d.projectId || project?.id || projects[0].id, 'lecturers', d, `hồ sơ giảng viên “${d.fullName}”`); toast('Đã lưu hồ sơ'); setEdit(null) }

  return (
    <>
      {!embedded && (
        <div className="row between wrap" style={{ marginBottom: 14, gap: 10 }}>
          <div><h2 style={{ fontSize: 20 }}>Hồ sơ giảng viên{proj ? ' – ' + proj.name : ''}</h2><div className="muted small">Danh sách giảng viên Đại học Rennes & UEH tham gia chương trình – hồ sơ, học phần, lịch giảng, syllabus, chuyến công tác.</div></div>
          {canAdd && <button className="btn primary" onClick={() => setEdit({ ...newItem(M), side: 'Rennes', projectId: projects.find((p) => projectRole(p, me) === 'manager').id })}><L.UserPlus size={16} />Thêm giảng viên</button>}
        </div>
      )}
      {!lecs.length ? <div className="card"><Empty icon="Presentation" text="Chưa có giảng viên nào." /></div> : (
        <div className="lec-layout" style={{ width: '100%', display: 'block' }}>
          {/* ---- Chi tiết hồ sơ giảng viên (Đã tích hợp bộ lọc vào tiêu đề) ---- */}
          {l && (
            <section className="lec-main" style={{ width: '100%' }}>
              <div className="card lec-head">
                <span className="lec-av lg" style={{ background: l.side === 'Rennes' ? '#d4712f' : '#03616a' }}>{initials(l.fullName.replace(/^(Prof\.|Dr\.|TS\.|ThS\.|PGS\.|GS\.)\s*/, ''))}</span>
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="row wrap" style={{ gap: 8, alignItems: 'center' }}>
                    {/* Bộ lọc tích hợp trực tiếp vào tiêu đề tên giảng viên */}
                    <LecturerHeaderPicker curLec={l} lecs={lecs} onSelect={(id) => setCur(id)} />
                    <span className="chip">{l.side === 'Rennes' ? 'Université de Rennes' : 'UEH'}</span>
                  </div>
                  <div className="small muted" style={{ marginTop: 4 }}>{[l.academicTitle, l.specialization].filter(Boolean).join(' · ')}</div>
                  <div className="row wrap small" style={{ gap: 14, marginTop: 6 }}>
                    {l.email && <a href={'mailto:' + l.email}><L.Mail size={13} style={{ verticalAlign: -2 }} /> {l.email}</a>}
                    {l.phone && <a href={'tel:' + l.phone.replace(/\s/g, '')}><L.Phone size={13} style={{ verticalAlign: -2 }} /> {l.phone}</a>}
                  </div>
                  {prefsText(l) && <div className="pref-line"><L.Utensils size={14} />{prefsText(l)}</div>}
                </div>

                <div className="row wrap" style={{ gap: 8, alignSelf: 'flex-start', alignItems: 'center' }}>
                  {/* Điều hướng giảng viên trước / sau */}
                  <div className="row" style={{ gap: 2, alignItems: 'center', background: '#f7fafa', border: '1px solid #e3eaeb', borderRadius: 8, padding: '2px 4px' }}>
                    <button
                      type="button"
                      className="iconbtn sm"
                      disabled={!prevLec}
                      onClick={() => prevLec && setCur(prevLec.id)}
                      title={prevLec ? `Trước: ${prevLec.fullName}` : 'Đã ở đầu danh sách'}
                      style={{ opacity: prevLec ? 1 : 0.35 }}
                    >
                      <L.ChevronLeft size={16} />
                    </button>
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: '#5d7275', minWidth: 54, textAlign: 'center' }}>
                      {curIndex >= 0 ? `${curIndex + 1} / ${lecs.length}` : '—'}
                    </span>
                    <button
                      type="button"
                      className="iconbtn sm"
                      disabled={!nextLec}
                      onClick={() => nextLec && setCur(nextLec.id)}
                      title={nextLec ? `Tiếp theo: ${nextLec.fullName}` : 'Đã ở cuối danh sách'}
                      style={{ opacity: nextLec ? 1 : 0.35 }}
                    >
                      <L.ChevronRight size={16} />
                    </button>
                  </div>

                  {onOpenDocStudio && (
                    <button
                      className="btn sm accent"
                      onClick={() => onOpenDocStudio({ template: 'contractInfo', item: l })}
                      style={{ background: '#fef6ef', color: '#b85a1d', borderColor: '#f2c9a8', fontWeight: 600 }}
                      title="Xuất hợp đồng hoặc thông tin thù lao giảng viên"
                    >
                      <L.FileSignature size={15} /> Mẫu biểu & HĐ
                    </button>
                  )}
                  <button className="btn sm" onClick={() => setEdit(l)}><L.Pencil size={14} />Sửa hồ sơ</button>
                </div>
              </div>

              {(() => {
                const currentTab = (tab === 'trips' && l.side === 'UEH') ? 'profile' : tab
                const tabsList = [
                  ['profile', 'Hồ sơ', 'IdCard'],
                  ['courses', 'Lịch dạy', 'CalendarCheck'],
                  ...(l.side !== 'UEH' ? [['trips', 'Chuyến công tác', 'Plane']] : []),
                ]
                return (
                  <>
                    <div className="tabs" style={{ marginTop: 12 }}>
                      {tabsList.map(([k, t, ic]) => {
                        const C = L[ic]
                        const n = k === 'trips' ? tripsOf(l).length : null
                        return (
                          <button key={k} className={cx('tab', currentTab === k && 'active')} onClick={() => setTab(k)}>
                            <C size={15} />{t}{n ? <span className="n">{n}</span> : null}
                          </button>
                        )
                      })}
                    </div>

                    {currentTab === 'profile' && <Profile l={l} onEdit={() => setEdit(l)} onSave={save} projectId={l.projectId || project?.id} />}
                    {currentTab === 'courses' && <Courses l={l} sessions={sessionsOf(l)} onSave={save} projectId={l.projectId || project?.id} />}
                    {currentTab === 'trips' && l.side !== 'UEH' && <Trips l={l} trips={tripsOf(l)} onOpenFlightWorkflow={onOpenFlightWorkflow} goWork={(t) => go(`/projects/${t.projectId}/work/trips`)} />}
                  </>
                )
              })()}
            </section>
          )}
        </div>
      )}
      {edit && (
        <ItemForm project={state.projects.find((p) => p.id === (edit.projectId || project?.id)) || projects[0]} m={M} item={edit} users={users} isMgr={isMgr}
          allItems={items} onClose={() => setEdit(null)} onSave={save}
          onDelete={() => { deleteItems(edit.projectId, [edit.id], `xóa hồ sơ giảng viên “${edit.fullName}”`); setEdit(null) }} />
      )}
    </>
  )
}

/* ---------- Hồ sơ ---------- */
function Profile({ l, onEdit, onSave, projectId }) {
  const toast = useToast()
  const { state: st } = useStore()
  const files = [...(l.files || [])]
  const allDocs = useMemo(() => lecturerDocs(l, st.items), [l, st.items])
  const passportFile = allDocs.find((f) => f.kind === 'passport')
  const [uploading, setUploading] = useState(false)
  const Row = ({ k, v, stacked = false }) => {
    const isLong = stacked || (typeof v === 'string' && (v.length > 25 || v.includes('\n')))
    return (
      <div
        className={cx('kv-row', isLong && 'long')}
        style={{
          display: isLong ? 'flex' : 'grid',
          gridTemplateColumns: isLong ? undefined : '105px minmax(0, 1fr)',
          flexDirection: isLong ? 'column' : undefined,
          gap: isLong ? 3 : 10,
          padding: '7px 0',
          borderBottom: '1px dashed #eef3f3',
          alignItems: isLong ? 'flex-start' : 'baseline',
        }}
      >
        <span style={{ color: '#5d7275', fontSize: 12, fontWeight: 500, flexShrink: 0 }}>{k}</span>
        <b style={{ color: '#10282b', fontWeight: 600, wordBreak: 'break-word', lineHeight: 1.45, fontSize: 12.5 }}>
          {v || <span className="faint">—</span>}
        </b>
      </div>
    )
  }
  const ck = l.docs || []

  const handleUploadFiles = async (fileList) => {
    if (!fileList || !fileList.length) return
    setUploading(true)
    try {
      const up = []
      for (const file of fileList) {
        up.push(await uploadFile(projectId || l.projectId || 'p1', file))
      }
      const updatedFiles = [...files, ...up]
      onSave({ ...l, files: updatedFiles })
      toast(`Đã tải lên ${up.length} tài liệu thành công`)
    } catch (err) {
      toast(err.message || 'Lỗi khi tải file')
    } finally {
      setUploading(false)
    }
  }

  const handleRemoveFile = (idx) => {
    if (!confirm('Xác nhận gỡ bỏ tài liệu này?')) return
    const updatedFiles = files.filter((_, i) => i !== idx)
    onSave({ ...l, files: updatedFiles })
    toast('Đã gỡ tài liệu')
  }

  return (
    <div className="lec-profile">
      <div className="lec-profile-left">
        <div className="card card-pad">
          <h4 className="lec-h"><L.User size={16} />Thông tin cá nhân</h4>
          <Row k="Ngày sinh" v={l.dob && fmtDate(l.dob)} />
          <Row k="Học hàm/học vị" v={l.academicTitle} stacked={Boolean(l.academicTitle && l.academicTitle.length > 20)} />
          <Row k="Chuyên môn" v={l.specialization} stacked={Boolean(l.specialization && l.specialization.length > 20)} />
          <Row k="Địa chỉ" v={l.address} stacked={Boolean(l.address && l.address.length > 20)} />
          <Row k="Hộ chiếu" v={[l.passport, l.passportIssued].filter(Boolean).join(' · ') || (passportFile ? 'Có bản scan – xem ở Giấy tờ →' : '')} />
        </div>
        <div className="card card-pad">
          <h4 className="lec-h"><L.FileSignature size={16} />Hợp đồng & thanh toán</h4>
          <Row k="Số HĐ" v={l.contractNo} />
          <Row k="Thời hạn" v={l.contractFrom && `${fmtDate(l.contractFrom)} → ${fmtDate(l.contractTo)}`} />
          <Row k="Trạng thái" v={<Pill v={l.contractStatus} />} />
          <Row k="Thù lao/giờ" v={l.rateEur ? eur(l.rateEur) : ''} />
          <Row k="Tài khoản" v={l.bankAccount} />
          <Row k="Ngân hàng" v={l.bankName} />
          <Row k="MST TNCN" v={l.taxCode || (l.side === 'Rennes' ? 'Chưa có MST tại Việt Nam' : '')} stacked={l.side === 'Rennes'} />
        </div>
      </div>
      <DocsCarousel l={l} docs={allDocs} onEdit={onEdit} uploading={uploading} onUpload={handleUploadFiles} onRemove={handleRemoveFile} />
    </div>
  )
}

/* ---------- Giấy tờ của GV: trang đầu = checklist, mũi tên → lướt xem từng giấy tờ (hiển thị full) ----------
   Nguồn: file trong hồ sơ GV + file của mọi đoàn công tác của GV (hộ chiếu, HĐ, bảng kê…) – lưu 1 nơi, hiện cả 2 nơi */
/* Bảng giấy tờ: mỗi hàng 1 loại giấy, mỗi cột 1 đợt công tác của GV (đợt mới nhất bên trái) */
const nzName = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()
const lecFilesShown = (slides) => slides.map((s, i) => ({ s, i })).filter(({ s }) => !s.missing && s.file?.source === 'Hồ sơ giảng viên')
function DocGrid({ l, onPick }) {
  const { state } = useStore()
  const mine = (state.items || []).filter((x) => x.module === 'trips' && x.status !== 'Hủy' && sameName(x.lecturer, l.fullName))
  const same = mine.filter((x) => x.projectId === l.projectId)
  const trips = (same.length ? same : mine)
    .sort((a, b) => (b.teachFrom || '').localeCompare(a.teachFrom || ''))
  if (!trips.length) return <div className="faint small" style={{ margin: '4px 0 8px' }}>Chưa có đợt công tác nào.</div>
  const lecFiles = l.files || []
  const st = trips.map((t) => {
    const ds = docStatus(t, lecFiles)
    const pay = (t.files || []).filter((f) => PAY_ROW.re.test(nzName(f.name)))
    return { ...ds, pay: { state: pay.length ? 'ok' : 'missing', files: pay } }
  })
  const ddmm = (d) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : '')
  const cell = (c) => {
    if (c.state === 'na') return <span className="faint" title="Không cần">—</span>
    if (c.state === 'missing') return <span title="Chưa có tệp" style={{ color: '#c62828', display: 'inline-flex' }}><L.X size={16} /></span>
    const stale = c.state === 'stale'
    return (
      <button type="button" className="linkbtn" onClick={() => onPick(c.files[0])} title={(stale ? 'Tệp cũ, cần tải bản mới\n' : '') + c.files.map((f) => f.name).join('\n')}
        style={{ display: 'inline-flex', alignItems: 'center', gap: 2, color: stale ? '#b45309' : 'var(--success)', textDecoration: 'none', fontWeight: 600 }}>
        {stale ? <L.RefreshCw size={14} /> : <L.Check size={16} />}{c.files.length > 1 ? c.files.length : ''}
      </button>
    )
  }
  return (
    <div style={{ overflowX: 'auto', marginBottom: 8 }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
        <thead>
          <tr>
            <th style={{ textAlign: 'left', padding: '6px 8px', fontWeight: 500, color: 'var(--muted)', borderBottom: '1px solid var(--border)' }}>Giấy tờ</th>
            {trips.map((t) => (
              <th key={t.id} style={{ padding: '6px 8px', fontWeight: 500, color: 'var(--muted)', borderBottom: '1px solid var(--border)', textAlign: 'center', whiteSpace: 'nowrap' }} title={t.course}>
                Đợt {ddmm(t.teachFrom)}{t.teachTo ? `–${ddmm(t.teachTo)}` : ''}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...DOC_COLS, PAY_ROW].map((r) => (
            <tr key={r.k}>
              <td style={{ padding: '7px 8px', borderBottom: '1px solid var(--border)' }}>{r.label}</td>
              {st.map((ds, i) => <td key={i} style={{ padding: '7px 8px', borderBottom: '1px solid var(--border)', textAlign: 'center' }}>{cell(ds[r.k])}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function DocsCarousel({ l, docs, onEdit, uploading, onUpload, onRemove }) {
  const toast = useToast()
  const [idx, setIdx] = useState(0)
  const [src, setSrc] = useState({})
  const ck = l.docs || []
  const slides = useMemo(() => {
    const used = new Set()
    const out = ck.map((c) => {
      const kind = docKind(c.text)
      const file = kind && docs.find((f) => !used.has(f.name) && f.kind === kind)
      if (file) used.add(file.name)
      return { title: c.text, done: c.done, file: file || { name: '', missing: true }, missing: !file }
    })
    docs.filter((f) => !used.has(f.name)).forEach((f) => out.push({ title: f.name.replace(/\.[a-z0-9]+$/i, ''), file: f, extra: true }))
    return out
  }, [ck, docs, l.fullName])
  useEffect(() => { setIdx(0) }, [l.id])
  useEffect(() => {
    let alive = true
    Promise.all(slides.map((s) => docSource(s.file))).then((r) => alive && setSrc(Object.fromEntries(r.map((v, i) => [i, v]))))
    return () => { alive = false }
  }, [slides])
  const n = slides.length
  const go = (d) => setIdx((i) => Math.max(0, Math.min(n, i + d)))
  const cur = idx > 0 ? slides[idx - 1] : null
  const fileIdx = cur && !cur.missing ? (l.files || []).findIndex((f) => f.name === cur.file.name) : -1
  const tag = (i) => (src[i] === 'real' ? <span className="doc-src real">Bản chính thức</span> : src[i] === 'upload' ? <span className="doc-src real">Đã tải lên</span> : <span className="doc-src sample">Chưa tải file lên</span>)
  return (
    <div className="card card-pad lec-docs" tabIndex={-1} onKeyDown={(e) => { if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1) }}>
      <div className="row between" style={{ gap: 8, marginBottom: 8 }}>
        <h4 className="lec-h" style={{ margin: 0 }}><L.ListChecks size={16} />Giấy tờ cần có</h4>
        <div className="row" style={{ gap: 4 }}>
          <span className="small muted" style={{ marginRight: 4 }}>{idx === 0 ? 'Tổng quan' : `${idx}/${n}`}</span>
          <button type="button" className="iconbtn doc-nav" disabled={idx === 0} onClick={() => go(-1)} aria-label="Giấy tờ trước"><L.ChevronLeft size={18} /></button>
          <button type="button" className="iconbtn doc-nav" disabled={idx >= n} onClick={() => go(1)} aria-label="Giấy tờ tiếp theo"><L.ChevronRight size={18} /></button>
        </div>
      </div>
      {idx === 0 ? (
        <>
          <DocGrid l={l} onPick={(f) => { const k = slides.findIndex((x) => x.file?.name === f.name); if (k >= 0) setIdx(k + 1) }} />
          {lecFilesShown(slides).length > 0 && (
            <div className="small muted" style={{ marginBottom: 4 }}>
              Hồ sơ chung: {lecFilesShown(slides).map(({ s: x, i: k }) => <button key={k} type="button" className="linkbtn" style={{ marginRight: 8 }} onClick={() => setIdx(k + 1)}>{x.title}</button>)}
            </div>
          )}
          <div className="row wrap" style={{ gap: 8, marginTop: 10 }}>
            <button className="btn sm" onClick={onEdit}><L.Pencil size={13} />Cập nhật</button>
            <label className={cx('btn sm primary', uploading && 'busy')} style={{ cursor: 'pointer' }}>
              <L.Upload size={14} />{uploading ? 'Đang tải lên…' : 'Tải giấy tờ lên'}
              <input type="file" multiple hidden disabled={uploading} onChange={(e) => { onUpload(Array.from(e.target.files)); e.target.value = '' }} />
            </label>
            {n > 0 && <button className="btn sm ghost" onClick={() => setIdx(1)}>Xem lần lượt<L.ArrowRight size={13} /></button>}
          </div>
        </>
      ) : (
        <div className="doc-slide">
          <div className="row between wrap" style={{ gap: 8, marginBottom: 8 }}>
            <div style={{ minWidth: 0 }}>
              <b>{cur.title}</b>
              <div className="small muted ellipsis">{cur.missing ? 'Chưa tải file lên' : cur.file.name}{cur.file.source ? ` · ${cur.file.source}` : ''}</div>
            </div>
            <div className="row" style={{ gap: 6 }}>
              {tag(idx - 1)}
              {!cur.missing && <button type="button" className="btn sm ghost" onClick={() => openFile(cur.file).catch((e) => toast(e.message))}><L.ExternalLink size={13} />Mở tab mới</button>}
              {fileIdx >= 0 && <button type="button" className="iconbtn" title="Gỡ file" onClick={() => { onRemove(fileIdx); setIdx(0) }}><L.Trash2 size={14} /></button>}
            </div>
          </div>
          
          {cur.missing ? (
              <div className="preview-box msg" style={{ height: 180, flexDirection: 'column', gap: 10 }}>
                <L.FileX size={28} color="var(--muted)" />
                <div>Chưa tải file lên</div>
                <label className={cx('btn sm primary', uploading && 'busy')} style={{ cursor: 'pointer' }}>
                  <L.Upload size={14} />{uploading ? 'Đang tải lên…' : 'Tải file lên'}
                  <input type="file" multiple hidden disabled={uploading} onChange={(e) => { onUpload(Array.from(e.target.files)); e.target.value = '' }} />
                </label>
              </div>
            )
            : isPdf(cur.file) || isImage(cur.file) ? <FilePreview key={cur.file.name} file={cur.file} height={620} />
            : (
              <div className="preview-box msg" style={{ height: 220, flexDirection: 'column', gap: 10 }}>
                <L.FileText size={30} color="var(--teal-700)" />
                <div>{isOffice(cur.file) ? 'File Word/Excel – trình duyệt không xem trực tiếp được.' : 'Định dạng không xem trước được.'}</div>
                <button type="button" className="btn sm primary" onClick={() => openFile(cur.file).catch((e) => toast(e.message))}><L.Download size={14} />Mở / tải về</button>
              </div>
            )}
          <div className="doc-dots">
            <button type="button" className={cx('dot', idx === 0 && 'on')} onClick={() => setIdx(0)} title="Tổng quan" />
            {slides.map((s, i) => <button type="button" key={i} className={cx('dot', idx === i + 1 && 'on', s.missing && 'miss')} onClick={() => setIdx(i + 1)} title={s.title} />)}
          </div>
        </div>
      )}
    </div>
  )
}

/* ---------- Kế hoạch giảng dạy ---------- */
const COURSE_CODE_MAP = {
  'Tiền tệ, Ngân hàng và Thị trường tài chính': 'RN-MBF301',
  'Kinh tế vĩ mô': 'RN-MAC302',
  'Tài chính quốc tế': 'RN-INT401',
  'Sản phẩm phái sinh': 'RN-DER501',
  'Kinh tế lượng chuỗi thời gian': 'RN-ETS502',
  'Kinh tế lượng tài chính và Mô hình hóa tài chính': 'RN-FE601',
  'Kinh tế lượng dữ liệu bảng': 'RN-EPD602',
  'Thực tập và tốt nghiệp': 'RN-GRA701',
  'Marketing quốc tế': 'UEH-MKT201',
  'Quản trị tài chính': 'UEH-FIN202',
  'Kế toán tài chính': 'UEH-ACC203',
  'Thị trường vốn': 'UEH-CAP301',
}

function getCourseCode(courseName, explicitCode) {
  if (explicitCode) return explicitCode
  if (!courseName) return 'HP-01'
  if (COURSE_CODE_MAP[courseName]) return COURSE_CODE_MAP[courseName]
  const clean = courseName.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
  const words = clean.split(/\s+/).filter(Boolean)
  const prefix = words.slice(0, 3).map((w) => w[0].toUpperCase()).join('')
  return `HP-${prefix || 'GEN'}301`
}

const DOW_NAMES = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7']
const DOW_ORDER = { 'Thứ 2': 1, 'Thứ 3': 2, 'Thứ 4': 3, 'Thứ 5': 4, 'Thứ 6': 5, 'Thứ 7': 6, 'Chủ nhật': 7 }

function getSessionCohort(s) {
  const g = s.teachingGroup || s.className || ''
  if (g.includes('52')) return 'K52'
  return 'K50–K51'
}

function Courses({ l, sessions, onSave, projectId }) {
  const toast = useToast()
  const [uploading, setUploading] = useState(false)
  const [viewingPdfModal, setViewingPdfModal] = useState(null)
  const [calCohort, setCalCohort] = useState('all') // 'all' | 'K50–K51' | 'K52'
  const [calMonthOff, setCalMonthOff] = useState(0)

  // Chuẩn hóa tên khóa: chỉ K50–K51 và K52
  const cohortDisplay = (l.cohorts || 'K50–K51, K52')
    .replace(/\bK50,\s*K51,\s*K52\b/g, 'K50–K51, K52')
    .replace(/\bK50,\s*K51\b/g, 'K50–K51')

  const normStr = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').trim()

  // Gom các buổi học theo học phần
  const sessionGroups = Object.values(sessions.reduce((a, s) => {
    const k = (s.course || '').trim()
    if (!k) return a
    ;(a[k] ||= { course: k, cls: s.className || cohortDisplay, list: [] }).list.push(s)
    return a
  }, {}))

  // Danh sách học phần khai báo trong l.courses
  const declaredCourses = useMemo(() => {
    return (l.courses || '')
      .split(/[,;·\n]/)
      .map((s) => s.trim())
      .filter(Boolean)
  }, [l.courses])

  const syl = l.syllabi || []

  // Đảm bảo số dòng học phần trong bảng tương ứng đầy đủ các môn (1 học phần = 1 dòng = 1 syllabus)
  const allTableRows = useMemo(() => {
    const list = []
    const seen = new Set()

    // 1. Ưu tiên các học phần được khai báo trong l.courses
    declaredCourses.forEach((dc) => {
      const key = normStr(dc)
      if (seen.has(key)) return
      seen.add(key)
      const matchingGroup = sessionGroups.find((g) => normStr(g.course) === key)
      list.push({
        course: dc,
        cls: matchingGroup?.cls || cohortDisplay,
        list: matchingGroup?.list || [],
      })
    })

    // 2. Bổ sung các học phần từ sessionGroups nếu chưa có
    sessionGroups.forEach((g) => {
      const key = normStr(g.course)
      if (seen.has(key)) return
      seen.add(key)
      list.push(g)
    })

    // 3. Bổ sung các học phần từ danh sách syllabus nếu có file nhưng chưa nằm trong danh sách
    syl.forEach((f) => {
      if (!f.course) return
      const key = normStr(f.course)
      if (seen.has(key)) return
      seen.add(key)
      list.push({
        course: f.course,
        cls: cohortDisplay,
        list: [],
      })
    })

    return list.length ? list : [{ course: 'Học phần chuyên ngành UEH (1 môn)', cls: cohortDisplay, list: [] }]
  }, [sessionGroups, declaredCourses, syl, cohortDisplay])

  // Tìm syllabus tương ứng chính xác với từng học phần
  const getCourseSyllabus = (courseName, index) => {
    if (!syl.length) return null
    const cNorm = normStr(courseName)

    // 1. Khớp chính xác hoặc chứa theo f.course
    let found = syl.find((f) => {
      if (!f.course) return false
      const fn = normStr(f.course)
      return fn === cNorm || fn.includes(cNorm) || cNorm.includes(fn)
    })
    if (found) return found

    // 2. Khớp theo tên file (f.name)
    found = syl.find((f) => {
      const fn = normStr(f.name || '')
      if (fn.includes(cNorm)) return true
      const words = cNorm.split(/\s+/).filter((w) => w.length > 2)
      return words.length > 0 && words.every((w) => fn.includes(w))
    })
    if (found) return found

    // 3. Khớp theo vị trí index nếu số lượng syllabus tương ứng
    if (syl[index]) return syl[index]

    return null
  }

  // Tải syllabus trực tiếp cho một học phần
  const handleUploadSyllabus = async (fileList, targetCourse) => {
    if (!fileList || !fileList.length) return
    setUploading(true)
    try {
      const up = []
      for (const file of fileList) {
        const uploaded = await uploadFile(projectId || l.projectId || 'p1', file)
        up.push({ ...uploaded, course: targetCourse })
      }
      const otherSyllabi = syl.filter((f) => (f.course || '').toLowerCase() !== targetCourse.toLowerCase())
      const updatedSyllabi = [...otherSyllabi, ...up]
      onSave({ ...l, syllabi: updatedSyllabi })
      toast(`Đã cập nhật syllabus cho học phần “${targetCourse}”`)
    } catch (err) {
      toast(err.message || 'Lỗi khi tải file')
    } finally {
      setUploading(false)
    }
  }

  // Tính chuỗi thời gian dạy (VD: 18/11/2026 → 25/11/2026)
  const computeScheduleTime = (list) => {
    const live = list.filter((s) => s.status !== 'Hủy').sort((a, b) => (a.date || '').localeCompare(b.date || ''))
    if (!live.length) return 'Dự kiến HK2 2026–2027'

    const minDate = live[0]?.date ? fmtDate(live[0].date) : ''
    const maxDate = live[live.length - 1]?.date ? fmtDate(live[live.length - 1].date) : ''
    return minDate && maxDate ? (minDate === maxDate ? minDate : `${minDate} → ${maxDate}`) : 'Chưa xếp lịch cụ thể'
  }

  // Lọc buổi giảng theo khóa cho Calendar
  const filteredSessions = useMemo(() => {
    return sessions.filter((s) => {
      if (calCohort === 'all') return true
      return getSessionCohort(s) === calCohort
    })
  }, [sessions, calCohort])

  // Lịch tháng (Calendar)
  const base = new Date()
  base.setDate(1)
  base.setMonth(base.getMonth() + calMonthOff)
  const y = base.getFullYear(), mo = base.getMonth()
  const start = new Date(y, mo, 1 - ((new Date(y, mo, 1).getDay() + 6) % 7))
  const cells = Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d })
  const byDate = {}
  filteredSessions.forEach((s) => s.date && (byDate[s.date] ||= []).push(s))
  const upcoming = filteredSessions.filter((s) => s.date >= todayStr() && s.status !== 'Hủy').sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)).slice(0, 8)

  const k50Count = sessions.filter((s) => getSessionCohort(s) === 'K50–K51').length
  const k52Count = sessions.filter((s) => getSessionCohort(s) === 'K52').length

  return (
    <div className="stack" style={{ gap: 14 }}>
      {/* 1. BẢNG HỌC PHẦN PHỤ TRÁCH & NÚT SYLLABUS PDF TRÊN TỪNG HÀNG */}
      <div className="card wide tbl-wrap">
        <div className="card-head" style={{ flexWrap: 'wrap', gap: 10 }}>
          <h3 style={{ margin: 0, fontSize: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
            <L.BookOpen size={17} color="var(--teal-700)" />
            Học phần phụ trách
          </h3>
          <span className="chip" style={{ background: '#f7fafa', color: '#5d7275', fontWeight: 600 }}>
            Khóa/lớp: {cohortDisplay}
          </span>
        </div>

        <table className="tbl">
          <thead>
            <tr>
              <th>HỌC PHẦN</th>
              <th>LỚP / KHÓA</th>
              <th>THỜI GIAN</th>
              <th style={{ textAlign: 'right', width: 75 }}>SỐ BUỔI</th>
              <th style={{ textAlign: 'right', width: 70 }}>SỐ GIỜ</th>
              <th style={{ width: 110 }}>ĐÃ DẠY</th>
              <th style={{ width: 230, textAlign: 'left' }}>SYLLABUS</th>
            </tr>
          </thead>
          <tbody>
            {allTableRows.map((r, i) => {
              const live = r.list.filter((s) => s.status !== 'Hủy').sort((a, b) => (a.date || '').localeCompare(b.date || ''))
              const done = live.filter((s) => s.status === 'Đã dạy').length
              const hrs = live.reduce((x, s) => x + hoursOf(s), 0)
              const timeStr = computeScheduleTime(r.list)
              const syllabusFile = getCourseSyllabus(r.course, i)
              const defaultSessions = Math.round((l.hoursPlanned || 72) / (allTableRows.length * 6)) * 6 || 6
              const defaultHours = defaultSessions * 6

              return (
                <tr key={r.course + (r.cls || i)}>
                  <td data-l="Học phần" className="td-title">
                    <span style={{ color: '#10282b', fontWeight: 500 }}>{r.course}</span>
                  </td>
                  <td data-l="Lớp / khóa">
                    <span className="small">{r.cls || cohortDisplay}</span>
                  </td>
                  <td data-l="Thời gian">
                    <span className="small" style={{ color: live.length ? '#03616a' : '#5d7275', fontWeight: live.length ? 500 : 400 }}>
                      {timeStr}
                    </span>
                  </td>
                  <td data-l="Số buổi" style={{ textAlign: 'right' }}>
                    {live.length || defaultSessions}
                  </td>
                  <td data-l="Số giờ" style={{ textAlign: 'right' }}>
                    {live.length ? hrs.toFixed(1).replace('.0', '') : defaultHours}
                  </td>
                  <td data-l="Đã dạy">
                    {live.length ? (
                      <div className="row small" style={{ gap: 6 }}>
                        <div className="progress" style={{ width: 55 }}>
                          <i style={{ width: (live.length ? (done / live.length) * 100 : 0) + '%' }} />
                        </div>
                        <span>{done}/{live.length}</span>
                      </div>
                    ) : (
                      <span className="faint small">0/{defaultSessions}</span>
                    )}
                  </td>
                  <td data-l="Syllabus">
                    {syllabusFile ? (
                      <div className="row" style={{ gap: 6, alignItems: 'center' }}>
                        <button
                          type="button"
                          className="btn sm"
                          style={{
                            color: '#c62828',
                            background: '#fdecec',
                            border: '1px solid #f3b4b4',
                            fontWeight: 600,
                            padding: '4px 10px',
                            gap: 6,
                            borderRadius: 6,
                            fontSize: 12,
                            display: 'inline-flex',
                            alignItems: 'center',
                            maxWidth: 220,
                          }}
                          onClick={() => setViewingPdfModal(syllabusFile)}
                          title={`Bấm để mở xem full PDF: ${syllabusFile.name}`}
                        >
                          <L.FileText size={15} color="#c62828" style={{ flexShrink: 0 }} />
                          <span className="ellipsis" style={{ maxWidth: 175 }}>{syllabusFile.name || 'Syllabus.pdf'}</span>
                        </button>
                        <button
                          type="button"
                          className="iconbtn"
                          onClick={() => openFile(syllabusFile).catch((e) => toast(e.message))}
                          title="Mở PDF trong tab mới"
                          style={{ padding: 4 }}
                        >
                          <L.ExternalLink size={13} />
                        </button>
                      </div>
                    ) : (
                      <label className="btn sm dashed" style={{ cursor: 'pointer', padding: '3px 8px', fontSize: 11.5, gap: 4, color: '#5d7275' }}>
                        <L.Upload size={12} />
                        <span>Tải syllabus</span>
                        <input
                          type="file"
                          hidden
                          disabled={uploading}
                          onChange={(e) => {
                            handleUploadSyllabus(Array.from(e.target.files), r.course)
                            e.target.value = ''
                          }}
                        />
                      </label>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* 2. CALENDAR DẠY CÁC MÔN THEO KHÓA */}
      <div className="card lec-sched">
        <div className="card-head" style={{ alignItems: 'flex-start', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 16, display: 'flex', alignItems: 'center', gap: 7 }}>
              <L.CalendarDays size={18} color="var(--teal-700)" />
              Lịch giảng dạy theo khóa ({filteredSessions.length} buổi)
            </h3>
            <span className="small muted" style={{ marginTop: 2, display: 'block' }}>
              Lịch chi tiết các buổi học của giảng viên được phân bổ theo từng khóa đào tạo.
            </span>
          </div>

          {/* Lọc theo khóa: K50–K51 và K52 */}
          <div className="picker" style={{ marginLeft: 'auto' }}>
            <button
              type="button"
              className={calCohort === 'all' ? 'on' : ''}
              onClick={() => setCalCohort('all')}
            >
              Tất cả khóa
            </button>
            <button
              type="button"
              className={calCohort === 'K50–K51' ? 'on' : ''}
              onClick={() => setCalCohort('K50–K51')}
            >
              Khóa K50–K51
            </button>
            <button
              type="button"
              className={calCohort === 'K52' ? 'on' : ''}
              onClick={() => setCalCohort('K52')}
            >
              Khóa K52
            </button>
          </div>
        </div>

        {/* Thanh điều hướng tháng */}
        <div className="row between" style={{ padding: '6px 16px 10px' }}>
          <div className="row" style={{ gap: 6 }}>
            <button className="iconbtn" onClick={() => setCalMonthOff(calMonthOff - 1)} aria-label="Tháng trước"><L.ChevronLeft size={18} /></button>
            <button className="btn sm" onClick={() => setCalMonthOff(0)}>Tháng này</button>
            <button className="iconbtn" onClick={() => setCalMonthOff(calMonthOff + 1)} aria-label="Tháng sau"><L.ChevronRight size={18} /></button>
            <b style={{ marginLeft: 6, textTransform: 'capitalize' }}>{base.toLocaleDateString('vi-VN', { month: 'long', year: 'numeric' })}</b>
          </div>
          <span className="row small muted" style={{ gap: 12 }}>
            <span className="row" style={{ gap: 5 }}>
              <i className="chip" style={{ width: 10, height: 10, borderRadius: 2, background: 'var(--teal-700)', padding: 0 }} />
              K50–K51
            </span>
            <span className="row" style={{ gap: 5 }}>
              <i className="chip" style={{ width: 10, height: 10, borderRadius: 2, background: '#d4712f', padding: 0 }} />
              K52
            </span>
            <span className="row" style={{ gap: 5 }}>
              <i className="lg" style={{ background: '#cfd6d8' }} />
              Đã qua
            </span>
          </span>
        </div>

        {/* Lưới lịch tháng */}
        <div className="cal">
          {['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'CN'].map((d) => <div key={d} className="dow">{d}</div>)}
          {cells.map((d, ci) => {
            const wkEmpty = cells.slice(ci - (ci % 7), ci - (ci % 7) + 7).every((x) => !(byDate[toISODate(x)] || []).length)
            const iso = toISODate(d)
            const list = (byDate[iso] || []).sort((a, b) => (a.start || '').localeCompare(b.start || ''))
            return (
              <div key={iso} className={cx('cell', d.getMonth() !== mo && 'out', iso === todayStr() && 'today', iso < todayStr() && 'past', wkEmpty && 'wk-empty')}>
                <span className="dn">{d.getDate()}</span>
                {list.map((s) => {
                  const sCohort = getSessionCohort(s)
                  const isK50 = sCohort === 'K50–K51'
                  return (
                    <div
                      key={s.id}
                      className={cx('ev', 'sess', s.date < todayStr() && 'past', PROBLEM.includes(s.status) && 'issue')}
                      style={{
                        borderLeftColor: isK50 ? 'var(--teal-700)' : '#d4712f',
                        background: isK50 ? 'rgba(11, 116, 128, 0.12)' : 'rgba(212, 113, 47, 0.12)',
                        textDecoration: s.status === 'Hủy' ? 'line-through' : 'none',
                      }}
                      title={`${s.course} · ${s.start}–${s.end} · Lớp ${s.className || sCohort} · P.${s.room || '—'}${s.note ? ' · ' + s.note : ''}`}
                    >
                      {PROBLEM.includes(s.status) && <i className="dot-issue" />}
                      <b>{s.start}</b> {s.course}
                      <div className="sess-sub">
                        {s.room ? 'P.' + s.room : ''} · <span style={{ fontWeight: 600, color: isK50 ? 'var(--teal-800)' : '#b45309' }}>{sCohort}</span>
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>

        {/* Buổi giảng sắp tới */}
        <div className="card-pad" style={{ borderTop: '1px solid var(--border)' }}>
          <h4 className="lec-h" style={{ margin: '0 0 10px 0' }}><L.Clock size={16} />Buổi giảng sắp tới ({upcoming.length})</h4>
          {upcoming.length ? upcoming.map((s) => {
            const sCohort = getSessionCohort(s)
            return (
              <div key={s.id} className="up-row">
                <i style={{ background: sCohort === 'K50–K51' ? 'var(--teal-700)' : '#d4712f' }} />
                <b style={{ minWidth: 92 }}>{fmtDate(s.date)}</b>
                <span style={{ minWidth: 96 }}>{s.start}–{s.end}</span>
                <span className="grow">
                  <b>{s.course}</b>
                  <span className="faint"> · {s.className || sCohort} · P.{s.room || '—'}</span>
                </span>
                <span className="chip" style={{ fontSize: 10, background: sCohort === 'K50–K51' ? 'var(--teal-50)' : 'rgba(212, 113, 47, 0.1)', color: sCohort === 'K50–K51' ? 'var(--teal-800)' : '#b45309' }}>
                  {sCohort}
                </span>
                <Pill v={s.status} />
              </div>
            )
          }) : <div className="faint small">Không có buổi giảng nào sắp tới trong khóa đã chọn.</div>}
        </div>
      </div>

      {/* 3. MODAL XEM TRƯỚC SYLLABUS PDF (KHÔNG NHÚNG TO TOÀN TRANG) */}
      {viewingPdfModal && (
        <Modal
          title={`Syllabus học phần: ${viewingPdfModal.course || viewingPdfModal.name}`}
          onClose={() => setViewingPdfModal(null)}
          width={880}
        >
          <div className="row between" style={{ marginBottom: 12, paddingBottom: 8, borderBottom: '1px solid var(--border)' }}>
            <div>
              <div style={{ fontWeight: 600, fontSize: 14 }}>{viewingPdfModal.name}</div>
              <div className="small muted">
                Học phần: <b>{viewingPdfModal.course || 'Học phần chuyên ngành'}</b>
                {viewingPdfModal.size ? ` · ${fmtSize(viewingPdfModal.size)}` : ''}
              </div>
            </div>
            <div className="row" style={{ gap: 8 }}>
              <button
                type="button"
                className="btn sm"
                onClick={() => openFile(viewingPdfModal).catch((e) => toast(e.message))}
              >
                <L.ExternalLink size={14} /> Mở tab riêng
              </button>
              <button
                type="button"
                className="btn sm ghost"
                onClick={() => setViewingPdfModal(null)}
              >
                Đóng
              </button>
            </div>
          </div>
          <FilePreview file={viewingPdfModal} height={520} />
        </Modal>
      )}
    </div>
  )
}
/* ---------- Lịch giảng theo giảng viên / trường (toàn khóa) ---------- */
export function Schedule({ lecs, list, total, title = 'Lịch giảng tổng quan', subtitle, focusedLec, totalInList, onClearFocus, sessionsOf, colorOf }) {
  const [off, setOff] = useState(0)
  const [schSide, setSchSide] = useState('')
  const [schQ, setSchQ] = useState('')

  const rawList = (lecs && lecs.length) ? lecs : (list || [])
  const chosen = useMemo(() => {
    return rawList.filter((l) => {
      if (schSide && l.side !== schSide) return false
      if (schQ.trim() && !normalize(`${l.fullName} ${l.courses || ''}`).includes(normalize(schQ))) return false
      return true
    })
  }, [rawList, schSide, schQ])

  const all = chosen.flatMap((x) => (x && sessionsOf ? sessionsOf(x).map((s) => ({ ...s, _lec: x })) : []))
  const base = new Date(); base.setDate(1); base.setMonth(base.getMonth() + off)
  const y = base.getFullYear(), mo = base.getMonth()
  const start = new Date(y, mo, 1 - ((new Date(y, mo, 1).getDay() + 6) % 7))
  const cells = Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d })
  const by = {}; all.forEach((s) => s.date && (by[s.date] ||= []).push(s))
  const upcoming = all.filter((s) => s.date >= todayStr() && s.status !== 'Hủy').sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)).slice(0, 12)
  const issues = all.filter((s) => PROBLEM.includes(s.status)).length
  return (
    <div className="card lec-sched">
      <div className="card-head" style={{ alignItems: 'flex-start', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 17, display: 'flex', alignItems: 'center', gap: 7 }}>
            <L.CalendarDays size={18} color="var(--teal-700)" />
            {title}
          </h3>
          <span className="small muted" style={{ marginTop: 2, display: 'block' }}>
            {subtitle || `${chosen.length}/${rawList.length} giảng viên · Lịch giảng theo tháng của toàn khóa`}
          </span>
        </div>
        <div className="row wrap" style={{ gap: 6, alignItems: 'center', marginLeft: 'auto' }}>
          <button
            type="button"
            className={cx('btn xs', !schSide ? 'primary' : 'ghost')}
            onClick={() => setSchSide('')}
            style={{ fontSize: 11.5, padding: '3px 8px' }}
          >
            Tất cả ({rawList.length})
          </button>
          <button
            type="button"
            className={cx('btn xs', schSide === 'Rennes' ? 'primary' : 'ghost')}
            onClick={() => setSchSide('Rennes')}
            style={{ fontSize: 11.5, padding: '3px 8px' }}
          >
            ĐH Rennes ({rawList.filter((x) => x.side === 'Rennes').length})
          </button>
          <button
            type="button"
            className={cx('btn xs', schSide === 'UEH' ? 'primary' : 'ghost')}
            onClick={() => setSchSide('UEH')}
            style={{ fontSize: 11.5, padding: '3px 8px' }}
          >
            UEH ({rawList.filter((x) => x.side === 'UEH').length})
          </button>
          <div className="search sm" style={{ minWidth: 170, height: 28, margin: 0 }}>
            <L.Search size={13} style={{ color: '#5d7275' }} />
            <input
              className="input"
              placeholder="Tìm theo GV, môn..."
              value={schQ}
              onChange={(e) => setSchQ(e.target.value)}
              style={{ fontSize: 12 }}
            />
            {schQ && (
              <button type="button" className="iconbtn sm" onClick={() => setSchQ('')} style={{ padding: 2 }}>
                <L.X size={12} />
              </button>
            )}
          </div>
          {focusedLec && (
            <button className="btn sm" onClick={onClearFocus} style={{ marginLeft: 4 }}>
              <L.Users size={14} /> Xem tất cả ({totalInList} GV)
            </button>
          )}
        </div>
      </div>
      <div className="row between" style={{ padding: '6px 16px 10px', flexWrap: 'wrap', gap: 8 }}>
        <div className="row" style={{ gap: 6 }}>
          <button className="iconbtn" onClick={() => setOff(off - 1)} aria-label="Tháng trước"><L.ChevronLeft size={18} /></button>
          <button className="btn sm" onClick={() => setOff(0)}>Tháng này</button>
          <button className="iconbtn" onClick={() => setOff(off + 1)} aria-label="Tháng sau"><L.ChevronRight size={18} /></button>
          <b style={{ marginLeft: 6, textTransform: 'capitalize' }}>{base.toLocaleDateString('vi-VN', { month: 'long', year: 'numeric' })}</b>
        </div>
        <span className="row small muted" style={{ gap: 12, flexWrap: 'wrap' }}>
          <span className="row" style={{ gap: 5 }}>
            <i className="chip" style={{ width: 10, height: 10, borderRadius: 2, background: '#d4712f', padding: 0 }} />
            GV Rennes ({all.filter((s) => s.side === 'Rennes' || s._lec?.side === 'Rennes').length})
          </span>
          <span className="row" style={{ gap: 5 }}>
            <i className="chip" style={{ width: 10, height: 10, borderRadius: 2, background: '#03616a', padding: 0 }} />
            GV UEH ({all.filter((s) => s.side !== 'Rennes' && s._lec?.side !== 'Rennes').length})
          </span>
          {issues > 0 && (
            <span className="row" style={{ gap: 5 }}>
              <i className="dot-issue" style={{ position: 'static' }} />
              Hủy / Dời ({issues})
            </span>
          )}
          <span className="row" style={{ gap: 5 }}>
            <i className="lg" style={{ background: '#cfd6d8' }} />
            Đã qua
          </span>
          <b>{all.length} buổi</b>
        </span>
      </div>
      {!chosen.length ? (
        <div style={{ padding: '40px 16px', textAlign: 'center', color: '#5d7275' }}>
          <L.CalendarX size={36} style={{ display: 'block', margin: '0 auto 8px', opacity: 0.5 }} />
          <div style={{ fontWeight: 600, fontSize: 14 }}>Không tìm thấy giảng viên nào</div>
          <div className="small muted">Vui lòng kiểm tra lại bộ lọc hoặc từ khóa tìm kiếm.</div>
        </div>
      ) : (
        <div className="cal">
          {['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'CN'].map((d) => <div key={d} className="dow">{d}</div>)}
          {cells.map((d, ci) => {
            const wkEmpty = cells.slice(ci - (ci % 7), ci - (ci % 7) + 7).every((x) => !(by[toISODate(x)] || []).length)
            const iso = toISODate(d)
            const list = (by[iso] || []).sort((a, b) => (a.start || '').localeCompare(b.start || ''))
            return (
              <div key={iso} className={cx('cell', d.getMonth() !== mo && 'out', iso === todayStr() && 'today', iso < todayStr() && 'past', wkEmpty && 'wk-empty')}>
                <span className="dn">{d.getDate()}</span>
                {list.map((s) => {
                  const isRennesSess = s.side === 'Rennes' || s._lec?.side === 'Rennes'
                  const sideColor = isRennesSess ? '#d4712f' : '#03616a'
                  const itemColor = chosen.length === 1 ? colorOf(s._lec.id) : sideColor
                  return (
                    <div key={s.id} className={cx('ev', 'sess', s.date < todayStr() && 'past', PROBLEM.includes(s.status) && 'issue')} style={{ borderLeftColor: itemColor, background: itemColor + '1f', textDecoration: s.status === 'Hủy' ? 'line-through' : 'none' }}
                      title={`${s._lec.fullName} · ${s.course} · ${s.start}–${s.end} · P.${s.room || '—'}${PROBLEM.includes(s.status) ? ' · ⚠ ' + s.status + (s.note ? ': ' + s.note : '') : ''}`}>
                      {PROBLEM.includes(s.status) && <i className="dot-issue" />}
                      <b>{s.start}</b> {s.course}<div className="sess-sub">{s.room ? 'P.' + s.room : ''}{chosen.length > 1 ? ' · ' + s._lec.fullName.split(' ').slice(-1) : ''}</div>
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>
      )}
      <div className="card-pad">
        <h4 className="lec-h"><L.Clock size={16} />Buổi giảng sắp tới</h4>
        {upcoming.length ? upcoming.map((s) => (
          <div key={s.id} className="up-row">
            <i style={{ background: (s.side === 'Rennes' || s._lec?.side === 'Rennes') ? '#d4712f' : '#03616a' }} />
            <b style={{ minWidth: 92 }}>{fmtDate(s.date)}</b><span style={{ minWidth: 96 }}>{s.start}–{s.end}</span>
            <span className="grow">{s.course} <span className="faint">· {s.className} · P.{s.room || '—'}{chosen.length > 1 ? ' · ' + s._lec.fullName : ''}</span></span>
            <Pill v={s.status} />
          </div>
        )) : <div className="faint small">Không có buổi nào sắp tới.</div>}
      </div>
    </div>
  )
}

/* ---------- Giấy tờ dùng chung cho mọi đợt (thư mời/hộ chiếu/visa) – hiển thị 1 lần ở đầu tab ---------- */
function SharedDocsBox({ l, onPick }) {
  const ds = docStatus({ files: [] }, l.files || [])
  const rows = DOC_COLS.filter((c) => ['invite', 'passport', 'visa'].includes(c.k))
  return (
    <div className="card card-pad">
      <h4 className="lec-h"><L.FileCheck2 size={16} />Giấy tờ dùng chung (mọi đợt công tác)</h4>
      {rows.map((c) => {
        const d = ds[c.k]
        return (
          <div key={c.k} className="row between" style={{ padding: '7px 0', borderBottom: '1px dashed #eef3f3' }}>
            <span className="row" style={{ gap: 8 }}>
              {d.state === 'ok' ? <L.FileCheck2 size={16} color="var(--success)" /> : d.state === 'na' ? <L.Minus size={16} className="faint" /> : <L.X size={16} color="#c62828" />}
              {c.label}
            </span>
            {d.state === 'ok'
              ? <button type="button" className="linkbtn" onClick={() => onPick(d.files[0])} style={{ color: 'var(--success)', fontWeight: 600 }}>{d.files.length > 1 ? `${d.files.length} file` : 'Xem'}</button>
              : d.state === 'na' ? <span className="faint small">Không cần</span> : <span className="small" style={{ color: '#c62828' }}>Chưa có</span>}
          </div>
        )
      })}
    </div>
  )
}

/* ---------- Giấy tờ riêng của 1 đợt công tác: box check-list nhỏ (pdf nếu có, dấu X nếu chưa) ---------- */
function TripDocsBox({ t, lecFiles, busy, onAddFiles, onPick }) {
  const ds = docStatus(t, lecFiles)
  const pay = (t.files || []).filter((f) => PAY_ROW.re.test(nzName(f.name)))
  const rows = [
    { k: 'ticket', label: DOC_COLS.find((c) => c.k === 'ticket').label, d: ds.ticket },
    { k: 'room', label: DOC_COLS.find((c) => c.k === 'room').label, d: ds.room },
    { k: 'contract', label: DOC_COLS.find((c) => c.k === 'contract').label, d: ds.contract },
    { k: 'pay', label: PAY_ROW.label, d: { state: pay.length ? 'ok' : 'missing', files: pay } },
  ]
  return (
    <div className="trip-docs-box">
      <div className="row between" style={{ marginBottom: 6 }}>
        <b className="small">Giấy tờ đợt này</b>
        <label className={cx('iconbtn', busy && 'busy')} title="Thêm giấy tờ" style={{ cursor: 'pointer' }}>
          <L.FilePlus2 size={14} />
          <input type="file" multiple hidden disabled={busy} onChange={(e) => { onAddFiles(Array.from(e.target.files)); e.target.value = '' }} />
        </label>
      </div>
      {rows.map((r) => (
        <div key={r.k} className="row between" style={{ padding: '4px 0', gap: 6 }}>
          <span className="small ellipsis" style={{ minWidth: 0 }}>{r.label}</span>
          {r.d.state === 'ok'
            ? <button type="button" className="iconbtn" title={r.d.files.map((f) => f.name).join('\n')} onClick={() => onPick(r.d.files[0])} style={{ color: 'var(--success)' }}>
                <L.FileCheck2 size={16} />{r.d.files.length > 1 ? r.d.files.length : ''}
              </button>
            : r.d.state === 'na' ? <L.Minus size={14} className="faint" />
            : <L.X size={16} color="#c62828" title="Chưa có tệp" />}
        </div>
      ))}
    </div>
  )
}

/* ---------- Chuyến công tác ---------- */
function Trips({ l, trips, goWork, onOpenFlightWorkflow }) {
  const toast = useToast()
  const { saveItem } = useStore()
  const [busyId, setBusyId] = useState(null)
  const pickFile = (f) => openFile(f).catch((e) => toast(e.message))
  // Thêm giấy tờ vào đúng đợt công tác
  const addFiles = async (t, fileList) => {
    if (!fileList.length) return
    setBusyId(t.id)
    try {
      const up = []
      for (const file of fileList) up.push(await uploadFile(t.projectId, file))
      saveItem(t.projectId, 'trips', { ...t, files: [...(t.files || []), ...up] }, `giấy tờ đợt công tác của ${t.lecturer}`)
      toast(`Đã thêm ${up.length} giấy tờ`)
    } catch (err) {
      toast(err.message || 'Lỗi khi tải file')
    } finally {
      setBusyId(null)
    }
  }
  if (!trips.length) {
    return (
      <div className="card" style={{ padding: 24, textAlign: 'center' }}>
        <Empty icon="Plane" text={l.side === 'Rennes' ? 'Chưa có chuyến công tác nào cho giảng viên này.' : 'Giảng viên UEH – không có chuyến công tác.'} />
        {onOpenFlightWorkflow && l.side === 'Rennes' && (
          <div style={{ marginTop: 12 }}>
            <button className="btn primary sm" onClick={onOpenFlightWorkflow}>
              <L.PlaneTakeoff size={14} /> Mở Workflow điều phối vé máy bay & đợt giảng
            </button>
          </div>
        )}
      </div>
    )
  }
  return (
    <div className="stack" style={{ gap: 12 }}>
      <SharedDocsBox l={l} onPick={pickFile} />
      {onOpenFlightWorkflow && (
        <div className="row end" style={{ marginBottom: 4 }}>
          <button className="btn sm accent" onClick={onOpenFlightWorkflow}>
            <L.PlaneTakeoff size={14} /> Workflow điều phối vé máy bay Rennes
          </button>
        </div>
      )}
      {[...trips].sort((a, b) => (b.teachFrom || b.arriveAt || '').localeCompare(a.teachFrom || a.arriveAt || '')).map((t) => {
        const c = tripCalc(t)
        return (
          <div key={t.id} className="card card-pad trip-card-2col">
            <div className="trip-card-main">
              <div className="row between wrap" style={{ gap: 8 }}>
                <div><b style={{ fontSize: 15 }}>{t.course}</b><div className="small muted">{t.className} · giảng {fmtDate(t.teachFrom)} → {fmtDate(t.teachTo)} · {t.teachHours || 0} giờ</div></div>
                <div className="row" style={{ gap: 6 }}><Pill v={t.status} /><Pill v={t.payStatus} /><button className="btn sm" onClick={() => goWork(t)}><L.ArrowRight size={13} />Mở chuyến</button></div>
              </div>
              <div className="trip-legs">
                <div><L.PlaneLanding size={16} color="var(--teal-700)" /><div><b>{t.outFlight || '—'}</b><div className="small muted">Khởi hành {fmtDT(t.departAt)} → đến {fmtDT(t.arriveAt)}</div></div></div>
                <div><L.PlaneTakeoff size={16} color="var(--orange-600)" /><div><b>{t.returnFlight || '—'}</b><div className="small muted">Bay về {fmtDT(t.returnAt)}</div></div></div>
                <div><L.Hotel size={16} color="var(--teal-700)" /><div><b>{t.hotel || '—'}</b><div className="small muted">{fmtDate(t.checkIn)} → {fmtDate(t.checkOut)} {t.bookingCode ? '· ' + t.bookingCode : ''} · <Pill v={t.hotelStatus} /></div></div></div>
              </div>
              <div className="row wrap small" style={{ gap: 16, marginTop: 8 }}>
                <span>Thù lao thực nhận <b>{eur(c.net)}</b></span><span>Tổng EUR <b>{eur(c.eurTotal)}</b></span><span>Quy VND <b>{money(c.vnd)} ₫</b></span>
                {t.advanceEur ? <span>Tạm ứng <b>{eur(t.advanceEur)}</b> ({t.advanceStatus})</span> : null}
              </div>
            </div>
            <TripDocsBox t={t} lecFiles={l.files || []} busy={busyId === t.id} onAddFiles={(files) => addFiles(t, files)} onPick={pickFile} />
          </div>
        )
      })}
    </div>
  )
}

/* ---------- Yêu cầu đặc biệt (ghi nhớ cho mọi lần sau) ---------- */
function Prefs({ l, onSave }) {
  const keys = ['diet', 'allergies', 'fruits', 'drinks', 'hotelPref', 'seatPref', 'otherPrefs']
  const [f, setF] = useState(Object.fromEntries(keys.map((k) => [k, l[k] || ''])))
  const dirty = keys.some((k) => (f[k] || '') !== (l[k] || ''))
  return (
    <div className="card card-pad">
      <div className="callout info" style={{ marginBottom: 14 }}><L.Sparkles size={18} color="var(--teal-700)" style={{ flexShrink: 0 }} /><div>Nhập <b>một lần</b> – hệ thống ghi nhớ và tự hiện trong mọi chuyến công tác, thẻ chuyến bay và email thông tin gửi hậu cần cho giảng viên này.</div></div>
      <div className="form-grid">
        {keys.map((k) => {
          const fd = M.fields.find((x) => x.k === k)
          return (
            <div key={k} className={cx('field', fd.type === 'long' && 'wide')}>
              <label>{fd.label}</label>
              {fd.type === 'select' ? <select className="select" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })}><option value="">—</option>{fd.options.map((o) => <option key={o}>{o}</option>)}</select>
                : fd.type === 'long' ? <textarea className="textarea" rows={3} placeholder={fd.ph} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
                : <input className="input" placeholder={fd.ph} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />}
            </div>
          )
        })}
      </div>
      <div className="row" style={{ marginTop: 14, gap: 8 }}>
        <button className="btn primary" disabled={!dirty} onClick={() => onSave({ ...l, ...f })}><L.Save size={15} />Lưu yêu cầu</button>
        {dirty && <span className="small muted">Có thay đổi chưa lưu</span>}
      </div>
    </div>
  )
}
