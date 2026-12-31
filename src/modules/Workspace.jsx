import { titled } from './schema.js'
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { lazyPart } from '../lib/lazy.jsx'
import * as L from 'lucide-react'
import { useStore, projectRole } from '../data/store.jsx'
import { canAccessModule, getRoleConfig, getUserProjectRole } from '../data/rbac.js'
import { getProjectConfiguredModules } from './moduleCatalog.js'
import { useUI } from '../App.jsx'
import { useToast, Avatar, AvatarStack, Icon, Modal, Empty, StatusCircle } from '../components/ui.jsx'
import { MODULES, MODULE, STATUS_TONE, columnsOf, fieldOf, valueOf, workTarget, tripCalc, MOA, matchItem, prefsText, sameName, getLegalRank } from './schema.js'
import { DOC_TEMPLATES, openDoc } from './docs.js'
import MyTasks from '../pages/MyTasks.jsx'
import OpsView from './OpsView.jsx'
import { isRennesProject, isGiaLaiProject, isConsultingProject, isOpsTask, worksOfDoc } from './ops.js'
import DocComments from '../components/DocComments.jsx'
import { FormSection, FieldCell, FieldRows, packSectionRows, sectionRowWidth, validate, hintOf } from '../components/SmartForm.jsx'
import { buildSections } from './formLayout.js'
import { withStatusDot } from '../components/StatusDot.jsx'
import { TEMPLATES as STUDIO_TEMPLATES } from './templateEngine.js'
import { CURRICULUM_COURSES } from '../data/rennesData.js'
import ExcelColumnHeader from '../components/ExcelColumnHeader.jsx'
import ErrorBoundary from '../components/ErrorBoundary.jsx'
import GiaLaiView, { GL_VIEWS } from './GiaLaiViews.jsx'
import { RelatedPanel, CohortTripBoard } from './TeachingViews.jsx'
import { PairingOptimizer, TripLinkBox, ExpensesByTrip, TripBudgetStrip } from './OptimizerViews.jsx'
import { expenseTrips } from './links.js'
import { missingFields, docStatus, DOC_COLS, PAY_ROW, docName } from './tripFlow.js'
import { TripStagePanel, TripFinancePanel, ExpenseFlowPanel, TransferPanel, SessionVersionBox, FormTools } from './FlowPanels.jsx'
import { TripCards, DocMatrix, WhoWhere } from './TripViews.jsx'
import { mailParties, parseEml, parsePasted, toCSV, parseCSV, download, normDate, uploadFile, openFile, removeFile, fmtSize, fileUrl, isPdf, isImage } from './io.js'
import { sameData, cx, fmtDate, initials, normalize, toISODate, todayStr, daysUntil, timeAgo, addDays, isOverdue, taskTitle, STATUS, personName } from '../lib/utils.js'
import { setWhere } from '../lib/where.js'
import ZaloApply from './ZaloApply.jsx'

// Màn hình nặng: chỉ tải khi mở tới
const DocTemplateStudio = lazyPart(() => import('../components/DocTemplateStudio.jsx'))
const FlightLogisticsWorkflow = lazyPart(() => import('../components/FlightLogisticsWorkflow.jsx'))
const CurriculumView = lazyPart(() => import('../components/CurriculumView.jsx'))
const CurriculumCoursesTab = lazyPart(() => import('../components/CurriculumView.jsx'), 'CurriculumCoursesTab')
const CurriculumGradingTab = lazyPart(() => import('../components/CurriculumView.jsx'), 'CurriculumGradingTab')
const ThuChiView = lazyPart(() => import('./PlanViews.jsx'), 'ThuChiView')
const AnnualAdministrativeReport = lazyPart(() => import('../components/AnnualAdministrativeReport.jsx'))

/* ---------- định dạng ---------- */
export const money = (v) => (v === '' || v == null || isNaN(+v) ? '' : (+v).toLocaleString('vi-VN'))
const fmtDT = (s) => (s ? `${fmtDate(s.slice(0, 10))} ${s.slice(11, 16)}` : '')
const TONE = { ok: ['#1e8a4c', '#e2f4e9'], warn: ['#b45309', '#fff4e0'], danger: ['#c62828', '#fdecec'], info: ['#03616a', '#e1f1f2'], muted: ['#5d7275', '#eef3f3'] }
export const Pill = ({ v }) => { if (!v) return null; const [c, b] = TONE[STATUS_TONE[v] || 'muted']; return <span className="badge" style={{ color: c, background: b }}>{v}</span> }

/* Chia độ rộng cột theo độ dài nội dung: chữ ngắn thì hẹp, chữ dài thì rộng; cột trống ở mọi dòng thì ẩn
   để bảng nằm gọn trong một màn hình. `min` là bề rộng tối thiểu, chỉ khi tổng vượt khung mới phải kéo ngang. */
function fitColumns(m, cols, items) {
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))
  const out = []
  for (const f of cols) {
    const lens = items.map((r) => valueOf(m, r, f.k)).filter((v) => v !== '' && v != null && !(Array.isArray(v) && !v.length)).map((v) => String(v).length).sort((a, b) => a - b)
    const isTitle = f.k === m.title
    if (!lens.length && items.length && !isTitle && f.k !== m.status) continue
    const len = lens[Math.floor((lens.length - 1) * 0.8)] || 0
    let w, min
    if (f.type === 'file') { w = 60; min = 56 }
    else if (f.type === 'date') { w = 90; min = 86 }
    else if (f.type === 'money' || f.type === 'number') { w = 95; min = 88 }
    else if (f.type === 'long') { w = len > 80 ? 320 : len > 25 ? 220 : 130; min = len > 25 ? 150 : 84 }
    else if (f.type === 'select') { w = clamp(40 + len * 6, 112, 170); min = f.k === m.status ? 114 : 96 }
    else { w = clamp(36 + len * 6, 56, 220); min = clamp(w, 56, 88) }
    if (isTitle) { w = clamp(60 + len * 4, 160, 300); min = 130 }
    out.push({ f, w, min })
  }
  // chia phần trăm theo bề rộng khung thường gặp; cột nào bị hẹp hơn mức tối thiểu thì giữ tối thiểu, chia lại phần còn lại
  const room = Math.max(760, (typeof window === 'undefined' ? 1366 : window.innerWidth) - 590) - 34
  const fixed = new Set()
  for (;;) {
    const free = room - out.filter((c) => fixed.has(c)).reduce((n, c) => n + c.min, 0)
    const sum = out.filter((c) => !fixed.has(c)).reduce((n, c) => n + c.w, 0)
    out.forEach((c) => { c.px = fixed.has(c) ? c.min : (c.w / sum) * free })
    const low = out.filter((c) => !fixed.has(c) && c.px < c.min)
    if (!low.length) break
    low.forEach((c) => fixed.add(c))
  }
  const total = out.reduce((n, c) => n + c.px, 0)
  out.forEach((c) => { c.pct = (c.px / total) * 100 })
  return out
}

/* Dòng tiêu đề nhóm trong bảng: nền nhạt, chữ đậm vừa, số lượng màu xám */
function GroupRow({ span, title, sub }) {
  return (
    <tr className="grp-row ws-grp-row">
      <td colSpan={span} style={{ background: '#f7fafa', borderBottom: '1px solid var(--border)', padding: '9px 14px', whiteSpace: 'normal' }}>
        <b style={{ color: '#10282b', fontSize: 13, fontWeight: 600 }}>{title}</b>
        <span className="small muted" style={{ marginLeft: 8 }}>{sub}</span>
      </td>
    </tr>
  )
}

function Cell({ m, f, r, users }) {
  const raw = valueOf(m, r, f.k)
  const v = f.k === 'fullName' && r.academicTitle ? personName(r) : ['lecturer', 'grader', 'chair'].includes(f.k) && typeof raw === 'string' ? titled(raw) : raw
  if (v && m?.id === 'gl_legal_lib' && f.type === 'select') return v
  if (v === '' || v == null || (Array.isArray(v) && !v.length)) {
    if (['docs', 'gl_docs', 'gl_drafts'].includes(m?.id) && f.k === 'note' && (r.docComments || []).length > 0) {
      // Cho phép hiển thị badge góp ý
    } else {
      return <span className="faint">—</span>
    }
  }
  if (f.k === 'uehConfirmed' || f.k === 'rennesConfirmed') {
    const isOk = v === true || v === 'Đã xác nhận' || v === 'true'
    return <span className="badge" style={{ background: isOk ? '#e2f4e9' : '#fff4e0', color: isOk ? '#1e8a4c' : '#b45309', fontSize: 11 }}>{isOk ? '✓ Đã xác nhận' : '○ Chờ xác nhận'}</span>
  }
  if (f.k === 'reportedContent') return <div className="reported-box">{v}</div>
  if (f.k === 'teachingGroup') {
    return <span className="chip" style={{ fontSize: 11, background: v === 'K50–K51' ? 'var(--teal-50)' : 'rgba(212, 113, 47, 0.1)', color: v === 'K50–K51' ? 'var(--teal-800)' : '#b45309' }}>{v}</span>
  }
  if (['docs', 'gl_docs', 'gl_drafts'].includes(m?.id) && (f.k === 'title' || f.k === 'docTitle')) {
    const comments = r.docComments || []
    const openCount = comments.filter((c) => !c.resolved).length
    const totalCount = comments.length
    return (
      <span className="row" style={{ gap: 6, alignItems: 'center' }}>
        <span>{String(v)}</span>
        {openCount > 0 ? (
          <span
            className="badge"
            style={{
              background: '#fff4e0',
              color: '#b45309',
              border: '1px solid #f5d9a8',
              fontSize: 11,
              fontWeight: 700,
              padding: '1px 6px',
              borderRadius: 10,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
            }}
            title={`${openCount} góp ý cần xử lý`}
          >
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#b45309', display: 'inline-block' }} />
            <L.MessageSquare size={11} /> {openCount}
          </span>
        ) : totalCount > 0 ? (
          <span
            className="badge"
            style={{
              background: '#e2f4e9',
              color: '#1e8a4c',
              border: '1px solid #bfe3cc',
              fontSize: 11,
              padding: '1px 5px',
              borderRadius: 10,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 3,
            }}
            title={`Đã xử lý xong (${totalCount} góp ý)`}
          >
            <L.CheckCircle2 size={11} /> {totalCount}
          </span>
        ) : null}
      </span>
    )
  }
  if (m?.id === 'docs' && f.k === 'files') {
    const comments = r.docComments || []
    const openCount = comments.filter((c) => !c.resolved).length
    return (
      <span className="row small" style={{ gap: 6, color: 'var(--teal-700)', position: 'relative' }}>
        <span style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
          <L.Paperclip size={13} />
          {openCount > 0 && (
            <span
              style={{
                position: 'absolute',
                top: -3,
                right: -4,
                width: 6,
                height: 6,
                borderRadius: '50%',
                background: '#c62828',
                boxShadow: '0 0 0 1px #fff',
              }}
              title={`${openCount} bình luận trên tài liệu`}
            />
          )}
        </span>
        {v.length}
      </span>
    )
  }
  if (m?.id === 'docs' && f.k === 'note') {
    const comments = r.docComments || []
    const openCount = comments.filter((c) => !c.resolved).length
    const totalCount = comments.length
    if (totalCount > 0) {
      return openCount > 0 ? (
        <span className="badge" style={{ background: '#fff4e0', color: '#b45309', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#b45309' }} />
          <L.MessageSquare size={12} /> {openCount} góp ý mở
        </span>
      ) : (
        <span className="badge" style={{ background: '#e2f4e9', color: '#1e8a4c', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <L.CheckCircle2 size={12} /> Đã xử lý ({totalCount})
        </span>
      )
    }
  }
  if (f.k === 'docUrl' || f.type === 'link') {
    return v ? (
      <a
        href={v}
        target="_blank"
        rel="noopener noreferrer"
        className="btn sm"
        style={{
          background: '#e2f4e9',
          color: 'var(--teal-700)',
          border: '1px solid #b9dde0',
          padding: '2px 8px',
          borderRadius: 6,
          fontSize: 11.5,
          fontWeight: 600,
          textDecoration: 'none',
          display: 'inline-flex',
          alignItems: 'center',
          gap: 5,
        }}
        onClick={(e) => e.stopPropagation()}
        title="Mở Google Docs"
      >
        <L.FileText size={12} color="var(--teal-700)" />
        <span>Mở Docs</span>
        <L.ExternalLink size={10} style={{ opacity: 0.7 }} />
      </a>
    ) : (
      <span className="faint">—</span>
    )
  }
  switch (f.type) {
    case 'date': return fmtDate(v)
    case 'datetime': return fmtDT(v)
    case 'money': return <span className="num">{money(v)} ₫</span>
    case 'eur': return <span className="num">€ {(+v).toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
    case 'checklist': { const d = v.filter((x) => x.done).length; return <span className={cx('ckcell', d === v.length && 'full')} title={v.map((x) => (x.done ? '✓ ' : '○ ') + x.text).join('\n')}><span className="bar"><i style={{ width: (d / v.length) * 100 + '%' }} /></span><b>{d}/{v.length}</b></span> }
    case 'number': return <span className="num">{f.cur === 'EUR' ? '€ ' : ''}{(+v).toLocaleString('vi-VN', { maximumFractionDigits: 2 })}{f.cur === 'VND/EUR' ? ' ₫/€' : ''}</span>
    case 'select': return f.k === 'yearLevel' || f.k === 'cohort' || f.k === 'docType' || f.k === 'topic' || f.k === 'category' || f.k === 'side' || f.k === 'mode' || f.k === 'examType' || f.k === 'gender' ? <span className="chip">{v}</span> : <Pill v={v} />
    case 'user': { const u = users.find((x) => x.id === v); return u ? <span className="row" style={{ gap: 6 }}><Avatar user={u} size={20} />{u.name.split(' ').slice(-1)}</span> : '—' }
    case 'file': return <span className="row small" style={{ gap: 4, color: 'var(--teal-700)' }}><L.Paperclip size={13} />{v.length}</span>
    case 'email': return <a href={'mailto:' + v} onClick={(e) => e.stopPropagation()}>{v}</a>
    case 'long': return <span className="ellipsis" style={{ maxWidth: 260, display: 'inline-block' }}>{v}</span>
    default: return String(v)
  }
}

/* ================= WORKSPACE ================= */
export default function Workspace({ project, moduleId }) {
  const { state, me } = useStore()
  const { go } = useUI()
  const [docStudio, setDocStudio] = useState(null)
  const [flightWorkflowOpen, setFlightWorkflowOpen] = useState(false)
  const items = state.items.filter((x) => x.projectId === project.id)
  const count = (id) => items.filter((x) => x.module === id).length
  const Badge = ({ id }) => {
    const o = todo[id]
    return o ? <span className={cx('n', 'todo', o.late && 'late')} title={`${o.n} việc của bạn cần làm${o.late ? ` (${o.late} quá hạn)` : ''}`}>{o.n}</span> : null
  }
  const cats = project.categories
  const nav = (id, v) => go(`/projects/${project.id}/work/${id}${v ? `?view=${encodeURIComponent(v)}` : ''}`)
  const current = moduleId || 'home'

  useEffect(() => {
    if (current === 'grades') {
      nav('exams', 'Xét bằng Rennes')
    }
    if (current === 'gl_experts') go(`/projects/${project.id}/progress`) // link cũ: nhóm chuyên gia đã chuyển sang tab Tiến độ
  }, [current])

  const qs = new URLSearchParams(window.location.hash.split('?')[1] || '')
  const taskId = qs.get('task')
  const task = taskId && state.tasks.find((t) => t.id === taskId)
  const configuredModules = getProjectConfiguredModules(project)
  const allowedModules = configuredModules.filter((m) => canAccessModule(me, m.id, project))
  // số việc CỦA TÔI còn mở: tính theo hạng mục của việc; mở mục nào thấy đúng danh sách đó
  const myOpen = state.tasks.filter((t) => t.projectId === project.id && !t.isStream && t.status !== 'done' && t.assigneeIds.includes(me.id))
  const byMod = {}
  myOpen.forEach((t) => { const k = moduleOfTask(t, allowedModules); if (k) (byMod[k] ||= []).push(t) })
  const todo = {}
  Object.entries(byMod).forEach(([k, l]) => { todo[k] = { n: l.length, late: l.filter(isOverdue).length } })
  const hasOps = isRennesProject(project) // mục 11 "Quản trị vận hành"
  const myOps = hasOps ? myOpen.filter(isOpsTask) : []
  if (myOps.length) todo.ops = { n: myOps.length, late: myOps.filter(isOverdue).length }
  if (current === 'gl_experts') return null
  const isAllowedCurrent = current === 'home' || current === 'grades' || (current === 'ops' && hasOps) || (current === 'report' ? canAccessModule(me, 'report', project) : allowedModules.some((m) => m.id === current))

  return (
    <>
    {task && <ApproveBar task={task} />}
    {task && <TaskBar task={task} onClose={() => nav(current)} />}
    <div className="ws">
      <aside className="ws-nav card">
        <button className={cx('ws-link', current === 'home' && 'on')} onClick={() => nav('home')}><L.UserCheck size={16} /><span className="grow">Việc của tôi</span>{myOpen.length > 0 && <span className={cx('n', 'todo', myOpen.some(isOverdue) && 'late')} title={`${myOpen.length} việc của bạn đang mở`}>{myOpen.length}</span>}</button>
        {allowedModules.map((m) => {
          const c = cats.find((x) => x.id === m.cat)
          const openDocComments = m.id === 'docs'
            ? items.filter((x) => x.module === 'docs').reduce((sum, it) => sum + (it.docComments || []).filter((c) => !c.resolved).length, 0)
            : 0
          const isActive = current === m.id || (m.id === 'gl_docs' && current === 'gl_legal_lib') || (m.id === 'gl_meetings' && current === 'gl_trips') || (m.id === 'exams' && current === 'grades')
          const totalCount = m.id === 'gl_docs'
            ? count('gl_docs') + count('gl_legal_lib')
            : m.id === 'gl_meetings'
            ? count('gl_meetings') + count('gl_trips')
            : m.id === 'exams'
            ? count('exams') + count('grades')
            : count(m.id)
          return (
            <button key={m.id} className={cx('ws-link', isActive && 'on')} onClick={() => nav(m.id)}>
              <span className="ws-no">{c?.no || '··'}</span><Icon name={m.icon} size={16} /><span className="grow ellipsis" title={`${m.name} · ${totalCount} ${m.item}`}>{m.name}</span>
              {openDocComments > 0 && (
                <span className="badge" style={{ background: '#b45309', color: '#fff', fontSize: 10, fontWeight: 700, padding: '1px 5px', borderRadius: 9, marginRight: 4 }} title={`${openDocComments} góp ý văn bản cần xử lý`}>
                  {openDocComments}
                </span>
              )}
              <Badge id={m.id} />
            </button>
          )
        })}
        {canAccessModule(me, 'report', project) && !isConsultingProject(project) && (
          <button className={cx('ws-link', current === 'report' && 'on')} onClick={() => nav('report')}>
            <span className="ws-no">10</span><L.FileBarChart size={16} /><span className="grow">Báo cáo tổng hợp</span><Badge id="report" />
          </button>
        )}
        {hasOps && (
          <button className={cx('ws-link', current === 'ops' && 'on')} onClick={() => nav('ops')}>
            <span className="ws-no">11</span><L.ClipboardList size={16} /><span className="grow ellipsis">Quản trị vận hành</span><Badge id="ops" />
          </button>
        )}
      </aside>
      <section className="ws-main">
        {!isAllowedCurrent ? (
          <div className="card card-pad empty" style={{ padding: '50px 20px', textAlign: 'center' }}>
            <L.ShieldAlert size={48} color="#c62828" style={{ display: 'block', margin: '0 auto 12px' }} />
            <h3 style={{ margin: '0 0 8px' }}>Truy cập bị giới hạn theo vai trò</h3>
            <p className="muted small" style={{ maxWidth: 480, margin: '0 auto 16px', lineHeight: 1.5 }}>
              Vai trò của bạn trong dự án <b>{project.name}</b> là <b>{getRoleConfig(getUserProjectRole(project, me), project).viName}</b>. Phân hệ <b>"{MODULE[current]?.name || current}"</b> chưa được mở quyền truy cập cho vai trò này trong mục Cài đặt của dự án.
            </p>
            <button className="btn sm primary" onClick={() => nav('home')}>Quay lại Bàn làm việc</button>
          </div>
        ) : (
          <ErrorBoundary>
            {current === 'home' && <MyTasks key={project.id} project={project} />}
            {current !== 'home' && byMod[current]?.length > 0 && <MyModuleTasks tasks={byMod[current]} />}
            {current === 'report' && <Report project={project} items={items} />}
            {current === 'ops' && <OpsView project={project} />}
            {current === 'lecturers' ? (
              <CurriculumView
                project={project}
                items={items.filter((x) => x.module === 'lecturers')}
                onOpenDocStudio={setDocStudio}
                onOpenFlightWorkflow={() => setFlightWorkflowOpen(true)}
              />
            ) : (
              MODULE[current] && <ModuleView key={current + (qs.get('view') || '') + (task?.id || '')} project={project} m={MODULE[current]} initialView={qs.get('view')} task={task} items={items.filter((x) => x.module === current)} onOpenDocStudio={setDocStudio} onOpenFlightWorkflow={() => setFlightWorkflowOpen(true)} />
            )}
            {!MODULE[current] && !['home', 'report', 'lecturers', 'ops'].includes(current) && (
              <div className="card empty" style={{ padding: 40, textAlign: 'center' }}>
                <Empty icon="FolderX" text={`Phân hệ "${current}" chưa được khởi tạo hoặc không khả dụng.`} />
                <button className="btn sm primary" style={{ marginTop: 12 }} onClick={() => nav('home')}>
                  Về Việc của tôi
                </button>
              </div>
            )}
          </ErrorBoundary>
        )}
      </section>
    </div>
    {docStudio && (
      <ErrorBoundary>
        <DocTemplateStudio initialTemplate={docStudio.template} initialItem={docStudio.item} project={project} onClose={() => setDocStudio(null)} />
      </ErrorBoundary>
    )}
    {flightWorkflowOpen && (
      <ErrorBoundary>
        <FlightLogisticsWorkflow project={project} onClose={() => setFlightWorkflowOpen(false)} onOpenDocStudio={setDocStudio} />
      </ErrorBoundary>
    )}
    </>
  )
}


/* Thanh duyệt cho quản lý khi việc đang Chờ duyệt (dùng trong trang sản phẩm) */
export function ApproveBar({ task, compact }) {
  const { state, me, updateTask } = useStore()
  const toast = useToast()
  const p = state.projects.find((x) => x.id === task?.projectId)
  if (!task || task.status !== 'review' || projectRole(p, me) !== 'manager') return null
  const who = task.assigneeIds.map((id) => state.users.find((u) => u.id === id)?.name).filter(Boolean).join(', ')
  const approve = () => { updateTask(task.id, { status: 'done' }); toast('Đã duyệt hoàn thành') }
  const reject = () => {
    const note = prompt('Nội dung cần chỉnh sửa (gửi cho người phụ trách):')
    if (note && note.trim()) { updateTask(task.id, { status: 'doing' }, { returnNote: note.trim() }); toast('Đã trả lại để chỉnh sửa') }
  }
  return (
    <div className={cx('approve-bar', compact && 'compact')}>
      <L.BadgeCheck size={20} />
      <div className="grow" style={{ minWidth: 0 }}>
        <b>Chờ bạn duyệt</b>
        <div className="small">{who ? who + ' đã gửi duyệt' : 'Đã gửi duyệt'} · “{taskTitle(task)}”. Kiểm tra sản phẩm bên dưới.</div>
      </div>
      <button className="btn success" onClick={approve}><L.Check size={16} />Duyệt hoàn thành</button>
      <button className="btn" onClick={reject}><L.Undo2 size={16} />Yêu cầu chỉnh sửa</button>
    </div>
  )
}

/* Thanh "Đang thực hiện" khi mở bàn làm việc từ một công việc */
function TaskBar({ task, onClose }) {
  const { state, me, updateTask } = useStore()
  const { openTask } = useUI()
  const toast = useToast()
  const parent = task.parentId && state.tasks.find((x) => x.id === task.parentId)
  const ck = task.checklist || []
  const mine = task.assigneeIds.includes(me.id)
  const d = task.dueDate ? daysUntil(task.dueDate) : null
  const setS = (s, msg) => { updateTask(task.id, { status: s }); toast(msg) }
  const ST = { todo: 'Chưa bắt đầu', doing: 'Đang thực hiện', review: 'Chờ duyệt', done: 'Hoàn thành' }
  const [showCk, setShowCk] = useState(ck.length > 0 && task.status !== 'done')
  const canTick = mine || projectRole(state.projects.find((p) => p.id === task.projectId), me) === 'manager'
  const tick = (i) => {
    const next = ck.map((x, j) => (j === i ? { ...x, done: !x.done } : x))
    const patch = { checklist: next }
    if (task.status === 'todo' && next.some((x) => x.done)) patch.status = 'doing' // tick bước đầu tiên → tự chuyển Đang thực hiện
    updateTask(task.id, patch)
    if (next.every((x) => x.done) && task.status === 'doing') toast('Đã xong mọi bước – bấm “Gửi duyệt” để quản lý duyệt')
  }
  return (
    <div className="taskbar">
      <L.Hammer size={18} />
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="small" style={{ opacity: .85 }}>Đang thực hiện{parent ? ' · ' + parent.title : ''}</div>
        <b className="ellipsis" style={{ display: 'block' }}>{taskTitle(task)}</b>
      </div>
      <span className="tb-chip">{ST[task.status]}</span>
      {d != null && task.status !== 'done' && <span className={cx('tb-chip', d < 0 && 'late')}><L.CalendarClock size={13} />{d < 0 ? `Quá hạn ${-d} ngày` : d === 0 ? 'Hạn hôm nay' : `Còn ${d} ngày`}</span>}
      {ck.length > 0 && <button type="button" className={cx('tb-chip', showCk && 'on')} onClick={() => setShowCk(!showCk)} title="Hiện / ẩn các bước"><L.CheckSquare size={13} />{ck.filter((x) => x.done).length}/{ck.length} bước<L.ChevronDown size={13} style={{ transform: showCk ? 'rotate(180deg)' : 'none' }} /></button>}
      {mine && task.status === 'todo' && <button className="btn sm accent" onClick={() => setS('doing', 'Đã bắt đầu thực hiện')}><L.Play size={14} />Bắt đầu</button>}
      {mine && task.status === 'doing' && <button className="btn sm accent" onClick={() => setS('review', 'Đã gửi duyệt cho quản lý')}><L.Send size={14} />Gửi duyệt</button>}
      <button className="btn sm" onClick={() => openTask(task.id)}><L.MessagesSquare size={14} />Chi tiết & trao đổi</button>
      <button className="iconbtn" style={{ color: '#fff' }} onClick={onClose} aria-label="Đóng"><L.X size={16} /></button>
      {showCk && ck.length > 0 && (
        <div className="tb-ck">
          {ck.map((x, i) => (
            <label key={i} className={cx('check', x.done && 'done')}>
              <input type="checkbox" checked={!!x.done} disabled={!canTick} onChange={() => tick(i)} />
              <span className="grow">{i + 1}. {x.text}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  )
}

/* Việc thuộc phân hệ nào: theo hạng mục (c10 → Báo cáo tổng hợp) */
function moduleOfTask(t, mods) {
  if (t.categoryId === 'c10') return 'report'
  return mods.find((m) => m.cat === t.categoryId)?.id || null
}

/* Danh sách việc của tôi ngay trong phân hệ – giải thích con số trên menu */
function MyModuleTasks({ tasks }) {
  const { openTask } = useUI()
  const list = [...tasks].sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'))
  return (
    <div className="card" style={{ padding: '10px 14px', marginBottom: 12 }}>
      <b style={{ fontSize: 13 }}>Việc của bạn trong mục này ({list.length})</b>
      <div style={{ maxHeight: 190, overflowY: 'auto', marginTop: 4 }}>
        {list.map((t) => (
          <button key={t.id} type="button" className="mytask-row" onClick={() => openTask(t.id)}>
            <StatusCircle status={t.status} size={16} />
            <span className="grow ellipsis">{taskTitle(t)}</span>
            <span className={cx('small', isOverdue(t) ? 'late' : 'faint')}>{t.dueDate ? fmtDate(t.dueDate) : 'Chưa có hạn'}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

const WINDOW_DAYS = 5
function recentAndDue(tasks) {
  const from = addDays(-WINDOW_DAYS)
  const to = addDays(WINDOW_DAYS)
  return {
    done: tasks.filter((t) => t.status === 'done' && t.completedAt && toISODate(t.completedAt) >= from)
      .sort((a, b) => b.completedAt.localeCompare(a.completedAt)),
    due: tasks.filter((t) => t.status !== 'done' && t.dueDate && t.dueDate <= to) // gồm cả việc đã quá hạn
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
  }
}

function BoardTasks({ title, list, users, done }) {
  const { openTask } = useUI()
  return (
    <div className={cx('bt-col', !list.length && 'none')}>
      <div className="small faint" style={{ fontSize: 11, fontWeight: 600 }}>{title} ({list.length})</div>
      <div style={{ maxHeight: 112, overflowY: 'auto' }}>
        {list.map((t) => {
          const who = (t.assigneeIds || []).map((i) => users.find((u) => u.id === i)).filter(Boolean)
          const left = done ? null : daysUntil(t.dueDate)
          return (
            <button key={t.id} type="button" className="mytask-row" title={taskTitle(t)} onClick={(e) => { e.stopPropagation(); openTask(t.id) }}>
              <span className="grow ellipsis">{taskTitle(t)}</span>
              <span className={cx('small', !done && left < 0 ? 'late' : 'faint')}>{done ? fmtDate(toISODate(t.completedAt)).slice(0, 5) : left < 0 ? `Quá ${-left} ngày` : left === 0 ? 'Hôm nay' : fmtDate(t.dueDate).slice(0, 5)}</span>
              {who.length ? <AvatarStack users={who} size={20} max={3} /> : <span className="small faint">Chưa giao</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/* ---------- Bảng phân hệ Bàn làm việc (đầu tab Tiến độ) ---------- */
export function ModuleBoard({ project }) {
  const { state, me } = useStore()
  const { go } = useUI()
  const [docStudio, setDocStudio] = useState(null)
  const [flightWorkflowOpen, setFlightWorkflowOpen] = useState(false)
  const [, setTick] = useState(0)
  useEffect(() => { const id = setInterval(() => setTick((n) => n + 1), 60000); return () => clearInterval(id) }, []) // qua ngày mới tự tính lại
  const items = state.items.filter((x) => x.projectId === project.id)
  const allowedModules = getProjectConfiguredModules(project).filter((m) => canAccessModule(me, m.id, project))
  const nav = (id) => go(`/projects/${project.id}/work/${id}`)
  const tasks = state.tasks.filter((t) => t.projectId === project.id && !t.isStream)
  const others = recentAndDue(tasks.filter((t) => !allowedModules.some((m) => m.id === moduleOfTask(t, allowedModules))))

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Tiêu đề sạch sẽ, không có ghi chú thừa hay trùng lặp */}
      <div className="row between" style={{ alignItems: 'center' }}>
        <h2 style={{ fontSize: 17, fontWeight: 700, margin: 0, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: 8 }}>
          <span>Phân hệ Bàn làm việc</span>
          <span className="badge" style={{ background: 'var(--teal-50)', color: 'var(--teal-800)', border: '1px solid var(--teal-200)', fontSize: 11.5, fontWeight: 700 }}>
            {allowedModules.length} phân hệ
          </span>
        </h2>
      </div>

      {/* Grid thẻ Bàn làm việc đồng nhất mọi dự án theo chuẩn Rennes Teal */}
      <div className="ws-grid">
        {allowedModules.map((m) => {
          const list = items.filter((x) => x.module === m.id)
          const c = project.categories.find((x) => x.id === m.cat)

          // Thống kê trạng thái
          const counts = {}
          if (m.id === 'gl_legal_lib') {
            const legCount = list.filter((x) => x.docGroup === 'Văn bản pháp lý các cấp' || getLegalRank(x) < 100).length
            counts['Văn bản pháp lý'] = legCount
            counts['Tài liệu tham khảo'] = list.length - legCount
          } else if (m.status) {
            list.forEach((r) => {
              const val = r[m.status]
              if (val) counts[val] = (counts[val] || 0) + 1
            })
          }
          const st = Object.entries(counts).slice(0, 4)

          const { done, due } = recentAndDue(tasks.filter((t) => moduleOfTask(t, allowedModules) === m.id))

          // Nút công cụ nhanh
          const customAction = m.id === 'docs' || m.id === 'gl_docs'
            ? { label: 'Mẫu biểu Word/PDF', icon: 'FileSignature', onClick: () => setDocStudio({ template: 'missionOrder' }) }
            : m.id === 'trips'
            ? { label: 'Điều phối vé máy bay', icon: 'PlaneTakeoff', onClick: () => setFlightWorkflowOpen(true) }
            : m.id === 'gl_trips'
            ? { label: 'Vé máy bay Pleiku', icon: 'PlaneTakeoff', onClick: () => setFlightWorkflowOpen(true) }
            : null

          return (
            <div key={m.id} className="card ws-card" onClick={() => nav(m.id)}>
              <div className="ws-card-main">
                {/* Header Thẻ: Icon vuông xanh Teal + Breadcrumb Mã/Danh mục + Tên phân hệ + Tổng số */}
                <div className="row between" style={{ alignItems: 'flex-start', marginBottom: 10 }}>
                  <div className="row" style={{ gap: 10, alignItems: 'center' }}>
                    <span className="ws-ic"><Icon name={m.icon} size={20} /></span>
                    <div>
                      <div className="small faint" style={{ fontSize: 11, fontWeight: 600 }} title={c?.name}>Mục {c?.no || '··'}</div>
                      <h3 style={{ fontSize: 15, fontWeight: 700, margin: '2px 0 0', color: 'var(--text)', lineHeight: 1.3 }}>
                        {m.name}
                      </h3>
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0, paddingLeft: 8 }}>
                    <div className="ws-count">{list.length}</div>
                    <div className="small faint" style={{ fontSize: 11 }}>{m.item || 'mục'}</div>
                  </div>
                </div>

                {/* Dòng Tag phân rã trạng thái */}
                {st.length > 0 && (
                  <div className="row wrap" style={{ gap: 6, margin: '8px 0 0' }}>
                    {st.map(([k, v]) => {
                      const [toneCol, toneBg] = TONE[STATUS_TONE[k] || 'muted'] || ['#5d7275', '#eef3f3']
                      return (
                        <span
                          key={k}
                          className="badge"
                          style={{
                            fontSize: 11,
                            padding: '2px 8px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            color: toneCol,
                            background: toneBg,
                            fontWeight: 500,
                          }}
                        >
                          <span>{k}:</span>
                          <b style={{ fontWeight: 700 }}>{v}</b>
                        </span>
                      )
                    })}
                  </div>
                )}

                <div className="ws-highlights-box">
                  <BoardTasks title="Đã xong · 5 ngày qua" list={done} users={state.users} done />
                  <BoardTasks title="Cần xong · 5 ngày tới" list={due} users={state.users} />
                </div>
              </div>

              {/* Chân Thẻ: Công cụ nhanh (nếu có) + Nút Mở phân hệ */}
              <div className="row between" style={{ marginTop: 10, paddingTop: 8, borderTop: '1px solid var(--border)', alignItems: 'center' }}>
                {customAction ? (
                  <button
                    type="button"
                    className="btn sm"
                    style={{
                      fontSize: 11,
                      padding: '3px 8px',
                      background: 'var(--teal-50)',
                      color: 'var(--teal-800)',
                      borderColor: 'var(--teal-200)',
                      fontWeight: 600,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                    onClick={(e) => {
                      e.stopPropagation()
                      customAction.onClick()
                    }}
                  >
                    <Icon name={customAction.icon} size={13} />
                    {customAction.label}
                  </button>
                ) : <div />}
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: 'var(--teal-700)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 3,
                    marginLeft: 'auto',
                  }}
                >
                  Mở phân hệ <L.ChevronRight size={14} />
                </span>
              </div>
            </div>
          )
        })}
        {(others.done.length > 0 || others.due.length > 0) && (
          <div className="card ws-card" style={{ cursor: 'default' }}>
            <div className="ws-card-main">
              <h3 style={{ fontSize: 15, margin: '0 0 10px' }}>Công việc khác</h3>
              <div className="ws-highlights-box">
                <BoardTasks title="Đã xong · 5 ngày qua" list={others.done} users={state.users} done />
                <BoardTasks title="Cần xong · 5 ngày tới" list={others.due} users={state.users} />
              </div>
            </div>
          </div>
        )}
      </div>
      {docStudio && <ErrorBoundary><DocTemplateStudio initialTemplate={docStudio.template} initialItem={docStudio.item} project={project} onClose={() => setDocStudio(null)} /></ErrorBoundary>}
      {flightWorkflowOpen && <ErrorBoundary><FlightLogisticsWorkflow project={project} onClose={() => setFlightWorkflowOpen(false)} onOpenDocStudio={setDocStudio} /></ErrorBoundary>}
    </div>
  )
}

/* ---------- Phân loại Chi phí & Hỗ trợ hiển thị dạng Card ---------- */
// Gom khoản chi theo ĐỢT công tác (mỗi đợt 1 giảng viên; 1 giảng viên có thể nhiều đợt) + nhóm "Chi phí chung"
const FUND_GROUPS = [
  ['Hoạt động chương trình', 'Hoạt động chương trình 2026', 'Chi từ quỹ Đề án cho hoạt động chung của chương trình'],
  ['Cải tạo Khoa – Giai đoạn 1', 'Cải tạo Khoa Tài chính – Giai đoạn 1', 'Thực chi và phần nhận tài trợ'],
  ['Cải tạo Khoa – Giai đoạn 2', 'Cải tạo Khoa Tài chính – Giai đoạn 2', 'Thực chi và phần nhận tài trợ'],
]
export function expenseTripGroups(rows, items = [], withEmptyTrips = false) {
  const pid = rows[0]?.projectId
  const trips = items.filter((x) => x.module === 'trips' && (rows.some((r) => r.tripId === x.id) || (withEmptyTrips && x.projectId === pid && x.status !== 'Hủy')))
    .sort((a, b) => (a.teachFrom || a.departAt || '').localeCompare(b.teachFrom || b.departAt || ''))
  const nthOf = {}
  const totalOf = trips.reduce((a, t) => { a[t.lecturer] = (a[t.lecturer] || 0) + 1; return a }, {})
  return [
    ...trips.map((t) => {
      nthOf[t.lecturer] = (nthOf[t.lecturer] || 0) + 1
      const many = totalOf[t.lecturer] > 1
      const when = t.teachFrom ? `${fmtDate(t.teachFrom).slice(0, 5)} – ${fmtDate(t.teachTo || t.teachFrom)}` : ''
      return {
        key: t.id, kind: 'trip',
        title: `${t.teachFrom ? `Đợt ${fmtDate(t.teachFrom).slice(3)} · ` : ''}${titled(t.lecturer) || 'Giảng viên'}${many ? ` (đợt ${nthOf[t.lecturer]}/${totalOf[t.lecturer]})` : ''}`,
        sub: [t.course, when].filter(Boolean).join(' · '),
        rows: rows.filter((r) => r.tripId === t.id),
      }
    }).reverse(), // đợt mới nhất lên trên (số thứ tự "đợt n/m" vẫn đếm theo thời gian)
    // khoản không thuộc đoàn: gom theo "Nhóm chi" (Thu – Chi Đề án), còn lại vào Chi phí chung
    ...[...FUND_GROUPS, ['', 'Chi phí chung', 'Không gắn với đợt công tác nào: in ấn hồ sơ, văn phòng phẩm, chi phí vận hành']].map(([fund, title, sub]) => ({
      key: 'fund:' + (fund || 'common'), kind: 'common', title, sub,
      rows: rows.filter((r) => (!r.tripId || !trips.some((t) => t.id === r.tripId)) && (fund ? r.fund === fund : !FUND_GROUPS.some(([f]) => f === r.fund))),
    })),
  ].filter((g) => g.rows.length > 0 || (withEmptyTrips && g.kind === 'trip'))
}
const sumByCur = (rows) => Object.entries(rows.reduce((a, r) => { const c = r.currency || 'VND'; a[c] = (a[c] || 0) + (+r.amount || 0); return a }, {}))
  .map(([c, v]) => `${v.toLocaleString('vi-VN')} ${c === 'VND' ? 'đ' : c}`).join(' · ')

export function getExpenseGroup(r) {
  const cat = (r?.category || '').toLowerCase()
  const item = (r?.item || '').toLowerCase()
  const payee = (r?.payee || '').toLowerCase()
  const note = (r?.note || '').toLowerCase()
  const text = `${cat} ${item} ${payee} ${note}`

  if (
    cat.includes('thù lao') ||
    cat.includes('vé máy bay') ||
    cat.includes('khách sạn') ||
    cat.includes('ăn uống') ||
    cat.includes('đi lại') ||
    text.includes('giảng viên') ||
    text.includes('thù lao') ||
    text.includes('vé máy bay') ||
    text.includes('khách sạn') ||
    text.includes('sinh hoạt phí') ||
    text.includes('ăn ở') ||
    text.includes('lưu trú') ||
    text.includes('gs.') ||
    text.includes('giáo sư') ||
    text.includes('tavera') ||
    text.includes('poutineau') ||
    text.includes('martin') ||
    text.includes('rondeau')
  ) {
    return 'teaching'
  }
  return 'operations'
}

export function isItemPending(m, r) {
  if (!r) return false
  if (m?.id === 'expenses') {
    // ô trạng thái trống (file gốc không ghi) → không tự xếp vào "Cần xử lý"
    return (!!r.status && !['Đã chi', 'Đã quyết toán'].includes(r.status)) || (r.checks || []).some((c) => !c.done)
  }
  if (m?.id === 'docs' || m?.id === 'gl_docs') {
    return (
      (!!r.status && !['Đã ký', 'Đã ban hành', 'Đã gửi', 'Đã phúc đáp', 'Đã lưu', 'Đang có hiệu lực', 'Hết hiệu lực', 'Hoàn thiện'].includes(r.status)) ||
      (r.signers || []).some((c) => !c.done) ||
      (r.docComments || []).some((c) => !c.resolved)
    )
  }
  if (m?.id === 'exams') {
    return !['Đã có kết quả', 'Hủy'].includes(r.status)
  }
  if (m?.pending) return Boolean(m.pending(r))
  if (r.status) {
    const s = String(r.status).toLowerCase()
    if (['hoàn thành', 'đã hoàn thành', 'đã xong', 'đã chi', 'đã quyết toán', 'đã ký', 'đã ban hành', 'đã gửi', 'đã có kết quả'].includes(s)) return false
    return true
  }
  return false
}

export function sortItemsPendingFirst(list, m) {
  return [...list].sort((a, b) => {
    const pendA = isItemPending(m, a) ? 1 : 0
    const pendB = isItemPending(m, b) ? 1 : 0
    if (pendA !== pendB) return pendB - pendA // Cần xử lý (1) lên đầu, Đã xong (0) xuống dưới
    if (m?.sort) return m.sort(a, b)
    const dateA = a.date || a.updatedAt || a.createdAt || ''
    const dateB = b.date || b.updatedAt || b.createdAt || ''
    return dateB.localeCompare(dateA)
  })
}

/* Vòng tròn trạng thái trên card (giống vòng trạng thái công việc): rỗng → 1 phần → gần đầy → đầy ✓.
   Mức độ suy từ vị trí trạng thái trong danh sách lựa chọn của phân hệ; chưa ghi trạng thái → vòng nét đứt. */
const STOP = ['Hủy', 'Từ chối', 'Hết hiệu lực']
function CardStatus({ mid, r, isDone }) {
  const m = MODULE[mid]
  const v = m?.status ? r[m.status] : ''
  if (!m?.status) return <StatusCircle status={isDone ? 'done' : 'todo'} size={20} />
  if (!v) return <span className="scircle" title="Chưa ghi trạng thái" style={{ width: 20, height: 20, flexShrink: 0 }}><svg width="20" height="20" viewBox="0 0 20 20"><circle cx="10" cy="10" r="8.5" fill="none" stroke="#9fb0b2" strokeWidth="1.6" strokeDasharray="3 2.6" /></svg></span>
  if (isDone) return <StatusCircle status="done" size={20} title={v} />
  if (STOP.includes(v)) return <span title={v} style={{ display: 'inline-flex', flexShrink: 0 }}><L.XCircle size={20} color="#c62828" /></span>
  const opts = ((m.fields || []).find((f) => f.k === m.status)?.options || []).filter((o) => !STOP.includes(o))
  const pos = opts.length > 1 ? Math.max(0, opts.indexOf(v)) / (opts.length - 1) : 0
  const st = pos >= 1 ? 'done' : pos >= 0.6 ? 'review' : pos > 0 ? 'doing' : 'todo'
  return <StatusCircle status={st} size={20} title={v} />
}

/* ===== Chi phí: gom các khoản giống nhau / lặp lại vào một thẻ ===== */
const EXP_DONE = ['Đã chi', 'Đã quyết toán']
function bundleExpenses(list) {
  const map = new Map()
  list.forEach((r) => { const k = r.category || 'Khác'; if (!map.has(k)) map.set(k, []); map.get(k).push(r) })
  return [...map].map(([cat, rs]) => ({ cat, rows: [...rs].sort((a, b) => (b.date || '').localeCompare(a.date || '')) }))
    .sort((a, b) => b.rows.length - a.rows.length || a.cat.localeCompare(b.cat, 'vi'))
}
const monthOf = (d) => (d ? fmtDate(d).slice(3) : '')
function ExpenseBundleCard({ b, onOpen }) {
  const paid = b.rows.filter((r) => EXP_DONE.includes(r.status))
  const rest = b.rows.filter((r) => !EXP_DONE.includes(r.status))
  const dates = b.rows.map((r) => r.date).filter(Boolean).sort()
  const span = dates.length ? (monthOf(dates[0]) === monthOf(dates[dates.length - 1]) ? monthOf(dates[0]) : `${monthOf(dates[0])} – ${monthOf(dates[dates.length - 1])}`) : ''
  const allDone = rest.length === 0
  return (
    <div className={cx('ws-item-card', allDone && 'is-done')} onClick={onOpen} title="Bấm để xem từng khoản và thêm khoản mới" style={{ cursor: 'pointer' }}>
      <div className="wc-head">
        <span style={{ display: 'inline-flex', flexShrink: 0 }}><L.Layers size={20} color="var(--teal-700)" /></span>
        <div className="grow" style={{ minWidth: 0 }}>
          <b className="wc-title">{b.cat}</b>
          <div className="wc-sub">{[`${b.rows.length} khoản`, span].filter(Boolean).join(' · ')}</div>
        </div>
        {allDone ? <Pill v="Đã chi" /> : <span className="chip" style={{ background: '#fff4e0', color: '#b45309', fontSize: 11.5, fontWeight: 700 }}>{rest.length} chưa chi</span>}
      </div>
      <div className="wc-line" style={{ alignItems: 'baseline' }}>
        <span className="small muted">Tổng đã chi</span>
        <b className="grow" style={{ textAlign: 'right', fontSize: 20 }}>{sumByCur(paid) || '0 đ'}</b>
      </div>
      {rest.length > 0 && <div className="small muted" style={{ textAlign: 'right' }}>Chưa chi / chưa ghi trạng thái: {sumByCur(rest) || '—'}</div>}
    </div>
  )
}
function ExpenseBundleModal({ b, group, m, onOpen, onClose }) {
  const fund = group.key.startsWith('fund:') && group.key !== 'fund:common' ? group.key.slice(5) : ''
  const add = () => { onClose(); onOpen({ ...newItem(m), category: b.cat === 'Khác' ? '' : b.cat, fund }) }
  return (
    <Modal title={`${b.cat} · ${group.title}`} onClose={onClose} width="min(760px, 94vw)">
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
        <div><b style={{ fontSize: 18 }}>{sumByCur(b.rows.filter((r) => EXP_DONE.includes(r.status))) || '0 đ'}</b> <span className="small muted">đã chi · {b.rows.length} khoản</span></div>
        <button type="button" className="btn primary ws-act" onClick={add} title="Thêm khoản chi" aria-label="Thêm khoản chi"><L.Plus size={20} /></button>
      </div>
      <div className="card tbl-wrap">
        <table className="tbl">
          <thead><tr><th>Ngày</th><th>Nội dung</th><th>Người nhận</th><th style={{ textAlign: 'right' }}>Số tiền</th><th>Trạng thái</th></tr></thead>
          <tbody>
            {b.rows.map((r) => (
              <tr key={r.id} className="click" onClick={() => { onClose(); onOpen(r) }}>
                <td className="nowrap">{r.date ? fmtDate(r.date) : '—'}</td>
                <td>{r.item || '—'}</td>
                <td>{r.payee || '—'}</td>
                <td style={{ textAlign: 'right', fontWeight: 700 }} className="nowrap">{sumByCur([r]) || '—'}</td>
                <td>{r.status ? <Pill v={r.status} /> : <span className="faint">—</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Modal>
  )
}

/* ===== Chi phí: tab Thống kê theo năm ===== */
function ExpenseStats({ rows, items }) {
  const tripOf = (r) => items.find((x) => x.id === r.tripId)
  const yearOf = (r) => (r.date || r.paidAt || tripOf(r)?.teachFrom || tripOf(r)?.departAt || '').slice(0, 4) || 'Chưa rõ'
  const years = [...new Set(rows.map(yearOf))].sort()
  const groups = expenseTripGroups(rows, items)
  const byCat = [...new Set(rows.map((r) => r.category || 'Khác'))].map((c) => ({ title: c, rows: rows.filter((r) => (r.category || 'Khác') === c) }))
  const total = (rs) => rs.reduce((a, r) => { const c = r.currency || 'VND'; a[c] = (a[c] || 0) + (+r.amount || 0); return a }, {})
  const fmt = (o) => { const e = Object.entries(o); return e.length ? e.map(([c, v]) => <div key={c}>{v.toLocaleString('vi-VN')} {c === 'VND' ? 'đ' : c}</div>) : <span className="faint">—</span> }
  const sortBig = (list) => [...list].sort((a, b) => (total(b.rows).VND || 0) - (total(a.rows).VND || 0))
  const Table = ({ title, icon, list }) => !list.length ? null : (
    <div className="card tbl-wrap" style={{ marginBottom: 16 }}>
      <div className="row" style={{ gap: 8, padding: '12px 14px', borderBottom: '1px solid var(--border)' }}>{icon}<b>{title}</b></div>
      <table className="tbl">
        <thead><tr><th>Nhóm</th>{years.map((y) => <th key={y} style={{ textAlign: 'right' }}>{y}</th>)}<th style={{ textAlign: 'right' }}>Tổng</th></tr></thead>
        <tbody>
          {sortBig(list).map((g) => (
            <tr key={g.key || g.title}>
              <td><b>{g.title}</b><div className="small muted">{g.rows.length} khoản{g.sub ? ` · ${g.sub}` : ''}</div></td>
              {years.map((y) => <td key={y} style={{ textAlign: 'right' }}>{fmt(total(g.rows.filter((r) => yearOf(r) === y)))}</td>)}
              <td style={{ textAlign: 'right', fontWeight: 800 }}>{fmt(total(g.rows))}</td>
            </tr>
          ))}
        </tbody>
        <tfoot><tr><td><b>Cộng</b></td>{years.map((y) => <td key={y} style={{ textAlign: 'right', fontWeight: 800 }}>{fmt(total(list.flatMap((g) => g.rows).filter((r) => yearOf(r) === y)))}</td>)}<td style={{ textAlign: 'right', fontWeight: 800 }}>{fmt(total(list.flatMap((g) => g.rows)))}</td></tr></tfoot>
      </table>
    </div>
  )
  if (!rows.length) return <div className="card" style={{ padding: 24, textAlign: 'center' }}><span className="muted">Chưa có khoản chi nào để thống kê.</span></div>
  return (
    <div>
      <div className="row" style={{ gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
        {years.map((y) => <div key={y} className="card" style={{ padding: '10px 16px' }}><div className="small muted">Năm {y}</div><b style={{ fontSize: 18 }}>{fmt(total(rows.filter((r) => yearOf(r) === y)))}</b></div>)}
      </div>
      <Table title="Theo loại chi (vé máy bay, khách sạn, thù lao, in ấn…)" icon={<L.Tag size={16} color="var(--teal-700)" />} list={byCat} />
      <Table title="Theo đợt công tác" icon={<L.Plane size={16} color="var(--teal-700)" />} list={groups.filter((g) => g.kind === 'trip')} />
      <Table title="Theo nhóm chi (hoạt động chương trình, cải tạo Khoa…)" icon={<L.Briefcase size={16} color="var(--teal-700)" />} list={groups.filter((g) => g.kind !== 'trip')} />
    </div>
  )
}

function ExpenseCard({ r, isDone, onOpen }) {
  const checkCount = r.checks?.length || 0
  const doneChecks = r.checks ? r.checks.filter((c) => c.done).length : 0

  return (
    <div className={cx('ws-item-card', isDone && 'is-done')} onClick={() => onOpen(r)} title="Bấm để xem chi tiết / duyệt chi">
      <div className="wc-head">
        <CardStatus mid={'expenses'} r={r} isDone={isDone} />
        <div className="grow" style={{ minWidth: 0 }}>
          <b className="wc-title">{r.item || 'Khoản chi'}</b>
          <div className="wc-sub">{[r.category, r.date ? fmtDate(r.date) : null].filter(Boolean).join(' · ') || '—'}</div>
        </div>
        {r.status ? <Pill v={r.status} /> : null}
      </div>

      <div className="wc-line">
        <L.User size={16} color="var(--teal-700)" />
        <div className="grow row" style={{ minWidth: 0, gap: 10 }}>
          <div className="grow ellipsis" style={{ minWidth: 0 }}><span className="small muted">Chi: </span><b className="ellipsis" style={r.payer ? { color: 'var(--orange-600)' } : undefined}>{r.payer || 'UEH'}</b></div>
          <div className="grow ellipsis" style={{ minWidth: 0 }}><span className="small muted">Nhận: </span><b className="ellipsis">{r.payee || '—'}</b></div>
        </div>
      </div>

      <div className="wc-kv">
        <span>Chứng từ <b>{checkCount ? `${doneChecks}/${checkCount}` : (r.voucher || '—')}</b></span>
        <span>Hóa đơn <b style={{ fontFamily: 'monospace' }} title={r.invoiceNo}>{r.invoiceNo || '—'}</b></span>
      </div>

      <div className="wc-foot">
        <span className="small muted">Số tiền ({r.currency || 'VND'})</span>
        <b style={{ fontSize: 17, color: 'var(--teal-800)' }}>{money(r.amount) || 0}</b>
      </div>
    </div>
  )
}

function DocCard({ r, isDone, onOpen }) {
  const unresolvedComments = (r.docComments || []).filter((c) => !c.resolved).length
  const signerCount = r.signers?.length || 0
  const doneSigners = r.signers ? r.signers.filter((s) => s.done).length : 0
  const fileCount = r.files?.length || 0
  const { state } = useStore()
  const { openTask } = useUI()
  const works = worksOfDoc(state.tasks, r)
  const work = works[0]

  return (
    <div className={cx('ws-item-card', isDone && 'is-done')} onClick={() => onOpen(r)} title="Bấm để xem chi tiết / phê duyệt văn bản">
      <div className="wc-head">
        {work ? <StatusCircle status={work.status} size={20} title={STATUS[work.status].label} /> : <CardStatus mid={'docs'} r={r} isDone={isDone} />}
        <div className="grow" style={{ minWidth: 0 }}>
          <b className="wc-title">{r.title || 'Văn bản chưa đặt tên'}</b>
          <div className="wc-sub">{[r.docType, r.date ? fmtDate(r.date) : null].filter(Boolean).join(' · ') || '—'}</div>
        </div>
        {r.status ? <Pill v={r.status} /> : null}
      </div>

      {r.number && (
        <div className="wc-line" title="Số / ký hiệu văn bản">
          <L.Hash size={16} color="var(--teal-700)" />
          <div className="grow"><b style={{ fontFamily: 'monospace' }}>{r.number}</b></div>
        </div>
      )}
      {r.partner && (
        <div className="wc-line" title={'Đối tác / cơ quan liên quan: ' + r.partner}>
          <L.Building2 size={16} color="var(--orange-600)" />
          <div className="grow">{r.partner}</div>
        </div>
      )}

      {(signerCount > 0 || unresolvedComments > 0) && (
        <div className="wc-kv">
          <span>Trình ký <b>{signerCount ? `${doneSigners}/${signerCount}` : '—'}</b></span>
          <span>Góp ý mở <b style={unresolvedComments ? { color: '#b45309' } : undefined}>{unresolvedComments}</b></span>
        </div>
      )}

      {signerCount > 0 && (
        <div className="wc-row">
          <span className="muted">Chữ ký:</span>
          <span className="check-bar" style={{ width: 64 }}>
            <i style={{ width: `${(doneSigners / signerCount) * 100}%`, background: doneSigners === signerCount ? '#1e8a4c' : 'var(--teal-600)' }} />
          </span>
        </div>
      )}

      <div className="wc-foot">
        {unresolvedComments > 0
          ? <span className="badge" style={{ color: '#b45309', background: '#fff4e0' }}><L.MessageSquare size={12} />{unresolvedComments} góp ý</span>
          : <span />}
        {fileCount > 0 && (
          <span style={{ display: 'inline-flex', gap: 10 }}>
            {r.files.slice(0, 3).map((x, i) => (
              <button key={i} type="button" className="wc-files wc-filelink" title={x.name} onClick={(e) => { e.stopPropagation(); openFile(x).catch(() => alert('Không mở được file')) }}>
                <L.Paperclip size={13} />{/\.pdf$/i.test(x.name) ? 'PDF' : (x.name.split('.').pop() || 'file').toUpperCase()}
              </button>
            ))}
            {fileCount > 3 && <span className="wc-files">+{fileCount - 3}</span>}
          </span>
        )}
      </div>
    </div>
  )
}

// Ai phụ trách một hồ sơ: người được gán trên hồ sơ → người nhận việc gắn với hồ sơ → người phụ trách phân hệ
function OwnerPick({ r }) {
  const { state, saveItem } = useStore()
  const project = state.projects.find((p) => p.id === r.projectId)
  const mod = MODULE[r.module]
  if (!project || !mod) return null
  const people = (project.members || []).map((x) => state.users.find((u) => u.id === x.userId)).filter(Boolean)
  const linked = state.tasks.find((t) => t.projectId === project.id && t.status !== 'done' && t.links?.[mod.id] === r.id && t.assigneeIds?.length)
  const fallbackId = linked?.assigneeIds[0] || project.assistantAssignments?.[mod.cat] || project.categories.find((c) => c.id === mod.cat)?.ownerId
  const user = people.find((u) => u.id === (r.owner || fallbackId))
  return (
    <label className="owner-pick" onClick={(e) => e.stopPropagation()} title={r.owner ? 'Người được giao hồ sơ này' : linked ? 'Người nhận công việc gắn với hồ sơ' : 'Người phụ trách chung của phân hệ'}>
      {user ? <Avatar user={user} size={18} /> : <L.UserPlus size={14} />}
      <span>{user ? user.name : 'Chưa giao'}</span>
      <select aria-label="Người phụ trách" value={r.owner || ''} onChange={(e) => saveItem(project.id, r.module, { id: r.id, owner: e.target.value }, `người phụ trách ${mod.item}`)}>
        <option value="">Theo phân công chung</option>
        {people.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
      </select>
    </label>
  )
}

function ExamCard({ r, isDone, onOpen }) {
  return (
    <div className={cx('ws-item-card', isDone && 'is-done')} onClick={() => onOpen(r)} title="Bấm để xem chi tiết / điều phối kỳ thi">
      <div className="wc-head">
        <CardStatus mid={'exams'} r={r} isDone={isDone} />
        <div className="grow" style={{ minWidth: 0 }}>
          <b className="wc-title">{r.course || 'Kỳ thi'}</b>
          <div className="wc-sub">{[r.examType, r.date ? fmtDate(r.date) + (r.start ? ' · ' + r.start : '') : null].filter(Boolean).join(' · ') || '—'}</div>
        </div>
        <Pill v={r.status || 'Dự kiến'} />
      </div>

      <div className="wc-line">
        <L.DoorOpen size={16} color="var(--teal-700)" />
        <div className="grow"><b>{r.room ? 'Phòng ' + r.room : 'Chưa xếp phòng'}</b><div className="small muted">{[r.className, r.count ? r.count + ' SV' : null].filter(Boolean).join(' · ') || '—'}</div></div>
      </div>
      <div className="wc-line">
        <L.UserCheck size={16} color="var(--orange-600)" />
        <div className="grow"><b title={r.proctor ? 'Cán bộ coi thi: ' + r.proctor : undefined}>{r.proctor || 'Chưa phân công coi thi'}</b></div>
      </div>
      {r.violations && (
        <div className="wc-line">
          <L.TriangleAlert size={16} color="var(--orange-600)" />
          <div className="grow"><b title={r.violations}>Có sinh viên vi phạm quy chế thi</b></div>
        </div>
      )}

      <div className="wc-foot">
        <span className="small muted">Đề thi</span>
        {r.paperStatus ? <Pill v={r.paperStatus} /> : <span className="small faint">—</span>}
      </div>
    </div>
  )
}

function GenericItemCard({ r, isDone, m, onOpen, users }) {
  const titleVal = (m.title === 'fullName' && r.academicTitle ? personName(r) : r[m.title]) || '(Chưa đặt tên)'
  const fileCount = r.files?.length || 0

  return (
    <div className={cx('ws-item-card', isDone && 'is-done')} onClick={() => onOpen(r)} title={`Bấm để mở ${m.item}`}>
      <div className="wc-head">
        <CardStatus mid={m.id} r={r} isDone={isDone} />
        <div className="grow" style={{ minWidth: 0 }}>
          <b className="wc-title">{titleVal}</b>
          {m.date && r[m.date] && <div className="wc-sub">{fmtDate(String(r[m.date]).slice(0, 10))}</div>}
        </div>
        {m.status && r[m.status] && <Pill v={r[m.status]} />}
      </div>
      {!isDone && m.recordWork && <OwnerPick r={r} />}
      {r.note && <div className="small muted ellipsis" title={r.note}>{r.note}</div>}
      {fileCount > 0 && <div className="wc-foot"><span /><span className="wc-files"><L.Paperclip size={13} />{fileCount} file</span></div>}
    </div>
  )
}

function StudentCard({ r, isDone, onOpen }) {
  const phase2 = r.phase2 || (r.credits >= 60 ? 'Đủ điều kiện' : '—')
  // Nhãn có tiêu đề ngắn, màu theo trạng thái
  const Tag = ({ label, v }) => {
    const [c, bg] = TONE[STATUS_TONE[v] || 'muted']
    return <span className="badge" style={{ color: c, background: bg }}>{label}: {v}</span>
  }

  return (
    <div className={cx('ws-item-card', isDone && 'is-done')} onClick={() => onOpen(r)} title="Bấm để xem và sửa chi tiết sinh viên">
      <div className="wc-head">
        <CardStatus mid={'students'} r={r} isDone={isDone} />
        <div className="row" style={{ gap: 10, alignItems: 'center', minWidth: 0, flex: 1 }}>
          <span style={{ width: 38, height: 38, borderRadius: '50%', background: 'var(--teal-700)', color: '#fff', display: 'grid', placeItems: 'center', fontWeight: 700, fontSize: 13, flexShrink: 0 }}>{initials(r.fullName)}</span>
          <div style={{ minWidth: 0 }}>
            <b className="wc-title" title={r.fullName} style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.fullName}</b>
            <div className="wc-sub" title={[r.studentId, r.className, r.cohort, r.yearLevel].filter(Boolean).join(' · ')}>{[r.studentId, r.className].filter(Boolean).join(' · ')}</div>
          </div>
        </div>
        {r.academicStatus && <Pill v={r.academicStatus} />}
      </div>

      <div className="wc-line">
        <L.Mail size={16} color="var(--teal-700)" />
        <div className="grow"><b title={r.email}>{r.email || 'Chưa có email'}</b>{r.phone && <div className="small muted">{r.phone}</div>}</div>
      </div>
      <div className="wc-line">
        <L.Globe size={16} color="var(--orange-600)" />
        <div className="grow"><b title={r.rennesEmail}>{r.rennesEmail || 'Chưa có email Rennes'}</b>{(r.rennesId || r.lmsAccount) && <div className="small muted">{r.rennesId || r.lmsAccount}</div>}</div>
      </div>

      <div className="wc-kv">
        <span>Học phí <b>{r.tuitionPaid || r.tuitionAmount ? `${money(r.tuitionPaid || r.tuitionAmount)} ₫` : '—'}</b></span>
        <span>Tín chỉ <b>{r.credits ? `${r.credits} TC` : '—'}</b></span>
        <span>Tiếng Anh <b title={r.englishLevel}>{r.englishLevel || '—'}</b></span>
        <span>Chuẩn B2 <b>{r.b2Status || '—'}</b></span>
      </div>

      <div className="wc-tags">
        <Tag label="Học phí" v={r.tuitionStatus || '—'} />
        <Tag label="TK Rennes" v={r.accountStatus || '—'} />
        <Tag label="GĐ 2" v={phase2} />
      </div>
    </div>
  )
}

function TransferCard({ r, isDone, onOpen }) {
  const steps = r.steps || []
  const doneSteps = steps.filter((s) => s.done).length
  const totalEur = +r.studentCount * +r.feePerStudent || 0
  const debt = +r.debt || 0

  return (
    <div className={cx('ws-item-card', isDone && 'is-done')} onClick={() => onOpen(r)} title="Bấm để xem và sửa chi tiết đợt chuyển tiền">
      <div className="wc-head">
        <CardStatus mid={'transfers'} r={r} isDone={isDone} />
        <div className="grow" style={{ minWidth: 0 }}>
          <b className="wc-title">{r.term || 'Đợt chuyển tiền'}</b>
          <div className="wc-sub">{r.transferDate ? `Ngày chuyển ${fmtDate(r.transferDate)}` : `Đề nghị ${fmtDate(r.requestDate || todayStr())}`}</div>
        </div>
        <Pill v={r.status || 'Đề nghị'} />
      </div>

      <div className="wc-kv">
        <span>Số SV <b>{r.studentCount || 0}</b></span>
        <span>Phí/SV <b>€ {money(r.feePerStudent || 900)}</b></span>
        <span>Quy đổi <b>{r.fx ? money(totalEur * r.fx) + ' đ' : 'chưa có tỷ giá'}</b></span>
        <span>Công nợ <b style={{ color: debt > 0 ? 'var(--danger)' : 'var(--success)' }}>{debt > 0 ? `€ ${debt.toLocaleString('vi-VN')}` : 'Hết nợ'}</b></span>
      </div>
      {r.note && <div className="small muted ellipsis" title={r.note}>{r.note}</div>}

      <div className="wc-foot">
        <span className="small muted">Tổng chuyển (EUR)</span>
        <b style={{ fontSize: 17, color: 'var(--teal-800)' }}>€ {totalEur.toLocaleString('vi-VN')}</b>
      </div>
      {steps.length > 0 && <div className="wc-foot" style={{ marginTop: 0, paddingTop: 0 }}><span className="small muted">Quy trình</span><span className="small" style={{ fontWeight: 600 }}>{doneSteps}/{steps.length} bước</span></div>}
    </div>
  )
}

const mailTime = (s) => (s ? `${fmtDT(s)}` : 'Chưa rõ giờ')
function MailCard({ r, isDone, onOpen, onDelete }) {
  const p = mailParties(r)
  return (
    <div className="mail-card" onClick={() => onOpen(r)}>
      <div className="row between" style={{ gap: 8, alignItems: 'flex-start' }}>
        <b className="mail-subject" title={r.subject}>{r.subject}</b>
        {onDelete && <button type="button" className="iconbtn mail-del" aria-label="Xóa email" title="Xóa email" onClick={(e) => { e.stopPropagation(); onDelete(r) }}><L.Trash2 size={14} /></button>}
      </div>
      <div className="mail-line" title={p.from}><span>Từ</span>{p.from || 'Chưa ghi'}</div>
      <div className="mail-line" title={p.to}><span>Đến</span>{p.to || 'Chưa ghi'}</div>
      <div className="row between" style={{ marginTop: 6, gap: 8 }}>
        <span className="small faint">{mailTime(p.at)}</span>
        {isDone && !r.status ? null : <Pill v={r.status} />}
      </div>
    </div>
  )
}

function WorkspaceCardView({ m, rows, onOpen, users, isMgr, pendingOnly, totalCount, onClearPending, onDelete }) {
  const { state } = useStore()
  const [bundleSel, setBundleSel] = useState(null)
  if (!rows || rows.length === 0) {
    return (
      <div style={{ padding: '36px 16px', textAlign: 'center', background: '#fff', borderRadius: 12, border: '1px solid var(--border)' }}>
        <Empty
          icon={m.icon}
          text={pendingOnly ? `Không có ${m.item} nào cần xử lý` : `Không tìm thấy ${m.item} nào khớp`}
          action={pendingOnly && onClearPending && (
            <button type="button" className="btn sm accent" onClick={onClearPending} style={{ marginTop: 10 }}>
              Xem tất cả ({totalCount || 0})
            </button>
          )}
        />
      </div>
    )
  }

  // Chi phí & quyết toán: gom theo từng đợt công tác, khoản không thuộc đợt nào ở nhóm "Chi phí chung"
  if (m.id === 'expenses') {
    const groups = expenseTripGroups(rows, state?.items || [], !pendingOnly && rows.length === totalCount).map((g) => ({
      ...g, icon: g.kind === 'trip' ? <L.Plane size={18} color="var(--teal-700)" /> : <L.Briefcase size={18} color="var(--teal-700)" />,
    }))

    return (
      <div className="ws-card-view">
        {groups.map((g) => {
          // cộng riêng từng loại tiền, không cộng lẫn EUR với VND
          const byCur = g.rows.reduce((a, r) => { const c = r.currency || 'VND'; a[c] = (a[c] || 0) + (+r.amount || 0); return a }, {})
          const bundles = g.kind === 'common' ? bundleExpenses(g.rows) : null // khoản lặp lại / cùng loại gom 1 thẻ
          const pendingList = bundles ? [] : g.rows.filter((r) => isItemPending(m, r))
          const unknownList = bundles ? [] : g.rows.filter((r) => !isItemPending(m, r) && !r.status)
          const doneList = bundles ? [] : g.rows.filter((r) => !isItemPending(m, r) && r.status)
          const mixed = [pendingList, unknownList, doneList].filter((l) => l.length).length > 1 // chỉ một loại thì khỏi tiêu đề con

          return (
            <div key={g.key} className="ws-card-group">
              <div className="ws-card-group-head">
                <div className="ws-card-group-title">
                  <div className="grp-icon">{g.icon}</div>
                  <div>
                    <b>{g.title}</b>
                    <span className="sub">{g.sub}</span>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span className="badge" style={{ background: '#eef3f3', color: '#10282b', fontWeight: 800, fontSize: 13 }}>
                    Tổng: {Object.entries(byCur).map(([c, v]) => `${v.toLocaleString('vi-VN')} ${c === 'VND' ? 'đ' : c}`).join(' · ') || '—'}
                  </span>
                  <span className="badge" style={{ background: '#e3eaeb', color: '#5d7275', fontSize: 11.5 }}>
                    {g.rows.length} khoản chi
                  </span>
                  {pendingList.length > 0 ? (
                    <span className="chip" style={{ background: '#fff4e0', color: '#b45309', fontWeight: 700, fontSize: 11.5, border: '1px solid #f5d9a8' }}>
                      ⏳ {pendingList.length} cần xử lý
                    </span>
                  ) : unknownList.length > 0 ? (
                    <span className="chip" style={{ background: '#f7fafa', color: '#5d7275', fontWeight: 600, fontSize: 11.5, border: '1px solid #e3eaeb' }}>
                      {unknownList.length} chưa ghi trạng thái
                    </span>
                  ) : g.rows.length > 0 && (
                    <span className="chip" style={{ background: '#e2f4e9', color: '#1e8a4c', fontWeight: 600, fontSize: 11.5, border: '1px solid #bfe3cc' }}>
                      ✓ Đã hoàn tất đủ
                    </span>
                  )}
                </div>
              </div>

              {g.kind === 'trip' && !pendingOnly && (() => {
                const trip = state.items.find((x) => x.id === g.key)
                return trip ? <TripBudgetStrip project={trip.projectId} trip={trip} items={state.items.filter((x) => x.projectId === trip.projectId)} /> : null
              })()}

              {bundles && (
                <div className="ws-item-grid">
                  {bundles.map((b) => b.rows.length > 1
                    ? <ExpenseBundleCard key={b.cat} b={b} onOpen={() => setBundleSel({ gKey: g.key, cat: b.cat })} />
                    : <ExpenseCard key={b.rows[0].id} r={b.rows[0]} isDone={!isItemPending(m, b.rows[0])} onOpen={onOpen} />)}
                </div>
              )}

              {/* Phần 1: Cần xử lý hiện lên đầu */}
              {pendingList.length > 0 && (
                <div style={{ marginBottom: doneList.length + unknownList.length > 0 ? 18 : 0 }}>
                  {mixed && (<div style={{ fontSize: 12, fontWeight: 700, color: '#b45309', marginBottom: 9, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <L.AlertCircle size={14} />
                    CẦN XỬ LÝ ({pendingList.length})
                  </div>)}
                  <div className="ws-item-grid">
                    {pendingList.map((r) => (
                      <ExpenseCard key={r.id} r={r} isDone={false} onOpen={onOpen} />
                    ))}
                  </div>
                </div>
              )}

              {/* Phần 2: file gốc không ghi trạng thái → để riêng, không coi là đã chi */}
              {unknownList.length > 0 && (
                <div style={{ marginBottom: doneList.length > 0 ? 18 : 0 }}>
                  {mixed && (<div style={{ fontSize: 12, fontWeight: 700, color: '#5d7275', marginBottom: 9, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <L.CircleDashed size={14} />
                    CHƯA GHI TRẠNG THÁI ({unknownList.length})
                  </div>)}
                  <div className="ws-item-grid">
                    {unknownList.map((r) => (
                      <ExpenseCard key={r.id} r={r} isDone={false} onOpen={onOpen} />
                    ))}
                  </div>
                </div>
              )}

              {/* Phần 3: Đã xử lý / đã hoàn thành để màu xám hiện ở dưới */}
              {doneList.length > 0 && (
                <div>
                  {mixed && (<div style={{ fontSize: 12, fontWeight: 700, color: '#5d7275', marginBottom: 9, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <L.CheckCircle2 size={14} color="#1e8a4c" />
                    ĐÃ THANH TOÁN / ĐÃ QUYẾT TOÁN ({doneList.length})
                  </div>)}
                  <div className="ws-item-grid">
                    {doneList.map((r) => (
                      <ExpenseCard key={r.id} r={r} isDone={true} onOpen={onOpen} />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )
        })}
        {(() => {
          const g = bundleSel && groups.find((x) => x.key === bundleSel.gKey)
          const b = g && bundleExpenses(g.rows).find((x) => x.cat === bundleSel.cat)
          return b ? <ExpenseBundleModal b={b} group={g} m={m} onOpen={onOpen} onClose={() => setBundleSel(null)} /> : null
        })()}
      </div>
    )
  }

  // Khảo thí: gom theo khóa và học kỳ; trong mỗi nhóm, kỳ thi cần xử lý đứng trước
  if (m.id === 'exams') {
    return (
      <div className="ws-card-view">
        {examGroups(rows).map((g) => {
          const pending = g.rows.filter((r) => isItemPending(m, r))
          return (
            <div key={g.key} className="ws-card-group">
              <div className="ws-card-group-head">
                <div className="ws-card-group-title">
                  <div className="grp-icon"><L.GraduationCap size={18} color="var(--teal-700)" /></div>
                  <div><b>{g.title}</b><span className="sub">{g.rows.length} kỳ thi{pending.length ? ` · ${pending.length} cần xử lý` : ''}</span></div>
                </div>
              </div>
              <div className="ws-item-grid">
                {[...pending, ...g.rows.filter((r) => !isItemPending(m, r))].map((r) => <ExamCard key={r.id} r={r} isDone={!isItemPending(m, r) && !!r.status} onOpen={onOpen} />)}
              </div>
            </div>
          )
        })}
      </div>
    )
  }

  // Văn bản dự án Gia Lai: chưa theo dõi trạng thái nên gom theo công văn đến / đi, mới nhất lên trước
  if (m.id === 'docs' && rows[0]?.projectId === 'p_gialai') {
    const by = (a, b) => (b.date || '').localeCompare(a.date || '')
    const groups = [
      { title: 'Công văn đến', icon: <L.Inbox size={18} color="var(--orange-600)" />, list: rows.filter((r) => r.docType === 'Công văn đến') },
      { title: 'Công văn đi', icon: <L.Send size={18} color="var(--teal-700)" />, list: rows.filter((r) => r.docType === 'Công văn đi') },
      { title: 'Quyết định & hồ sơ khác', icon: <L.FileText size={18} color="var(--muted)" />, list: rows.filter((r) => r.docType !== 'Công văn đến' && r.docType !== 'Công văn đi') },
    ]
    return (
      <div className="ws-card-view">
        {groups.filter((g) => g.list.length).map((g) => (
          <div key={g.title} className="ws-card-group">
            <div className="ws-card-group-head">
              <div className="ws-card-group-title">
                <div className="grp-icon">{g.icon}</div>
                <div><b>{g.title}</b><span className="sub">{g.list.length} văn bản</span></div>
              </div>
            </div>
            <div className="ws-item-grid">
              {[...g.list].sort(by).map((r) => <DocCard key={r.id} r={r} isDone={false} onOpen={onOpen} />)}
            </div>
          </div>
        ))}
      </div>
    )
  }

  // Các phân hệ khác (docs, students,...)
  const pendingList = rows.filter((r) => isItemPending(m, r))
  const unknownList = rows.filter((r) => !isItemPending(m, r) && !r.status)
  const doneList = rows.filter((r) => !isItemPending(m, r) && r.status)

  const renderCard = (r, isDone) => {
    if (m.id === 'docs' || m.id === 'gl_docs') {
      return <DocCard key={r.id} r={r} isDone={isDone} onOpen={onOpen} />
    }
    if (m.id === 'students') {
      return <StudentCard key={r.id} r={r} isDone={isDone} onOpen={onOpen} />
    }
    if (m.id === 'transfers') {
      return <TransferCard key={r.id} r={r} isDone={isDone} onOpen={onOpen} />
    }
    if (m.id === 'tickets') {
      return <MailCard key={r.id} r={r} isDone={isDone} onOpen={onOpen} onDelete={isMgr || r.box === 'Zalo nhóm' ? onDelete : null} />
    }
    return <GenericItemCard key={r.id} r={r} isDone={isDone} m={m} onOpen={onOpen} users={users} />
  }

  return (
    <div className="ws-card-view">
      {/* Cần xử lý hiện lên đầu */}
      {pendingList.length > 0 && (
        <div style={{ marginBottom: doneList.length + unknownList.length > 0 ? 22 : 0 }}>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: '#b45309', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
            <L.AlertCircle size={15} />
            CẦN XỬ LÝ ({pendingList.length})
          </div>
          <div className="ws-item-grid">
            {pendingList.map((r) => renderCard(r, false))}
          </div>
        </div>
      )}

      {/* File gốc không ghi trạng thái → nhóm riêng, không coi là đã xong */}
      {unknownList.length > 0 && (
        <div style={{ marginBottom: doneList.length > 0 ? 22 : 0 }}>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: '#5d7275', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
            <L.CircleDashed size={15} />
            CHƯA GHI TRẠNG THÁI ({unknownList.length})
          </div>
          <div className="ws-item-grid">
            {unknownList.map((r) => renderCard(r, false))}
          </div>
        </div>
      )}

      {/* Đã xử lý để màu xám hiện ở dưới */}
      {doneList.length > 0 && (
        <div>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: '#5d7275', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
            <L.CheckCircle2 size={15} color="#1e8a4c" />
            ĐÃ XỬ LÝ / HOÀN THÀNH ({doneList.length})
          </div>
          <div className="ws-item-grid">
            {doneList.map((r) => renderCard(r, true))}
          </div>
        </div>
      )}
    </div>
  )
}

/* ---------- Phân hệ dạng bảng ---------- */
function ModuleView({ project, m, items, initialView, task, onOpenDocStudio, onOpenFlightWorkflow }) {
  const store = useStore()
  const { state, me, saveItem, saveItems, deleteItems } = store
  const { go } = useUI()
  const toast = useToast()
  const isMgr = projectRole(project, me) === 'manager'
  const users = (project.members || []).map((x) => state.users.find((u) => u.id === x.userId)).filter(Boolean)
  const glExtra = isConsultingProject(project) ? GL_VIEWS[m.id] || null : null
  const views = m.views ? (glExtra ? [...glExtra, ...Object.keys(m.views)] : Object.keys(m.views)) : null
  const specials = glExtra && !m.views ? glExtra : m.special === 'sessions' ? ['Timeline học phần', 'Lịch tháng', 'Kiểm tra trùng lịch', 'Tối ưu ghép lớp', 'Khung đào tạo FBDPF1'] : m.id === 'expenses' ? ['Khoản chi', 'Thống kê'] : m.id === 'exams' ? ['Tiến độ khảo thí', 'Xét bằng Rennes', 'Điểm học phần Rennes', 'Quy đổi điểm & Tín chỉ'] : m.special === 'inbox' ? (isConsultingProject(project) ? ['Tin từ Zalo'] : Object.keys(MAIL_BOXES)) : m.special === 'grades' ? ['Xét bằng Rennes', 'Điểm học phần Rennes', 'Quy đổi điểm & Tín chỉ'] : m.special === 'trips' ? ['Thẻ chuyến', 'Hồ sơ giấy tờ', 'Lịch theo khóa', 'Tối ưu ghép lớp'] : null
  const [view, setView] = useState((initialView && (views || specials || []).includes(initialView) && initialView) || views?.[0] || specials?.[0] || (m.special === 'trips' ? 'Thẻ chuyến' : 'Bảng'))
  const [tripAddModal, setTripAddModal] = useState(false)
  const [q, setQ] = useState('')
  const [flt, setFlt] = useState(() => {
    const o = {}
    const k = task && (task.title.match(/\bK(4\d|5\d)\b/) || [])[0]
    if (k && m.fields.some((f) => f.k === 'cohort')) o.cohort = k // việc nói về khóa nào → lọc khóa đó
    return o
  })
  const [sel, setSel] = useState([])
  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' })
  const [activeMenuCol, setActiveMenuCol] = useState(null)

  // Hỗ trợ hiển thị và quản lý điểm học phần Rennes ngay trong mục 04 Khảo thí & điểm
  const isGradesTab = (m.id === 'exams' || m.id === 'grades') && (view === 'Xét bằng Rennes' || view === 'Điểm học phần Rennes')
  const gradeItems = useMemo(() => store.state.items.filter((x) => x.projectId === project.id && x.module === 'grades'), [store.state.items, project.id])
  const zaloOnly = m.id === 'tickets' && isConsultingProject(project) // Hộp thư dự án tư vấn: chỉ tin từ Zalo, không nhập email
  const activeM = isGradesTab ? MODULE['grades'] : zaloOnly ? { ...m, item: 'tin Zalo' } : m
  const activeItems = isGradesTab ? gradeItems : items
  const cols = (views ? activeM.views?.[view] || columnsOf(activeM) : columnsOf(activeM)).map((k) => fieldOf(activeM, k)).filter(Boolean)

  const isTabularView = !['Thống kê', 'Lịch tháng', 'Timeline học phần', 'Khung đào tạo FBDPF1', ...Object.keys(MAIL_BOXES), 'Thẻ chuyến', 'Xét bằng Rennes', 'Điểm học phần Rennes', 'Quy đổi điểm & Tín chỉ', 'Kiểm tra trùng lịch', 'Tối ưu ghép lớp', 'Hồ sơ giấy tờ'].includes(view) && m.special !== 'trips' && !(glExtra && glExtra.includes(view) && view !== 'Bảng')

  const [viewLayout, setViewLayout] = useState(() => {
    try {
      const saved = localStorage.getItem(`ueh_ws_layout_${activeM.id}`)
      if (saved) return saved
      return ['gl_legal_lib', 'gl_surveys'].includes(activeM.id) ? 'table' : 'cards'
    } catch {
      return 'cards'
    }
  })

  useEffect(() => {
    try {
      const saved = localStorage.getItem(`ueh_ws_layout_${activeM.id}`)
      if (saved) {
        setViewLayout(saved)
      } else {
        setViewLayout(['gl_legal_lib', 'gl_surveys'].includes(activeM.id) ? 'table' : 'cards')
      }
    } catch {}
  }, [activeM.id])

  // Reset sắp xếp & bộ lọc khi đổi danh mục hoặc sub-tab
  useEffect(() => {
    setFlt({})
    setSortConfig({ key: null, direction: 'asc' })
    setActiveMenuCol(null)
  }, [m.id, view])

  // Trích xuất chuỗi hiển thị chuẩn cho từng ô dữ liệu để lọc & sắp xếp kiểu Excel
  const getColDisplayVal = (item, col) => {
    let v = valueOf(activeM, item, col.k)
    if (col.type === 'user') {
      const u = state.users.find((user) => user.id === v)
      return u ? u.name : (v || '')
    }
    if (col.k === 'uehConfirmed' || col.k === 'rennesConfirmed') {
      return (v === true || v === 'Đã xác nhận' || v === 'true') ? 'Đã xác nhận' : 'Chờ xác nhận'
    }
    if (v === true || v === 'true') return 'Có'
    if (v === false || v === 'false') return 'Không'
    if (v == null || v === '') return ''
    return String(v).trim()
  }

  // So sánh 2 dòng dữ liệu theo cột và chiều sắp xếp (Excel-style)
  const compareRows = (a, b, col, direction) => {
    const rawA = valueOf(activeM, a, col.k)
    const rawB = valueOf(activeM, b, col.k)
    const strA = getColDisplayVal(a, col)
    const strB = getColDisplayVal(b, col)

    const emptyA = strA === '' || strA == null
    const emptyB = strB === '' || strB == null
    if (emptyA && emptyB) return 0
    if (emptyA) return 1
    if (emptyB) return -1

    let cmp = 0
    if (col.type === 'number' || col.type === 'money') {
      const numA = Number(rawA) || 0
      const numB = Number(rawB) || 0
      cmp = numA - numB
    } else if (col.type === 'date') {
      cmp = String(rawA || '').localeCompare(String(rawB || ''))
    } else {
      cmp = strA.localeCompare(strB, 'vi', { numeric: true, sensitivity: 'base' })
    }
    return direction === 'desc' ? -cmp : cmp
  }

  // Tính danh sách các giá trị độc nhất kèm đếm số lượng cho từng cột (cho popover lọc Excel)
  const fit = fitColumns(activeM, cols, items)
  const uniqueValuesMap = useMemo(() => {
    const map = {}
    cols.forEach((col) => {
      const counts = {}
      activeItems.forEach((item) => {
        const displayVal = getColDisplayVal(item, col) || '(Trống)'
        counts[displayVal] = (counts[displayVal] || 0) + 1
      })
      const entries = Object.entries(counts).map(([value, count]) => ({ value, count }))
      if (col.options && Array.isArray(col.options)) {
        entries.sort((a, b) => {
          const idxA = col.options.indexOf(a.value)
          const idxB = col.options.indexOf(b.value)
          if (idxA !== -1 && idxB !== -1) return idxA - idxB
          if (idxA !== -1) return -1
          if (idxB !== -1) return 1
          return a.value.localeCompare(b.value, 'vi')
        })
      } else {
        entries.sort((a, b) => {
          if (a.value === '(Trống)') return 1
          if (b.value === '(Trống)') return -1
          return a.value.localeCompare(b.value, 'vi')
        })
      }
      map[col.k] = entries
    })
    return map
  }, [activeItems, cols, state.users, activeM])

  // Đếm số lượng cột đang có bộ lọc hoạt động
  const activeFilterCount = useMemo(() => {
    return Object.entries(flt).filter(([k, v]) => {
      if (!v) return false
      if (Array.isArray(v)) return v.length > 0
      return true
    }).length
  }, [flt])

  // Mở từ một công việc → tự mở đúng bản ghi cần làm (đã gắn, hoặc khớp theo tên việc)
  const match = task && activeM.recordWork ? matchItem(task, activeItems, activeM) : null
  const [edit, setEdit] = useState(() => {
    const deepId = new URLSearchParams(window.location.hash.split('?')[1] || '').get('item')
    const deep = deepId && items.find((x) => x.id === deepId)
    if (deep) return deep
    // khoản chi mới cho 1 đoàn (từ mục 06): ?newTrip=<id>
    const ntId = activeM.id === 'expenses' && new URLSearchParams(window.location.hash.split('?')[1] || '').get('newTrip')
    const nt = ntId && store.state.items.find((x) => x.id === ntId)
    if (nt) return { ...newItem(activeM), tripId: nt.id, payee: nt.lecturer, item: `… – đoàn ${nt.lecturer} (${(nt.teachFrom || '').slice(8, 10)}/${(nt.teachFrom || '').slice(5, 7)}–${(nt.teachTo || '').slice(8, 10)}/${(nt.teachTo || '').slice(5, 7)})`, date: todayStr(), status: 'Đề nghị' }
    if (match) return match.item
    if (task && activeM.recordWork && activeM.newOnNoMatch) { const o = newItem(activeM); if (activeM.title) o[activeM.title] = task.title; return o }
    return null
  })
  const [pendingOnly, setPendingOnly] = useState(false)
  // cho người cùng online biết mình đang ở tab nào, mở hồ sơ nào
  useEffect(() => { setWhere({ view, item: edit?.id }) }, [view, edit?.id])
  useEffect(() => () => setWhere({ view: undefined, item: undefined }), [])
  // mở bản ghi theo liên kết ?item=<id> (từ khung "Liên kết dữ liệu")
  useEffect(() => {
    const onHash = () => {
      const q = new URLSearchParams(window.location.hash.split('?')[1] || '')
      const id = q.get('item')
      const it = id && store.state.items.find((x) => x.id === id && x.module === activeM.id)
      if (it) return setEdit(it)
      const nt = activeM.id === 'expenses' && q.get('newTrip') && store.state.items.find((x) => x.id === q.get('newTrip'))
      if (nt) setEdit({ ...newItem(activeM), tripId: nt.id, payee: nt.lecturer, item: `… – đoàn ${nt.lecturer} (${(nt.teachFrom || '').slice(8, 10)}/${(nt.teachFrom || '').slice(5, 7)}–${(nt.teachTo || '').slice(8, 10)}/${(nt.teachTo || '').slice(5, 7)})`, date: todayStr(), status: 'Đề nghị' })
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [store.state.items, activeM.id])
  const linkTask = (itemId) => { if (task && itemId && task.links?.[activeM.id] !== itemId) store.updateTask(task.id, { links: { ...(task.links || {}), [activeM.id]: itemId } }) }
  const newForTask = () => { const o = newItem(activeM); if (activeM.title) o[activeM.title] = task.title; setEdit(o) }
  const [importing, setImporting] = useState(false)
  const [importMenu, setImportMenu] = useState(false)
  const [pasting, setPasting] = useState(false)
  const [ticketImp, setTicketImp] = useState(false)
  const emlRef = useRef()
  // Các cách "Nhập" của mục đang mở: [icon, tên, mô tả, hành động]
  const hasFile = (activeM.fields || []).some((f) => f.type === 'file')
  const importOptions = zaloOnly ? [] : [
    ...(m.id === 'tickets' ? [
      [L.MailPlus, 'Tải email (.eml)', 'Chọn một hoặc nhiều file email lưu từ Outlook/Gmail', () => emlRef.current.click()],
      [L.ClipboardPaste, 'Dán nội dung email', 'Dán nguyên nội dung email (kể cả phần tiêu đề, người gửi)', () => setPasting(true)],
    ] : []),
    ['trips', 'gl_trips'].includes(m.id)
      ? [L.Plus, `Thêm ${m.item}`, 'Điều phối chuyến, nhập vé máy bay, mẫu biểu hoặc nhập thủ công', () => setTripAddModal(true)]
      : [L.Plus, `Thêm ${activeM.item} thủ công`, `Tự nhập thông tin${hasFile ? ' và đính kèm file' : ''}`, () => setEdit(box ? { ...newItem(activeM), box } : newItem(activeM))],
    ...(!['trips', 'gl_trips', 'docs'].includes(m.id) ? [[L.FileSpreadsheet, 'Nhập danh sách từ Excel/CSV', `Nhập nhiều ${activeM.item} cùng lúc từ file bảng tính`, () => setImporting(true)]] : []),
  ]
  const [fltComments, setFltComments] = useState(false)

  const lecturers = useMemo(() => store.state.items.filter((x) => x.projectId === project.id && x.module === 'lecturers'), [store.state.items, project.id])
  const box = MAIL_BOXES[view] // đang đứng ở hộp nào thì thư mới vào hộp đó

  const rows = useMemo(() => {
    const nq = normalize(q.trim())
    let r = activeItems.filter((x) => {
      if (box && mailBoxOf(x, lecturers) !== box) return false
      if (nq) {
        const hay = normalize(Object.values(x).filter((v) => typeof v === 'string').join(' '))
        if (!hay.includes(nq)) return false
      }
      for (const [k, v] of Object.entries(flt)) {
        if (!v) continue
        const field = fieldOf(activeM, k) || { k }
        const cellVal = getColDisplayVal(x, field) || '(Trống)'
        if (Array.isArray(v)) {
          if (v.length > 0 && !v.includes(cellVal)) return false
        } else {
          if (cellVal !== v) return false
        }
      }
      return true
    })
    // lọc "cần xử lý"; nếu không còn dòng nào thì hiện đủ để vẫn có chỗ làm việc
    if (pendingOnly && activeM.pending) { r = r.filter((x) => activeM.pending(x, view)) }
    if (activeM.id === 'docs' && fltComments) {
      r = r.filter((x) => (x.docComments || []).some((c) => !c.resolved))
    }
    if (activeM.id === 'gl_legal_lib') {
      if (view === 'Văn bản pháp lý') {
        r = r.filter((x) => getLegalRank(x) < 100)
      } else if (view === 'Tài liệu tham khảo') {
        r = r.filter((x) => getLegalRank(x) >= 100)
      }
    }
    if (sortConfig.key) {
      const sortCol = fieldOf(activeM, sortConfig.key) || { k: sortConfig.key }
      return [...r].sort((a, b) => compareRows(a, b, sortCol, sortConfig.direction))
    }
    return sortItemsPendingFirst(r, activeM)
  }, [activeItems, q, flt, activeM, pendingOnly, view, fltComments, sortConfig, state.users, box, lecturers])
  const allFields = [...activeM.fields, ...Object.entries(activeM.computed || {}).map(([k, c]) => ({ k, ...c }))]
  // Ghi rõ kỳ thi/chuyến/buổi nào thay vì chỉ "1 kỳ thi" chung chung: gắn thêm loại, lớp, GV nếu bản ghi có.
  const label = (r) => {
    const title = r[activeM.title] || ''
    const bits = []
    if (r.examType) bits.push(r.examType)
    if (r.className) bits.push(r.className)
    if (r.lecturer) bits.push(`${titled(r.lecturer)}`)
    const extra = bits.length ? ` (${bits.join(' · ')})` : ''
    return `${activeM.item} “${title}”${extra}`
  }

  const exportCSV = () => {
    const csv = toCSV(rows, allFields.filter((f) => f.type !== 'file').map((f) => ({ label: f.label, get: (r) => (f.type === 'user' ? state.users.find((u) => u.id === r[f.k])?.name || '' : valueOf(activeM, r, f.k)) })))
    download(`${activeM.id}-${project.code}-${todayStr()}.csv`, csv)
  }
  const template = () => download(`mau-${activeM.id}.csv`, toCSV([], activeM.fields.filter((f) => !['file', 'user'].includes(f.type)).map((f) => ({ label: f.label, get: () => '' }))))

  const onEml = async (e) => {
    const files = [...e.target.files]; e.target.value = ''
    const list = []
    for (const file of files) {
      try {
        const p = parseEml(await file.text())
        let att = []
        try { att = [await uploadFile(project.id, file)] } catch (er) { toast(er.message) }
        list.push({ box: box || mailBoxOf(p, lecturers), subject: p.subject, fromName: p.fromName, fromEmail: p.fromEmail, to: p.to, receivedAt: p.receivedAt, body: p.body + (p.attachments.length ? `\n\n[Đính kèm trong email: ${p.attachments.join(', ')}]` : ''), status: 'Mới', topic: guessTopic(p.subject + ' ' + p.body), due: addD(2), files: att, log: [] })
      } catch (er) { toast('Không đọc được ' + file.name) }
    }
    if (list.length) { saveItems(project.id, m.id, list, `tải lên ${list.length} email`); toast(`Đã nhập ${list.length} email`) }
  }

  const promote = () => {
    const next = { 'Năm 1': 'Năm 2', 'Năm 2': 'Năm 3', 'Năm 3': 'Năm 4' }
    const list = items.filter((x) => sel.includes(x.id) && next[x.yearLevel])
    if (!list.length) { toast('Không có SV nào chuyển năm được'); return }
    if (!confirm(`Chuyển ${list.length} sinh viên lên năm tiếp theo?`)) return
    saveItems(project.id, m.id, list.map((x) => ({ ...x, yearLevel: next[x.yearLevel], note: [x.note, `${todayStr().split('-').reverse().join('/')}: chuyển ${x.yearLevel} → ${next[x.yearLevel]}`].filter(Boolean).join('\n') })), `chuyển ${list.length} sinh viên lên năm tiếp theo`)
    toast(`Đã chuyển ${list.length} SV lên năm tiếp theo`); setSel([])
  }

  const removeMail = (r) => {
    if (r.box === 'Zalo nhóm') {
      const made = state.tasks.filter((t) => t.fromItem === r.id || (t.id === r.taskId && String(t.description || '').startsWith('Từ Zalo (')))
      if (!confirm(`Xóa tin Zalo “${r.subject}”?${made.length ? `\n\nCông việc đã tạo từ tin này cũng bị xóa hẳn (kèm bình luận, thông báo, nhật ký): ${made.map((t) => '“' + taskTitle(t) + '”').join(', ')}.` : ''}\n\nKhông khôi phục được.`)) return
      store.deleteZaloMessage(r)
      return toast(made.length ? 'Đã xóa tin và công việc tạo từ tin' : 'Đã xóa tin')
    }
    if (confirm(`Xóa email “${r.subject}”?`)) { deleteItems(project.id, [r.id], `xóa email “${r.subject}”`); toast('Đã xóa email') } }

  // chỉ hiện nút chuyển sang Đoàn công tác khi dự án có bật mục đó và mình được mở
  const tripsOn = canAccessModule(store.me, 'gl_trips', project) && getProjectConfiguredModules(project).some((x) => x.id === 'gl_trips')

  const statusField = m.status && fieldOf(m, m.status)
  const sums = (m.sums || []).map((k) => [fieldOf(m, k), rows.reduce((s, r) => s + (+r[k] || 0), 0)])
  const computedTotal = m.computed ? Object.entries(m.computed).map(([k, c]) => [c, rows.reduce((s, r) => s + (+c.fn(r) || 0), 0)]) : []

  return (
    <div>
      {['gl_meetings', 'gl_trips'].includes(m.id) && tripsOn && (
        <div className="seg" style={{ marginBottom: 14, background: '#eef3f3', padding: 3, borderRadius: 8, display: 'inline-flex' }}>
          <button
            type="button"
            className={m.id === 'gl_meetings' ? 'on' : ''}
            onClick={() => go(`/projects/${project.id}/work/gl_meetings`)}
            style={{ fontWeight: 600, fontSize: 13 }}
          >
            <L.CalendarClock size={14} style={{ marginRight: 5 }} /> Buổi làm việc & Hội thảo
          </button>
          <button
            type="button"
            className={m.id === 'gl_trips' ? 'on' : ''}
            onClick={() => go(`/projects/${project.id}/work/gl_trips`)}
            style={{ fontWeight: 600, fontSize: 13 }}
          >
            <L.PlaneTakeoff size={14} style={{ marginRight: 5 }} /> Đoàn công tác Pleiku & Hậu cần
          </button>
        </div>
      )}

      <div className="ws-head">
        <div className="grow" style={{ minWidth: 240 }}>
          <h3 style={{ margin: 0 }}><Icon name={m.icon} size={19} color="var(--teal-700)" style={{ verticalAlign: -3, marginRight: 8 }} />{m.name}</h3>
        </div>
        <div className="row wrap" style={{ gap: 8 }}>
          {['lecturers', 'gl_docs', 'gl_drafts'].includes(m.id) && (
            <button
              type="button"
              className="btn primary ws-act"
              onClick={() => onOpenDocStudio && onOpenDocStudio({
                template: ['docs', 'gl_docs'].includes(m.id) ? 'missionOrder' : 'flightReq',
                item: items[0] || null
              })}
              title="Mẫu biểu & Xuất Word/PDF" aria-label="Mẫu biểu & Xuất Word/PDF"
            >
              <L.FileSignature size={20} />
            </button>
          )}
          {m.id === 'tickets' && <input ref={emlRef} type="file" accept=".eml,message/rfc822" multiple hidden onChange={onEml} />}
          {/* Một nút "Nhập" gộp mọi cách đưa dữ liệu vào mục này (thêm tay, tải file, dán, Excel/CSV) */}
          {importOptions.length > 0 && (
          <button type="button" className="btn primary ws-act" aria-label="Thêm / Nhập" onClick={() => (importOptions.length === 1 ? importOptions[0][3]() : setImportMenu(true))} title={'Thêm / Nhập: ' + importOptions.map((o) => o[1]).join(' · ')}>
            <L.Plus size={20} />
          </button>
          )}
          {!['trips', 'gl_trips', 'docs'].includes(m.id) && (
            <button type="button" className="btn primary ws-act" onClick={exportCSV} title="Xuất Excel (CSV)" aria-label="Xuất Excel (CSV)"><L.Download size={20} /></button>
          )}
        </div>
      </div>

      {task && m.recordWork && (() => {
        const cur = match?.item
        return (
          <div className={cx('rec-link', !cur && 'empty')}>
            <L.Link2 size={16} />
            {cur ? <span className="grow">Việc <b>“{taskTitle(task)}”</b> {match.sure ? 'gắn với' : 'khớp với'} {m.item} <b>“{cur[m.title]}”</b>{!match.sure && <span className="faint"> (tự nhận diện – lưu để gắn)</span>}</span>
              : <span className="grow">Việc <b>“{taskTitle(task)}”</b> chưa gắn {m.item} nào.</span>}
            {cur && <button className="btn sm primary" onClick={() => setEdit(cur)}><L.PencilLine size={14} />Mở {m.item}</button>}
            <button className="btn sm" onClick={newForTask}><L.Plus size={14} />Tạo {m.item} mới cho việc này</button>
            <select className="select sm" value="" onChange={(e) => { const it = items.find((x) => x.id === e.target.value); if (it) { linkTask(it.id); setEdit(it) } }}>
              <option value="">Chọn {m.item} khác…</option>{items.map((x) => <option key={x.id} value={x.id}>{x[m.title]}</option>)}
            </select>
          </div>
        )
      })()}
      <div className="filterbar">
        {activeM.pending && (() => {
          const pendingCount = activeItems.filter((x) => activeM.pending(x)).length
          return (
            <button
              type="button"
              className={cx('btn sm', pendingOnly ? 'accent' : '')}
              onClick={() => setPendingOnly(!pendingOnly)}
              title={pendingOnly ? 'Đang lọc các mục cần xử lý. Bấm để hiển thị toàn bộ (xem full)' : 'Bấm để chỉ lọc các mục cần xử lý'}
            >
              <L.ListTodo size={14} />
              {`Hồ sơ chưa xong (${pendingCount})`}
            </button>
          )
        })()}
        {m.id === 'docs' && (
          <button
            type="button"
            className={cx('btn sm', fltComments ? 'accent' : '')}
            onClick={() => setFltComments(!fltComments)}
            title="Lọc nhanh các văn bản có bình luận/góp ý chưa xử lý"
          >
            <L.MessageSquare size={14} />
            {fltComments ? 'Đang lọc: có góp ý' : 'Chỉ hiện văn bản có góp ý'}
          </button>
        )}
        {(views || specials) && (views || specials).length > 1 && <div className="seg">{(views || specials).map((v) => <button key={v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>{v}{MAIL_BOXES[v] ? ` (${activeItems.filter((x) => mailBoxOf(x, lecturers) === MAIL_BOXES[v] && x.status !== 'Đã giải quyết').length})` : ''}</button>)}</div>}
        <div className="search sm"><L.Search size={15} /><input className="input" placeholder={`Tìm ${activeM.item}…`} value={q} onChange={(e) => setQ(e.target.value)} /></div>
        {activeFilterCount > 0 && (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, background: '#fff4e0', color: '#b45309', padding: '3px 10px', borderRadius: 99, border: '1px solid #f5d9a8' }}>
            <L.Filter size={12} color="#b45309" strokeWidth={2.4} />
            <span style={{ fontWeight: 600 }}>Đang lọc {activeFilterCount} cột</span>
            <button
              type="button"
              className="btn sm ghost"
              style={{ padding: '0 4px', height: 18, minHeight: 18, fontSize: 11, color: '#b45309', fontWeight: 700 }}
              onClick={() => setFlt({})}
              title="Xóa toàn bộ các bộ lọc cột để xem tất cả"
            >
              <L.X size={12} /> Bỏ lọc
            </button>
          </div>
        )}
        {sortConfig.key && (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, background: '#e1f1f2', color: '#03616a', padding: '3px 10px', borderRadius: 99, border: '1px solid #b9dde0' }}>
            <L.ArrowUpDown size={12} color="#03616a" />
            <span>Sắp xếp: <b>{fieldOf(activeM, sortConfig.key)?.label || sortConfig.key}</b> ({sortConfig.direction === 'asc' ? 'Tăng dần' : 'Giảm dần'})</span>
            <button
              type="button"
              className="btn sm ghost"
              style={{ padding: '0 4px', height: 18, minHeight: 18, fontSize: 11, color: '#03616a' }}
              onClick={() => setSortConfig({ key: null, direction: 'asc' })}
              title="Khôi phục sắp xếp mặc định"
            >
              <L.X size={12} />
            </button>
          </div>
        )}
        {isTabularView && (
          <div className="seg ws-view-seg" title="Chuyển đổi hiển thị dạng Thẻ hoặc Bảng">
            <button
              type="button"
              className={viewLayout === 'cards' ? 'on' : ''}
              onClick={() => {
                setViewLayout('cards')
                try { localStorage.setItem(`ueh_ws_layout_${activeM.id}`, 'cards') } catch {}
              }}
            >
              <L.LayoutGrid size={13} style={{ marginRight: 4, verticalAlign: -1 }} />
              Thẻ
            </button>
            <button
              type="button"
              className={viewLayout === 'table' ? 'on' : ''}
              onClick={() => {
                setViewLayout('table')
                try { localStorage.setItem(`ueh_ws_layout_${activeM.id}`, 'table') } catch {}
              }}
            >
              <L.Table size={13} style={{ marginRight: 4, verticalAlign: -1 }} />
              Bảng
            </button>
          </div>
        )}
      </div>

      {sel.length > 0 && (
        <div className="bulkbar">
          <b>Đã chọn {sel.length}</b>
          {m.id === 'students' && <button className="btn sm accent" onClick={promote}><L.ArrowUpCircle size={14} />Chuyển lên năm tiếp theo</button>}
          {isMgr && <button className="btn sm danger" title="Xóa mục đã chọn" aria-label="Xóa mục đã chọn" onClick={() => { if (confirm(`Xóa ${sel.length} ${m.item}?`)) { deleteItems(project.id, sel, `xóa ${sel.length} ${m.item}`); setSel([]) } }}><L.Trash2 size={14} /></button>}
          <button className="btn sm ghost" onClick={() => setSel([])}>Bỏ chọn</button>
        </div>
      )}

      {/* Chi phí: quỹ Đề án và bảng quyết toán theo đoàn nằm chung một trang, ẩn khi đang tìm / lọc */}
      {m.id === 'expenses' && view !== 'Thống kê' && !q.trim() && !pendingOnly && activeFilterCount === 0 && (
        <>
          {isRennesProject(project) && <ThuChiView />}
          {viewLayout === 'table' && <div style={{ marginBottom: 16 }}><ExpensesByTrip project={project} items={store.state.items.filter((x) => x.projectId === project.id)} onOpenExpense={setEdit} /></div>}
        </>
      )}

      {view === 'Tiến độ biên soạn' && m.id === 'gl_drafts' ? <DraftPipeline rows={rows} onOpen={setEdit} />
        : glExtra && glExtra.includes(view) && view !== 'Bảng' ? <GiaLaiView name={view} m={m} rows={rows} project={project} items={store.state.items.filter((x) => x.projectId === project.id)} onOpen={setEdit} />
        : m.special === 'sessions' && view === 'Lịch tháng' ? <SessionCalendar rows={rows} project={project} onOpen={setEdit} />
        : m.special === 'sessions' && view === 'Timeline học phần' ? <CourseTimeline rows={rows} project={project} onOpen={setEdit} pendingOnly={pendingOnly} totalItems={items.length} onClearPending={() => setPendingOnly(false)} />
        : m.special === 'sessions' && view === 'Khung đào tạo FBDPF1' ? <CurriculumCoursesTab />
        : box ? <Inbox project={project} m={m} rows={rows} users={users} box={box} onDelete={isMgr || box === 'Zalo nhóm' ? removeMail : null} />
        : (m.special === 'trips' || m.special === 'sessions') && view === 'Tối ưu ghép lớp' ? <PairingOptimizer project={project} items={store.state.items.filter((x) => x.projectId === project.id)} onOpenTrip={(t) => (m.special === 'trips' ? setEdit(t) : go(`/projects/${project.id}/work/trips?item=${t.id}`))} onCreateTrip={m.special === 'trips' ? (pre) => setEdit({ ...newItem(m), ...pre }) : undefined} />
        : m.special === 'trips' && view === 'Lịch theo khóa' ? <CohortTripBoard rows={rows} items={store.state.items.filter((x) => x.projectId === project.id)} onOpen={setEdit} onCreateTrip={(p) => setEdit({ ...newItem(m), lecturer: p.lecturer, course: p.course, className: p.cohorts.join(' + '), teachFrom: p.from || '', teachTo: p.to || '', note: `Tạo từ kế hoạch giảng Rennes 2026–2027 (${p.phase})` })} />
        : m.special === 'trips' && view === 'Hồ sơ giấy tờ' ? <DocMatrix rows={rows} onOpen={setEdit} lecturers={store.state.items.filter((x) => x.projectId === project.id && x.module === 'lecturers')} />
        : (view === 'Thẻ chuyến' || m.special === 'trips') ? <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <WhoWhere rows={rows} onOpen={setEdit} sessions={store.state.items.filter((x) => x.projectId === project.id && x.module === 'sessions')} />
          <TripCards rows={rows} onOpen={setEdit} project={project} lecturers={store.state.items.filter((x) => x.projectId === project.id && x.module === 'lecturers')} />
        </div>
        : view === 'Xét bằng Rennes' ? <Eligibility rows={isGradesTab ? rows : gradeItems} students={store.state.items.filter((x) => x.projectId === project.id && x.module === 'students')} pendingOnly={pendingOnly} totalItems={gradeItems.length} onClearPending={() => setPendingOnly(false)} />
        : view === 'Điểm học phần Rennes' ? <GradesTableView rows={rows} sel={sel} setSel={setSel} onOpen={setEdit} />
        : view === 'Quy đổi điểm & Tín chỉ' ? <CurriculumGradingTab />
        : m.id === 'exams' && view === 'Tiến độ khảo thí' && viewLayout !== 'cards' ? <ExamPipeline rows={rows} onOpen={setEdit} sel={sel} setSel={setSel} />
        : m.id === 'expenses' && view === 'Thống kê' ? <ExpenseStats rows={items} items={store.state.items.filter((x) => x.projectId === project.id)} />
        : m.special === 'sessions' && view === 'Kiểm tra trùng lịch' ? <ConflictCheck rows={rows} onOpen={setEdit} />
        : isTabularView && viewLayout === 'cards' ? (
          <WorkspaceCardView
            m={activeM}
            rows={rows}
            onOpen={setEdit}
            users={state.users}
            isMgr={isMgr}
            pendingOnly={pendingOnly}
            totalCount={items.length}
            onClearPending={() => setPendingOnly(false)}
            onDelete={removeMail}
          />
        ) : (
          <div className="card tbl-wrap">
            {rows.length ? (
              <table className="tbl ws-tbl ws-tbl-fit" style={{ minWidth: 34 + fit.reduce((n, c) => n + c.min, 0) }}>
                <colgroup>
                  <col style={{ width: 34 }} />
                  {fit.map((c) => <col key={c.f.k} style={{ width: `${c.pct}%` }} />)}
                </colgroup>
                <thead><tr>
                  <th style={{ width: 34 }}><input type="checkbox" checked={sel.length === rows.length} onChange={(e) => setSel(e.target.checked ? rows.map((r) => r.id) : [])} /></th>
                  {fit.map(({ f }) => {
                    const isTitle = f.k === m.title
                    return (
                      <th
                        key={f.k}
                        className={isTitle ? 'th-title' : ''}
                        style={{ textAlign: ['money', 'number'].includes(f.type) ? 'right' : undefined }}
                      >
                        <ExcelColumnHeader
                          colKey={f.k}
                          label={f.label}
                          type={f.type}
                          align={['money', 'number'].includes(f.type) ? 'right' : 'left'}
                          isTitle={isTitle}
                          sortConfig={sortConfig}
                          onSort={(key, dir) => setSortConfig({ key, direction: dir })}
                          filterValue={flt[f.k]}
                          onFilter={(val) =>
                            setFlt((prev) => {
                              const next = { ...prev }
                              if (val == null || (Array.isArray(val) && val.length === 0)) {
                                delete next[f.k]
                              } else {
                                next[f.k] = val
                              }
                              return next
                            })
                          }
                          uniqueValues={uniqueValuesMap[f.k] || []}
                          activeMenuCol={activeMenuCol}
                          setActiveMenuCol={setActiveMenuCol}
                        />
                      </th>
                    )
                  })}
                </tr></thead>
                <tbody>
                  {(() => {
                    const renderRow = (r) => {
                      const isDone = !isItemPending(activeM, r)
                      return (
                        <tr key={r.id} className={cx('click', sel.includes(r.id) && 'selrow', isDone && 'done-row')} onClick={() => setEdit(r)}>
                          <td onClick={(e) => e.stopPropagation()}><input type="checkbox" checked={sel.includes(r.id)} onChange={(e) => setSel(e.target.checked ? [...sel, r.id] : sel.filter((x) => x !== r.id))} /></td>
                          {fit.map(({ f }) => {
                            const isTitle = f.k === m.title
                            return (
                              <td
                                key={f.k}
                                data-l={f.label}
                                className={cx(isTitle && 'td-title', (isTitle || f.type === 'long') && 'td-wrap', f.type === 'date' && 'td-date')}
                                style={{ textAlign: ['money', 'number'].includes(f.type) ? 'right' : undefined, fontWeight: isTitle ? 500 : undefined }}
                              >
                                <Cell m={m} f={f} r={r} users={state.users} />
                                {isTitle && !isDone && activeM.recordWork && !activeM.fields.some((x) => x.k === 'owner') && <div><OwnerPick r={r} /></div>}
                              </td>
                            )
                          })}
                        </tr>
                      )
                    }

                    if (m.id === 'expenses') {
                      const groups = expenseTripGroups(rows, state.items).map((g) => ({ ...g, rows: sortItemsPendingFirst(g.rows, m), icon: g.kind === 'trip' ? <L.Plane size={15} color="var(--teal-700)" /> : <L.Folder size={15} color="var(--teal-700)" /> }))

                      return groups.map((g, gIdx) => {
                        const pendCount = g.rows.filter((r) => isItemPending(m, r)).length
                        const unknownCount = g.rows.filter((r) => !isItemPending(m, r) && !r.status).length
                        return (
                          <Fragment key={g.key}>
                            <tr className="grp-row ws-grp-row">
                              <td colSpan={fit.length + 1} style={{ background: '#f7fafa', borderTop: gIdx > 0 ? '2px solid #c3cfd0' : 'none', borderBottom: '1px solid #c3cfd0', padding: '10px 14px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                                    <span style={{ fontSize: 16 }}>{g.icon}</span>
                                    <b style={{ color: '#10282b', fontSize: 13.5 }}>{g.title}</b>
                                    <span className="badge" style={{ background: '#e3eaeb', color: '#5d7275', fontSize: 11 }}>
                                      {g.rows.length} khoản chi · {sumByCur(g.rows)}
                                    </span>
                                    <span className="faint small hide-sm" style={{ color: '#5d7275', fontSize: 12 }}>
                                      · {g.sub}
                                    </span>
                                  </div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                    {pendCount > 0 ? (
                                      <span className="chip" style={{ background: '#fff4e0', color: '#b45309', fontSize: 11.5, fontWeight: 700 }}>
                                        ⏳ {pendCount} cần xử lý
                                      </span>
                                    ) : unknownCount > 0 ? (
                                      <span className="chip" style={{ background: '#f7fafa', color: '#5d7275', fontSize: 11.5, fontWeight: 600, border: '1px solid #e3eaeb' }}>
                                        {unknownCount} chưa ghi trạng thái
                                      </span>
                                    ) : (
                                      <span className="chip" style={{ background: '#e2f4e9', color: '#1e8a4c', fontSize: 11.5, fontWeight: 600 }}>
                                        ✓ Đã thanh toán đủ
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </td>
                            </tr>
                            {g.rows.map(renderRow)}
                          </Fragment>
                        )
                      })
                    }

                    if (m.id === 'gl_surveys') {
                      const groupOrder = [
                        'Nhóm I: Khảo sát Nhu cầu vốn & Thực trạng DN/HTX',
                        'Nhóm II: Chỉ số Đổi mới sáng tạo (PII) & Tiềm lực KH&CN',
                        'Nhóm III: Kinh tế – Xã hội & Niên giám thống kê',
                        'Nhóm IV: Nông nghiệp Công nghệ cao & Nông sản, Dược liệu',
                        'Nhóm V: Thuế, Tài chính & Tình hình Doanh nghiệp',
                        'Nhóm VI: Dự toán Ngân sách, Vốn mồi & Cơ chế NSNN',
                        'Nhóm VII: Công nghiệp Chế biến, Thương mại & Năng lượng',
                        'Nhóm VIII: Cổ đông Tiềm năng & Cam kết góp vốn tư nhân',
                      ]
                      const groupMap = new Map()
                      rows.forEach((r) => {
                        const g = r.dataType || 'Nhóm khác'
                        if (!groupMap.has(g)) groupMap.set(g, [])
                        groupMap.get(g).push(r)
                      })

                      const sortedEntries = Array.from(groupMap.entries()).sort(([a], [b]) => {
                        const idxA = groupOrder.indexOf(a)
                        const idxB = groupOrder.indexOf(b)
                        if (idxA !== -1 && idxB !== -1) return idxA - idxB
                        if (idxA !== -1) return -1
                        if (idxB !== -1) return 1
                        return a.localeCompare(b)
                      })

                      return sortedEntries.map(([gName, gRows], gIdx) => {
                        return (
                          <Fragment key={gName}>
                            <GroupRow span={fit.length + 1} title={gName} sub={`${gRows.length} bộ số liệu`} />
                            {gRows.map(renderRow)}
                          </Fragment>
                        )
                      })
                    }

                    if (m.id === 'gl_legal_lib') {
                      const legalList = rows.filter((x) => getLegalRank(x) < 100)
                      const refList = rows.filter((x) => getLegalRank(x) >= 100)
                      return (
                        <>
                          {legalList.length > 0 && <GroupRow span={fit.length + 1} title="Văn bản quy phạm pháp lý" sub={`${legalList.length} văn bản`} />}
                          {legalList.map(renderRow)}
                          {refList.length > 0 && <GroupRow span={fit.length + 1} title="Tài liệu tham khảo" sub={`${refList.length} tài liệu`} />}
                          {refList.map(renderRow)}
                        </>
                      )
                    }

                    return sortItemsPendingFirst(rows, activeM).map(renderRow)
                  })()}
                </tbody>
              </table>
            ) : (
              <div style={{ padding: '32px 16px', textAlign: 'center' }}>
                <Empty
                  icon={m.icon}
                  text={
                    pendingOnly && items.length > 0
                      ? `Tất cả ${items.length} ${m.item} đều đã hoàn tất hoặc không có mục nào cần xử lý.`
                      : items.length
                      ? 'Không có kết quả phù hợp bộ lọc.'
                      : `Chưa có ${m.item} nào. Bấm “Thêm” hoặc “Nhập” từ file Excel/CSV.`
                  }
                />
                {pendingOnly && items.length > 0 && (
                  <button
                    type="button"
                    className="btn primary sm"
                    style={{ marginTop: 12 }}
                    onClick={() => setPendingOnly(false)}
                  >
                    <L.Eye size={14} /> Hiển thị toàn bộ ({items.length} {m.item})
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      <div className="small faint" style={{ marginTop: 8 }}>{rows.length} / {activeItems.length} {activeM.item} · Bấm vào một dòng để xem & chỉnh sửa · Mọi thay đổi được ghi vào tab Hoạt động của dự án.</div>

      {edit && <ItemForm project={project} m={activeM} item={edit} task={task} users={users} isMgr={isMgr} allItems={store.state.items.filter((x) => x.projectId === project.id)} onOpenDocStudio={onOpenDocStudio} onOpenFlightWorkflow={onOpenFlightWorkflow} onOpenTicketImport={() => setTicketImp(true)} onClose={() => setEdit(null)} onSave={(d) => { const id = saveItem(project.id, activeM.id, d, label(d)); if (task && activeM.recordWork) linkTask(id); toast(task && activeM.recordWork ? 'Đã lưu & gắn vào công việc' : 'Đã lưu'); setEdit(null) }}
        onDelete={() => { deleteItems(project.id, [edit.id], `xóa ${label(edit)}`); setEdit(null) }} />}
      {tripAddModal && (
        <AddTripModal
          onClose={() => setTripAddModal(false)}
          onOpenFlightWorkflow={() => onOpenFlightWorkflow && onOpenFlightWorkflow()}
          onOpenTicketImport={() => setTicketImp(true)}
          onOpenDocStudio={() => onOpenDocStudio && onOpenDocStudio({
            template: ['trips', 'gl_trips'].includes(m.id) ? 'flightReq' : 'missionOrder',
            item: items[0] || null
          })}
          onManualAdd={() => setEdit(newItem(m))}
        />
      )}
      {ticketImp && <TicketImport project={project} m={m} items={items} onClose={() => setTicketImp(false)} onDone={(r) => { setTicketImp(false); setEdit(r) }} />}
      {importMenu && (
        <Modal title={`Nhập ${activeM.name}`} onClose={() => setImportMenu(false)} width={520} footer={<button className="btn ghost" onClick={() => setImportMenu(false)}>Đóng</button>}>
          <div style={{ display: 'grid', gap: 10 }}>
            {importOptions.map(([Ic, t, d, fn]) => (
              <button key={t} type="button" className="btn" style={{ justifyContent: 'flex-start', gap: 12, padding: '12px 14px', height: 'auto', textAlign: 'left' }} onClick={() => { setImportMenu(false); fn() }}>
                <Ic size={20} color="var(--teal-700)" />
                <span><b style={{ display: 'block' }}>{t}</b><span className="small muted">{d}</span></span>
              </button>
            ))}
          </div>
        </Modal>
      )}
      {importing && <ImportModal project={project} m={activeM} items={activeItems} onClose={() => setImporting(false)} template={template} />}
      {pasting && <PasteEmail onClose={() => setPasting(false)} onSave={(p) => { saveItem(project.id, m.id, { ...p, box: box || mailBoxOf(p, lecturers), status: 'Mới', topic: guessTopic(p.subject + ' ' + p.body), due: addD(2), files: [], log: [] }, `email “${p.subject}”`); setPasting(false); toast('Đã thêm email') }} />}
    </div>
  )
}
// defaults có thể là mảng cố định hoặc hàm (record) => mảng, để các bước tick-box khớp với loại việc (examType, side, category, docType…)
const checklistDefaults = (fd, record) => (typeof fd.defaults === 'function' ? fd.defaults(record) : fd.defaults) || []
export const newItem = (m) => {
  const o = { ...(m.defaults || {}) }
  m.fields.filter((f) => f.type === 'checklist' && f.defaults).forEach((f) => { o[f.k] = checklistDefaults(f, o).map((text) => ({ text, done: false })) })
  return o
}
const addD = (n) => toISODate(new Date(Date.now() + n * 864e5))
const guessTopic = (t) => {
  const s = normalize(t)
  if (/hoc phi|dong tien|chuyen khoan|hoa don|tuition/.test(s)) return 'Học phí'
  if (/tai khoan|mat khau|lms|email rennes|dang nhap|password|account/.test(s)) return 'Tài khoản Rennes'
  if (/visa|du hoc|nam 3|sang phap|campus france/.test(s)) return 'Du học / visa'
  if (/diem|thi|phuc khao|exam|grade/.test(s)) return 'Khảo thí'
  if (/lich|dang ky|hoc phan|bao luu|lop/.test(s)) return 'Học vụ'
  return 'Khác'
}

/* ---------- Hồ sơ của đoàn: mỗi hàng một loại giấy, cùng kiểu bảng giấy tờ ở mục 05 ---------- */
function TripDocTable({ trip, lecFiles, preview, row, remover, viewer }) {
  const own = (trip.files || []).map((x, i) => ({ x, i, key: 'files' + i }))
  const names = new Set(own.map((o) => o.x.name))
  const shared = lecFiles.filter((x) => !names.has(x.name)).map((x, i) => ({ x, key: 'lec' + i, shared: true }))
  const status = docStatus(trip, lecFiles)
  const used = new Set()
  const take = (re, list) => list.filter((o) => !used.has(o.key) && re.test(docName(o.x.name))).map((o) => { used.add(o.key); return o })
  // bảng kê xét trước để không bị xếp nhầm vào loại khác
  const pay = take(PAY_ROW.re, own)
  const rows = DOC_COLS.map((c) => ({ ...c, files: take(c.re, [...own, ...shared]), state: status[c.k].state }))
  rows.push({ ...PAY_ROW, files: pay, state: pay.length ? 'ok' : 'missing' })
  const rest = own.filter((o) => !used.has(o.key))
  if (rest.length) rows.push({ k: 'other', label: 'Khác', files: rest, state: 'ok' })
  const dm = (d) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : '')
  const icon = (r) => r.state === 'na' ? <span className="faint" title="Không cần">—</span>
    : r.state === 'missing' ? <span title="Chưa có tệp" style={{ color: '#c62828', display: 'inline-flex' }}><L.X size={16} /></span>
    : r.state === 'stale' ? <span title="Tệp cũ, cần tải bản mới" style={{ color: '#b45309', display: 'inline-flex' }}><L.RefreshCw size={14} /></span>
    : <span style={{ color: 'var(--success)', display: 'inline-flex' }}><L.Check size={16} /></span>
  // mỗi loại giấy tờ là một ô, xếp nhiều cột để không bỏ trống chiều ngang
  return (
    <>
      <div className="small muted">{trip.teachFrom ? `Giấy tờ của đợt ${dm(trip.teachFrom)}${trip.teachTo ? '–' + dm(trip.teachTo) : ''}` : 'Giấy tờ của đợt này'}</div>
      <div className="doc-grid">
        {rows.map((r) => {
          const open = r.files.find((o) => o.key === preview)
          return (
            <Fragment key={r.k}>
              <div className={cx('doc-cell', r.state)}>
                <div className="doc-cell-h">{icon(r)}<b>{r.label}</b>{!r.files.length && <span className="faint small">Chưa có tệp</span>}</div>
                {r.files.map((o) => <div key={o.key}>{row(o.x, o.key, o.shared ? null : remover(o.x, o.i, o.key), o.shared ? 'Hồ sơ giảng viên' : '')}</div>)}
              </div>
              {open && <div className="doc-view">{viewer(open.x)}</div>}
            </Fragment>
          )
        })}
      </div>
    </>
  )
}

/* ---------- Form một bản ghi ---------- */
export function ItemForm({ project, m, item, task, users, isMgr, allItems, onOpenDocStudio, onOpenFlightWorkflow, onOpenTicketImport, onClose, onSave, onDelete }) {
  const { state: st, me, saveItem } = useStore()
  const myRole = getUserProjectRole(project, me) || 'member'
  const [ckNew, setCkNew] = useState({})
  const toast = useToast()
  const [f, setF] = useState({ ...item })
  const [base, setBase] = useState({ ...item }) // bản đã lưu gần nhất
  const dirty = !sameData(f, base)
  const canSave = !item.id || dirty // bản ghi mới (có thể đã điền sẵn) luôn lưu được
  const [busy, setBusy] = useState(false)
  // tự mở xem trước file PDF/ảnh đầu tiên
  const [preview, setPreview] = useState(() => {
    for (const fd of m.fields.filter((x) => x.type === 'file')) {
      const i = (item[fd.k] || []).findIndex((x) => isPdf(x) || isImage(x))
      if (i >= 0) return fd.k + i
    }
    return null
  })
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }))
  // bấm chuyển bước / duyệt: cập nhật form và lưu ngay (có ghi nhật ký)
  const applyStep = (patch, label) => {
    const next = { ...f, ...patch }
    setF(next)
    if (item.id) { saveItem(project.id, m.id, { ...next, id: item.id }, label); setBase(next); toast('Đã lưu: ' + label) }
  }
  const [touched, setTouched] = useState({})
  // mở từ màn hình "Hôm nay": cuộn tới đúng ô cần sửa và tô sáng
  useEffect(() => {
    const k = new URLSearchParams(window.location.hash.split('?')[1] || '').get('field')
    if (!k) return
    const tm = setTimeout(() => {
      const el = document.querySelector(`.modal [data-field="${k}"]`)
      if (!el) return
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      el.classList.add('field-focus')
      el.querySelector('input,select,textarea')?.focus({ preventScroll: true })
      setTimeout(() => el.classList.remove('field-focus'), 2600)
    }, 350)
    return () => clearTimeout(tm)
  }, [])
  // khi đổi loại việc (examType/side/category/docType), thêm bước còn thiếu & bỏ bước không áp dụng (giữ nguyên bước đã tick)
  useEffect(() => {
    setF((x) => {
      let next = x
      for (const fd of m.fields) {
        if (fd.type !== 'checklist' || typeof fd.defaults !== 'function') continue
        const applicable = fd.defaults(next)
        const universe = fd.allDefaults || applicable
        const current = next[fd.k] || []
        const have = new Set(current.map((c) => c.text))
        const kept = current.filter((c) => c.done || applicable.includes(c.text) || !universe.includes(c.text))
        const toAdd = applicable.filter((t) => !have.has(t)).map((text) => ({ text, done: false }))
        if (kept.length !== current.length || toAdd.length) next = { ...next, [fd.k]: [...kept, ...toAdd] }
      }
      return next
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.examType, f.side, f.category, f.docType])
  const [attempted, setAttempted] = useState(false)
  const sections = useMemo(() => buildSections(m), [m])
  const labelOf = (k) => m.fields.find((x) => x.k === k)?.label || k
  const errs = {}
  for (const sec of sections) for (const fd of sec.fields) { const e = validate(fd, f[fd.k], f, labelOf); if (e) errs[fd.k] = e }
  const errKeys = Object.keys(errs)
  const need = m.id === 'trips' ? missingFields(f) : {}
  if (m.id === 'trips') for (const sec of sections) for (const fd of sec.fields) if (fd.req && !String(f[fd.k] ?? '').trim()) need[fd.k] = need[fd.k] || 'Bắt buộc nhập'
  // lỗi định dạng hiện ngay khi đã nhập; lỗi "bắt buộc" hiện sau khi rời ô hoặc bấm Lưu
  const shownErr = (k) => (errs[k] && (attempted || touched[k] || String(f[k] ?? '').trim() !== '') ? errs[k] : '')
  // gợi ý nhập nhanh từ các bản ghi đã có cùng phân hệ
  const sugg = useMemo(() => {
    const out = {}
    const same = (allItems || []).filter((x) => x.module === m.id)
    for (const fd of m.fields) {
      if (fd.type && fd.type !== 'text') continue
      if (fd.k === 'note' || /passport|bank|tax|email|phone/i.test(fd.k)) continue
      const vals = [...new Set(same.map((x) => x[fd.k]).filter((v) => typeof v === 'string' && v.trim() && v.length <= 80))].slice(0, 40)
      if (vals.length) out[fd.k] = vals
    }
    return out
  }, [allItems, m])
  const trySave = () => {
    if (errKeys.length) {
      setAttempted(true)
      toast(`Còn ${errKeys.length} ô cần kiểm tra: ${errKeys.slice(0, 3).map(labelOf).join(', ')}${errKeys.length > 3 ? '…' : ''}`)
      const el = document.querySelector(`.modal [data-field="${errKeys[0]}"]`)
      if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.querySelector('input,select,textarea')?.focus({ preventScroll: true }) }
      return
    }
    onSave(f)
  }
  const addFiles = async (k, list) => {
    setBusy(true)
    try { const up = []; for (const file of list) up.push(await uploadFile(project.id, file)); set(k, [...(f[k] || []), ...up]); toast(`Đã tải lên ${up.length} file`) }
    catch (e) { toast(e.message) } finally { setBusy(false) }
  }
  const input = (fd) => {
    const v = f[fd.k] ?? ''
    switch (fd.type) {
      case 'checklist': {
        const list = f[fd.k] || []
        const upd = (l) => set(fd.k, l)
        return (
          <div className="cklist">
            {list.map((x, i) => (
              <label key={i} className={cx('check', x.done && 'done')}>
                <input type="checkbox" checked={!!x.done} onChange={() => upd(list.map((y, j) => (j === i ? { ...y, done: !y.done, by: !y.done ? me.name : '', at: !y.done ? new Date().toISOString() : '' } : y)))} />
                <span className="grow">{x.text}</span>
                {x.done && x.by && <span className="faint small">{x.by} · {fmtDate((x.at || '').slice(0, 10))}</span>}
                <button type="button" className="iconbtn" onClick={(e) => { e.preventDefault(); upd(list.filter((_, j) => j !== i)) }} aria-label="Xóa"><L.X size={13} /></button>
              </label>
            ))}
            <div className="row" style={{ marginTop: 4 }}>
              <input className="input sm" placeholder={fd.ph || 'Thêm mục…'} value={ckNew[fd.k] || ''} onChange={(e) => setCkNew({ ...ckNew, [fd.k]: e.target.value })}
                onKeyDown={(e) => { if (e.key === 'Enter' && (ckNew[fd.k] || '').trim()) { e.preventDefault(); upd([...list, { text: ckNew[fd.k].trim(), done: false }]); setCkNew({ ...ckNew, [fd.k]: '' }) } }} />
            </div>
          </div>
        )
      }
      case 'long':
        if (['docs', 'gl_docs', 'gl_drafts'].includes(m.id) && fd.k === 'note') {
          return (
            <DocComments
              item={f}
              onUpdate={(updated) => {
                setF(updated)
                if (item.id) {
                  setBase(updated)
                  saveItem(project.id, m.id, updated, `góp ý văn bản “${updated.title || updated.docTitle || ''}”`)
                }
              }}
            />
          )
        }
        return <textarea className="textarea" rows={fd.k === 'body' ? 9 : fd.k === 'reportedContent' ? 5 : 3} value={v} onChange={(e) => set(fd.k, e.target.value)} />
      case 'select': return withStatusDot(fd, v, <select className="select" value={v} onChange={(e) => set(fd.k, e.target.value)}><option value="">— Chọn —</option>{v && !(fd.optionsBy?.(f) || fd.options).includes(v) && <option value={v}>{v}</option>}{(fd.optionsBy?.(f) || fd.options).map((o) => <option key={o}>{o}</option>)}</select>)
      case 'ref': {
        const opts = (allItems || []).filter((x) => x.module === fd.ref).sort((a, b) => (b.teachFrom || '').localeCompare(a.teachFrom || ''))
        const lbl = (t) => `${titled(t.lecturer) || t.title || t.id} · ${(t.teachFrom || '').slice(8, 10)}/${(t.teachFrom || '').slice(5, 7)}–${(t.teachTo || '').slice(8, 10)}/${(t.teachTo || '').slice(5, 7)}/${(t.teachTo || '').slice(0, 4)} · ${t.course || ''}`
        const guess = !v && fd.ref === 'trips' ? expenseTrips(f, opts) : []
        return (
          <>
            <select className="select" value={v} onChange={(e) => set(fd.k, e.target.value)}><option value="">— Không thuộc đoàn nào —</option>{opts.map((t) => <option key={t.id} value={t.id}>{lbl(t)}</option>)}</select>
            {guess.length === 1 && <button type="button" className="btn sm ghost" style={{ marginTop: 4 }} onClick={() => set(fd.k, guess[0].id)}><L.Link2 size={13} />Gợi ý: {lbl(guess[0])}</button>}
          </>
        )
      }
      case 'user': return <select className="select" value={v} onChange={(e) => set(fd.k, e.target.value)}><option value="">— Chọn người —</option>{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
      case 'date': return <input className="input" type="date" value={v} onChange={(e) => set(fd.k, e.target.value)} />
      case 'time': return <input className="input" type="time" value={v} onChange={(e) => set(fd.k, e.target.value)} />
      case 'datetime': return <input className="input" type="datetime-local" value={v} onChange={(e) => set(fd.k, e.target.value)} />
      case 'money': return <MoneyInput value={v} cur="VND" onChange={(x) => set(fd.k, x)} />
      case 'number': return fd.cur ? <MoneyInput value={v} cur={fd.cur} onChange={(x) => set(fd.k, x)} /> : <input className="input" type="number" inputMode="numeric" min={0} step="any" placeholder="0" value={v} onChange={(e) => set(fd.k, e.target.value === '' ? '' : +e.target.value)} />
      case 'file': {
        const list = f[fd.k] || []
        const row = (x, key, onRemove, source) => {
          const can = isPdf(x) || isImage(x)
          const shown = preview === key
          return (
            <div className="fileitem">
              {isPdf(x) ? <L.FileText size={16} color="#c62828" /> : isImage(x) ? <L.Image size={16} color="var(--teal-700)" /> : <L.File size={16} color="var(--teal-700)" />}
              <span className="grow ellipsis" title={x.name} style={{ cursor: can ? 'pointer' : 'default' }} onClick={() => can && setPreview(shown ? null : key)}>{x.name}</span>
              {source && <span className="faint small">{source}</span>}
              <span className="faint small">{x.size ? fmtSize(x.size) : ''}</span>
              {can && <button type="button" className={cx('btn sm', shown ? 'primary' : 'ghost')} onClick={() => setPreview(shown ? null : key)}>{shown ? <L.EyeOff size={14} /> : <L.Eye size={14} />}{shown ? 'Ẩn' : 'Xem trước'}</button>}
              <button type="button" className="iconbtn" title="Mở trong tab mới" onClick={() => openFile(x).catch((e) => toast(e.message))}><L.ExternalLink size={14} /></button>
              {onRemove && <button type="button" className="iconbtn" title="Gỡ file" onClick={onRemove}><L.X size={14} /></button>}
            </div>
          )
        }
        const remover = (x, i, key) => () => { if (confirm('Gỡ file này?')) { removeFile(x).catch(() => {}); set(fd.k, list.filter((_, j) => j !== i)); if (preview === key) setPreview(null) } }
        const viewer = (x) => (
          <FilePreview
            file={x}
            item={f}
            onUpdate={(updated) => {
              setF(updated)
              if (item.id) {
                setBase(updated)
                saveItem(project.id, m.id, updated, `góp ý trên file “${x.name}”`)
              }
            }}
          />
        )
        const upload = <label className="btn sm" style={{ alignSelf: 'flex-start' }}><L.Upload size={14} />{busy ? 'Đang tải…' : 'Tải file lên'}<input type="file" multiple hidden onChange={(e) => { addFiles(fd.k, [...e.target.files]); e.target.value = '' }} /></label>
        if (m.id === 'trips') {
          const lecturer = (allItems || []).find((x) => x.module === 'lecturers' && sameName(x.fullName, f.lecturer))
          return <div className="filebox"><TripDocTable trip={f} lecFiles={lecturer?.files || []} preview={preview} row={row} remover={remover} viewer={viewer} />{upload}</div>
        }
        return (
          <div className="filebox">
            {list.map((x, i) => {
              const key = fd.k + i
              return (
                <div key={i} className={cx('fileitem-wrap', preview === key && 'open')}>
                  {row(x, key, remover(x, i, key))}
                  {preview === key && viewer(x)}
                </div>
              )
            })}
            {upload}
          </div>
        )
      }
      case 'email': return <input className="input" type="email" inputMode="email" placeholder={fd.ph || 'ten@domain.com'} value={v} onChange={(e) => set(fd.k, e.target.value)} />
      case 'phone': return <input className="input" type="tel" inputMode="tel" maxLength={20} placeholder={fd.ph || 'VD: 0909 123 456'} value={v} onChange={(e) => set(fd.k, e.target.value)} />
      default: return (
        <>
          <input className="input" type="text" list={sugg[fd.k] ? `dl-${m.id}-${fd.k}` : undefined} autoComplete="off" placeholder={fd.ph || (sugg[fd.k] ? 'Nhập hoặc chọn từ danh sách…' : '')} value={v} onChange={(e) => set(fd.k, e.target.value)} />
          {sugg[fd.k] && <datalist id={`dl-${m.id}-${fd.k}`}>{sugg[fd.k].map((x) => <option key={x} value={x} />)}</datalist>}
        </>
      )
    }
  }
  const fmtC = (c, v) => (c.type === 'eur' ? '€ ' + (+v || 0).toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : c.type === 'money' ? money(v) + ' ₫' : v === '' ? '—' : String(v))
  return (
    <Modal title={item.id ? `${m.name}: ${(m.title === 'fullName' && item.academicTitle ? personName(item) : item[m.title]) || ''}` : `Thêm ${m.item}`} onClose={onClose} width="70vw" className="wide-form"
      footer={<>
        {item.id && isMgr && <button className="btn danger" style={{ marginRight: 'auto' }} title="Xóa" aria-label="Xóa" onClick={() => confirm('Xóa bản ghi này?') && onDelete()}><L.Trash2 size={15} /></button>}
        {item.updatedAt && <span className="small faint" style={{ marginRight: 'auto' }}>Cập nhật {timeAgo(item.updatedAt)}</span>}
        {attempted && errKeys.length > 0 && <span className="sf-errbadge"><L.AlertTriangle size={13} />{errKeys.length} ô cần kiểm tra</span>}
        <button className="btn ghost" onClick={onClose}>Hủy</button>
        <button className="btn primary" disabled={busy || !canSave} title={!canSave ? 'Chưa có thay đổi nào để lưu' : errKeys.length ? 'Cần kiểm tra: ' + errKeys.map(labelOf).join(', ') : ''} onClick={trySave}><L.Save size={15} />Lưu</button>
      </>}>
      {m.id === 'trips' && <TripStagePanel f={f} role={myRole} me={me} expenses={(allItems || []).filter((x) => x.module === 'expenses' && expenseTrips(x, (allItems || []).filter((y) => y.module === 'trips'))[0]?.id === item.id)} onApply={applyStep} />}
      {m.id === 'sessions' && item.id && <SessionVersionBox f={f} />}
      {m.id === 'expenses' && <ExpenseFlowPanel f={f} role={myRole} me={me} onApply={applyStep} />}
      {task && <ApproveBar task={task} compact />}
      <FormTools
        tools={['trips', 'gl_trips'].includes(m.id) ? [
          { label: 'Lập đợt & ghi báo giá vé', icon: 'PlaneTakeoff', primary: true, onClick: () => { onClose(); onOpenFlightWorkflow && onOpenFlightWorkflow() } },
          { label: 'Nhập vé từ PDF', icon: 'TicketsPlane', onClick: () => { onClose(); onOpenTicketImport && onOpenTicketImport() } },
        ] : []}
        docs={(m.docs || []).map((k) => ({ key: k, label: DOC_TEMPLATES[k]?.label || STUDIO_TEMPLATES[k]?.name || k, onClick: () => (onOpenDocStudio && STUDIO_TEMPLATES[k] ? onOpenDocStudio({ template: k, item: f }) : openDoc(k, f, { users: st.users, items: allItems || [] })) }))}
      />
      {m.id === 'trips' && <TripFinancePanel f={f} expenses={(allItems || []).filter((x) => x.module === 'expenses' && expenseTrips(x, (allItems || []).filter((y) => y.module === 'trips'))[0]?.id === item.id)} onAddExpense={item.id ? () => { onClose(); window.location.hash = `#/projects/${project.id}/work/expenses?newTrip=${item.id}` } : null} />}
      {m.id === 'transfers' && <TransferPanel f={f} setF={setF} students={(allItems || []).filter((x) => x.module === 'students')} />}
      {item.id && m.id === 'trips' && <TripLinkBox trip={{ ...item, ...f, id: item.id, projectId: item.projectId || project.id }} items={allItems || []} project={project} onClose={onClose} />}
      {(() => {
        let no = 0
        return packSectionRows(sections).map((row, ri) => (
          <div key={ri} className={row.length > 1 ? 'sf-sec-row' : undefined}>
            {row.map((sec) => {
              no++
              return (
                <FormSection key={sec.title} no={no} title={sec.title} style={row.length > 1 ? { flex: `${sec.width || 12} 1 0%` } : undefined}
                  aside={no === 1 && m.fields.some((x) => x.req) ? <><span className="sf-req">*</span> bắt buộc</> : null}>
                  <FieldRows fields={sec.fields} rowWidth={sectionRowWidth(sec.width)}>
                    {(fd, cap) => (
                      <FieldCell key={fd.k} fd={fd} cap={cap} error={shownErr(fd.k)} need={need[fd.k]} hint={hintOf(fd, f[fd.k])}
                        onBlur={() => !touched[fd.k] && setTouched((t) => ({ ...t, [fd.k]: true }))}>
                        {input(fd)}
                      </FieldCell>
                    )}
                  </FieldRows>
                </FormSection>
              )
            })}
          </div>
        ))
      })()}
      {m.computed && !['trips', 'transfers'].includes(m.id) && (
        <FormSection no={sections.length + 1} title="Giá trị tự tính">
          <FieldRows fields={Object.entries(m.computed).map(([k, c]) => ({ k, label: c.label, type: 'number' }))}>
            {(fd, cap) => <FieldCell key={fd.k} fd={fd} cap={cap}><div className="input" style={{ background: '#f7fafa', fontWeight: 700 }}>{fmtC(m.computed[fd.k], m.computed[fd.k].fn(f))}</div></FieldCell>}
          </FieldRows>
        </FormSection>
      )}
    </Modal>
  )
}

/* ---------- Xem trước file (PDF nhúng, cuộn độc lập; ảnh; bình luận cộng tác) ---------- */
export function FilePreview({ file, height = 560, item, onUpdate }) {
  const [url, setUrl] = useState(null)
  const [err, setErr] = useState('')
  const [showComments, setShowComments] = useState(false)

  const comments = item?.docComments || []
  const openCount = comments.filter((c) => !c.resolved).length

  useEffect(() => {
    let revoke, alive = true
    setUrl(null); setErr('')
    fileUrl(file).then((r) => { if (alive) { setUrl(r.url); revoke = r.revoke } else r.revoke?.() }).catch((e) => alive && setErr(e.message))
    return () => { alive = false; revoke?.() }
  }, [file.path, file.dataUrl, file.name])

  if (err) return <div className="preview-box msg">{err === 'Chưa tải file lên' ? <L.FileX size={22} color="var(--muted)" /> : <L.FileWarning size={22} />}{err}</div>
  if (!url) return <div className="preview-box msg" style={{ height: 120 }}><span className="spin" />Đang tải bản xem trước…</div>

  return (
    <div className="file-preview-wrap" style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden', background: '#fff', marginTop: 8 }}>
      {item && onUpdate && (
        <div className="row between" style={{ padding: '8px 12px', background: '#f7fafa', borderBottom: '1px solid var(--border)', fontSize: 13 }}>
          <div className="row" style={{ gap: 6, fontWeight: 600, color: 'var(--teal-900)' }}>
            <L.FileText size={15} color="var(--teal-700)" />
            <span className="ellipsis" style={{ maxWidth: 280 }}>{file.name}</span>
            {openCount > 0 && (
              <span className="badge" style={{ background: '#fff4e0', color: '#b45309', fontSize: 11, fontWeight: 700, gap: 4, display: 'inline-flex', alignItems: 'center' }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#b45309' }} />
                {openCount} góp ý
              </span>
            )}
          </div>
          <button
            type="button"
            className={cx('btn sm', showComments ? 'primary' : 'ghost')}
            style={{ fontSize: 12, padding: '4px 10px', gap: 6 }}
            onClick={() => setShowComments(!showComments)}
          >
            <L.MessageSquare size={13} />
            {showComments ? 'Ẩn bình luận' : `Bình luận & Góp ý (${comments.length})`}
          </button>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: showComments && item && onUpdate ? '1fr 340px' : '1fr', minHeight: height }}>
        <div className="preview-box" style={{ height, margin: 0, border: 'none', borderRadius: 0 }}>
          {isImage(file) ? (
            <img src={url} alt={file.name} style={{ maxHeight: height, width: '100%', objectFit: 'contain' }} />
          ) : (
            <iframe src={url + '#view=FitH&toolbar=1&navpanes=0'} title={'Xem trước ' + file.name} style={{ width: '100%', height: '100%', border: 'none' }} />
          )}
        </div>
        {showComments && item && onUpdate && (
          <div style={{ borderLeft: '1px solid var(--border)', padding: 12, background: '#f7fafa', overflowY: 'auto', maxHeight: height }}>
            <DocComments item={item} onUpdate={onUpdate} />
          </div>
        )}
      </div>
    </div>
  )
}

/* ---------- Nhập vé máy bay từ PDF ---------- */
/* ---------- Modal chọn phương thức thêm chuyến công tác ---------- */
function AddTripModal({ onClose, onOpenFlightWorkflow, onOpenTicketImport, onOpenDocStudio, onManualAdd }) {
  return (
    <div className="modal-backdrop" onClick={onClose} style={{ zIndex: 1100 }}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 620, width: '92%' }}>
        <div className="modal-head">
          <div>
            <h3 style={{ margin: 0, fontSize: 17, display: 'flex', alignItems: 'center', gap: 8 }}>
              <L.PlaneTakeoff size={20} color="var(--teal-700)" />
              Thêm chuyến công tác
            </h3>
            <div className="small muted" style={{ marginTop: 2 }}>
              Chọn phương thức tạo đợt công tác và bố trí hậu cần
            </div>
          </div>
          <button className="iconbtn" onClick={onClose} aria-label="Đóng"><L.X size={18} /></button>
        </div>

        <div className="modal-body" style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* 1. Lập đợt & ghi báo giá vé */}
          <div
            className="card click"
            style={{
              padding: '14px 16px',
              border: '2px solid var(--teal-600)',
              background: 'var(--teal-50)',
              borderRadius: 12,
              cursor: 'pointer',
            }}
            onClick={() => { onClose(); onOpenFlightWorkflow?.(); }}
          >
            <div className="row between" style={{ alignItems: 'flex-start' }}>
              <div className="row" style={{ gap: 12 }}>
                <div style={{ width: 40, height: 40, borderRadius: 10, background: 'var(--teal-700)', color: '#fff', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                  <L.PlaneTakeoff size={22} />
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <b style={{ fontSize: 15, color: 'var(--teal-900)' }}>Lập đợt & ghi báo giá vé</b>
                    <span className="badge" style={{ background: 'var(--teal-700)', color: '#fff', fontSize: 11, padding: '2px 8px', borderRadius: 99 }}>Khuyến nghị</span>
                  </div>
                  <div className="small muted" style={{ marginTop: 4, lineHeight: 1.45 }}>
                    Chọn giảng viên, nhập lịch giảng, chuyến bay và giá vé theo báo giá thật, rồi xuất phiếu đề nghị đặt vé.
                  </div>
                </div>
              </div>
              <span className="small bold" style={{ color: 'var(--teal-700)', display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0, marginLeft: 8, marginTop: 4 }}>
                Bắt đầu <L.ChevronRight size={14} />
              </span>
            </div>
          </div>

          {/* 2. Nhập vé máy bay (PDF) */}
          <div
            className="card click"
            style={{
              padding: '14px 16px',
              border: '1px solid var(--border)',
              borderRadius: 12,
              cursor: 'pointer',
            }}
            onClick={() => { onClose(); onOpenTicketImport?.(); }}
          >
            <div className="row between" style={{ alignItems: 'flex-start' }}>
              <div className="row" style={{ gap: 12 }}>
                <div style={{ width: 40, height: 40, borderRadius: 10, background: '#fff4e0', color: '#b45309', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                  <L.TicketsPlane size={22} />
                </div>
                <div>
                  <b style={{ fontSize: 14.5 }}>Nhập vé máy bay (PDF / E-ticket)</b>
                  <div className="small muted" style={{ marginTop: 3, lineHeight: 1.45 }}>
                    Tải file vé điện tử PDF, hệ thống tự động bóc tách mã đặt chỗ PNR, số hiệu chuyến bay, chặng bay, giờ bay và chi phí vé.
                  </div>
                </div>
              </div>
              <span className="small bold" style={{ color: '#b45309', display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0, marginLeft: 8, marginTop: 4 }}>
                Nhập file PDF <L.ChevronRight size={14} />
              </span>
            </div>
          </div>

          {/* 3. Mẫu biểu & Xuất Word/PDF */}
          <div
            className="card click"
            style={{
              padding: '14px 16px',
              border: '1px solid var(--border)',
              borderRadius: 12,
              cursor: 'pointer',
            }}
            onClick={() => { onClose(); onOpenDocStudio?.(); }}
          >
            <div className="row between" style={{ alignItems: 'flex-start' }}>
              <div className="row" style={{ gap: 12 }}>
                <div style={{ width: 40, height: 40, borderRadius: 10, background: '#e2f4e9', color: '#1e8a4c', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                  <L.FileSignature size={22} />
                </div>
                <div>
                  <b style={{ fontSize: 14.5 }}>Mẫu biểu & Xuất Word/PDF</b>
                  <div className="small muted" style={{ marginTop: 3, lineHeight: 1.45 }}>
                    Lập văn bản đề xuất đặt vé máy bay, giấy đi đường, kế hoạch công tác theo chuẩn mẫu hành chính UEH.
                  </div>
                </div>
              </div>
              <span className="small bold" style={{ color: '#1e8a4c', display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0, marginLeft: 8, marginTop: 4 }}>
                Mở biểu mẫu <L.ChevronRight size={14} />
              </span>
            </div>
          </div>

          {/* 4. Nhập thủ công */}
          <div
            className="card click"
            style={{
              padding: '14px 16px',
              border: '1px solid var(--border)',
              borderRadius: 12,
              cursor: 'pointer',
            }}
            onClick={() => { onClose(); onManualAdd?.(); }}
          >
            <div className="row between" style={{ alignItems: 'flex-start' }}>
              <div className="row" style={{ gap: 12 }}>
                <div style={{ width: 40, height: 40, borderRadius: 10, background: '#f3f4f6', color: '#4b5563', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                  <L.PencilLine size={22} />
                </div>
                <div>
                  <b style={{ fontSize: 14.5 }}>Nhập thông tin thủ công</b>
                  <div className="small muted" style={{ marginTop: 3, lineHeight: 1.45 }}>
                    Mở form để tự điền chi tiết giảng viên, lịch trình đi/về, khách sạn, chi phí và tài liệu đính kèm.
                  </div>
                </div>
              </div>
              <span className="small bold" style={{ color: 'var(--muted)', display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0, marginLeft: 8, marginTop: 4 }}>
                Điền form <L.ChevronRight size={14} />
              </span>
            </div>
          </div>
        </div>

        <div className="modal-foot" style={{ justifyContent: 'flex-end' }}>
          <button className="btn" onClick={onClose}>Đóng</button>
        </div>
      </div>
    </div>
  )
}

function TicketImport({ project, m, items, onClose, onDone }) {
  const { saveItem } = useStore()
  const toast = useToast()
  const [file, setFile] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [f, setF] = useState(null)
  const [raw, setRaw] = useState('')
  const [target, setTarget] = useState('new')
  const [showRaw, setShowRaw] = useState(false)
  const nz = (x) => normalize(x || '').replace(/^(prof|dr|mr|mrs|ms)\.?\s+/, '')
  const read = async (fl) => {
    setFile(fl); setErr(''); setBusy(true); setF(null)
    try {
      const { pdfText, parseTicket } = await import('./ticket.js')
      const text = await pdfText(fl)
      setRaw(text)
      if (text.replace(/\s/g, '').length < 30) { setErr('PDF này là ảnh scan, không có chữ để đọc. Hãy dùng file e-ticket gốc do hãng/đại lý gửi, hoặc nhập tay.'); return }
      const t = parseTicket(text)
      setF({ lecturer: t.lecturer, outFlight: t.outFlight, departAt: t.departAt, arriveAt: t.arriveAt, returnFlight: t.returnFlight, returnAt: t.returnAt, pnr: t.pnr, ticketNo: t.ticketNo,
        price: t.price || '', currency: t.currency || 'VND', fx: '', legs: t.flights })
      // tự khớp với chuyến có sẵn theo tên GV
      const key = nz(t.lecturer).split(' ').filter((w) => w.length > 2)
      const hit = items.find((x) => key.length && key.filter((w) => nz(x.lecturer).includes(w)).length >= Math.min(2, key.length))
      setTarget(hit ? hit.id : 'new')
      if (!t.flights.length) setErr('Không tìm thấy số hiệu chuyến bay trong file – kiểm tra lại các ô bên dưới hoặc xem “Nội dung đọc được”.')
    } catch (e) { setErr('Không đọc được PDF: ' + e.message) } finally { setBusy(false) }
  }
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }))
  const save = async () => {
    if (f.price && f.currency === 'EUR' && !+f.fx) { setErr('Giá vé bằng EUR: hãy nhập tỷ giá quy đổi thực tế trước khi lưu.'); return }
    setBusy(true)
    try {
      let att = null
      try { att = await uploadFile(project.id, file) } catch (e) { toast(e.message) }
      const base = target === 'new' ? newItem(m) : items.find((x) => x.id === target)
      const ticketVnd = f.price ? (f.currency === 'EUR' ? Math.round(+f.price * +f.fx) : +f.price) : base.ticketCost
      const pick = (k) => (f[k] ? f[k] : base[k])
      const rec = {
        ...base, lecturer: pick('lecturer') || base.lecturer || 'Giảng viên', outFlight: pick('outFlight'), departAt: pick('departAt'), arriveAt: pick('arriveAt'),
        returnFlight: pick('returnFlight'), returnAt: pick('returnAt'), ticketCost: ticketVnd,
        checkIn: base.checkIn || (f.arriveAt || '').slice(0, 10), checkOut: base.checkOut || (f.returnAt || '').slice(0, 10),
        steps: (base.steps || []).map((x) => (/vé máy bay/i.test(x.text) ? { ...x, done: true, at: new Date().toISOString() } : x)),
        files: [...(base.files || []), ...(att ? [att] : [])],
        note: [base.note, `Vé: ${[f.pnr && 'mã đặt chỗ ' + f.pnr, f.ticketNo && 'số vé ' + f.ticketNo, f.price && `giá ${(+f.price).toLocaleString('vi-VN')} ${f.currency}`].filter(Boolean).join(', ')} (đọc từ ${file.name})`].filter(Boolean).join('\n'),
      }
      const id = saveItem(project.id, m.id, rec, `vé máy bay của ${rec.lecturer} (đọc từ PDF)`)
      toast(target === 'new' ? 'Đã tạo chuyến công tác từ vé' : 'Đã cập nhật thông tin vé vào chuyến')
      onDone({ ...rec, id })
    } finally { setBusy(false) }
  }
  const row = (k, label, type = 'text') => (
    <div className="field"><label>{label}</label><input className="input" type={type} value={f[k] || ''} onChange={(e) => set(k, e.target.value)} /></div>
  )
  return (
    <Modal title="Nhập vé máy bay từ PDF" onClose={onClose} width={760}
      footer={<><button className="btn ghost" onClick={onClose}>Hủy</button><button className="btn primary" disabled={!f || busy} onClick={save}><L.Check size={15} />{target === 'new' ? 'Tạo chuyến công tác' : 'Cập nhật vào chuyến đã chọn'}</button></>}>
      <label className="dropzone">
        <L.TicketsPlane size={28} color="var(--teal-600)" />
        <span>{file ? file.name : 'Bấm để chọn file vé máy bay (PDF e-ticket / itinerary)'}</span>
        <span className="small faint" style={{ fontWeight: 400 }}>Đọc được vé Air France, Vietnam Airlines và hầu hết vé điện tử có chữ (không phải ảnh scan)</span>
        <input type="file" accept="application/pdf,.pdf" hidden onChange={(e) => e.target.files[0] && read(e.target.files[0])} />
      </label>
      {busy && <div className="preview-box msg" style={{ height: 60 }}><span className="spin" />Đang đọc vé…</div>}
      {err && <div className="callout review"><L.CircleAlert size={18} color="var(--orange-600)" style={{ flexShrink: 0 }} />{err}</div>}
      {f && (
        <>
          <div className="callout info"><L.ScanText size={18} color="var(--teal-700)" style={{ flexShrink: 0 }} /><div>Đã đọc được <b>{f.legs.length}</b> chặng bay{f.pnr ? <> · mã đặt chỗ <b>{f.pnr}</b></> : ''}. Kiểm tra lại các ô bên dưới trước khi lưu.</div></div>
          {f.legs.length > 0 && (
            <table className="tbl" style={{ fontSize: 13 }}>
              <thead><tr><th>Chuyến</th><th>Chặng</th><th>Khởi hành</th><th>Đến</th></tr></thead>
              <tbody>{f.legs.map((l) => <tr key={l.code}><td><b>{l.code}</b></td><td>{l.from || '?'} → {l.to || '?'}</td><td>{fmtDT(l.depart)}</td><td>{fmtDT(l.arrive)}</td></tr>)}</tbody>
            </table>
          )}
          <div className="field"><label>Lưu vào</label>
            <select className="select" value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="new">+ Tạo chuyến công tác mới</option>
              {items.map((x) => <option key={x.id} value={x.id}>Cập nhật chuyến: {titled(x.lecturer)} – {x.course || ''}</option>)}
            </select>
          </div>
          <div className="form-grid">
            {row('lecturer', 'Giảng viên (tên hành khách)')}
            <div />
            {row('outFlight', 'Chuyến bay đến')}
            {row('returnFlight', 'Chuyến bay về')}
            {row('departAt', 'Khởi hành', 'datetime-local')}
            {row('arriveAt', 'Đến SGN', 'datetime-local')}
            {row('returnAt', 'Giờ bay về', 'datetime-local')}
            {row('pnr', 'Mã đặt chỗ (PNR)')}
            <div className="field"><label>Giá vé</label>
              <div className="row"><MoneyInput value={f.price} cur={f.currency === 'EUR' ? 'EUR' : 'VND'} onChange={(v) => set('price', v)} />
                <select className="select" style={{ width: 90 }} value={f.currency} onChange={(e) => set('currency', e.target.value)}><option>VND</option><option>EUR</option></select></div>
            </div>
            {f.currency === 'EUR' && <div className="field"><label>Tỷ giá quy đổi (VND/EUR)</label><MoneyInput value={f.fx} cur="VND" onChange={(v) => set('fx', v)} /></div>}
          </div>
          <button type="button" className="btn sm ghost" style={{ alignSelf: 'flex-start' }} onClick={() => setShowRaw(!showRaw)}><L.FileText size={14} />{showRaw ? 'Ẩn' : 'Xem'} nội dung đọc được từ PDF</button>
          {showRaw && <pre className="rawtext">{raw}</pre>}
        </>
      )}
    </Modal>
  )
}

/* ---------- Ô nhập tiền: có đơn vị & phân cách hàng nghìn ---------- */
export function MoneyInput({ value, onChange, cur = 'VND', placeholder }) {
  const [focus, setFocus] = useState(false)
  const [txt, setTxt] = useState('')
  const dec = cur === 'EUR'
  const fmt = (v) => (v === '' || v == null || isNaN(+v) ? '' : (+v).toLocaleString('vi-VN', { maximumFractionDigits: dec ? 2 : 0 }))
  const parse = (s) => {
    const t = s.replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.')
    return t === '' ? '' : dec ? Math.round(+t * 100) / 100 : Math.round(+t)
  }
  return (
    <div className="money-in">
      <input className="input" inputMode="decimal" placeholder={placeholder || '0'} value={focus ? txt : fmt(value)}
        onFocus={() => { setFocus(true); setTxt(fmt(value)) }} onBlur={() => setFocus(false)}
        onChange={(e) => { setTxt(e.target.value); const v = parse(e.target.value); onChange(v === '' || !isNaN(v) ? v : value) }} />
      <span className="cur">{cur === 'EUR' ? '€' : cur === 'VND/EUR' ? 'VND/€' : '₫'}</span>
    </div>
  )
}

/* ---------- Nhập từ CSV/Excel ---------- */
function ImportModal({ project, m, items, onClose, template }) {
  const { saveItems } = useStore()
  const toast = useToast()
  const [rows, setRows] = useState(null)
  const [err, setErr] = useState('')
  const keyField = m.id === 'students' ? 'studentId' : null
  const onFile = async (file) => {
    setErr('')
    if (/\.xlsx?$/i.test(file.name)) { setErr('Hãy lưu file Excel dưới dạng CSV (File → Save As → CSV UTF-8) rồi tải lên.'); return }
    const data = parseCSV(await file.text())
    if (data.length < 2) { setErr('File không có dữ liệu.'); return }
    const head = data[0].map((h) => normalize(h.trim()))
    const map = head.map((h) => m.fields.find((f) => normalize(f.label) === h || normalize(f.k) === h || normalize(f.label).startsWith(h) && h.length > 2))
    if (!map.some(Boolean)) { setErr('Không nhận ra cột nào. Hãy dùng file mẫu (dòng đầu là tên cột).'); return }
    const out = data.slice(1).map((r) => {
      const o = {}
      map.forEach((f, i) => {
        if (!f || r[i] == null || r[i] === '') return
        let v = r[i].trim()
        if (f.type === 'date') v = normDate(v)
        if (f.type === 'money' || f.type === 'number') v = +v.replace(/[^\d.-]/g, '') || 0
        if (f.type === 'select') v = f.options.find((x) => normalize(x) === normalize(v)) || v
        o[f.k] = v
      })
      return o
    }).filter((o) => Object.keys(o).length)
    setRows({ list: out, cols: map.filter(Boolean).map((f) => f.label) })
  }
  const commit = () => {
    let upd = 0
    const list = rows.list.map((o) => {
      const ex = keyField && o[keyField] && items.find((x) => x[keyField] === o[keyField])
      if (ex) { upd++; return { ...ex, ...o } }
      return o
    })
    saveItems(project.id, m.id, list, `nhập ${list.length} ${m.item} từ file (${upd} cập nhật, ${list.length - upd} mới)`)
    toast(`Đã nhập ${list.length} ${m.item}`)
    onClose()
  }
  return (
    <Modal title={`Nhập ${m.name} từ Excel/CSV`} onClose={onClose} width={640}
      footer={<><button className="btn ghost" onClick={onClose}>Hủy</button><button className="btn primary" disabled={!rows?.list.length} onClick={commit}><L.Upload size={15} />Nhập {rows?.list.length || ''} dòng</button></>}>
      <ol className="small" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.8 }}>
        <li>Tải <a href="#" onClick={(e) => { e.preventDefault(); template() }}>file mẫu CSV</a> (mở bằng Excel), điền dữ liệu, lưu lại dạng <b>CSV UTF-8</b>.</li>
        <li>Dòng đầu là tên cột (giống file mẫu). Ngày dạng dd/mm/yyyy hoặc yyyy-mm-dd.</li>
        {keyField && <li>Nếu <b>MSSV</b> đã có trong hệ thống → dòng đó sẽ <b>cập nhật</b> thay vì tạo mới.</li>}
      </ol>
      <label className="dropzone">
        <L.FileSpreadsheet size={28} color="var(--teal-600)" />
        <span>Bấm để chọn file CSV</span>
        <input type="file" accept=".csv,.txt,.tsv,.xlsx,.xls" hidden onChange={(e) => e.target.files[0] && onFile(e.target.files[0])} />
      </label>
      {err && <div className="callout review"><L.CircleAlert size={18} color="var(--orange-600)" />{err}</div>}
      {rows && <div className="callout info"><L.CheckCircle2 size={18} color="var(--teal-700)" /><div>Đọc được <b>{rows.list.length}</b> dòng · cột nhận diện: {rows.cols.join(', ')}</div></div>}
    </Modal>
  )
}

function PasteEmail({ onClose, onSave }) {
  const [t, setT] = useState('')
  return (
    <Modal title="Dán nội dung email" onClose={onClose} width={640}
      footer={<><button className="btn ghost" onClick={onClose}>Hủy</button><button className="btn primary" disabled={!t.trim()} onClick={() => onSave(parsePasted(t))}>Thêm vào hộp thư</button></>}>
      <div className="small muted">Mở email trong Outlook/Gmail → chọn toàn bộ (kể cả dòng Từ/From, Tiêu đề/Subject) → sao chép và dán vào đây. Hệ thống tự tách người gửi, tiêu đề và nội dung.</div>
      <textarea className="textarea" rows={12} autoFocus value={t} onChange={(e) => setT(e.target.value)} placeholder={'From: Nguyễn Văn A <a.nguyen@st.ueh.edu.vn>\nSubject: Xin hỗ trợ tài khoản LMS Rennes\n\nEm chào thầy cô, …'} />
    </Modal>
  )
}

/* ---------- Xét điều kiện bằng Rennes ---------- */
function Eligibility({ rows, students, pendingOnly, totalItems, onClearPending }) {
  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' })
  const [flt, setFlt] = useState({})
  const [activeMenuCol, setActiveMenuCol] = useState(null)

  const by = useMemo(() => {
    const o = {}
    rows.forEach((r) => { if (r.studentId) (o[r.studentId] ||= []).push(r) })
    return o
  }, [rows])

  const baseList = useMemo(() => {
    const map = new Map()

    // Khởi tạo từ danh sách sinh viên
    students.forEach((stu) => {
      const isK52 = (stu.cohort && stu.cohort.includes('52')) || (stu.className && stu.className.includes('52')) || stu.studentId.startsWith('SV26')
      map.set(stu.studentId, {
        sid: stu.studentId,
        name: stu.fullName,
        cls: stu.className || '',
        cohort: isK52 ? 'K52' : 'K50–K51',
        dual: stu.dualDegree || 'Có',
        n: 0,
        total: 0,
        hpSummary: '0/0',
        avg: null,
        avg10: null,
        low: [],
        ok: false,
        statusText: 'Chưa có điểm'
      })
    })

    // Tính toán theo điểm số từ rows
    Object.entries(by).forEach(([sid, g]) => {
      const scored = g.filter((x) => x.score20 !== '' && x.score20 != null)
      const avg = scored.length ? scored.reduce((s, x) => s + +x.score20, 0) / scored.length : null
      const low = scored.filter((x) => +x.score20 < MOA.passMark20)
      const stu = students.find((x) => x.studentId === sid)
      const ok = scored.length > 0 && avg >= MOA.passMark20 && !low.length
      const avg10 = avg == null ? null : +(avg / 2).toFixed(2)
      const statusText = scored.length === 0 ? 'Chưa có điểm' : ok ? 'Đủ điều kiện' : 'Chưa đủ điều kiện'
      const existing = map.get(sid) || {}
      const isK52 = (stu?.cohort && stu.cohort.includes('52')) || (stu?.className && stu.className.includes('52')) || sid.startsWith('SV26') || (existing.cls && existing.cls.includes('52'))

      map.set(sid, {
        ...existing,
        sid,
        name: stu?.fullName || g[0]?.fullName || existing.name,
        cls: stu?.className || existing.cls || '',
        cohort: isK52 ? 'K52' : 'K50–K51',
        dual: stu?.dualDegree || existing.dual || 'Có',
        n: scored.length,
        total: g.length,
        hpSummary: `${scored.length}/${g.length}`,
        avg: avg == null ? null : +avg.toFixed(2),
        avg10,
        low,
        ok,
        statusText
      })
    })

    return Array.from(map.values())
  }, [rows, students, by])

  // Bỏ cột 'cls' (Lớp/khóa) để vừa vặn tầm nhìn không cần kéo thanh cuộn ngang
  const eligCols = useMemo(() => [
    { k: 'sid', label: 'MSSV', type: 'text', w: 85 },
    { k: 'name', label: 'Họ tên', type: 'text', minW: 135 },
    { k: 'dual', label: 'Song bằng', type: 'select', w: 80, align: 'center' },
    { k: 'hpSummary', label: 'HP có điểm', type: 'text', w: 85, align: 'center' },
    { k: 'avg', label: 'TB /20', type: 'number', w: 75, align: 'right' },
    { k: 'avg10', label: 'TB /10', type: 'number', w: 75, align: 'right' },
    { k: 'statusText', label: 'Kết quả', type: 'select', w: 120, align: 'center' }
  ], [])

  const uniqueValuesMap = useMemo(() => {
    const map = {}
    eligCols.forEach((col) => {
      const counts = {}
      baseList.forEach((item) => {
        const val = item[col.k] == null || item[col.k] === '' ? '(Trống)' : String(item[col.k])
        counts[val] = (counts[val] || 0) + 1
      })
      map[col.k] = Object.entries(counts)
        .map(([value, count]) => ({ value, count }))
        .sort((a, b) => a.value.localeCompare(b.value, 'vi'))
    })
    return map
  }, [eligCols, baseList])

  const list = useMemo(() => {
    let filtered = baseList.filter((item) => {
      for (const [k, v] of Object.entries(flt)) {
        if (!v) continue
        const cellVal = item[k] == null || item[k] === '' ? '(Trống)' : String(item[k])
        if (Array.isArray(v)) {
          if (v.length > 0 && !v.includes(cellVal)) return false
        } else {
          if (cellVal !== v) return false
        }
      }
      return true
    })

    if (sortConfig.key) {
      filtered.sort((a, b) => {
        const valA = a[sortConfig.key]
        const valB = b[sortConfig.key]
        const emptyA = valA == null || valA === ''
        const emptyB = valB == null || valB === ''
        if (emptyA && emptyB) return 0
        if (emptyA) return 1
        if (emptyB) return -1
        let cmp = 0
        if (['avg', 'avg10', 'n', 'total'].includes(sortConfig.key)) {
          cmp = (Number(valA) || 0) - (Number(valB) || 0)
        } else {
          cmp = String(valA).localeCompare(String(valB), 'vi', { numeric: true })
        }
        return sortConfig.direction === 'desc' ? -cmp : cmp
      })
    } else {
      filtered.sort((a, b) => (a.ok === b.ok ? (a.name || '').localeCompare(b.name || '') : a.ok ? 1 : -1))
    }
    return filtered
  }, [baseList, flt, sortConfig])

  // Tách thành 2 bảng của 2 khóa: K50–K51 ở trên, K52 ở dưới
  const k50_51_rows = useMemo(() => {
    return list.filter((x) => x.cohort === 'K50–K51' || x.cls.includes('K50') || x.cls.includes('K51') || x.sid.startsWith('SV24') || x.sid.startsWith('SV25'))
  }, [list])

  const k52_rows = useMemo(() => {
    return list.filter((x) => x.cohort === 'K52' || x.cls.includes('K52') || x.sid.startsWith('SV26'))
  }, [list])

  if (!list.length && !Object.keys(flt).length) {
    return (
      <div className="card" style={{ padding: 32, textAlign: 'center' }}>
        <Empty icon="Award" text={pendingOnly && totalItems > 0 ? `Tất cả ${totalItems} điểm học phần đều đạt yêu cầu (không có học phần nào dưới 10/20 hoặc đang chờ điểm).` : "Chưa có điểm. Nhập điểm từ bảng điểm Rennes (CSV) ở nút “Nhập”."} />
        {pendingOnly && totalItems > 0 && (
          <button type="button" className="btn primary sm" style={{ marginTop: 14, display: 'inline-flex', alignItems: 'center', gap: 6 }} onClick={onClearPending}>
            <L.Eye size={14} /> Hiển thị toàn bộ ({totalItems} điểm)
          </button>
        )}
      </div>
    )
  }

  const okN = baseList.filter((x) => x.ok).length

  // Hàm render bảng cho từng khóa, không có cột LỚP, chiều rộng gọn vừa khít trang
  const renderCohortTable = (cohortRows, title, badgeColor, subtext) => {
    const okCount = cohortRows.filter((x) => x.ok).length
    return (
      <div style={{ marginBottom: 18 }}>
        <div
          style={{
            padding: '8px 14px',
            background: '#f7fafa',
            borderBottom: '1px solid var(--border)',
            borderTop: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <L.GraduationCap size={16} color={badgeColor} />
            <b style={{ color: '#10282b', fontSize: 13.5 }}>{title}</b>
            <span style={{ fontSize: 12, color: '#5d7275' }}>({cohortRows.length} sinh viên)</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
            <span style={{ color: '#1e8a4c', background: '#e2f4e9', border: '1px solid #bfe3cc', padding: '1px 8px', borderRadius: 99, fontWeight: 600 }}>
              {okCount}/{cohortRows.length} đủ điều kiện
            </span>
            {subtext && <span style={{ color: '#5d7275' }}>· {subtext}</span>}
          </div>
        </div>

        <table className="tbl ws-tbl ws-tbl-compact" style={{ width: '100%', tableLayout: 'auto' }}>
          <thead>
            <tr>
              {eligCols.map((col) => (
                <th
                  key={col.k}
                  style={{
                    width: col.w ? `${col.w}px` : undefined,
                    minWidth: col.minW ? `${col.minW}px` : undefined,
                    textAlign: col.align || 'left'
                  }}
                >
                  <ExcelColumnHeader
                    colKey={col.k}
                    label={col.label}
                    type={col.type}
                    align={col.align || 'left'}
                    sortConfig={sortConfig}
                    onSort={(key, dir) => setSortConfig({ key, direction: dir })}
                    filterValue={flt[col.k]}
                    onFilter={(val) =>
                      setFlt((prev) => {
                        const next = { ...prev }
                        if (val == null || (Array.isArray(val) && val.length === 0)) {
                          delete next[col.k]
                        } else {
                          next[col.k] = val
                        }
                        return next
                      })
                    }
                    uniqueValues={uniqueValuesMap[col.k] || []}
                    activeMenuCol={activeMenuCol}
                    setActiveMenuCol={setActiveMenuCol}
                  />
                </th>
              ))}
              <th style={{ minWidth: 150, maxWidth: 220 }}>Học phần dưới 10/20</th>
            </tr>
          </thead>
          <tbody>
            {cohortRows.length === 0 ? (
              <tr>
                <td colSpan={eligCols.length + 1} style={{ textAlign: 'center', padding: '24px 12px', color: '#5d7275' }}>
                  Không có sinh viên nào khớp bộ lọc trong khóa này.
                </td>
              </tr>
            ) : (
              cohortRows.map((x) => (
                <tr key={x.sid}>
                  <td style={{ whiteSpace: 'nowrap' }}>{x.sid}</td>
                  <td style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{x.name}</td>
                  <td style={{ textAlign: 'center' }}>{x.dual && <Pill v={x.dual} />}</td>
                  <td className="num" style={{ textAlign: 'center' }}>{x.hpSummary}</td>
                  <td className="num" style={{ textAlign: 'right', fontWeight: 700 }}>{x.avg == null ? '—' : x.avg.toFixed(2)}</td>
                  <td className="num" style={{ textAlign: 'right' }}>{x.avg10 == null ? '—' : (x.avg / 2).toFixed(2)}</td>
                  <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                    <Pill v={x.statusText} />
                  </td>
                  <td className="small" style={{ maxWidth: 220, whiteSpace: 'normal', lineHeight: 1.3, wordBreak: 'break-word' }}>
                    {x.low.length ? (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                        {x.low.map((l) => (
                          <span key={l.course} style={{ color: '#c62828', background: '#fdecec', padding: '1px 6px', borderRadius: 4, fontSize: 11, display: 'inline-block' }}>
                            {l.course} <b>({l.score20})</b>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    )
  }

  return (
    <div className="card tbl-wrap">
      <div className="callout info" style={{ margin: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <L.Info size={18} color="var(--teal-700)" style={{ flexShrink: 0 }} />
          <div>Điều kiện (MOA Điều 9): điểm TB các học phần GV Rennes giảng năm 2–3 <b>≥ 10/20</b> và <b>không học phần nào &lt; 10/20</b>. Hiện <b>{okN}/{baseList.length}</b> SV đang đủ điều kiện.</div>
        </div>
        {Object.keys(flt).length > 0 && (
          <button type="button" className="btn sm ghost" onClick={() => setFlt({})} style={{ color: '#b45309', fontWeight: 600 }}>
            <L.FilterX size={13} /> Bỏ lọc ({list.length}/{baseList.length} SV)
          </button>
        )}
      </div>

      {/* BẢNG 1: KHÓA K50–K51 (Song bằng đợt 1) */}
      {renderCohortTable(
        k50_51_rows,
        'Khóa K50–K51',
        'var(--teal-700)',
        'Đợt xét tốt nghiệp & Giai đoạn 2 đầu tiên'
      )}

      {/* BẢNG 2: KHÓA K52 (Song bằng đợt 2) */}
      {renderCohortTable(
        k52_rows,
        'Khóa K52',
        '#d4712f',
        'Tân sinh viên năm 1 song bằng'
      )}
    </div>
  )
}

/* ---------- Bảng điểm chi tiết từng học phần Rennes ---------- */
function GradesTableView({ rows, sel, setSel, onOpen }) {
  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' })
  const [flt, setFlt] = useState({})
  const [activeMenuCol, setActiveMenuCol] = useState(null)

  const gradeCols = useMemo(() => [
    { k: 'studentId', label: 'MSSV', type: 'text', w: 85 },
    { k: 'fullName', label: 'Họ và tên', type: 'text', w: 140 },
    { k: 'course', label: 'Học phần', type: 'text', minW: 160 },
    { k: 'term', label: 'Học kỳ', type: 'text', w: 75, align: 'center' },
    { k: 'score20', label: 'Điểm /20', type: 'number', w: 85, align: 'right' },
    { k: 'score10', label: 'Quy đổi /10', type: 'number', w: 85, align: 'right' },
    { k: 'result', label: 'Kết quả', type: 'select', w: 110, align: 'center' }
  ], [])

  const enrichedRows = useMemo(() => {
    return rows.map((r) => {
      const sc10 = r.score20 === '' || r.score20 == null ? '' : (Math.round((+r.score20 / 2) * 100) / 100).toFixed(2)
      const pass = r.score20 !== '' && r.score20 != null && +r.score20 >= 10
      const result = r.score20 === '' || r.score20 == null ? 'Chưa có điểm' : pass ? 'Đạt' : 'Dưới 10/20'
      return {
        ...r,
        score10: sc10,
        result
      }
    })
  }, [rows])

  const uniqueValuesMap = useMemo(() => {
    const map = {}
    gradeCols.forEach((col) => {
      const counts = {}
      enrichedRows.forEach((r) => {
        const val = r[col.k] == null || r[col.k] === '' ? '(Trống)' : String(r[col.k])
        counts[val] = (counts[val] || 0) + 1
      })
      map[col.k] = Object.entries(counts)
        .map(([value, count]) => ({ value, count }))
        .sort((a, b) => a.value.localeCompare(b.value, 'vi'))
    })
    return map
  }, [gradeCols, enrichedRows])

  const processedRows = useMemo(() => {
    let list = enrichedRows.filter((r) => {
      for (const [k, v] of Object.entries(flt)) {
        if (!v) continue
        const cellVal = r[k] == null || r[k] === '' ? '(Trống)' : String(r[k])
        if (Array.isArray(v)) {
          if (v.length > 0 && !v.includes(cellVal)) return false
        } else {
          if (cellVal !== v) return false
        }
      }
      return true
    })

    if (sortConfig.key) {
      list.sort((a, b) => {
        const valA = a[sortConfig.key]
        const valB = b[sortConfig.key]
        const emptyA = valA == null || valA === ''
        const emptyB = valB == null || valB === ''
        if (emptyA && emptyB) return 0
        if (emptyA) return 1
        if (emptyB) return -1
        let cmp = 0
        if (['score20', 'score10'].includes(sortConfig.key)) {
          cmp = (Number(valA) || 0) - (Number(valB) || 0)
        } else {
          cmp = String(valA).localeCompare(String(valB), 'vi', { numeric: true })
        }
        return sortConfig.direction === 'desc' ? -cmp : cmp
      })
    }
    return list
  }, [enrichedRows, flt, sortConfig])

  if (!rows.length) {
    return <div className="card" style={{ padding: 32, textAlign: 'center' }}><Empty icon="Award" text="Chưa có điểm học phần." /></div>
  }
  return (
    <div className="card tbl-wrap">
      {Object.keys(flt).length > 0 && (
        <div style={{ padding: '8px 12px', background: '#fff4e0', borderBottom: '1px solid #f5d9a8', display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12 }}>
          <span style={{ color: '#b45309', fontWeight: 600 }}>
            Đang lọc bảng điểm: hiển thị {processedRows.length}/{enrichedRows.length} dòng
          </span>
          <button type="button" className="btn sm ghost" onClick={() => setFlt({})} style={{ color: '#b45309', fontWeight: 700, padding: '1px 6px', height: 20 }}>
            <L.X size={12} /> Bỏ lọc
          </button>
        </div>
      )}
      <table className="tbl ws-tbl ws-tbl-compact" style={{ width: '100%', tableLayout: 'auto' }}>
        <thead>
          <tr>
            <th style={{ width: 34 }}>
              <input
                type="checkbox"
                checked={sel.length === processedRows.length && processedRows.length > 0}
                onChange={(e) => setSel(e.target.checked ? processedRows.map((r) => r.id) : [])}
              />
            </th>
            {gradeCols.map((col) => (
              <th
                key={col.k}
                style={{
                  width: col.w ? `${col.w}px` : undefined,
                  minWidth: col.minW ? `${col.minW}px` : undefined,
                  textAlign: col.align || 'left'
                }}
              >
                <ExcelColumnHeader
                  colKey={col.k}
                  label={col.label}
                  type={col.type}
                  align={col.align || 'left'}
                  sortConfig={sortConfig}
                  onSort={(key, dir) => setSortConfig({ key, direction: dir })}
                  filterValue={flt[col.k]}
                  onFilter={(val) =>
                    setFlt((prev) => {
                      const next = { ...prev }
                      if (val == null || (Array.isArray(val) && val.length === 0)) {
                        delete next[col.k]
                      } else {
                        next[col.k] = val
                      }
                      return next
                    })
                  }
                  uniqueValues={uniqueValuesMap[col.k] || []}
                  activeMenuCol={activeMenuCol}
                  setActiveMenuCol={setActiveMenuCol}
                />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {processedRows.map((r) => {
            const pass = r.score20 !== '' && r.score20 != null && +r.score20 >= 10
            return (
              <tr key={r.id} className={cx('click', sel.includes(r.id) && 'selrow')} onClick={() => onOpen(r)}>
                <td onClick={(e) => e.stopPropagation()}>
                  <input
                    type="checkbox"
                    checked={sel.includes(r.id)}
                    onChange={(e) => setSel(e.target.checked ? [...sel, r.id] : sel.filter((x) => x !== r.id))}
                  />
                </td>
                <td style={{ whiteSpace: 'nowrap' }}>{r.studentId}</td>
                <td style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{r.fullName}</td>
                <td style={{ whiteSpace: 'normal', lineHeight: 1.35, wordBreak: 'break-word' }}>{r.course}</td>
                <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>{r.term || '—'}</td>
                <td className="num" style={{ textAlign: 'right', fontWeight: 700, color: pass ? 'var(--text)' : '#c62828' }}>
                  {r.score20 === '' || r.score20 == null ? '—' : Number(r.score20).toFixed(2)}
                </td>
                <td className="num" style={{ textAlign: 'right' }}>{r.score10 || '—'}</td>
                <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                  <Pill v={r.result} />
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

/* ---------- Modal Cập nhật nhanh trạng thái Buổi học (Hoàn thành / Dời / Hủy) ---------- */
function SessionQuickModal({ session, project, sessNo, onClose, onEditFull }) {
  const { saveItem, createTask } = useStore()
  const toast = useToast()
  const [reschedule, setReschedule] = useState(null) // null | 'choose' | 'fillNow'
  const [mk, setMk] = useState({ makeupDate: '', makeupStart: session.start || '', makeupEnd: session.end || '', makeupRoom: session.room || '' })

  const when = `ca ${session.start || '?'} ngày ${fmtDate(session.date)}`

  const setStatus = (statusLabel, patch = {}, activityText) => {
    saveItem(
      project.id,
      'sessions',
      { ...session, status: statusLabel, ...patch },
      null,
      { activityText: activityText || `cập nhật trạng thái buổi ${sessNo} môn “${session.course}” thành “${statusLabel}”` }
    )
    toast(statusLabel === 'Đã dạy' ? 'Đã hoàn thành buổi học' : statusLabel === 'Hủy' ? 'Đã đánh dấu hủy buổi học' : `Đã chuyển sang “${statusLabel}”`)
    onClose()
  }

  const confirmCancel = () => setStatus('Hủy', {}, `đã hủy buổi học môn “${session.course}” (buổi ${sessNo}) ${when}`)

  const fillMakeupNow = () => {
    if (!mk.makeupDate) { toast('Chọn ngày dạy bù trước đã'); return }
    setStatus('Dời lịch', mk, `đã dời buổi học môn “${session.course}” (buổi ${sessNo}) ${when} sang ${fmtDate(mk.makeupDate)}${mk.makeupStart ? ` lúc ${mk.makeupStart}` : ''}`)
  }

  const fillMakeupLater = () => {
    saveItem(
      project.id, 'sessions', { ...session, status: 'Dời lịch' }, null,
      { activityText: `đã dời buổi học môn “${session.course}” (buổi ${sessNo}) ${when} — chưa có lịch dạy bù` }
    )
    createTask({
      title: `Điền lịch dạy bù: ${session.course} (buổi ${sessNo}, ${when})`,
      projectId: project.id,
      categoryId: 'c03',
      priority: 'high',
      dueDate: addDays(3),
      links: { sessions: session.id },
      description: `Buổi học môn "${session.course}" ${when} đã dời lịch nhưng chưa có lịch dạy bù. Vào buổi học này để điền ngày/giờ dạy bù.`,
    })
    toast('Đã dời lịch · đã tạo việc nhắc điền lịch dạy bù')
    onClose()
  }

  const cls = session.teachingGroup || session.className || (session.cohort?.includes('52') ? 'K52 · 01' : 'K51 · FBDPF1')
  const isDone = session.status === 'Đã dạy'
  const isCancel = session.status === 'Hủy'
  const isPostponed = session.status === 'Dời lịch'

  return (
    <Modal title={`Buổi học: ${session.course} (${sessNo})`} onClose={onClose} width={480}>
      <div className="stack" style={{ gap: 14 }}>
        <div style={{ background: '#f7fafa', padding: '14px 16px', borderRadius: 10, border: '1px solid #e3eaeb' }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: '#10282b', marginBottom: 4 }}>
            {session.course} <span style={{ color: 'var(--teal-700)' }}>({sessNo})</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 13, marginTop: 10 }}>
            <div><span className="muted">Ngày:</span> <b>{fmtDate(session.date)}</b></div>
            <div><span className="muted">⏰ Giờ:</span> <b>{session.start} – {session.end}</b></div>
            <div><span className="muted">Lớp:</span> <b>{cls}</b></div>
            <div><span className="muted">Phòng:</span> <b>{session.room ? `P.${session.room}` : 'Chưa xếp'}</b></div>
            <div style={{ gridColumn: 'span 2' }}>
              <span className="muted">Giảng viên:</span> <b>{titled(session.lecturer) || 'Chưa phân công'} ({session.side || 'UEH'})</b>
            </div>
            {isPostponed && session.makeupDate && (
              <div style={{ gridColumn: 'span 2' }}>
                <span className="muted">Dạy bù:</span> <b>{fmtDate(session.makeupDate)}{session.makeupStart ? ` · ${session.makeupStart}–${session.makeupEnd || ''}` : ''}{session.makeupRoom ? ` · P.${session.makeupRoom}` : ''}</b>
              </div>
            )}
            <div style={{ gridColumn: 'span 2', display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
              <span className="muted">Trạng thái hiện tại:</span>
              <span className={cx('badge', isDone ? 'pill-teal' : (isCancel || isPostponed) ? 'pill-warn' : 'pill-info')}>
                {session.status || 'Dự kiến'}
              </span>
            </div>
          </div>
        </div>

        {!reschedule ? (
          <div>
            <label style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: '#5d7275', display: 'block', marginBottom: 8 }}>
              Cập nhật tình trạng buổi học:
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <button
                type="button"
                className="btn"
                style={{
                  background: 'var(--teal-700)',
                  color: '#fff',
                  borderColor: 'var(--teal-700)',
                  justifyContent: 'center',
                  fontWeight: 700,
                  padding: '10px 14px',
                  gap: 6,
                }}
                onClick={() => setStatus('Đã dạy', {}, `đã hoàn thành buổi học môn “${session.course}” (buổi ${sessNo}) ${when}`)}
              >
                <L.CheckCircle2 size={16} />
                Hoàn thành (Đã dạy)
              </button>

              <button
                type="button"
                className="btn"
                style={{
                  background: 'var(--orange-600)',
                  color: '#fff',
                  borderColor: 'var(--orange-600)',
                  justifyContent: 'center',
                  fontWeight: 700,
                  padding: '10px 14px',
                  gap: 6,
                }}
                onClick={() => setReschedule('choose')}
              >
                <L.CalendarClock size={16} />
                Dời lịch
              </button>
            </div>

            <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
              <button
                type="button"
                className="btn sm ghost"
                style={{ flex: 1, justifyContent: 'center', color: 'var(--danger)' }}
                onClick={confirmCancel}
              >
                <L.XCircle size={14} /> Hủy
              </button>
              <button
                type="button"
                className="btn sm"
                style={{ flex: 1, justifyContent: 'center' }}
                onClick={() => setStatus('Đã xác nhận', {}, `đã xác nhận buổi học môn “${session.course}” (buổi ${sessNo}) ${when}`)}
              >
                <L.Clock size={14} /> Đã xác nhận
              </button>
            </div>
          </div>
        ) : reschedule === 'choose' ? (
          <div style={{ border: '1px solid var(--orange-200, #f3d3b8)', background: 'var(--orange-50)', borderRadius: 10, padding: 14 }}>
            <div style={{ fontWeight: 700, color: 'var(--orange-700)', marginBottom: 10 }}>
              <L.CalendarClock size={15} style={{ verticalAlign: -2, marginRight: 6 }} />
              Dời lịch buổi học — bạn muốn điền lịch dạy bù khi nào?
            </div>
            <div className="stack" style={{ gap: 8 }}>
              <button type="button" className="btn" style={{ justifyContent: 'center', background: 'var(--orange-600)', color: '#fff', borderColor: 'var(--orange-600)' }} onClick={() => setReschedule('fillNow')}>
                <L.CalendarCheck2 size={15} /> Điền lịch dạy bù ngay
              </button>
              <button type="button" className="btn sm ghost" style={{ justifyContent: 'center' }} onClick={fillMakeupLater}>
                <L.BellRing size={14} /> Điền sau (tạo việc nhắc)
              </button>
              <button type="button" className="btn sm ghost" style={{ justifyContent: 'center' }} onClick={() => setReschedule(null)}>Quay lại</button>
            </div>
          </div>
        ) : (
          <div style={{ border: '1px solid var(--orange-200, #f3d3b8)', background: 'var(--orange-50)', borderRadius: 10, padding: 14 }}>
            <div style={{ fontWeight: 700, color: 'var(--orange-700)', marginBottom: 10 }}>Lịch dạy bù</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div className="field"><label>Ngày dạy bù *</label><input type="date" className="input" value={mk.makeupDate} onChange={(e) => setMk({ ...mk, makeupDate: e.target.value })} /></div>
              <div className="field"><label>Phòng</label><input type="text" className="input" value={mk.makeupRoom} onChange={(e) => setMk({ ...mk, makeupRoom: e.target.value })} /></div>
              <div className="field"><label>Giờ bắt đầu</label><input type="time" className="input" value={mk.makeupStart} onChange={(e) => setMk({ ...mk, makeupStart: e.target.value })} /></div>
              <div className="field"><label>Giờ kết thúc</label><input type="time" className="input" value={mk.makeupEnd} onChange={(e) => setMk({ ...mk, makeupEnd: e.target.value })} /></div>
            </div>
            <div className="row" style={{ gap: 8, marginTop: 12, justifyContent: 'flex-end' }}>
              <button type="button" className="btn sm ghost" onClick={() => setReschedule('choose')}>Quay lại</button>
              <button type="button" className="btn" style={{ background: 'var(--orange-600)', color: '#fff', borderColor: 'var(--orange-600)' }} onClick={fillMakeupNow}>Lưu & dời lịch</button>
            </div>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #e3eaeb', paddingTop: 12, marginTop: 4 }}>
          <button
            type="button"
            className="btn sm ghost"
            onClick={() => { onClose(); onEditFull && onEditFull(session); }}
          >
            <L.Pencil size={13} /> Sửa thông tin chi tiết
          </button>
          <button type="button" className="btn sm ghost" onClick={onClose}>Đóng</button>
        </div>
      </div>
    </Modal>
  )
}

/* Helper lấy lớp / khóa của buổi học */
const getSessionCohort = (r) => {
  if (r.teachingGroup && r.teachingGroup.includes('52')) return 'K52'
  if (r.className && r.className.includes('52')) return 'K52'
  if (r.cohort && r.cohort.includes('52')) return 'K52'
  return 'K50–K51'
}

/* Helper map số thứ tự buổi học theo môn */
const computeSessionIndexMap = (allRows) => {
  const map = {}
  const byCourse = {}
  allRows.forEach((r) => {
    if (!r.course) return
    const grp = getSessionCohort(r)
    const key = r.course + '__' + grp
    ;(byCourse[key] ||= []).push(r)
  })
  Object.values(byCourse).forEach((list) => {
    list.sort((a, b) => ((a.date || '') + (a.start || '')).localeCompare((b.date || '') + (b.start || '')))
    list.forEach((r, idx) => {
      map[r.id] = idx + 1
    })
  })
  return map
}

/* ---------- Lịch giảng dạng lịch tháng ---------- */
/* Tên GV ngắn cho lịch: bỏ học hàm, lấy họ (vd. 'GS. Christophe Tavera' → 'Tavera') */
const shortLecturer = (n = '') => { const t = n.replace(/^(Prof\.|Dr\.|TS\.|ThS\.|PGS\.|GS\.)\s*/i, '').trim().split(/\s+/); return t.length > 1 ? t[t.length - 1] : t[0] || '' }

function SessionCalendar({ rows, project, onOpen }) {
  const [off, setOff] = useState(0)
  const [cohortFilter, setCohortFilter] = useState('all') // 'all' | 'K50–K51' | 'K52'
  const [quickSess, setQuickSess] = useState(null)

  const sessionIndexMap = useMemo(() => computeSessionIndexMap(rows), [rows])

  const filteredRows = useMemo(() => {
    if (cohortFilter === 'all') return rows
    return rows.filter((r) => getSessionCohort(r) === cohortFilter)
  }, [rows, cohortFilter])

  const base = new Date(); base.setDate(1); base.setMonth(base.getMonth() + off)
  const y = base.getFullYear(), mo = base.getMonth()
  const start = new Date(y, mo, 1 - ((new Date(y, mo, 1).getDay() + 6) % 7))
  const cells = Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d })
  const by = {}; filteredRows.forEach((r) => r.date && (by[r.date] ||= []).push(r))
  const isRennes = (r) => {
    if (r.side === 'Rennes') return true
    if (r.side === 'UEH') return false
    const rennesNames = ['Franck Martin', 'Fabien Rondeau', 'Jean-Christophe Poutineau', 'Christophe Tavera', 'Cécile Casteuble', 'Tovonony Razafindrabe', 'Tovonony Razafindramary', 'Eric Avenel', 'Yvon Rocaboy', 'Thomas Vendryes', 'David Masclet', 'Benoit Le Maux', 'Maurice Baslé']
    if (r.lecturer && rennesNames.some((n) => sameName(r.lecturer, n))) return true
    return false
  }
  const color = (r) => (isRennes(r) ? '#d4712f' : '#03616a')

  const k50Count = rows.filter((r) => getSessionCohort(r) === 'K50–K51').length
  const k52Count = rows.filter((r) => getSessionCohort(r) === 'K52').length

  return (
    <div className="card">
      <div className="row between wrap" style={{ padding: '12px 16px', gap: 10 }}>
        <div className="row" style={{ gap: 6 }}>
          <button className="iconbtn" onClick={() => setOff(off - 1)} aria-label="Tháng trước"><L.ChevronLeft size={18} /></button>
          <button className="btn sm" onClick={() => setOff(0)}>Tháng này</button>
          <button className="iconbtn" onClick={() => setOff(off + 1)} aria-label="Tháng sau"><L.ChevronRight size={18} /></button>
          <b style={{ marginLeft: 8, textTransform: 'capitalize' }}>{base.toLocaleDateString('vi-VN', { month: 'long', year: 'numeric' })}</b>
        </div>

        {/* Lọc theo lớp: K50–K51 và K52 */}
        <div className="row" style={{ gap: 12 }}>
          <div className="seg sm">
            <button className={cohortFilter === 'all' ? 'on' : ''} onClick={() => setCohortFilter('all')}>
              Tất cả các lớp
            </button>
            <button className={cohortFilter === 'K50–K51' ? 'on' : ''} onClick={() => setCohortFilter('K50–K51')}>
              Lớp K50–K51
            </button>
            <button className={cohortFilter === 'K52' ? 'on' : ''} onClick={() => setCohortFilter('K52')}>
              Lớp K52
            </button>
          </div>
          <span className="row small muted hide-sm" style={{ gap: 10 }}>
            <span className="row" style={{ gap: 4 }}><i className="lg" style={{ background: '#d4712f' }} />GV Rennes</span>
            <span className="row" style={{ gap: 4 }}><i className="lg" style={{ background: '#03616a' }} />GV UEH</span>
          </span>
        </div>
      </div>

      <div className="cal">
        {['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'CN'].map((d) => <div key={d} className="dow">{d}</div>)}
        {cells.map((d, ci) => {
          const wkEmpty = cells.slice(ci - (ci % 7), ci - (ci % 7) + 7).every((x) => !(by[toISODate(x)] || []).length)
          const iso = toISODate(d)
          const list = (by[iso] || []).sort((a, b) => (a.start || '').localeCompare(b.start || ''))
          return (
            <div key={iso} className={cx('cell', d.getMonth() !== mo && 'out', iso === todayStr() && 'today', iso < todayStr() && 'past', wkEmpty && 'wk-empty')}>
              <span className="dn">{d.getDate()}</span>
              {list.map((r) => {
                const sessNo = sessionIndexMap[r.id] || 1
                const isDone = r.status === 'Đã dạy'
                const isCancel = r.status === 'Hủy'
                const isPostponed = r.status === 'Dời lịch'
                const sideColor = color(r)
                const isInactive = isCancel || isPostponed
                return (
                  <div
                    key={r.id}
                    className={cx('ev sess', isInactive && 'past')}
                    onClick={() => setQuickSess(r)}
                    style={{
                      borderLeftColor: sideColor,
                      background: sideColor + '14',
                      textDecoration: isInactive ? 'line-through' : 'none',
                      opacity: isInactive ? 0.6 : 1,
                      cursor: 'pointer',
                    }}
                    title={`Buổi (${sessNo}): ${r.start || ''}–${r.end || ''} · ${r.course} · ${titled(r.lecturer)} · ${isRennes(r) ? 'Đại học Rennes' : 'UEH'} · Bấm để đổi trạng thái`}
                  >
                    <div className="ev-l1"><span className="t">{r.start}</span><span className="c">{r.course} ({sessNo})</span></div>
                    <div className="sess-sub">
                      <span className="r">{[r.room && 'P.' + r.room, shortLecturer(r.lecturer)].filter(Boolean).join(' · ')}</span>
                      {isDone && <span className="st" style={{ color: 'var(--teal-700)' }} title="Đã dạy">✓</span>}
                      {isPostponed && <span className="st" style={{ color: 'var(--muted)' }} title="Dời lịch">⚠ Dời</span>}
                      {isCancel && <span className="st" style={{ color: 'var(--muted)' }} title="Đã hủy">✕ Hủy</span>}
                    </div>
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>

      {quickSess && (
        <SessionQuickModal
          session={quickSess}
          project={project}
          sessNo={sessionIndexMap[quickSess.id] || 1}
          onClose={() => setQuickSess(null)}
          onEditFull={onOpen}
        />
      )}
    </div>
  )
}

/* ---------- Timeline từng học phần (chia theo lớp K50-K51 & K52) ---------- */
/* ---------- 04 Khảo thí: tiến độ đề thi → phòng thi → gửi bài Rennes chấm → bảng điểm → HĐ Khảo thí ---------- */
/* Học kỳ của một kỳ thi: ô "Học kỳ" nếu đã ghi, không thì tra theo tên học phần trong chương trình đào tạo */
const courseKey = (t) => String(t || '').toLowerCase().replace(/\bktl\b/g, 'kinh tế lượng').replace(/\bnh\b/g, 'ngân hàng').replace(/&/g, 'và').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
function examSemester(r) {
  const own = String(r.term || '').match(/\d+/)
  if (own) return +own[0]
  const c = CURRICULUM_COURSES.find((x) => courseKey(x.nameVi) === courseKey(r.course))
  const m = c && String(c.sem).match(/\d+/)
  return m ? +m[0] : null
}
function examGroups(rows) {
  const map = new Map()
  rows.forEach((r) => {
    const cohort = r.className || '', sem = examSemester(r)
    const key = cohort + '|' + (sem ?? '')
    if (!map.has(key)) map.set(key, { key, cohort, sem, rows: [], title: `${cohort ? (cohort.startsWith('Khóa') ? cohort : 'Khóa ' + cohort) : 'Chưa ghi khóa'} · ${sem ? 'Học kỳ ' + sem : 'Chưa xác định học kỳ'}` })
    map.get(key).rows.push(r)
  })
  return [...map.values()].sort((a, b) => b.cohort.localeCompare(a.cohort) || (b.sem ?? 0) - (a.sem ?? 0)) // khóa và học kỳ mới nhất lên trên
}

const EXAM_TYPE_ORDER = ['Giữa kỳ', 'Cuối kỳ', 'Thi lại', 'Phúc khảo', 'Quy đổi điểm']
function examCohortGroups(rows) {
  const map = new Map()
  rows.forEach((r) => {
    const cohort = r.className || ''
    if (!map.has(cohort)) map.set(cohort, { cohort, rows: [] })
    map.get(cohort).rows.push(r)
  })
  return [...map.values()].sort((a, b) => b.cohort.localeCompare(a.cohort)) // khóa mới nhất lên trên
}
function examSemesterGroups(rows) {
  const map = new Map()
  rows.forEach((r) => {
    const sem = examSemester(r)
    const key = sem ?? 'none'
    if (!map.has(key)) map.set(key, { sem, rows: [] })
    map.get(key).rows.push(r)
  })
  return [...map.values()].sort((a, b) => (b.sem ?? -1) - (a.sem ?? -1)) // học kỳ mới nhất lên trên
}
function examCourseGroups(rows) {
  const map = new Map()
  rows.forEach((r) => {
    const key = r.course || '—'
    if (!map.has(key)) map.set(key, [])
    map.get(key).push(r)
  })
  return [...map.entries()].map(([course, rs]) => ({
    course,
    rows: [...rs].sort((a, b) => EXAM_TYPE_ORDER.indexOf(a.examType) - EXAM_TYPE_ORDER.indexOf(b.examType)),
  }))
}

/* Mẫu "thanh quy trình" dùng chung: mỗi bước gồm dấu tròn, tên bước và thông tin; xanh là đã xong.
   Dòng quy trình chỉ nói về tiến độ, không hiện người phụ trách. steps = [{ k, info, done, late }] */
function StepTrack({ steps }) {
  return (
    <ol className="exam-steps" style={{ '--steps': steps.length }}>
      {steps.map((x, i) => (
        <li key={i} className={cx(x.done && 'ok', x.late && 'late')}>
          <span className="exam-mark">{x.done ? <L.CheckCircle2 size={16} /> : <L.Circle size={16} />}</span>
          <small>{x.k}</small>
          <span>{x.info}</span>
        </li>
      ))}
    </ol>
  )
}

function ExamPipeline({ rows, onOpen, sel, setSel }) {
  const toggle = (id) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))
  const toggleGroup = (ids, checked) => setSel((s) => (checked ? [...new Set([...s, ...ids])] : s.filter((id) => !ids.includes(id))))
  const stage = (r) => [
    { k: 'Đề thi', done: ['Đã duyệt đề', 'Đã in & niêm phong', 'Đã bàn giao'].includes(r.paperStatus), info: r.paperStatus || 'Chưa nhận đề' },
    { k: 'Phòng & coi thi', done: !!r.room && !!r.proctor && r.roomStatus !== 'Chưa đăng ký', info: [r.room && 'P.' + r.room, r.proctor].filter(Boolean).join(' · ') || 'Chưa bố trí' },
    { k: 'Chấm thi', done: !!r.scriptsSentAt, info: r.scriptsSentAt ? `${fmtDate(r.scriptsSentAt)} · ${r.scriptsCount || '?'} bài · ${r.sendMethod || ''}` : 'Chưa gửi' },
    { k: 'Điểm thi', done: !!r.gradesReceivedAt, info: r.gradesReceivedAt ? 'Nhận ' + fmtDate(r.gradesReceivedAt) : r.scriptsSentAt ? `Chờ ${Math.max(0, -daysUntil(r.scriptsSentAt))} ngày` : '—' },
    { k: 'HĐ Khảo thí', done: r.councilStatus === 'Đã duyệt', info: r.councilStatus === 'Đã duyệt' ? 'Duyệt ' + fmtDate(r.councilDate) : r.councilStatus || 'Chưa họp' },
  ]
  if (!rows.length) return <div className="card"><Empty icon="ClipboardCheck" text="Chưa có kỳ thi." /></div>
  return (
    <div className="stack" style={{ gap: 14 }}>
      {examCohortGroups(rows).map((cg) => (
        <div key={cg.cohort} className="card exam-list">
          <div className="tl-group">
            <input type="checkbox" title="Chọn cả khóa" checked={cg.rows.every((r) => sel.includes(r.id))} onChange={(e) => toggleGroup(cg.rows.map((r) => r.id), e.target.checked)} />
            <L.GraduationCap size={16} />
            <b>{cg.cohort ? (cg.cohort.startsWith('Khóa') ? cg.cohort : 'Khóa ' + cg.cohort) : 'Chưa ghi khóa'}</b>
            <span className="tl-count">{cg.rows.length} kỳ thi</span>
          </div>
          {examSemesterGroups(cg.rows).map((sg) => (
            <div key={sg.sem ?? 'none'}>
              <div className="exam-sem">{sg.sem ? 'Học kỳ ' + sg.sem : 'Chưa xác định học kỳ'}</div>
              {examCourseGroups(sg.rows).map((cog) => (
                <div key={cog.course} className="exam-course">
                  <div className="exam-course-name">{cog.course}</div>
                  {cog.rows.map((r) => {
                    const waitLong = r.scriptsSentAt && !r.gradesReceivedAt && -daysUntil(r.scriptsSentAt) > 14
                    return (
                      <div key={r.id} className="exam-row" onClick={() => onOpen(r)}>
                        <span className="exam-tick" onClick={(e) => e.stopPropagation()}><input type="checkbox" checked={sel.includes(r.id)} onChange={() => toggle(r.id)} /></span>
                        <div className="tl-info">
                          <b>{r.examType || 'Kỳ thi'}</b>
                          <div className="small muted">{r.date ? fmtDate(r.date) + (r.start ? ' ' + r.start : '') : 'Chưa có ngày thi'}</div>
                          {r.status && <div className="small faint">{r.status}</div>}
                          {r.violations && <div className="small" style={{ color: 'var(--orange-600)' }} title={r.violations}>Có sinh viên vi phạm</div>}
                        </div>
                        <StepTrack steps={stage(r).map((x, n) => ({ ...x, late: n === 3 && waitLong }))} />
                      </div>
                    )
                  })}
                </div>
              ))}
            </div>
          ))}
        </div>
      ))}
      <div className="small faint" style={{ padding: '0 2px' }}>Ô đỏ: đã gửi bài cho Rennes chấm quá 14 ngày mà chưa nhận bảng điểm. Bấm một dòng để cập nhật.</div>
    </div>
  )
}

/* ---------- Soạn thảo (dự án tư vấn): quy trình từng sản phẩm, cùng kiểu Tiến độ khảo thí ----------
   Các bước lấy từ ô "Quy trình biên soạn" của hồ sơ, mỗi dòng ghi "Tên bước: thông tin". */
const DRAFT_GROUPS = [
  { title: 'Đề án & Điều lệ', Icon: L.Scale, match: (r) => /Đề án|Điều lệ|Quy chế|Đề cương/.test(r.docType || '') },
  { title: 'Góp ý & giải trình', Icon: L.MessageSquare, match: (r) => /góp ý/i.test(r.docType || '') },
  { title: 'Tài liệu hội thảo', Icon: L.Presentation, match: () => true },
]
function draftSteps(r) {
  if (r.steps?.length) return r.steps.map((x) => { const [k, ...rest] = String(x.text || '').split(':'); return { k: k.trim(), info: rest.join(':').trim() || '—', done: !!x.done } })
  return [['Bản thảo', true], ['Phản biện', r.status === 'Đang phản biện' || r.status === 'Bản hoàn thiện'], ['Bản hoàn thiện', r.status === 'Bản hoàn thiện']].map(([k, done]) => ({ k, done, info: done ? 'Đã có' : '—' }))
}
// Cùng một sản phẩm có nhiều phiên bản (Lần 1, bản bàn giao…): bỏ phần đuôi để gộp về một dòng
const DRAFT_TAIL = /\s*\((?:bản bàn giao|Lần \d+)\)\s*$/i
const draftName = (r) => String(r.docTitle || '').replace(DRAFT_TAIL, '')
const draftKey = (r) => normalize(draftName(r)).replace(/^du thao /, '').replace(/dau tu mao hiem/g, 'dtmh')
function draftProducts(rows) {
  const map = new Map()
  rows.forEach((r) => { const k = draftKey(r); map.set(k, [...(map.get(k) || []), r]) })
  return [...map.entries()].map(([key, list]) => ({ key, versions: list.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))) }))
}
function DraftProduct({ versions, onOpen }) {
  const [open, setOpen] = useState(false)
  const r = versions[0]
  const steps = draftSteps(r)
  const done = steps.filter((x) => x.done).length
  const next = steps.find((x) => !x.done)
  const name = draftName(r)
  const sub = [r.versionCode && !name.includes(r.versionCode) && r.versionCode, versions.length > 1 && `${versions.length} phiên bản`].filter(Boolean).join(' · ')
  return (
    <div className={cx('draft-item', open && 'on')}>
      <button type="button" className="draft-line" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="draft-name">{name}{sub && <small>{sub}</small>}</span>
        <span className="draft-dots" aria-hidden="true">{steps.map((x, i) => <i key={i} className={cx(x.done && 'ok')} />)}</span>
        <span className="draft-now">{next ? next.k : 'Hoàn tất'}<small>{done}/{steps.length} bước</small></span>
        <L.ChevronDown size={16} className="draft-arrow" />
      </button>
      {open && versions.map((v) => (
        <div key={v.id} className="draft-detail">
          <div className="draft-detail-head">
            <span>{[v.versionCode || v.docType, v.updatedAt && 'cập nhật ' + fmtDate(String(v.updatedAt).slice(0, 10))].filter(Boolean).join(' · ')}</span>
            <button type="button" className="btn sm" onClick={() => onOpen(v)}><L.PencilLine size={14} />Mở hồ sơ</button>
          </div>
          <StepTrack steps={draftSteps(v)} />
          {v.files?.length > 0 && (
            <div className="draft-files">
              {v.files.map((x, i) => <button key={i} type="button" className="wc-files wc-filelink" title={x.name} onClick={() => openFile(x).catch(() => alert('Không mở được file'))}><L.Paperclip size={13} /><span className="ellipsis">{x.name}</span></button>)}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
function DraftPipeline({ rows, onOpen }) {
  if (!rows.length) return <div className="card"><Empty icon="BookOpenCheck" text="Chưa có bản thảo." /></div>
  const left = [...rows]
  const groups = DRAFT_GROUPS.map((g) => {
    const list = left.filter(g.match)
    list.forEach((r) => left.splice(left.indexOf(r), 1))
    return { ...g, list: draftProducts(list) }
  }).filter((g) => g.list.length)
  return (
    <div className="stack" style={{ gap: 14 }}>
      {groups.map((g) => (
        <div key={g.title} className="card exam-list">
          <div className="tl-group">
            <g.Icon size={16} />
            <b>{g.title}</b>
            <span className="tl-count">{g.list.length} sản phẩm</span>
          </div>
          {g.list.map((p) => <DraftProduct key={p.key} versions={p.versions} onOpen={onOpen} />)}
        </div>
      ))}
    </div>
  )
}

/* ---------- 03 Lịch giảng: tự kiểm tra trùng phòng / trùng giảng viên / trùng lớp ---------- */
function ConflictCheck({ rows, onOpen }) {
  const [type, setType] = useState('all')
  const toMinX = (t) => { if (!t) return null; const [h, mi] = t.split(':').map(Number); return h * 60 + mi }
  const live = rows.filter((r) => r.date && r.start && r.end && !['Hủy', 'Dời lịch'].includes(r.status))
  const noRoom = live.filter((r) => !r.room)
  // Gom các buổi đè giờ nhau theo cùng 1 khóa (lớp / GV / phòng) trong cùng ngày → mỗi cụm là 1 xung đột
  const TYPES = [
    { id: 'class', label: 'Lớp học 2 môn cùng lúc', key: (s) => s.className, valid: (g) => new Set(g.map((s) => s.course)).size > 1, desc: (k, g) => `Lớp ${k} có ${new Set(g.map((s) => s.course)).size} môn cùng lúc` },
    { id: 'lecturer', label: 'GV dạy 2 nơi cùng lúc', key: (s) => s.lecturer, valid: (g) => new Set(g.map((s) => s.course)).size > 1 || new Set(g.map((s) => s.room).filter(Boolean)).size > 1, desc: (k, g) => `${k} dạy ${g.length} buổi cùng lúc` },
    { id: 'room', label: 'Trùng phòng học', key: (s) => s.room, valid: (g) => new Set(g.map((s) => s.course + '|' + s.lecturer)).size > 1, desc: (k, g) => `Phòng ${k} có ${g.length} buổi cùng lúc` },
  ]
  const clusters = []
  TYPES.forEach((T) => {
    const by = {}
    live.forEach((s) => { const k = T.key(s); if (k) (by[s.date + '§' + k] ||= []).push(s) })
    Object.entries(by).forEach(([dk, list]) => {
      const [date, k] = dk.split('§')
      const sorted = [...list].sort((a, b) => toMinX(a.start) - toMinX(b.start))
      let cur = [], end = -1
      const flush = () => { if (cur.length > 1 && T.valid(cur)) clusters.push({ type: T.id, label: T.label, date, k, list: cur, desc: T.desc(k, cur) }); cur = [] }
      sorted.forEach((s) => {
        if (cur.length && toMinX(s.start) < end) { cur.push(s); end = Math.max(end, toMinX(s.end)) }
        else { flush(); cur = [s]; end = toMinX(s.end) }
      })
      flush()
    })
  })
  clusters.sort((a, b) => a.date.localeCompare(b.date) || a.type.localeCompare(b.type))
  const count = (id) => clusters.filter((c) => c.type === id).length
  const shown = clusters.filter((c) => type === 'all' || c.type === type)
  const TONE_C = { class: 'pill-danger', lecturer: 'pill-warn', room: 'pill-danger' }
  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className={cx('callout', clusters.length ? 'review' : 'info')}>
        {clusters.length ? <L.TriangleAlert size={18} color="var(--danger)" style={{ flexShrink: 0 }} /> : <L.ShieldCheck size={18} color="var(--teal-700)" style={{ flexShrink: 0 }} />}
        <div>{clusters.length
          ? <><b>{clusters.length} khung giờ bị trùng</b> trong {live.length} buổi đang hiệu lực: {count('class')} lớp học 2 môn cùng lúc · {count('lecturer')} GV dạy 2 nơi cùng lúc · {count('room')} trùng phòng. Xử lý trước khi gửi UEH và Rennes ký xác nhận.</>
          : <><b>Không có xung đột</b> trong {live.length} buổi đang hiệu lực.</>}
          {noRoom.length ? ` · ${noRoom.length} buổi chưa có phòng.` : ''}
          <div className="small muted" style={{ marginTop: 4 }}>Quy tắc: báo trùng khi 1 lớp học 2 môn cùng lúc, 1 giảng viên phải dạy 2 học phần hoặc ở 2 phòng cùng lúc, hoặc 1 phòng có 2 học phần / 2 giảng viên khác nhau cùng lúc. Lớp ghép (2 lớp học chung 1 phòng, cùng học phần, cùng giảng viên) và buổi đồng giảng không tính.</div>
        </div>
      </div>
      {clusters.length > 0 && (
        <div className="seg" style={{ alignSelf: 'flex-start', flexWrap: 'wrap' }}>
          {[['all', 'Tất cả', clusters.length], ['class', 'Lớp học 2 môn cùng lúc', count('class')], ['lecturer', 'GV dạy 2 nơi cùng lúc', count('lecturer')], ['room', 'Trùng phòng', count('room')]].map(([id, t, n]) => (
            <button key={id} className={type === id ? 'on' : ''} onClick={() => setType(id)}>{t} ({n})</button>
          ))}
        </div>
      )}
      {shown.length > 0 && (
        <div className="card tbl-wrap"><table className="tbl ws-tbl conflict-tbl">
          <thead><tr><th>Ngày</th><th>Xung đột</th><th>Các buổi đè giờ nhau</th></tr></thead>
          <tbody>{shown.map((c, i) => (
            <tr key={i}>
              <td data-l="Ngày"><b>{fmtDate(c.date)}</b></td>
              <td data-l="Xung đột"><span className={cx('badge', TONE_C[c.type])}>{c.label}</span><div className="small muted" style={{ marginTop: 4 }}>{c.desc}</div></td>
              <td data-l="Các buổi" className="td-title">
                {c.list.map((s) => (
                  <div key={s.id} className="cf-sess click" onClick={() => onOpen(s)}>
                    <b>{s.start}–{s.end}</b> {s.course}
                    <span className="muted"> · {titled(s.lecturer) || '—'} · {s.className || '—'} · P.{s.room || '—'}</span>
                  </div>
                ))}
              </td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      {noRoom.length > 0 && (
        <div className="card card-pad">
          <h4 className="lec-h"><L.DoorOpen size={16} />Buổi chưa có phòng học</h4>
          {noRoom.slice(0, 20).map((s) => <div key={s.id} className="up-row click" onClick={() => onOpen(s)}><b style={{ minWidth: 92 }}>{fmtDate(s.date)}</b><span style={{ minWidth: 96 }}>{s.start}–{s.end}</span><span className="grow">{s.course} <span className="faint">· {s.lecturer} · {s.className}</span></span></div>)}
        </div>
      )}
    </div>
  )
}

const toMin = (t) => { if (!t) return 0; const [h, mi] = t.split(':').map(Number); return (h || 0) * 60 + (mi || 0) }

function CourseTimeline({ rows, project, onOpen, pendingOnly, totalItems, onClearPending }) {
  const [cohortFilter, setCohortFilter] = useState('all') // 'all' | 'K50–K51' | 'K52'
  const [quickSess, setQuickSess] = useState(null)
  const [lengthMode, setLengthMode] = useState('month') // 'month' | 'all'
  const [monthOffset, setMonthOffset] = useState(0)

  const sessionIndexMap = useMemo(() => computeSessionIndexMap(rows), [rows])

  const today = todayStr()
  const allDates = rows.map((r) => r.date).filter(Boolean).sort()

  // Tính toán khoảng thời gian theo length (mặc định = tháng với ngày đầu tiên là hôm nay, line cam ở bên trái)
  const { min, max, span, isTodayStart } = useMemo(() => {
    if (lengthMode === 'all') {
      const minD = new Date((allDates[0] || today) + 'T00:00:00')
      const maxD = new Date((allDates[allDates.length - 1] || today) + 'T00:00:00')
      const s = Math.max(1, (maxD - minD) / 864e5)
      return { min: minD, max: maxD, span: s, isTodayStart: false }
    }

    // length = tháng (1 tháng)
    // Với monthOffset = 0: ngày đầu tiên hiển thị là ngày hôm nay
    const baseStart = new Date(today + 'T00:00:00')
    if (monthOffset !== 0) {
      baseStart.setMonth(baseStart.getMonth() + monthOffset)
    }
    const minD = baseStart
    const maxD = new Date(minD)
    maxD.setMonth(maxD.getMonth() + 1)
    const s = Math.max(1, (maxD - minD) / 864e5)
    return { min: minD, max: maxD, span: s, isTodayStart: monthOffset === 0 }
  }, [lengthMode, monthOffset, allDates, today])

  if (!rows.length) {
    return (
      <div className="card" style={{ padding: 32, textAlign: 'center' }}>
        <Empty icon="CalendarDays" text={pendingOnly && totalItems > 0 ? `Tất cả ${totalItems} buổi học đều đã hoàn tất hoặc đã được xác nhận (không có buổi nào cần xử lý).` : 'Chưa có buổi học.'} />
        {pendingOnly && totalItems > 0 && (
          <button type="button" className="btn primary sm" style={{ marginTop: 14, display: 'inline-flex', alignItems: 'center', gap: 6 }} onClick={onClearPending}>
            <L.Eye size={14} /> Hiển thị toàn bộ ({totalItems} buổi học)
          </button>
        )}
      </div>
    )
  }

  const pos = (d, startTime) => {
    if (!d) return null
    const dt = new Date(d + 'T00:00:00')
    const fraction = startTime ? toMin(startTime) / 1440 : 0
    return (((dt - min) / 864e5) + fraction) / span * 100
  }

  const todayDt = new Date(today + 'T00:00:00')
  const tpos = ((todayDt - min) / 864e5 / span) * 100
  const showToday = tpos >= -0.5 && tpos <= 100.5

  // Nhóm theo lớp: K50–K51 và K52
  const classSections = [
    { id: 'K50–K51', label: 'Khóa K50–K51', color: '#03616a' },
    { id: 'K52', label: 'Khóa K52', color: '#d4712f' },
  ]

  const activeSections = cohortFilter === 'all'
    ? classSections
    : classSections.filter((s) => s.id === cohortFilter)

  const k50Count = rows.filter((r) => getSessionCohort(r) === 'K50–K51').length
  const k52Count = rows.filter((r) => getSessionCohort(r) === 'K52').length

  return (
    <div className="card card-pad">
      {/* Thanh lọc lớp & Điều khiển thời gian (length = tháng, ngày đầu là Hôm nay) */}
      <div className="row between wrap" style={{ marginBottom: 14, gap: 10 }}>
        <div className="row wrap" style={{ gap: 8, alignItems: 'center' }}>
          <div className="seg sm">
            <button className={cohortFilter === 'all' ? 'on' : ''} onClick={() => setCohortFilter('all')}>
              Tất cả các lớp
            </button>
            <button className={cohortFilter === 'K50–K51' ? 'on' : ''} onClick={() => setCohortFilter('K50–K51')}>
              Lớp K50–K51
            </button>
            <button className={cohortFilter === 'K52' ? 'on' : ''} onClick={() => setCohortFilter('K52')}>
              Lớp K52
            </button>
          </div>

          {/* Điều hướng lùi/tiến tháng & về Hôm nay */}
          <div className="row" style={{ gap: 4 }}>
            <button className="iconbtn" onClick={() => setMonthOffset((o) => o - 1)} title="Lùi 1 tháng" aria-label="Lùi 1 tháng">
              <L.ChevronLeft size={16} />
            </button>
            <button
              className="btn sm"
              onClick={() => setMonthOffset(0)}
              title="Về ngày hôm nay"
              style={{
                fontWeight: isTodayStart ? 700 : 500,
                borderColor: isTodayStart ? '#d4712f' : undefined,
                color: isTodayStart ? '#d4712f' : undefined,
              }}
            >
              Hôm nay
            </button>
            <button className="iconbtn" onClick={() => setMonthOffset((o) => o + 1)} title="Tiến 1 tháng" aria-label="Tiến 1 tháng">
              <L.ChevronRight size={16} />
            </button>
          </div>
        </div>

        <div className="row wrap" style={{ gap: 12, alignItems: 'center' }}>
          {/* Tùy chọn length (1 tháng hoặc Toàn khóa) */}
          <div className="row small muted" style={{ gap: 6, alignItems: 'center' }}>
            <span>Độ dài:</span>
            <div className="seg sm">
              <button className={lengthMode === 'month' ? 'on' : ''} onClick={() => { setLengthMode('month'); setMonthOffset(0) }}>
                1 tháng
              </button>
              <button className={lengthMode === 'all' ? 'on' : ''} onClick={() => { setLengthMode('all'); setMonthOffset(0) }}>
                Toàn khóa
              </button>
            </div>
          </div>

          {/* Mốc thời gian hiển thị */}
          <div className="row small" style={{ gap: 8, alignItems: 'center', background: '#f7fafa', padding: '4px 10px', borderRadius: 6, border: '1px solid var(--border)' }}>
            {isTodayStart ? (
              <span style={{ color: '#d4712f', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#d4712f', display: 'inline-block' }} />
                Hôm nay ({fmtDate(today)})
              </span>
            ) : (
              <span style={{ fontWeight: 600 }}>{fmtDate(toISODate(min))}</span>
            )}
            <span className="muted">→</span>
            <span style={{ fontWeight: 600 }}>{fmtDate(toISODate(max))}</span>
          </div>
        </div>
      </div>

      {activeSections.map((sec) => {
        const secRows = rows.filter((r) => getSessionCohort(r) === sec.id)
        if (!secRows.length) return null

        const courses = Object.values(secRows.reduce((a, r) => ((a[r.course] ||= { course: r.course, list: [] }).list.push(r), a), {}))

        return (
          <div key={sec.id} style={{ marginBottom: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', background: '#f7fafa', borderRadius: 8, borderLeft: `4px solid ${sec.color}`, marginBottom: 10 }}>
              <L.GraduationCap size={16} color={sec.color} />
              <b style={{ fontSize: 13, color: '#10282b' }}>{sec.label}</b>
              <span className="badge" style={{ marginLeft: 'auto', background: '#e3eaeb', color: '#5d7275', fontSize: 11 }}>
                {secRows.length} buổi học · {courses.length} môn
              </span>
            </div>

            {courses.map((c) => {
              const l = c.list.sort((a, b) => (a.date || '').localeCompare(b.date || ''))
              const done = l.filter((r) => r.status === 'Đã dạy').length
              const live = l.filter((r) => r.status !== 'Hủy')
              const hours = live.reduce((s, r) => s + (r.start && r.end ? (toMin(r.end) - toMin(r.start)) / 60 : 0), 0)

              // Chỉ hiển thị các buổi nằm trong cửa sổ thời gian [min, max]
              const visibleSessions = l.filter((r) => {
                if (!r.date) return false
                const p = pos(r.date, r.start)
                return p >= 0 && p <= 100
              })
              const pastSessions = l.filter((r) => r.date && pos(r.date, r.start) < 0)

              return (
                <div key={c.course} className="ct-row">
                  <div className="ct-info">
                    <b>{c.course} ({l.length} buổi)</b>
                    <div className="small muted">{[...new Set(l.map((r) => titled(r.lecturer)).filter(Boolean))].join(', ')} · {live.length} buổi · {hours.toFixed(1).replace('.0', '')} giờ</div>
                    <div className="small faint">{fmtDate(l[0].date)} → {fmtDate(l[l.length - 1].date)} · Phòng {[...new Set(l.map((r) => r.room).filter(Boolean))].join(', ') || '—'}</div>
                  </div>
                  <div className="ct-track">
                    {showToday && (
                      <div
                        className="ct-today"
                        style={{
                          left: Math.max(0, Math.min(100, tpos)) + '%',
                          zIndex: 2,
                        }}
                        title={`Hôm nay: ${fmtDate(today)}`}
                      />
                    )}
                    {visibleSessions.length === 0 && (
                      <div style={{
                        position: 'absolute',
                        inset: 0,
                        display: 'flex',
                        alignItems: 'center',
                        paddingLeft: 14,
                        color: '#5d7275',
                        fontSize: 11,
                        fontStyle: 'italic',
                        pointerEvents: 'none',
                      }}>
                        {done === live.length
                          ? `✓ Toàn bộ ${done} buổi đã hoàn thành trước ngày hôm nay`
                          : pastSessions.length > 0
                            ? `${pastSessions.length} buổi đã kết thúc trước thời điểm này`
                            : `Dự kiến bắt đầu sau ${fmtDate(toISODate(max))}`}
                      </div>
                    )}
                    {visibleSessions.map((r) => {
                      const sessNo = sessionIndexMap[r.id] || 1
                      const dotPos = Math.max(0, Math.min(100, pos(r.date, r.start)))
                      const isInactive = r.status === 'Hủy' || r.status === 'Dời lịch'
                      return (
                        <span
                          key={r.id}
                          className={cx('ct-dot', r.status === 'Đã dạy' && 'done', isInactive && 'cancel')}
                          style={{
                            left: dotPos + '%',
                            cursor: 'pointer',
                            zIndex: 3,
                            borderColor: isInactive ? undefined : (r.side === 'Rennes' || (r.lecturer && ['Franck Martin', 'Fabien Rondeau', 'Jean-Christophe Poutineau', 'Christophe Tavera', 'Cécile Casteuble', 'Tovonony Razafindrabe', 'Tovonony Razafindramary'].some((n) => sameName(r.lecturer, n)))) ? '#d4712f' : '#03616a'
                          }}
                          title={`Buổi (${sessNo}): ${fmtDate(r.date)} ${r.start || ''} · ${titled(r.lecturer)} · ${r.status || 'Dự kiến'} · Bấm để đổi Hoàn thành / Hủy`}
                          onClick={() => setQuickSess(r)}
                        />
                      )
                    })}
                  </div>
                  <div className="ct-prog">
                    <b>{done}/{live.length}</b>
                    <span className="small faint">đã dạy</span>
                  </div>
                </div>
              )
            })}
          </div>
        )
      })}

      {quickSess && (
        <SessionQuickModal
          session={quickSess}
          project={project}
          sessNo={sessionIndexMap[quickSess.id] || 1}
          onClose={() => setQuickSess(null)}
          onEditFull={onOpen}
        />
      )}
    </div>
  )
}

/* ---------- Mẫu trả lời email SV ---------- */
const SIGN = '\n\nTrân trọng,\nBan Điều hành chương trình cử nhân song bằng UEH – Rennes\nKhoa Tài chính – Đại học Kinh tế TP. Hồ Chí Minh'
const REPLIES = {
  received: { label: 'Đã tiếp nhận – đang xử lý', body: 'Chào {ten},\n\nBan Điều hành chương trình đã nhận được email của em và đang phối hợp các đơn vị liên quan để xử lý. Chúng tôi sẽ phản hồi em trong thời gian sớm nhất.' + SIGN },
  rennesCourse: { label: 'Học phần do GV Rennes giảng (không chuyển đổi)', body: 'Chào {ten},\n\nTheo định hướng quốc tế hóa, các học phần do giảng viên Đại học Rennes đảm nhiệm được tổ chức học chung giữa sinh viên song bằng và không song bằng. Nội dung giảng dạy và đánh giá do phía Rennes thiết kế, bảo đảm chất lượng.\n\nViệc mở học phần thay thế theo chương trình UEH chỉ có thể xem xét khi có học phần tương đương và đáp ứng đủ điều kiện tổ chức lớp theo quy định. Em vui lòng liên hệ Ban Điều hành chương trình – Khoa Tài chính để được tư vấn cụ thể.' + SIGN },
  meeting: { label: 'Mời lên Văn phòng Khoa trao đổi', body: 'Chào {ten},\n\nĐể nắm rõ khó khăn và tìm phương án phù hợp nhất, Ban Điều hành mời em lên Văn phòng Khoa Tài chính (B1.902) vào …… lúc ……. Em vui lòng xác nhận thời gian qua email này.' + SIGN },
  account: { label: 'Hỗ trợ tài khoản LMS/email Rennes', body: 'Chào {ten},\n\nChúng tôi đã gửi yêu cầu kiểm tra/đặt lại tài khoản của em cho bộ phận IT Đại học Rennes. Em vui lòng kiểm tra cả hộp thư Spam trong 2–3 ngày tới. Nếu vẫn chưa đăng nhập được, em phản hồi lại email này kèm ảnh chụp màn hình lỗi.' + SIGN },
  tuition: { label: 'Gia hạn học phí – cần đơn', body: 'Chào {ten},\n\nĐể được xem xét gia hạn học phí, em vui lòng gửi đơn đề nghị gia hạn (ghi rõ lý do, thời hạn xin gia hạn) có xác nhận của phụ huynh về email này. Ban Điều hành sẽ phản hồi sau khi nhận đủ hồ sơ.' + SIGN },
}

/* ---------- Hộp thư ---------- */
const MAIL_BOXES = { 'Hộp thư giảng viên': 'Giảng viên', 'Hộp thư sinh viên': 'Sinh viên', 'Tin từ Zalo': 'Zalo nhóm' }
// thư chưa chọn hộp: khớp email / họ tên trong danh sách giảng viên → hộp giảng viên, còn lại → sinh viên
function mailBoxOf(r, lecturers) {
  if (r.box) return r.box
  const email = (r.fromEmail || '').trim().toLowerCase(), name = normalize(r.fromName || '')
  return lecturers.some((l) => (email && (l.email || '').toLowerCase() === email) || (name && normalize(l.fullName || '') === name)) ? 'Giảng viên' : 'Sinh viên'
}
function Inbox({ project, m, rows: allRows, users, box, onDelete }) {
  const isLec = box === 'Giảng viên'
  const isZalo = box === 'Zalo nhóm' // tin do Zalo Bot đưa về (api/zalo-webhook.js): không có email để trả lời
  const { state, me, saveItem, notifyUser } = useStore()
  const toast = useToast()
  // tin Zalo đã đưa vào công việc: xám và xếp dưới các tin chưa xử lý
  const handled = (x) => isZalo && !!(x.taskId && state.tasks.some((t) => t.id === x.taskId))
  const rows = isZalo ? [...allRows.filter((x) => !handled(x)), ...allRows.filter(handled)] : allRows
  const [cur, setCur] = useState(rows[0]?.id)
  const [note, setNote] = useState('')
  const r = rows.find((x) => x.id === cur) || rows[0]
  const studs = state.items.filter((x) => x.projectId === project.id && x.module === 'students')
  const findStudent = (x) => {
    if (!x) return null
    const txt = `${x.subject} ${x.body}`
    const ids = txt.match(/\b\d{8,11}\b/g) || []
    return studs.find((s) => s.email && x.fromEmail && s.email.toLowerCase() === x.fromEmail.toLowerCase()) || studs.find((s) => s.studentId && ids.includes(s.studentId)) || null
  }
  const stu = findStudent(r)
  const reply = (tpl) => {
    const name = (r.fromName || '').split(' ').slice(-1)[0] || 'em'
    const body = REPLIES[tpl].body.replace(/\{ten\}/g, name).replace(/\{chuongtrinh\}/g, 'cử nhân song bằng UEH – Rennes')
    navigator.clipboard?.writeText(body)
    window.location.href = `mailto:${r.fromEmail}?subject=${encodeURIComponent('Re: ' + r.subject)}&body=${encodeURIComponent(body)}`
    upd({ status: r.status === 'Mới' ? 'Đang xử lý' : r.status }, `trả lời theo mẫu “${REPLIES[tpl].label}”`)
  }
  const upd = (patch, log) => {
    const entry = log ? [{ userId: me.id, text: log, at: new Date().toISOString() }] : []
    saveItem(project.id, m.id, { ...r, ...patch, log: [...(r.log || []), ...entry] }, `email “${r.subject}”${log ? ': ' + log : ''}`)
  }
  const statusColor = (s) => TONE[STATUS_TONE[s] || 'muted'][0]
  if (!rows.length) return <div className="card"><Empty icon="Mail" text={isZalo ? 'Chưa có tin nào từ Zalo. Trong nhóm, gõ @ và chọn tên bot ngay trong tin cần đưa lên web.' : 'Hộp này chưa có email. Bấm “Tải email (.eml)” – trong Outlook: kéo email ra màn hình/thư mục để có file .eml; Gmail: ⋮ → Tải thư xuống.'} /></div>
  return (
    <div className="inbox card">
      <div className="ib-list">
        {rows.map((x) => {
          const late = x.status !== 'Đã giải quyết' && x.due && daysUntil(x.due) < 0
          const h = state.users.find((u) => u.id === x.handler)
          return (
            <div key={x.id} className={cx('ib-item', r?.id === x.id && 'on', x.status === 'Mới' && !handled(x) && 'unread', handled(x) && 'handled')} onClick={() => setCur(x.id)}>
              <div className="row between" style={{ gap: 8 }}><b className="ellipsis small">{mailParties(x).from || 'Chưa ghi người gửi'}</b><span className="small faint" style={{ whiteSpace: 'nowrap' }}>{mailTime(mailParties(x).at)}</span></div>
              <div className="ellipsis small faint">Đến: {mailParties(x).to || 'chưa ghi'}</div>
              <div className="ellipsis small" style={{ fontWeight: 600 }}>{x.subject}</div>
              {isZalo && (() => { const t = x.taskId && state.tasks.find((y) => y.id === x.taskId); return <div className={cx('ellipsis small', !t && 'faint')}>{t ? `→ ${taskTitle(t)} · ${STATUS[t.status]?.label}` : 'Chưa đưa vào công việc'}</div> })()}
              <div className="row small" style={{ gap: 6, marginTop: 4 }}>
                <span className="dot-s" style={{ background: statusColor(x.status) }} /><span style={{ color: statusColor(x.status) }}>{x.status}</span>
                {x.topic && <span className="chip" style={{ fontSize: 11, padding: '1px 6px' }}>{x.topic}</span>}
                {late && <span className="tone-danger" style={{ fontWeight: 700 }}>trễ hạn</span>}
                <span className="grow" />{h && <Avatar user={h} size={18} />}
              </div>
            </div>
          )
        })}
      </div>
      {r && (
        <div className="ib-view">
          <div className="row between" style={{ gap: 10, alignItems: 'flex-start' }}>
            <h3 style={{ fontSize: 15.5, margin: 0 }}>{r.subject}</h3>
            {onDelete && <button type="button" className="btn sm danger" style={{ flexShrink: 0 }} title={isZalo ? 'Xóa tin' : 'Xóa email'} aria-label={isZalo ? 'Xóa tin' : 'Xóa email'} onClick={() => onDelete(r)}><L.Trash2 size={14} /></button>}
          </div>
          <div className="row wrap small" style={{ gap: 8, margin: '8px 0 14px' }}>
            <span className="avatar" style={{ width: 30, height: 30, background: '#8fa1a3', fontSize: 12 }}>{(mailParties(r).from || '?').split(' ').slice(-1)[0][0]}</span>
            <div><b>{mailParties(r).from || 'Chưa ghi người gửi'}</b>{r.fromEmail && r.fromEmail !== mailParties(r).from && <span className="muted"> &lt;{r.fromEmail}&gt;</span>}<div className="muted">Đến: {mailParties(r).to || 'chưa ghi'}</div><div className="faint">{mailTime(mailParties(r).at)}</div></div>
          </div>
          <div className="ib-ctrl">
            <label>Hộp thư<select className="select sm" value={box} onChange={(e) => upd({ box: e.target.value }, `chuyển sang hộp thư ${e.target.value.toLowerCase()}`)}>{fieldOf(m, 'box').options.map((o) => <option key={o}>{o}</option>)}</select></label>
            <label>Tiến độ<select className="select sm" value={r.status || ''} onChange={(e) => upd({ status: e.target.value }, `chuyển sang “${e.target.value}”`)}>{fieldOf(m, 'status').options.map((o) => <option key={o}>{o}</option>)}</select></label>
            <label>Người xử lý<select className="select sm" value={r.handler || ''} onChange={(e) => { const u = users.find((x) => x.id === e.target.value); upd({ handler: e.target.value, status: r.status === 'Mới' ? 'Đang xử lý' : r.status }, `giao cho ${u?.name || '—'}`); if (u) notifyUser(u.id, project.id, `${me.name} giao bạn xử lý email “${r.subject}”`) }}><option value="">— Chưa giao —</option>{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
            <label>Nhóm<select className="select sm" value={r.topic || ''} onChange={(e) => upd({ topic: e.target.value })}>{fieldOf(m, 'topic').options.map((o) => <option key={o}>{o}</option>)}</select></label>
            <label>Hạn phản hồi<input className="input sm" type="date" value={r.due || ''} onChange={(e) => upd({ due: e.target.value })} /></label>
          </div>
          {isLec || isZalo ? null : stu ? (
            <div className="stu-card">
              <L.GraduationCap size={18} color="var(--teal-700)" />
              <div className="grow"><b>{stu.fullName}</b> · MSSV {stu.studentId} · {stu.className} · {stu.cohort} · {stu.yearLevel}<div className="small muted">Song bằng: <b>{stu.dualDegree || '—'}</b> · Học phí: {stu.tuitionStatus || '—'} · TK Rennes: {stu.accountStatus || '—'} · {stu.phone || ''}</div></div>
              <span className="small faint">Tự nhận diện từ email/MSSV</span>
            </div>
          ) : <div className="small faint" style={{ marginBottom: 8 }}>Chưa khớp sinh viên nào trong danh sách (theo email hoặc MSSV trong thư).</div>}
          <div className="ib-body">{r.body || <span className="faint">(Không có nội dung)</span>}</div>
          {(r.files || []).length > 0 && (
            <div className="row wrap" style={{ gap: 6, marginTop: 10 }}>
              {r.files.map((x, i) => <button key={i} className="btn sm" onClick={() => openFile(x).catch((e) => toast(e.message))}><L.Paperclip size={13} />{x.name}</button>)}
            </div>
          )}
          {isZalo && <ZaloApply key={r.id} project={project} item={r} onDone={(taskId, log) => upd({ taskId, status: 'Đã giải quyết' }, log)} />}
          <div className="section-title" style={{ marginTop: 18 }}>Tiến độ xử lý</div>
          <ul className="feed">
            {(r.log || []).map((l, i) => { const u = state.users.find((x) => x.id === l.userId); return <li key={i}><Avatar user={u} size={24} /><div><div className="txt"><b>{u?.name}</b> {l.text}</div><div className="when">{timeAgo(l.at)}</div></div></li> })}
            {!(r.log || []).length && <li className="faint small">Chưa có cập nhật.</li>}
          </ul>
          <div className="row" style={{ marginTop: 8 }}>
            <input className="input" placeholder={isLec ? 'Ghi chú xử lý (VD: đã nhắc ký hợp đồng, đã đổi lịch giảng…)' : 'Ghi chú xử lý (VD: đã gọi điện SV, đã gửi IT Rennes…)'} value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && note.trim()) { upd({}, note.trim()); setNote('') } }} />
            <button className="btn primary" disabled={!note.trim()} onClick={() => { upd({}, note.trim()); setNote('') }}>Ghi</button>
          </div>
          <div className="row wrap" style={{ gap: 8, marginTop: 12 }}>
            {!isZalo && <a className="btn sm" href={`mailto:${r.fromEmail}?subject=${encodeURIComponent('Re: ' + r.subject)}`}><L.Reply size={14} />Trả lời bằng email</a>}
            {!isLec && !isZalo && <select className="select sm" value="" onChange={(e) => e.target.value && reply(e.target.value)} title="Mở email trả lời với nội dung soạn sẵn (đã sao chép vào clipboard)">
              <option value="">Trả lời theo mẫu…</option>{Object.entries(REPLIES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>}
            {r.status !== 'Đã giải quyết' && <button className="btn sm success" style={{ marginLeft: 'auto' }} onClick={() => upd({ status: 'Đã giải quyết' }, 'đánh dấu đã giải quyết')}><L.Check size={14} />Đã giải quyết</button>}
          </div>
        </div>
      )}
    </div>
  )
}

/* ---------- Báo cáo tổng hợp ---------- */
function Report({ project, items }) {
  const { state } = useStore()
  const [reportView, setReportView] = useState('doc')
  const by = (id) => items.filter((x) => x.module === id)
  const count = (list, k) => list.reduce((a, r) => (r[k] && (a[r[k]] = (a[r[k]] || 0) + 1), a), {})
  const sum = (list, k) => list.reduce((s, r) => s + (+r[k] || 0), 0)
  const st = by('students'), ses = by('sessions'), tk = by('tickets'), ex = by('expenses'), tr = by('trips'), tf = by('transfers'), dc = by('docs'), lc = by('lecturers')
  const tasks = state.tasks.filter((t) => t.projectId === project.id && !t.isStream)
  const month = todayStr().slice(0, 7)
  const Box = ({ title, icon, children }) => <div className="card card-pad rp-box"><h4><Icon name={icon} size={16} color="var(--teal-700)" />{title}</h4>{children}</div>
  const Line = ({ k, v, tone }) => <div className="rp-line"><span>{k}</span><b className={tone ? 'tone-' + tone : ''}>{v}</b></div>
  const Dist = ({ obj }) => <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>{Object.entries(obj).map(([k, v]) => <span key={k} className="row" style={{ gap: 4 }}><Pill v={k} /><b className="small">{v}</b></span>)}</div>
  const paid = st.filter((s) => s.tuitionStatus === 'Đã đóng' || s.tuitionStatus === 'Miễn giảm').length
  const acc = st.filter((s) => ['Đã cấp', 'Đã kích hoạt'].includes(s.accountStatus)).length
  const exCat = ex.reduce((a, r) => ((a[r.category || 'Khác'] = (a[r.category || 'Khác'] || 0) + (+r.amount || 0)), a), {})

  const isP2 = project.id === 'p2' || /tuyển sinh|admissions/i.test(project.name || '')
  const isP3 = isGiaLaiProject(project) || /gia lai|quỹ đầu tư|venture/i.test(project.name || '')

  if (reportView === 'doc') {
    return (
      <AnnualAdministrativeReport
        project={project}
        items={items}
        onBackToDashboard={() => setReportView('dashboard')}
      />
    )
  }

  return (
    <div>
      <div className="row between wrap" style={{ marginBottom: 14, gap: 10 }}>
        <div><h3 style={{ fontSize: 18 }}>Báo cáo vận hành – {project.name}</h3><div className="small muted">Số liệu lấy trực tiếp từ bàn làm việc · {fmtDate(todayStr())}</div></div>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn primary" onClick={() => setReportView('doc')}>
            <L.FileText size={15} /> Mở Văn bản Báo cáo Thường niên (A4)
          </button>
          <button className="btn" onClick={() => window.print()}><L.Printer size={15} />In / lưu PDF</button>
        </div>
      </div>
      <div className="rp-grid">
        <Box title="Tiến độ công việc" icon="ListChecks">
          <Line k="Tổng số việc" v={tasks.length} />
          <Line k="Hoàn thành" v={tasks.filter((t) => t.status === 'done').length} />
          <Line k="Chờ duyệt" v={tasks.filter((t) => t.status === 'review').length} />
          <Line k="Quá hạn" v={tasks.filter((t) => t.status !== 'done' && t.dueDate && daysUntil(t.dueDate) < 0).length} tone="danger" />
        </Box>

        {isP2 ? (
          <>
            <Box title="Hồ sơ thí sinh K53" icon="GraduationCap">
              <Line k="Tổng thí sinh nộp hồ sơ" v={st.length} />
              <Line k="Đã trúng tuyển & cọc giữ chỗ" v={`${paid}/${st.length} (${st.length ? Math.round((paid / st.length) * 100) : 0}%)`} />
              <Line k="Đạt chuẩn ngoại ngữ IELTS" v={st.filter((s) => (s.englishLevel || '').includes('B2') || (s.englishLevel || '').includes('7.') || (s.englishLevel || '').includes('8.')).length} />
              <Line k="Hồ sơ đang xét tuyển" v={st.filter((s) => s.academicStatus === 'Đang xét tuyển').length} />
              <Dist obj={count(st, 'academicStatus')} />
            </Box>
            <Box title="Hộp thư tư vấn & Hotline" icon="Mail">
              <Line k="Tổng yêu cầu tiếp nhận" v={tk.length} />
              <Line k="Đã giải quyết" v={tk.filter((t) => t.status === 'Đã giải quyết').length} />
              <Line k="Đang tư vấn / hỗ trợ" v={tk.filter((t) => t.status !== 'Đã giải quyết').length} tone="warn" />
              <Dist obj={count(tk, 'topic')} />
            </Box>
            <Box title="Ngân sách & Chi phí MKT" icon="Calculator">
              <Line k="Tổng ngân sách chi" v={money(sum(ex, 'amount'))} />
              <Line k="Đã thanh toán" v={money(sum(ex.filter((e) => ['Đã chi', 'Đã quyết toán'].includes(e.status)), 'amount'))} />
              {Object.entries(exCat).map(([k, v]) => <Line key={k} k={'· ' + k} v={money(v)} />)}
            </Box>
            <Box title="Đề án & Hồ sơ pháp lý" icon="FileText">
              <Line k="Tổng số văn bản" v={dc.length} />
              <Line k="Đã ban hành / đã ký" v={dc.filter((d) => d.status === 'Đã ký').length} />
              <Line k="Đang trình ký / dự thảo" v={dc.filter((d) => d.status !== 'Đã ký').length} tone="warn" />
              <Dist obj={count(dc, 'docType')} />
            </Box>
          </>
        ) : isP3 ? (
          <>
            <Box title="Văn bản & Pháp lý Sở ngành" icon="FileText">
              <Line k="Tổng văn bản điều hành" v={by('gl_docs').length} />
              <Line k="Đã ký ban hành" v={by('gl_docs').filter((d) => d.status === 'Đã ký').length} />
              <Line k="Đang phúc đáp / chờ ý kiến" v={by('gl_docs').filter((d) => ['Đang phúc đáp', 'Chờ ý kiến Sở ngành'].includes(d.status)).length} tone="warn" />
              <Dist obj={count(by('gl_docs'), 'docType')} />
            </Box>
            <Box title="Khảo sát & Dữ liệu đầu vào" icon="Database">
              <Line k="Tổng chuyên đề khảo sát" v={by('gl_surveys').length} />
              <Line k="Đã nhận đủ số liệu" v={by('gl_surveys').filter((s) => s.status === 'Đã nhận số liệu').length} />
              <Line k="Cần thu thập thêm" v={by('gl_surveys').filter((s) => s.status !== 'Đã nhận số liệu').length} tone="warn" />
              <Dist obj={count(by('gl_surveys'), 'agency')} />
            </Box>
            <Box title="Soạn thảo & Biên tập Đề án" icon="BookOpenCheck">
              <Line k="Số văn bản dự thảo" v={by('gl_drafts').length} />
              <Line k="Bản hoàn thiện" v={by('gl_drafts').filter((d) => d.status === 'Bản hoàn thiện').length} />
              <Line k="Đang phản biện / hoàn thiện" v={by('gl_drafts').filter((d) => d.status !== 'Bản hoàn thiện').length} tone="warn" />
            </Box>
            <Box title="Lịch làm việc & Đoàn công tác" icon="CalendarClock">
              <Line k="Số phiên làm việc / hội thảo" v={by('gl_meetings').length} />
              <Line k="Đoàn công tác Pleiku" v={by('gl_trips').length} />
              <Line k="Chuyên gia tư vấn tham gia" v={by('gl_experts').length} />
            </Box>
            <Box title="Chi phí & Quyết toán hợp đồng" icon="Calculator">
              <Line k="Tổng giá trị hợp đồng tư vấn" v={money(sum(by('gl_finance'), 'amount'))} />
              <Line k="Đã nghiệm thu / giải ngân" v={money(sum(by('gl_finance').filter((f) => ['Đã nghiệm thu', 'Đã thanh toán'].includes(f.status)), 'amount'))} />
              <Line k="Đang giải ngân" v={money(sum(by('gl_finance').filter((f) => f.status === 'Đang giải ngân'), 'amount'))} tone="warn" />
            </Box>
          </>
        ) : (
          <>
            <Box title="Sinh viên" icon="GraduationCap">
              <Line k="Tổng số SV" v={st.length} />
              <Line k="Đăng ký song bằng" v={st.filter((s) => s.dualDegree === 'Có').length} />
              <Line k="Đã hoàn thành học phí" v={`${paid}/${st.length} (${st.length ? Math.round((paid / st.length) * 100) : 0}%)`} />
              <Line k="Đã có tài khoản Rennes" v={`${acc}/${st.length}`} />
              <Dist obj={count(st, 'cohort')} /><Dist obj={count(st, 'yearLevel')} />
            </Box>
            <Box title="Lịch giảng" icon="CalendarDays">
              <Line k="Tổng số buổi" v={ses.length} />
              <Line k="Buổi trong tháng này" v={ses.filter((s) => (s.date || '').startsWith(month)).length} />
              <Line k="Đã dạy" v={ses.filter((s) => s.status === 'Đã dạy').length} />
              <Line k="Học phần" v={new Set(ses.map((s) => s.course)).size} />
              <Dist obj={count(ses, 'status')} />
            </Box>
            <Box title="Hộp thư" icon="Mail">
              <Line k="Tổng email" v={tk.length} />
              <Line k="Chưa giải quyết" v={tk.filter((t) => t.status !== 'Đã giải quyết').length} tone="warn" />
              <Line k="Trễ hạn phản hồi" v={tk.filter((t) => t.status !== 'Đã giải quyết' && t.due && daysUntil(t.due) < 0).length} tone="danger" />
              <Dist obj={count(tk, 'topic')} />
            </Box>
            <Box title="Hoạt động giảng dạy" icon="Plane">
              <Line k="Số chuyến" v={tr.length} />
              <Line k="Chi phí VND (vé, khách sạn, khác)" v={money(tr.reduce((s, r) => s + (+r.ticketCost || 0) + (+r.hotelCost || 0) + (+r.otherCost || 0), 0))} />
              <Line k="Tổng EUR chi GV" v={'€ ' + tr.reduce((s, r) => s + tripCalc(r).eurTotal, 0).toLocaleString('vi-VN')} />
              <Line k="Phiếu đặt phòng chưa duyệt" v={tr.filter((r) => ['Chưa đặt', 'Đã gửi phiếu'].includes(r.hotelStatus) && r.status !== 'Hủy').length} tone="warn" />
              <Line k="Tạm ứng chưa hoàn" v={'€ ' + tr.filter((r) => r.advanceStatus === 'Đã tạm ứng').reduce((s, r) => s + (+r.advanceEur || 0), 0).toLocaleString('vi-VN')} tone="warn" />
              <Dist obj={count(tr, 'status')} />
            </Box>
            <Box title="Tài chính" icon="Calculator">
              <Line k="Tổng chi (VND)" v={money(sum(ex, 'amount'))} />
              <Line k="Đã chi / quyết toán" v={money(sum(ex.filter((e) => ['Đã chi', 'Đã quyết toán'].includes(e.status)), 'amount'))} />
              {Object.entries(exCat).map(([k, v]) => <Line key={k} k={'· ' + k} v={money(v)} />)}
              <Line k="Học phí đã chuyển Rennes (EUR)" v={'€ ' + tf.filter((t) => ['Đã chuyển', 'Rennes đã xác nhận'].includes(t.status)).reduce((x, t) => x + MODULE.transfers.computed.totalEur.fn(t), 0).toLocaleString('vi-VN')} />
              <Line k="Công nợ còn lại (EUR)" v={sum(tf, 'debt').toLocaleString('vi-VN')} tone={sum(tf, 'debt') ? 'warn' : ''} />
            </Box>
            <Box title="Điểm & điều kiện bằng Rennes" icon="Award">
              {(() => {
                const g = by('grades'); const per = {}
                g.forEach((x) => { if (x.studentId && x.score20 !== '' && x.score20 != null) (per[x.studentId] ||= []).push(+x.score20) })
                const arr = Object.values(per)
                const ok = arr.filter((a) => a.reduce((s, v) => s + v, 0) / a.length >= MOA.passMark20 && a.every((v) => v >= MOA.passMark20)).length
                return <><Line k="Điểm đã nhập" v={g.length} /><Line k="SV đủ điều kiện bằng Rennes" v={`${ok}/${arr.length}`} /><Line k="Điểm dưới 10/20" v={g.filter((x) => x.score20 !== '' && +x.score20 < 10).length} tone="danger" /><Line k="GV Rennes chưa gửi điểm" v={lc.filter((l) => l.side === 'Rennes' && l.gradesSent === 'Chưa gửi điểm').length} tone="warn" /></>
              })()}
            </Box>
            <Box title="Văn bản & giảng viên" icon="FileText">
              <Line k="Văn bản" v={dc.length} />
              <Dist obj={count(dc, 'status')} />
              <Line k="Văn bản chờ ký" v={dc.filter((x) => (x.signers || []).some((c) => !c.done)).length} tone="warn" />
              <Line k="Giảng viên" v={lc.length} />
              <Line k="HĐ thỉnh giảng chưa ký" v={lc.filter((l) => l.side === 'Rennes' && l.contractStatus !== 'Đã ký HĐ').length} tone="warn" />
              <Line k="Giờ giảng đã dạy / kế hoạch" v={`${sum(lc, 'hoursDone')} / ${sum(lc, 'hoursPlanned')}`} />
            </Box>
          </>
        )}
      </div>
    </div>
  )
}
