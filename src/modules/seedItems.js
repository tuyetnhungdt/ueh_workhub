// Dữ liệu bàn làm việc dự án Song bằng UEH – Rennes — CHỈ dữ liệu thật từ thư mục hồ sơ "Rennes".
// Không có sinh viên, điểm, khảo thí, học phí… mẫu: các bảng đó để trống cho tới khi nhập dữ liệu thật.
import { LECTURERS_ALL, LEGAL_DOSSIER } from '../data/rennesData.js'
import { REAL_SESSIONS, REAL_TRIPS, REAL_EXPENSES, REAL_EXAMS, REAL_LECTURER_EXTRA } from '../data/rennesReal.js'

const T0 = '2026-11-14T00:00:00.000Z'
const PDF = 'application/pdf'
const XLS = 'application/vnd.ms-excel'
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const HL = 'Lịch giảng và Học liệu phía Rennes/Lịch giảng và Học liệu phía Rennes/'
const rf = (rel, type, at = '2026-11-14T00:00:00.000Z') => ({ name: rel.split('/').pop(), rel, type, at })
// Syllabus & học liệu GV Rennes gửi (file gốc trong thư mục Lịch giảng và Học liệu)
// Thu – Chi Đề án.xlsx: ghi chú bổ sung cho khoản chi đã có hóa đơn (không tạo bản trùng)
const TC = 'Thu – Chi Đề án'
const TC_PATCH = {
  'Vé máy bay Paris ⇄ TP.HCM – GV Poutineau': { note: `${TC}: 1.470 € ≈ 44.144.100 ₫ (tỷ giá 30.030); nguồn Đề án; quyết toán DFI, chỉ định thầu đại lý anh Hậu` },
  'Tiền phòng Triple 204 – GV Poutineau': { note: `${TC} ghi khách sạn 0 ₫ – miễn phí UEH (đặt phòng UEH Hotel)` },
  'Vé máy bay CDG ⇄ SGN hạng Premium – GV Tavera tự mua': { payer: 'Christophe Tavera (tự trả, UEH hoàn lại)' },
  'Vé máy bay CDG ⇄ SGN – GV Tavera': { status: 'Đã chi', note: `${TC}: Done; ≈ 2.698,53 € (tỷ giá 30.030); quyết toán DFI, chỉ định thầu đại lý anh Hậu` },
  'Vé máy bay CDG ⇄ SGN – GV Martin': { status: 'Đã chi', note: `${TC}: Done; 2.165 USD ≈ 56.939.500 ₫ (tỷ giá 26.300); quyết toán DFI, chỉ định thầu đại lý anh Hậu` },
  'Vé máy bay CDG ⇄ SGN – GV Rondeau': { status: 'Đã chi', note: `${TC}: Done; 2.165 USD ≈ 56.939.500 ₫ (tỷ giá 26.300); đại lý anh Hậu` },
  'Sinh hoạt phí – GV Tavera': { note: `${TC}: 840 € sau thuế` },
  'Sinh hoạt phí – GV Martin': { note: `${TC}: 840 € sau thuế` },
  'Sinh hoạt phí – GV Rondeau': { note: `${TC}: 840 € sau thuế` },
}
const PT = 'i_trip_poutineau_2026_07', TV8 = 'i_trip_tavera_2026_08', TV11 = 'i_trip_tavera_2026_10', MT = 'i_trip_martin_2026_11', RD = 'i_trip_rondeau_2026_12'
const HOD = 'Hợp đồng thỉnh giảng HOD; nguồn: UEH chuyển Rennes'
// Bên chi chỉ ghi khi file nguồn không phải quỹ Đề án (mặc định UEH chi)
const paidBy = (src) => (src && src !== 'Đề án' ? { payer: src } : {})
const TC_EXPENSES = [
  // Giảng dạy & đón tiếp – gắn vào đúng đoàn công tác
  { tripId: PT, item: 'Thù lao giảng dạy – GV Poutineau', detail: 'trước thuế', category: 'Thù lao giảng viên', amount: 140540400, note: `${HOD}; tình trạng: chưa chi`, payee: 'Jean-Christophe Poutineau' },
  { tripId: PT, item: 'Sinh hoạt phí – GV Poutineau', detail: '840 € sau thuế ≈ 25.225.200 ₫', category: 'Sinh hoạt phí', amount: 840, currency: 'EUR', note: 'Nguồn Đề án; theo MOA và dự toán', payee: 'Jean-Christophe Poutineau' },
  { tripId: PT, item: 'Vé tàu Rennes ⇄ Paris – GV Poutineau', detail: '150 € ≈ 4.504.500 ₫', category: 'Đi lại', amount: 150, currency: 'EUR', note: 'Nguồn Đề án; theo MOA và dự toán' },
  { tripId: PT, item: 'Quay hình bài giảng', category: 'Khác', amount: 75000000, note: 'Tạm ứng Khoa; quyết toán DFI' },
  { tripId: TV8, item: 'Thù lao giảng dạy – GV Tavera', detail: 'trước thuế', category: 'Thù lao giảng viên', amount: 140540400, note: `${HOD}; tình trạng: chưa chi`, payee: 'Christophe Tavera' },
  { tripId: TV8, item: 'Sinh hoạt phí – GV Tavera', detail: '840 € sau thuế ≈ 25.225.200 ₫', category: 'Sinh hoạt phí', amount: 840, currency: 'EUR', payee: 'Christophe Tavera' },
  { tripId: TV8, item: 'Vé tàu Rennes ⇄ Paris – GV Tavera', detail: '150 € ≈ 4.504.500 ₫', category: 'Đi lại', amount: 150, currency: 'EUR' },
  { tripId: TV11, item: 'Vé tàu Rennes ⇄ Paris – GV Tavera', detail: '150 €', category: 'Đi lại', amount: 150, currency: 'EUR' },
  { tripId: MT, item: 'Vé tàu Rennes ⇄ Paris – GV Martin', detail: '150 €', category: 'Đi lại', amount: 150, currency: 'EUR' },
  { tripId: RD, item: 'Vé tàu Rennes ⇄ Paris – GV Rondeau', detail: '150 €', category: 'Đi lại', amount: 150, currency: 'EUR' },
  // Hoạt động chương trình 2026 (chi thực tế từ quỹ Đề án)
  ...[
    ['Viếng đám ba chị Nga DFI', 'Hiếu hỉ', 1000000, '07/2026'],
    ['In ấn hồ sơ', 'In ấn', 1000000, '07/2026'],
    ['Chi phí truyền thông Phượng Hoàng Linh', 'Truyền thông', 20000000, '08/2026', 'Hóa đơn đề án'],
    ['Hỗ trợ cải tạo Khoa Tài chính lần 1', 'Cải tạo, sửa chữa', 100000000, '08/2026'],
    ['Coi thi, in ấn', 'In ấn', 600000, '07/2026'],
    ['Hỗ trợ taxi V-B cho GS. Poutineau', 'Đi lại', 3000000, '07/2026'],
    ['Ăn uống cùng GS. Poutineau', 'Ăn uống, tiếp khách', 910000, '07/2026'],
    ['Mua PC cho chương trình', 'Thiết bị', 15819000, '', 'Hóa đơn Rennes'],
    ['Mua màn hình Samsung', 'Thiết bị', 2490000],
    ['Hỗ trợ thư ký chương trình lần 1', 'Hỗ trợ nhân sự', 5000000, '', 'Người nhận: Tâm', 'Tâm'],
    ['Viếng đám mẹ vợ Đông, Oxford', 'Hiếu hỉ', 2000000],
    ['Hỗ trợ thư ký tài chính lần 1', 'Hỗ trợ nhân sự', '', '', 'Người nhận: Phương Anh; chưa ghi số tiền', 'Phương Anh'],
    ['Hỗ trợ cải tạo Khoa Tài chính lần 1 (bổ sung)', 'Cải tạo, sửa chữa', 2550000],
    ['Ăn uống Ban tổ chức Prom song bằng', 'Ăn uống, tiếp khách', 3000000],
  ].map(([item, category, amount, month, note, payee = '']) => ({ payee, fund: 'Hoạt động chương trình', item, category, amount, status: 'Đã chi', note: [month && `Tháng ${month}`, 'Nguồn: Đề án', note].filter(Boolean).join(' · ') })),
  // Cải tạo Khoa Tài chính – Giai đoạn 1
  ...[
    ['Sofa Khoa', 7000000, 'Đề án', 'Hóa đơn Rennes', '07/2026'],
    ['Tạm ứng cải tạo Khoa đợt 1', 40000000, 'Đề án và Khoa Tài chính', 'Hóa đơn Rennes', '07/2026'],
    ['Nghiệm thu và thanh toán cải tạo Khoa đợt 2', 74300000, 'Đề án và Khoa Tài chính', 'Hóa đơn Rennes'],
    ['VAT cải tạo Khoa', 9144000, 'Đề án và Khoa Tài chính', 'Hóa đơn Rennes'],
    ['Cúng khởi công', 1000000, 'Đề án', 'Không hóa đơn', '07/2026'],
    ['Ăn uống thợ', 2000000, 'Đề án', 'Không hóa đơn', '07/2026'],
    ['Vệ sinh, thùng rác, móc áo, linh tinh', 2000000, 'Đề án', 'Không hóa đơn', '07/2026'],
    ['02 ghế đôn sofa', 1400000, 'Ngân Trang tài trợ', '', '07/2026'],
    ['Cây xanh', 3000000, 'Bảo tài trợ'],
  ].map(([item, amount, src, inv, month]) => ({ ...paidBy(src), fund: 'Cải tạo Khoa – Giai đoạn 1', item, category: 'Cải tạo, sửa chữa', amount, status: 'Đã chi', note: [month && `Tháng ${month}`, `Nguồn: ${src}`, inv].filter(Boolean).join(' · ') })),
  // Cải tạo Khoa Tài chính – Giai đoạn 2
  ...[
    ['Bảng viết phòng họp', 1550000, '', 'Hóa đơn Rennes'],
    ['Nghiệm thu và thanh toán cải tạo giai đoạn 2', 89507997, 'Rennes (Bảo tạm ứng Khoa 75 triệu)', 'Hóa đơn Rennes'],
    ['Ăn uống thợ', 1000000, '', 'Không hóa đơn'],
    ['Bình men trang trí tủ (4 cái)', 1500000, 'Bảo tài trợ'],
  ].map(([item, amount, src, inv]) => ({ ...paidBy(src), fund: 'Cải tạo Khoa – Giai đoạn 2', item, category: 'Cải tạo, sửa chữa', amount, status: 'Đã chi', note: [src && `Nguồn: ${src}`, inv].filter(Boolean).join(' · ') })),
]

const SYLLABI = {
  'Christophe Tavera': [
    rf(HL + 'Macroeconomics - Prof. Tavera 08.2026/Syllabus Macroeconomics DD UEH August 2026.pdf', PDF),
    rf(HL + 'Time series econometrics - Tavera 11.2026/Syllabus time series UEH dec 2026.pdf', PDF),
  ],
  'Jean-Christophe Poutineau': [
    rf(HL + 'Money, Banking, and Financial Markets - Prof. Poutineau 07.2026/HCM Syllabus 2026.pdf', PDF),
    rf(HL + 'Money, Banking, and Financial Markets - Prof. Poutineau 07.2026/2025_Teaching Materials-20260713T042230Z-2-001.zip', 'application/zip'),
  ],
}

export function buildItems(pid = 'p1') {
  const out = []
  let n = 0
  const push = (module, data, by = 'u2') => out.push({
    id: `i_${module}_${++n}`, projectId: pid, module, createdBy: by, updatedBy: by, createdAt: T0, updatedAt: T0, ...data,
  })

  /* ---- 1. VĂN BẢN: các văn bản có file thật trong thư mục Rennes ---- */
  // Thư ngỏ tuyển sinh K52 – file công khai trong public/docs
  push('docs', { title: 'Thư ngỏ đăng ký Chương trình song bằng UEH & Rennes – K52', docType: 'Khác', number: '', date: '2026-09-09', partner: 'Phụ huynh & sinh viên K52 Khoa Tài chính', status: '', expiry: '', owner: 'u1', docComments: [], signers: [], files: [{ name: 'Thư ngỏ đăng ký Chương trình song bằng UEH & Rennes - K52.docx', size: 251536, type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', url: '/docs/thu-ngo-song-bang-ueh-rennes-k52.docx', at: '2026-09-09T00:00:00.000Z' }], note: 'Học phí tăng thêm 86 triệu/SV (đợt 1: 56 triệu, đợt 2: 30 triệu đầu HK6); tổng toàn khóa khoảng 306 triệu.' }, 'u1')

  // 36 văn bản hồ sơ chương trình (thư mục "Các mục chi tiết")
  // Tên hiển thị gọn, có dấu (giữ nguyên tên file gốc trong phần đính kèm); [mục hồ sơ, tên, loại]
  const UR = 'Université de Rennes'
  const DOSSIER = {
    '0. BÌA.pdf': ['0', 'Bìa hồ sơ chương trình', 'Khác'],
    '0. DANH MỤC HỒ SƠ.pdf': ['0', 'Danh mục hồ sơ', 'Khác'],
    '1a. Tờ trình - VIE.pdf': ['1a', 'Tờ trình (tiếng Việt)', 'Công văn đi'],
    '1b. Đơn đề nghị  ENG-VIE.pdf': ['1b', 'Đơn đề nghị (song ngữ Anh – Việt)', 'Công văn đi'],
    '2. Thỏa thuận hợp tác.pdf': ['2', 'Thỏa thuận hợp tác', 'MOA'],
    '2.1. MOA - UEH & Rennes - ENG.pdf': ['2.1', 'MOA UEH – Rennes (tiếng Anh)', 'MOA', UR],
    '2.1. MOA - UEH & Rennes - VIE.pdf': ['2.1', 'MOA UEH – Rennes (tiếng Việt)', 'MOA', UR],
    '2.1a Thoa thuan dieu chinh  MOA - Eng.pdf': ['2.1a', 'Thỏa thuận điều chỉnh MOA (tiếng Anh)', 'Phụ lục hợp tác', UR],
    '2.1a Thoa thuan dieu chinh  MOA - Viet.pdf': ['2.1a', 'Thỏa thuận điều chỉnh MOA (tiếng Việt)', 'Phụ lục hợp tác', UR],
    '2.1a Thoa thuan dieu chinh MOA - Fr.pdf': ['2.1a', 'Thỏa thuận điều chỉnh MOA (tiếng Pháp)', 'Phụ lục hợp tác', UR],
    '3. Van ban phap ly cua cac Ben.pdf': ['3', 'Văn bản pháp lý của các bên', 'Khác'],
    '3.1. QĐ chuyen doi UEH.pdf': ['3.1', 'Quyết định chuyển đổi UEH', 'Quyết định'],
    '3.2. QĐ thành lập - đổi tên Khoa Tài chính.pdf': ['3.2', 'Quyết định thành lập, đổi tên Khoa Tài chính', 'Quyết định'],
    '3.3. Nghi Dinh thanh lap DH Rennes.pdf': ['3.3', 'Nghị định thành lập Đại học Rennes', 'Quyết định', UR],
    '4. Minh chứng được phép đào tạo.pdf': ['4', 'Minh chứng được phép đào tạo', 'Khác'],
    '4.1a. UEH - QĐ Ban hanh CTDT Tai chinh-Ngan hang_trinh do dai hoc.pdf': ['4.1a', 'UEH – Quyết định ban hành CTĐT Tài chính – Ngân hàng trình độ đại học', 'Quyết định'],
    '4.1b. UEH - Kiểm định FIBAA ngành Tài chính.pdf': ['4.1b', 'UEH – Kiểm định FIBAA ngành Tài chính', 'Khác'],
    '4.1c. UEH - Kiểm định FIBAA ngành Ngân hàng.pdf': ['4.1c', 'UEH – Kiểm định FIBAA ngành Ngân hàng', 'Khác'],
    '4.2.a UR1 - Cong nhan cua Bo va Nganh duoc phep dao tao (French).pdf': ['4.2a', 'Rennes – Công nhận của Bộ và ngành được phép đào tạo (tiếng Pháp)', 'Khác', UR],
    '4.2.b UR1 - Cong nhan cua Bo va Nganh duoc phep dao tao (Viet).pdf': ['4.2b', 'Rennes – Công nhận của Bộ và ngành được phép đào tạo (tiếng Việt)', 'Khác', UR],
    '5. Đề án.pdf': ['5', 'Đề án', 'Kế hoạch'],
    '5a. Đề án chương trình.pdf': ['5a', 'Đề án chương trình', 'Kế hoạch'],
    '5b. Chương trình đào tạo chi tiết.pdf': ['5b', 'Chương trình đào tạo chi tiết', 'Kế hoạch'],
    '6. Quá trình hợp tác.pdf': ['6', 'Quá trình hợp tác', 'Khác'],
    '7. Danh sách ban điều hành chương trình.pdf': ['7', 'Danh sách ban điều hành chương trình', 'Khác'],
    'PL1. Đề cương chi tiết các học phần (Syllabus).pdf': ['PL1', 'Phụ lục 1 – Đề cương chi tiết các học phần (Syllabus)', 'Kế hoạch'],
    'PL1.1. SYLLABUS_EN (QAIC & SOF).pdf': ['PL1.1', 'Phụ lục 1.1 – Syllabus tiếng Anh (QAIC & SOF)', 'Kế hoạch'],
    'PL2. Mẫu văn bằng.pdf': ['PL2', 'Phụ lục 2 – Mẫu văn bằng', 'Khác'],
    'PL2.1. Mẫu văn bằng - UR.pdf': ['PL2.1', 'Phụ lục 2.1 – Mẫu văn bằng Rennes', 'Khác', UR],
    'PL2.2 - Mẫu văn bằng - UEH.pdf': ['PL2.2', 'Phụ lục 2.2 – Mẫu văn bằng UEH', 'Khác'],
    'PL3. Phương án tài chính cho khóa đầu tiên (K52).pdf': ['PL3', 'Phụ lục 3 – Phương án tài chính khóa đầu tiên (K52)', 'Kế hoạch'],
    'PL4. Đội ngũ giảng viên dự kiến từ Đại học Rennes và UEH.pdf': ['PL4', 'Phụ lục 4 – Đội ngũ giảng viên dự kiến (Rennes & UEH)', 'Khác'],
    'PL4.1. Xác nhận năng lực GV từ UR .pdf': ['PL4.1', 'Phụ lục 4.1 – Xác nhận năng lực giảng viên Rennes', 'Khác', UR],
    'PL4.2. Xác nhận năng lực GV từ UEH.pdf': ['PL4.2', 'Phụ lục 4.2 – Xác nhận năng lực giảng viên UEH', 'Khác'],
    'PL4.3. LLKH 06 giảng viên UR.pdf': ['PL4.3', 'Phụ lục 4.3 – Lý lịch khoa học 6 giảng viên Rennes', 'Khác', UR],
    'PL4.3. LLKH 58 giảng viên UEH (QAIC).pdf': ['PL4.3', 'Phụ lục 4.3 – Lý lịch khoa học 58 giảng viên UEH (QAIC)', 'Khác'],
  }
  LEGAL_DOSSIER.forEach((f) => {
    const name = f.fileName
    const [sec, title, docType, partner = ''] = DOSSIER[name.normalize('NFC')] || ['', name.replace(/\.pdf$/i, ''), 'Khác']
    push('docs', {
      title, docType, number: '', date: '', partner, status: '', expiry: '', owner: '',
      signers: [], docComments: [],
      files: [{ name, rel: 'Các mục chi tiết/' + name, size: f.size, type: PDF, at: T0 }],
      note: sec ? `Hồ sơ chương trình · mục ${sec}` : 'Hồ sơ chương trình',
    }, 'u1')
  })
  // Văn bản vận hành khác có trong thư mục Rennes
  ;[
    ['Hợp đồng thỉnh giảng', 'Hợp đồng thỉnh giảng.PDF', PDF],
    ['Lịch giảng 5 môn HKC2026 – GV Rennes', 'Lịch giảng và Học liệu phía Rennes/Lịch giảng và Học liệu phía Rennes/Lịch giảng 5 môn HKC2026 - GV RENNES.pdf', PDF],
    ['Kế hoạch giảng dạy UEH – Rennes 2026–2027 (2 chương trình)', 'Lịch giảng và Học liệu phía Rennes/Lịch giảng và Học liệu phía Rennes/UEH-RENNES teaching plan 2026-2027 - 2 programs.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
    ['RIB Université de Rennes (thông tin tài khoản nhận học phí)', 'Tài chính và Quyết toán/Tài chính và Quyết toán/TK Ngân hàng_RIB UR signé for UEH.pdf', PDF],
    ['Hồ sơ Chương trình cử nhân song bằng quốc tế ngành Tài chính – Ngân hàng UEH và Rennes', 'Hồ sơ Chương trình cử nhân song bằng quốc tế ngành Tài chính - Ngân hàng UEH và Rennes (Pháp).pdf', PDF],
    ['Thu – Chi Đề án', 'Thu-Chi Đề án.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  ].forEach(([title, rel, type]) => push('docs', {
    title, docType: 'Khác', number: '', date: '', partner: '', status: '', expiry: '', owner: '', signers: [], docComments: [],
    files: [{ name: rel.split('/').pop(), rel, type, at: T0 }], note: '',
  }, 'u1'))

  /* ---- 2. GIẢNG VIÊN ---- */
  // 6 GV Đại học Rennes — thông tin nghề nghiệp theo LLKH (PL4.3 hồ sơ chương trình)
  const ADDR = 'Faculté des Sciences Économiques, 7 place Hoche, CS 86514, 35065 Rennes Cedex, France'
  const LLKH = { name: 'PL4.3. LLKH 06 giảng viên UR.pdf', rel: 'Các mục chi tiết/PL4.3. LLKH 06 giảng viên UR.pdf', type: PDF, at: T0 }
  ;[
    ['Franck Martin', 'Professor of Economics, PhD (Paris 1), Agrégation', 'franck.martin@univ-rennes.fr', '', 'Kinh tế lượng chuỗi thời gian; Kinh tế lượng dữ liệu bảng; Sản phẩm phái sinh; Kinh tế lượng tài chính và Mô hình hóa tài chính', 'Kinh tế lượng tài chính, Quản trị rủi ro, Kinh tế vĩ mô, Tài chính định lượng'],
    ['Fabien Rondeau', 'Full Professor, PhD (Rennes 1), HDR', 'fabien.rondeau@univ-rennes.fr', '+33 (0)2 23 23 33 66', 'Kinh tế vĩ mô; Tài chính quốc tế', 'Kinh tế vĩ mô, Kinh tế quốc tế, Thương mại & hội nhập, Liên minh châu Âu'],
    ['Jean-Christophe Poutineau', 'Full Professor (Professeur des Universités), Classe exceptionnelle', 'jean-christophe.poutineau@univ-rennes.fr', '', 'Tiền tệ, Ngân hàng và Thị trường tài chính; Tài chính quốc tế', 'Kinh tế vĩ mô, Tài chính quốc tế, Chính sách tiền tệ, Chu kỳ kinh doanh'],
    ['Christophe Tavera', 'Full Professor in Economics, PhD, HDR', 'christophe.tavera@univ-rennes.fr', '', 'Kinh tế vĩ mô; Kinh tế lượng chuỗi thời gian; Kinh tế lượng dữ liệu bảng', 'Kinh tế lượng ứng dụng, Dự báo, Hội tụ kinh tế'],
    ['Cécile Casteuble', 'Assistant Professor in Economics, PhD (Limoges)', 'cecile.casteuble@univ-rennes.fr', '+33 (0)2 23 23 34 28', 'Tiền tệ, Ngân hàng và Thị trường tài chính', 'Ngân hàng & tài chính: thị trường vốn, quản trị ngân hàng, rủi ro'],
    ['Tovonony Razafindrabe', 'Associate Professor (tenure, HDR)', 'tovonony.razafindrabe@univ-rennes.fr', '', 'Sản phẩm phái sinh; Kinh tế lượng tài chính và Mô hình hóa tài chính', 'Kinh tế vĩ mô hàng hóa & năng lượng, Biến đổi khí hậu, Tài chính quốc tế, Tỷ giá'],
  ].forEach(([fullName, academicTitle, email, phone, courses, specialization]) => {
    const extra = REAL_LECTURER_EXTRA[fullName] || {}
    push('lecturers', {
      fullName, side: 'Rennes', academicTitle, email, phone, courses, cohorts: '', specialization, address: ADDR,
      rateEur: 104, contractStatus: 'Chưa có', gradesSent: 'Chưa gửi điểm', docs: [], syllabi: [], files: [LLKH], note: '',
      ...extra, syllabi: SYLLABI[fullName] || [], files: [LLKH, ...(extra.files || [])],
    }, 'u3')
  })
  // GV UEH — Danh sách giảng viên song bằng (chỉ họ tên, học vị, ngoại ngữ)
  LECTURERS_ALL.filter((l) => l.side === 'UEH').forEach((l) => push('lecturers', {
    fullName: l.fullName, side: 'UEH', academicTitle: l.degree || '', email: '', phone: '', courses: '', cohorts: '',
    specialization: '', rateEur: 0, contractStatus: '', gradesSent: 'Không áp dụng', docs: [], syllabi: [], files: [],
    note: l.lang ? `Ngoại ngữ: ${l.lang}` : '',
  }, 'u2'))

  /* ---- 3. LỊCH GIẢNG, ĐOÀN CÔNG TÁC, KHẢO THÍ, CHI PHÍ: trích từ file thật ---- */
  REAL_SESSIONS.forEach((r) => push('sessions', r, 'u2'))
  REAL_EXAMS.forEach((r) => push('exams', r.course === 'Kinh tế vĩ mô' && /tavera/i.test(JSON.stringify(r.files || []))
    ? { ...r, files: [...r.files, rf(HL + 'Macroeconomics - Prof. Tavera 08.2026/question sheet macroeconomic analysis tavera.pdf', PDF)] } : r, 'u2'))
  REAL_TRIPS.forEach((r) => push('trips', r, 'u3'))
  REAL_EXPENSES.forEach((r) => push('expenses', TC_PATCH[r.item] ? { ...r, ...TC_PATCH[r.item], note: [r.note, TC_PATCH[r.item].note].filter(Boolean).join(' · ') } : r, 'u3'))

  /* ---- 4. Văn bản bổ sung (thêm SAU CÙNG để giữ nguyên id các bản ghi đã nạp lên Supabase) ---- */
  ;[
    ['Chương trình đào tạo K50 trên UIS (Tài chính – Ngân hàng, Đề án nhân lực quốc tế)', 'UIS-ChuongTrinhDaoTao_FBDPK50.xls', XLS],
    ['Chương trình đào tạo K51 trên UIS (Tài chính – Ngân hàng, Đề án nhân lực quốc tế)', 'UIS-ChuongTrinhDaoTao_FBDPK51.xls', XLS],
    ['Chương trình đào tạo K52 trên UIS (Song bằng UEH & Rennes, tiếng Anh toàn phần)', 'K52_UIS-ChuongTrinhDaoTao_FBDPS.xls', XLS],
    ['Khung đào tạo', 'Khung đào tạo.xlsx', XLSX],
    ['Đề án nhân lực trình độ quốc tế của TP.HCM', 'Đề án nhân lực TP.HCM.pdf', PDF],
  ].forEach(([title, rel, type]) => push('docs', {
    title, docType: 'Khác', number: '', date: '', partner: '', status: '', expiry: '', owner: '', signers: [], docComments: [],
    files: [rf(rel, type)], note: '',
  }, 'u2'))

  /* ---- 5. Khoản chi trong file Thu – Chi Đề án (thêm SAU CÙNG để giữ id các bản ghi cũ) ---- */
  TC_EXPENSES.forEach((r) => push('expenses', { currency: 'VND', status: '', payee: '', invoiceNo: '', files: [], ...r }, 'u3'))

  /* ---- 6. Đề thi bổ sung từ thư mục "Lịch giảng và Học liệu phía Rennes" cập nhật 10/12/2026
     (thêm SAU CÙNG để giữ nguyên id các bản ghi đã nạp lên Supabase) ---- */
  ;[
    {
      course: 'Sản phẩm phái sinh', examType: 'Giữa kỳ', className: 'K50–K51', date: '2026-12-04',
      grader: 'Franck Martin', status: '', paperStatus: 'Đã nhận đề từ GV', steps: [],
      files: [rf(HL + 'Derivatives - Prof. Martin/MTE Derivatives 2026 en.docx', DOCX)],
      note: 'Tiêu đề đề thi: "Mid Term Exam, 04.12.2026, 2 hours" (thang 21 điểm; MCQ đúng/sai + bài tập định giá quyền chọn theo mô hình Black–Scholes).',
    },
    {
      course: 'Kinh tế lượng chuỗi thời gian', examType: 'Cuối kỳ', className: 'K50–K51', date: '',
      grader: 'Christophe Tavera', status: '', paperStatus: 'Đã nhận đề từ GV', steps: [],
      files: [rf(HL + 'Time series econometrics - Tavera 11.2026/FINAL EXAM UEH TIME SERIES.docx', DOCX)],
      note: 'Tên file "FINAL EXAM UEH TIME SERIES.docx" nhưng tiêu đề trong file lại ghi "Time Series Econometrics - MID TERM EXAM – Nov 2026 (2h)" (khác bài giữa kỳ đã có ở trên, bài đó ghi "(1h)" và dùng Simple Exponential Smoothing; bài này dùng Double Exponential Smoothing) – cần Rennes xác nhận đây đúng là đề thi cuối kỳ trước khi dùng để tổ chức thi.',
    },
  ].forEach((r) => push('exams', r, 'u2'))

  return out
}
