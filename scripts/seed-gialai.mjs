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
const MTIME = { '2026 Du thao_Dieu le Quy DTMH Gia Lai (Lan 1).pdf': '2026-11-30T00:12:00', 'Dự thảo_Đề án Thành lập Quỹ ĐTMH Gia Lai (Lần 1) (1).pdf': '2026-12-06T16:37:00' }
const all = []
;(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const full = path.join(d, e.name)
    if (e.isDirectory()) walk(full)
    else {
      const rel = nfc(path.relative(ROOT, full).split(path.sep).join('/'))
      if (SKIP.some((re) => re.test(rel))) continue
      const st = fs.statSync(full)
      const fix = Object.entries(MTIME).find(([k]) => rel.endsWith(k))
      all.push({ rel, full, size: st.size, mtime: fix ? new Date(fix[1]) : st.mtime, hash: crypto.createHash('sha1').update(fs.readFileSync(full)).digest('hex') })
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
add('docs', { title: 'Công văn UEH gửi Sở KH&CN: gửi dự thảo Đề án và Điều lệ Quỹ để lấy ý kiến, xác nhận thông tin', docType: 'Công văn đi', number: '6566/ĐHKT-VP', date: '2026-11-28', partner: 'Sở KH&CN và Trung tâm Khám phá khoa học và ĐMST tỉnh Gia Lai',
  note: 'Gồm các bản soạn: bản gốc, "đã format", "chuẩn format XSKT" (bản PDF là bản đã format). Số/ngày để trống trong file.' },
  [re('Cong van UEH gui Gia Lai \\(da format\\)\\.'), re('Cong van UEH gui Gia Lai \\(chuan format XSKT\\)\\.docx$'), re('Gia Lai/Công văn UEH gửi dự thảo\\.docx$')])
add('docs', { title: 'Công văn phúc đáp Sở KH&CN Gia Lai: gửi dự thảo Đề án và trao đổi nội dung thành lập Quỹ (bản v2)', docType: 'Công văn đi', partner: KHCN, note: 'Bản v2; số/ngày chưa có trong file.' }, [re('Công văn phúc đáp Sở KHCN Gia Lai v2\\.docx$')])
// công văn góp ý của sở ngành (kèm Công văn 5190/SKHCN-TTKPKH&ĐMST ngày 28/11/2026 của Sở KH&CN)
const GY = 'Góp ý Dự thảo Đề án & Điều lệ Quỹ (lần 1), theo CV 5190/SKHCN-TTKPKH&ĐMST của Sở KH&CN'
add('docs', { title: 'Công văn góp ý – Sở Tài chính', docType: 'Công văn đến', number: '12825/STC-DNKTTT', date: '2026-12-04', partner: 'Sở Tài chính tỉnh Gia Lai', note: GY + '. Góp ý nhiều nhất: căn cứ NĐ 366/2025, mô hình công ty cổ phần (bỏ "PPP"), vốn nhà nước 40/60 chưa có cam kết, đại diện vốn trong HĐQT, thời hạn 15 năm, phê duyệt Điều lệ. Chi tiết ở mục "Góp ý của Sở, Ban, Ngành".' }, [re('CV-STC Ve viec gop y du thao')])
add('docs', { title: 'Công văn góp ý – Sở Nội vụ', docType: 'Công văn đến', number: '9542/SNV-TCBC', date: '2026-12-02', partner: 'Sở Nội vụ tỉnh Gia Lai', note: GY + '. Góp ý: thẩm quyền cử/miễn nhiệm người đại diện vốn nhà nước; thống nhất mô hình có Ban Kiểm soát.' }, [re('C-9542_SNV-TCBC')])
add('docs', { title: 'Công văn góp ý – Sở Tư pháp', docType: 'Công văn đến', number: '4355/STP-NV1', date: '2026-12-02', partner: 'Sở Tư pháp tỉnh Gia Lai', note: GY + '. Góp ý: bổ sung Luật Đầu tư 143/2025 (nhà đầu tư nước ngoài); thống nhất 07 lĩnh vực và tỷ trọng; vai trò đơn vị quản lý được thuê.' }, [re('C-4355_STP-NV1')])
add('docs', { title: 'Công văn góp ý – Thanh tra tỉnh', docType: 'Công văn đến', number: '2787/TTT-VP', date: '2026-12-02', partner: 'Thanh tra tỉnh Gia Lai', note: GY + '. Góp ý: bỏ cụm "các hình thức đầu tư khác"; bổ sung kiểm toán nhà nước bên cạnh kiểm toán độc lập.' }, [re('C-2787_TTT-VP')])
add('docs', { title: 'Công văn góp ý – Ban Quản lý Khu kinh tế', docType: 'Công văn đến', number: '5030/BQL-VP', date: '', partner: 'Ban Quản lý Khu kinh tế tỉnh Gia Lai', note: GY + '. Ngày văn bản: bảng tổng hợp ghi 02/10/2026, file ghi "tháng 10 năm 2026" – cần đối chiếu bản gốc. Góp ý: số thành viên HĐQT giữa Đề án và Điều lệ; cơ chế giải quyết tranh chấp; thời hạn pháp nhân 15 năm so với chu kỳ đầu tư 10 năm.' }, [re('C-5030_BQL-VP')])
add('docs', { title: 'Công văn góp ý – Ban Quản lý dự án các công trình giao thông và dân dụng', docType: 'Công văn đến', number: '7864/BQLGT-KHTĐ', date: '2026-12-02', partner: 'Ban QLDA các công trình giao thông và dân dụng tỉnh Gia Lai', note: GY + '. Góp ý: bổ sung vật liệu xây dựng xanh, hạ tầng giao thông thông minh, chuyển đổi số xây dựng như ví dụ công nghệ trong các nhóm ưu tiên.' }, [re('C-7864 BQL-KHTD')])
add('docs', { title: 'Công văn góp ý – Hội Doanh nhân trẻ tỉnh Gia Lai', docType: 'Công văn đến', number: '36/CV-DNTGL', date: '2026-11-23', partner: 'Hội Doanh nhân trẻ tỉnh Gia Lai', note: GY + '. Hội đồng thuận mô hình và cơ cấu vốn đề xuất. Góp ý: cơ chế thoái vốn, quy mô 100 tỷ và hấp thụ vốn, đồng đầu tư giai đoạn sớm, chi phí quản lý, quyền cổ đông nhỏ, nguồn dự án, vai trò của Hội.' }, [re('GÓP Ý DỰ THẢO CỦA SỞ BAN NGÀNH/C-Hội Doanh nhân trẻ')])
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
add('gl_surveys', { code: 'B1', dataTitle: 'Dữ liệu Hội Doanh nhân trẻ tỉnh Gia Lai', source: 'Hội Doanh nhân trẻ tỉnh Gia Lai', dataType: 'Nhóm I: Khảo sát Nhu cầu vốn & Thực trạng DN/HTX', status: 'Đã nhận số liệu', updatedDate: '2026-11-10', sampleCount: '272 hội viên',
  reportedContent: 'Hội có 272 hội viên (cập nhật 09/11/2026): 167 phía Đông (Bình Định cũ), 102 phía Tây (Gia Lai cũ), 3 chưa xác định địa bàn. Chưa có hội viên ký cam kết góp vốn. Nhóm quan tâm: chế biến nông sản, năng lượng, công nghệ, bất động sản – hạ tầng (mới ở mức chưa liên hệ hoặc trao đổi sơ bộ). Hội sẽ khảo sát ý định góp vốn trong 30 ngày kể từ khi nhận phương án cấu trúc quỹ. Điểm nghẽn: định giá tài sản trí tuệ, nguồn dự án ít, chi phí thẩm định vùng xa (Pleiku – Quy Nhơn khoảng 170 km), thiếu chuyên gia đầu tư, chưa có thị trường thứ cấp để thoái vốn.',
  note: 'Công văn số 32/CV-DNT ngày 10/11/2026 của Hội DNT, phúc đáp CV 4638/SKHCN-TTKPKH&ĐMST ngày 03/11/2026.' }, [re(DI + 'Dữ liệu Hội Doanh nhân trẻ')])
add('gl_surveys', { code: 'B2', dataTitle: 'Dữ liệu Sở Tài chính', source: 'Sở Tài chính tỉnh Gia Lai', dataType: 'Nhóm V: Thuế, Tài chính & Tình hình Doanh nghiệp', status: 'Đã nhận số liệu', updatedDate: '2026-11-06', sampleCount: '2.075 DN mới',
  reportedContent: 'Quỹ Đầu tư phát triển tỉnh: nguồn vốn 750,816 tỷ đồng đến 30/9/2026 (vốn chủ sở hữu 682,050 tỷ; vốn huy động 68,766 tỷ), cho vay tối thiểu 5,5%/năm. QĐ 122/2026/QĐ-UBND: giảm 100% tiền thuê lại đất trong 5 năm đầu cho DN công nghệ cao tư nhân, DNNVV, DN khởi nghiệp sáng tạo. Đến hết 30/6/2026: 2.075 doanh nghiệp đăng ký mới, tổng vốn đăng ký 29.504 tỷ đồng (bình quân khoảng 14,2 tỷ/DN).',
  note: 'Công văn số 11578/STC-DNKTTT ngày 06/11/2026 của Sở Tài chính.' }, [re(DI + 'Dữ liệu Sở Tài chính')])
add('gl_surveys', { code: 'B3', dataTitle: 'Dữ liệu Thuế tỉnh Gia Lai', source: 'Thuế tỉnh Gia Lai', dataType: 'Nhóm V: Thuế, Tài chính & Tình hình Doanh nghiệp', status: 'Đã nhận số liệu', sampleCount: 'Không có dữ liệu',
  reportedContent: 'Thuế tỉnh không có dữ liệu thuộc phạm vi quản lý để cung cấp (Quỹ hỗ trợ DNNVV, Quỹ Đầu tư phát triển tỉnh, tài trợ – viện trợ, ưu đãi thuế – thuê đất – lãi vay, kinh phí vận hành giai đoạn đầu).' }, [re(DI + 'Dữ liệu Thuế tỉnh')])
add('gl_surveys', { code: 'B4', dataTitle: 'Dữ liệu Sở Công thương', source: 'Sở Công thương tỉnh Gia Lai', dataType: 'Nhóm VII: Công nghiệp Chế biến, Thương mại & Năng lượng', status: 'Đã nhận số liệu', sampleCount: '175 CCN',
  reportedContent: 'Quy hoạch 175 cụm công nghiệp (10.373,3 ha); 76/175 CCN đã có quyết định thành lập (3.579,1 ha); 48 CCN đang hoạt động, lấp đầy 81,3%, thu hút 495 dự án thứ cấp với tổng vốn 25.747 tỷ đồng. Chưa có doanh nghiệp đăng ký danh mục khởi nghiệp sáng tạo nên chưa cung cấp được danh sách DN đầu ngành dự kiến góp vốn. Thống nhất danh mục ngành ưu tiên (Phụ lục 2 của CV 4638), đề nghị nêu cơ sở đề xuất tỷ trọng.' }, [re(DI + 'Dữ liệu Sở Công thương')])
add('gl_surveys', { code: 'B5', dataTitle: 'Dữ liệu Sở Nông nghiệp & Môi trường (kèm phụ lục cơ sở chế biến và danh sách doanh nghiệp)', source: 'Sở Nông nghiệp và Môi trường tỉnh Gia Lai', dataType: 'Nhóm IV: Nông nghiệp Công nghệ cao & Nông sản, Dược liệu', status: 'Đã nhận số liệu', sampleCount: '9 cây chủ lực',
  reportedContent: 'Diện tích cây chủ lực năm 2025: cà phê 108.987 ha, cao su 86.064 ha, sắn 83.675 ha, mía 51.795 ha, điều 40.226 ha, chuối 9.742 ha, sầu riêng 8.932 ha, hồ tiêu 8.425 ha, chanh dây 4.316 ha. Chế biến: 03 nhà máy cà phê (157.000 tấn/năm), 03 nhà máy chanh dây, 09 cơ sở đóng gói sầu riêng, 38 cơ sở đóng gói chuối. Chăn nuôi: 251 dự án tại 07 vùng (vốn xây dựng khoảng 50.790 tỷ đồng) và 40 dự án lâm nghiệp (11.777,8 ha); 735 cơ sở lâm sản (theo CV 14062/SNNMT-KHTC xác nhận CV 13057 ngày 10/11/2026). Định hướng 2030 theo QĐ 1877/QĐ-UBND ngày 28/4/2026; phụ lục danh sách doanh nghiệp kèm theo.' },
  [re(DI + 'Dữ liệu_Sở Nông nghiệp & Môi trường/')])
add('gl_surveys', { code: 'C1', dataTitle: 'Phân tích tỷ trọng ngành – mô hình Portfolio Risk Management', source: 'Nhóm tư vấn UEH', dataType: '', status: 'Đang tổng hợp', note: 'Bảng tính 1 sheet "Portfolio_Risk_Model".', reportedContent: 'Mô hình phân tích tỷ trọng ngành và rủi ro danh mục (bảng tính của nhóm tư vấn).' }, [re('Phan_tich_ty_trong_nganh_Portfolio_Risk_Management\\.xlsx$')])

// ---- SOẠN THẢO & BIÊN TẬP ĐỀ ÁN ----
// Mỗi sản phẩm chính = 1 bản ghi (đặt tên theo file cuối); các bản nháp, bước trung gian chỉ là file đính kèm trong bản ghi đó.
add('gl_drafts', { versionCode: 'Lần 1', docTitle: 'Dự thảo Đề án thành lập Quỹ ĐTMH tỉnh Gia Lai (Lần 1)', docType: 'Dự thảo Đề án', status: 'Đang phản biện',
  reviewFeedback: 'Gửi lấy ý kiến các sở, ngành theo CV 5190/SKHCN-TTKPKH&ĐMST ngày 28/11/2026 và trình bày tại hội thảo 15/12/2026. Nội dung góp ý xem trong file công văn tại mục "Văn bản & hồ sơ". Các bước soạn trước đó (đề cương nội dung, bản draft) lưu kèm ở file đính kèm.' },
  [re('Gia Lai/Dự thảo_Đề án Thành lập Quỹ ĐTMH Gia Lai \\(Lần 1\\)\\.docx$'), re('Văn bản trao đổi UEH - Gia Lai/Dự thảo_Đề án'), re('Gia Lai/Dự thảo_Đề án Thành lập Quỹ ĐTMH Gia Lai \\(Lần 1\\)\\.pdf$'), re('Lần 1\\) \\(1\\)\\.pdf$'), re('Dự thảo Đề án/Đề cương nội dung'), re('Dự thảo Đề án/Draft_Đề án')], { dateFromFiles: true })
add('gl_drafts', { versionCode: 'Lần 1', docTitle: 'Dự thảo Điều lệ Công ty cổ phần Quỹ ĐTMH tỉnh Gia Lai (Lần 1)', docType: 'Dự thảo Điều lệ Quỹ', status: 'Đang phản biện',
  reviewFeedback: 'Gửi cùng Đề án để các sở, ngành góp ý. Các bước soạn trước đó (khung chuyển từ Điều lệ TP.HCM V11, bản hoàn chỉnh sạch/highlight) lưu kèm ở file đính kèm.' },
  [re('Gia Lai/Dự thảo điều lệ .{3} ĐTMH Gia Lai - update\\.docx$'), re('^Dự thảo_Điều lệ Quỹ ĐTMH Gia Lai \\(Lần 1\\)\\.pdf$'), re('2026 Du thao_Dieu le Quy DTMH'), re('Du_thao_Dieu_le_Quy_DTMH_tinh_Gia_Lai_tu_TPHCM_V11'), re('Du_thao_Dieu_le_Quy_DTMH_tinh_Gia_Lai_Hoan_chinh_')], { dateFromFiles: true })
add('gl_drafts', { versionCode: '15/12/2026', docTitle: 'Slide báo cáo Dự thảo Đề án tại Hội thảo lấy ý kiến ngày 15/12/2026', docType: 'Slide & báo cáo hội thảo', status: 'Đang phản biện',
  reviewFeedback: 'Gồm bộ slide đầy đủ (bản PDF/PowerPoint), bản slide đã chạy thử có góp ý, và báo cáo chỉnh sửa slide theo ý kiến tiếp thu. Các bản slide trước chỉ là bước trung gian.' },
  [re('^Báo cáo dự thảo đề án lần 1\\.'), re('Gia Lai/UEH_De_an_Quy_DTMH_Gia_Lai\\.pdf$'), re('^output/UEH_De_an_Quy_DTMH_Gia_Lai\\.'), re('^Slide đề án Quỹ ĐTMH Gia Lai_góp ý'), re('^output/Bao_cao_chinh_sua_Slide_theo_gop_y')], { dateFromFiles: true })
add('gl_drafts', { versionCode: '23/10/2026', docTitle: 'Bài tham luận và slide tại Hội thảo khoa học "Thúc đẩy đổi mới sáng tạo trong doanh nghiệp Gia Lai" (23/10/2026)', docType: 'Slide & báo cáo hội thảo', status: 'Bản hoàn thiện' },
  [re('UEH_Bài tham luận_Quỹ đầu tư mạo hiểm Gia Lai'), re('^UEH_Slides_Tham luận tại Gia Lai')], { dateFromFiles: true })
add('gl_drafts', { versionCode: '15/12/2026', docTitle: 'Bài phát biểu của lãnh đạo UEH tại Hội thảo lấy ý kiến Dự thảo Đề án', docType: 'Slide & báo cáo hội thảo', status: 'Bản hoàn thiện' }, [re('^Bài phát biểu hội thảo Quỹ ĐTMH\\.docx$'), re('^UEH_Phát biểu\\.docx$')], { dateFromFiles: true })
add('gl_drafts', { versionCode: '06/12/2026', docTitle: 'Tổng hợp góp ý trọng tâm và phương án tiếp thu, giải trình', docType: 'Tổng hợp góp ý & giải trình', status: 'Đang phản biện',
  reviewFeedback: 'Bảng tổng hợp ngày 04/12: 08 đơn vị góp ý cụ thể, 09 thống nhất. Sau đó có thêm góp ý của Sở NN&MT và Đại học Quy Nhơn (chưa phản hồi): hiện 10 đơn vị góp ý cụ thể, 09 thống nhất, 06 chưa có văn bản. Các kết luận tiếp thu/giải trình là phương án đề xuất để thảo luận tại hội thảo. File đính kèm gồm bản tổng hợp chính, bảng thống kê phản hồi, đối chiếu góp ý Hội DNT, danh mục tiếp thu chỉnh sửa và ghi chú nội bộ chuẩn bị.' },
  [re('Tóm tắt góp ý cốt lõi và giải trình'), re('Tong_hop_gop_y_cot_loi_va_tiep_thu'), re('Thong_ke_tinh_hinh_gop_y'), re('Doi_chieu_gop_y_Hoi_Doanh_nhan_tre'), re('^output/Danh_muc_tiep_thu'), re('Ghi chú nội bộ - Đề án')], { dateFromFiles: true })

// ---- LỊCH LÀM VIỆC & HỘI THẢO ----
add('gl_meetings', { meetingTitle: 'Trao đổi về Đề án Quỹ ĐTMH Gia Lai với HCM VIF', kind: 'Họp / trao đổi', chair: 'Nhóm tư vấn UEH', meetingDate: '2026-11-12T10:30', location: 'SIHUB, 123 Trương Định, phường Xuân Hòa, TP.HCM',
  participants: 'Nhóm tư vấn UEH; lãnh đạo Sở KH&CN, lãnh đạo và viên chức Trung tâm (Gia Lai); đại diện HCM VIF', status: 'Đã hoàn thành',
  outcomes: 'Ba mục tiêu: (1) tìm hiểu tiến độ giải ngân, số hồ sơ, vướng mắc của HCM VIF; (2) cách TP.HCM vận động cổ đông tư nhân góp vốn; (3) xin tài liệu tham khảo, bộ tiêu chí định lượng. Dự kiến 10h30–11h30; đầu mối phía Gia Lai: bà Lê Uyên Chi.' },
  [re('Chuẩn bị Trao đổi về Đề án Quỹ ĐTMH Gia Lai \\(12\\.11\\.2026\\)')], { fileKey: 'minutesFile' })
add('gl_meetings', { meetingTitle: 'Hội thảo khoa học "Thúc đẩy đổi mới sáng tạo trong doanh nghiệp Gia Lai: chính sách hỗ trợ, công nghệ chiến lược và chuyển đổi số"', kind: 'Hội thảo', chair: 'Sở KH&CN tỉnh Gia Lai', meetingDate: '2026-10-23', location: 'Gia Lai',
  participants: 'Sở KH&CN tỉnh Gia Lai (chủ trì); UEH – PGS.TS. Phan Thị Bích Nguyệt, TS. Tô Công Nguyên Bảo (tham luận)', status: 'Đã hoàn thành',
  outcomes: 'Tham luận "Từ vốn mồi đến hệ sinh thái đổi mới sáng tạo: định vị các nguyên tắc khi thiết kế Quỹ ĐTMH tại tỉnh Gia Lai". Theo bài phát biểu của UEH, các buổi làm việc ngày 22 và 23/10/2026 UEH đề xuất xây dựng Đề án.' },
  [re('UEH_Slides_Tham luận tại Gia Lai')], { fileKey: 'minutesFile', reuse: true })
add('gl_meetings', { meetingTitle: 'Hội thảo lấy ý kiến góp ý dự thảo Đề án và Điều lệ Quỹ đầu tư mạo hiểm tỉnh Gia Lai', kind: 'Hội thảo', meetingDate: '2026-12-15T08:00', location: 'Sở KH&CN tỉnh Gia Lai – Phòng họp 1, tầng 3, 38 Trường Chinh, Quy Nhơn, Gia Lai',
  chair: 'Lãnh đạo Sở KH&CN (ông Nguyễn Hữu Hà – Phó Giám đốc Sở)', online: 'Zoom (đại biểu ngoài tỉnh): ID 985 9745 1188 · mật mã 896131', contact: 'Ông Phan Đỗ Trí – chuyên viên Trung tâm KPKH&ĐMST – 0962.590.070',
  participants: 'Các sở, ban, ngành; tổ chức tài chính, quỹ đầu tư, doanh nghiệp và các bên liên quan; nhóm tư vấn UEH', status: 'Sắp diễn ra',
  agenda: ['07:30 – 08:00 | Đón tiếp đại biểu | Ban Tổ chức', '08:00 – 08:05 | Phát biểu khai mạc | Ông Nguyễn Hữu Hà – Phó Giám đốc Sở KH&CN', '08:05 – 08:10 | Phát biểu dẫn đề | TS. Đinh Công Khải – Phó Giám đốc UEH', '08:10 – 08:45 | Trình bày dự thảo Đề án thành lập Quỹ ĐTMH tỉnh Gia Lai | PGS.TS. Phan Thị Bích Nguyệt; TS. Tô Công Nguyên Bảo', '08:45 – 10:30 | Thảo luận, trao đổi và tham vấn ý kiến: (1) góp ý Đề án và Điều lệ – mô hình tổ chức, quản trị, góp vốn, huy động vốn, hoạt động đầu tư, quản trị rủi ro, tính khả thi; (2) trao đổi với doanh nghiệp và nhà đầu tư tiềm năng | Chủ trì: ông Nguyễn Hữu Hà; nhóm tư vấn UEH phối hợp', '10:30 – 10:45 | Tổng hợp, tiếp thu ý kiến góp ý và định hướng hoàn thiện Đề án, Điều lệ | Sở KH&CN và nhóm tư vấn UEH', '10:45 – 11:00 | Phát biểu kết luận và bế mạc | Ông Nguyễn Hữu Hà – Phó Giám đốc Sở KH&CN'].join('\n'),
  invitees: ['Văn phòng UBND tỉnh', 'Thanh tra tỉnh', 'Sở Tư pháp', 'Sở Tài chính', 'Sở Nội vụ', 'Sở Ngoại vụ', 'Sở Giáo dục và Đào tạo', 'Sở Nông nghiệp và Môi trường', 'Sở Xây dựng', 'Sở Công Thương', 'Sở Dân tộc và Tôn giáo', 'Ban Quản lý Khu kinh tế tỉnh', 'Ban QLDA các công trình Giao thông và Dân dụng tỉnh', 'Ban Quản lý Vườn quốc gia Kon Ka Kinh', 'Tỉnh đoàn', 'Hội Liên hiệp phụ nữ tỉnh', 'Hội Nông dân', 'Hiệp hội doanh nghiệp tỉnh Gia Lai', 'Hội Doanh nhân trẻ tỉnh', 'Đại học Quy Nhơn', 'Đại học FPT', 'Đại học Quang Trung', 'Cao đẳng Kỹ thuật Công nghệ Quy Nhơn', 'Quỹ Đầu tư phát triển tỉnh', 'Quỹ Phát triển khoa học, Công nghệ và ĐMST tỉnh', 'Công ty CP Quỹ đầu tư mạo hiểm thành phố Hồ Chí Minh', 'Công ty Cổ phần Tư vấn Đổi mới Sáng tạo FINNO', 'Công ty Cổ phần Trung tâm Ươm tạo khởi nghiệp Sông Hàn (Songhan Incubator – SHi)', 'Công ty cổ phần Dược – Trang thiết bị y tế Bình Định (Bidiphar)', 'Công ty cổ phần Becamex Bình Định', 'Công ty cổ phần Phú Tài', 'Công ty TNHH Phát triển Khoa học Quốc tế Trường Sinh', 'Công ty cổ phần Hoàng Anh Gia Lai', 'Công ty TNHH Tư vấn quản lý Tập đoàn HAKUEN', 'Công ty cổ phần Nafoods Gia Lai', 'Công ty CP vật liệu xây dựng Mỹ Quang', 'Công ty TNHH Quản lý du lịch Life', 'Công ty cổ phần phân bón và dịch vụ tổng hợp Bình Định (BIFFA)', 'Đại học Kinh tế TP.HCM: TS. Đinh Công Khải (Phó Giám đốc UEH); PGS.TS. Phan Thị Bích Nguyệt; TS. Tô Công Nguyên Bảo; ThS. Trương Minh Kiệt (Chánh Văn phòng UEH)'].join('\n'),
  outcomes: 'Giấy mời số 228/GM-SKHCN (ngày 09/12/2026) thay thế giấy mời số 225/GM-SKHCN ngày 06/12/2026; chương trình đã điều chỉnh, bắt đầu 07:30 (khai mạc 08:00). Sáu vấn đề đề nghị hội thảo thống nhất: phương án vốn và nguồn dữ liệu; thẩm quyền và nhân sự quản trị; chu kỳ đầu tư – thu hồi vốn; thuê đơn vị quản lý chuyên nghiệp; nguồn dự án và lĩnh vực ưu tiên; trình tự hoàn thiện hồ sơ để UEH hoàn chỉnh bản lần 2.' },
  [re('0228_GM-SKHCN_09122026'), re('^Bài phát biểu hội thảo Quỹ ĐTMH\\.docx$'), re('^UEH_Phát biểu\\.docx$'), re('^Slide đề án Quỹ ĐTMH Gia Lai_góp ý')], { fileKey: 'minutesFile', reuse: true })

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

// ================= BỔ SUNG (đọc kỹ hơn các văn bản) — thêm SAU các khai báo cũ để id bản ghi cũ không đổi =================
const NOFILE = 'Chưa có file trong hồ sơ; thông tin lấy theo văn bản khác viện dẫn.'
add('docs', { title: 'Giấy mời dự Hội thảo lấy ý kiến góp ý dự thảo Đề án và Điều lệ Quỹ ĐTMH tỉnh Gia Lai (15/12/2026)', docType: 'Công văn đến', number: '228/GM-SKHCN', date: '2026-12-09', partner: KHCN,
  note: 'Thay thế giấy mời số 225/GM-SKHCN ngày 06/12/2026. Hội thảo 08:00 thứ Ba 15/12/2026 tại Sở KH&CN (Phòng họp 1, tầng 3, 38 Trường Chinh, Quy Nhơn); họp trực tuyến qua Zoom cho đại biểu ngoài tỉnh. Chi tiết chương trình và danh sách mời ở mục "Lịch làm việc & Hội thảo".' }, [re('0228_GM-SKHCN_09122026')])
add('docs', { title: 'Công văn đề nghị tư vấn xây dựng Đề án triển khai Quỹ ĐTMH tỉnh Gia Lai', docType: 'Công văn đến', number: '3321/SKHCN-TTKPKH&ĐMST', date: '2026-08-25', partner: KHCN, note: NOFILE + ' (Công văn phúc đáp của UEH).' })
add('docs', { title: 'Công văn Sở Tài chính tham gia ý kiến về nội dung và kinh phí tư vấn xây dựng Đề án', docType: 'Công văn đến', number: '9329/STC-TCHCSN', date: '2026-09-16', partner: 'Sở Tài chính tỉnh Gia Lai', note: NOFILE + ' (CV 4980/ĐHKT-VP của UEH phản hồi).' })
add('docs', { title: 'Công văn UBND tỉnh về việc thuê đơn vị tư vấn xây dựng Đề án thành lập Quỹ ĐTMH tỉnh Gia Lai', docType: 'Công văn đến', number: '12862/UBND-KGVX', date: '2026-10-18', partner: 'UBND tỉnh Gia Lai', note: NOFILE })
add('docs', { title: 'Công văn đề nghị góp ý hoàn thiện Đề án và Điều lệ Quỹ (lần 1) gửi các sở, ban, ngành', docType: 'Công văn đi', number: '5190/SKHCN-TTKPKH&ĐMST', date: '2026-11-28', partner: 'Các sở, ban, ngành, đơn vị', note: NOFILE + ' Bảng tổng hợp góp ý là Phụ lục 1 của công văn này. Một số công văn trả lời ghi ngày 29/11/2026.' })
add('docs', { title: 'Công văn góp ý – Tỉnh đoàn Gia Lai', docType: 'Công văn đến', number: '1459-CV/TĐTN', date: '2026-12-03', partner: 'Tỉnh đoàn Gia Lai', note: 'Ghi nhận dự thảo công phu, căn cứ pháp lý cập nhật; góp ý về đồng đầu tư giai đoạn sớm, nguồn chi hỗ trợ hệ sinh thái (tối đa 5% lợi nhuận sau thuế), chu kỳ đầu tư, chi phí quản lý và các điều khoản Điều lệ.' }, [re('drive-download[^/]*/T.{1,4}nh .{1,5}o.{1,4}n g')])
add('docs', { title: 'Thỏa thuận hợp tác giai đoạn 2025–2030 giữa UBND tỉnh Gia Lai và UEH', docType: 'Khác', date: '2025-11-13', partner: 'UBND tỉnh Gia Lai – UEH', note: NOFILE + ' (nêu trong bài phát biểu của lãnh đạo UEH tại hội thảo).' })

add('gl_meetings', { meetingTitle: 'Ký Thỏa thuận hợp tác giai đoạn 2025–2030 giữa UBND tỉnh Gia Lai và UEH', kind: 'Mốc hợp tác', meetingDate: '2025-11-13', location: 'Gia Lai', participants: 'UBND tỉnh Gia Lai; UEH', status: 'Đã hoàn thành', outcomes: 'Mở ra hợp tác nghiên cứu, tư vấn chính sách, đào tạo nguồn nhân lực và phát triển kinh tế – xã hội địa phương (theo bài phát biểu của lãnh đạo UEH).' })
add('gl_meetings', { meetingTitle: 'Buổi làm việc UEH – Gia Lai: đề xuất xây dựng Đề án thành lập Quỹ ĐTMH', kind: 'Họp / trao đổi', meetingDate: '2026-10-22', location: 'Gia Lai', participants: 'UEH; lãnh đạo tỉnh và Sở KH&CN', status: 'Đã hoàn thành', outcomes: 'Tại các buổi làm việc ngày 22 và 23/10/2026, UEH đề xuất xây dựng Đề án thành lập Quỹ ĐTMH tỉnh Gia Lai là một trong những nhiệm vụ ưu tiên (theo bài phát biểu của lãnh đạo UEH).  Chi tiết thành phần tham dự chưa có trong file.' })

add('gl_surveys', { code: 'D1', dataTitle: 'Cam kết góp vốn của nhà đầu tư tư nhân', source: 'Hội Doanh nhân trẻ; doanh nghiệp đầu ngành', dataType: 'Nhóm VIII: Cổ đông Tiềm năng & Cam kết góp vốn tư nhân', status: 'Cần thu thập thêm', sampleCount: '0 cam kết',
  reportedContent: 'Đến 10/11/2026 chưa có hội viên Hội DNT ký văn bản cam kết góp vốn nên phương án vốn điều lệ 100 tỷ đồng chỉ là kịch bản tham chiếu. Hội sẽ khảo sát ý định góp vốn trong 30 ngày sau khi nhận phương án cấu trúc quỹ. Thành viên sáng lập chỉ được chọn sau khi Đề án được thông qua (theo giải trình của UEH).' })
add('gl_surveys', { code: 'D2', dataTitle: 'Danh sách doanh nghiệp đầu ngành và dự án tiềm năng (Phụ lục 1, 3 của CV 4638)', source: 'Sở Công Thương, Hội DNT, các sở ngành', dataType: 'Nhóm VII: Công nghiệp Chế biến, Thương mại & Năng lượng', status: 'Cần thu thập thêm', sampleCount: 'Chưa có',
  reportedContent: 'Sở Công Thương chưa có doanh nghiệp đăng ký nên chưa cung cấp được danh sách; Hội DNT chưa nêu tên khi doanh nghiệp chưa đồng ý. Nguồn tiếp cận hiện có trong Đề án: 518 đơn vị, trong đó 272 hội viên Hội DNT.' })

// --- Góp ý của 25 cơ quan, đơn vị (theo "Tổng hợp góp ý trọng tâm và phương án tiếp thu, giải trình" ngày 06/12/2026) ---
const T = 'Tiếp thu', TD = 'Tiếp thu có điều chỉnh', TP = 'Tiếp thu một phần'
const pts = (a) => a.map(([x, l, r]) => `${x} ‖ ${l} ‖ ${r}`).join('\n')
const fb = (agency, stance, docNo, docDate, points, files, note) => add('gl_feedback', { agency, stance, docNo, docDate, ...(points ? { points: pts(points) } : {}), ...(note ? { note } : {}) }, files || [])
fb('Sở Tài chính', 'Có góp ý cụ thể', '12825/STC-DNKTTT', '2026-12-04', [
  ['Bổ sung căn cứ Đề án thành lập doanh nghiệp theo Điều 8 NĐ 366/2025, Luật 93/2025, NĐ 264/2025; xác định rõ nội dung cấp có thẩm quyền quyết định', TD, 'Bổ sung bảng đối chiếu NĐ 366/2025; chia nội dung UBND tỉnh quyết định và nội dung thuộc ĐHĐCĐ/HĐQT/thành viên sáng lập (Đề án Mục 1.2, Phần I, III)'],
  ['Đổi “mô hình PPP” thành công ty cổ phần có vốn nhà nước và vốn ngoài nhà nước', T, 'Sửa Mục 1.1.1 Phần II; so sánh 04 phương án mô hình, đề xuất công ty cổ phần; đổi “dự kiến” thành “đề xuất”'],
  ['Cơ cấu tổ chức theo điểm a khoản 1 Điều 137 Luật Doanh nghiệp', T, 'Mục 3.1.3; giữ Ban Kiểm soát để giám sát vốn nhà nước; Hội đồng thẩm định là bộ phận tư vấn của HĐQT'],
  ['Nhà nước có 01 đại diện vốn trong HĐQT “trong suốt quá trình hoạt động”', TP, 'Đổi thành “trong thời gian Nhà nước còn sở hữu vốn tại Quỹ”, vì quy định cứng mâu thuẫn phương án thoái vốn'],
  ['Xác định ngành, nghề theo QĐ 36/2025/QĐ-TTg', T, 'Bổ sung Phụ lục mã ngành; giới hạn trong khoản 3 Điều 8 NĐ 264/2025'],
  ['Vốn nhà nước phải phù hợp khả năng ngân sách; chưa có cam kết nên chưa đủ căn cứ cơ cấu 40/60', TP, 'Bổ sung lộ trình cấp vốn một lần, trình tự Luật Đầu tư công, thuyết minh hệ sinh thái làm cơ sở quy mô 100 tỷ; phương án thay thế: vốn nhà nước không quá 40%, giảm theo tỷ lệ nếu vốn ngoài nhà nước dưới 60 tỷ. NĐ 264 không cố định tỷ lệ; 40 tỷ là mức trần đề xuất'],
  ['Sửa trách nhiệm của UBND tỉnh và 06 nội dung trách nhiệm của Sở Tài chính', T, 'Sửa điểm f khoản 1.2 Phần III; thay toàn bộ phần trách nhiệm Sở Tài chính; thống nhất “góp vốn lần đầu”, “bổ sung vốn”'],
  ['Bỏ cụm “các hình thức đầu tư khác”; thống nhất 07 lĩnh vực ưu tiên; thống nhất tên gọi Quỹ/Công ty', T, 'Sửa Mục 3.3.1, 2.1.2, 2.2.3; tên pháp lý “Công ty Cổ phần Quỹ đầu tư mạo hiểm tỉnh Gia Lai”, thay cụm “sau hợp nhất/sáp nhập”'],
  ['Điều lệ: thời hạn hoạt động 15 năm sẽ dẫn đến giải thể khi hết hạn (Điều 1)', TD, 'Nghiên cứu bỏ thời hạn cố định, tách thời hạn pháp nhân khỏi chu kỳ đầu tư'],
  ['Điều lệ: bổ sung chương đầu tư mạo hiểm, hỗ trợ hệ sinh thái và chương quản lý vốn nhà nước; tách Điều 43; làm rõ phê duyệt Điều lệ (Điều 50, 52)', T, 'Cơ cấu lại theo NĐ 264/2025; Chủ tịch UBND tỉnh phê duyệt Điều lệ lần đầu (khoản 1 Điều 17 NĐ 264), phân biệt với việc cổ đông thông qua'],
], [re('CV-STC Ve viec gop y du thao')])
fb('Sở Nội vụ', 'Có góp ý cụ thể', '9542/SNV-TCBC', '2026-12-02', [
  ['Thẩm quyền cử, cử lại, miễn nhiệm, đánh giá và quản lý người đại diện phần vốn nhà nước', T, 'Làm rõ chức năng tham mưu nhân sự của Sở Nội vụ; người đại diện phải báo cáo/xin ý kiến trước các nội dung biểu quyết thuộc diện phải xin ý kiến'],
  ['Thống nhất mô hình quản trị có Ban Kiểm soát; đầy đủ nội dung chủ yếu của Điều lệ', T, 'Nhất quán mô hình công ty cổ phần có Ban Kiểm soát; rà toàn bộ Điều lệ theo Luật Doanh nghiệp; cập nhật “Giám đốc hoặc Tổng giám đốc”'],
], [re('C-9542_SNV-TCBC')])
fb('Sở Tư pháp', 'Có góp ý cụ thể', '4355/STP-NV1', '2026-12-02', [
  ['Bổ sung Luật Đầu tư 143/2025 về nhà đầu tư nước ngoài', T, 'Bổ sung căn cứ pháp lý và nguyên tắc tuân thủ điều kiện, thủ tục góp vốn/mua cổ phần của nhà đầu tư nước ngoài nếu phát sinh'],
  ['Không thống nhất 06 và 07 lĩnh vực; khoảng tỷ trọng 70–100% chưa đối chiếu với 90 tỷ đầu tư', T, 'Thống nhất 07 lĩnh vực theo Bảng 5; thêm kịch bản phân bổ đủ 100% nguồn vốn dự kiến dành cho đầu tư và giải thích phần linh hoạt/dự phòng'],
  ['Chưa rõ vai trò đơn vị quản lý được thuê so với bộ máy điều hành và Hội đồng thẩm định', T, 'Tách tư vấn/thẩm định/quản lý danh mục theo hợp đồng khỏi thẩm quyền quyết định đầu tư; bổ sung cách chọn, giám sát, chi trả phí'],
], [re('C-4355_STP-NV1')])
fb('Thanh tra tỉnh', 'Có góp ý cụ thể', '2787/TTT-VP', '2026-12-02', [
  ['Cụm “thực hiện các hình thức đầu tư khác” mở rộng quá phạm vi của Quỹ địa phương', T, 'Bỏ diễn đạt mở; mô tả hình thức đầu tư theo NĐ 264/2025 (Đề án 3.3.1; Điều lệ 4, 43)'],
  ['Bổ sung Kiểm toán nhà nước bên cạnh kiểm toán độc lập', T, 'Ghi “kiểm toán độc lập hằng năm; chịu kiểm toán nhà nước theo quy định pháp luật”, không suy ra bắt buộc hằng năm'],
], [re('C-2787_TTT-VP')])
fb('Ban Quản lý Khu kinh tế', 'Có góp ý cụ thể', '5030/BQL-VP', '', [
  ['Số lượng HĐQT giữa Đề án và Điều lệ chưa thống nhất', T, 'Chốt số thành viên khi thống nhất cổ đông sáng lập (Đề án tối thiểu 03; Điều lệ bản rà soát 03–05)'],
  ['Cơ chế giải quyết tranh chấp khác nhau: Tòa án / Trọng tài', TD, 'Thương lượng, hòa giải trước; Tòa án hoặc Trọng tài nếu đáp ứng điều kiện và có thỏa thuận hợp lệ'],
  ['Thời hạn pháp nhân 15 năm và chu kỳ đầu tư 10 năm chưa được phân biệt', T, 'Làm rõ tuổi thọ pháp nhân khác chu kỳ đầu tư; cân nhắc bỏ thời hạn cố định'],
], [re('C-5030_BQL-VP')], 'Bản gốc ghi ngày 02/10/2026 dù trả lời CV 5190 ngày 28/11/2026 (nhiều khả năng ghi nhầm ngày 02/12/2026), nên để trống ngày.')
fb('Ban QLDA các công trình Giao thông và Dân dụng', 'Có góp ý cụ thể', '7864/BQLGT-KHTĐ', '2026-12-02', [
  ['Bổ sung vật liệu xây dựng xanh, công nghệ thi công, hạ tầng giao thông thông minh, chuyển đổi số xây dựng', T, 'Thêm làm ví dụ công nghệ trong các nhóm ưu tiên hiện có, với điều kiện chủ thể nhận đầu tư đạt tiêu chí khởi nghiệp sáng tạo; không đầu tư trực tiếp công trình hạ tầng'],
], [re('C-7864 BQL-KHTD')])
fb('Hội Doanh nhân trẻ tỉnh Gia Lai', 'Có góp ý cụ thể', '36/CV-DNTGL', '2026-11-23', [
  ['Cổ đông tư nhân chưa rõ cơ chế thoái vốn, chuyển nhượng và thu hồi vốn', TD, 'Bổ sung 02 giai đoạn trong chu kỳ 1 (05 năm đầu tư mới; từ năm 6 quản lý, thoái vốn), ưu tiên hoàn trả vốn gốc qua giảm vốn điều lệ; không quy định sẵn quyền ưu tiên mua phần vốn nhà nước'],
  ['100 tỷ đồng có thể lớn so với nguồn dự án và giải ngân 2–3 năm đầu; góp đủ cổ phần trong 90 ngày', TD, 'Giữ phương án 100 tỷ và thời hạn góp 90 ngày; bổ sung thuyết minh hấp thụ vốn, phương án giảm nếu vốn ngoài nhà nước dưới 60 tỷ, mốc tăng vốn theo sơ kết 03 năm'],
  ['Đồng đầu tư giai đoạn sớm, hạn mức sở hữu 30%, thẩm định với nhà đầu tư dẫn dắt', TD, 'Bổ sung đồng đầu tư giai đoạn sớm, liên kết Quỹ ĐTMH quốc gia, ngoại lệ trần 30% theo Quy chế đầu tư; không chuyển giao toàn bộ trách nhiệm thẩm định chính (Điều 14 NĐ 264)'],
  ['Chi phí vận hành mới tính 05 năm; phí quản lý gắn hiệu quả, trần chi phí, đánh giá độc lập', TP, 'Tiếp thu nguyên tắc thù lao gắn lợi nhuận thoái vốn, tiêu chí đánh giá, thẩm định độc lập deal lớn; điều chỉnh dự toán chu kỳ 1; không dùng thẩm định dẫn dắt thay thẩm định nội bộ deal nhỏ'],
  ['Quyền cổ đông nhỏ, báo cáo định kỳ, giao dịch liên quan, HĐQT độc lập', TP, 'Mở rộng kê khai, bầu dồn phiếu, đề xuất hạ ngưỡng đề cử 5%; không bắt buộc HĐQT độc lập (mô hình có Ban Kiểm soát), không nâng ngưỡng biểu quyết >65%'],
  ['07 nhóm ưu tiên nhưng nguồn dự án chưa chắc chắn; hội viên chủ yếu là nhà đầu tư', TP, 'Thống nhất 07 lĩnh vực (Bảng 5); tính lại chỉ tiêu 100–125 hồ sơ theo nguồn dự án thực tế, tách 272 hội viên sang nhóm nhà đầu tư, đối tác'],
  ['Vai trò của Hội và đối tượng nhận đầu tư; điều kiện nhà đầu tư/ngân hàng', TP, 'Sửa vai trò Hội tự nguyện, không giao chỉ tiêu; chuẩn hóa đối tượng đầu tư theo Điều 35 NĐ 268; lưu ý điều kiện NHTM góp vốn (Luật TCTD 32/2024)'],
], [re('GÓP Ý DỰ THẢO CỦA SỞ BAN NGÀNH/C-Hội Doanh nhân trẻ'), re('drive-download[^/]*/231203')], 'Hội đồng thuận mô hình và cơ cấu vốn đề xuất. Bản đối chiếu nội bộ của nhóm tư vấn: Doi_chieu_gop_y_Hoi_Doanh_nhan_tre_Gia_Lai.pdf.')
fb('Tỉnh đoàn Gia Lai', 'Có góp ý cụ thể', '1459-CV/TĐTN', '2026-12-03', [
  ['Đầu tư giai đoạn sớm: đồng đầu tư do nhà đầu tư tư nhân dẫn dắt, tránh vượt hạn mức sở hữu 30%', TD, 'Cho phép góp vốn cùng quỹ khác theo điểm b khoản 3 Điều 8 NĐ 264/2025; bổ sung dưới Bảng 10; Quỹ vẫn tự thẩm định và xin phê duyệt đầu tư'],
  ['Nguồn chi hỗ trợ hệ sinh thái (tối đa 5% lợi nhuận sau thuế) chưa tương xứng mục tiêu hỗ trợ 20–25 doanh nghiệp', T, 'Đổi thành “đồng hành, kết nối hỗ trợ 20–25 doanh nghiệp, dự án”; nguồn lực chủ yếu từ chương trình của tỉnh và đối tác; Quỹ chủ động vận động tài trợ'],
  ['Xác định chu kỳ đầu tư thứ nhất (mốc cam kết, giải ngân, quản lý, thoái vốn)', T, 'Bổ sung Mục 4.1: tính từ khi góp đủ vốn; 05 năm đầu đầu tư mới; từ năm 6 quản lý và thoái vốn; chu kỳ không quá 10 năm trong thời hạn hoạt động 15 năm'],
  ['Chi phí vận hành, thù lao quản lý: dự toán toàn thời hạn, khảo sát báo giá đơn vị quản lý', TD, 'Bổ sung dự toán chu kỳ đầu tư thứ nhất; khảo sát báo giá; thù lao gồm phí cố định và thưởng theo lợi nhuận thực hiện khi thoái vốn'],
  ['Điều lệ: loại cổ phần (Điều 13, 14, 15)', T, 'Khi thành lập chỉ phát hành cổ phần phổ thông; bỏ cổ phần ưu đãi biểu quyết; cổ phần ưu đãi khác chỉ khi ĐHĐCĐ quyết định'],
  ['Điều lệ: quyền cổ đông nhỏ, giới hạn đầu tư (Điều 43), biểu quyết (Điều 38), chi phí quản lý (Điều 45)', TP, 'Hướng dẫn cử đại diện chung, hạ ngưỡng đề cử 5%; thống nhất hạn mức kiểm soát rủi ro; danh mục xin ý kiến người đại diện vốn; nguyên tắc thù lao đơn vị quản lý'],
], [re('drive-download[^/]*/T.{1,4}nh .{1,5}o.{1,4}n g')])
fb('Sở Nông nghiệp và Môi trường', 'Có góp ý cụ thể', '14062/SNNMT-KHTC', '2026-12-02', [
  ['Cập nhật số liệu tiềm năng nông – lâm nghiệp theo CV 13057/SNNMT-KHTC (10/11/2026); làm rõ nhu cầu vốn mạo hiểm cho công nghệ nông, lâm, thủy sản', 'Chờ phản hồi', ''],
  ['Thống nhất tỷ trọng NN công nghệ cao – chế biến sâu 30% và công nghệ xanh 15% (Bảng 5); đề nghị cụ thể hóa hướng ưu tiên (giống, công nghệ sinh học, bảo quản sau thu hoạch, xử lý chất thải, giảm phát thải)', 'Chờ phản hồi', ''],
  ['Xác nhận số liệu lâm sản: 735 cơ sở (419 doanh nghiệp, 312 hộ kinh doanh, 4 hợp tác xã) – Mục 1.3.2, Bảng 9 và 11', 'Chờ phản hồi', ''],
  ['Xác nhận 251 dự án chăn nuôi tại 07 vùng (vốn xây dựng khoảng 50.790 tỷ đồng) và 40 dự án lâm nghiệp (11.777,8 ha)', 'Chờ phản hồi', ''],
  ['Chưa có cơ sở chế biến, doanh nghiệp lâm sản đăng ký cam kết góp vốn; danh sách cơ sở không phải danh sách doanh nghiệp đăng ký nhận vốn', 'Chờ phản hồi', ''],
  ['Điều lệ khoản 3 Điều 43: bổ sung lấy ý kiến chuyên gia, cơ quan chuyên môn khi thẩm định; đánh giá tính khả thi công nghệ', 'Chờ phản hồi', ''],
  ['Cập nhật tình trạng Sở đã cung cấp thông tin tại Phụ lục D; đề nghị Sở KH&CN khảo sát trực tiếp doanh nghiệp', 'Chờ phản hồi', ''],
], [re('drive-download[^/]*/14062_SNNMT')], 'Công văn đến sau bảng tổng hợp góp ý ngày 04/12/2026 nên chưa có phương án tiếp thu, giải trình.')
fb('Đại học Quy Nhơn', 'Có góp ý cụ thể', '4153/ĐHQN-KHTC', '2026-12-02', [
  ['Thống nhất 07 nhóm lĩnh vực theo Bảng 5 (Mục 2.2.3 đang chia 06 nhóm)', 'Chờ phản hồi', ''],
  ['Đồng bộ số thành viên HĐQT giữa Đề án (tối thiểu 03) và Điều lệ (05); nếu 05 thì giới thiệu tối đa 02 người đại diện vốn nhà nước', 'Chờ phản hồi', ''],
  ['Dùng thống nhất chức danh “Tổng giám đốc” trong cả hai văn bản', 'Chờ phản hồi', ''],
  ['Bổ sung kịch bản vốn khởi điểm linh hoạt (ví dụ 50–70 tỷ đồng), vẫn giữ trần vốn nhà nước 40%, sau đó tăng theo lộ trình', 'Chờ phản hồi', ''],
  ['Dự toán vận hành 10 tỷ đồng/05 năm eo hẹp; bổ sung dòng tiền thu – chi 05 năm đầu', 'Chờ phản hồi', ''],
  ['Phân kỳ chỉ tiêu vốn tư nhân đồng đầu tư thay vì 2:1 ngay (ví dụ 0,5–1,0 trong 03 năm đầu; 1,5–2,0 giai đoạn mở rộng)', 'Chờ phản hồi', ''],
  ['Bổ sung đầu mối phối hợp của các trường đại học tại Phần III (ươm tạo, spin-off, thương mại hóa)', 'Chờ phản hồi', ''],
  ['Phân cấp hạn mức quyết định đầu tư giữa HĐQT và Tổng giám đốc; miễn trừ trách nhiệm dựa trên thẩm định của Ban Kiểm soát và tư vấn/kiểm toán độc lập', 'Chờ phản hồi', ''],
], [re('drive-download[^/]*/.{1,4}ại học Quy Nhơn')], 'Công văn đến Sở KH&CN ngày 07/12/2026, sau bảng tổng hợp góp ý nên chưa có phương án tiếp thu, giải trình. Bản scan đánh số trang 1, 2, 4 – thiếu trang 3.')
fb('Sở Xây dựng', 'Thống nhất, không góp ý', '10558/SXD-VP', '2026-12-01', null, [re('drive-download[^/]*/10558_SXD')], 'Thống nhất với dự thảo, không góp ý bổ sung.')
fb('Sở Giáo dục và Đào tạo', 'Thống nhất, không góp ý', '8901/SGDĐT-KHTC', '2026-12-02', null, [re('drive-download[^/]*/8901_SG')], 'Thống nhất với dự thảo, không góp ý bổ sung.')
fb('Sở Dân tộc và Tôn giáo', 'Thống nhất, không góp ý', '2966/SDTTG-VP', '2026-12-02', null, [re('drive-download[^/]*/2966_SDTTG')], 'Thống nhất với dự thảo, không góp ý bổ sung.')
fb('Hội Nông dân tỉnh', 'Thống nhất, không góp ý', '696-CV/HNDT', '2026-12-02', null, [re('drive-download[^/]*/H.{1,3}i n.{1,3}ng d.{1,3}n')], 'Thống nhất với dự thảo, không góp ý bổ sung.')
fb('Quỹ Đầu tư phát triển tỉnh', 'Thống nhất, không góp ý', '91/QĐTPT', '2026-12-02', null, [re('drive-download[^/]*/91_CV-')], 'Thống nhất với dự thảo, không góp ý bổ sung.')
fb('Ban Quản lý Vườn quốc gia Kon Ka Kinh', 'Thống nhất, không góp ý', '352/VQG-KHTC', '2026-12-02', null, [re('drive-download[^/]*/352_VQG')], 'Thống nhất với dự thảo, không góp ý bổ sung.')
fb('Sở Công Thương', 'Thống nhất, không góp ý', '6663/SCT-VP', '2026-12-03', null, [re('drive-download[^/]*/6663_SCT')], 'Thống nhất với dự thảo, không góp ý bổ sung.')
fb('Hội Liên hiệp Phụ nữ tỉnh Gia Lai', 'Thống nhất, không góp ý', '673/BTV-BCTPN', '2026-12-02', null, [re('drive-download[^/]*/T12 CV')], 'Cơ bản thống nhất với dự thảo.')
fb('Sở Ngoại vụ', 'Thống nhất, không góp ý', '3765/SNgV-VP', '2026-11-30', null, [re('drive-download[^/]*/3765_SNgV')], 'Sở không có ý kiến tham gia.')
;['Sở Văn hóa, Thể thao và Du lịch', 'Sở Y tế', 'Quỹ Phát triển khoa học, công nghệ và đổi mới sáng tạo', 'Đại học FPT', 'Đại học Quang Trung', 'Cao đẳng Kỹ thuật Công nghệ Quy Nhơn'].forEach((a) => fb(a, 'Chưa có văn bản phản hồi', '', '', null, [], 'Chưa có văn bản trong bộ công văn góp ý hiện có; đề nghị Sở KH&CN tiếp tục theo dõi.'))

// --- Công văn góp ý bổ sung (bộ văn bản đầy đủ) ---
add('docs', { title: 'Công văn góp ý – Sở Xây dựng', docType: 'Công văn đến', number: '10558/SXD-VP', date: '2026-12-01', partner: 'Sở Xây dựng', note: GY }, [re('drive-download[^/]*/10558_SXD')])
add('docs', { title: 'Công văn góp ý – Sở Nông nghiệp và Môi trường', docType: 'Công văn đến', number: '14062/SNNMT-KHTC', date: '2026-12-02', partner: 'Sở Nông nghiệp và Môi trường', note: GY }, [re('drive-download[^/]*/14062_SNNMT')])
add('docs', { title: 'Công văn góp ý – Sở Dân tộc và Tôn giáo', docType: 'Công văn đến', number: '2966/SDTTG-VP', date: '2026-12-02', partner: 'Sở Dân tộc và Tôn giáo', note: GY }, [re('drive-download[^/]*/2966_SDTTG')])
add('docs', { title: 'Công văn góp ý – Ban Quản lý Vườn quốc gia Kon Ka Kinh', docType: 'Công văn đến', number: '352/VQG-KHTC', date: '2026-12-02', partner: 'Ban Quản lý Vườn quốc gia Kon Ka Kinh', note: GY }, [re('drive-download[^/]*/352_VQG')])
add('docs', { title: 'Công văn góp ý – Sở Ngoại vụ', docType: 'Công văn đến', number: '3765/SNgV-VP', date: '2026-11-30', partner: 'Sở Ngoại vụ', note: GY }, [re('drive-download[^/]*/3765_SNgV')])
add('docs', { title: 'Công văn góp ý – Sở Công Thương', docType: 'Công văn đến', number: '6663/SCT-VP', date: '2026-12-03', partner: 'Sở Công Thương', note: GY }, [re('drive-download[^/]*/6663_SCT')])
add('docs', { title: 'Công văn góp ý – Sở Giáo dục và Đào tạo', docType: 'Công văn đến', number: '8901/SGDĐT-KHTC', date: '2026-12-02', partner: 'Sở Giáo dục và Đào tạo', note: GY }, [re('drive-download[^/]*/8901_SG')])
add('docs', { title: 'Công văn góp ý – Quỹ Đầu tư phát triển tỉnh', docType: 'Công văn đến', number: '91/QĐTPT', date: '2026-12-02', partner: 'Quỹ Đầu tư phát triển tỉnh', note: GY }, [re('drive-download[^/]*/91_CV-')])
add('docs', { title: 'Công văn góp ý – Hội Nông dân tỉnh', docType: 'Công văn đến', number: '696-CV/HNDT', date: '2026-12-02', partner: 'Hội Nông dân tỉnh', note: GY }, [re('drive-download[^/]*/H.{1,3}i n.{1,3}ng d.{1,3}n')])
add('docs', { title: 'Công văn góp ý – Hội Liên hiệp Phụ nữ tỉnh', docType: 'Công văn đến', number: '673/BTV-BCTPN', date: '2026-12-02', partner: 'Hội Liên hiệp Phụ nữ tỉnh', note: GY }, [re('drive-download[^/]*/T12 CV')])
add('docs', { title: 'Công văn góp ý – Đại học Quy Nhơn', docType: 'Công văn đến', number: '4153/ĐHQN-KHTC', date: '2026-12-02', partner: 'Đại học Quy Nhơn', note: GY }, [re('drive-download[^/]*/.{1,4}ại học Quy Nhơn')])

// Công văn góp ý: chỉ ghi một dòng lập trường, nội dung cụ thể xem trong file đính kèm.
const LACK = { '5030/BQL-VP': ' Bản gốc ghi ngày 02/10/2026 (nhiều khả năng ghi nhầm 02/12/2026), nên để trống ngày.', '4153/ĐHQN-KHTC': ' Bản scan thiếu trang 3.' }
for (const f of E.filter((e) => e.module === 'gl_feedback' && e.data.docNo)) {
  const doc = E.find((e) => e.module === 'docs' && e.data.number === f.data.docNo)
  if (doc) doc.data.note = (f.data.stance.startsWith('Có') ? 'Có góp ý – xem file đính kèm.' : 'Thống nhất, không góp ý.') + (LACK[f.data.docNo] || '')
}

// Quy trình biên soạn của từng sản phẩm (hiện dạng thanh bước ở mục Soạn thảo).
const S = (...list) => list.map(([text, done]) => ({ text, done }))
const PROPOSAL = S(['Soạn thảo: Bản Lần 1', true], ['Gửi lấy ý kiến: 28/11/2026 · CV 5190', true], ['Góp ý & tiếp thu: 10 đơn vị góp ý, 9 thống nhất; NN&MT, ĐH Quy Nhơn chờ phản hồi', false], ['Hội thảo: 15/12/2026', false], ['Bản hoàn chỉnh: Lần 2, sau hội thảo', false])
const STEPS = [
  [/^Dự thảo Đề án|^Dự thảo Điều lệ/, PROPOSAL],
  [/^Tổng hợp góp ý/, S(['Tổng hợp ý kiến: Bảng ngày 04/12/2026', true], ['Phương án tiếp thu: Bản 06/12/2026 (đề xuất)', true], ['Bổ sung góp ý đến sau: NN&MT, ĐH Quy Nhơn', false], ['Thảo luận tại hội thảo: 15/12/2026', false])],
  [/^Slide báo cáo/, S(['Soạn thảo: Bộ slide Đề án', true], ['Chạy thử & góp ý: Đã có bản góp ý', true], ['Chỉnh sửa: Có báo cáo chỉnh sửa', true], ['Trình bày: 15/12/2026', false])],
  [/^Bài phát biểu/, S(['Soạn thảo: Bản phát biểu', true], ['Bản hoàn thiện: 06/12/2026', true], ['Trình bày: 15/12/2026', false])],
  [/^Bài tham luận/, S(['Soạn thảo: Bài tham luận', true], ['Bản hoàn thiện: Slide trình chiếu', true], ['Trình bày: 23/10/2026', true])],
]
for (const e of E.filter((x) => x.module === 'gl_drafts')) {
  const hit = STEPS.find(([rx]) => rx.test(e.data.docTitle))
  if (hit) e.data.steps = hit[1]
}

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
  const key = e.fileKey || (e.module === 'gl_experts' ? null : ['gl_surveys', 'gl_legal_lib', 'gl_drafts', 'docs', 'gl_feedback'].includes(e.module) ? 'files' : null)
  if (key && files.length) data[key] = files.map(mk)
  if (e.dateFromFiles && files.length) data.updatedAt = new Date(Math.max(...files.map((f) => +f.mtime))).toISOString().slice(0, 10)
  const id = `${PID}_${e.module}_${String(++n).padStart(3, '0')}`
  records.push({ kind: 'items', id, data: { id, projectId: PID, module: e.module, createdBy: '@admin', updatedBy: '@admin', createdAt: '2026-12-12T00:00:00.000Z', updatedAt: '2026-12-12T00:00:00.000Z', ...data }, files })
}
const orphan = all.filter((f) => canon.get(f.hash) === f && ![...matched].some((m) => m === f.rel))
const dupMapped = dupes.filter((f) => !matched.has(f.rel))
const usedFiles = new Map()
for (const r of records) for (const f of r.files) usedFiles.set(f.rel, f)

// Chặn ghi đè khi thư mục nguồn đã đổi cấu trúc (bản ghi sẽ mất file đính kèm)
if (orphan.length > 10 && !args.includes('--dry') && !args.includes('--force')) { console.error(`Dừng: ${orphan.length} file không khớp bản ghi nào – thư mục nguồn có thể đã được sắp xếp lại. Cập nhật đường dẫn trong script trước khi chạy.`); process.exit(1) }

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


const F = (group, label, value, note) => ({ group, label, value, ...(note ? { note } : {}) })
project.factsSource = 'Dự thảo Đề án Quỹ ĐTMH tỉnh Gia Lai (Lần 1) và Tổng hợp góp ý – giải trình 06/12/2026'
project.facts = [
  F('Quy mô & cơ cấu vốn', 'Vốn điều lệ ban đầu', '100 tỷ đồng', 'Kịch bản tham chiếu; chưa có cam kết góp vốn'),
  F('Quy mô & cơ cấu vốn', 'Vốn nhà nước', 'tối đa 40 tỷ (≤ 40%)', 'Mức trần đề xuất; NĐ 264/2025 không cố định tỷ lệ'),
  F('Quy mô & cơ cấu vốn', 'Vốn ngoài nhà nước', 'tối thiểu 60 tỷ (≥ 60%)'),
  F('Quy mô & cơ cấu vốn', 'Mô hình', 'Công ty cổ phần', 'Có Ban Kiểm soát; thời hạn pháp nhân dự kiến 15 năm'),
  F('Giới hạn đầu tư & rủi ro', 'Đầu tư tối đa vào 1 doanh nghiệp', '≤ 20% vốn điều lệ'),
  F('Giới hạn đầu tư & rủi ro', 'Ngưỡng tổn thất tối đa', '≤ 50% vốn điều lệ'),
  F('Giới hạn đầu tư & rủi ro', 'Hạn mức đầu tư tối đa', '90 tỷ đồng', 'Phần còn lại cho vận hành, dự phòng'),
  F('Giới hạn đầu tư & rủi ro', 'Chu kỳ đầu tư', '≤ 10 năm', '05 năm đầu đầu tư mới; từ năm 6 quản lý và thoái vốn'),
  F('Mục tiêu', 'Hồ sơ tiếp nhận', '100–125 hồ sơ', '20–25 hồ sơ mỗi năm'),
  F('Mục tiêu', 'Doanh nghiệp/dự án được hỗ trợ', '20–25'),
  F('Mục tiêu', 'Doanh nghiệp được đầu tư trực tiếp', '8–12', 'Sớm 3–4 DN × 1–3 tỷ; tăng trưởng 4–6 × 3–8 tỷ; mở rộng 1–2 × 8–12 tỷ'),
  F('Mục tiêu', 'Tỷ trọng giai đoạn', 'Sớm 10–20% · Tăng trưởng 40–50%', 'Định hướng, không phải hạn ngạch'),
  F('Cơ sở dữ liệu', 'Nguồn tiếp cận', '518 đơn vị', 'Gồm 272 hội viên Hội Doanh nhân trẻ'),
  F('Cơ sở dữ liệu', 'Doanh nghiệp đăng ký mới đến 30/6/2026', '2.075 DN', 'Vốn đăng ký 29.504 tỷ đồng (bình quân khoảng 14,2 tỷ/DN)'),
  F('Cơ sở pháp lý chính', 'Văn bản chủ đạo', 'NĐ 264/2025/NĐ-CP', 'NĐ 366/2025; Luật Khoa học, công nghệ và ĐMST 93/2025/QH15; Luật Doanh nghiệp'),
]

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
{ // dọn bản ghi cũ của dự án không còn trong danh sách (do gộp/đổi thứ tự)
  const keep = new Set(rows.map((r) => r.id))
  const { data: all2 } = await sb.from('records').select('id').eq('kind', 'items').like('id', PID + '_%')
  const stale = (all2 || []).map((x) => x.id).filter((id) => !keep.has(id))
  if (stale.length) { const r = await sb.from('records').delete().eq('kind', 'items').in('id', stale); console.log(r.error ? 'Không dọn được: ' + r.error.message : `✔ Đã dọn ${stale.length} bản ghi cũ.`) }
}
