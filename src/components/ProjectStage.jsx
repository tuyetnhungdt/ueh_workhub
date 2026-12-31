import * as L from 'lucide-react'
import { useStore } from '../data/store.jsx'
import { useToast } from './ui.jsx'
import { cx, todayStr } from '../lib/utils.js'

// Trạng thái dự án (trường `stage`), hiện cạnh tab Hoạt động. Chưa chọn thì suy từ ngày bắt đầu; "Đã xong" chỉ có khi người quản lý chọn.
export const PROJECT_STAGES = [
  { id: 'upcoming', label: 'Sắp hoạt động' },
  { id: 'active', label: 'Đang thực hiện' },
  { id: 'done', label: 'Đã xong' },
]
export const projectStage = (p) =>
  PROJECT_STAGES.some((s) => s.id === p?.stage) ? p.stage : p?.startDate && p.startDate > todayStr() ? 'upcoming' : 'active'

export default function ProjectStage({ project, canEdit }) {
  const { updateProject } = useStore()
  const toast = useToast()
  const cur = projectStage(project)
  const at = PROJECT_STAGES.findIndex((s) => s.id === cur)
  const pick = (s) => {
    if (s.id === cur) return
    updateProject(project.id, { stage: s.id }, `chuyển trạng thái dự án sang “${s.label}”`)
    toast(`Dự án chuyển sang “${s.label}”`)
  }
  return (
    <div className="pj-stage" role="group" aria-label={'Trạng thái dự án: ' + PROJECT_STAGES[at].label}>
      {PROJECT_STAGES.map((s, i) => (
        <button
          key={s.id}
          type="button"
          className={cx('pj-stage-step', (i < at || (i === at && cur === 'done')) && 'past', i === at && 'cur')}
          aria-pressed={i === at}
          disabled={!canEdit}
          title={canEdit ? (i === at ? 'Trạng thái hiện tại' : `Chuyển sang “${s.label}”`) : 'Quản lý dự án đổi trạng thái này'}
          onClick={() => pick(s)}
        >
          <span className="pj-stage-dot">{(i < at || (i === at && cur === 'done')) && <L.Check size={9} strokeWidth={3.5} />}</span>
          <span className="pj-stage-label">{s.label}</span>
        </button>
      ))}
    </div>
  )
}
