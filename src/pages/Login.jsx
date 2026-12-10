import { useState } from 'react'
import * as L from 'lucide-react'
import { useStore, HAS_SUPABASE } from '../data/store.jsx'
import { getRoleConfig, normalizeRole, USER_STATUS, ROLES } from '../data/rbac.js'
import { Avatar, Modal } from '../components/ui.jsx'
import { buildSeed, SEED_USERS } from '../data/seed.js'

// Đăng nhập nhanh: bấm vào tên là vào (mật khẩu chung đặt ở biến môi trường VITE_QUICK_LOGIN_KEY trên Vercel)
const QUICK_KEY = import.meta.env.VITE_QUICK_LOGIN_KEY

export default function Login() {
  const store = useStore()
  const quick = store.mode === 'supabase'
  const demoUsers = quick ? SEED_USERS : store.state?.users || buildSeed().users
  const [showForm, setShowForm] = useState(false)
  const quickLogin = async (u) => {
    setErr('')
    if (!QUICK_KEY) return setErr('Chưa cấu hình đăng nhập nhanh (biến VITE_QUICK_LOGIN_KEY). Dùng "Đăng nhập bằng email & mật khẩu".')
    setBusy(true)
    try { await store.signIn(u.email, QUICK_KEY) }
    catch (x) { setErr(/invalid login/i.test(x.message || '') ? `Tài khoản ${u.email} chưa được tạo hoặc đã đổi mật khẩu riêng. Hãy đăng nhập bằng email & mật khẩu.` : x.message) }
    finally { setBusy(false) }
  }
  const [tab, setTab] = useState('in')
  const [f, setF] = useState({ email: '', password: '', name: '', title: '' })
  const [info, setInfo] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [regModal, setRegModal] = useState(false)
  const [regForm, setRegForm] = useState({
    name: '',
    email: '',
    title: '',
    requestedRole: ROLES.PROGRAM_OFFICER,
    requestedProjectIds: ['p1'],
    note: '',
  })

  const submit = async (e) => {
    e.preventDefault()
    setErr(''); setInfo(''); setBusy(true)
    try {
      if (tab === 'in') await store.signIn(f.email.trim(), f.password)
      else {
        const r = await store.signUp(f.email.trim().toLowerCase(), f.password, f.name.trim(), f.title.trim())
        if (r.needsConfirm) { setInfo('Đăng ký thành công! Hãy mở email để xác nhận tài khoản, sau đó quay lại đăng nhập.'); setTab('in') }
      }
    } catch (x) {
      const m = x.message || ''
      setErr(/invalid login/i.test(m) ? 'Email hoặc mật khẩu không đúng.' : /not confirmed/i.test(m) ? 'Email chưa được xác nhận. Kiểm tra hộp thư (cả mục Spam).' : /already registered/i.test(m) ? 'Email này đã được đăng ký. Hãy đăng nhập.' : /signups not allowed/i.test(m) ? 'Hệ thống đang tạm khóa đăng ký mới.' : m)
    } finally { setBusy(false) }
  }

  const handleDemoRegister = (e) => {
    e.preventDefault()
    if (!regForm.name.trim() || !regForm.email.trim()) return
    const newUser = store.registerUser(regForm)
    setRegModal(false)
    store.loginAs(newUser.id)
  }

  return (
    <div className="login">
      <div className="login-art">
        <div style={{ position: 'relative', zIndex: 1 }}>
          <div style={{ background: '#fff', display: 'inline-block', padding: '10px 14px', borderRadius: 14 }}><img src="/ueh-logo.png" alt="UEH University" style={{ height: 44, display: 'block' }} /></div>
        </div>
        <h1 style={{ position: 'relative', zIndex: 1 }}>Điều phối công việc<br /><em>phân quyền rõ vai trò.</em></h1>
        <p style={{ position: 'relative', zIndex: 1 }}>UEH WorkHub tích hợp hệ thống phân quyền 4 vai trò: Quản lý dự án, Quản trị đào tạo, Điều phối viên và Giảng viên — kiểm soát truy cập và phê duyệt thành viên trước khi gán vào dự án.</p>
        <div className="login-feats">
          <div><L.ShieldCheck size={18} color="#ffb27a" />Phân quyền hệ thống 4 vai trò</div>
          <div><L.UserCheck size={18} color="#ffb27a" />Quy trình duyệt thành viên chờ phê duyệt</div>
          <div><L.FolderKanban size={18} color="#ffb27a" />Phân lập dữ liệu theo dự án</div>
          <div><L.BadgeCheck size={18} color="#ffb27a" />Quy trình gửi & phê duyệt công việc</div>
        </div>
      </div>
      <div className="login-form">
        {!quick || !showForm ? (
          <>
            <div className="row between" style={{ alignItems: 'flex-start' }}>
              <div>
                <h2 style={{ fontSize: 24, fontWeight: 800, margin: 0 }}>Chào mừng trở lại 👋</h2>
                <p className="muted" style={{ marginTop: 6, fontSize: 13 }}>
                  {quick ? 'Bấm vào tên của bạn để vào làm việc.' : 'Bản chạy trên máy (chưa nối Supabase): chọn tài khoản để đăng nhập.'}
                </p>
              </div>
              {!quick && <button
                type="button"
                className="btn sm"
                style={{ background: '#ecfdf5', color: '#047857', borderColor: '#a7f3d0', fontWeight: 600 }}
                onClick={() => setRegModal(true)}
              >
                <L.UserPlus size={14} />
                Đăng ký mới
              </button>}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 14, maxHeight: 480, overflowY: 'auto', paddingRight: 4 }}>
              {demoUsers.map((u) => {
                const roleCfg = getRoleConfig(u.role)
                const isPending = u.status === USER_STATUS.PENDING
                const isRejected = u.status === USER_STATUS.REJECTED

                return (
                  <button key={u.id} className="login-user" disabled={busy} onClick={() => (quick ? quickLogin(u) : store.loginAs(u.id))}>
                    <Avatar user={u} size={38} />
                    <span className="grow" style={{ textAlign: 'left' }}>
                      <div className="row" style={{ gap: 6, alignItems: 'center' }}>
                        <b>{u.name}</b>
                        {isPending && (
                          <span className="badge" style={{ background: '#fffbeb', color: '#b45309', border: '1px solid #fde68a', fontSize: 10 }}>
                            ⏳ Chờ duyệt
                          </span>
                        )}
                        {isRejected && (
                          <span className="badge" style={{ background: '#fee2e2', color: '#dc2626', fontSize: 10 }}>
                            Từ chối
                          </span>
                        )}
                      </div>
                      <div className="muted small">{u.title}</div>
                    </span>
                    <span
                      className="badge"
                      style={{
                        background: isPending ? '#fef3c7' : roleCfg.bg,
                        color: isPending ? '#92400e' : roleCfg.color,
                        border: `1px solid ${isPending ? '#fde68a' : roleCfg.borderColor}`,
                        fontSize: 10.5,
                        fontWeight: 600,
                      }}
                    >
                      {roleCfg.shortName}
                    </span>
                    <L.ChevronRight size={16} className="faint" />
                  </button>
                )
              })}
            </div>
            {quick && err && <div className="callout review" style={{ marginTop: 12 }}><L.CircleAlert size={18} color="var(--orange-600)" style={{ flexShrink: 0 }} />{err}</div>}
            {quick && <button type="button" className="btn ghost sm" style={{ marginTop: 12 }} onClick={() => { setShowForm(true); setErr('') }}>Đăng nhập bằng email & mật khẩu</button>}
          </>
        ) : (
          <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h2 style={{ fontSize: 24, fontWeight: 800 }}>Đăng nhập</h2>
            <button type="button" className="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={() => { setShowForm(false); setErr('') }}><L.ArrowLeft size={14} />Chọn tên để đăng nhập nhanh</button>
            {tab === 'up' && (
              <>
                <div className="grid2">
                  <div className="field"><label>Họ và tên *</label><input className="input" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
                  <div className="field"><label>Chức danh</label><input className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="VD: Giảng viên Rennes / Chuyên viên" /></div>
                </div>
                <div className="callout info"><L.ShieldCheck size={18} color="var(--teal-700)" style={{ flexShrink: 0 }} /><div>Tài khoản đăng ký mới sẽ ở trạng thái <b>Chờ duyệt</b>. Quản lý dự án sẽ xem xét và phân quyền dự án cho bạn.</div></div>
              </>
            )}
            <div className="field"><label>Email</label><input className="input" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
            <div className="field"><label>Mật khẩu</label><input className="input" type="password" autoComplete="current-password" required minLength={6} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></div>
            {info && <div className="callout info"><L.MailCheck size={18} color="var(--teal-700)" style={{ flexShrink: 0 }} />{info}</div>}
            {err && <div className="callout review"><L.CircleAlert size={18} color="var(--orange-600)" style={{ flexShrink: 0 }} />{err}</div>}
            <button className="btn primary" disabled={busy}>{busy ? 'Đang xử lý…' : 'Đăng nhập'}</button>
          </form>
        )}
      </div>

      {/* Modal đăng ký thành viên mới trong Demo */}
      {regModal && (
        <Modal
          title="Đăng ký tài khoản mới (Kiểm tra quy trình Chờ duyệt)"
          onClose={() => setRegModal(false)}
          footer={
            <>
              <button className="btn ghost" onClick={() => setRegModal(false)}>Hủy</button>
              <button className="btn primary" onClick={handleDemoRegister}>Gửi yêu cầu đăng ký</button>
            </>
          }
        >
          <form onSubmit={handleDemoRegister} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <p className="muted small">
              Tài khoản sau khi gửi sẽ ở trạng thái <b>Chờ duyệt</b>. Hệ thống sẽ tự động đăng nhập vào tài khoản này để bạn trải nghiệm màn hình Chờ duyệt, sau đó bạn có thể chuyển sang Quản lý dự án để duyệt.
            </p>
            <div className="grid2">
              <div className="field">
                <label>Họ và tên *</label>
                <input
                  className="input"
                  required
                  placeholder="VD: TS. Eric Dupont"
                  value={regForm.name}
                  onChange={(e) => setRegForm({ ...regForm, name: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Email liên hệ *</label>
                <input
                  className="input"
                  type="email"
                  required
                  placeholder="VD: eric.dupont@univ-rennes.fr"
                  value={regForm.email}
                  onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                />
              </div>
            </div>
            <div className="grid2">
              <div className="field">
                <label>Chức danh</label>
                <input
                  className="input"
                  placeholder="VD: Giảng viên Thỉnh giảng"
                  value={regForm.title}
                  onChange={(e) => setRegForm({ ...regForm, title: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Vai trò đề xuất</label>
                <select
                  className="select"
                  value={regForm.requestedRole}
                  onChange={(e) => setRegForm({ ...regForm, requestedRole: e.target.value })}
                >
                  <option value={ROLES.PROGRAM_OFFICER}>Điều phối viên</option>
                  <option value={ROLES.ACADEMIC_ADMIN}>Quản trị đào tạo</option>
                  <option value={ROLES.ASSISTANT}>Trợ lý dự án</option>
                  <option value={ROLES.MEMBER}>Thành viên dự án</option>
                </select>
              </div>
            </div>
            <div className="field">
              <label>Lý do đăng ký / Ghi chú</label>
              <input
                className="input"
                placeholder="VD: Tham gia giảng dạy đợt công tác học kỳ mới"
                value={regForm.note}
                onChange={(e) => setRegForm({ ...regForm, note: e.target.value })}
              />
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
