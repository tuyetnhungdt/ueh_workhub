// Mục 11 "Quản trị vận hành": việc chung của chương trình – dùng chung bảng công việc (tasks), không lưu riêng.
// p1 / p3 là mã trên bản chạy local; p_rennes / p_gialai là mã trên bản thật (Supabase). Luôn dùng hai hàm này, không so mã trực tiếp.
export const isRennesProject = (p) => p?.id === 'p1' || p?.id === 'p_rennes'
export const isGiaLaiProject = (p) => p?.id === 'p3' || p?.id === 'p_gialai' || !!p?.code?.includes('QDTMH')
// Dự án tư vấn (Gia Lai, XSKT Cần Thơ): cùng kiểu Soạn thảo, Lịch, Nhóm chuyên gia, Hộp thư chỉ Zalo.
export const isConsultingProject = (p) => isGiaLaiProject(p) || p?.id === 'p_xskt_cantho'
export const rennesProjectId = (projects = []) => (projects.find(isRennesProject) || projects[0])?.id || null

// Danh sách đưa sẵn vào mục 11 (đã duyệt 11/12/2026). Nhận theo mã nên dữ liệu đang có trên web không phải nhập lại;
// khi ai đó bấm thêm / bỏ khỏi mục 11 thì trường `ops` của công việc được ưu tiên.
const PLANNED = ['s02r1', 's08r1', 's10r1', 's14r1', 's25r1', 's25r2', 's25r3', 's27r2', 's37r1'] // mốc 01–02/2027
const HANDOVER = ['OP-014', 'OP-017', 'OP-018', 'OP-026', 'ADM-001', 'ADM-006'] // gói bàn giao, chưa có hạn
const ROUTINE = ['OP-017', 'OP-018', 'OP-026'] // họp điều phối, rà soát sau học kỳ, báo cáo học kỳ

// Công việc làm ra văn bản nào (mục 01) – để hai nơi cùng hiện một trạng thái
const DOC_OF = { s02r1: 'i_docs_1' }
const bare = (id) => String(id).replace(/^p_rennes_/, '')
export const worksOfDoc = (tasks, doc) =>
  tasks.filter((t) => !t.isStream && t.projectId === doc.projectId && (t.links?.docs ? t.links.docs === doc.id : DOC_OF[bare(t.id)] === bare(doc.id)))

// Việc trùng đã gộp (duyệt 11/12/2026): ẩn việc trùng, dồn thành bước của việc giữ lại.
// Không xóa dữ liệu – bỏ một dòng ở đây là việc đó hiện lại.
const MERGES = [
  { keep: 's27r1', refs: ['ADM-004'], steps: ['Gửi danh sách sinh viên năm 3 cho phía Rennes'] },
  { keep: 's10r1', refs: ['OP-025', 'OP-027'], steps: ['Đối chiếu học phần và lịch giảng do Rennes cung cấp', 'Gửi và lưu xác nhận lịch giảng chính thức'] },
]
export function applyMerges(state) {
  if (!state?.tasks) return state
  const hidden = new Set()
  const steps = new Map()
  for (const m of MERGES) {
    const keep = state.tasks.find((t) => bare(t.id) === m.keep && isRennesProject({ id: t.projectId }))
    if (!keep) continue // chưa có việc giữ lại thì không ẩn gì
    // việc trùng đã có người làm (khác "Chưa bắt đầu") thì vẫn hiện để không mất dấu
    state.tasks.filter((t) => t.projectId === keep.projectId && m.refs.includes(t.externalRef) && t.status === 'todo').forEach((t) => hidden.add(t.id))
    steps.set(keep.id, m.steps.map((text, i) => ({ id: `${keep.id}m${i}`, text, done: false })))
  }
  if (!steps.size) return state
  return {
    ...state,
    tasks: state.tasks.filter((t) => !hidden.has(t.id)).map((t) => {
      const add = steps.get(t.id)?.filter((s) => !(t.checklist || []).some((c) => c.id === s.id))
      return add?.length ? { ...t, checklist: [...(t.checklist || []), ...add] } : t
    }),
  }
}

export const isOpsTask = (t) =>
  !t.isStream && (t.ops ?? (HANDOVER.includes(t.externalRef) || PLANNED.includes(String(t.id).replace(/^p_rennes_/, ''))))
export const isOpsRoutine = (t) => t.opsRoutine ?? ROUTINE.includes(t.externalRef)
