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
//   4. Xong thì xóa file .env.upload.local (khóa này có toàn quyền trên cơ sở dữ liệu).
//
// Script KHÔNG in khóa ra màn hình, KHÔNG tải hộ chiếu (tên file có "passport" / "hộ chiếu") và bỏ qua thư mục bàn giao.
// Chạy lại nhiều lần không tạo bản trùng: mỗi file gốc có 1 đường dẫn cố định trong kho, dùng chung cho mọi bản ghi gắn nó.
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
  const { data, error } = await sb.from('records').select('kind,id,data').eq('data->>projectId', PID).range(from, from + 999)
  if (error) die('Không đọc được bảng records: ' + error.message)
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

// ---- 3. Tải lên & gắn ----
const uploaded = new Map() // rel → key
const used = new Set()
const missing = []
let nUp = 0, nKeep = 0, nRec = 0
for (const r of records) {
  const refs = fileRefs(r.data)
  let changed = false
  for (const f of refs) {
    const rel = f.rel ? nfc(f.rel) : byName.get(nfc(f.name)) || ''
    if (!rel) { if (!f.path && !f.url && !f.dataUrl) missing.push(`${r.kind}/${r.id}: ${f.name}`); continue }
    if (skipped(rel)) { console.log(`  · bỏ qua (hộ chiếu): ${rel}`); continue }
    const full = local.get(rel)
    if (!full) { missing.push(`${r.kind}/${r.id}: ${rel}`); continue }
    used.add(rel)
    const key = storageKey(rel)
    if (f.path === key && !FORCE) { nKeep++; continue }
    if (!uploaded.has(rel)) {
      if (DRY) console.log(`  ↑ (thử) ${rel}`)
      else {
        const buf = fs.readFileSync(full)
        const { error } = await sb.storage.from(BUCKET).upload(key, buf, { contentType: mimeOf(rel), upsert: true })
        if (error) { console.error(`  ✖ ${rel}: ${error.message}`); continue }
        console.log(`  ↑ ${rel}`)
      }
      uploaded.set(rel, key); nUp++
    }
    const st = fs.statSync(full)
    Object.assign(f, { path: key, rel, size: st.size, type: f.type || mimeOf(rel), at: f.at || new Date().toISOString() })
    changed = true
  }
  if (changed) {
    nRec++
    if (!DRY) {
      const { error } = await sb.from('records').update({ data: r.data, updated_at: new Date().toISOString() }).eq('kind', r.kind).eq('id', r.id)
      if (error) console.error(`  ✖ không lưu được ${r.kind}/${r.id}: ${error.message}`)
    }
  }
}

console.log(`\n${DRY ? 'CHẠY THỬ – chưa tải gì. ' : ''}Đã tải ${nUp} file, gắn vào ${nRec} bản ghi; ${nKeep} file đã có sẵn trong kho.`)
if (missing.length) { console.log(`\nKhông tìm thấy file gốc cho ${missing.length} mục (văn bản sẽ hiện "Chưa tải file lên"):`); missing.forEach((m) => console.log('  - ' + m)) }
const orphan = [...local.keys()].filter((rel) => !used.has(rel) && !skipped(rel))
if (orphan.length) { console.log(`\nFile gốc chưa gắn với bản ghi nào (${orphan.length}) – không tải:`); orphan.forEach((m) => console.log('  - ' + m)) }
