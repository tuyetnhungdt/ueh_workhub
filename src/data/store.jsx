import { setPeople, titled } from '../modules/schema.js'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { buildSeed, SEED_V } from './seed.js'
import { isRennesProject, applyMerges } from '../modules/ops.js'
import { LEGACY_CHECKLIST } from './rennesData.js'
import { DEFAULT_CATEGORIES, DEFAULT_TAGS, STATUS, uid, genCode, formatProjectCode, taskTitle } from '../lib/utils.js'
import { ROLES, USER_STATUS, normalizeRole, getRoleConfig } from './rbac.js'

const KINDS = ['users', 'projects', 'tasks', 'comments', 'activities', 'notifications', 'items', 'checklist', 'emailReminders']
const LS_KEY = 'ueh_workhub_v1'
const LS_USER = 'ueh_workhub_user'

const SB_URL = import.meta.env.VITE_SUPABASE_URL
const SB_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY
export const HAS_SUPABASE = !!(SB_URL && SB_KEY)
// Đã bỏ bản demo dữ liệu mẫu trên web: có Supabase thì luôn dùng dữ liệu thật. Không có Supabase (chạy local) → lưu trên trình duyệt.
try { localStorage.removeItem('ueh_force_demo') } catch {}
const FORCE_DEMO = false
export const MODE = HAS_SUPABASE && !FORCE_DEMO ? 'supabase' : 'demo'
export const enterDemo = () => { try { localStorage.setItem('ueh_force_demo', '1'); localStorage.removeItem('ueh_workhub_user') } catch {} ; location.hash = '/'; location.reload() }
export const exitDemo = () => { try { localStorage.removeItem('ueh_force_demo'); localStorage.removeItem('ueh_workhub_user') } catch {} ; location.hash = '/'; location.reload() }

const empty = () => Object.fromEntries(KINDS.map((k) => [k, []]))

function applyOps(state, ops) {
  const next = { ...state }
  for (const op of ops) {
    const list = next[op.kind] === state[op.kind] ? [...state[op.kind]] : next[op.kind]
    const idx = list.findIndex((x) => x.id === (op.data?.id ?? op.id))
    if (op.op === 'put') {
      if (idx >= 0) list[idx] = op.data
      else list.push(op.data)
    } else if (op.op === 'del' && idx >= 0) list.splice(idx, 1)
    next[op.kind] = list
  }
  return next
}

/* ---------------- Adapters ---------------- */
const localAdapter = {
  async load() {
    try {
      const raw = localStorage.getItem(LS_KEY)
      if (raw) {
        const st = JSON.parse(raw)
        if (st.projects) {
          st.projects.forEach((p) => {
            p.code = formatProjectCode(p.code)
            if (p.id === 'p3' && p.name && (p.name.includes('Quỹ Đầu tư Mạo hiểm tỉnh Gia Lai') || p.name.includes('Quỹ Đầu tư Mạo hiểm Gia Lai') || p.name.includes('Đề án Quỹ'))) {
              p.name = 'Đầu tư mạo hiểm Gia Lai'
            }
          })
        }
        if (st.users) {
          st.users.forEach((u) => {
            if (u.id === 'u1') {
              u.name = 'TS. Tô Công Nguyên Bảo'
              u.title = 'Quản lý dự án'
              u.email = 'baotcn@ueh.edu.vn'
              u.role = 'super_admin'
            } else if (u.id === 'u2') {
              u.name = 'ThS. Nguyễn Văn Thiện Tâm'
              u.title = 'Nhân sự chính'
              u.email = 'tamnvt@ueh.edu.vn'
            } else if (u.id === 'u3') {
              u.name = 'ThS. Hoàng Thị Phương Anh'
              u.title = 'Nhân sự chính'
              u.email = 'anhhtp@ueh.edu.vn'
            } else if (u.id === 'u4') {
              u.name = 'Đào Thị Tuyết Nhung'
              u.title = 'Trợ lý'
              u.role = 'assistant'
              u.email = 'tuyetnhungdt@ueh.edu.vn'
            } else if (['u8', 'u11'].includes(u.id) || u.role === 'assistant' || u.role === 'member') {
              u.title = 'Trợ lý'
            } else if (u.role === 'super_admin' || u.role === 'manager') {
              u.title = 'Quản lý dự án'
            } else {
              u.title = 'Nhân sự chính'
            }
          })
        }
        if (st.projects) {
          const p1 = st.projects.find((p) => p.id === 'p1')
          if (p1) {
            p1.members = [
              { userId: 'u1', role: 'manager' },
              { userId: 'u2', role: 'academic_admin' },
              { userId: 'u3', role: 'program_officer' },
              { userId: 'u4', role: 'assistant' },
            ]
          }
        }
        if (st.v === SEED_V) {
          const fresh = buildSeed()
          if (!st.items || !Array.isArray(st.items)) {
            st.items = fresh.items
          } else {
            const existingModKeys = new Set(st.items.map((x) => `${x.projectId}_${x.module}`))
            const missingItems = fresh.items.filter((x) => !existingModKeys.has(`${x.projectId}_${x.module}`))
            if (missingItems.length > 0) {
              st.items = [...st.items, ...missingItems]
            }
            // Đảm bảo các phân hệ luôn có đầy đủ dữ liệu phong phú, không bao giờ bị rỗng
            const coreModules = ['docs', 'students', 'sessions', 'exams', 'lecturers', 'trips', 'transfers', 'expenses', 'grades', 'tickets']
            coreModules.forEach((mod) => {
              const currentCount = st.items.filter((x) => x.projectId === 'p1' && x.module === mod).length
              const freshForMod = fresh.items.filter((x) => x.projectId === 'p1' && x.module === mod)
              if (currentCount === 0 || (mod === 'lecturers' && currentCount < 10)) {
                st.items = st.items.filter((x) => !(x.projectId === 'p1' && x.module === mod)).concat(freshForMod)
              }
            })
          }
          if (st.tasks && Array.isArray(st.tasks)) {
            const freshTasksMap = new Map(fresh.tasks.map((t) => [t.id, t]))
            st.tasks.forEach((t) => {
              if (freshTasksMap.has(t.id)) {
                const ft = freshTasksMap.get(t.id)
                if (ft.parentId) t.parentId = ft.parentId
              }
              // Safety net: đảm bảo mọi công việc thuộc dự án p1 đều được gắn vào đúng nhóm việc / stream
              if (t.projectId === 'p1' && !t.isStream && (!t.parentId || !freshTasksMap.has(t.parentId)) && t.categoryId) {
                const catNum = parseInt(t.categoryId.replace(/\D/g, ''), 10) || 1
                t.parentId = 's' + String((catNum - 1) * 4 + 1).padStart(2, '0')
              }
            })
          }
          return st
        }
      }
    } catch {}
    return buildSeed()
  },
  saveState(state) {
    try { localStorage.setItem(LS_KEY, JSON.stringify(state)) } catch {}
  },
  subscribe(onState) {
    const h = (e) => {
      if (e.key === LS_KEY && e.newValue) {
        try { onState(JSON.parse(e.newValue)) } catch {}
      }
    }
    window.addEventListener('storage', h)
    return () => window.removeEventListener('storage', h)
  },
}

let sbClient = null
export async function getSupabase() {
  if (!sbClient) {
    const { createClient } = await import('@supabase/supabase-js')
    sbClient = createClient(SB_URL, SB_KEY)
  }
  return sbClient
}

let lastSeen = '' // updated_at mới nhất đã nhận (để hỏi máy chủ chỉ phần mới hơn)
const bumpSeen = (rows) => { for (const r of rows) if (r.updated_at && r.updated_at > lastSeen) lastSeen = r.updated_at }
const supabaseAdapter = {
  async load() {
    const sb = await getSupabase()
    const { data, error } = await sb.from('records').select('kind,id,data,updated_at')
    if (error) throw error
    const st = empty()
    for (const r of data) if (st[r.kind]) st[r.kind].push(r.data)
    bumpSeen(data)
    return st
  },
  // chỉ lấy bản ghi mới/đổi từ lần trước (nhẹ, gọi mỗi vài giây). Không phát hiện được bản ghi bị xóa → có tải lại toàn bộ định kỳ.
  async loadSince() {
    if (!lastSeen) return []
    const sb = await getSupabase()
    const { data, error } = await sb.from('records').select('kind,id,data,updated_at').gt('updated_at', lastSeen).order('updated_at').limit(500)
    if (error) throw error
    bumpSeen(data)
    return data.filter((r) => KINDS.includes(r.kind)).map((r) => ({ op: 'put', kind: r.kind, data: r.data }))
  },
  async persistOps(ops) {
    const sb = await getSupabase()
    const puts = ops.filter((o) => o.op === 'put').map((o) => ({ kind: o.kind, id: o.data.id, data: o.data, updated_at: new Date().toISOString() }))
    const fails = []
    if (puts.length) {
      const { error } = await sb.from('records').upsert(puts)
      if (error) fails.push(error.message)
    }
    // Xóa: Supabase không báo lỗi khi bị chặn quyền (chỉ xóa 0 dòng) → kiểm tra bản ghi còn tồn tại không
    const dels = ops.filter((o) => o.op === 'del')
    await Promise.all(dels.map(async (o) => {
      const { error, count } = await sb.from('records').delete({ count: 'exact' }).match({ kind: o.kind, id: o.id })
      if (error) { fails.push(error.message); return }
      if (!count) {
        const { data } = await sb.from('records').select('id').match({ kind: o.kind, id: o.id }).limit(1)
        if (data?.length) fails.push(`không có quyền xóa ${o.kind}/${o.id}`)
      }
    }))
    if (fails.length) throw new Error(fails[0])
  },
  subscribeOps(onOps) {
    let ch
    getSupabase().then((sb) => {
      ch = sb
        .channel('records-rt')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'records' }, (p) => {
          if (p.eventType === 'DELETE') onOps([{ op: 'del', kind: p.old.kind, id: p.old.id }])
          else onOps([{ op: 'put', kind: p.new.kind, data: p.new.data }])
        })
        .subscribe((status) => { if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') onOps(null) })
    })
    return () => ch && sbClient.removeChannel(ch)
  },
}

const adapter = MODE === 'supabase' ? supabaseAdapter : localAdapter

/* ---------------- Store ---------------- */
const Ctx = createContext(null)
export const useStore = () => useContext(Ctx)

/* ---------- Nhật ký theo từng trường + phiên bản lịch giảng ---------- */
const NO_TRACK = new Set(['updatedAt', 'updatedBy', 'createdAt', 'createdBy', 'fieldAt', 'id', 'projectId', 'module', 'version', 'uehConfirmedV', 'rennesConfirmedV'])
const brief = (v) => {
  if (v == null || v === '') return '—'
  if (Array.isArray(v)) return v.length ? v.map((x) => (x && typeof x === 'object' ? x.name || x.text || '' : String(x))).filter(Boolean).slice(0, 4).join(', ') + (v.length > 4 ? ` (+${v.length - 4})` : '') : '—'
  if (typeof v === 'object') return JSON.stringify(v).slice(0, 80)
  const t = String(v)
  return t.length > 90 ? t.slice(0, 90) + '…' : t
}
export function diffItem(old, rec) {
  if (!old) return []
  const out = []
  for (const k of new Set([...Object.keys(old), ...Object.keys(rec)])) {
    if (NO_TRACK.has(k)) continue
    if (JSON.stringify(old[k] ?? '') === JSON.stringify(rec[k] ?? '')) continue
    out.push({ k, from: brief(old[k]), to: brief(rec[k]) })
  }
  return out
}
const SESSION_SCHEDULE = ['date', 'start', 'end', 'room']
// Ghi thời điểm sửa từng ô (để báo tệp đã cũ); lịch giảng: đổi giờ/phòng → lên phiên bản mới, hai bên xác nhận lại
function stampItem(old, rec, at) {
  const changed = diffItem(old, rec).map((c) => c.k)
  if (changed.length) { rec.fieldAt = { ...(old?.fieldAt || {}) }; changed.forEach((k) => { rec.fieldAt[k] = at }) }
  if (rec.module === 'sessions') {
    if (!rec.version) rec.version = 1
    if (old && changed.some((k) => SESSION_SCHEDULE.includes(k))) {
      rec.version = (old.version || 1) + 1
      if (!changed.includes('uehConfirmed')) rec.uehConfirmed = 'Chưa xác nhận'
      if (!changed.includes('rennesConfirmed')) rec.rennesConfirmed = 'Chưa xác nhận'
    }
    if (rec.uehConfirmed === 'Đã xác nhận' && (changed.includes('uehConfirmed') || !rec.uehConfirmedV)) rec.uehConfirmedV = rec.version
    if (rec.rennesConfirmed === 'Đã xác nhận' && (changed.includes('rennesConfirmed') || !rec.rennesConfirmedV)) rec.rennesConfirmedV = rec.version
  }
  return rec
}

export function StoreProvider({ children }) {
  const [state, setState] = useState(null)
  useMemo(() => setPeople(state?.items), [state?.items])
  const [error, setError] = useState(null)
  const [meId, setMeId] = useState(() => (MODE === 'demo' ? localStorage.getItem(LS_USER) : null))
  const [authReady, setAuthReady] = useState(MODE === 'demo')
  // Tài khoản tạo sẵn bằng mã kích hoạt → bắt buộc đặt mật khẩu riêng ở lần đăng nhập đầu
  const [mustSetPassword, setMustSetPassword] = useState(false)
  const stateRef = useRef(state)
  stateRef.current = state

  // auth (supabase)
  useEffect(() => {
    if (MODE !== 'supabase') return
    let sub
    getSupabase().then(async (sb) => {
      const { data } = await sb.auth.getSession()
      const apply = (session) => {
        setMeId(session?.user?.id ?? null)
        setMustSetPassword(!!session?.user?.user_metadata?.must_change_password)
      }
      apply(data.session)
      setAuthReady(true)
      sub = sb.auth.onAuthStateChange((_e, session) => apply(session)).data.subscription
    })
    return () => sub?.unsubscribe()
  }, [])

  // load data
  useEffect(() => {
    if (!authReady) return
    if (MODE === 'supabase' && !meId) return
    adapter.load().then(setState).catch((e) => setError(e.message || String(e)))
  }, [authReady, meId])

  useEffect(() => {
    if (adapter.subscribe) return adapter.subscribe((s) => setState(s))
    if (adapter.subscribeOps && meId) {
      const reload = () => { if (!pending.current) adapter.load().then(setState).catch(() => {}) }
      const off = adapter.subscribeOps((ops) => {
        if (!ops) { reload(); return } // kênh realtime lỗi/mất kết nối → tải lại toàn bộ
        // Vừa được thêm vào dự án mới → tải lại để nhận toàn bộ công việc của dự án đó
        const known = stateRef.current?.projects || []
        if (ops.some((o) => o.kind === 'projects' && o.op === 'put' && !known.some((p) => p.id === o.data.id))) adapter.load().then(setState)
        else setState((s) => (s ? applyOps(s, ops) : s))
      })
      // dự phòng khi realtime chưa bật/bị ngắt: mỗi 5 giây lấy phần mới đổi, khi quay lại tab thì tải lại toàn bộ
      const onVis = () => { if (document.visibilityState === 'visible') reload() }
      document.addEventListener('visibilitychange', onVis)
      let tick = 0
      const timer = setInterval(() => {
        if (document.visibilityState !== 'visible' || pending.current) return
        tick++
        if (tick % 12 === 0) reload() // mỗi ~60 giây tải lại toàn bộ để nhận cả các bản ghi bị xóa
        else adapter.loadSince?.().then((ops) => { if (ops.length && !pending.current) setState((s) => (s ? applyOps(s, ops) : s)) }).catch(() => {})
      }, 5000)
      return () => { off?.(); document.removeEventListener('visibilitychange', onVis); clearInterval(timer) }
    }
  }, [meId])

  useEffect(() => {
    if (state && adapter.saveState) adapter.saveState(state)
  }, [state])

  const pending = useRef(0) // số thao tác đang ghi lên máy chủ (không tải đè trạng thái khi đang ghi)
  const dispatch = useCallback((ops) => {
    setState((s) => applyOps(s, ops))
    const job = adapter.persistOps?.(ops)
    if (!job?.then) return
    pending.current++
    job.catch((e) => {
      console.error(e)
      // máy chủ từ chối/lỗi: trả giao diện về đúng dữ liệu thật và báo người dùng
      window.dispatchEvent(new CustomEvent('ueh:sync-error', { detail: e?.message || String(e) }))
      return adapter.load().then(setState).catch(() => {})
    }).finally(() => { pending.current-- })
  }, [])

  const me = state?.users.find((u) => u.authId === meId || u.id === meId) || null
  const myId = me?.id
  const linking = useRef(false)

  // supabase: liên kết tài khoản đăng nhập với hồ sơ nhân sự (do quản trị khai báo trước theo email)
  useEffect(() => {
    if (MODE !== 'supabase' || !state || !meId || me || linking.current) return
    linking.current = true
    getSupabase().then(async (sb) => {
      const { data } = await sb.auth.getUser()
      const email = (data.user?.email || '').toLowerCase()
      const pre = state.users.find((u) => !u.authId && (u.email || '').toLowerCase() === email)
      if (pre) dispatch([{ op: 'put', kind: 'users', data: { ...pre, authId: meId } }])
      else dispatch([{ op: 'put', kind: 'users', data: { id: uid('u'), authId: meId, name: data.user?.user_metadata?.name || email.split('@')[0], email, role: 'member', title: data.user?.user_metadata?.title || 'Thành viên', color: ['#03616a', '#d4712f', '#2563eb', '#7c3aed', '#0891b2', '#db2777', '#16a34a', '#ca8a04'][state.users.length % 8] } }])
    }).finally(() => { linking.current = false })
  }, [state, meId, me, dispatch])

  const api = useMemo(() => {
    const S = () => stateRef.current
    const now = () => new Date().toISOString()
    const userName = (id) => S().users.find((u) => u.id === id)?.name || 'Ai đó'
    const act = (projectId, taskId, text, extra = {}) => ({ op: 'put', kind: 'activities', data: { id: uid('a'), projectId, taskId, userId: myId, text, createdAt: now(), ...extra } })
    const notify = (userIds, projectId, taskId, text) =>
      [...new Set(userIds)].filter((u) => u && u !== myId).map((userId) => ({ op: 'put', kind: 'notifications', data: { id: uid('n'), userId, projectId, taskId, text, read: false, createdAt: now() } }))
    const projectManagers = (pid) => (S().projects.find((p) => p.id === pid)?.members || []).filter((m) => m.role === 'manager').map((m) => m.userId)

    return {
      // demo auth
      loginAs(id) { localStorage.setItem(LS_USER, id); setMeId(id) },
      async logout() {
        if (MODE === 'supabase') { const sb = await getSupabase(); await sb.auth.signOut() }
        else localStorage.removeItem(LS_USER)
        setMeId(null)
      },
      async setPassword(password) {
        const sb = await getSupabase()
        const { error } = await sb.auth.updateUser({ password, data: { must_change_password: false } })
        if (error) throw error
        setMustSetPassword(false)
      },
      async signIn(email, password) { const sb = await getSupabase(); const { error } = await sb.auth.signInWithPassword({ email, password }); if (error) throw error },
      async signUp(email, password, name, title) {
        const sb = await getSupabase()
        const { data, error } = await sb.auth.signUp({ email, password, options: { data: { name, title }, emailRedirectTo: window.location.origin } })
        if (error) throw error
        return { needsConfirm: !data.session }
      },
      async joinProject(code) {
        const c = code.trim().toUpperCase()
        if (MODE === 'supabase') {
          const sb = await getSupabase()
          const { data, error } = await sb.rpc('join_project', { p_code: c })
          if (error) throw new Error(/không đúng|not found/i.test(error.message) ? 'Mã dự án không đúng.' : error.message)
          const fresh = await adapter.load()
          setState(fresh)
          const p = fresh.projects.find((x) => x.id === data)
          if (p) dispatch([act(p.id, null, 'tham gia dự án bằng mã mời'), ...notify(p.members.filter((m) => m.role === 'manager').map((m) => m.userId), p.id, null, `${userName(myId)} đã tham gia dự án “${p.name}”`)])
          return data
        }
        const p = S().projects.find((x) => (x.joinCode || '').toUpperCase() === c)
        if (!p) throw new Error('Mã dự án không đúng.')
        if (!p.members.some((m) => m.userId === myId)) {
          dispatch([
            { op: 'put', kind: 'projects', data: { ...p, members: [...p.members, { userId: myId, role: 'member' }] } },
            act(p.id, null, 'tham gia dự án bằng mã mời'),
            ...notify(projectManagers(p.id), p.id, null, `${userName(myId)} đã tham gia dự án “${p.name}”`),
          ])
        }
        return p.id
      },
      regenerateCode(projectId) {
        const p = S().projects.find((x) => x.id === projectId)
        dispatch([{ op: 'put', kind: 'projects', data: { ...p, joinCode: genCode() } }, act(projectId, null, 'tạo mã tham gia mới (mã cũ hết hiệu lực)')])
      },
      resetDemo() { localStorage.removeItem(LS_KEY); setState(buildSeed()) },

      addUser({ name, email, title, role = ROLES.PROGRAM_OFFICER, status = USER_STATUS.ACTIVE }) {
        const colors = ['#03616a', '#d4712f', '#2563eb', '#7c3aed', '#0891b2', '#db2777', '#16a34a', '#ca8a04']
        const data = { id: uid('u'), name, email, title, role, status, color: colors[S().users.length % colors.length] }
        dispatch([{ op: 'put', kind: 'users', data }])
        return data
      },
      updateUser(id, patch) {
        const u = S().users.find((x) => x.id === id)
        dispatch([{ op: 'put', kind: 'users', data: { ...u, ...patch } }])
      },

      /* ---------- RBAC: Quản lý đăng ký & Phân quyền dự án ---------- */
      approveUserRegistration(userId, { role, projectIds = [], projectRoles = {} }) {
        const u = S().users.find((x) => x.id === userId)
        if (!u) return
        const normalizedRole = role || u.requestedRole || ROLES.PROGRAM_OFFICER
        const userPatch = {
          ...u,
          role: normalizedRole,
          status: USER_STATUS.ACTIVE,
          approvedAt: now(),
          approvedBy: myId,
          rejectionReason: null,
        }
        const ops = [{ op: 'put', kind: 'users', data: userPatch }]

        // Gán dự án (UserProjectMapping): cập nhật members của các project kèm vai trò riêng cho từng dự án
        const allProjects = S().projects || []
        allProjects.forEach((p) => {
          const shouldBeIn = projectIds.includes(p.id)
          const isCurrentlyIn = p.members.some((m) => m.userId === userId)
          const assignedRole = projectRoles[p.id] || (normalizedRole === ROLES.SUPER_ADMIN ? 'manager' : normalizedRole)

          if (shouldBeIn) {
            const nextMembers = isCurrentlyIn
              ? p.members.map((m) => (m.userId === userId ? { ...m, role: assignedRole } : m))
              : [...p.members, { userId, role: assignedRole }]
            ops.push({
              op: 'put',
              kind: 'projects',
              data: { ...p, members: nextMembers },
            })
            if (!isCurrentlyIn) {
              const roleTitle = getRoleConfig(assignedRole, p)?.viName || assignedRole
              ops.push(act(p.id, null, `thêm thành viên đã duyệt ${u.name} vào dự án (${roleTitle})`))
            }
          } else if (!shouldBeIn && isCurrentlyIn) {
            ops.push({
              op: 'put',
              kind: 'projects',
              data: { ...p, members: p.members.filter((m) => m.userId !== userId) },
            })
          }
        })

        // Gửi thông báo đến user được duyệt
        const firstPid = projectIds[0] || 'p1'
        ops.push({
          op: 'put',
          kind: 'notifications',
          data: {
            id: uid('n'),
            userId,
            projectId: firstPid,
            text: `Tài khoản của bạn đã được Super Admin (${userName(myId)}) phê duyệt với vai trò chính ${getRoleConfig(normalizedRole).viName}.`,
            read: false,
            createdAt: now(),
          },
        })
        dispatch(ops)
      },

      rejectUserRegistration(userId, reason = 'Chưa đủ điều kiện tham gia dự án') {
        const u = S().users.find((x) => x.id === userId)
        if (!u) return
        const userPatch = {
          ...u,
          status: USER_STATUS.REJECTED,
          rejectionReason: reason,
          rejectedAt: now(),
          rejectedBy: myId,
        }
        const ops = [{ op: 'put', kind: 'users', data: userPatch }]
        // Xóa user khỏi các dự án nếu có
        const allProjects = S().projects || []
        allProjects.forEach((p) => {
          if (p.members.some((m) => m.userId === userId)) {
            ops.push({
              op: 'put',
              kind: 'projects',
              data: { ...p, members: p.members.filter((m) => m.userId !== userId) },
            })
          }
        })
        dispatch(ops)
      },

      registerUser({ name, email, title, requestedRole = ROLES.PROGRAM_OFFICER, requestedProjectIds = ['p1'], note = '' }) {
        const colors = ['#03616a', '#d4712f', '#2563eb', '#7c3aed', '#0891b2', '#db2777', '#16a34a', '#ca8a04']
        const id = uid('u')
        const data = {
          id,
          name,
          email,
          title,
          role: requestedRole,
          status: USER_STATUS.PENDING,
          requestedRole,
          requestedProjectIds,
          note,
          registeredAt: now(),
          color: colors[S().users.length % colors.length],
        }
        const adminIds = S().users.filter((u) => normalizeRole(u.role) === ROLES.SUPER_ADMIN).map((u) => u.id)
        dispatch([
          { op: 'put', kind: 'users', data },
          ...notify(adminIds, requestedProjectIds[0] || 'p1', null, `Nhân sự mới "${name}" vừa gửi yêu cầu tham gia dự án (chờ duyệt).`),
        ])
        return data
      },

      setUserProjects(userId, projectIds = [], projectRoles = {}) {
        const ops = []
        const u = S().users.find((x) => x.id === userId)
        if (!u) return
        const allProjects = S().projects || []
        allProjects.forEach((p) => {
          const shouldBeIn = projectIds.includes(p.id)
          const currentMember = p.members.find((m) => m.userId === userId)
          const roleForProject = projectRoles[p.id] || currentMember?.role || (u.role === ROLES.SUPER_ADMIN ? 'manager' : u.role) || 'member'

          if (shouldBeIn) {
            const nextMembers = currentMember
              ? p.members.map((m) => (m.userId === userId ? { ...m, role: roleForProject } : m))
              : [...p.members, { userId, role: roleForProject }]
            ops.push({
              op: 'put',
              kind: 'projects',
              data: { ...p, members: nextMembers },
            })
          } else if (!shouldBeIn && currentMember) {
            ops.push({
              op: 'put',
              kind: 'projects',
              data: { ...p, members: p.members.filter((m) => m.userId !== userId) },
            })
          }
        })
        if (ops.length) dispatch(ops)
      },

      createProject({ name, code, description, color, startDate, endDate, memberIds = [], useDefaultCategories = true, modulesConfig }) {
        const id = uid('p')
        const members = [{ userId: myId, role: 'manager' }, ...memberIds.filter((m) => m !== myId).map((userId) => ({ userId, role: 'member' }))]
        const data = {
          id, name, code, description, color: color || '#03616a', startDate, endDate, createdBy: myId, createdAt: now(), members,
          categories: useDefaultCategories ? DEFAULT_CATEGORIES.map((c) => ({ ...c })) : [{ id: uid('c'), no: '01', name: 'Chung', icon: 'FolderKanban' }],
          tags: DEFAULT_TAGS.map((t) => ({ ...t })),
          joinCode: genCode(),
          modulesConfig: modulesConfig || [],
        }
        dispatch([
          { op: 'put', kind: 'projects', data },
          act(id, null, `tạo dự án “${name}”`),
          ...notify(memberIds, id, null, `${userName(myId)} thêm bạn vào dự án “${name}”`),
        ])
        return id
      },
      updateProject(id, patch) {
        const p = S().projects.find((x) => x.id === id)
        dispatch([{ op: 'put', kind: 'projects', data: { ...p, ...patch } }, act(id, null, `cập nhật thông tin dự án`)])
      },

      /* ---------- Resend Email Dispatch & Milestone Reminders ---------- */
      createEmailReminder(reminderData) {
        const id = uid('er')
        const data = {
          id,
          status: 'pending_review',
          createdAt: now(),
          createdBy: myId,
          ...reminderData,
        }
        const ops = [{ op: 'put', kind: 'emailReminders', data }]
        if (data.assignedTo && data.assignedTo !== myId) {
          ops.push({
            op: 'put',
            kind: 'notifications',
            data: {
              id: uid('n'),
              userId: data.assignedTo,
              projectId: data.projectId || 'p1',
              reminderId: id,
              text: `📧 [Duyệt gửi Email]: ${data.title}`,
              read: false,
              createdAt: now(),
            },
          })
        }
        dispatch(ops)
        return id
      },

      sendEmailReminder(reminderId, { to, from, cc, bcc, subject, html, resendId, sentBy }) {
        const r = (S().emailReminders || []).find((x) => x.id === reminderId)
        if (!r) return
        const updated = {
          ...r,
          status: 'sent',
          sentAt: now(),
          sentBy: sentBy || myId,
          resendId,
          preDraft: {
            to,
            from,
            cc,
            bcc,
            subject,
            html,
          },
        }
        const ops = [
          { op: 'put', kind: 'emailReminders', data: updated },
          act(r.projectId, null, `duyệt gửi email "${subject}" đến ${to} qua Resend (ID: ${resendId})`),
        ]
        // Đánh dấu notification liên quan là đã đọc
        const notifs = (S().notifications || []).filter((n) => n.reminderId === reminderId && !n.read)
        notifs.forEach((n) => {
          ops.push({ op: 'put', kind: 'notifications', data: { ...n, read: true } })
        })
        dispatch(ops)
      },

      dismissEmailReminder(reminderId) {
        const r = (S().emailReminders || []).find((x) => x.id === reminderId)
        if (!r) return
        dispatch([{ op: 'put', kind: 'emailReminders', data: { ...r, status: 'dismissed' } }])
      },

      scanMilestonesAndCreateReminders(projectId = 'p1') {
        const st = S()
        const items = st.items || []
        const currentReminders = st.emailReminders || []
        const ops = []
        let count = 0

        // 1. Quét giảng viên chưa gửi điểm
        const lecturers = items.filter((x) => x.projectId === projectId && x.module === 'lecturers')
        lecturers.forEach((lec) => {
          if (lec.gradesSent === 'Chưa gửi điểm' && !currentReminders.some((r) => r.targetLecturer === lec.fullName && r.type === 'grade_reminder' && r.status === 'pending_review')) {
            const rid = uid('er')
            count++
            ops.push({
              op: 'put',
              kind: 'emailReminders',
              data: {
                id: rid,
                projectId,
                type: 'grade_reminder',
                title: `Nhắc hạn nộp bảng điểm học phần ${lec.courses || 'chuyên ngành'} - ${titled(lec.fullName)}`,
                triggerReason: `Học phần do ${titled(lec.fullName)} phụ trách hiện ở trạng thái "Chưa gửi điểm". Cần gửi email nhắc nộp điểm chính thức.`,
                targetLecturer: lec.fullName,
                lecturerEmail: lec.email || 'lecturer@univ-rennes.fr',
                courseName: lec.courses || 'Học phần Rennes',
                className: lec.cohorts || 'K51 · FBDPF1',
                deadline: '18/11/2026',
                assignedTo: 'u2',
                status: 'pending_review',
                createdAt: now(),
                preDraft: {
                  from: 'Khoa Tài chính UEH <taichinh@ueh.edu.vn>',
                  to: lec.email || 'lecturer@univ-rennes.fr',
                  cc: 'academic.rennes@ueh.edu.vn, tamnvt@ueh.edu.vn',
                  bcc: '',
                  subject: `[Khoa Tài chính UEH] Nhắc hạn nộp bảng điểm học phần ${lec.courses || ''}`,
                },
              },
            })
          }
        })

        // 2. Quét đoàn công tác sắp đến
        const trips = items.filter((x) => x.projectId === projectId && x.module === 'trips' && x.status !== 'Hủy')
        trips.forEach((trip) => {
          if (trip.arriveAt && !currentReminders.some((r) => r.type === 'flight_pickup_reminder' && r.targetLecturer === trip.lecturer && r.status === 'pending_review')) {
            const rid = uid('er')
            count++
            ops.push({
              op: 'put',
              kind: 'emailReminders',
              data: {
                id: rid,
                projectId,
                type: 'flight_pickup_reminder',
                title: `Xác nhận chuyến bay & xe đón tiễn ${titled(trip.lecturer)}`,
                triggerReason: `Chuyến bay ${trip.outFlight || 'đến TP.HCM'} của ${titled(trip.lecturer)} sắp diễn ra. Cần gửi email xác nhận xe đón tiễn tại sân bay và khách sạn.`,
                targetLecturer: trip.lecturer,
                lecturerEmail: 'franck.martin@univ-rennes.fr',
                courseName: trip.course || 'Học phần giảng dạy',
                className: trip.className || 'K51 · FBDPF1',
                deadline: trip.teachFrom || '05/12/2026',
                assignedTo: 'u5',
                status: 'pending_review',
                createdAt: now(),
                preDraft: {
                  from: 'Khoa Tài chính UEH – Hậu cần <taichinh@ueh.edu.vn>',
                  to: 'franck.martin@univ-rennes.fr',
                  cc: 'thanhtung@ueh.demo',
                  bcc: '',
                  subject: `[Khoa Tài chính UEH] Thông tin Đón tiễn Sân bay Tân Sơn Nhất & Khách sạn - ${titled(trip.lecturer)}`,
                },
              },
            })
          }
        })

        if (ops.length) dispatch(ops)
        return count
      },
      deleteProject(id) {
        const st = S()
        dispatch([
          { op: 'del', kind: 'projects', id },
          ...st.tasks.filter((t) => t.projectId === id).map((t) => ({ op: 'del', kind: 'tasks', id: t.id })),
        ])
      },
      setMember(projectId, userId, role) {
        const p = S().projects.find((x) => x.id === projectId)
        if (!p) return
        const exists = p.members.some((m) => m.userId === userId)
        const members = exists ? p.members.map((m) => (m.userId === userId ? { ...m, role } : m)) : [...p.members, { userId, role }]
        const roleName = getRoleConfig(role, p)?.viName || role
        dispatch([
          { op: 'put', kind: 'projects', data: { ...p, members } },
          act(projectId, null, exists ? `đổi vai trò của ${userName(userId)} thành “${roleName}”` : `thêm ${userName(userId)} vào dự án với vai trò “${roleName}”`),
          ...(exists ? [] : notify([userId], projectId, null, `${userName(myId)} thêm bạn vào dự án “${p.name}”`)),
        ])
      },
      removeMember(projectId, userId) {
        const p = S().projects.find((x) => x.id === projectId)
        dispatch([{ op: 'put', kind: 'projects', data: { ...p, members: p.members.filter((m) => m.userId !== userId) } }, act(projectId, null, `xóa ${userName(userId)} khỏi dự án`)])
      },
      saveCategories(projectId, categories) {
        const p = S().projects.find((x) => x.id === projectId)
        dispatch([{ op: 'put', kind: 'projects', data: { ...p, categories } }, act(projectId, null, 'cập nhật danh sách hạng mục')])
      },

      createTask(input) {
        const data = {
          id: uid('t'), description: '', checklist: [], priority: 'medium', status: 'todo', assigneeIds: [], tagIds: [], parentId: null,
          ...input, createdBy: myId, createdAt: now(), updatedAt: now(), completedAt: null,
        }
        const names = data.assigneeIds.map(userName).join(', ')
        dispatch([
          { op: 'put', kind: 'tasks', data },
          act(data.projectId, data.id, `giao “${data.title}”${names ? ' cho ' + names : ''}`),
          ...notify(data.assigneeIds, data.projectId, data.id, `${userName(myId)} giao cho bạn “${data.title}”`),
        ])
        return data.id
      },
      updateTask(id, patch, opts = {}) {
        const t = S().tasks.find((x) => x.id === id)
        if (!t) return
        const next = { ...t, ...patch, updatedAt: now() }
        const ops = [{ op: 'put', kind: 'tasks', data: next }]
        const me_ = userName(myId)
        if (patch.status && patch.status !== t.status) {
          next.completedAt = patch.status === 'done' ? now() : null
          let text = `chuyển “${taskTitle(t)}” sang ${STATUS[patch.status].label}`
          let ntext = `${me_} chuyển “${taskTitle(t)}” sang ${STATUS[patch.status].label}`
          let targets = [...t.assigneeIds, t.createdBy]
          if (patch.status === 'review') { text = `gửi duyệt “${taskTitle(t)}”`; ntext = `${me_} gửi duyệt “${taskTitle(t)}”`; targets = [t.createdBy, ...projectManagers(t.projectId)] }
          if (patch.status === 'done' && t.status === 'review') { text = `duyệt hoàn thành “${taskTitle(t)}”`; ntext = `${me_} đã duyệt hoàn thành “${taskTitle(t)}”` }
          if (opts.returnNote) { text = `yêu cầu chỉnh sửa “${taskTitle(t)}”`; ntext = `${me_} yêu cầu chỉnh sửa “${taskTitle(t)}”: ${opts.returnNote}` }
          ops.push(act(t.projectId, id, text), ...notify(targets, t.projectId, id, ntext))
          if (opts.returnNote) ops.push({ op: 'put', kind: 'comments', data: { id: uid('cm'), taskId: id, projectId: t.projectId, userId: myId, text: '↩ Yêu cầu chỉnh sửa: ' + opts.returnNote, createdAt: now() } })
        }
        if (patch.assigneeIds) {
          const added = patch.assigneeIds.filter((a) => !t.assigneeIds.includes(a))
          if (added.length) ops.push(act(t.projectId, id, `giao “${taskTitle(t)}” cho ${added.map(userName).join(', ')}`), ...notify(added, t.projectId, id, `${me_} giao cho bạn “${taskTitle(t)}”`))
        }
        if (patch.dueDate && patch.dueDate !== t.dueDate) {
          ops.push(act(t.projectId, id, `đổi hạn “${taskTitle(t)}” thành ${patch.dueDate.split('-').reverse().join('/')}`), ...notify(t.assigneeIds, t.projectId, id, `${me_} đổi hạn “${taskTitle(t)}”`))
        }
        if (opts.logText) ops.push(act(t.projectId, id, opts.logText))
        next.completedAt = next.status === 'done' ? next.completedAt || now() : null
        dispatch(ops)
      },
      startRun(streamId, { title, dueDate, startDate, assigneeIds, priority }) {
        const st = S().tasks.find((x) => x.id === streamId)
        const rid = uid('t')
        const data = {
          id: rid, projectId: st.projectId, categoryId: st.categoryId, parentId: st.id, title, description: '',
          assigneeIds: assigneeIds?.length ? assigneeIds : st.ownerId ? [st.ownerId] : (() => { const o = S().projects.find((p) => p.id === st.projectId)?.categories.find((c) => c.id === st.categoryId)?.ownerId; return o ? [o] : [] })(), priority: priority || 'medium', status: 'todo',
          startDate: startDate || null, dueDate: dueDate || null, tagIds: st.tagIds || [],
          checklist: (st.sop || []).map((text, k) => ({ id: rid + 'c' + k, text, done: false })),
          createdBy: myId, createdAt: now(), updatedAt: now(), completedAt: null,
        }
        dispatch([
          { op: 'put', kind: 'tasks', data },
          act(st.projectId, rid, `mở đợt “${title}” của đầu việc “${st.title}”`),
          ...notify(data.assigneeIds, st.projectId, rid, `${userName(myId)} giao cho bạn “${title}” (${st.title})`),
        ])
        return rid
      },
      deleteTask(id) {
        const st = S()
        const t = st.tasks.find((x) => x.id === id)
        const ids = [id]
        for (let i = 0; i < ids.length; i++) st.tasks.filter((x) => x.parentId === ids[i]).forEach((x) => ids.push(x.id))
        dispatch([
          ...ids.map((x) => ({ op: 'del', kind: 'tasks', id: x })),
          ...st.comments.filter((c) => ids.includes(c.taskId)).map((c) => ({ op: 'del', kind: 'comments', id: c.id })),
          act(t.projectId, null, `xóa công việc “${taskTitle(t)}”`),
        ])
      },
      addComment(taskId, text) {
        const t = S().tasks.find((x) => x.id === taskId)
        const mentions = S().users.filter((u) => text.includes('@' + u.name)).map((u) => u.id)
        dispatch([
          { op: 'put', kind: 'comments', data: { id: uid('cm'), taskId, projectId: t.projectId, userId: myId, text, createdAt: now() } },
          { op: 'put', kind: 'tasks', data: { ...t, updatedAt: now() } },
          act(t.projectId, taskId, `bình luận trong “${taskTitle(t)}”`),
          ...notify([...t.assigneeIds, t.createdBy, ...mentions], t.projectId, taskId, `${userName(myId)} bình luận trong “${taskTitle(t)}”`),
        ])
      },
      /* ---------- Bàn làm việc: bản ghi nghiệp vụ ---------- */
      // opts.silent: lưu không ghi nhật ký hoạt động (dùng cho tự động lưu nháp)
      saveItem(projectId, module, data, label, opts = {}) {
        const old = data.id && S().items.find((x) => x.id === data.id)
        const rec = stampItem(old, { ...(old || {}), ...data, id: data.id || uid('i'), projectId, module, updatedAt: now(), updatedBy: myId, createdAt: old?.createdAt || now(), createdBy: old?.createdBy || myId }, now())
        const changes = diffItem(old, rec)
        const text = opts.activityText || `${old ? 'cập nhật' : 'thêm'} ${label || 'bản ghi'}`
        const log = opts.silent || (old && !changes.length) ? [] : [act(projectId, null, text, { module, itemId: rec.id, changes })]
        // người phụ trách bản ghi (nếu không phải người vừa sửa) nhận thông báo riêng
        const ownerNote = !opts.silent && old && changes.length && typeof rec.owner === 'string' ? notify([rec.owner], projectId, null, `${userName(myId)} ${text}`) : []
        dispatch([{ op: 'put', kind: 'items', data: rec }, ...log, ...ownerNote])
        return rec.id
      },
      saveItems(projectId, module, list, summary) {
        const ops = list.map((d) => {
          const old = d.id && S().items.find((x) => x.id === d.id)
          return { op: 'put', kind: 'items', data: stampItem(old, { ...(old || {}), ...d, id: d.id || uid('i'), projectId, module, updatedAt: now(), updatedBy: myId, createdAt: old?.createdAt || now(), createdBy: old?.createdBy || myId }, now()) }
        })
        dispatch([...ops, act(projectId, null, summary, { module })])
      },
      // Xóa tin Zalo và xóa sạch mọi dấu vết: việc được tạo từ tin đó (cùng việc con, bình luận), thông báo, nhật ký
      deleteZaloMessage(item) {
        const st = S()
        const made = st.tasks.filter((t) => t.projectId === item.projectId && (t.fromItem === item.id || (t.id === item.taskId && String(t.description || '').startsWith('Từ Zalo ('))))
        const ids = made.map((t) => t.id)
        for (let i = 0; i < ids.length; i++) st.tasks.filter((x) => x.parentId === ids[i] && !ids.includes(x.id)).forEach((x) => ids.push(x.id))
        const gone = (a) => ids.includes(a.taskId) || a.itemId === item.id
        dispatch([
          { op: 'del', kind: 'items', id: item.id },
          ...ids.map((id) => ({ op: 'del', kind: 'tasks', id })),
          ...st.comments.filter((c) => ids.includes(c.taskId)).map((c) => ({ op: 'del', kind: 'comments', id: c.id })),
          ...(st.notifications || []).filter((n) => ids.includes(n.taskId)).map((n) => ({ op: 'del', kind: 'notifications', id: n.id })),
          ...st.activities.filter(gone).map((a) => ({ op: 'del', kind: 'activities', id: a.id })),
        ])
        return ids.length
      },
      deleteItems(projectId, ids, summary) {
        dispatch([...ids.map((id) => ({ op: 'del', kind: 'items', id })), act(projectId, null, summary)])
      },
      /* ---------- Đối soát checklist nguồn (WF07 & FR-13) ---------- */
      updateChecklistItem(item) {
        dispatch([{ op: 'put', kind: 'checklist', data: item }])
      },
      reconcileChecklistItem(id, verificationStatus, notes) {
        const item = (S().checklist || []).find((c) => c.id === id)
        if (!item) return
        const data = {
          ...item,
          verificationStatus,
          notes: notes !== undefined ? notes : (item.notes || ''),
          reconciledAt: now(),
          reconciledBy: myId,
        }
        dispatch([
          { op: 'put', kind: 'checklist', data },
          act(item.projectId, null, `đối soát đầu việc [${item.sourceCode}]: ${verificationStatus}`),
        ])
      },
      resetChecklist(projectId = 'p1') {
        const defaultItems = LEGACY_CHECKLIST.map((c) => ({
          id: c.source_task_code,
          projectId,
          sourceCode: c.source_task_code,
          legacyGroup: c.legacy_group,
          title: c.task_title,
          detail: c.detail,
          legacyRole: c.legacy_owner_role,
          timelineOriginal: c.timeline_original,
          sourceStatus: c.source_status,
          priority: c.priority_source,
          semester: c.semester_source,
          sourceProgressPct: c.progress_source_pct,
          categoryCode: c.category_code,
          categoryId: 'c' + String(c.category_code).padStart(2, '0'),
          verificationStatus: c.verification_status,
          progressConflict: c.progress_conflict,
          conflictReason: c.progress_conflict ? 'Tiến độ nguồn ghi 100% nhưng cần xác minh tài liệu & chứng từ thực tế theo tiêu chí nghiệm thu' : '',
          sourceType: c.source_type,
          relatedLiveTask: c.related_live_task,
          notes: '',
        }))
        const currentList = S().checklist || []
        const toDelete = currentList.filter((c) => c.projectId === projectId).map((c) => ({ op: 'del', kind: 'checklist', id: c.id }))
        const toPut = defaultItems.map((c) => ({ op: 'put', kind: 'checklist', data: c }))
        dispatch([...toDelete, ...toPut, act(projectId, null, 'nhập lại 56 đầu việc đối soát nguồn (idempotent import)')])
      },
      confirmScheduleSession(itemId, side, confirmed, version = 'v1.0') {
        const item = (S().items || []).find((x) => x.id === itemId && x.module === 'sessions')
        if (!item) return
        const patch = side === 'ueh' ? { uehConfirmed: confirmed } : { rennesConfirmed: confirmed }
        if (version) patch.scheduleVersion = version
        const data = { ...item, ...patch, updatedAt: now(), updatedBy: myId }
        dispatch([
          { op: 'put', kind: 'items', data },
          act(item.projectId, null, `${side === 'ueh' ? 'UEH' : 'Rennes'} ${confirmed ? 'xác nhận' : 'hủy xác nhận'} lịch giảng học phần “${item.course}”`),
        ])
      },
      notifyUser(userId, projectId, text) { dispatch(notify([userId], projectId, null, text)) },
      markRead(ids) {
        const st = S()
        dispatch(st.notifications.filter((n) => ids.includes(n.id) && !n.read).map((n) => ({ op: 'put', kind: 'notifications', data: { ...n, read: true } })))
      },
    }
  }, [myId, dispatch])

  const view = useMemo(() => applyMerges(state), [state])
  const value = { state: view, me, meId, error, authReady, mustSetPassword, mode: MODE, ...api }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

/* ---------------- Selectors ---------------- */
export const projectRole = (project, user) => {
  if (!project || !user) return null
  if (user.status === USER_STATUS.PENDING || user.status === USER_STATUS.REJECTED) return null
  const role = normalizeRole(user.role)
  if (role === ROLES.SUPER_ADMIN) return 'manager'
  return project.members?.find((m) => m.userId === user.id)?.role || null
}

// Được tạo / giao công việc: quản lý dự án, và Trợ lý ban điều hành Rennes (người quản trị chi tiết 10 mục).
// Duyệt, xóa việc vẫn chỉ dành cho quản lý (máy chủ cũng chỉ cho quản lý xóa).
export const canAssign = (project, user) => {
  const role = projectRole(project, user)
  return role === 'manager' || (role === 'assistant' && isRennesProject(project))
}

export const isProjectManager = (project, user) => {
  if (!project || !user) return false
  if (user.status === USER_STATUS.PENDING || user.status === USER_STATUS.REJECTED) return false
  if (normalizeRole(user.role) === ROLES.SUPER_ADMIN) return true
  const role = project.members?.find((m) => m.userId === user.id)?.role
  if (role === 'manager') return true
  if (project.rolePermissions?.[role]?.isManager) return true
  return false
}

export const visibleProjects = (state, user) => {
  if (!state || !user) return []
  if (user.status === USER_STATUS.PENDING || user.status === USER_STATUS.REJECTED) return []
  const role = normalizeRole(user.role)
  if (role === ROLES.SUPER_ADMIN) return state.projects || []
  return (state.projects || []).filter((p) => p.members?.some((m) => m.userId === user.id))
}

export const isStream = (t) => !!t.isStream

// Việc thực tế (loại trừ "đầu việc" – vốn chỉ là khung quản lý, không có deadline riêng)
export const visibleTasks = (state, user) => {
  if (!state || !user) return []
  if (user.status === USER_STATUS.PENDING || user.status === USER_STATUS.REJECTED) return []
  const ids = new Set(visibleProjects(state, user).map((p) => p.id))
  return (state.tasks || []).filter((t) => ids.has(t.projectId) && !t.isStream)
}
