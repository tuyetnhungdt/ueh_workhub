# Zalo Bot → Hộp thư "Tin từ Zalo"

Bot chỉ nhận tin trong nhóm khi tin đó **@nhắc tên bot** hoặc **trả lời tin của bot**. Tài liệu Zalo ghi tính năng bot trong nhóm đang thử nghiệm nội bộ, nên làm bước 1–2 trước; được rồi mới làm tiếp.

## 1. Tạo bot (trên điện thoại)
1. Trong Zalo, tìm OA **Zalo Bot Manager** → **Tạo bot** (mở **Zalo Bot Creator**).
2. Đặt tên bắt đầu bằng "Bot", đề xuất **Bot Rennes WorkHub** → **Tạo Bot**.
3. Zalo gửi **Bot Token** qua tin nhắn. Giữ kín, không gửi vào nhóm hay vào khung chat với trợ lý.

## 2. Thêm bot vào nhóm
1. Zalo Bot Creator → trang của bot → **Mời Bot vào nhóm** → chia sẻ link vào nhóm.
2. **Trưởng nhóm** bấm link → **Xác nhận**.

## 3. Đưa code lên web
Cần được duyệt trước khi deploy (nhánh `zalo-bot`).

## 4. Biến môi trường trên Vercel (dự án ueh-workhub → Settings → Environment Variables, môi trường Production)
| Tên | Giá trị |
|---|---|
| `ZALO_WEBHOOK_SECRET` | Chuỗi ngẫu nhiên tự đặt, 8–256 ký tự |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Settings → API → service_role (bí mật, không thêm tiền tố `VITE_`) |
| `ZALO_GROUP_ID` | Điền ở bước 6 |

Lưu xong thì Redeploy.

## 5. Đăng ký webhook (PowerShell, nhập token và chuỗi bí mật khi được hỏi)
```powershell
$t = Read-Host "Bot token"; $s = Read-Host "Secret"; Invoke-RestMethod -Method Post -Uri "https://bot-api.zaloplatforms.com/bot$t/setWebhook" -ContentType "application/json" -Body (@{ url = "https://ueh-workhub.vercel.app/api/zalo-webhook"; secret_token = $s } | ConvertTo-Json)
```

## 6. Khóa đúng nhóm
1. Trong nhóm, gửi một tin có @Bot Rennes WorkHub.
2. Vercel → Logs, tìm dòng `[zalo] bỏ qua tin từ nhóm chat.id=...`.
3. Đặt `ZALO_GROUP_ID` bằng id đó → Redeploy. Gửi lại một tin để thử.

Nếu đặt tên bot khác "Bot Rennes WorkHub", thêm biến `ZALO_BOT_NAME`.

## Lưu ý
- Không gắn thẻ bot vào tin có số hộ chiếu, số tài khoản, ngày sinh.
- File và ảnh không tự tải về web; tin chỉ ghi tên và link Zalo (link có thể hết hạn, tải sớm).
- Tài liệu Zalo không nói rõ bot có nhận được **file** gửi trong nhóm hay không; cần thử thật.
- Muốn đưa một tin cũ lên web: chuyển tiếp hoặc chép lại tin đó kèm @tên bot.

## Bot thứ hai: dự án Quỹ ĐTMH Gia Lai
Làm như trên với một bot mới (đề xuất **Bot Gia Lai WorkHub**), dùng chung địa chỉ webhook. Biến môi trường riêng:

| Tên | Giá trị |
|---|---|
| `ZALO_GL_WEBHOOK_SECRET` | Chuỗi ngẫu nhiên mới, **khác** chuỗi của bot Rennes |
| `ZALO_GL_GROUP_ID` | id nhóm Gia Lai (lấy từ Logs như bước 6) |
| `ZALO_GL_BOT_NAME` | chỉ cần nếu đặt tên khác "Bot Gia Lai WorkHub" |

`SUPABASE_SERVICE_ROLE_KEY` dùng chung, không đặt lại. Đăng ký webhook (bước 5) bằng **token của bot mới** và chuỗi `ZALO_GL_WEBHOOK_SECRET`. Tin sẽ vào Hộp thư "Tin từ Zalo" của dự án Gia Lai.
