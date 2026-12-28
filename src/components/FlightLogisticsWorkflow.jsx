import { useMemo, useState } from 'react'
import * as L from 'lucide-react'
import { useStore } from '../data/store.jsx'
import { Modal, useToast } from './ui.jsx'
import { FormSection, FieldRows, FieldCell, SmartInput, validate, hintOf } from './SmartForm.jsx'
import { MODULE, fieldOf, sameName } from '../modules/schema.js'
import { newItem } from '../modules/Workspace.jsx'
import { isGiaLaiProject } from '../modules/ops.js'
import { addDays, fmtDate, personName, money } from '../lib/utils.js'

/* Lập đợt công tác + ghi báo giá vé.
   Web KHÔNG tự tra vé: chuyến bay, giờ bay, giá vé, khách sạn đều do người dùng nhập theo báo giá/vé thật.
   Ô chưa có thông tin thì để trống; các bước hợp đồng, visa, đặt vé không tự đánh dấu xong. */
const SECTIONS = {
  trips: [
    { title: 'Giảng viên & lịch giảng', keys: ['lecturer', 'course', 'className', 'contractNo', 'teachFrom', 'teachTo', 'teachHours'], req: ['lecturer', 'course', 'teachFrom', 'teachTo'] },
    { title: 'Vé máy bay', desc: 'Nhập theo báo giá của đại lý hoặc hãng bay', keys: ['outFlight', 'departAt', 'arriveAt', 'returnFlight', 'returnAt', 'ticketCost'] },
    { title: 'Khách sạn & visa', desc: 'Chưa có thì để trống, bổ sung sau', keys: ['hotel', 'checkIn', 'checkOut', 'hotelCost', 'visa', 'note'] },
  ],
  gl_trips: [
    { title: 'Đợt công tác', keys: ['tripName', 'delegation', 'startDate', 'endDate'], req: ['tripName', 'startDate', 'endDate'] },
    { title: 'Vé máy bay & lưu trú', desc: 'Nhập theo báo giá thật, chưa có thì để trống', keys: ['route', 'flightDetails', 'hotel', 'cost', 'note'] },
  ],
}

// trong form này hai ô tiền đứng cạnh tên khách sạn / chuyến bay nên cần nhãn rõ hơn
const LABELS = { ticketCost: 'Giá vé (VNĐ)', hotelCost: 'Tiền phòng (VNĐ)' }

export default function FlightLogisticsWorkflow({ project, onClose, onOpenDocStudio }) {
  const { state, me, saveItem, notifyUser } = useStore()
  const toast = useToast()
  const moduleId = isGiaLaiProject(project) ? 'gl_trips' : 'trips'
  const m = MODULE[moduleId]
  const lecturers = useMemo(
    () => state.items.filter((x) => x.module === 'lecturers' && x.projectId === project.id && x.side === 'Rennes' && x.fullName),
    [state.items, project.id]
  )
  const [f, setF] = useState(() => ({ ...newItem(m), ...(moduleId === 'trips' && { teachHours: '' }) })) // số giờ theo hợp đồng từng người, không điền sẵn
  const [tried, setTried] = useState(false)

  const sections = SECTIONS[moduleId].map((s) => ({
    ...s,
    fields: s.keys.map((k) => {
      const fd = { ...fieldOf(m, k), req: !!s.req?.includes(k), ...(LABELS[k] && { label: LABELS[k] }) }
      if (k === 'lecturer') return { ...fd, type: 'select', options: lecturers.map((l) => ({ value: l.fullName, label: personName(l) })) }
      return fd
    }),
  }))
  const fields = sections.flatMap((s) => s.fields)
  const labelOf = (k) => fields.find((x) => x.k === k)?.label || k
  const errs = Object.fromEntries(fields.map((fd) => [fd.k, validate(fd, f[fd.k], f, labelOf)]).filter(([, e]) => e))

  const set = (k, v) => setF((cur) => {
    const next = { ...cur, [k]: v }
    if (k === 'lecturer') next.contractNo = lecturers.find((l) => sameName(l.fullName, v))?.contractNo || ''
    return next
  })

  const save = (openDoc) => {
    if (Object.keys(errs).length) {
      setTried(true)
      toast(`Còn ${Object.keys(errs).length} ô cần kiểm tra: ${Object.keys(errs).slice(0, 3).map(labelOf).join(', ')}`)
      return
    }
    const who = f.lecturer || f.tripName
    const rec = { ...f, status: moduleId === 'trips' ? 'Dự kiến' : 'Chờ duyệt vé' }
    const id = saveItem(project.id, moduleId, rec, `đợt công tác ${who}`)
    const cost = f.ticketCost || f.cost
    ;(project.members || []).filter((x) => x.role === 'manager' && x.userId !== me.id)
      .forEach((x) => notifyUser(x.userId, project.id, `${me.name} đã lập đợt công tác ${who}${cost ? ` – dự toán ${money(cost)} đ` : ''}`))
    toast('Đã lưu đợt công tác')
    onClose()
    if (openDoc) onOpenDocStudio?.({ template: 'flightReq', item: { ...rec, id, module: moduleId, projectId: project.id } })
  }

  return (
    <Modal title="Lập đợt công tác & vé máy bay" onClose={onClose} width={960}
      footer={<>
        <button className="btn ghost" onClick={onClose}>Hủy</button>
        <button className="btn" onClick={() => save(false)}><L.Check size={15} />Lưu đợt công tác</button>
        {moduleId === 'trips' && onOpenDocStudio && <button className="btn primary" onClick={() => save(true)}><L.FileCheck2 size={15} />Lưu và lập phiếu đặt vé</button>}
      </>}>
      {moduleId === 'trips' && !lecturers.length && (
        <div className="callout review"><L.CircleAlert size={18} color="var(--orange-600)" style={{ flexShrink: 0 }} />Chưa có hồ sơ giảng viên Rennes nào. Hãy thêm giảng viên trước rồi quay lại lập đợt.</div>
      )}
      {sections.map((s, i) => (
        <FormSection key={s.title} no={i + 1} title={s.title} desc={s.desc}
          aside={s.title === 'Vé máy bay' && f.teachFrom ? `Nên đến TP.HCM trước ${fmtDate(addDays(-1, f.teachFrom + 'T00:00'))}` : null}>
          <FieldRows fields={s.fields}>
            {(fd, cap) => {
              const e = errs[fd.k]
              const show = e && (tried || (f[fd.k] !== '' && f[fd.k] != null)) ? e : ''
              return (
                <FieldCell key={fd.k} fd={fd} cap={cap} id={'fl-' + fd.k} error={show} hint={hintOf(fd, f[fd.k])}>
                  <SmartInput fd={fd} id={'fl-' + fd.k} value={f[fd.k]} onChange={(v) => set(fd.k, v)} />
                </FieldCell>
              )
            }}
          </FieldRows>
        </FormSection>
      ))}
    </Modal>
  )
}
