// Đưa một tin Zalo vào công việc: ghi chú + đổi trạng thái việc có sẵn, hoặc tạo việc mới. Người duyệt bấm mới lưu.
import { useState } from 'react'
import * as L from 'lucide-react'
import { useStore, canAssign } from '../data/store.jsx'
import { usePerms } from '../components/TaskViews.jsx'
import { useUI } from '../App.jsx'
import { useToast } from '../components/ui.jsx'
import { STATUS, normalize, taskTitle, fmtDate } from '../lib/utils.js'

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
  const [taskId, setTaskId] = useState('')
  const [status, setStatus] = useState('')
  const [title, setTitle] = useState(item.subject)
  const [categoryId, setCategoryId] = useState('')
  const [assignee, setAssignee] = useState('')

  const linked = item.taskId && state.tasks.find((t) => t.id === item.taskId)
  const picked = state.tasks.find((t) => t.id === taskId)
  const allowed = picked ? perms.allowedStatuses(picked).filter((s) => s !== picked.status) : []
  const note = `Từ Zalo (${item.fromName || 'chưa rõ người gửi'}, ${item.receivedAt ? fmtDate(item.receivedAt.slice(0, 10)) : 'chưa rõ ngày'}): ${item.body}`
  const members = state.users.filter((u) => (project.members || []).some((m) => m.userId === u.id))

  const update = () => {
    addComment(picked.id, note) // bình luận trước, đổi trạng thái sau để không ghi đè
    if (status) updateTask(picked.id, { status })
    onDone(picked.id, `đưa vào công việc “${taskTitle(picked)}”${status ? ' → ' + STATUS[status].label : ''}`)
    toast('Đã cập nhật công việc')
    setTaskId(''); setStatus('')
  }
  const create = () => {
    const id = createTask({ projectId: project.id, categoryId, title: title.trim(), description: note, assigneeIds: assignee ? [assignee] : [] })
    onDone(id, `tạo công việc “${title.trim()}”`)
    toast('Đã tạo công việc')
  }
  const option = (x) => <option key={x.t.id} value={x.t.id}>{taskTitle(x.t)} · {STATUS[x.t.status]?.label}</option>

  return (
    <div className="card card-pad" style={{ marginTop: 14 }}>
      <div className="section-title" style={{ marginTop: 0 }}>Đưa vào công việc</div>
      {linked && <button type="button" className="btn sm" style={{ marginBottom: 10 }} onClick={() => openTask(linked.id)}><L.Link2 size={13} />Đã đưa vào: {taskTitle(linked)}</button>}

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
          <select className="select sm" style={{ flex: '1 1 200px', minWidth: 0 }} value={categoryId} onChange={(e) => setCategoryId(e.target.value)} aria-label="Hạng mục">
            <option value="">— Chọn hạng mục —</option>
            {(project.categories || []).map((c) => <option key={c.id} value={c.id}>{c.no}. {c.name}</option>)}
          </select>
          <select className="select sm" value={assignee} onChange={(e) => setAssignee(e.target.value)} aria-label="Người phụ trách">
            <option value="">— Chưa giao —</option>
            {members.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
          <button type="button" className="btn sm" disabled={!title.trim() || !categoryId} onClick={create}><L.Plus size={14} />Tạo việc</button>
        </div>
      </>}
    </div>
  )
}
