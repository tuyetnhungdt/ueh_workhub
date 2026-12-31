// Đưa một tin Zalo vào công việc: ghi chú + đổi trạng thái việc có sẵn, hoặc tạo việc mới. Người duyệt bấm mới lưu.
import { useState } from 'react'
import * as L from 'lucide-react'
import { useStore, canAssign } from '../data/store.jsx'
import { usePerms } from '../components/TaskViews.jsx'
import { useUI } from '../App.jsx'
import { useToast } from '../components/ui.jsx'
import { getProjectConfiguredModules } from './moduleCatalog.js'
import { canAccessModule } from '../data/rbac.js'
import { isRennesProject, isConsultingProject } from './ops.js'
import { STATUS, normalize, taskTitle, fmtDate, addDays, todayStr } from '../lib/utils.js'

// số từ (≥ 3 ký tự) trong tên việc cũng xuất hiện trong tin → gợi ý việc liên quan
const words = (s) => new Set(normalize(s || '').split(/[^a-z0-9]+/).filter((w) => w.length >= 3))
const score = (msg, title) => [...words(title)].filter((w) => msg.has(w)).length

// onDone(taskId, ghi chú nhật ký): đánh dấu tin đã xử lý
export default function ZaloApply({ project, item, onDone }) {
  const { state, me, createTask, updateTask, addComment } = useStore()
  const { openTask } = useUI()
  const perms = usePerms()
  const toast = useToast()
  const msg = words(`${item.subject} ${item.body}`)
  const tasks = state.tasks.filter((t) => t.projectId === project.id && !t.isStream)
    .map((t) => ({ t, n: score(msg, taskTitle(t)) }))
    .sort((a, b) => b.n - a.n || (a.t.status === 'done') - (b.t.status === 'done') || taskTitle(a.t).localeCompare(taskTitle(b.t), 'vi'))
  const suggested = tasks.filter((x) => x.n >= 2).slice(0, 5)
  const ai = item.ai && !item.taskId ? item.ai : null // gợi ý của bot khi nhận tin
  const aiTask = ai?.action === 'update' && state.tasks.find((t) => t.id === ai.taskId)
  const [taskId, setTaskId] = useState(aiTask ? aiTask.id : '')
  const [status, setStatus] = useState(aiTask && ai.status && ai.status !== aiTask.status ? ai.status : '')
  const [title, setTitle] = useState(item.subject)
  const [categoryId, setCategoryId] = useState(ai?.area || '')
  // 11 mục lớn của dự án, đúng tên và số thứ tự như thanh bên
  const mods = getProjectConfiguredModules(project).filter((m) => canAccessModule(me, m.id, project))
  const seen = new Set()
  const areas = [
    ...mods.filter((m) => !seen.has(m.cat) && seen.add(m.cat)).map((m) => ({ key: m.cat, no: (project.categories || []).find((x) => x.id === m.cat)?.no || '', name: m.name, cat: m.cat })),
    ...(canAccessModule(me, 'report', project) && !isConsultingProject(project) ? [{ key: 'c10', no: '10', name: 'Báo cáo tổng hợp', cat: 'c10' }] : []),
    ...(isRennesProject(project) ? [{ key: 'ops', no: '11', name: 'Quản trị vận hành', cat: 'c01', ops: true }] : []),
  ]
  const [assignee, setAssignee] = useState(ai?.assigneeId || '')
  const [due, setDue] = useState(() => addDays(3)) // có hạn thì việc mới hiện trong bảng của hạng mục

  const area = areas.find((a) => a.key === categoryId)
  const linked = item.taskId && state.tasks.find((t) => t.id === item.taskId)
  const picked = state.tasks.find((t) => t.id === taskId)
  const allowed = picked ? perms.allowedStatuses(picked).filter((s) => s !== picked.status) : []
  const note = `Từ Zalo (${item.fromName || 'chưa rõ người gửi'}, ${item.receivedAt ? fmtDate(item.receivedAt.slice(0, 10)) : 'chưa rõ ngày'}): ${item.body}`
  const members = state.users.filter((u) => (project.members || []).some((m) => m.userId === u.id))

  const [busy, setBusy] = useState(false) // chặn bấm hai lần
  const update = () => {
    if (busy) return
    setBusy(true)
    addComment(picked.id, note) // bình luận trước, đổi trạng thái sau để không ghi đè
    if (status) updateTask(picked.id, { status })
    onDone(picked.id, `đưa vào công việc “${taskTitle(picked)}”${status ? ' → ' + STATUS[status].label : ''}`)
    toast('Đã cập nhật công việc')
    setTaskId(''); setStatus('')
  }
  const create = () => {
    if (busy || linked) return
    setBusy(true)
    const id = createTask({ projectId: project.id, categoryId: area.cat, title: title.trim(), description: note, fromItem: item.id, dueDate: due || null, ...(area?.ops ? { ops: true } : {}), assigneeIds: assignee ? [assignee] : [] })
    onDone(id, `tạo công việc “${title.trim()}”`)
    toast('Đã tạo công việc')
  }
  const option = (x) => <option key={x.t.id} value={x.t.id}>{taskTitle(x.t)} · {STATUS[x.t.status]?.label}</option>

  return (
    <div className="card card-pad" style={{ marginTop: 14 }}>
      <div className="section-title" style={{ marginTop: 0 }}>Đưa vào công việc</div>
      {linked && <>
        <div className="small muted" style={{ marginBottom: 8 }}>Tin này đã được đưa vào một công việc nên không tạo thêm. Mọi cập nhật tiếp theo làm ngay trên công việc đó.</div>
        <button type="button" className="btn sm" onClick={() => openTask(linked.id)}><L.Link2 size={13} />Mở công việc: {taskTitle(linked)}</button>
      </>}
      {!linked && <>

      {ai && (
        <div className="callout info" style={{ marginBottom: 10 }}>
          <L.Sparkles size={16} style={{ flexShrink: 0 }} />
          <div className="small"><b>Bot gợi ý: {aiTask ? `cập nhật việc “${taskTitle(aiTask)}”` : 'tạo việc mới'}.</b> {ai.reason}{ai.reason && !/[.!?]$/.test(ai.reason) ? "." : ""} <span className="faint">Đã điền sẵn bên dưới, bạn xem lại rồi bấm {aiTask ? '“Cập nhật”' : '“Tạo việc”'}.</span></div>
        </div>
      )}
      <div className="small muted" style={{ marginBottom: 4 }}>Cập nhật việc đã có (tin được ghi vào bình luận)</div>
      <div className="row wrap" style={{ gap: 8 }}>
        <select className="select sm" style={{ flex: '1 1 260px', minWidth: 0 }} value={taskId} onChange={(e) => { setTaskId(e.target.value); setStatus('') }} aria-label="Chọn công việc">
          <option value="">— Chọn công việc —</option>
          {suggested.length > 0 && <optgroup label="Gợi ý theo nội dung tin">{suggested.map(option)}</optgroup>}
          <optgroup label="Tất cả công việc">{tasks.filter((x) => !suggested.includes(x)).map(option)}</optgroup>
        </select>
        <select className="select sm" value={status} disabled={!allowed.length} onChange={(e) => setStatus(e.target.value)} aria-label="Trạng thái mới">
          <option value="">Giữ nguyên trạng thái</option>
          {allowed.map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}
        </select>
        <button type="button" className="btn sm primary" disabled={!picked} onClick={update}><L.Check size={14} />Cập nhật</button>
      </div>

      {canAssign(project, me) && <>
        <div className="small muted" style={{ margin: '12px 0 4px' }}>Hoặc tạo việc mới</div>
        <input className="input sm" style={{ width: '100%', marginBottom: 8 }} value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Tên công việc mới" />
        <div className="row wrap" style={{ gap: 8 }}>
          <select className="select sm" style={{ flex: '1 1 200px', minWidth: 0 }} value={categoryId} onChange={(e) => { setCategoryId(e.target.value); const o = (project.categories || []).find((x) => x.id === areas.find((a) => a.key === e.target.value)?.cat)?.ownerId; if (o && members.some((u) => u.id === o)) setAssignee(o) }} aria-label="Hạng mục">
            <option value="">— Chọn hạng mục —</option>
            {areas.map((a) => <option key={a.key} value={a.key}>{a.no}. {a.name}</option>)}
          </select>
          <select className="select sm" value={assignee} onChange={(e) => setAssignee(e.target.value)} aria-label="Người phụ trách">
            <option value="">— Chưa giao —</option>
            {members.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
          <input className="input sm" type="date" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Hạn xử lý" title="Hạn xử lý" style={{ width: 150 }} />
          <button type="button" className="btn sm" disabled={!title.trim() || !categoryId} onClick={create}><L.Plus size={14} />Tạo việc</button>
        </div>
      </>}
      </>}
    </div>
  )
}
