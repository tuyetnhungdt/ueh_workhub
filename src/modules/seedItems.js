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
const SYLLABI = {
  'Christophe Tavera': [
    rf(HL + 'Macroeconomics - Prof. Tavera 08.2026/Syllabus Macroeconomics DD UEH August 2026.pdf', PDF),
    rf(HL + 'Time series econometrics - Tavera 11.2026/Syllabus time series UEH dec 2026.pdf', PDF),
  ],
  'Jean-Christophe Poutineau': [
    rf(HL + 'Money, Banking, and Financial Markets - Prof. Poutineau 07.2026/HCM Syllabus 2026.pdf', PDF),
    rf(HL + 'Money, Banking, and Financial Markets - Prof. Poutineau 07.2026/2025_Teaching Materials-20260713T042230Z-2-001.zip', 'application/zip'),
  ],
  'Franck Martin': [rf('MTE Derivatives 2026 en.docx', DOCX)],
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
  REAL_EXPENSES.forEach((r) => push('expenses', r, 'u3'))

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

  return out
}
