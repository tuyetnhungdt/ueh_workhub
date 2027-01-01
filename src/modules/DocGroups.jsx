import { useState } from 'react'
import * as L from 'lucide-react'
import { cx, fmtDate } from '../lib/utils.js'
import { isRennesProject } from './ops.js'

/* Văn bản & hồ sơ: gom theo việc, mỗi nhóm một dòng, bấm mới mở danh sách.
   Nhóm suy từ loại và tên văn bản; văn bản khớp nhóm nào trước thì vào nhóm đó; `at` là thứ tự hiển thị. */
const RENNES = [
  { at: 1, title: 'Thỏa thuận hợp tác UEH – Rennes', Icon: L.Handshake, match: (t, r) => /^(MOA|Phụ lục hợp tác)$/.test(r.docType || '') || /hợp tác/i.test(t) },
  { at: 5, title: 'Tài chính & học phí', Icon: L.Wallet, match: (t) => /tài chính khóa|học phí|thu – chi|chuyển tiền|RIB /i.test(t) },
  { at: 4, title: 'Giảng viên & giảng dạy', Icon: L.Presentation, match: (t) => /giảng viên|thỉnh giảng|lịch giảng|giảng dạy/i.test(t) },
  { at: 3, title: 'Pháp lý & kiểm định', Icon: L.Scale, match: (t, r) => r.docType === 'Quyết định' || /pháp lý|kiểm định|công nhận|được phép đào tạo/i.test(t) },
  { at: 2, title: 'Đề án & chương trình đào tạo', Icon: L.BookOpen, match: (t) => /đề án|đào tạo|đề cương|syllabus|văn bằng|học phần|tính điểm/i.test(t) },
  { at: 6, title: 'Hồ sơ trình, tuyển sinh & sinh viên', Icon: L.Users, match: (t) => /hồ sơ|tờ trình|đơn đề nghị|ban điều hành|sinh viên|thư ngỏ/i.test(t) },
]
const COMMENT = /^Công văn góp ý\s*[–-]\s*/i
const CONSULTING = [
  { at: 8, title: 'Tham khảo từ tỉnh, thành khác', Icon: L.Library, match: (t) => /\(tham khảo\)/i.test(t) },
  { at: 3, title: 'Công văn góp ý của các cơ quan', Icon: L.MessageSquare, match: (t) => COMMENT.test(t), name: (t) => t.replace(COMMENT, '') },
  { at: 1, title: 'Đề nghị tư vấn, báo giá & hợp đồng', Icon: L.Handshake, match: (t) => /đề nghị tư vấn|mời UEH|báo giá|kinh phí|đơn vị tư vấn|nhà thầu|hợp đồng|thỏa thuận|phúc đáp CV/i.test(t) },
  { at: 2, title: 'Xây dựng, hội thảo & bàn giao Đề án', Icon: L.FileCheck, match: (t) => /đề án|điều lệ|góp ý|hội thảo|góp vốn|nghiệm thu|bàn giao/i.test(t) },
]
const OTHER = { at: 9, title: 'Văn bản khác', Icon: L.FileText, match: () => true }

function DocRow({ r, name, cols, onOpen }) {
  const signers = r.signers || []
  const open = (r.docComments || []).filter((c) => !c.resolved).length
  const note = [r.status, signers.length > 0 && `ký ${signers.filter((x) => x.done).length}/${signers.length}`, open > 0 && `${open} góp ý`].filter(Boolean).join(' · ')
  return (
    <button type="button" className="dg-row" onClick={() => onOpen(r)} title="Bấm để xem chi tiết và file">
      <span className="dg-name">{name}</span>
      {cols.number && <span className="dg-no">{r.number}</span>}
      {cols.date && <span className="dg-date">{r.date && fmtDate(r.date)}</span>}
      {cols.note && <span className={cx('dg-note', r.todo && 'todo')}>{note}</span>}
    </button>
  )
}

export default function DocGroups({ rows, project, filtered, isPending, onOpen }) {
  const [toggled, setToggled] = useState({})
  const left = rows.map((r) => ({ r, t: r.title || 'Văn bản chưa đặt tên', todo: isPending(r) }))
  const groups = [...(isRennesProject(project) ? RENNES : CONSULTING), OTHER].map((g) => {
    const list = left.filter((x) => g.match(x.t, x.r))
    list.forEach((x) => left.splice(left.indexOf(x), 1))
    list.sort((a, b) => b.todo - a.todo || (b.r.date || '').localeCompare(a.r.date || ''))
    return { ...g, list }
  }).filter((g) => g.list.length).sort((a, b) => a.at - b.at)
  return (
    <div className="card dg-groups">
      {groups.map((g) => {
        // đang tìm / lọc, hoặc chỉ có một nhóm → mở sẵn
        const key = `${filtered}|${g.title}`
        const open = toggled[key] ?? (filtered || groups.length === 1)
        const todo = g.list.filter((x) => x.todo).length
        const has = (f) => g.list.some((x) => f(x.r))
        const cols = { number: has((r) => r.number), date: has((r) => r.date), note: has((r) => r.status || r.signers?.length || r.docComments?.some((c) => !c.resolved)) }
        return (
          <section key={g.title} className={cx('dg-group', open && 'on')}>
            <button type="button" className="dg-group-head" aria-expanded={open} onClick={() => setToggled({ ...toggled, [key]: !open })}>
              <g.Icon size={17} />
              <span className="grow">{g.title}</span>
              {todo > 0 && <span className="dg-note todo">{todo} cần xử lý</span>}
              <span className="dg-count">{g.list.length} văn bản</span>
              <L.ChevronDown size={16} className="dg-arrow" />
            </button>
            {open && (
              <div className="dg-list">
                {g.list.map(({ r, t, todo: td }) => <DocRow key={r.id} r={{ ...r, todo: td }} name={g.name ? g.name(t) : t} cols={cols} onOpen={() => onOpen(r)} />)}
              </div>
            )}
          </section>
        )
      })}
    </div>
  )
}
