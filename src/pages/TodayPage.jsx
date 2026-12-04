import { Fragment, useMemo, useState } from 'react'
import * as L from 'lucide-react'
import { useStore } from '../data/store.jsx'
import { useUI } from '../App.jsx'
import { useToast, Icon, Empty } from '../components/ui.jsx'
import { cx } from '../lib/utils.js'
import { computeAlerts, activeSnoozes, GROUPS, STALE_DAYS } from '../modules/alerts.js'
import { ROLE_LABEL, roleGroup, ddmm, todayISO } from '../modules/tripFlow.js'
import { addDays } from '../modules/links.js'
import '../modules/today.css'

const ORDER = { overdue: 0, today: 1, missing: 2, upcoming: 3 }

/* Dùng chung cho thanh bên: số việc Quá hạn + Hôm nay (không tính mục đã hoãn / tồn đọng lâu) */
export function useTodayCount() {
  const { state, me } = useStore()
  return useMemo(() => {
    if (!state || !me) return 0
    const sn = activeSnoozes(state)
    return computeAlerts(state, me).filter((a) => !sn[a.key] && (a.group === 'today' || (a.group === 'overdue' && a.age <= STALE_DAYS))).length
  }, [state, me])
}

export default function TodayPage() {
  const { state, me, saveItem } = useStore()
  const { go, openTask } = useUI()
  const toast = useToast()
  const [filter, setFilter] = useState(null) // null = tất cả nhóm
  const [mode, setMode] = useState('subject') // subject | role
  const [snoozing, setSnoozing] = useState(null) // alert key đang mở form hoãn
  const [showStale, setShowStale] = useState(false)
  const [showSnoozed, setShowSnoozed] = useState(false)
  const today = todayISO()

  const all = useMemo(() => computeAlerts(state, me), [state, me])
  const snoozes = useMemo(() => activeSnoozes(state), [state])
  const live = all.filter((a) => !snoozes[a.key])
  const snoozed = all.filter((a) => snoozes[a.key])
  const stale = live.filter((a) => a.group === 'overdue' && a.age > STALE_DAYS)
  const main = live.filter((a) => !(a.group === 'overdue' && a.age > STALE_DAYS))
  const counts = Object.fromEntries(GROUPS.map((g) => [g.k, main.filter((a) => a.group === g.k).length]))
  const shown = filter ? main.filter((a) => a.group === filter) : main
  const myRole = roleGroup(all[0]?.myRole || state.projects.flatMap((p) => p.members || []).find((m) => m.userId === me.id)?.role)

  const run = (a) => (a.action?.task ? openTask(a.action.task) : a.action?.to && go(a.action.to))
  const doSnooze = (a, until, reason) => {
    saveItem(a.projectId, 'alert_snooze', { alertKey: a.key, until, reason, title: a.title, subject: a.subject.label }, `hoãn cảnh báo “${a.title}” đến ${ddmm(until)}`)
    setSnoozing(null)
    toast(`Đã hoãn đến ${ddmm(until)}`)
  }
  const unSnooze = (a) => {
    const s = snoozes[a.key]
    if (s) saveItem(s.projectId, 'alert_snooze', { id: s.id, cleared: true }, `bỏ hoãn cảnh báo “${a.title}”`)
  }

  const Row = ({ a, compact }) => {
    const g = GROUPS.find((x) => x.k === a.group)
    return (
      <div className={cx('td-row', 'tg-' + a.group)}>
        <span className="td-mark" title={g.label} />
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="td-title">{a.title}</div>
          <div className="td-meta">
            {compact && <span className="td-subj">{a.subject.label}</span>}
            {a.detail && <span className="ellipsis">{a.detail}</span>}
          </div>
          {snoozing === a.key && <SnoozeForm onCancel={() => setSnoozing(null)} onSave={(u, r) => doSnooze(a, u, r)} today={today} />}
        </div>
        <div className="td-side">
          {a.group === 'overdue' && a.age > 0 && <span className="td-age">trễ {a.age} ngày</span>}
          {!compact && <span className="td-role" title="Vai trò xử lý">{ROLE_LABEL[a.role]}</span>}
          <div className="td-btns">
            {a.action && <button type="button" className="btn sm primary" onClick={() => run(a)}>{a.action.label}<L.ArrowRight size={13} /></button>}
            {snoozing !== a.key && <button type="button" className="btn sm ghost" title="Hoãn có ghi lý do" onClick={() => setSnoozing(a.key)}><L.Clock size={13} />Hoãn</button>}
          </div>
        </div>
      </div>
    )
  }

  // gom theo người / theo đợt
  const bySubject = (list) => {
    const m = new Map()
    list.forEach((a) => { const g = m.get(a.subject.key) || { ...a.subject, projectName: a.projectName, items: [] }; g.items.push(a); m.set(a.subject.key, g) })
    return [...m.values()]
      .map((g) => ({ ...g, items: g.items.sort((x, y) => ORDER[x.group] - ORDER[y.group] || y.age - x.age) }))
      .sort((x, y) => ORDER[x.items[0].group] - ORDER[y.items[0].group] || y.items.length - x.items.length)
  }
  const Subjects = (list) => bySubject(list).map((g) => (
    <div key={g.key} className="card td-card">
      <div className="td-head">
        <span className="td-ic"><Icon name={g.icon || 'Folder'} size={16} /></span>
        <div className="grow" style={{ minWidth: 0 }}><b>{g.label}</b><div className="small muted ellipsis">{g.sub}</div></div>
        <div className="td-counts">{GROUPS.filter((x) => g.items.some((a) => a.group === x.k)).map((x) => <span key={x.k} className={'td-n tg-' + x.k}>{g.items.filter((a) => a.group === x.k).length}</span>)}</div>
      </div>
      {g.items.map((a) => <Fragment key={a.key}>{Row({ a })}</Fragment>)}
    </div>
  ))

  return (
    <div className="stack today-page" style={{ gap: 14 }}>
      <div className="card card-pad td-hero">
        <div className="row between wrap" style={{ gap: 12 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 20, display: 'flex', gap: 8, alignItems: 'center' }}><L.Sun size={20} color="var(--orange-600)" />Hôm nay cần làm gì?</h2>
            <div className="small muted" style={{ marginTop: 4 }}>Tự tính từ dữ liệu đoàn công tác, chi phí, học phí và lịch giảng – không cần tick tay. Bấm nút để tới đúng ô cần sửa.</div>
          </div>
          <div className="seg">
            <button className={mode === 'subject' ? 'on' : ''} onClick={() => setMode('subject')}><L.Users size={14} />Theo người / đợt</button>
            <button className={mode === 'role' ? 'on' : ''} onClick={() => setMode('role')}><L.ShieldCheck size={14} />Theo vai trò</button>
          </div>
        </div>
        <div className="td-tiles">
          {GROUPS.map((g) => (
            <button key={g.k} type="button" className={cx('td-tile', 'tg-' + g.k, filter === g.k && 'on')} onClick={() => setFilter(filter === g.k ? null : g.k)}>
              <Icon name={g.icon} size={18} /><span className="grow">{g.label}</span><b>{counts[g.k]}</b>
            </button>
          ))}
        </div>
      </div>

      {mode === 'subject' ? (
        shown.length ? Subjects(shown) : <div className="card card-pad"><Empty icon="PartyPopper" text={filter ? 'Không có mục nào trong nhóm này' : 'Không còn việc nào cần xử lý 🎉'} /></div>
      ) : (
        <div className="td-roles">
          {['manager', 'officer', 'assistant'].sort((a, b) => (a === myRole ? -1 : b === myRole ? 1 : 0)).map((r) => {
            const list = shown.filter((a) => a.role === r).sort((x, y) => ORDER[x.group] - ORDER[y.group] || y.age - x.age)
            return (
              <div key={r} className={cx('card td-card', r === myRole && 'mine')}>
                <div className="td-head">
                  <span className="td-ic"><L.UserRound size={16} /></span>
                  <div className="grow"><b>{ROLE_LABEL[r]}</b>{r === myRole && <div className="small" style={{ color: 'var(--orange-700)', fontWeight: 600 }}>Vai trò của bạn</div>}</div>
                  <span className="td-n">{list.length}</span>
                </div>
                {list.length ? list.map((a) => <Fragment key={a.key}>{Row({ a, compact: true })}</Fragment>) : <div className="small muted" style={{ padding: '10px 4px' }}>Không có việc chờ.</div>}
              </div>
            )
          })}
        </div>
      )}

      {stale.length > 0 && (
        <div className="card td-fold">
          <button type="button" className="td-fold-head" onClick={() => setShowStale(!showStale)}>
            <L.Archive size={16} /><b>Tồn đọng lâu ({stale.length})</b><span className="small muted">quá hạn trên {STALE_DAYS} ngày – xử lý dứt điểm hoặc hoãn có lý do</span>
            <span className="grow" />{showStale ? <L.ChevronUp size={16} /> : <L.ChevronDown size={16} />}
          </button>
          {showStale && <div style={{ padding: '0 12px 12px' }}>{Subjects(stale)}</div>}
        </div>
      )}

      {snoozed.length > 0 && (
        <div className="card td-fold">
          <button type="button" className="td-fold-head" onClick={() => setShowSnoozed(!showSnoozed)}>
            <L.Clock size={16} /><b>Đã hoãn ({snoozed.length})</b><span className="grow" />{showSnoozed ? <L.ChevronUp size={16} /> : <L.ChevronDown size={16} />}
          </button>
          {showSnoozed && snoozed.map((a) => {
            const s = snoozes[a.key]
            const by = state.users.find((u) => u.id === s.createdBy)?.name
            return (
              <div key={a.key} className="td-row tg-snoozed">
                <span className="td-mark" />
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="td-title">{a.title}</div>
                  <div className="td-meta"><span className="td-subj">{a.subject.label}</span><span>Hoãn đến {ddmm(s.until)} · {s.reason}{by ? ` · ${by}` : ''}</span></div>
                </div>
                <div className="td-side"><button type="button" className="btn sm ghost" onClick={() => unSnooze(a)}><L.Undo2 size={13} />Bỏ hoãn</button></div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function SnoozeForm({ onSave, onCancel, today }) {
  const [until, setUntil] = useState(addDays(today, 3))
  const [reason, setReason] = useState('')
  return (
    <div className="td-snooze" onClick={(e) => e.stopPropagation()}>
      <label>Hoãn đến<input className="input sm" type="date" min={addDays(today, 1)} value={until} onChange={(e) => setUntil(e.target.value)} /></label>
      <label className="grow">Lý do (bắt buộc)<input className="input sm" autoFocus placeholder="VD: chờ Rennes gửi lại vé" value={reason} onChange={(e) => setReason(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && reason.trim() && until && onSave(until, reason.trim())} /></label>
      <div className="row" style={{ gap: 6, alignSelf: 'flex-end' }}>
        <button type="button" className="btn sm primary" disabled={!reason.trim() || !until} onClick={() => onSave(until, reason.trim())}>Hoãn</button>
        <button type="button" className="btn sm ghost" onClick={onCancel}>Hủy</button>
      </div>
    </div>
  )
}
