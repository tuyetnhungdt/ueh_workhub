// Mục 11 "Quản trị vận hành": việc chung của chương trình – dùng chung bảng công việc (tasks), không lưu riêng.
export const isRennesProject = (p) => p?.id === 'p1' || p?.id === 'p_rennes'

// Danh sách đưa sẵn vào mục 11 (đã duyệt 11/12/2026). Nhận theo mã nên dữ liệu đang có trên web không phải nhập lại;
// khi ai đó bấm thêm / bỏ khỏi mục 11 thì trường `ops` của công việc được ưu tiên.
const PLANNED = ['s02r1', 's08r1', 's10r1', 's14r1', 's25r1', 's25r2', 's25r3', 's27r2', 's37r1'] // mốc 01–02/2027
const HANDOVER = ['OP-014', 'OP-017', 'OP-018', 'OP-026', 'ADM-001', 'ADM-006'] // gói bàn giao, chưa có hạn
const ROUTINE = ['OP-017', 'OP-018', 'OP-026'] // họp điều phối, rà soát sau học kỳ, báo cáo học kỳ

export const isOpsTask = (t) =>
  !t.isStream && (t.ops ?? (HANDOVER.includes(t.externalRef) || PLANNED.includes(String(t.id).replace(/^p_rennes_/, ''))))
export const isOpsRoutine = (t) => t.opsRoutine ?? ROUTINE.includes(t.externalRef)
