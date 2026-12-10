import { useState } from 'react'
import './flow.css'
import * as L from 'lucide-react'
import { cx } from '../lib/utils.js'
import { Icon } from '../components/ui.jsx'
import { TRIP_STAGES, tripStageInfo, tripFinance, stayCheck, staleFiles, EXP_STEPS, expenseFlow, transferRecon, COHORT_SCOPES, ROLE_LABEL, roleGroup, ddmm, todayISO } from './tripFlow.js'

const eur = (n) => '€ ' + (Math.round((+n || 0) * 100) / 100).toLocaleString('vi-VN')
const vnd = (n) => Math.round(+n || 0).toLocaleString('vi-VN')
const jump = (field) => {
  if (!field) return
  const el = document.querySelector(`.modal [data-field="${field}"]`)
  if (!el) return
  el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  el.classList.add('field-focus'); setTimeout(() => el.classList.remove('field-focus'), 2200)
  el.querySelector('input,select,textarea')?.focus({ preventScroll: true })
}

/* Thanh các bước: dùng chung cho đoàn công tác và khoản chi */
function Steps({ steps, index, rejected }) {
  return (
    <ol className="fp-steps">
      {steps.map((s, i) => (
        <li key={s.key} className={cx(i < index && 'done', i === index && (rejected ? 'rej' : 'cur'))}>
          <span className="dot">{i < index ? <L.Check size={12} /> : i + 1}</span>
          <span className="lbl">{rejected && i === index ? 'Bị từ chối' : s.key}</span>
          {s.date && <span className="dt">{s.date}</span>}
        </li>
      ))}
    </ol>
  )
}

function NextBox({ next, blockers, canClick, whoNext, roleName, onGo, goLabel, extra }) {
  if (!next) return null
  return (
    <div className="fp-next">
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="fp-next-t">Bước tiếp theo: <b>{next.key}</b> <span className="muted">· vai trò được bấm: {whoNext}</span></div>
        {blockers.length ? (
          <ul className="fp-block">
            {blockers.map((b, i) => (
              <li key={i}><L.CircleAlert size={13} /><span className="grow">{b.text}</span>{b.field && <button type="button" className="linkbtn" onClick={() => jump(b.field)}>Sửa</button>}</li>
            ))}
          </ul>
        ) : <div className="fp-ok"><L.CircleCheck size={13} />Đã đủ điều kiện</div>}
        {extra}
      </div>
      <button type="button" className="btn sm primary" disabled={!!blockers.length || !canClick} title={!canClick ? `Chỉ ${whoNext} được bấm (bạn: ${roleName})` : blockers.length ? 'Còn vướng ở trên' : ''} onClick={onGo}>
        {goLabel || `Chuyển sang "${next.key}"`}<L.ArrowRight size={13} />
      </button>
    </div>
  )
}

/* ---------- Đoàn công tác: 6 bước có điều kiện ---------- */
export function TripStagePanel({ f, role, me, expenses = [], onApply }) {
  const info = tripStageInfo(f, role, { expenses })
  const issues = [...stayCheck(f).issues, ...staleFiles(f)]
  if (info.cancelled) return <div className="fp-box fp-compact"><div className="fp-head"><L.Ban size={15} />Đoàn đã hủy</div></div>
  const go = () => {
    const patch = { status: info.next.key }
    if (info.next.key === 'Đã duyệt') Object.assign(patch, { tripApprovedBy: me.name, tripApprovedAt: todayISO() })
    onApply(patch, `chuyển đoàn ${f.lecturer || ''} sang “${info.next.key}”`)
  }
  const done = !info.next
  return (
    <div className={cx('fp-box', done && 'fp-done')}>
      <div className="fp-head">
        {done ? <L.CircleCheck size={16} color="var(--success)" /> : <L.Route size={15} />}
        {done ? <span>Đoàn đã hoàn tất</span> : <span>Bước {info.index + 1}/6 · <b>{info.stage.key}</b></span>}
        <span className="grow" />
        <span className="fp-dots" title={TRIP_STAGES.map((s) => s.key).join(' → ')}>{TRIP_STAGES.map((s, i) => <i key={s.key} className={i < info.index || done ? 'on' : i === info.index ? 'cur' : ''} />)}</span>
      </div>
      {!done && <NextBox {...info} roleName={ROLE_LABEL[roleGroup(role)]} onGo={go} goLabel={info.next?.key === 'Đã duyệt' ? 'Duyệt đoàn' : undefined} />}
      {/* chỉ hiện cảnh báo chưa có trong danh sách "còn vướng" ở trên */}
      {issues.filter((x) => !info.blockers?.some((bk) => bk.text === x.text)).length > 0 && info.index >= 2 && (
        <ul className="fp-block warn">{issues.filter((x) => !info.blockers?.some((bk) => bk.text === x.text)).map((x, i) => <li key={i}><L.TriangleAlert size={13} /><span className="grow">{x.text}</span><button type="button" className="linkbtn" onClick={() => jump(x.field)}>Sửa</button></li>)}</ul>
      )}
    </div>
  )
}

/* ---------- Tài chính của đợt: EUR và VND tách riêng, có cột Căn cứ ---------- */
export function TripFinancePanel({ f, expenses = [], onAddExpense }) {
  const fin = tripFinance(f)
  // thực chi đã ghi ở mục 08, cộng riêng từng loại tiền (không quy đổi)
  const live = expenses.filter((e) => e.status !== 'Từ chối')
  const spent = live.reduce((a, e) => { const c = e.currency || 'VND'; a[c] = (a[c] || 0) + (+e.amount || 0); return a }, {})
  const settled = live.filter((e) => e.status === 'Đã quyết toán').length
  const tax = +f.taxRate || 0
  // ô chưa nhập hiện "—" mờ thay vì số 0, căn cứ thuế 0% ghi rõ là không khấu trừ
  const fix = (r) => (r.k.startsWith('Thuế') && !tax ? { ...r, basis: 'Không khấu trừ (thuế suất 0%)' } : r)
  const Col = ({ cur, rows, total, fmt, field }) => (
    <div className="fin-col">
      <div className="fin-cur">{cur}</div>
      {rows.map(fix).map((r) => (
        <div key={r.k} className={cx('fin-row', !r.v && 'zero')}>
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="fin-k">{r.k}</div>
            <div className="fin-b">{r.basis}{r.note && <span className="ok"> · {r.note}</span>}</div>
            {r.warn && <div className="fin-w"><L.TriangleAlert size={12} />{r.warn}</div>}
          </div>
          <div className="fin-v">{r.v ? fmt(r.v) : '—'}</div>
        </div>
      ))}
      <div className="fin-tot"><span>Dự toán {cur}</span><b>{total ? fmt(total) : '—'}</b></div>
      <div className="fin-spent"><span>Thực chi đã ghi</span><b>{spent[cur] ? fmt(spent[cur]) : '—'}</b></div>
      {!total && <button type="button" className="linkbtn" onClick={() => jump(field)}>Nhập chi phí {cur}</button>}
    </div>
  )
  return (
    <div className="fp-box">
      <div className="fp-head"><L.Calculator size={15} />Tài chính của đợt<span className="grow" /><span className="small muted">EUR và VND tính riêng</span></div>
      <div className="fin-grid">
        <Col cur="EUR" rows={fin.eurRows} total={fin.eurTotal} fmt={eur} field="rateEur" />
        <Col cur="VND" rows={fin.vndRows} total={fin.vndTotal} fmt={vnd} field="ticketCost" />
      </div>
      <div className="fin-foot">
        <span className="small muted">{live.length ? `${live.length} khoản chi · ${settled} đã quyết toán` : 'Chưa có khoản chi nào gắn với đoàn'}{Object.keys(spent).some((c) => !['EUR', 'VND'].includes(c)) ? ' · ' + Object.entries(spent).filter(([c]) => !['EUR', 'VND'].includes(c)).map(([c, v]) => `${v.toLocaleString('vi-VN')} ${c}`).join(', ') : ''}</span>
        {onAddExpense && <button type="button" className="btn sm" onClick={onAddExpense}><L.Plus size={13} />Thêm khoản chi</button>}
      </div>
      {fin.fx > 0 && fin.eurTotal > 0 && <div className="small muted" style={{ marginTop: 8 }}>Tham khảo ngân sách: {eur(fin.eurTotal)} × {vnd(fin.fx)} ≈ {vnd(fin.fxRef)} ₫ (không cộng vào tổng VND).</div>}
    </div>
  )
}

/* Thanh công cụ đầu form: vài nút chính + menu "Biểu mẫu" thay cho hàng chục nút rời */
export function FormTools({ tools = [], docs = [] }) {
  const [open, setOpen] = useState(false)
  if (!tools.length && !docs.length) return null
  return (
    <div className="form-tools">
      {tools.map((t) => <button key={t.label} type="button" className={cx('btn sm', t.primary && 'primary')} onClick={t.onClick}><Icon name={t.icon} size={14} />{t.label}</button>)}
      {docs.length > 0 && (
        <div className="ft-menu">
          <button type="button" className="btn sm" onClick={() => setOpen(!open)} aria-expanded={open}><L.FileText size={14} />Biểu mẫu Word/PDF ({docs.length})<L.ChevronDown size={14} /></button>
          {open && (
            <>
              <div className="ft-scrim" onClick={() => setOpen(false)} />
              <div className="ft-pop" role="menu">
                {docs.map((d) => <button key={d.key} type="button" role="menuitem" onClick={() => { setOpen(false); d.onClick() }}><L.FileText size={13} />{d.label}</button>)}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}

/* ---------- Khoản chi: Đề nghị → Duyệt/Từ chối → Đã chi → Quyết toán ---------- */
export function ExpenseFlowPanel({ f, role, me, onApply }) {
  const fl = expenseFlow(f, role)
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const dates = { 'Đề nghị': ddmm((f.createdAt || f.date || '').slice(0, 10)), 'Đã duyệt': ddmm(f.approvedAt || ''), 'Đã chi': ddmm(f.paidAt || ''), 'Đã quyết toán': ddmm(f.settledAt || '') }
  const today = todayISO()
  const go = () => {
    const k = fl.next.key
    const patch = { status: k }
    if (k === 'Đã duyệt') Object.assign(patch, { approvedAt: today, approvedBy: me.name, rejectReason: '' })
    if (k === 'Đã chi') patch.paidAt = today
    if (k === 'Đã quyết toán') patch.settledAt = today
    onApply(patch, `chuyển khoản chi “${(f.item || '').slice(0, 50)}” sang “${k}”`)
  }
  const canApprove = roleGroup(role) === 'manager'
  return (
    <div className="fp-box">
      <div className="fp-head"><L.Stamp size={15} />Quy trình chi<span className="grow" />{(fl.next || fl.rejected) && <span className={cx('fp-wait', fl.waitDays > 7 && 'late')}>chờ {fl.waitDays} ngày</span>}</div>
      <Steps steps={EXP_STEPS.map((s) => ({ ...s, date: dates[s.key] }))} index={fl.index} rejected={fl.rejected} />
      {fl.rejected ? (
        <div className="fp-next">
          <div className="grow"><div className="fp-next-t" style={{ color: 'var(--danger)' }}><b>Bị từ chối</b>{f.rejectReason ? ': ' + f.rejectReason : ''}</div><div className="small muted">Sửa nội dung rồi gửi lại để Quản lý duyệt lần nữa.</div></div>
          <button type="button" className="btn sm primary" onClick={() => onApply({ status: 'Đề nghị', rejectedAt: '' }, `gửi lại đề nghị chi “${(f.item || '').slice(0, 50)}”`)}>Gửi lại đề nghị<L.Send size={13} /></button>
        </div>
      ) : (
        <NextBox {...fl} roleName={ROLE_LABEL[roleGroup(role)]} onGo={go} goLabel={fl.next?.key === 'Đã duyệt' ? 'Duyệt' : fl.next?.key === 'Đã chi' ? 'Ghi đã chi' : fl.next ? 'Quyết toán' : ''}
          extra={fl.next?.key === 'Đã duyệt' && canApprove && (
            rejecting ? (
              <div className="row" style={{ gap: 6, marginTop: 8 }}>
                <input className="input sm grow" autoFocus placeholder="Lý do từ chối (bắt buộc)" value={reason} onChange={(e) => setReason(e.target.value)} />
                <button type="button" className="btn sm danger" disabled={!reason.trim()} onClick={() => { onApply({ status: 'Từ chối', rejectReason: reason.trim(), rejectedAt: today }, `từ chối khoản chi “${(f.item || '').slice(0, 50)}”: ${reason.trim()}`); setRejecting(false) }}>Từ chối</button>
                <button type="button" className="btn sm ghost" onClick={() => setRejecting(false)}>Hủy</button>
              </div>
            ) : <button type="button" className="linkbtn" style={{ marginTop: 6, color: 'var(--danger)' }} onClick={() => setRejecting(true)}>Từ chối có lý do…</button>
          )} />
      )}
    </div>
  )
}

/* ---------- Học phí chuyển Rennes: số SV từ danh sách, đối soát công nợ ---------- */
export function TransferPanel({ f, setF, students }) {
  const rc = transferRecon(f, students)
  const set = (patch) => setF((x) => ({ ...x, ...patch }))
  const snap = () => set({ studentIds: rc.cur.map((s) => s.id), snapshotAt: new Date().toISOString(), studentCount: rc.cur.length })
  const onReceived = (v) => {
    const received = v === '' ? '' : +v
    const debt = received === '' ? f.debt : Math.max(0, Math.round((rc.total - received) * 100) / 100)
    set({ receivedEur: received, debt })
  }
  return (
    <div className="fp-box">
      <div className="fp-head"><L.Users size={15} />Danh sách SV & đối soát<span className="grow" /><span className="small muted">Số SV lấy từ mục 02, không nhập tay</span></div>
      <div className="fp-tf">
        <label>Lấy SV theo khóa
          <select className="select sm" value={f.cohortScope || ''} onChange={(e) => set({ cohortScope: e.target.value })}>
            <option value="">— Nhập tay (cũ) —</option>{COHORT_SCOPES.map((o) => <option key={o}>{o}</option>)}
          </select>
        </label>
        <div className="fp-kv"><span>Đang học song bằng</span><b>{rc.cur ? rc.cur.length + ' SV' : '—'}</b></div>
        <div className="fp-kv"><span>Đã chốt trong đề nghị</span><b>{rc.snap ? `${rc.snap.length} SV · ${ddmm((f.snapshotAt || '').slice(0, 10))}` : 'Chưa chốt'}</b></div>
        <div className="fp-kv"><span>Tổng phải chuyển</span><b>{eur(rc.total)}</b></div>
      </div>
      {rc.cur && !rc.snap && <button type="button" className="btn sm" style={{ marginTop: 8 }} onClick={snap}><L.Lock size={13} />Chốt danh sách {rc.cur.length} SV vào đề nghị</button>}
      {rc.changed && (
        <div className="fp-alert">
          <L.TriangleAlert size={15} />
          <div className="grow">
            <b>Danh sách SV đã thay đổi sau khi lập đề nghị</b>
            <div className="small">{[...rc.added.map((s) => '+ ' + s.fullName), ...rc.removed.map((s) => '− ' + s.fullName)].join(' · ')}</div>
          </div>
          <button type="button" className="btn sm" onClick={snap}>Cập nhật theo danh sách mới</button>
        </div>
      )}
      <div className="fp-tf" style={{ marginTop: 10 }}>
        <label>Rennes thực nhận (EUR)
          <input className="input sm" type="number" placeholder="Nhập khi Rennes báo đã nhận" value={f.receivedEur ?? ''} onChange={(e) => onReceived(e.target.value)} />
        </label>
        <div className="fp-kv"><span>Công nợ</span><b style={{ color: rc.debt > 0 ? 'var(--danger)' : 'var(--success)' }}>{rc.debt > 0 ? eur(rc.debt) : 'Hết nợ'}</b></div>
      </div>
    </div>
  )
}

/* ---------- Lịch giảng theo phiên bản: đổi giờ/phòng → v mới, hai bên xác nhận lại ---------- */
export function SessionVersionBox({ f }) {
  const v = f.version || 1
  const side = (ok, cv) => (ok === 'Đã xác nhận' ? <b style={{ color: 'var(--success)' }}>đã xác nhận v{cv || v}</b> : <b style={{ color: 'var(--warn)' }}>chưa xác nhận v{v}</b>)
  return (
    <div className="fp-box" style={{ borderTopColor: v > 1 ? 'var(--orange-600)' : 'var(--teal-600)' }}>
      <div className="fp-head"><L.History size={15} />Lịch phiên bản v{v}<span className="grow" /><span className="small muted">Đổi ngày, giờ hoặc phòng sẽ lên phiên bản mới và hai bên phải xác nhận lại</span></div>
      <div className="row wrap small" style={{ gap: 18 }}><span>UEH: {side(f.uehConfirmed, f.uehConfirmedV)}</span><span>Rennes: {side(f.rennesConfirmed, f.rennesConfirmedV)}</span></div>
    </div>
  )
}
