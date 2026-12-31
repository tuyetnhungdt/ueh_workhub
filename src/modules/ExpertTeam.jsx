// Nhóm chuyên gia của dự án: nằm trong tab Tiến độ, không phải một mục riêng trên Bàn làm việc.
import { useState } from 'react'
import * as L from 'lucide-react'
import { useStore } from '../data/store.jsx'
import { canAccessModule, isProjectManager } from '../data/rbac.js'
import { useToast, Avatar } from '../components/ui.jsx'
import { personName } from '../lib/utils.js'
import { MODULE } from './schema.js'
import { ItemForm, newItem } from './Workspace.jsx'

const isAsst = (r) => /Trợ lý/.test(r.role || '')
const bare = (n) => (n || '?').replace(/^(PGS\.TS\.|TS\.|ThS\.|GS\.)\s*/, '')

export default function ExpertTeam({ project }) {
  const { state, me, saveItem, deleteItems } = useStore()
  const toast = useToast()
  const [edit, setEdit] = useState(null)
  const m = MODULE.gl_experts
  const allItems = state.items.filter((x) => x.projectId === project.id)
  const all = allItems.filter((x) => x.module === m.id)
  // chỉ hiện ở dự án có nhóm chuyên gia; người không có quyền xem mục này thì không thấy
  const enabled = all.length > 0 || (project.modulesConfig || []).some((c) => c.moduleKey === m.id && c.isEnabled !== false)
  if (!enabled || !canAccessModule(me, m.id, project)) return null
  const rows = [...all.filter((r) => !isAsst(r)), ...all.filter(isAsst)]
  const extra = (r) => [r.topicAssigned, r.note].filter(Boolean).join(' · ')
  const hasExtra = rows.some(extra)
  const contact = (r) => [r.email, r.phone].filter(Boolean).join(' · ')
  const hasContact = rows.some(contact)

  return (
    <div className="card">
      <div className="card-head">
        <h3>Nhóm chuyên gia <span className="small faint" style={{ fontWeight: 400, marginLeft: 6 }}>{rows.length} người</span></h3>
        <button type="button" className="btn sm" onClick={() => setEdit(newItem(m))}><L.Plus size={14} />Thêm chuyên gia</button>
      </div>
      {rows.length > 0 && (
        <div className="tbl-wrap" style={{ padding: '6px 6px 8px' }}>
          <table className="tbl">
            <thead><tr><th>Họ và tên</th><th>Vai trò trong dự án</th>{hasExtra && <th>Chức danh, phần phụ trách</th>}{hasContact && <th>Liên hệ</th>}</tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="click" onClick={() => setEdit(r)} title="Bấm để xem hồ sơ">
                  <td><div className="row"><Avatar user={{ name: bare(r.fullName), color: '#03616a' }} size={30} /><div style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{personName(r)}</div></div></td>
                  <td>{r.role}</td>
                  {hasExtra && <td className="muted">{extra(r)}</td>}
                  {hasContact && <td className="muted">{contact(r)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {edit && (
        <ItemForm project={project} m={m} item={edit} users={state.users} isMgr={isProjectManager(project, me)} allItems={allItems}
          onClose={() => setEdit(null)}
          onSave={(d) => { saveItem(project.id, m.id, d, `${m.item} “${d.fullName || ''}”`); toast('Đã lưu'); setEdit(null) }}
          onDelete={() => { deleteItems(project.id, [edit.id], `xóa ${m.item} “${edit.fullName || ''}”`); setEdit(null) }} />
      )}
    </div>
  )
}
