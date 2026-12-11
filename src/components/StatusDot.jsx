// Vòng tròn trạng thái đặt trong ô chọn của biểu mẫu (cùng kiểu với vòng trên card công việc):
// rỗng = chưa bắt đầu, đầy một phần = đang làm, ✓ = xong, ✕ đỏ = hủy/hết hiệu lực, nét đứt = chưa ghi.
import * as L from 'lucide-react'
import { StatusCircle } from './ui.jsx'
import { STATUS_TONE } from '../modules/schema.js'

export const isStatusKey = (k) => /status$|confirmed$|^(acceptance|gradesSent|visa)$/i.test(k)

const STOP = ['Hủy', 'Từ chối', 'Hết hiệu lực', 'Thôi học']
const OPEN = ['Yêu cầu chấm lại', 'Dời lịch', 'Cần đôn đốc', 'Chưa đạt', 'Nợ một phần', 'Bảo lưu', 'Đang học']

function levelOf(v, options) {
  if (STOP.includes(v)) return 'stop'
  if (OPEN.includes(v)) return 'doing'
  if (/^(Không|Miễn)/.test(v)) return 'done' // không phải làm gì thêm
  if (/^(Chưa|Dự thảo|Dự kiến|Đề nghị|Mới|Bản thảo)/.test(v)) return 'todo'
  // “Đã xác nhận” của buổi học/kỳ thi mới là bước giữa, còn phải dạy/thi
  if (v === 'Đã xác nhận' && options.some((o) => o === 'Đã dạy' || o === 'Đã thi')) return 'review'
  if (STATUS_TONE[v] === 'ok') return 'done'
  const steps = options.filter((o) => !STOP.includes(o))
  return steps.indexOf(v) / Math.max(1, steps.length - 1) >= 0.6 ? 'review' : 'doing'
}

function Dot({ value, options }) {
  if (!value) return <svg width="18" height="18" viewBox="0 0 18 18"><circle cx="9" cy="9" r="7.5" fill="none" stroke="#9fb0b2" strokeWidth="1.6" strokeDasharray="3 2.5" /></svg>
  const level = levelOf(value, options)
  if (level === 'stop') return <L.XCircle size={18} color="#c62828" />
  return <StatusCircle status={level} size={18} title={value} />
}

/* Bọc quanh <select>: nếu là trường trạng thái thì thêm vòng tròn ở đầu ô */
export function withStatusDot(fd, value, select) {
  if (!isStatusKey(fd.k)) return select
  const options = (fd.options || []).map((o) => o.value ?? o)
  return (
    <div className="sf-status">
      <span className="sf-status-dot" aria-hidden="true"><Dot value={value} options={options} /></span>
      {select}
    </div>
  )
}
