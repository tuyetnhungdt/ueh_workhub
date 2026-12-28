// Đọc/ghi bảng records trên Supabase. Tách riêng khỏi React để test được (tests/).

const PAGE = 1000

/* Tải ĐỦ mọi bản ghi: Supabase chỉ trả tối đa một trang (mặc định 1.000 dòng) mỗi lần hỏi và không báo khi bị cắt.
   → lật từng trang theo khóa chính, rồi đối chiếu với tổng số dòng máy chủ đếm được.
   Lệch (có người vừa thêm/xóa lúc đang tải) thì tải lại; vẫn thiếu thì báo lỗi, không hiện dữ liệu thiếu. */
export async function fetchAllRecords(sb, { tries = 3, page = PAGE } = {}) {
  let got = 0, total = 0
  for (let t = 0; t < tries; t++) {
    const rows = new Map()
    total = Infinity
    for (let from = 0; from < total;) {
      const { data, error, count } = await sb.from('records')
        .select('kind,id,data,updated_at', { count: 'exact' })
        .order('kind').order('id').range(from, from + page - 1)
      if (error) throw error
      if (count != null) total = count
      if (!data.length) break
      for (const r of data) rows.set(r.kind + '/' + r.id, r)
      from += data.length // máy chủ có thể trả ít hơn một trang
    }
    got = rows.size
    if (total === Infinity || got >= total) return [...rows.values()]
  }
  throw new Error(`mới tải được ${got}/${total} bản ghi, hãy tải lại trang`)
}

/* Phần mới hơn mốc đã nhận – cũng lật trang tới hết, để một lần nhập hàng loạt (>1.000 dòng) không bị sót */
export async function fetchRecordsSince(sb, since, { page = PAGE } = {}) {
  const out = []
  for (;;) {
    const { data, error } = await sb.from('records').select('kind,id,data,updated_at').gt('updated_at', since)
      .order('updated_at').order('kind').order('id').range(out.length, out.length + page - 1)
    if (error) throw error
    if (!data.length) return out
    out.push(...data)
  }
}

// Máy chủ chỉ hiểu vai trò quản trị là 'admin'; web gọi là 'super_admin' → ghi thống nhất một tên
const forDb = (o) => (o.kind === 'users' && o.data.role === 'super_admin' ? { ...o.data, role: 'admin' } : o.data)

/* Ghi các thao tác 'put'. Ba nhóm vì phân quyền trên máy chủ khác nhau:
   1. projects/users: sửa bằng UPDATE. UPSERT còn bị xét quyền THÊM MỚI nên quản lý dự án (không phải quản trị) sẽ bị chặn.
   2. dữ liệu còn lại: UPSERT cả lô.
   3. thông báo gửi người khác (op.fresh): INSERT thường. UPSERT bị xét quyền ĐỌC, mà mình không được đọc thông báo của
      người khác → máy chủ từ chối cả lô và mất luôn việc vừa giao. Gửi riêng, sau khi dữ liệu chính đã lưu. */
export async function savePuts(sb, puts) {
  const at = new Date().toISOString()
  const row = (o) => ({ kind: o.kind, id: o.data.id, data: forDb(o), updated_at: at })
  const own = puts.filter((o) => ['projects', 'users'].includes(o.kind))
  const notes = puts.filter((o) => o.fresh && o.kind === 'notifications')
  const rest = puts.filter((o) => !own.includes(o) && !notes.includes(o))
  for (const o of own) {
    const r = row(o)
    const { error, count } = await sb.from('records').update({ data: r.data, updated_at: at }, { count: 'exact' }).match({ kind: r.kind, id: r.id })
    if (error) return { failed: error.message }
    if (count) continue
    const ins = await sb.from('records').insert(r)
    if (ins.error) return { failed: ['23505', '42501'].includes(ins.error.code) ? `không có quyền sửa ${o.kind}/${r.id}` : ins.error.message }
  }
  if (rest.length) {
    const { error } = await sb.from('records').upsert(rest.map(row))
    if (error) return { failed: error.message }
  }
  if (notes.length) {
    const { error } = await sb.from('records').insert(notes.map(row))
    if (error) return { notifyFailed: error.message }
  }
  return {}
}
