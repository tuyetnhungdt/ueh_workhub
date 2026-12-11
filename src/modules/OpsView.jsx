import { useState } from 'react'
import * as L from 'lucide-react'
import { useStore, isProjectManager } from '../data/store.jsx'
import { useUI } from '../App.jsx'
import { useCycle } from '../components/TaskViews.jsx'
import { useToast, Avatar, AvatarStack, Deadline, Modal, PriorityIcon, StatusCircle } from '../components/ui.jsx'
import { getProjectConfiguredModules } from './moduleCatalog.js'
import { isOpsTask, isOpsRoutine } from './ops.js'
import { uploadFile, openFile, removeFile, fmtSize } from './io.js'
import { PRIORITIES, byUrgency, cx, isOverdue, isDueSoon, normalize, sameData, taskTitle } from '../lib/utils.js'
import './ops.css'

const moduleOf = (project, t) =>
  t.categoryId === 'c10' ? { id: 'report', name: 'Báo cáo tổng hợp' } : getProjectConfiguredModules(project).find((m) => m.cat === t.categoryId)
const catNo = (project, t) => project.categories.find((c) => c.id === t.categoryId)?.no || '··'
const monthLabel = (d) => (d ? `Tháng ${d.slice(5, 7)}/${d.slice(0, 4)}` : 'Chưa có hạn')
const useMembers = (project) => {
  const { state } = useStore()
  return project.members.map((m) => state.users.find((u) => u.id === m.userId)).filter(Boolean)
}

const FILTERS = [
  { id: 'open', label: 'Đang mở', icon: 'CircleDashed', test: (t) => t.status !== 'done' },
  { id: 'soon', label: 'Đến hạn trong 7 ngày', icon: 'Clock', test: (t) => isDueSoon(t, 7) },
  { id: 'late', label: 'Quá hạn', icon: 'TriangleAlert', test: (t) => !!isOverdue(t) },
  { id: 'review', label: 'Chờ duyệt', icon: 'BadgeCheck', test: (t) => t.status === 'review' },
]
const VIEWS = [
  { id: 'list', label: 'Danh sách', icon: 'ListTree' },
  { id: 'people', label: 'Theo người phụ trách', icon: 'Users' },
  { id: 'routine', label: 'Việc định kỳ', icon: 'Repeat' },
]

export default function OpsView({ project }) {
  const { state, me, createTask } = useStore()
  const toast = useToast()
  const members = useMembers(project)
  const [view, setView] = useState('list')
  const [filter, setFilter] = useState(null)
  const [showDone, setShowDone] = useState(false)
  const [title, setTitle] = useState('')
  const [form, setForm] = useState(null) // {} = việc mới, hoặc công việc đang sửa
  const [picking, setPicking] = useState(false)
  const canManage = members.some((u) => u.id === me.id) || isProjectManager(project, me)

  const all = state.tasks.filter((t) => t.projectId === project.id && isOpsTask(t))
  const f = FILTERS.find((x) => x.id === filter)
  const base = view === 'routine' ? all.filter(isOpsRoutine) : all
  const rows = base.filter((t) => (f ? f.test(t) : showDone || t.status !== 'done')).sort(byUrgency)
  const doneCount = base.filter((t) => t.status === 'done').length

  const quickAdd = () => {
    if (!title.trim()) return
    createTask({ projectId: project.id, categoryId: 'c01', title: title.trim(), ops: true, startDate: null, dueDate: null, opsRoutine: view === 'routine' })
    setTitle('')
    toast('Đã thêm việc')
  }

  let groups
  if (view === 'people') {
    groups = [
      ...members.map((u) => ({ key: u.id, label: u.name, user: u, list: rows.filter((t) => t.assigneeIds.includes(u.id)) })),
      { key: 'none', label: 'Chưa giao', list: rows.filter((t) => !t.assigneeIds.some((id) => members.some((u) => u.id === id))) },
    ].filter((g) => g.list.length)
  } else if (view === 'routine') {
    groups = rows.length ? [{ key: 'r', label: 'Việc lặp lại của chương trình', list: rows }] : []
  } else {
    const by = {}
    rows.forEach((t) => { (by[t.dueDate ? t.dueDate.slice(0, 7) : '9999'] ||= []).push(t) })
    groups = Object.keys(by).sort().map((k) => ({ key: k, label: monthLabel(by[k][0].dueDate), list: by[k] }))
  }

  return (
    <div className="ops">
      <div className="row between wrap" style={{ gap: 10 }}>
        <h2 className="ops-h"><L.ClipboardList size={20} />Quản trị vận hành chung</h2>
        {canManage && (
          <div className="row" style={{ gap: 8 }}>
            <button className="btn sm" onClick={() => setPicking(true)}><L.ListPlus size={14} />Chọn việc có sẵn</button>
            <button className="btn sm primary" onClick={() => setForm({})}><L.Plus size={14} />Thêm việc</button>
          </div>
        )}
      </div>

      <div className="ops-stats">
        {FILTERS.map((x) => {
          const n = all.filter(x.test).length
          const Ic = L[x.icon]
          return (
            <button key={x.id} type="button" className={cx('card', 'ops-stat', x.id, filter === x.id && 'on', n > 0 && 'has')} onClick={() => setFilter(filter === x.id ? null : x.id)}>
              <Ic size={18} />
              <b>{n}</b>
              <span>{x.label}</span>
            </button>
          )
        })}
      </div>

      <div className="row between wrap" style={{ gap: 10 }}>
        <div className="seg">
          {VIEWS.map((v) => {
            const Ic = L[v.icon]
            return <button key={v.id} type="button" className={view === v.id ? 'on' : ''} onClick={() => setView(v.id)}><Ic size={14} />{v.label}</button>
          })}
        </div>
        {!filter && doneCount > 0 && (
          <label className="row small muted" style={{ gap: 6, cursor: 'pointer' }}><input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} />Hiện việc đã xong ({doneCount})</label>
        )}
      </div>

      {canManage && !filter && (
        <div className="card ops-quick">
          <L.Plus size={16} />
          <input value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && quickAdd()} placeholder={view === 'routine' ? 'Ghi nhanh một việc định kỳ…' : 'Ghi nhanh một việc mới…'} />
          <button className="btn sm primary" disabled={!title.trim()} onClick={quickAdd}>Thêm</button>
        </div>
      )}

      {groups.length > 0 && (
        <div className="card ops-list">
          {groups.map((g) => (
            <div key={g.key} className="tl-sec">
              <div className="tl-group">
                {g.user ? <Avatar user={g.user} size={20} /> : <L.CalendarRange size={16} />}
                <b>{g.label}</b><span className="tl-count">{g.list.length} việc</span>
              </div>
              {g.list.map((t) => <OpsRow key={t.id} project={project} t={t} canManage={canManage} onEdit={() => setForm(t)} />)}
            </div>
          ))}
        </div>
      )}
      {!groups.length && <div className="card ops-empty"><L.Inbox size={30} /><span>{filter ? 'Không có việc nào theo bộ lọc này.' : 'Chưa có việc nào.'}</span></div>}

      {form && <OpsForm project={project} task={form.id ? form : null} routine={view === 'routine'} onClose={() => setForm(null)} />}
      {picking && <OpsPicker project={project} onClose={() => setPicking(false)} />}
    </div>
  )
}

function OpsRow({ project, t, canManage, onEdit }) {
  const { state } = useStore()
  const { openTask, go } = useUI()
  const cycle = useCycle()
  const who = (t.assigneeIds || []).map((i) => state.users.find((u) => u.id === i)).filter(Boolean)
  const mod = moduleOf(project, t)
  return (
    <div className={cx('ops-row', t.status === 'done' && 'done', isOverdue(t) && 'late')} onClick={() => openTask(t.id)}>
      <StatusCircle status={t.status} size={18} onClick={(e) => cycle(t, e)} />
      <div className="ops-title tl-info">
        <b>{taskTitle(t)}</b>
        <button type="button" className="ops-mod" disabled={!mod} title={mod ? `Mở mục ${mod.name}` : ''} onClick={(e) => { e.stopPropagation(); go(`/projects/${project.id}/work/${mod.id}`) }}>
          <span className="ws-no">{catNo(project, t)}</span><span className="ellipsis">{mod?.name || 'Chưa gắn mục'}</span>
        </button>
        {t.directive && <small className="ops-directive"><L.MessageSquareQuote size={12} />{t.directive}</small>}
        {t.result && <small className="ops-result"><L.CornerDownRight size={12} />{t.result}</small>}
      </div>
      <span className="ops-who">{who.length ? <AvatarStack users={who} size={22} max={3} /> : <span className="small faint">Chưa giao</span>}</span>
      <span className="ops-due"><Deadline task={t} icon={false} /></span>
      <PriorityIcon priority={t.priority} />
      {canManage ? <button type="button" className="iconbtn" title="Sửa" onClick={(e) => { e.stopPropagation(); onEdit() }}><L.Pencil size={14} /></button> : <span />}
    </div>
  )
}

function OpsForm({ project, task, routine, onClose }) {
  const { me, createTask, updateTask } = useStore()
  const toast = useToast()
  const members = useMembers(project)
  const isMgr = isProjectManager(project, me)
  const init = {
    title: task?.title || '', categoryId: task?.categoryId || 'c01', assigneeIds: task?.assigneeIds || [], dueDate: task?.dueDate || '',
    priority: task?.priority || 'medium', opsRoutine: task ? !!isOpsRoutine(task) : routine, directive: task?.directive || '',
  }
  const [f, setF] = useState(init)
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }))
  const unchanged = !!task && sameData(f, init)
  const save = () => {
    if (!f.title.trim()) return
    const data = { ...f, title: f.title.trim(), dueDate: f.dueDate || null, directive: f.directive.trim(), ops: true }
    if (task) updateTask(task.id, data, { logText: `cập nhật việc vận hành “${data.title}”` })
    else createTask({ ...data, projectId: project.id, startDate: null })
    toast(task ? 'Đã lưu thay đổi' : 'Đã thêm việc')
    onClose()
  }
  const remove = () => {
    updateTask(task.id, { ops: false }, { logText: `bỏ “${task.title}” khỏi mục Quản trị vận hành` })
    toast('Đã bỏ khỏi mục 11 (công việc vẫn còn)')
    onClose()
  }

  return (
    <Modal title={task ? 'Sửa việc vận hành' : 'Thêm việc vận hành'} onClose={onClose} width={620}
      footer={<>
        {task && <button className="btn ghost" style={{ marginRight: 'auto' }} onClick={remove}><L.ListX size={15} />Bỏ khỏi mục 11</button>}
        <button className="btn ghost" onClick={onClose}>Hủy</button>
        <button className="btn primary" disabled={!f.title.trim() || unchanged} title={unchanged ? 'Chưa có thay đổi nào để lưu' : ''} onClick={save}><L.Check size={15} />Lưu</button>
      </>}>
      <div className="field"><label>Nội dung công việc *</label><input className="input" autoFocus value={f.title} onChange={(e) => set('title', e.target.value)} /></div>
      <div className="grid2">
        <div className="field"><label>Liên quan mục</label>
          <select className="select" value={f.categoryId} onChange={(e) => set('categoryId', e.target.value)}>
            {project.categories.map((c) => <option key={c.id} value={c.id}>{c.no}. {c.name}</option>)}
          </select>
        </div>
        <div className="field"><label>Hạn hoàn thành</label><input className="input" type="date" value={f.dueDate} onChange={(e) => set('dueDate', e.target.value)} /></div>
      </div>
      <div className="field"><label>Người phụ trách</label>
        <div className="picker">
          {members.map((u) => (
            <button type="button" key={u.id} className={f.assigneeIds.includes(u.id) ? 'on' : ''} onClick={() => set('assigneeIds', f.assigneeIds.includes(u.id) ? f.assigneeIds.filter((x) => x !== u.id) : [...f.assigneeIds, u.id])}>
              <Avatar user={u} size={24} />{u.name}
            </button>
          ))}
        </div>
      </div>
      <div className="field"><label>Mức ưu tiên</label>
        <div className="seg">{PRIORITIES.map((p) => <button type="button" key={p.id} className={f.priority === p.id ? 'on' : ''} style={f.priority === p.id ? { color: p.color } : null} onClick={() => set('priority', p.id)}>{p.label}</button>)}</div>
      </div>
      <label className="row" style={{ gap: 8, cursor: 'pointer', marginBottom: 12 }}><input type="checkbox" checked={f.opsRoutine} onChange={(e) => set('opsRoutine', e.target.checked)} />Việc định kỳ (lặp lại theo tháng / học kỳ / năm)</label>
      <div className="field"><label>Chỉ đạo của thầy{!isMgr && ' (chỉ quản lý được ghi)'}</label><textarea className="textarea" rows={3} disabled={!isMgr} value={f.directive} onChange={(e) => set('directive', e.target.value)} /></div>
    </Modal>
  )
}

function OpsPicker({ project, onClose }) {
  const { state, updateTask } = useStore()
  const toast = useToast()
  const [q, setQ] = useState('')
  const [sel, setSel] = useState([])
  const list = state.tasks
    .filter((t) => t.projectId === project.id && !t.isStream && !isOpsTask(t) && t.status !== 'done' && normalize(t.title).includes(normalize(q.trim())))
    .sort(byUrgency)
  const add = () => {
    sel.forEach((id) => updateTask(id, { ops: true }, { logText: 'đưa vào mục Quản trị vận hành' }))
    toast(`Đã thêm ${sel.length} việc vào mục 11`)
    onClose()
  }
  return (
    <Modal title="Chọn việc có sẵn" onClose={onClose} width={640}
      footer={<><button className="btn ghost" onClick={onClose}>Hủy</button><button className="btn primary" disabled={!sel.length} onClick={add}>Thêm vào mục 11{sel.length ? ` (${sel.length})` : ''}</button></>}>
      <input className="input" autoFocus placeholder="Tìm theo tên công việc…" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="ops-pick">
        {list.map((t) => (
          <label key={t.id}>
            <input type="checkbox" checked={sel.includes(t.id)} onChange={() => setSel(sel.includes(t.id) ? sel.filter((x) => x !== t.id) : [...sel, t.id])} />
            <span className="ws-no">{catNo(project, t)}</span>
            <span className="grow">{taskTitle(t)}</span>
            <Deadline task={t} icon={false} />
          </label>
        ))}
        {!list.length && <div className="small faint" style={{ padding: 12 }}>Không còn công việc phù hợp.</div>}
      </div>
    </Modal>
  )
}

/* Phần thêm trong ngăn chi tiết công việc: chỉ đạo, cập nhật kết quả, file đính kèm */
export function OpsTaskFields({ task, project, canWrite }) {
  const { me, updateTask } = useStore()
  const toast = useToast()
  const isMgr = isProjectManager(project, me)
  const [directive, setDirective] = useState(null)
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(false)
  const files = task.files || []

  const box = (label, key, draft, setDraft, editable, hint) => (
    <>
      <div className="section-title" style={{ marginTop: 18 }}>{label}</div>
      {draft === null ? (
        <div className={cx('desc', !task[key] && 'faint')} onClick={() => editable && setDraft(task[key] || '')}>{task[key] || (editable ? hint : 'Chưa có')}</div>
      ) : (
        <div>
          <textarea className="textarea" autoFocus rows={3} value={draft} onChange={(e) => setDraft(e.target.value)} />
          <div className="row" style={{ marginTop: 8, gap: 8 }}>
            <button className="btn sm primary" disabled={draft === (task[key] || '')} onClick={() => { updateTask(task.id, { [key]: draft.trim() }, { logText: `ghi ${label.toLowerCase()} cho “${task.title}”` }); setDraft(null) }}>Lưu</button>
            <button className="btn sm ghost" onClick={() => setDraft(null)}>Hủy</button>
          </div>
        </div>
      )}
    </>
  )

  const upload = async (list) => {
    setBusy(true)
    try {
      const added = []
      for (const file of list) added.push(await uploadFile(project.id, file))
      updateTask(task.id, { files: [...files, ...added] }, { logText: `đính kèm file vào “${task.title}”` })
    } catch (e) { toast(e.message) }
    setBusy(false)
  }

  return (
    <>
      {box('Chỉ đạo của thầy', 'directive', directive, setDirective, isMgr, 'Bấm để ghi chỉ đạo…')}
      {box('Cập nhật kết quả', 'result', result, setResult, canWrite, 'Bấm để ghi kết quả đã làm…')}
      <div className="section-title" style={{ marginTop: 18 }}>File đính kèm</div>
      {files.map((x, i) => (
        <div key={i} className="ops-file">
          <L.Paperclip size={14} />
          <button type="button" className="grow ellipsis" title={x.name} onClick={() => openFile(x).catch((e) => toast(e.message))}>{x.name}</button>
          <span className="faint small">{x.size ? fmtSize(x.size) : ''}</span>
          {canWrite && <button type="button" className="iconbtn" title="Gỡ file" onClick={() => { if (confirm(`Gỡ file “${x.name}”?`)) { removeFile(x).catch(() => {}); updateTask(task.id, { files: files.filter((_, j) => j !== i) }, { logText: `gỡ file khỏi “${task.title}”` }) } }}><L.X size={14} /></button>}
        </div>
      ))}
      {canWrite ? (
        <label className="btn sm" style={{ alignSelf: 'flex-start', marginTop: 4 }}>
          <L.Upload size={14} />{busy ? 'Đang tải…' : 'Thêm file'}
          <input type="file" multiple hidden disabled={busy} onChange={(e) => { upload([...e.target.files]); e.target.value = '' }} />
        </label>
      ) : !files.length && <div className="small faint">Chưa có file</div>}
    </>
  )
}
