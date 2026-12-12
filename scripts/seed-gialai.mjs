// Thêm dự án "Quỹ đầu tư mạo hiểm Gia Lai" (id p_gialai) vào Supabase: tạo dự án + bản ghi phân hệ + tải file gốc.
// Nguồn: thư mục hồ sơ Gia Lai. CHỈ lấy thông tin có trong file; chỗ nào file không nêu thì để trống.
//
//   node scripts/seed-gialai.mjs --dry                 chạy thử: in ra việc sẽ làm, không ghi gì
//   node scripts/seed-gialai.mjs                       chạy thật (cần .env.upload.local như upload-files.mjs)
//   node scripts/seed-gialai.mjs --dir "D:/đường/dẫn"  thư mục khác
//
// KHÔNG TẢI TRÙNG:
//   - các file nội dung giống hệt nhau (so SHA-1) chỉ tải 1 bản, mọi bản ghi dùng chung bản đó;
//   - đường dẫn trong kho cố định theo đường dẫn gốc → chạy lại không tạo thêm, file đã có trong kho thì bỏ qua;
//   - bỏ qua file khóa tạm của Word (~$…), bản " - Copy", và thư mục output/_build (file dựng slide).
// Chạy lại nhiều lần: bản ghi ghi đè theo id cố định, dữ liệu người dùng tự nhập (id khác) không bị đụng tới.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

const PID = 'p_gialai'
const BUCKET = 'files'
const args = process.argv.slice(2)
const DRY = args.includes('--dry')
const di = args.indexOf('--dir')
const ROOT = path.resolve(di >= 0 ? args[di + 1] : 'D:/ueh_isb/Jobs/mr_baoto/quỹ đầu tư mạo hiểm_Gia Lai')
const die = (m) => { console.error('✖ ' + m); process.exit(1) }
const nfc = (s) => String(s || '').normalize('NFC')
if (!fs.existsSync(ROOT)) die('Không thấy thư mục: ' + ROOT)

const MIME = { pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', doc: 'application/msword',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  md: 'text/markdown', png: 'image/png', jpg: 'image/jpeg' }
const mimeOf = (n, buf) => { const e = (n.split('.').pop() || '').toLowerCase(); if (MIME[e] && n.includes('.')) return MIME[e]; return buf && buf.slice(0, 2).toString() === 'PK' ? MIME.docx : 'application/octet-stream' }
const storageKey = (rel) => {
  const base = path.posix.basename(rel).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9._-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '')
  return `${PID}/gialai/${crypto.createHash('sha1').update(rel).digest('hex').slice(0, 10)}-${base}`
}

/* ---------- 1. Liệt kê file, bỏ file rác, gộp file trùng nội dung ---------- */
const SKIP = [/(^|\/)~\$/, /(^|\/)output\/_build\//, / - Copy\./]
const all = []
;(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const full = path.join(d, e.name)
    if (e.isDirectory()) walk(full)
    else {
      const rel = nfc(path.relative(ROOT, full).split(path.sep).join('/'))
      if (SKIP.some((re) => re.test(rel))) continue
      const st = fs.statSync(full)
      all.push({ rel, full, size: st.size, mtime: st.mtime, hash: crypto.createHash('sha1').update(fs.readFileSync(full)).digest('hex') })
    }
  }
})(ROOT)
// bản "chuẩn" của mỗi nhóm trùng: ưu tiên có đuôi file, rồi đường dẫn ngắn / nằm trong thư mục Gia Lai
const score = (f) => (/\.(pdf|docx?|xlsx?|pptx?|md|png|jpe?g)$/i.test(f.rel) ? 0 : 1000) + (f.rel.includes('/Gia Lai/') ? 0 : 100) + f.rel.length
const canon = new Map() // hash → file chuẩn
for (const f of all) { const c = canon.get(f.hash); if (!c || score(f) < score(c)) canon.set(f.hash, f) }
const byRel = new Map(all.map((f) => [f.rel, f]))
const dupes = all.filter((f) => canon.get(f.hash) !== f)

/* ---------- 2. Bảng khai báo: bản ghi nào gắn file nào (khớp theo đường dẫn gốc) ---------- */
const GL = 'Quỹ đầu tư mạo hiểm/Quỹ đầu tư mạo hiểm/Gia Lai/'
const g = (s) => new RegExp('^' + (GL + s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$')   // khớp chính xác trong thư mục Gia Lai
const re = (s) => new RegExp(s)
const E = [] // {module, data, files:[RegExp], dateFromFiles?}
const add = (module, data, files = [], opt = {}) => E.push({ module, data, files, ...opt })

// ---- VĂN BẢN & HỒ SƠ (phân hệ "docs" — cùng mẫu với dự án Rennes) ----
const KHCN = 'Sở KH&CN tỉnh Gia Lai'
add('docs', { title: 'Công văn đề xuất nội dung, phương án và báo giá chi phí tư vấn thành lập Quỹ ĐTMH tỉnh Gia Lai', docType: 'Công văn đi', number: '4588/ĐHKT-VP', date: '2026-09-04', partner: KHCN,
  note: 'Phúc đáp Công văn số 3321/SKHCN-TTKPKH&ĐMST ngày 25/08/2026 của Sở KH&CN. Số hiệu/ngày lấy theo các công văn sau của UEH viện dẫn; bản dự thảo trong file ghi ngày 03/9/2026.' },
  [re('Văn bản trao đổi UEH - Gia Lai/Công văn phúc đáp Sở KHCN tỉnh Gia Lai\\.')])
add('docs', { title: 'Công văn phản hồi ý kiến Sở Tài chính về nội dung và kinh phí tư vấn xây dựng Đề án', docType: 'Công văn đi', number: '4980/ĐHKT-VP', date: '2026-09-28', partner: KHCN,
  note: 'Căn cứ Công văn số 9329/STC-TCHCSN ngày 16/9/2026 của Sở Tài chính tỉnh Gia Lai.' }, [re('CV de xuat noi dung phuc dap So Tai chinh\\.pdf$')])
add('docs', { title: 'Quyết định phê duyệt kết quả lựa chọn nhà thầu – Gói thầu thuê tư vấn xây dựng Đề án thành lập Quỹ ĐTMH tỉnh Gia Lai', docType: 'Quyết định', number: '0440/QĐ-TTKPKH', date: '2026-11-06',
  partner: 'Trung tâm Khám phá khoa học và Đổi mới sáng tạo', status: 'Đã ký' }, [re('0440_QĐ-TTKPKH_06112026')])
add('docs', { title: 'Công văn đề nghị cung cấp thông tin, dữ liệu phục vụ xây dựng Đề án (lần 1)', docType: 'Công văn đến', number: '4638/SKHCN-TTKPKH&ĐMST', date: '2026-11-03', partner: KHCN,
  note: 'Số/ngày theo các văn bản phúc đáp của Sở Tài chính, Sở Công thương, Thuế tỉnh, Hội DNT viện dẫn. File là bản Sở KH&CN gửi UEH ngày 12/11/2026 (căn cứ CV 12862/UBND-KGVX ngày 18/10/2026 của UBND tỉnh về thuê tư vấn).' },
  [re('2026\\.11\\.12 Cung cấp dữ liệu UEH\\.docx\\.pdf$'), re('Thông tin và dữ liệu Gia Lai cung cấp/2026\\.11\\.12 Cung cấp dữ liệu UEH\\.docx$')])
add('docs', { title: 'Công văn UEH gửi Sở KH&CN: gửi dự thảo Đề án và Điều lệ Quỹ để lấy ý kiến, xác nhận thông tin', docType: 'Công văn đi', partner: 'Sở KH&CN và Trung tâm Khám phá khoa học và ĐMST tỉnh Gia Lai',
  note: 'Gồm các bản soạn: bản gốc, "đã format", "chuẩn format XSKT" (bản PDF là bản đã format). Số/ngày để trống trong file.' },
  [re('Cong van UEH gui Gia Lai \\(da format\\)\\.'), re('Cong van UEH gui Gia Lai \\(chuan format XSKT\\)\\.docx$'), re('Gia Lai/Công văn UEH gửi dự thảo\\.docx$')])
add('docs', { title: 'Công văn phúc đáp Sở KH&CN Gia Lai: gửi dự thảo Đề án và trao đổi nội dung thành lập Quỹ (bản v2)', docType: 'Công văn đi', partner: KHCN, note: 'Bản v2; số/ngày chưa có trong file.' }, [re('Công văn phúc đáp Sở KHCN Gia Lai v2\\.docx$')])
// công văn góp ý của sở ngành (kèm Công văn 5190/SKHCN-TTKPKH&ĐMST ngày 28/11/2026 của Sở KH&CN)
const GY = 'Góp ý Dự thảo Đề án & Điều lệ Quỹ (lần 1), theo CV 5190/SKHCN-TTKPKH&ĐMST của Sở KH&CN'
add('docs', { title: 'Công văn góp ý – Sở Tài chính', docType: 'Công văn đến', number: '12825/STC-DNKTTT', date: '2026-12-04', partner: 'Sở Tài chính tỉnh Gia Lai', note: GY }, [re('CV-STC Ve viec gop y du thao')])
add('docs', { title: 'Công văn góp ý – Sở Nội vụ', docType: 'Công văn đến', number: '9542/SNV-TCBC', date: '2026-12-02', partner: 'Sở Nội vụ tỉnh Gia Lai', note: GY }, [re('C-9542_SNV-TCBC')])
add('docs', { title: 'Công văn góp ý – Sở Tư pháp', docType: 'Công văn đến', number: '4355/STP-NV1', date: '2026-12-02', partner: 'Sở Tư pháp tỉnh Gia Lai', note: GY }, [re('C-4355_STP-NV1')])
add('docs', { title: 'Công văn góp ý – Thanh tra tỉnh', docType: 'Công văn đến', number: '2787/TTT-VP', date: '2026-12-02', partner: 'Thanh tra tỉnh Gia Lai', note: GY }, [re('C-2787_TTT-VP')])
add('docs', { title: 'Công văn góp ý – Ban Quản lý Khu kinh tế', docType: 'Công văn đến', number: '5030/BQL-VP', date: '', partner: 'Ban Quản lý Khu kinh tế tỉnh Gia Lai', note: GY + '. Ngày văn bản: bảng tổng hợp ghi 02/10/2026, file ghi "tháng 10 năm 2026" – cần đối chiếu bản gốc.' }, [re('C-5030_BQL-VP')])
add('docs', { title: 'Công văn góp ý – Ban Quản lý dự án các công trình giao thông và dân dụng', docType: 'Công văn đến', number: '7864/BQLGT-KHTĐ', date: '2026-12-02', partner: 'Ban QLDA các công trình giao thông và dân dụng tỉnh Gia Lai', note: GY + '. File là bản scan, chưa đọc được chữ.' }, [re('C-7864 BQL-KHTD')])
add('docs', { title: 'Công văn góp ý – Hội Doanh nhân trẻ tỉnh Gia Lai', docType: 'Công văn đến', number: '36/CV-DNTGL', date: '2026-11-23', partner: 'Hội Doanh nhân trẻ tỉnh Gia Lai', note: GY + '. Hội đồng thuận mô hình và cơ cấu vốn đề xuất.' }, [re('GÓP Ý DỰ THẢO CỦA SỞ BAN NGÀNH/C-Hội Doanh nhân trẻ')])
add('docs', { title: 'Bảng tổng hợp ý kiến góp ý của các cơ quan, đơn vị (Phụ lục 1)', docType: 'Khác', date: '2026-12-04', partner: KHCN,
  note: 'Bản ngày 04/12/2026 (17 trang): 25 đơn vị được tổng hợp, 17 có văn bản phản hồi, 8 chưa có (theo "Thống kê ý kiến phản hồi"). Gồm cả bản sao trong thư mục.' },
  [re('GÓP Ý DỰ THẢO CỦA SỞ BAN NGÀNH/2026\\.12\\.4 Bảng tổng hợp góp ý'), re('Bản sao của 2026\\.12\\.4 Bảng tổng hợp góp ý'), re('^2026\\.12\\.4 Bảng tổng hợp góp ý')])
add('docs', { title: 'Thư ngỏ mời quan tâm tham gia góp vốn thành lập Quỹ ĐTMH tỉnh Gia Lai', docType: 'Khác', partner: 'Doanh nghiệp, nhà đầu tư tại Gia Lai', note: 'Gồm 2 bản: "Thư ngỏ" (mời quan tâm góp vốn theo NĐ 264/2025/NĐ-CP) và "Thư ngỏ Quỹ ĐTMH Gia Lai" (đồng hành cùng Quỹ).' },
  [re('^Thư ngỏ\\.docx$'), re('^Thư ngỏ Qũy ĐTMH Gia Lai\\.docx$')])
add('docs', { title: 'Phản hồi, kiến nghị của UEH về Đề án Quỹ ĐTMH tỉnh Khánh Hòa (tham khảo)', docType: 'Công văn đi', partner: 'Sở Tài chính tỉnh Khánh Hòa', note: 'Hồ sơ tham khảo từ dự án Khánh Hòa: công văn phúc đáp, kiến nghị hoàn thiện, góp ý Quỹ phát triển KHCN và Quỹ ĐTMH.' },
  [re('Khánh Hòa/UEH phúc đáp\\.docx$'), re('Khánh Hòa/UEH\\.(docx|pdf)$'), re('Khánh Hòa/Fi UEH')])
add('docs', { title: 'Công văn UEH phúc đáp Văn phòng Thành ủy TP.HCM (tham khảo)', docType: 'Công văn đi', date: '2026-03-09', partner: 'Văn phòng Thành ủy TP.HCM', note: 'Hồ sơ tham khảo từ dự án TP.HCM.' }, [re('TP\\.HCM/UEH phúc đáp \\(1\\)\\.')])

// ---- KHẢO SÁT & DỮ LIỆU ĐẦU VÀO ----
const DI = 'Thông tin và dữ liệu Gia Lai cung cấp/'
add('gl_surveys', { code: 'A', dataTitle: 'Danh mục dữ liệu UEH đề nghị cung cấp và cho ý kiến (lần 1)', source: 'UEH gửi Sở KH&CN', dataType: '', status: 'Đã gửi phiếu',
  note: 'Gồm các bản: danh mục đầy đủ (tháng 10/2026), "Đề xuất cung cấp dữ liệu" và bản rút gọn. Nội dung ưu tiên 1 đề nghị trước 15/11/2026, còn lại trước 25/11/2026.' },
  [re(DI + 'UEH - Đề nghị cung cấp dữ liệu'), re(DI + 'Đề xuất cung cấp dữ liệu\\.docx$'), re(DI + 'Đề xuất cung cấp dữ liệu_bản rút gọn')])
add('gl_surveys', { code: 'B1', dataTitle: 'Dữ liệu Hội Doanh nhân trẻ tỉnh Gia Lai', source: 'Hội Doanh nhân trẻ tỉnh Gia Lai', dataType: 'Nhóm I: Khảo sát Nhu cầu vốn & Thực trạng DN/HTX', status: 'Đã nhận số liệu',
  note: 'Phúc đáp CV 4638/SKHCN-TTKPKH&ĐMST ngày 03/11/2026.' }, [re(DI + 'Dữ liệu Hội Doanh nhân trẻ')])
add('gl_surveys', { code: 'B2', dataTitle: 'Dữ liệu Sở Tài chính', source: 'Sở Tài chính tỉnh Gia Lai', dataType: 'Nhóm V: Thuế, Tài chính & Tình hình Doanh nghiệp', status: 'Đã nhận số liệu' }, [re(DI + 'Dữ liệu Sở Tài chính')])
add('gl_surveys', { code: 'B3', dataTitle: 'Dữ liệu Thuế tỉnh Gia Lai', source: 'Thuế tỉnh Gia Lai', dataType: 'Nhóm V: Thuế, Tài chính & Tình hình Doanh nghiệp', status: 'Đã nhận số liệu' }, [re(DI + 'Dữ liệu Thuế tỉnh')])
add('gl_surveys', { code: 'B4', dataTitle: 'Dữ liệu Sở Công thương', source: 'Sở Công thương tỉnh Gia Lai', dataType: 'Nhóm VII: Công nghiệp Chế biến, Thương mại & Năng lượng', status: 'Đã nhận số liệu' }, [re(DI + 'Dữ liệu Sở Công thương')])
add('gl_surveys', { code: 'B5', dataTitle: 'Dữ liệu Sở Nông nghiệp & Môi trường (kèm phụ lục cơ sở chế biến và danh sách doanh nghiệp)', source: 'Sở Nông nghiệp và Môi trường tỉnh Gia Lai', dataType: 'Nhóm IV: Nông nghiệp Công nghệ cao & Nông sản, Dược liệu', status: 'Đã nhận số liệu' },
  [re(DI + 'Dữ liệu_Sở Nông nghiệp & Môi trường/')])
add('gl_surveys', { code: 'C1', dataTitle: 'Phân tích tỷ trọng ngành – mô hình Portfolio Risk Management', source: 'Nhóm tư vấn UEH', dataType: '', status: 'Đang tổng hợp', note: 'Bảng tính 1 sheet "Portfolio_Risk_Model".' }, [re('Phan_tich_ty_trong_nganh_Portfolio_Risk_Management\\.xlsx$')])

// ---- SOẠN THẢO & BIÊN TẬP ĐỀ ÁN ----
add('gl_drafts', { versionCode: 'Đề cương', docTitle: 'Đề cương nội dung Đề án thành lập Quỹ ĐTMH tỉnh Gia Lai', docType: 'Đề cương chi tiết', status: 'Bản thảo' }, [re('Dự thảo Đề án/Đề cương nội dung')], { dateFromFiles: true })
add('gl_drafts', { versionCode: 'Draft', docTitle: 'Draft Đề án thành lập Quỹ ĐTMH tỉnh Gia Lai (bản soạn trước Lần 1)', docType: 'Dự thảo Đề án', status: 'Bản thảo' }, [re('Dự thảo Đề án/Draft_Đề án')], { dateFromFiles: true })
add('gl_drafts', { versionCode: 'Lần 1', docTitle: 'Dự thảo (Lần 1) Đề án thành lập Quỹ ĐTMH tỉnh Gia Lai – tài liệu phục vụ hội thảo và lấy ý kiến', docType: 'Dự thảo Đề án', status: 'Đang phản biện',
  reviewFeedback: 'Gửi lấy ý kiến các sở, ngành theo CV 5190/SKHCN-TTKPKH&ĐMST ngày 28/11/2026. Xem "Bảng tổng hợp góp ý" và "Tổng hợp góp ý trọng tâm & phương án tiếp thu, giải trình" (06/12/2026).' },
  [re('Gia Lai/Dự thảo_Đề án Thành lập Quỹ ĐTMH Gia Lai \\(Lần 1\\)\\.docx$'), re('Văn bản trao đổi UEH - Gia Lai/Dự thảo_Đề án'), re('Gia Lai/Dự thảo_Đề án Thành lập Quỹ ĐTMH Gia Lai \\(Lần 1\\)\\.pdf$')], { dateFromFiles: true })
add('gl_drafts', { versionCode: 'V11', docTitle: 'Dự thảo Điều lệ Quỹ ĐTMH tỉnh Gia Lai (khung chuyển từ Điều lệ TP.HCM V11)', docType: 'Dự thảo Điều lệ Quỹ', status: 'Bản thảo' }, [re('Du_thao_Dieu_le_Quy_DTMH_tinh_Gia_Lai_tu_TPHCM_V11')], { dateFromFiles: true })
add('gl_drafts', { versionCode: 'Hoàn chỉnh', docTitle: 'Dự thảo Điều lệ Quỹ ĐTMH tỉnh Gia Lai – bản hoàn chỉnh (bản sạch và bản highlight)', docType: 'Dự thảo Điều lệ Quỹ', status: 'Bản thảo' }, [re('Du_thao_Dieu_le_Quy_DTMH_tinh_Gia_Lai_Hoan_chinh_')], { dateFromFiles: true })
add('gl_drafts', { versionCode: 'Lần 1', docTitle: 'Dự thảo Điều lệ Công ty cổ phần Quỹ ĐTMH tỉnh Gia Lai (Lần 1, update)', docType: 'Dự thảo Điều lệ Quỹ', status: 'Đang phản biện' },
  [re('Gia Lai/Dự thảo điều lệ .{3} ĐTMH Gia Lai - update\\.docx$'), re('^Dự thảo_Điều lệ Quỹ ĐTMH Gia Lai \\(Lần 1\\)\\.pdf$')], { dateFromFiles: true })
add('gl_drafts', { versionCode: 'Slide', docTitle: 'Báo cáo dự thảo Đề án (Lần 1) – slide trình bày hội thảo', docType: 'Slide & báo cáo hội thảo', status: 'Đang phản biện' },
  [re('^Báo cáo dự thảo đề án lần 1\\.'), re('Gia Lai/UEH_De_an_Quy_DTMH_Gia_Lai\\.pdf$'), re('^output/UEH_De_an_Quy_DTMH_Gia_Lai\\.'), re('^Slide đề án Quỹ ĐTMH Gia Lai_góp ý')], { dateFromFiles: true })
add('gl_drafts', { versionCode: 'Tham luận', docTitle: 'Bài tham luận và slide tại Hội thảo khoa học "Thúc đẩy đổi mới sáng tạo trong doanh nghiệp Gia Lai" (23/10/2026)', docType: 'Slide & báo cáo hội thảo', status: 'Bản hoàn thiện' },
  [re('UEH_Bài tham luận_Quỹ đầu tư mạo hiểm Gia Lai'), re('^UEH_Slides_Tham luận tại Gia Lai')], { dateFromFiles: true })
add('gl_drafts', { versionCode: 'Phát biểu', docTitle: 'Bài phát biểu của lãnh đạo UEH tại Hội thảo lấy ý kiến Dự thảo Đề án', docType: 'Slide & báo cáo hội thảo', status: 'Bản hoàn thiện' }, [re('^Bài phát biểu hội thảo Quỹ ĐTMH\\.docx$'), re('^UEH_Phát biểu\\.docx$')], { dateFromFiles: true })
add('gl_drafts', { versionCode: '06/12/2026', docTitle: 'Tổng hợp góp ý trọng tâm và phương án tiếp thu, giải trình', docType: 'Tổng hợp góp ý & giải trình', status: 'Đang phản biện',
  reviewFeedback: '08 đơn vị có góp ý cụ thể; 09 đơn vị thống nhất với dự thảo; một nhóm đơn vị chưa có văn bản phản hồi. Các kết luận tiếp thu/giải trình là phương án đề xuất để thảo luận tại hội thảo.' },
  [re('Tóm tắt góp ý cốt lõi và giải trình'), re('Tong_hop_gop_y_cot_loi_va_tiep_thu')], { dateFromFiles: true })
add('gl_drafts', { versionCode: 'Thống kê', docTitle: 'Thống kê ý kiến phản hồi của các cơ quan, đơn vị (tài liệu thảo luận hội thảo)', docType: 'Tổng hợp góp ý & giải trình', status: 'Bản hoàn thiện' }, [re('Thong_ke_tinh_hinh_gop_y')], { dateFromFiles: true })
add('gl_drafts', { versionCode: 'Đối chiếu', docTitle: 'Đối chiếu & phản hồi góp ý của Hội Doanh nhân trẻ tỉnh Gia Lai (CV 36/CV-DNTGL)', docType: 'Tổng hợp góp ý & giải trình', status: 'Bản hoàn thiện' }, [re('Doi_chieu_gop_y_Hoi_Doanh_nhan_tre')], { dateFromFiles: true })
add('gl_drafts', { versionCode: 'Slide theo góp ý', docTitle: 'Báo cáo chỉnh sửa slide theo ý kiến tiếp thu và danh mục tiếp thu chỉnh sửa Đề án, Điều lệ', docType: 'Tổng hợp góp ý & giải trình', status: 'Đang phản biện' },
  [re('^output/Bao_cao_chinh_sua_Slide_theo_gop_y'), re('^output/Danh_muc_tiep_thu')], { dateFromFiles: true })
add('gl_drafts', { versionCode: 'Ghi chú', docTitle: 'Ghi chú giải trình và điểm nhấn Đề án (chuẩn bị trao đổi với Sở KH&CN ngày 22/11/2026)', docType: 'Tổng hợp góp ý & giải trình', status: 'Bản thảo' }, [re('Ghi chú nội bộ - Đề án')], { dateFromFiles: true })

// ---- LỊCH LÀM VIỆC & HỘI THẢO ----
add('gl_meetings', { meetingTitle: 'Trao đổi về Đề án Quỹ ĐTMH Gia Lai với HCM VIF', meetingDate: '2026-11-12T10:30', location: 'SIHUB, 123 Trương Định, phường Xuân Hòa, TP.HCM',
  participants: 'Nhóm tư vấn UEH; lãnh đạo Sở KH&CN, lãnh đạo và viên chức Trung tâm (Gia Lai); đại diện HCM VIF', status: 'Đã hoàn thành',
  outcomes: 'Ba mục tiêu: (1) tìm hiểu tiến độ giải ngân, số hồ sơ, vướng mắc của HCM VIF; (2) cách TP.HCM vận động cổ đông tư nhân góp vốn; (3) xin tài liệu tham khảo, bộ tiêu chí định lượng. Dự kiến 10h30–11h30; đầu mối phía Gia Lai: bà Lê Uyên Chi.' },
  [re('Chuẩn bị Trao đổi về Đề án Quỹ ĐTMH Gia Lai \\(12\\.11\\.2026\\)')], { fileKey: 'minutesFile' })
add('gl_meetings', { meetingTitle: 'Hội thảo khoa học "Thúc đẩy đổi mới sáng tạo trong doanh nghiệp Gia Lai: chính sách hỗ trợ, công nghệ chiến lược và chuyển đổi số"', meetingDate: '2026-10-23', location: 'Gia Lai',
  participants: 'Sở KH&CN tỉnh Gia Lai (chủ trì); UEH – PGS.TS. Phan Thị Bích Nguyệt, TS. Tô Công Nguyên Bảo (tham luận)', status: 'Đã hoàn thành',
  outcomes: 'Tham luận "Từ vốn mồi đến hệ sinh thái đổi mới sáng tạo: định vị các nguyên tắc khi thiết kế Quỹ ĐTMH tại tỉnh Gia Lai". Theo bài phát biểu của UEH, các buổi làm việc ngày 22 và 23/10/2026 UEH đề xuất xây dựng Đề án.' },
  [re('UEH_Slides_Tham luận tại Gia Lai')], { fileKey: 'minutesFile', reuse: true })
add('gl_meetings', { meetingTitle: 'Hội thảo lấy ý kiến Dự thảo Đề án thành lập Quỹ ĐTMH tỉnh Gia Lai và Dự thảo Điều lệ (lần 1)', meetingDate: '', location: 'Gia Lai',
  participants: 'Lãnh đạo UBND tỉnh, các sở, ban, ngành, chuyên gia, doanh nghiệp, nhà đầu tư; UEH', status: 'Có biên bản họp',
  outcomes: 'Ngày hội thảo chưa ghi trong file (tài liệu hội thảo lập ngày 06/12/2026). Các vấn đề đề nghị hội thảo thống nhất: phương án vốn 100 tỷ đồng làm phương án cơ sở và nguồn chứng cứ về khả năng góp vốn tư nhân – xem "Tổng hợp góp ý trọng tâm".' },
  [re('^Bài phát biểu hội thảo Quỹ ĐTMH\\.docx$'), re('^UEH_Phát biểu\\.docx$'), re('^Slide đề án Quỹ ĐTMH Gia Lai_góp ý')], { fileKey: 'minutesFile', reuse: true })

// ---- NHÓM CHUYÊN GIA (theo "Đề xuất cung cấp dữ liệu – bản rút gọn" và slide hội thảo) ----
;[
  ['PGS.TS. Phan Thị Bích Nguyệt', 'PGS.TS.', 'Nhóm tư vấn UEH – trình bày Đề án', 'Chủ tịch Ban Điều hành UEH Alumni'],
  ['TS. Tô Công Nguyên Bảo', 'TS.', 'Nhóm tư vấn UEH – trình bày Đề án', 'Giám đốc Chương trình song bằng quốc tế (Đề án đào tạo nguồn nhân lực trình độ quốc tế ngành Tài chính – Ngân hàng cho TP.HCM)'],
  ['TS. Nguyễn Lê Ngân Trang', 'TS.', 'Nhóm tư vấn UEH', 'Giảng viên, Khoa Tài chính, Trường Kinh doanh UEH'],
  ['ThS. Trần Thị Thảo Quyên', 'ThS.', 'Trợ lý khoa học UEH', ''],
  ['Bùi Lệ Vi', '', 'Trợ lý khoa học UEH', 'Giảng viên, Khoa Tài chính – Kế toán, UEH Mekong'],
  ['Đào Thị Tuyết Nhung', '', 'Trợ lý khoa học UEH', ''],
  ['Lê Thảo Như', '', 'Trợ lý khoa học UEH', ''],
].forEach(([fullName, academicTitle, role, note]) => add('gl_experts', { fullName, academicTitle, role, note }))

// ---- THƯ VIỆN PHÁP LÝ & THAM KHẢO ----
const TK = 'Tham khảo/'
const lib = (docTitle, o, pat) => add('gl_legal_lib', { docTitle, ...o }, [re(pat)])
const PL = 'Văn bản pháp lý các cấp', OT = 'Tài liệu tham khảo khác'
lib('Nghị định 264/2025/NĐ-CP về Quỹ đầu tư mạo hiểm quốc gia và quỹ đầu tư mạo hiểm của địa phương', { number: '264/2025/NĐ-CP', docGroup: PL, legalScope: 'Nghị định (Chính phủ)', issuer: 'Chính phủ', yearIssued: '2025', keyApplication: 'Căn cứ pháp lý chính thành lập Quỹ ĐTMH địa phương', note: 'Ban hành 14/10/2025 (theo công văn Hội DNT).' }, '264nd\\.signed\\.pdf$')
lib('Nghị định 265/2025/NĐ-CP', { number: '265/2025/NĐ-CP', docGroup: PL, legalScope: 'Nghị định (Chính phủ)', issuer: 'Chính phủ', yearIssued: '2025', note: 'Số hiệu theo tên file (265nd.signed.pdf); tiêu đề chưa đọc được từ file scan.' }, '265nd\\.signed\\.pdf$')
lib('Nghị định 365/2026/NĐ-CP', { number: '365/NĐ-CP', docGroup: PL, legalScope: 'Nghị định (Chính phủ)', issuer: 'Chính phủ', yearIssued: '2026', note: 'Số hiệu theo tên file (365-ndcp.signed.pdf); file ký số 06/01/2026.' }, '365-ndcp\\.signed\\.pdf$')
lib('Nghị định 366/2025/NĐ-CP', { number: '366/2025/NĐ-CP', docGroup: PL, legalScope: 'Nghị định (Chính phủ)', issuer: 'Chính phủ', yearIssued: '2025', keyApplication: 'Khoản 1 Điều 8: hồ sơ Đề án thành lập doanh nghiệp (Sở Tài chính viện dẫn)', note: 'Số hiệu theo công văn Sở Tài chính; file ký số 07/01/2026.' }, '366-pdfndcp\\.signed\\.pdf$')
lib('Luật Tổ chức chính quyền địa phương 72/2025/QH15', { number: '72/2025/QH15', docGroup: PL, legalScope: 'Luật (Quốc hội)', issuer: 'Quốc hội', yearIssued: '2025' }, '72-2025-qh15\\.pdf$')
lib('Văn bản 68/QH (68qh.signed.pdf)', { number: '68/QH', docGroup: PL, legalScope: 'Luật (Quốc hội)', issuer: 'Quốc hội', yearIssued: '2025', note: 'Tên theo file; ký số 16/07/2025; tiêu đề chưa đọc được từ file scan.' }, '68qh\\.signed\\.pdf$')
lib('Văn bản 89/QH (89qh.signed.pdf)', { number: '89/QH', docGroup: PL, legalScope: 'Luật (Quốc hội)', issuer: 'Quốc hội', yearIssued: '2025', note: 'Tên theo file; ký số 16/07/2025; tiêu đề chưa đọc được từ file scan.' }, '89qh\\.signed\\.pdf$')
lib('Nghị quyết 59 (59.signed.pdf, 59tiep.pdf)', { number: '59', docGroup: PL, legalScope: 'Tài liệu TW', issuer: '', yearIssued: '', note: 'Tên theo file; 59.signed.pdf ký số 08/07/2020; 59tiep.pdf là phần tiếp theo. Tiêu đề chưa đọc được từ file scan.' }, TK + '59(\\.signed|tiep)\\.pdf$')
lib('Nghị quyết 52-NQ/TW ngày 27/9/2019 của Bộ Chính trị (chủ động tham gia Cách mạng công nghiệp lần thứ tư)', { number: '52-NQ/TW', docGroup: PL, legalScope: 'Tài liệu TW', issuer: 'Bộ Chính trị', yearIssued: '2019' }, '52-nq_tw')
lib('Nghị quyết 57-NQ/TW ngày 22/12/2024 của Bộ Chính trị (đột phá phát triển khoa học, công nghệ, đổi mới sáng tạo và chuyển đổi số quốc gia)', { number: '57-NQ/TW', docGroup: PL, legalScope: 'Tài liệu TW', issuer: 'Bộ Chính trị', yearIssued: '2024' }, TK + '57nqtw\\.pdf$')
lib('Nghị quyết 66-NQ/TW', { number: '66-NQ/TW', docGroup: PL, legalScope: 'Tài liệu TW', issuer: 'Bộ Chính trị', note: 'Số hiệu theo tên file (66nqtw.pdf); file scan.' }, '66nqtw\\.pdf$')
lib('Nghị quyết 68-NQ/TW', { number: '68-NQ/TW', docGroup: PL, legalScope: 'Tài liệu TW', issuer: 'Bộ Chính trị', note: 'Số hiệu theo tên file (68nqtw.pdf); file scan.' }, '68nqtw\\.pdf$')
lib('Kết luận 69-KL/TW', { number: '69-KL/TW', docGroup: PL, legalScope: 'Tài liệu TW', issuer: '', note: 'Số hiệu theo tên file (69kltw.pdf); file không mở được bằng trình đọc PDF.' }, '69kltw\\.pdf$')
lib('Văn kiện Đại hội Đảng toàn quốc lần thứ XIII (tập 1)', { number: '', docGroup: PL, legalScope: 'Tài liệu TW', issuer: 'Đảng Cộng sản Việt Nam', note: 'Tên theo file vkdhxiiitap1.pdf (291 trang, file scan).' }, 'vkdhxiiitap1\\.pdf$')
lib('Kế hoạch hành động số 22-KH/TU ngày 03/9/2025 của Tỉnh ủy Gia Lai thực hiện Nghị quyết 57-NQ/TW', { number: '22-KH/TU', docGroup: PL, legalScope: 'Văn bản Tỉnh', issuer: 'Tỉnh ủy Gia Lai', yearIssued: '2025' }, 'KH_22-TU-trien_khai_NQ57')
lib('Báo cáo giải trình của UBND TP. Hà Nội về Đề án thí điểm thành lập Quỹ ĐTMH thành phố', { number: '', docGroup: OT, legalScope: 'Đề án thực tiễn', issuer: 'UBND TP. Hà Nội', yearIssued: '2025', note: 'Bổ sung nội dung theo ý kiến thẩm tra của Ban Kinh tế – Ngân sách HĐND Thành phố.' }, 'BCgiitrnh1\\.pdf$')
lib('Nghị quyết 60/NQ-HĐND (Hải Phòng) phê duyệt Đề án thành lập Quỹ ĐTMH và Phụ lục Đề án', { number: '60/NQ-HĐND', docGroup: OT, legalScope: 'Nghị quyết HĐND tỉnh', issuer: 'HĐND TP. Hải Phòng', yearIssued: '2025', note: 'Nằm trong thư mục Khánh Hòa của hồ sơ; gồm Nghị quyết (NQ-60) và Phụ lục Đề án (PL-NQ-60), ký số 29/10/2025.' }, 'Khánh Hòa/(PL-)?NQ-60\\.pdf$')
lib('Đề án thành lập Quỹ ĐTMH tỉnh Khánh Hòa (dự thảo)', { number: '', docGroup: OT, legalScope: 'Đề án thực tiễn', issuer: 'UBND tỉnh Khánh Hòa', yearIssued: '2026' }, 'Khánh Hòa/Dth Đề án')
lib('Đề án thành lập Quỹ ĐTMH TP.HCM (Tờ trình và dự thảo lần 6)', { number: '', docGroup: OT, legalScope: 'Đề án thực tiễn', issuer: 'UBND TP.HCM / Sở KH&CN TP.HCM', yearIssued: '2026', note: 'Gồm Tờ trình phê duyệt Đề án (23 trang) và Dự thảo Đề án lần 6 (57 trang, tháng 02/2026).' }, 'TP\\.HCM/(Đề án Thành lập quỹ ĐTMH TP\\.HCM|Dự thảo Đề án Thành lập quỹ)')
lib('Dự thảo Điều lệ Công ty cổ phần Quỹ ĐTMH TP.HCM (V11, gửi Sở Tài chính)', { number: '', docGroup: OT, legalScope: 'Đề án thực tiễn', issuer: 'TP.HCM', yearIssued: '2026', keyApplication: 'Khung Điều lệ để chuyển sang Gia Lai' }, 'TP\\.HCM/Dự thảo Điều lệ Quỹ')
lib('Vietnam Innovation and Private Capital Report 2026', { number: '', docGroup: OT, legalScope: 'Báo cáo nghiên cứu', issuer: '', yearIssued: '2026', note: '127 trang.' }, 'vietnam-innovation-and-private-capital-report-2026\\.pdf$')
lib('Tài liệu quốc tế: SBIC (Small Business Investment Company, Hoa Kỳ)', { number: '', docGroup: OT, legalScope: 'Kinh nghiệm quốc tế', issuer: '', note: 'Tên theo file SBIC.pdf (36 trang, scan).' }, TK + 'SBIC\\.pdf$')
lib('Tài liệu quốc tế: Israel', { number: '', docGroup: OT, legalScope: 'Kinh nghiệm quốc tế', issuer: '', note: 'Tên theo file Israel.pdf (7 trang, scan).' }, TK + 'Israel\\.pdf$')
lib('Tài liệu quốc tế: Yoma Fund', { number: '', docGroup: OT, legalScope: 'Kinh nghiệm quốc tế', issuer: '', note: 'Gồm 2 file: Yoma Fund.pdf và Yoma 2.pdf (scan).' }, TK + 'Yoma')
lib('Tài liệu tham khảo: HCM VIF', { number: '', docGroup: OT, legalScope: 'Đề án thực tiễn', issuer: '', note: 'Tên theo file vif.pdf (4 trang, scan).' }, TK + 'vif\\.pdf$')
lib('Tài liệu tham khảo: hn.pdf', { number: '', docGroup: OT, legalScope: 'Đề án thực tiễn', issuer: '', note: 'Tên theo file hn.pdf (5 trang, scan); có thể liên quan Hà Nội – cần xác nhận.' }, TK + 'hn\\.pdf$')

/* ---------- 3. Gắn file vào bản ghi (mỗi file gốc chỉ xuất hiện 1 lần trong kho) ---------- */
const matched = new Set()
const records = []
let n = 0
for (const e of E) {
  const seen = new Set()
  const files = []
  for (const p of e.files) {
    for (const f of all) {
      if (!p.test(f.rel)) continue
      const c = canon.get(f.hash)
      matched.add(f.rel); matched.add(c.rel)
      if (seen.has(c.rel)) continue
      seen.add(c.rel); files.push(c)
    }
  }
  const mk = (c) => ({ name: path.posix.basename(c.rel), rel: c.rel, type: mimeOf(path.posix.basename(c.rel), fs.readFileSync(c.full).slice(0, 2)), size: c.size, at: new Date(c.mtime).toISOString() })
  const data = { ...e.data }
  const key = e.fileKey || (e.module === 'gl_experts' ? null : e.module === 'gl_surveys' || e.module === 'gl_legal_lib' || e.module === 'gl_drafts' || e.module === 'docs' ? 'files' : null)
  if (key && files.length) data[key] = files.map(mk)
  if (e.dateFromFiles && files.length) data.updatedAt = new Date(Math.max(...files.map((f) => +f.mtime))).toISOString().slice(0, 10)
  const id = `${PID}_${e.module}_${String(++n).padStart(3, '0')}`
  records.push({ kind: 'items', id, data: { id, projectId: PID, module: e.module, createdBy: '@admin', updatedBy: '@admin', createdAt: '2026-12-12T00:00:00.000Z', updatedAt: '2026-12-12T00:00:00.000Z', ...data }, files })
}
const orphan = all.filter((f) => canon.get(f.hash) === f && ![...matched].some((m) => m === f.rel))
const dupMapped = dupes.filter((f) => !matched.has(f.rel))
const usedFiles = new Map()
for (const r of records) for (const f of r.files) usedFiles.set(f.rel, f)

/* ---------- 4. Bản ghi dự án ---------- */
const MODS = [
  ['docs', 'Văn bản & hồ sơ', 'FileText', 'Công văn đi/đến (Sở KH&CN, Sở Tài chính, các sở ngành góp ý), quyết định, thư ngỏ – lưu file gốc, số hiệu, trạng thái.'],
  ['gl_legal_lib', 'Thư viện Pháp lý & Tham khảo', 'Library', 'Luật, Nghị định, Nghị quyết TW/tỉnh và đề án quỹ của các địa phương khác để tham khảo.'],
  ['gl_surveys', 'Khảo sát & Dữ liệu Đầu vào', 'Database', 'Danh mục dữ liệu UEH đề nghị và số liệu các sở ngành, Hội Doanh nhân trẻ gửi lại Sở KH&CN.'],
  ['gl_drafts', 'Soạn thảo & Biên tập Đề án', 'BookOpenCheck', 'Đề cương, Dự thảo Đề án, Dự thảo Điều lệ, slide hội thảo và tổng hợp góp ý – giải trình.'],
  ['gl_meetings', 'Lịch làm việc & Hội thảo', 'CalendarClock', 'Buổi làm việc, trao đổi và hội thảo của dự án.'],
  ['gl_experts', 'Nhóm Chuyên gia', 'UsersRound', 'Nhóm tư vấn UEH và trợ lý.'],
  ['expenses', 'Chi phí & quyết toán', 'Calculator', 'Từng khoản chi, chứng từ, trạng thái thanh toán và tổng hợp theo loại (chưa có số liệu trong hồ sơ).'],
]
const project = {
  id: PID, name: 'Quỹ đầu tư mạo hiểm Gia Lai', code: 'UEH-QDTMH-GL', color: '#ea580c',
  partner: 'UBND tỉnh Gia Lai – Sở Khoa học và Công nghệ – UEH',
  objective: 'Hoàn thiện Đề án thành lập Quỹ đầu tư mạo hiểm tỉnh Gia Lai (Công ty cổ phần Quỹ đầu tư mạo hiểm tỉnh Gia Lai) và Dự thảo Điều lệ Quỹ.',
  description: 'Dự án tư vấn của UEH cho Sở KH&CN tỉnh Gia Lai: xây dựng Đề án thành lập Quỹ đầu tư mạo hiểm tỉnh Gia Lai và Điều lệ Quỹ theo Nghị định 264/2025/NĐ-CP. Nhóm tư vấn UEH: PGS.TS. Phan Thị Bích Nguyệt, TS. Tô Công Nguyên Bảo, TS. Nguyễn Lê Ngân Trang. Dự thảo lần 1 đã lấy ý kiến các sở, ngành (CV 5190/SKHCN-TTKPKH&ĐMST).',
  startDate: null, endDate: null,
  categories: [
    { id: 'c01', no: '01', name: 'Văn bản & hồ sơ', icon: 'FileText' },
    { id: 'gl01', no: '02', name: 'Thư viện Pháp lý & Tham khảo', icon: 'Library' },
    { id: 'gl02', no: '03', name: 'Khảo sát & Dữ liệu Đầu vào', icon: 'Database' },
    { id: 'gl03', no: '04', name: 'Soạn thảo & Biên tập Đề án', icon: 'BookOpenCheck' },
    { id: 'gl04', no: '05', name: 'Lịch làm việc & Hội thảo', icon: 'CalendarClock' },
    { id: 'gl05', no: '06', name: 'Nhóm Chuyên gia', icon: 'UsersRound' },
    { id: 'c08', no: '07', name: 'Chi phí & quyết toán', icon: 'Calculator' },
  ],
  tags: [{ id: 'glt1', name: 'Pháp lý', color: '#0284c7' }, { id: 'glt2', name: 'Vốn mồi', color: '#d97706' }, { id: 'glt3', name: 'Góp ý sở ngành', color: '#059669' }, { id: 'glt4', name: 'Dữ liệu đầu vào', color: '#7c3aed' }],
  modulesConfig: MODS.map(([moduleKey, customTitle, customIcon, customDesc], i) => ({ moduleKey, isEnabled: true, customTitle, customDesc, customIcon, sortOrder: i + 1 })),
}

/* ---------- 5. Báo cáo / ghi ---------- */
const fmt = (b) => (b / 1048576).toFixed(1) + ' MB'
const totalBytes = [...usedFiles.values()].reduce((s, f) => s + f.size, 0)
console.log(`Thư mục: ${ROOT}\nFile quét được: ${all.length} (đã bỏ file rác); trùng nội dung: ${dupes.length}; file duy nhất sẽ tải: ${usedFiles.size} (${fmt(totalBytes)})`)
const per = {}; records.forEach((r) => { per[r.data.module] = (per[r.data.module] || 0) + 1 }); console.log('Bản ghi:', per)
dupes.forEach((f) => console.log(`  = trùng nội dung, KHÔNG tải: ${f.rel}  →  dùng: ${canon.get(f.hash).rel}`))
if (orphan.length) { console.log(`\nFile duy nhất chưa gắn bản ghi nào (${orphan.length}) – KHÔNG tải:`); orphan.forEach((f) => console.log('  - ' + f.rel)) }

const envF = {}
for (const f of ['.env', '.env.local', '.env.upload.local']) if (fs.existsSync(f)) for (const l of fs.readFileSync(f, 'utf8').split(/\r?\n/)) { const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/); if (m && !process.env[m[1]]) envF[m[1]] = m[2].replace(/^['"]|['"]$/g, '') }
const env = { ...envF, ...process.env }
const URL_ = env.SUPABASE_URL || env.VITE_SUPABASE_URL, KEY = env.SUPABASE_SERVICE_ROLE_KEY
if (DRY) { console.log('\nCHẠY THỬ – chưa ghi gì lên Supabase.'); process.exit(0) }
if (!URL_ || !KEY) die('Thiếu SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY (.env.upload.local).')
const sb = createClient(URL_, KEY, { auth: { persistSession: false, autoRefreshToken: false } })

// lấy thành viên & người tạo từ dự án Rennes (cùng đội ngũ)
const { data: rp, error: e1 } = await sb.from('records').select('data').eq('kind', 'projects').eq('id', 'p_rennes').single()
if (e1 || !rp) die('Không đọc được dự án p_rennes để lấy danh sách thành viên: ' + (e1?.message || ''))
const admin = rp.data.createdBy
const { data: ex } = await sb.from('records').select('data').eq('kind', 'projects').eq('id', PID).maybeSingle()
const nowIso = new Date().toISOString()
const projRec = { ...project, createdBy: admin, createdAt: ex?.data?.createdAt || nowIso, members: ex?.data?.members || [{ userId: 'u_92d603a398', role: 'manager' }, { userId: 'u_8c6882834c', role: 'assistant' }], joinCode: ex?.data?.joinCode || (crypto.randomBytes(2).toString('hex') + '-' + crypto.randomBytes(2).toString('hex')).toUpperCase() }
{ const { error } = await sb.from('records').upsert({ kind: 'projects', id: PID, data: projRec, updated_at: nowIso }, { onConflict: 'kind,id' }); if (error) die('Không lưu được dự án: ' + error.message) }
console.log(`\n✔ Dự án ${PID} (mã tham gia ${projRec.joinCode}), ${projRec.members.length} thành viên.`)

// tải file (bỏ qua file đã có trong kho cùng đường dẫn → không trùng)
const existing = new Set()
for (let off = 0; ; off += 100) {
  const { data, error } = await sb.storage.from(BUCKET).list(`${PID}/gialai`, { limit: 100, offset: off })
  if (error || !data?.length) break
  data.forEach((o) => existing.add(`${PID}/gialai/${o.name}`)); if (data.length < 100) break
}
let up = 0, skip = 0, fail = 0
for (const f of usedFiles.values()) {
  const key = storageKey(f.rel)
  if (existing.has(key)) { skip++; continue }
  const buf = fs.readFileSync(f.full)
  let err
  for (let t = 1; t <= 3; t++) { const r = await sb.storage.from(BUCKET).upload(key, buf, { contentType: mimeOf(path.posix.basename(f.rel), buf.slice(0, 2)), upsert: true }); err = r.error; if (!err) break; await new Promise((r2) => setTimeout(r2, t * 1000)) }
  if (err) { fail++; console.error(`  ✖ ${f.rel}: ${err.message}`); continue }
  up++; console.log(`  ↑ (${up}) ${f.rel}`)
}
console.log(`✔ File: tải mới ${up}, đã có sẵn ${skip}${fail ? `, LỖI ${fail}` : ''}.`)
if (fail) die('Còn file lỗi – chưa lưu bản ghi để tránh liên kết hỏng. Chạy lại lệnh này (file đã tải sẽ được bỏ qua).')

// lưu bản ghi (gắn path trong kho vào từng file)
const rows = records.map((r) => {
  const d = JSON.parse(JSON.stringify(r.data))
  d.createdBy = admin; d.updatedBy = admin
  for (const v of Object.values(d)) if (Array.isArray(v)) v.forEach((f) => { if (f && f.rel) f.path = storageKey(f.rel) })
  return { kind: 'items', id: r.id, data: d, updated_at: nowIso }
})
for (let i = 0; i < rows.length; i += 50) { const { error } = await sb.from('records').upsert(rows.slice(i, i + 50), { onConflict: 'kind,id' }); if (error) die('Không lưu được bản ghi: ' + error.message) }
console.log(`✔ Đã lưu ${rows.length} bản ghi phân hệ.`)
