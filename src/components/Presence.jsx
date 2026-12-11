import { useEffect, useState } from 'react'
import { getSupabase, useStore } from '../data/store.jsx'
import { Avatar } from './ui.jsx'
import { useUI } from '../App.jsx'
import { MODULE } from '../modules/schema.js'
import { getWhere, onWhere } from '../lib/where.js'
import './presence.css'

const TABS = { overview: 'Tổng quan', timeline: 'Timeline', progress: 'Tiến độ', activity: 'Hoạt động', board: 'Bảng việc' }
const PAGES = { '': 'Tổng quan', 'my-tasks': 'Việc của tôi', projects: 'Dự án' }

const position = (userId) => ({ userId, path: window.location.hash.replace(/^#/, '').split('?')[0] || '/', ...getWhere(), at: Date.now() })

// Kênh "ai đang online": Supabase Presence khi dùng máy chủ; bản chạy thử chỉ thấy được các tab cùng trình duyệt
function connect(mode, myId, onPeers) {
  const cleanups = []
  let send = () => {}
  if (mode === 'supabase') {
    let dead = false
    getSupabase().then((sb) => {
      if (dead) return
      const ch = sb.channel('presence-ueh', { config: { presence: { key: myId + ':' + Math.random().toString(36).slice(2, 8) } } })
      let ready = false
      send = () => { if (ready) ch.track(position(myId)) }
      ch.on('presence', { event: 'sync' }, () => onPeers(Object.values(ch.presenceState()).flat()))
        .subscribe((status) => { if (status === 'SUBSCRIBED') { ready = true; send() } })
      cleanups.push(() => sb.removeChannel(ch))
    })
    cleanups.push(() => { dead = true })
  } else if (typeof BroadcastChannel !== 'undefined') {
    const tab = Math.random().toString(36).slice(2)
    const ch = new BroadcastChannel('ueh-presence')
    const peers = new Map()
    const emit = () => {
      peers.forEach((p, k) => { if (Date.now() - p.seen > 15000) peers.delete(k) })
      onPeers([...peers.values()])
    }
    send = () => ch.postMessage({ tab, ...position(myId) })
    ch.onmessage = (e) => {
      const m = e.data || {}
      if (m.hello) return send()
      if (m.bye) peers.delete(m.tab)
      else peers.set(m.tab, { ...m, seen: Date.now() })
      emit()
    }
    ch.postMessage({ hello: true })
    send()
    const beat = setInterval(() => { send(); emit() }, 5000)
    const bye = () => ch.postMessage({ tab, bye: true })
    window.addEventListener('pagehide', bye)
    cleanups.push(() => { clearInterval(beat); window.removeEventListener('pagehide', bye); bye(); ch.close() })
  }
  const push = () => send()
  window.addEventListener('hashchange', push)
  cleanups.push(() => window.removeEventListener('hashchange', push), onWhere(push))
  return () => cleanups.forEach((f) => f())
}

function placeName(p) {
  const seg = (p.path || '').split('/').filter(Boolean)
  if (seg[0] !== 'projects' || !seg[1]) return PAGES[seg[0] || ''] || 'Trang khác'
  if (seg[2] && seg[2] !== 'work') return TABS[seg[2]] || 'Dự án'
  const mod = seg[3] === 'home' || !seg[3] ? 'Việc của tôi' : MODULE[seg[3]]?.name || (seg[3] === 'report' ? 'Báo cáo tổng hợp' : seg[3] === 'ops' ? 'Quản trị vận hành' : 'Bàn làm việc')
  return p.view ? `${mod} · ${p.view}` : mod
}

export default function Presence() {
  const { state, me, mode } = useStore()
  const { path, go, openTask } = useUI()
  const [peers, setPeers] = useState([])
  useEffect(() => connect(mode, me.id, setPeers), [mode, me.id])

  const seg = path.split('/').filter(Boolean)
  const proj = seg[0] === 'projects' && seg[1] ? state.projects.find((p) => p.id === seg[1]) : null
  const latest = new Map()
  peers.forEach((p) => { if (p.userId !== me.id && (!latest.has(p.userId) || latest.get(p.userId).at < p.at)) latest.set(p.userId, p) })
  const list = [...latest.values()]
    .map((p) => ({ ...p, user: state.users.find((u) => u.id === p.userId) }))
    .filter((p) => p.user && (!proj || proj.members?.some((m) => m.userId === p.userId)))
  if (!list.length) return null

  const jump = (p) => {
    const q = new URLSearchParams()
    if (p.view) q.set('view', p.view)
    if (p.item) q.set('item', p.item)
    q.set('at', Date.now().toString(36)) // bấm lại vẫn nhảy tới
    go(`${p.path}?${q}`)
    if (p.task) openTask(p.task)
  }
  return (
    <div className="presence" aria-label="Người đang online">
      {list.slice(0, 5).map((p) => (
        <button key={p.userId} type="button" className="presence-av" onClick={() => jump(p)} title={`${p.user.name} · đang ở ${placeName(p)}. Bấm để tới chỗ đó`} aria-label={`Tới chỗ ${p.user.name} đang làm`}>
          <Avatar user={p.user} size={30} />
          <i />
        </button>
      ))}
      {list.length > 5 && <span className="presence-more" title={list.slice(5).map((p) => p.user.name).join(', ')}>+{list.length - 5}</span>}
    </div>
  )
}
