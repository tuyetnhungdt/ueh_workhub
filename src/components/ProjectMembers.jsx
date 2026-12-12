import { useState } from 'react'
import * as L from 'lucide-react'
import { useStore } from '../data/store.jsx'
import { getRoleConfig, getDefaultRolePermissions, USER_STATUS } from '../data/rbac.js'
import { useToast, Avatar } from './ui.jsx'
import { JoinCodeCard } from './JoinProject.jsx'

/* Thành viên dự án: thêm, đổi vai trò, xóa. Nằm trong Cài đặt dự án (một nơi duy nhất).
   Số việc của từng người xem ở tab Tiến độ → "Thành viên & khối lượng công việc". */
export default function ProjectMembers({ p, isMgr, onOpenPermissions }) {
  const { state, me, setMember, removeMember } = useStore()
  const toast = useToast()
  const [add, setAdd] = useState('')
  const outside = state.users.filter((u) => !p.members.some((m) => m.userId === u.id) && u.status !== USER_STATUS.PENDING && u.status !== USER_STATUS.REJECTED)
  const projPerms = p.rolePermissions || getDefaultRolePermissions(p)
  return (
    <div className="stack" style={{ gap: 12 }}>
      {isMgr && <JoinCodeCard project={p} />}
      {isMgr && outside.length > 0 && (
        <div className="row wrap" style={{ gap: 8 }}>
          <select className="select" style={{ maxWidth: 320 }} value={add} onChange={(e) => setAdd(e.target.value)}>
            <option value="">Chọn nhân sự để thêm vào dự án…</option>
            {outside.map((u) => <option key={u.id} value={u.id}>{u.name} — {u.title}</option>)}
          </select>
          <button type="button" className="btn primary" disabled={!add} onClick={() => { setMember(p.id, add, 'member'); setAdd(''); toast('Đã thêm thành viên vào dự án.') }}><L.UserPlus size={16} />Thêm</button>
        </div>
      )}
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th>Thành viên</th><th>Vai trò trong dự án</th>{isMgr && <th />}</tr></thead>
          <tbody>
            {p.members.map((m) => {
              const u = state.users.find((x) => x.id === m.userId)
              if (!u) return null
              const roleCfg = getRoleConfig(m.role || u.role, p)
              return (
                <tr key={u.id}>
                  <td>
                    <div className="row" style={{ gap: 10, alignItems: 'center' }}>
                      <Avatar user={u} size={32} />
                      <div><b>{u.name}</b>{u.id === me.id && <span className="faint"> (bạn)</span>}<div className="faint small">{u.email}</div></div>
                    </div>
                  </td>
                  <td>
                    {isMgr && u.id !== me.id ? (
                      <select className="select sm" style={{ minWidth: 170 }} value={m.role || 'member'} onChange={(e) => setMember(p.id, u.id, e.target.value)}>
                        {Object.entries(projPerms).filter(([k]) => k !== 'lecturer').map(([k, v]) => <option key={k} value={k}>{v.name || getRoleConfig(k, p).viName}</option>)}
                      </select>
                    ) : (
                      <span className="badge" style={{ background: roleCfg.bg, color: roleCfg.color }}>{roleCfg.viName || roleCfg.name || m.role}</span>
                    )}
                  </td>
                  {isMgr && <td style={{ textAlign: 'right' }}>{u.id !== me.id && <button type="button" className="btn sm danger" title="Xóa khỏi dự án" aria-label="Xóa khỏi dự án" onClick={() => confirm(`Xóa ${u.name} khỏi dự án?`) && removeMember(p.id, u.id)}><L.Trash2 size={14} /></button>}</td>}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {isMgr && onOpenPermissions && <button type="button" className="linkbtn" style={{ alignSelf: 'flex-start' }} onClick={onOpenPermissions}>Vai trò nào xem được đề mục nào → Phân quyền đề mục</button>}
    </div>
  )
}
