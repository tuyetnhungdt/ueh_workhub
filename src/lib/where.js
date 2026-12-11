// Vị trí đang thao tác trong trang (tab con, hồ sơ đang mở, việc đang mở) để chia sẻ cho người cùng online
let where = {}
const subs = new Set()
export const getWhere = () => where
export function setWhere(patch) {
  const next = { ...where, ...patch }
  if (next.view === where.view && next.item === where.item && next.task === where.task) return
  where = next
  subs.forEach((f) => f())
}
export const onWhere = (f) => { subs.add(f); return () => subs.delete(f) }
