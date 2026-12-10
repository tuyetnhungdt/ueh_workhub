import { useState } from 'react'
import * as L from 'lucide-react'
import { useStore } from '../data/store.jsx'

/* Form đặt / đổi mật khẩu. first = lần đăng nhập đầu (bắt buộc, thay cho mã kích hoạt). */
export function PasswordForm({ first = false, onDone }) {
  const store = useStore()
  const [p1, setP1] = useState('')
  const [p2, setP2] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [ok, setOk] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setErr('')
    if (p1.length < 8) return setErr('Mật khẩu cần ít nhất 8 ký tự.')
    if (p1 !== p2) return setErr('Hai lần nhập mật khẩu không khớp.')
    setBusy(true)
    try {
      await store.setPassword(p1)
      setOk(true)
      onDone?.()
    } catch (x) {
      const m = x.message || ''
      setErr(/same.*password|different from the old/i.test(m) ? 'Mật khẩu mới phải khác mật khẩu/mã kích hoạt cũ.' : /weak|at least/i.test(m) ? 'Mật khẩu quá yếu, hãy dùng dài hơn và có cả chữ lẫn số.' : m)
    } finally { setBusy(false) }
  }

  if (ok && !first) return <div className="callout info"><L.CircleCheck size={18} color="var(--teal-700)" style={{ flexShrink: 0 }} />Đã đổi mật khẩu. Lần sau đăng nhập bằng mật khẩu mới.</div>

  return (
    <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="field"><label>Mật khẩu mới</label><input className="input" type="password" autoComplete="new-password" required minLength={8} value={p1} onChange={(e) => setP1(e.target.value)} autoFocus /></div>
      <div className="field"><label>Nhập lại mật khẩu mới</label><input className="input" type="password" autoComplete="new-password" required minLength={8} value={p2} onChange={(e) => setP2(e.target.value)} /></div>
      <div className="small faint">Ít nhất 8 ký tự. Chỉ bạn biết mật khẩu này; quản trị không xem được.</div>
      {err && <div className="callout review"><L.CircleAlert size={18} color="var(--orange-600)" style={{ flexShrink: 0 }} />{err}</div>}
      <button className="btn primary" disabled={busy}>{busy ? 'Đang lưu…' : first ? 'Lưu mật khẩu & vào hệ thống' : 'Đổi mật khẩu'}</button>
    </form>
  )
}

/* Màn hình bắt buộc ở lần đăng nhập đầu */
export default function FirstPasswordScreen() {
  const store = useStore()
  return (
    <div className="login">
      <div className="login-art">
        <div style={{ position: 'relative', zIndex: 1 }}>
          <div style={{ background: '#fff', display: 'inline-block', padding: '10px 14px', borderRadius: 14 }}><img src="/ueh-logo.png" alt="UEH University" style={{ height: 44, display: 'block' }} /></div>
        </div>
        <h1 style={{ position: 'relative', zIndex: 1 }}>Chào mừng bạn<br /><em>đến với UEH WorkHub.</em></h1>
      </div>
      <div className="login-form">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h2 style={{ fontSize: 24, fontWeight: 800, margin: 0 }}>Đặt mật khẩu của bạn</h2>
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>Đây là lần đăng nhập đầu tiên. Hãy đặt mật khẩu riêng để thay cho mã kích hoạt; mã kích hoạt sẽ hết hiệu lực.</p>
          <PasswordForm first />
          <button type="button" className="btn ghost" onClick={() => store.logout()}>Đăng xuất</button>
        </div>
      </div>
    </div>
  )
}
