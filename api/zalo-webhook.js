// Vercel Serverless Function: nhận tin từ Zalo Bot → đưa vào hàng chờ "Tin từ Zalo" trong Hộp thư
// Endpoint: POST /api/zalo-webhook  (đăng ký bằng setWebhook của Zalo Bot Platform)
// Zalo chỉ gửi cho bot tin có @nhắc tên bot hoặc trả lời tin của bot.
// Biến môi trường (Vercel):
//   ZALO_WEBHOOK_SECRET        chuỗi bí mật 8–256 ký tự, trùng secret_token lúc setWebhook
//   ZALO_GROUP_ID              chat.id của nhóm được phép; để trống = không lưu gì, chỉ ghi id nhóm ra log
//   SUPABASE_SERVICE_ROLE_KEY  khóa service_role (chỉ đặt ở máy chủ, không có tiền tố VITE_)
//   SUPABASE_URL (hoặc VITE_SUPABASE_URL), ZALO_PROJECT_ID (mặc định p_rennes), ZALO_BOT_NAME (mặc định "Bot Rennes WorkHub")
// Không tự tải file / ảnh về web: nhóm có thể gửi hộ chiếu, số tài khoản. Chỉ ghi tên và link Zalo để người duyệt tự tải.
import { timingSafeEqual } from 'node:crypto'

const sameSecret = (a, b) => {
  const x = Buffer.from(String(a || '')), y = Buffer.from(String(b || ''))
  return x.length === y.length && timingSafeEqual(x, y)
}

const httpsUrl = (u) => (/^https:\/\//i.test(u || '') ? u : '')

// Nội dung hiển thị theo loại tin; trả null = loại không cần lưu (sticker, voice…)
function contentOf(event, msg, botName) {
  const clean = (t) => String(t || '').split(`@${botName}`).join('').trim()
  if (event === 'message.text.received') {
    const text = clean(msg.text)
    return text ? { title: text, body: text } : null
  }
  if (event === 'message.file.received') {
    const name = msg.file_name || 'File không tên'
    return { title: `File: ${name}`, body: [clean(msg.caption), `File: ${name}`, httpsUrl(msg.file_url) && `Link Zalo (tải sớm, có thể hết hạn): ${msg.file_url}`].filter(Boolean).join('\n') }
  }
  if (event === 'message.image.received') {
    const caption = clean(msg.caption)
    return { title: caption || 'Ảnh từ nhóm Zalo', body: [caption, httpsUrl(msg.photo_url) && `Link ảnh (tải sớm, có thể hết hạn): ${msg.photo_url}`].filter(Boolean).join('\n') }
  }
  if (event === 'message.link.received') {
    const caption = clean(msg.caption)
    return { title: msg.title || caption || msg.link_url || 'Link từ nhóm Zalo', body: [caption, msg.title, httpsUrl(msg.link_url)].filter(Boolean).join('\n') }
  }
  return null
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ message: 'Method Not Allowed' })

  const secret = process.env.ZALO_WEBHOOK_SECRET || ''
  if (secret.length < 8 || !sameSecret(req.headers['x-bot-api-secret-token'], secret)) {
    return res.status(403).json({ message: 'Unauthorized' })
  }

  const payload = req.body?.result || req.body || {}
  const { event_name: event, message: msg } = payload
  const skip = (reason) => res.status(200).json({ ok: true, skipped: reason })
  if (!msg?.message_id || msg.chat?.chat_type !== 'GROUP' || msg.from?.is_bot) return skip('not a group message')

  const groupId = process.env.ZALO_GROUP_ID
  if (msg.chat.id !== groupId) {
    console.log(`[zalo] bỏ qua tin từ nhóm chat.id=${msg.chat.id} (ZALO_GROUP_ID=${groupId || 'chưa đặt'})`)
    return skip('group not allowed')
  }

  const content = contentOf(event, msg, process.env.ZALO_BOT_NAME || 'Bot Rennes WorkHub')
  if (!content) return skip('unsupported type')

  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return res.status(500).json({ message: 'Supabase chưa được cấu hình' })

  const sent = new Date(Number(msg.date) || Date.now())
  const iso = sent.toISOString()
  const id = `zalo_${msg.message_id}`
  const firstLine = content.title.split('\n')[0]
  const data = {
    id,
    projectId: process.env.ZALO_PROJECT_ID || 'p_rennes',
    module: 'tickets',
    box: 'Zalo nhóm',
    subject: firstLine.length > 90 ? `${firstLine.slice(0, 90)}…` : firstLine,
    fromName: msg.from?.display_name || '',
    to: 'Nhóm Zalo',
    receivedAt: new Date(sent.getTime() + 7 * 3600e3).toISOString().slice(0, 16), // giờ Việt Nam
    status: 'Mới',
    topic: 'Khác',
    body: content.body,
    files: [],
    log: [],
    createdAt: iso,
    updatedAt: iso,
  }

  // ignore-duplicates: Zalo gửi lại cùng một tin không ghi đè phần người duyệt đã sửa
  const r = await fetch(`${url}/rest/v1/records?on_conflict=kind,id`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'resolution=ignore-duplicates,return=minimal' },
    body: JSON.stringify([{ kind: 'items', id, data }]),
  })
  if (!r.ok) {
    console.error(`[zalo] lưu thất bại ${r.status}: ${await r.text()}`)
    return res.status(500).json({ message: 'Không lưu được tin' })
  }
  return res.status(200).json({ ok: true })
}
