import { useState, useMemo, useEffect } from 'react'
import * as L from 'lucide-react'
import { useStore, projectRole } from '../data/store.jsx'
import { canAccessProjectTab, canApproveMembers, getRoleConfig, USER_STATUS, isProjectManager, getUserProjectRole, getDefaultRolePermissions } from '../data/rbac.js'
import { useUI } from '../App.jsx'
import { BoardView, TimelineView } from '../components/TaskViews.jsx'
import { CreatedCompleted, WorkloadTable, StatusDonut } from '../components/Analytics.jsx'
import { useToast, Avatar, AvatarStack, Empty, Icon, Progress } from '../components/ui.jsx'
import { cx, daysUntil, fmtDate, isOverdue, isDueSoon, normalize, progressOf, cleanActText, TAG_COLORS, uid, formatProjectCode, taskTitle } from '../lib/utils.js'
import ProjectForm from '../components/ProjectForm.jsx'
import Workspace, { ModuleBoard } from '../modules/Workspace.jsx'
import WorkflowsView from '../components/WorkflowsView.jsx'
import CurriculumView from '../components/CurriculumView.jsx'
import ChecklistReconciliation from '../components/ChecklistReconciliation.jsx'
import { JoinCodeCard } from '../components/JoinProject.jsx'
import ProjectWorkflow from './ProjectWorkflow.jsx'
import ErrorBoundary from '../components/ErrorBoundary.jsx'
import { MODULE } from '../modules/schema.js'

export function FilterBar({ f, setF, members, project, extra }) {
  return (
    <div className="filterbar">
      <div className="search sm"><L.Search size={15} /><input className="input" placeholder="Lọc theo tên…" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} /></div>
      <select className="select sm" value={f.show} onChange={(e) => setF({ ...f, show: e.target.value })}>
        <option value="active">Việc đang mở</option><option value="all">Tất cả</option><option value="overdue">Quá hạn</option><option value="review">Chờ duyệt</option><option value="done">Đã hoàn thành</option>
      </select>
      <select className="select sm" value={f.cohort || ''} onChange={(e) => setF({ ...f, cohort: e.target.value })}>
        <option value="">Khóa: tất cả</option>
        <option value="K50–K51">Khóa K50–K51</option>
        <option value="K52">Khóa K52</option>
      </select>
      {members && (
        <select className="select sm" value={f.who} onChange={(e) => setF({ ...f, who: e.target.value })}>
          <option value="">Mọi người phụ trách</option>
          {members.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
      )}
      <select className="select sm" value={f.prio} onChange={(e) => setF({ ...f, prio: e.target.value })}>
        <option value="">Mọi mức ưu tiên</option><option value="urgent">Khẩn</option><option value="high">Cao</option><option value="medium">Trung bình</option><option value="low">Thấp</option>
      </select>
      {project?.tags?.length > 0 && (
        <select className="select sm" value={f.tag} onChange={(e) => setF({ ...f, tag: e.target.value })}>
          <option value="">Mọi nhãn</option>{project.tags.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      )}
      {extra}
    </div>
  )
}
export const emptyFilter = { q: '', show: 'active', who: '', prio: '', tag: '', cohort: '' }
export function applyFilter(tasks, f) {
  const q = normalize(f.q.trim())
  return tasks.filter((t) => {
    const matchQ = !q || normalize(t.title).includes(q)
    const matchShow = f.show === 'all' || (f.show === 'active' && t.status !== 'done') || (f.show === 'done' && t.status === 'done') || (f.show === 'overdue' && isOverdue(t)) || (f.show === 'review' && t.status === 'review')
    const matchWho = !f.who || t.assigneeIds.includes(f.who)
    const matchPrio = !f.prio || t.priority === f.prio
    const matchTag = !f.tag || (t.tagIds || []).includes(f.tag)
    let matchCohort = true
    if (f.cohort) {
      if (f.cohort === 'K50–K51') {
        matchCohort = t.teachingGroup === 'K50–K51' || (t.cohortScope || '').includes('K50') || (t.cohortScope || '').includes('K51') || (t.title || '').includes('K50–K51') || (t.title || '').includes('K50') || (t.title || '').includes('K51')
      } else if (f.cohort === 'K52') {
        matchCohort = t.teachingGroup === 'K52' || (t.cohortScope || '').includes('K52') || (t.title || '').includes('K52')
      } else {
        matchCohort = (t.cohortScope || '').includes(f.cohort) || (t.title || '').includes(f.cohort)
      }
    }
    return matchQ && matchShow && matchWho && matchPrio && matchTag && matchCohort
  })
}

const TABS = [
  { id: 'work', label: 'Bàn làm việc', icon: 'Briefcase' },
  
  { id: 'board', label: 'Tổng quan', icon: 'Columns3' },
  { id: 'timeline', label: 'Timeline', icon: 'GanttChart' },
  { id: 'progress', label: 'Tiến độ', icon: 'ChartColumn' },
  { id: 'activity', label: 'Hoạt động', icon: 'Activity' },
]

export default function ProjectDetail({ id, tab, sub }) {
  const { state, me } = useStore()
  const { go, newTask } = useUI()
  const [f, setF] = useState(emptyFilter)
  const [editing, setEditing] = useState(false)
  const [editTab, setEditTab] = useState('info')
  const p = state.projects.find((x) => x.id === id)
  const userRole = getUserProjectRole(p, me)
  if (!p) return <Empty icon="FolderX" text="Không tìm thấy dự án." />
  if (!userRole) return <Empty icon="Lock" text="Bạn không phải thành viên của dự án này." />
  const isMgr = isProjectManager(p, me)
  const roleCfg = getRoleConfig(userRole, p)
  const allTasks = state.tasks.filter((t) => t.projectId === p.id)
  const tasks = allTasks.filter((t) => !t.isStream)
  const streams = allTasks.filter((t) => t.isStream)
  const members = p.members.map((m) => state.users.find((u) => u.id === m.userId)).filter(Boolean)
  const filtered = applyFilter(tasks, f)
  const pendingCount = (state.users || []).filter((u) => u.status === USER_STATUS.PENDING).length
  const isGiaLai = p.id === 'p3' || p.code?.includes('QDTMH')
  const activeTab = useMemo(() => {
    if (['overview', 'members', 'workflow'].includes(tab)) return 'progress'
    if (['workflows', 'curriculum', 'checklist'].includes(tab)) return 'work'
    if (tab === 'list') return 'board' // link cũ tới tab đã bỏ
    return tab || 'work'
  }, [tab])
  const visibleTabs = TABS.filter((t) => canAccessProjectTab(me, t.id, p))

  return (
    <>
      <div className="tabs">
        {visibleTabs.map((t) => (
          <button key={t.id} className={cx('tab', activeTab === t.id && 'active')} onClick={() => go(`/projects/${p.id}/${t.id}`)}>
            <Icon name={t.icon} size={16} />{t.label}
          </button>
        ))}
      </div>

      {!visibleTabs.some((t) => t.id === activeTab) ? (
        <div className="card card-pad empty" style={{ textAlign: 'center', padding: '50px 20px', marginTop: 16 }}>
          <L.ShieldAlert size={48} color="#c62828" style={{ display: 'block', margin: '0 auto 12px' }} />
          <h3 style={{ margin: '0 0 8px' }}>Đề mục bị giới hạn theo vai trò dự án</h3>
          <p className="muted small" style={{ maxWidth: 460, margin: '0 auto 16px', lineHeight: 1.5 }}>
            Vai trò của bạn trong dự án <b>{p.name}</b> là <b>{roleCfg.viName}</b>. Đề mục này không nằm trong danh sách được phép truy cập theo thiết lập phân quyền của dự án.
          </p>
          {visibleTabs[0] && (
            <button className="btn sm primary" onClick={() => go(`/projects/${p.id}/${visibleTabs[0].id}`)}>
              Chuyển đến đề mục "{visibleTabs[0].label}"
            </button>
          )}
        </div>
      ) : (
        <ErrorBoundary>
          {['board', 'timeline'].includes(activeTab) && <FilterBar f={f} setF={setF} members={members} project={p} />}
          {activeTab === 'work' && <Workspace project={p} moduleId={sub} />}
          
          {activeTab === 'board' && <BoardView project={p} tasks={applyFilter(tasks, f.show === 'active' ? { ...f, show: 'all' } : f)} />}
          {activeTab === 'timeline' && <TimelineView project={p} tasks={filtered} />}
          {activeTab === 'progress' && (
            <ProgressTab
              p={p}
              tasks={tasks}
              streams={streams}
              members={members}
              isMgr={isMgr}
              initialSubView={sub || (tab === 'workflow' ? 'workflow' : null)}
              onOpenSettings={isMgr || me.role === 'admin' || me.role === 'super_admin' ? () => { setEditTab('info'); setEditing(true); } : null}
            />
          )}
          {activeTab === 'activity' && <ActivityTab p={p} />}
        </ErrorBoundary>
      )}
      {editing && (
        <ErrorBoundary>
          <ProjectForm project={p} onClose={() => setEditing(false)} initialTab={editTab} />
        </ErrorBoundary>
      )}
    </>
  )
}

function ProgressTab({ p, tasks, streams, members, isMgr, initialSubView, onOpenSettings }) {
  const { openTask } = useUI()
  const risks = tasks.filter((t) => isOverdue(t) || (isDueSoon(t, 3) && t.status === 'todo')).sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''))

  const [subView, setSubView] = useState(() => {
    if (initialSubView) return initialSubView
    try {
      return localStorage.getItem('ueh_progress_subview') || 'workflow'
    } catch {
      return 'workflow'
    }
  })

  useEffect(() => {
    if (initialSubView) {
      setSubView(initialSubView)
    }
  }, [initialSubView])

  const handleSubViewChange = (v) => {
    setSubView(v)
    try {
      localStorage.setItem('ueh_progress_subview', v)
    } catch {}
  }

  return (
    <div className="stack">

      <ModuleBoard project={p} />

      {/* 2. Phần Chỉ số & Báo cáo tiến độ */}
      <>
        <div className="ov-grid two">
            <div className="card card-pad"><h3 style={{ fontSize: 15, marginBottom: 12 }}>Việc tạo mới và hoàn thành theo tuần</h3><CreatedCompleted tasks={tasks} /></div>
            <div className="card card-pad"><h3 style={{ fontSize: 15, marginBottom: 14 }}>Trạng thái công việc</h3><StatusDonut tasks={tasks} /></div>
          </div>

          <div className="card">
            <div className="card-head"><h3><L.TriangleAlert size={16} color="var(--danger)" style={{ verticalAlign: -2, marginRight: 6 }} />Rủi ro tiến độ</h3><span className="small faint">Quá hạn hoặc sắp đến hạn nhưng chưa bắt đầu</span></div>
            <div style={{ padding: '6px 6px 8px' }}>
              {risks.length ? (
                <table className="tbl"><tbody>
                  {risks.map((t) => (
                    <tr key={t.id} className="click" onClick={() => openTask(t.id)}>
                      <td><div className="task-title">{taskTitle(t)}</div><div className="task-sub">{(p?.categories || []).find((c) => c.id === t.categoryId)?.name || 'Chung'}</div></td>
                      <td><AvatarStack users={(t.assigneeIds || []).map((i) => members.find((u) => u.id === i)).filter(Boolean)} size={24} /></td>
                      <td style={{ textAlign: 'right' }}><span className={cx('badge', isOverdue(t) ? 'pill-danger' : 'pill-warn')}>{isOverdue(t) ? `Quá hạn ${-daysUntil(t.dueDate)} ngày` : `Còn ${daysUntil(t.dueDate)} ngày`}</span></td>
                    </tr>
                  ))}
                </tbody></table>
              ) : <Empty icon="ShieldCheck" text="Không có rủi ro tiến độ." />}
            </div>
          </div>

          <div className="card">
            <div className="card-head"><h3>Thành viên & khối lượng công việc</h3></div>
            <div style={{ padding: '6px 6px 8px' }}><WorkloadTable tasks={tasks} users={members} /></div>
          </div>

          <ProjectWorkflow projectId={p.id} project={p} isEmbedded onOpenSettings={onOpenSettings} />
        </>
      </div>
  )
}

// Giờ tuyệt đối "HH:mm" (ngày đã có ở tiêu đề nhóm nên chỉ cần giờ:phút)
const actClock = (iso) => new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })

function ActivityTab({ p }) {
  const { state } = useStore()
  const { openTask, go } = useUI()
  const [kind, setKind] = useState('all')
  const [dayIdx, setDayIdx] = useState(0) // 0 = ngày có hoạt động gần nhất
  const all = state.activities.filter((a) => a.projectId === p.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  // lọc theo loại đối tượng: công việc hoặc từng phân hệ
  const kinds = useMemo(() => {
    const c = {}
    all.forEach((a) => { const k = a.module || (a.taskId ? 'task' : 'other'); c[k] = (c[k] || 0) + 1 })
    return Object.entries(c).sort((x, y) => y[1] - x[1])
  }, [all])
  const kindName = (k) => (k === 'task' ? 'Công việc' : k === 'other' ? 'Khác' : MODULE[k]?.name || k)
  const list = kind === 'all' ? all : all.filter((a) => (a.module || (a.taskId ? 'task' : 'other')) === kind)
  // Danh sách các ngày có hoạt động (mới nhất trước), chỉ xem từng ngày một + nút lùi/tiến
  const days = useMemo(() => [...new Set(list.map((a) => (a.createdAt || '').slice(0, 10)).filter(Boolean))], [list])
  const curDay = days[Math.min(dayIdx, days.length - 1)]
  const dayItems = list.filter((a) => (a.createdAt || '').slice(0, 10) === curDay)
  // Trong 1 ngày: mỗi người 1 card riêng, hoạt động mới nhất của người đó lên trước
  const byUser = useMemo(() => {
    const map = new Map()
    dayItems.forEach((a) => { if (!map.has(a.userId)) map.set(a.userId, []); map.get(a.userId).push(a) })
    return [...map.entries()].map(([uid, acts]) => ({ user: state.users.find((x) => x.id === uid), acts }))
  }, [dayItems, state.users])
  const fieldName = (mod, k) => MODULE[mod]?.fields?.find((f) => f.k === k)?.label || (k === 'owner' ? 'Người phụ trách' : k)
  const who = (v) => state.users.find((u) => u.id === v)?.name || v // ô lưu mã người dùng → hiện tên
  const openAct = (a) => {
    if (a.taskId && state.tasks.some((t) => t.id === a.taskId)) return openTask(a.taskId)
    if (a.itemId && a.module && state.items.some((x) => x.id === a.itemId)) go(`/projects/${p.id}/work/${a.module}?item=${a.itemId}`)
  }
  return (
    <div className="card card-pad">
      <div className="row between wrap" style={{ gap: 10, marginBottom: 14 }}>
        <div className="small muted"><L.Lock size={13} style={{ verticalAlign: -2 }} /> Nhật ký chỉ ghi thêm, không ai sửa hoặc xóa được. Mỗi lần lưu ghi rõ từng ô: giá trị cũ → mới.</div>
        <select className="select sm" style={{ maxWidth: 260 }} value={kind} onChange={(e) => { setKind(e.target.value); setDayIdx(0) }}>
          <option value="all">Tất cả loại ({all.length})</option>
          {kinds.map(([k, c]) => <option key={k} value={k}>{kindName(k)} ({c})</option>)}
        </select>
      </div>

      {!days.length ? <Empty text="Chưa có hoạt động" /> : (
        <>
          <div className="row between" style={{ marginBottom: 14, gap: 8 }}>
            <button className="iconbtn" disabled={dayIdx >= days.length - 1} onClick={() => setDayIdx((i) => Math.min(days.length - 1, i + 1))} title="Ngày trước" aria-label="Ngày trước"><L.ChevronLeft size={18} /></button>
            <b>{fmtDate(curDay)}{dayIdx === 0 && <span className="small muted" style={{ fontWeight: 400, marginLeft: 6 }}>· gần nhất</span>}</b>
            <button className="iconbtn" disabled={dayIdx <= 0} onClick={() => setDayIdx((i) => Math.max(0, i - 1))} title="Ngày sau" aria-label="Ngày sau"><L.ChevronRight size={18} /></button>
          </div>

          <div className="act-grid">
            {byUser.map(({ user, acts }) => (
              <div key={user?.id || 'unknown'} className="card" style={{ background: '#f7fafa', border: '1px solid var(--border)' }}>
                <div className="row" style={{ gap: 10, padding: '10px 14px', borderBottom: '1px solid var(--border)' }}>
                  <Avatar user={user} size={30} />
                  <b>{user?.name || 'Không rõ'}</b>
                  <span className="small faint" style={{ marginLeft: 'auto' }}>{acts.length} hoạt động</span>
                </div>
                <ul className="feed" style={{ padding: '4px 14px 8px' }}>
                  {acts.map((a) => {
                    const ok = (a.taskId && state.tasks.some((t) => t.id === a.taskId)) || (a.itemId && state.items.some((x) => x.id === a.itemId))
                    return (
                      <li key={a.id} className={ok ? 'click' : ''} onClick={() => ok && openAct(a)} style={{ paddingLeft: 0 }}>
                        <div style={{ minWidth: 0 }}>
                          <div className="txt"><time className="act-time">{actClock(a.createdAt)}</time>{cleanActText(a.text)}{a.module && <span className="chip" style={{ marginLeft: 6, fontSize: 11 }}>{kindName(a.module)}</span>}</div>
                          {a.changes?.length > 0 && (
                            <ul className="act-diff">
                              {a.changes.slice(0, 8).map((c) => <li key={c.k}><span className="k">{fieldName(a.module, c.k)}</span><s>{who(c.from)}</s><L.ArrowRight size={11} /><b>{who(c.to)}</b></li>)}
                              {a.changes.length > 8 && <li className="faint">+{a.changes.length - 8} ô khác</li>}
                            </ul>
                          )}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

