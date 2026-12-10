// Tải file gốc trong thư mục hồ sơ Rennes lên kho file Supabase (bucket "files") và gắn vào đúng bản ghi
// (văn bản, giảng viên, đoàn công tác, khoản chi…) trong bảng records.
//
// CÁCH CHẠY (trên máy của bạn, trong thư mục Web_Dev):
//   1. Lấy "service_role key": Supabase → Project Settings → API Keys → service_role (bấm Reveal, Copy).
//   2. Tạo file .env.upload.local (đã nằm trong .gitignore, không bị đẩy lên git) với 1 dòng:
//        SUPABASE_SERVICE_ROLE_KEY=<dán khóa vào đây>
//      (hoặc đặt biến môi trường cùng tên trước khi chạy)
//   3. Chạy thử, chưa tải gì:   node scripts/upload-files.mjs --dry
//      Chạy thật:               node scripts/upload-files.mjs
//      Thư mục khác:            node scripts/upload-files.mjs --dir "D:/duong/dan/Rennes"
//      Tải lại file đã có:      thêm --force
//      Mạng yếu/hay báo "fetch failed": thêm --concurrency=1 (tải từng file một, chậm hơn nhưng ổn định hơn)
//   4. Xong thì xóa file .env.upload.local (khóa này có toàn quyền trên cơ sở dữ liệu).
//
// Script KHÔNG in khóa ra màn hình, KHÔNG tải hộ chiếu (tên file có "passport" / "hộ chiếu") và bỏ qua thư mục bàn giao.
// Chạy lại nhiều lần không tạo bản trùng: mỗi file gốc có 1 đường dẫn cố định trong kho, dùng chung cho mọi bản ghi gắn nó.
// File ĐÃ tải lên đúng (path khớp) được bỏ qua, KHÔNG tải lại — nếu lần nào cũng thấy chậm như lần đầu,
// khả năng cao là đang chạy với --force (ép tải lại hết) hoặc lần chạy trước bị dừng giữa chừng nên
// phần còn lại chưa kịp lưu "path" vào Supabase. Script tải nhiều file CÙNG LÚC (thay vì từng file một)
// để lần chạy đầu (hoặc khi có nhiều file mới) đỡ lâu hơn.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

const PID = 'p_rennes'
const BUCKET = 'files'
const args = process.argv.slice(2)
const DRY = args.includes('--dry')
const FORCE = args.includes('--force')
const dirArg = args.indexOf('--dir')
const ROOT = path.resolve(dirArg >= 0 ? args[dirArg + 1] : 'D:/ueh_isb/Jobs/Admin/Rennes')
const SKIP = [/passport/i, /hộ chiếu/i, /ho chieu/i, /^UEH_Rennes_Web_Handover/i]
const concArg = args.find((a) => a.startsWith('--concurrency='))
const CONCURRENCY = Math.max(1, +(concArg ? concArg.split('=')[1] : 4) || 4) // số file tải / số bản ghi lưu cùng lúc

// chạy fn(item) cho từng phần tử, tối đa `limit` việc cùng lúc, trả về theo đúng thứ tự
async function pMap(items, limit, fn) {
  const out = new Array(items.length)
  let i = 0
  async function worker() {
    while (i < items.length) {
      const idx = i++
      out[idx] = await fn(items[idx], idx)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return out
}

// gọi lại tối đa 3 lần nếu gặp lỗi mạng tạm thời (vd. "fetch failed" do mạng chập chờn/VPN/antivirus chặn TLS)
// — không gọi lại nếu Supabase trả lỗi rõ ràng (sai quyền, sai khóa…)
const isNetworkError = (e) => /fetch failed/i.test(e?.message || '') || ['ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND', 'EAI_AGAIN', 'UND_ERR_CONNECT_TIMEOUT'].includes(e?.cause?.code)
async function withRetry(fn, label, tries = 3) {
  let lastErr
  for (let i = 1; i <= tries; i++) {
    const r = await fn()
    if (!r.error) return r
    lastErr = r.error
    if (i < tries && isNetworkError(r.error)) {
      console.log(`  … mạng lỗi tạm thời ở ${label} (lần ${i}/${tries}: ${r.error.cause?.code || r.error.message}), thử lại sau ${i}s`)
      await new Promise((res) => setTimeout(res, i * 1000))
      continue
    }
    return r
  }
  return { error: lastErr }
}
const errText = (e) => e?.message + (e?.cause ? ` (nguyên nhân: ${e.cause.code || e.cause.message || e.cause})` : '')

// ---- đọc cấu hình từ biến môi trường hoặc các file .env trong thư mục đang chạy ----
const env = { ...process.env }
for (const f of ['.env', '.env.local', '.env.upload.local']) {
  if (!fs.existsSync(f)) continue
  for (const line of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)
    if (m && !process.env[m[1]]) env[m[1]] = m[2].replace(/^['"]|['"]$/g, '')
  }
}
const URL_ = env.SUPABASE_URL || env.VITE_SUPABASE_URL
const KEY = env.SUPABASE_SERVICE_ROLE_KEY
if (!URL_) die('Thiếu địa chỉ Supabase: đặt SUPABASE_URL (hoặc VITE_SUPABASE_URL trong .env.local).')
if (!KEY) die('Thiếu SUPABASE_SERVICE_ROLE_KEY: tạo file .env.upload.local như hướng dẫn ở đầu script.')
if (!fs.existsSync(ROOT)) die(`Không thấy thư mục hồ sơ: ${ROOT}`)
const sb = createClient(URL_, KEY, { auth: { persistSession: false, autoRefreshToken: false } })

function die(msg) { console.error('✖ ' + msg); process.exit(1) }
const nfc = (s) => String(s || '').normalize('NFC')
const skipped = (rel) => SKIP.some((re) => rel.split('/').some((part) => re.test(part)))
const MIME = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', zip: 'application/zip', md: 'text/markdown',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', json: 'application/json' }
const mimeOf = (name) => MIME[(name.split('.').pop() || '').toLowerCase()] || 'application/octet-stream'
// đường dẫn trong kho: chỉ ký tự an toàn, cố định theo đường dẫn gốc → chạy lại không trùng
const storageKey = (rel) => {
  const base = path.posix.basename(rel).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9._-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '')
  return `${PID}/rennes/${crypto.createHash('sha1').update(rel).digest('hex').slice(0, 10)}-${base}`
}

// ---- 1. Liệt kê file gốc ----
const local = new Map() // rel (NFC) → đường dẫn trên máy
;(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const full = path.join(d, e.name)
    if (e.isDirectory()) walk(full)
    else local.set(nfc(path.relative(ROOT, full).split(path.sep).join('/')), full)
  }
})(ROOT)
const byName = new Map()
for (const rel of local.keys()) { const n = path.posix.basename(rel); byName.set(n, byName.has(n) ? null : rel) } // tên trùng → không đoán

// ---- 2. Đọc bản ghi của dự án ----
const records = []
for (let from = 0; ; from += 1000) {
  const { data, error } = await withRetry(() => sb.from('records').select('kind,id,data').eq('data->>projectId', PID).range(from, from + 999), 'đọc records')
  if (error) die('Không đọc được bảng records: ' + errText(error))
  records.push(...data)
  if (data.length < 1000) break
}
if (!records.length) die(`Chưa có bản ghi nào của dự án ${PID} trên Supabase. Hãy chạy supabase/real-data.sql trước.`)

// mọi đối tượng file nằm trong data (files, syllabi, … ở bất kỳ trường nào)
const isFile = (v) => v && typeof v === 'object' && !Array.isArray(v) && typeof v.name === 'string' && ('rel' in v || 'type' in v || 'size' in v)
function fileRefs(v, out = []) {
  if (Array.isArray(v)) v.forEach((x) => fileRefs(x, out))
  else if (isFile(v)) out.push(v)
  else if (v && typeof v === 'object') Object.values(v).forEach((x) => fileRefs(x, out))
  return out
}

// ---- 3. Xác định việc cần làm (không gọi mạng ở bước này — chỉ so khớp trong bộ nhớ) ----
const used = new Set()
const missing = []
const toUpload = new Map() // rel → full path (mỗi file gốc chỉ tải 1 lần dù nhiều bản ghi cùng dùng)
const changedRecords = new Map() // r.id → r (bản ghi có ít nhất 1 file vừa gắn path mới)
let nKeep = 0, nSkippedPrivate = 0
for (const r of records) {
  const refs = fileRefs(r.data)
  for (const f of refs) {
    const rel = f.rel ? nfc(f.rel) : byName.get(nfc(f.name)) || ''
    if (!rel) { if (!f.path && !f.url && !f.dataUrl) missing.push(`${r.kind}/${r.id}: ${f.name}`); continue }
    if (skipped(rel)) { nSkippedPrivate++; continue }
    const full = local.get(rel)
    if (!full) { missing.push(`${r.kind}/${r.id}: ${rel}`); continue }
    used.add(rel)
    const key = storageKey(rel)
    if (f.path === key && !FORCE) { nKeep++; continue }
    if (!toUpload.has(rel)) toUpload.set(rel, full)
    const st = fs.statSync(full)
    Object.assign(f, { path: key, rel, size: st.size, type: f.type || mimeOf(rel), at: f.at || new Date().toISOString() })
    changedRecords.set(r.id, r)
  }
}

// ---- 4. Tải file lên (nhiều file cùng lúc) rồi lưu bản ghi (nhiều bản ghi cùng lúc) ----
const jobs = [...toUpload.entries()]
let nUp = 0, nFail = 0
if (jobs.length) console.log(`Đang tải ${jobs.length} file (tối đa ${CONCURRENCY} file cùng lúc)…`)
await pMap(jobs, CONCURRENCY, async ([rel, full], idx) => {
  const key = storageKey(rel)
  if (DRY) { console.log(`  ↑ (thử, ${idx + 1}/${jobs.length}) ${rel}`); nUp++; return }
  const buf = fs.readFileSync(full)
  const { error } = await withRetry(() => sb.storage.from(BUCKET).upload(key, buf, { contentType: mimeOf(rel), upsert: true }), rel)
  if (error) { console.error(`  ✖ (${idx + 1}/${jobs.length}) ${rel}: ${errText(error)}`); nFail++; return }
  nUp++
  console.log(`  ↑ (${nUp}/${jobs.length}) ${rel}`)
})

const recs = [...changedRecords.values()]
let nRec = 0
if (!DRY && recs.length) {
  console.log(`Đang lưu ${recs.length} bản ghi (tối đa ${CONCURRENCY} bản ghi cùng lúc)…`)
  await pMap(recs, CONCURRENCY, async (r, idx) => {
    const { error } = await withRetry(() => sb.from('records').update({ data: r.data, updated_at: new Date().toISOString() }).eq('kind', r.kind).eq('id', r.id), `${r.kind}/${r.id}`)
    if (error) { console.error(`  ✖ (${idx + 1}/${recs.length}) không lưu được ${r.kind}/${r.id}: ${errText(error)}`); return }
    nRec++
  })
} else if (DRY) nRec = recs.length

console.log(`\n${DRY ? 'CHẠY THỬ – chưa tải gì. ' : ''}Đã tải ${nUp} file${nFail ? ` (${nFail} lỗi)` : ''}, gắn vào ${nRec} bản ghi; ${nKeep} file đã có sẵn trong kho (bỏ qua, không tải lại)${nSkippedPrivate ? `; ${nSkippedPrivate} lượt bỏ qua vì là hộ chiếu/giấy tờ cá nhân` : ''}.`)
if (missing.length) { console.log(`\nKhông tìm thấy file gốc cho ${missing.length} mục (văn bản sẽ hiện "Chưa tải file lên"):`); missing.forEach((m) => console.log('  - ' + m)) }
const orphan = [...local.keys()].filter((rel) => !used.has(rel) && !skipped(rel))
if (orphan.length) { console.log(`\nFile gốc chưa gắn với bản ghi nào (${orphan.length}) – không tải:`); orphan.forEach((m) => console.log('  - ' + m)) }
