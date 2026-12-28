import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import * as L from 'lucide-react'
import { useStore, visibleProjects, visibleTasks, HAS_SUPABASE, exitDemo } from './data/store.jsx'
import { canApproveMembers, isAdmin, normalizeRole, getRoleConfig, USER_STATUS, ROLES } from './data/rbac.js'
import { Avatar, Icon, Modal, useToast } from './components/ui.jsx'
import FirstPasswordScreen, { PasswordForm } from './components/SetPassword.jsx'
import { download } from './modules/io.js'
import { cx, todayStr, isOverdue, isDueSoon, normalize, timeAgo, timeClock, deadlineLabel, formatProjectCode, cleanActText, taskTitle } from './lib/utils.js'
import Login from './pages/Login.jsx'
import PendingApprovalView from './components/PendingApprovalView.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import Presence from './components/Presence.jsx'
import { setWhere } from './lib/where.js'
import { rennesProjectId } from './modules/ops.js'
import { lazyPart } from './lib/lazy.jsx'

// Mỗi trang là một file riêng, chỉ tải khi mở tới
const Dashboard = lazyPart(() => import('./pages/Dashboard.jsx'))
const MyTasks = lazyPart(() => import('./pages/MyTasks.jsx'))
const Projects = lazyPart(() => import('./pages/Projects.jsx'))
const ProjectDetail = lazyPart(() => import('./pages/ProjectDetail.jsx'))
const TaskDrawer = lazyPart(() => import('./components/TaskDrawer.jsx'))
const TaskForm = lazyPart(() => import('./components/TaskForm.jsx'))
const UserApprovalModal = lazyPart(() => import('./components/UserApprovalModal.jsx'))
const EmailReviewModal = lazyPart(() => import('./components/EmailReviewModal.jsx'))
const ProjectForm = lazyPart(() => import('./components/ProjectForm.jsx'))

const UICtx = createContext(null)
export const useUI = () => useContext(UICtx)

function useHashRoute() {
  const get = () => (window.location.hash.replace(/^#/, '') || '/').split('?')[0]
  const [path, setPath] = useState(get)
  useEffect(() => {
    const h = () => setPath(get())
    window.addEventListener('hashchange', h)
    return () => window.removeEventListener('hashchange', h)
  }, [])
  return path
}

export default function App() {
  const store = useStore()
  const toastMsg = useToast()
  useEffect(() => {
    const h = (e) => toastMsg('Không lưu được thay đổi lên máy chủ (' + (e.detail || 'lỗi không rõ') + '). Đã tải lại dữ liệu thật.')
    const n = () => toastMsg('Đã lưu, nhưng chưa gửi được thông báo cho người liên quan.')
    window.addEventListener('ueh:sync-error', h)
    window.addEventListener('ueh:notify-error', n)
    return () => { window.removeEventListener('ueh:sync-error', h); window.removeEventListener('ueh:notify-error', n) }
  }, [toastMsg])
  const path = useHashRoute()
  const [taskId, setTaskId] = useState(null)
  const [newTask, setNewTask] = useState(null)
  const [navOpen, setNavOpen] = useState(false)
  const [mini, setMini] = useState(() => { try { return localStorage.getItem('ueh_nav_mini') === '1' } catch { return false } })
  useEffect(() => setWhere({ task: taskId || undefined }), [taskId])
  const toggleMini = () => setMini((v) => { try { localStorage.setItem('ueh_nav_mini', v ? '0' : '1') } catch {} ; return !v })

  const ui = useMemo(() => ({
    path,
    go: (p) => { window.location.hash = p; setNavOpen(false) },
    openTask: (id) => setTaskId(id),
    closeTask: () => setTaskId(null),
    newTask: (defaults = {}) => setNewTask(defaults),
  }), [path])

  if (store.error) return <div className="empty" style={{ paddingTop: 80 }}>Lỗi tải dữ liệu: {store.error}</div>
  if (!store.authReady) return <Splash />
  if (!store.me && !(store.mode === 'supabase' && store.meId)) return <Login />
  if (store.mode === 'supabase' && store.mustSetPassword) return <FirstPasswordScreen />
  if (!store.state || !store.me) return <Splash />
  if (store.me.status === USER_STATUS.PENDING || store.me.status === USER_STATUS.REJECTED) {
    return <PendingApprovalView />
  }

  const seg = path.split('/').filter(Boolean)
  let page
  if (seg[0] === 'my-tasks') page = <MyTasks />
  else if (seg[0] === 'projects' && seg[1] && seg[2] === 'workflow') page = <ProjectDetail id={seg[1]} tab="progress" sub="workflow" />
  else if (seg[0] === 'projects' && seg[1] && seg[2] === 'lecturers') page = <ProjectDetail id={seg[1]} tab="work" sub="lecturers" />
  else if (seg[0] === 'projects' && seg[1]) page = <ProjectDetail id={seg[1]} tab={seg[2] || 'work'} sub={seg[3]} />
  else if (seg[0] === 'projects') page = <Projects />
  else if (seg[0] === 'calendar') page = <MyTasks initialView="timeline" />
  else if (seg[0] === 'lecturers') page = <ProjectDetail id={rennesProjectId(visibleProjects(store.state, store.me))} tab="work" sub="lecturers" />
  else page = <Dashboard />

  return (
    <UICtx.Provider value={ui}>
      <div className={cx('app', mini && 'mini')}>
        <Sidebar open={navOpen} mini={mini} onToggle={toggleMini} />
        <div className={cx('scrim', navOpen && 'open')} onClick={() => setNavOpen(false)} />
        <div className="main">
          {store.mode === 'demo' && HAS_SUPABASE && (
            <div className="demo-banner"><L.FlaskConical size={14} />Bạn đang xem <b>BẢN DEMO</b> với dữ liệu mẫu (chỉ lưu trên trình duyệt này, không ảnh hưởng dữ liệu thật).<button onClick={exitDemo}>Thoát demo</button></div>
          )}
          <Topbar onMenu={() => setNavOpen(true)} mini={mini} onToggle={toggleMini} />
          <div className="content">
            <ErrorBoundary>
              {page}
            </ErrorBoundary>
          </div>
        </div>
      </div>
      {taskId && store.state.tasks.some((t) => t.id === taskId) && (
        <ErrorBoundary>
          <TaskDrawer id={taskId} onClose={() => setTaskId(null)} />
        </ErrorBoundary>
      )}
      {newTask && (
        <ErrorBoundary>
          <TaskForm defaults={newTask} onClose={() => setNewTask(null)} />
        </ErrorBoundary>
      )}
    </UICtx.Provider>
  )
}

const Splash = () => (
  <div style={{ display: 'grid', placeItems: 'center', height: '100%' }}>
    <img src="/ueh-logo.png" alt="UEH" style={{ height: 64, opacity: 0.85 }} />
  </div>
)

function Sidebar({ open, mini, onToggle }) {
  const { state, me, mode } = useStore()
  const { path, go } = useUI()
  const projects = visibleProjects(state, me)
  const [settingsId, setSettingsId] = useState(null)
  const settingsProject = settingsId && state.projects.find((p) => p.id === settingsId)
  const canSettings = (p) => isAdmin(me) || p.members.some((m) => m.userId === me.id && m.role === 'manager')
  const mine = state.tasks.filter((t) => !t.isStream && t.assigneeIds.includes(me.id) && t.status !== 'done')
  const reviewCount = visibleTasks(state, me).filter((t) => t.status === 'review' && (isAdmin(me) || state.projects.find((p) => p.id === t.projectId)?.members.some((m) => m.userId === me.id && m.role === 'manager'))).length
  const link = (to, icon, label, count, exact) => {
    const active = exact ? path === to : path.startsWith(to)
    return (
      <a href={'#' + to} title={label} className={cx(active && 'active')} onClick={(e) => { e.preventDefault(); go(to) }}>
        <Icon name={icon} size={18} /><span className="lbl">{label}</span>{count ? <span className="count">{count}</span> : null}
      </a>
    )
  }
  return (
    <>
    <aside className={cx('sidebar', open && 'open')}>
      <div className="brand">
        <div className="brand-logo"><img src="/ueh-logo.png" alt="UEH University" /></div>
        <div className="brand-text"><b>WorkHub</b><span>Điều phối công việc</span></div>
      </div>
      <div className="sidebar-scroll">
        <nav className="nav">
          {link('/', 'LayoutDashboard', 'Tổng quan', null, true)}
          {link('/my-tasks', 'ListTodo', 'Việc của tôi', mine.length)}
          {link('/projects', 'FolderKanban', 'Dự án', null, true)}
          <div className="nav-label">Dự án của tôi</div>
          {projects.map((p) => (
            <div key={p.id} className={cx('nav-proj', canSettings(p) && 'has-gear')}>
            <a
              title={p.name}
              href={'#/projects/' + p.id}
              className={cx(path.startsWith('/projects/' + p.id) && 'active')}
              onClick={(e) => { e.preventDefault(); go('/projects/' + p.id) }}
            >
              <span className="proj-dot" style={{ background: p.color || '#d4712f' }} />
              <span className="proj-name">{p.name}</span>
            </a>
            {canSettings(p) && (
              <button type="button" className={cx('nav-gear', path.startsWith('/projects/' + p.id) && 'on-active')} title="Cài đặt dự án" aria-label={'Cài đặt dự án ' + p.name} onClick={() => setSettingsId(p.id)}>
                <L.Settings size={15} />
              </button>
            )}
            </div>
          ))}
        </nav>
      </div>
      <div className="sidebar-foot">
        <button className="collapse-btn" onClick={onToggle} title={mini ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}>{mini ? <L.PanelLeftOpen size={17} /> : <><L.PanelLeftClose size={17} /><span className="lbl">Thu gọn</span></>}</button>
        <span className="mode"><L.Database size={13} /><span className="lbl">{mode === 'demo' ? 'Bản local · lưu trên trình duyệt' : 'Đồng bộ thời gian thực'}</span></span>
      </div>
    </aside>
    {settingsProject && <ProjectForm project={settingsProject} onClose={() => setSettingsId(null)} />}
    </>
  )
}

const TITLES = { '': 'Tổng quan', 'my-tasks': 'Việc của tôi', projects: 'Dự án', calendar: 'Lịch deadline' }

function Topbar({ onMenu, mini, onToggle }) {
  const { state, me } = useStore()
  const { path } = useUI()
  const [approvalOpen, setApprovalOpen] = useState(false)
  const [selectedReminder, setSelectedReminder] = useState(null)
  const seg = path.split('/').filter(Boolean)
  const proj = seg[0] === 'projects' && seg[1] ? state.projects.find((p) => p.id === seg[1]) : null
  const today = new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })
  const pendingCount = (state.users || []).filter((u) => u.status === USER_STATUS.PENDING).length
  const pendingReminders = (state.emailReminders || []).filter((r) => r.status === 'pending_review')
  const isSuper = canApproveMembers(me)

  return (
    <header className="topbar">
      <button className="iconbtn menu-btn" onClick={onMenu} aria-label="Mở menu"><L.Menu size={20} /></button>
      <button className="iconbtn desk-toggle" onClick={onToggle} title={mini ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'} aria-label="Thu gọn / mở rộng thanh bên">{mini ? <L.PanelLeftOpen size={20} /> : <L.PanelLeftClose size={20} />}</button>
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="crumbs"><span style={{ textTransform: 'capitalize' }}>{today}</span></div>
        <h1 className="ellipsis">{proj ? formatProjectCode(proj.code) : TITLES[seg[0] || '']}</h1>
      </div>
      <Presence />
      <Search />
      <Notifications onSelectReminder={(r) => setSelectedReminder(r)} />
      <UserMenu />
      {approvalOpen && <UserApprovalModal onClose={() => setApprovalOpen(false)} />}
      {selectedReminder && <EmailReviewModal reminder={selectedReminder} onClose={() => setSelectedReminder(null)} />}
    </header>
  )
}

function useOutside(ref, cb) {
  useEffect(() => {
    const h = (e) => ref.current && !ref.current.contains(e.target) && cb()
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [ref, cb])
}

function Search() {
  const { state, me } = useStore()
  const { openTask, go } = useUI()
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const ref = useRef()
  useOutside(ref, () => setOpen(false))
  const nq = normalize(q.trim())
  const tasks = nq ? visibleTasks(state, me).filter((t) => normalize(t.title).includes(nq)).slice(0, 8) : []
  const projects = nq ? visibleProjects(state, me).filter((p) => normalize(p.name + ' ' + p.code).includes(nq)).slice(0, 3) : []
  return (
    <div className="search" ref={ref}>
      <L.Search size={16} />
      <input className="input" placeholder="Tìm công việc, dự án…" value={q} onChange={(e) => { setQ(e.target.value); setOpen(true) }} onFocus={() => setOpen(true)} />
      {open && nq && (
        <div className="pop">
          {!tasks.length && !projects.length && <div className="empty small">Không tìm thấy kết quả</div>}
          {projects.map((p) => (
            <div key={p.id} className="sr" onClick={() => { go('/projects/' + p.id); setOpen(false); setQ('') }}>
              <div className="row"><L.FolderKanban size={15} color={p.color} /><b>{p.name}</b></div>
            </div>
          ))}
          {tasks.map((t) => {
            const p = state.projects.find((x) => x.id === t.projectId)
            return (
              <div key={t.id} className="sr" onClick={() => { openTask(t.id); setOpen(false); setQ('') }}>
                <div className="task-title" style={{ fontSize: 13 }}>{taskTitle(t)}</div>
                <div className="task-sub">{p?.code} · {deadlineLabel(t).text}</div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// Đã đọc hoạt động (activities) được lưu theo từng người dùng trên trình duyệt (không có "người nhận" cố định như notifications)
function useActivityRead(userId) {
  const key = 'ueh_notif_act_read_' + userId
  const [ids, setIds] = useState(() => { try { return new Set(JSON.parse(localStorage.getItem(key) || '[]')) } catch { return new Set() } })
  const markOne = (id) => setIds((prev) => {
    if (prev.has(id)) return prev
    const next = new Set(prev); next.add(id)
    try { localStorage.setItem(key, JSON.stringify([...next])) } catch {}
    return next
  })
  const markMany = (arr) => setIds((prev) => {
    const next = new Set(prev); arr.forEach((id) => next.add(id))
    try { localStorage.setItem(key, JSON.stringify([...next])) } catch {}
    return next
  })
  return [ids, markOne, markMany]
}

function Notifications({ onSelectReminder }) {
  const { state, me, markRead } = useStore()
  const { openTask, go } = useUI()
  const [open, setOpen] = useState(false)
  const ref = useRef()
  useOutside(ref, () => setOpen(false))
  const [readActIds, markActRead, markActReadMany] = useActivityRead(me.id)

  const myProjectIds = useMemo(() => new Set(visibleProjects(state, me).map((p) => p.id)), [state, me])
  const list = state.notifications.filter((n) => n.userId === me.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const acts = useMemo(
    () => (state.activities || []).filter((a) => a.projectId && myProjectIds.has(a.projectId) && a.text).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 60),
    [state.activities, myProjectIds]
  )
  const alerts = state.tasks.filter((t) => !t.isStream && t.assigneeIds.includes(me.id) && (isOverdue(t) || isDueSoon(t, 1)))
  const unreadNotifs = list.filter((n) => !n.read).length
  const unreadActs = acts.filter((a) => !readActIds.has(a.id)).length
  const unread = unreadNotifs + unreadActs

  const projCode = (pid) => { const p = state.projects.find((x) => x.id === pid); return p?.code ? formatProjectCode(p.code) : '' }
  const gotoAct = (a) => {
    if (a.taskId && state.tasks.some((t) => t.id === a.taskId)) { openTask(a.taskId); return }
    if (a.itemId && a.module) { go(`/projects/${a.projectId}/work/${a.module}?item=${a.itemId}`); return }
    if (a.projectId) go('/projects/' + a.projectId)
  }

  // gộp hoạt động + thông báo riêng thành 1 danh sách, chưa đọc lên trên, đã đọc (gạch, xám) đẩy xuống cuối — không tự xoá
  const rows = useMemo(() => {
    const a1 = acts.map((a) => ({
      kind: 'act', id: a.id, createdAt: a.createdAt, read: readActIds.has(a.id),
      user: state.users.find((u) => u.id === a.userId), text: cleanActText(a.text), code: projCode(a.projectId),
      onClick: () => { markActRead(a.id); gotoAct(a); setOpen(false) },
      onMarkRead: () => markActRead(a.id),
    }))
    const a2 = list.map((n) => {
      const taskObj = n.taskId ? state.tasks.find((tk) => tk.id === n.taskId) : null
      const pid = n.projectId || taskObj?.projectId
      const hasCode = n.text && n.text.trim().startsWith('[')
      return {
        kind: 'notif', id: n.id, createdAt: n.createdAt, read: n.read,
        user: null, icon: n.reminderId ? 'mail' : 'bell', code: !hasCode ? projCode(pid) : '', text: n.text,
        onClick: () => {
          markRead([n.id])
          if (n.reminderId) { const r = (state.emailReminders || []).find((x) => x.id === n.reminderId); if (r && onSelectReminder) onSelectReminder(r) }
          else if (n.taskId) openTask(n.taskId)
          else if (n.projectId) go('/projects/' + n.projectId)
          setOpen(false)
        },
        onMarkRead: () => markRead([n.id]),
      }
    })
    const combined = [...a1, ...a2]
    const un = combined.filter((x) => !x.read).sort((x, y) => y.createdAt.localeCompare(x.createdAt))
    const rd = combined.filter((x) => x.read).sort((x, y) => y.createdAt.localeCompare(x.createdAt))
    return [...un, ...rd]
  }, [acts, list, readActIds, state.users, state.tasks, state.projects, state.emailReminders])

  return (
    <div style={{ position: 'relative' }} ref={ref}>
      <button className="iconbtn" onClick={() => setOpen(!open)} aria-label="Thông báo">
        <L.Bell size={20} />
        {unread + alerts.length > 0 && <span className="bell-dot">{unread + alerts.length}</span>}
      </button>
      {open && (
        <div className="pop notif-pop">
          <div className="pop-head">
            <b>Thông báo</b>
            {unread > 0 && (
              <button className="btn sm ghost" onClick={() => { markRead(list.map((n) => n.id)); markActReadMany(acts.map((a) => a.id)) }}>
                Đánh dấu tất cả đã đọc
              </button>
            )}
          </div>
          {alerts.map((t) => {
            const code = projCode(t.projectId)
            return (
              <div key={'al' + t.id} className="notif unread" onClick={() => { openTask(t.id); setOpen(false) }}>
                <span className="ic" style={{ background: isOverdue(t) ? 'var(--danger-bg)' : 'var(--warn-bg)', color: isOverdue(t) ? 'var(--danger)' : 'var(--warn)' }}><L.AlarmClock size={16} /></span>
                <div className="notif-body">
                  <div className="notif-txt">{code && <b>[{code}] </b>}<b>{deadlineLabel(t).text}</b> · {taskTitle(t)}</div>
                </div>
              </div>
            )
          })}
          {rows.length === 0 && alerts.length === 0 && <div className="empty small">Chưa có thông báo</div>}
          {rows.map((r) => (
            <div key={r.kind + r.id} className={cx('notif', !r.read && 'unread', r.read && 'is-read')} onClick={r.onClick}>
              {r.user ? (
                <Avatar user={r.user} size={28} />
              ) : (
                <span className="ic" style={{ background: r.icon === 'mail' ? '#e1f1f2' : 'var(--teal-50)', color: r.icon === 'mail' ? '#03616a' : 'var(--teal-700)' }}>
                  {r.icon === 'mail' ? <L.MailCheck size={16} /> : <L.BellRing size={16} />}
                </span>
              )}
              <div className="notif-body">
                <div className="notif-txt">{r.code && <b>[{r.code}] </b>}{r.user && <b>{r.user.name}</b>} {r.text}</div>
                <div className="faint small">{timeClock(r.createdAt)} · {timeAgo(r.createdAt)}</div>
              </div>
              {!r.read && (
                <button
                  type="button"
                  className="notif-tick"
                  title="Đánh dấu đã đọc"
                  onClick={(e) => { e.stopPropagation(); r.onMarkRead() }}
                >
                  <L.Check size={14} />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function UserMenu() {
  const store = useStore()
  const toast = useToast()
  const saveBackup = async () => {
    setOpen(false)
    try {
      const data = await store.loadFresh()
      const n = Object.values(data).reduce((s, v) => s + (Array.isArray(v) ? v.length : 0), 0)
      download(`ueh-workhub-sao-luu-${todayStr()}.json`, JSON.stringify({ exportedAt: new Date().toISOString(), count: n, ...data }, null, 1), 'application/json')
      toast(`Đã tải bản sao lưu: ${n} bản ghi bạn được xem (chưa gồm file đính kèm)`)
    } catch (e) { toast('Chưa sao lưu được: ' + e.message) }
  }
  const { me, state, mode } = store
  const [open, setOpen] = useState(false)
  const [approvalOpen, setApprovalOpen] = useState(false)
  const [pwOpen, setPwOpen] = useState(false)
  const ref = useRef()
  useOutside(ref, () => setOpen(false))
  const roleCfg = getRoleConfig(me.role)
  const isSuper = canApproveMembers(me)
  const pendingCount = (state.users || []).filter((u) => u.status === USER_STATUS.PENDING).length

  return (
    <div style={{ position: 'relative' }} ref={ref}>
      <button className="userbtn" onClick={() => setOpen(!open)}>
        <Avatar user={me} size={36} />
        <span className="who">
          <b>{me.name}</b>
          <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: roleCfg.color, display: 'inline-block' }} />
            {roleCfg.shortName}
          </span>
        </span>
        <L.ChevronDown size={15} className="faint" />
      </button>
      {open && (
        <div className="pop" style={{ width: 310, maxHeight: 520, overflowY: 'auto' }}>
          <div className="pop-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <b>{me.name}</b>
              <div className="faint small">{me.email}</div>
            </div>
            <span
              className="badge"
              style={{ background: roleCfg.bg, color: roleCfg.color, border: `1px solid ${roleCfg.borderColor}`, fontSize: 10.5 }}
            >
              {roleCfg.name}
            </span>
          </div>

          {isSuper && (
            <div style={{ padding: '8px 10px', borderBottom: '1px solid var(--border)' }}>
              <button
                type="button"
                className="btn sm"
                style={{
                  width: '100%',
                  background: pendingCount > 0 ? '#fdecec' : '#fef6ef',
                  color: pendingCount > 0 ? '#c62828' : '#b85a1d',
                  borderColor: pendingCount > 0 ? '#f3b4b4' : '#f2c9a8',
                  fontWeight: 600,
                  justifyContent: 'center',
                }}
                onClick={() => {
                  setApprovalOpen(true)
                  setOpen(false)
                }}
              >
                <L.ShieldCheck size={15} />
                Quản lý phê duyệt & phân quyền
                {pendingCount > 0 && <span className="badge" style={{ background: '#c62828', color: '#fff', fontSize: 10, padding: '1px 5px', borderRadius: 9 }}>{pendingCount}</span>}
              </button>
            </div>
          )}

          {mode === 'demo' && (
            <>
              <div className="nav-label" style={{ color: 'var(--faint)', padding: '10px 14px 4px' }}>
                Chuyển vai trò thử nghiệm
              </div>
              {state.users.filter((u) => u.id !== me.id).map((u) => {
                const uCfg = getRoleConfig(u.role)
                const isPending = u.status === USER_STATUS.PENDING
                return (
                  <button
                    key={u.id}
                    className="menu-item"
                    onClick={() => {
                      store.loginAs(u.id)
                      setOpen(false)
                    }}
                    style={{ padding: '8px 12px' }}
                  >
                    <Avatar user={u} size={26} />
                    <span className="grow" style={{ textAlign: 'left' }}>
                      <div className="row" style={{ gap: 4, alignItems: 'center' }}>
                        <span style={{ fontSize: 13, fontWeight: 600 }}>{u.name}</span>
                        {isPending && (
                          <span className="badge" style={{ background: '#fff4e0', color: '#b45309', fontSize: 9.5 }}>
                            Chờ duyệt
                          </span>
                        )}
                      </div>
                      <div className="faint small" style={{ fontSize: 11 }}>{u.title}</div>
                    </span>
                    <span
                      className="chip"
                      style={{ fontSize: 10, background: uCfg.bg, color: uCfg.color, border: `1px solid ${uCfg.borderColor}` }}
                    >
                      {uCfg.shortName}
                    </span>
                  </button>
                )
              })}
              <button
                className="menu-item"
                onClick={() => {
                  if (confirm('Nạp lại dữ liệu khởi tạo (dữ liệu thật từ hồ sơ Rennes)? Mọi thay đổi trong trình duyệt này sẽ mất.')) store.resetDemo()
                }}
              >
                <L.RotateCcw size={16} />Nạp lại dữ liệu khởi tạo
              </button>
            </>
          )}
          {/* Tạm ẩn "Đổi mật khẩu": đang dùng đăng nhập nhanh bằng mật khẩu chung (đổi riêng sẽ làm hỏng bấm-tên-là-vào) */}
          {false && mode === 'supabase' && (
            <button className="menu-item" onClick={() => { setPwOpen(true); setOpen(false) }}>
              <L.KeyRound size={16} />Đổi mật khẩu
            </button>
          )}
          {(isAdmin(me) || state.projects.some((p) => p.members?.some((m) => m.userId === me.id && m.role === 'manager'))) && (
            <button className="menu-item" onClick={saveBackup}><L.Download size={16} />Tải bản sao lưu dữ liệu</button>
          )}
          <button className="menu-item" style={{ color: 'var(--danger)' }} onClick={() => store.logout()}>
            <L.LogOut size={16} />Đăng xuất
          </button>
        </div>
      )}
      {approvalOpen && <UserApprovalModal onClose={() => setApprovalOpen(false)} />}
      {pwOpen && <Modal title="Đổi mật khẩu" onClose={() => setPwOpen(false)}><PasswordForm /></Modal>}
    </div>
  )
}
