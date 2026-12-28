// Dynamic Document Templates & Export Engine
import { tripCalc, MOA, prefsText, sameName } from './schema.js'
import { eurInWords, vndInWords } from './docs.js'
import { OFFICIAL_TEMPLATES } from './officialTemplates.js'
import { TICKET_TEMPLATES } from './ticketTemplates.js'

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const BLANK = '……………'
const val = (v) => (v == null || String(v).trim() === '' ? BLANK : esc(v)) // ô chưa có dữ liệu: in dòng chấm, không in giá trị mẫu
const d = (s) => (s ? s.slice(0, 10).split('-').reverse().join('/') : '……/……/……')
const dt = (s) => (s ? `${d(s)} ${s.slice(11, 16)}` : '……')
const vnd = (n) => (+n || 0).toLocaleString('vi-VN')
const eur = (n) => '€ ' + (+n || 0).toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export const TEMPLATES = {
  flightReq: {
    id: 'flightReq',
    name: 'Phiếu đề nghị đặt vé máy bay',
    category: 'Hậu cần & Di chuyển',
    icon: 'Plane',
    desc: 'Lập phiếu trình BGH & Phòng KHTC đặt vé máy bay khứ hồi cho giảng viên quốc tế Đại học Rennes.',
    defaultBlankFields: {
      docNumber: '',
      docDate: '',
      flightClass: 'Phổ thông linh hoạt (Economy Flex theo MOA)',
      baggageAllowance: '02 kiện ký gửi 23kg/kiện + 01 kiện xách tay 12kg',
      seatPreference: '',
      dietPreference: '',
      creatorName: '',
      creatorTitle: 'Người lập phiếu',
      verifierName: 'TS. Tô Công Nguyên Bảo',
      verifierTitle: 'Quản lý dự án',
      signatoryName: 'TS. Lê Đạt Chí',
      signatoryTitle: 'Trưởng Khoa Tài chính',
      recipients: 'Ban Giám hiệu UEH (để báo cáo); Phòng KHTC; Đại lý vé máy bay; Lưu: VP Khoa.',
      notes: '',
    }
  },
  missionOrder: {
    id: 'missionOrder',
    name: 'Công lệnh công tác & giảng dạy (Mission Order)',
    category: 'Hành chính & Nhân sự',
    icon: 'FileBadge',
    desc: 'Văn bản quyết định chính thức tiếp nhận và phân công giảng viên Đại học Rennes sang giảng dạy tại UEH.',
    defaultBlankFields: {
      docNumber: '',
      docDate: '',
      assignmentBasis: 'Biên bản ghi nhớ hợp tác (MOA/2024/UEH-UR) và Kế hoạch đào tạo năm học 2026–2027.',
      missionLocation: 'Cơ sở B UEH (279 Nguyễn Tri Phương, Phường 5, Quận 10, TP. Hồ Chí Minh)',
      signatoryName: 'TS. Lê Đạt Chí',
      signatoryTitle: 'TL. HIỆU TRƯỞNG – TRƯỞNG KHOA TÀI CHÍNH',
      creatorName: '',
      verifierName: 'TS. Tô Công Nguyên Bảo',
      recipients: 'Như Điều 5; Ban Giám hiệu (để b/c); Giảng viên; Lưu: VT, BĐH CT.',
      notes: 'Công lệnh này là căn cứ để làm thủ tục hải quan, hỗ trợ visa và thanh quyết toán chế độ giảng dạy.',
    }
  },
  advanceReq: {
    id: 'advanceReq',
    name: 'Giấy đề nghị tạm ứng kinh phí',
    category: 'Tài chính & Quyết toán',
    icon: 'Coins',
    desc: 'Lập đề nghị tạm ứng thù lao hoặc phụ cấp cho đợt giảng của giảng viên quốc tế.',
    defaultBlankFields: {
      docNumber: '',
      docDate: '',
      creatorName: '',
      creatorTitle: 'Người đề nghị tạm ứng',
      verifierName: 'TS. Tô Công Nguyên Bảo',
      verifierTitle: 'Ban điều hành chương trình',
      signatoryName: 'TS. Lê Đạt Chí',
      signatoryTitle: 'Trưởng Khoa Tài chính',
      notes: 'Thời hạn hoàn ứng trong vòng 30 ngày sau khi kết thúc đợt giảng theo quy chế chi tiêu nội bộ của UEH.',
    }
  },
}

/* ---------- Biểu mẫu nhập liệu cho các mẫu văn bản hành chính ---------- */
const DMY = { ph: 'dd/mm/yyyy', dateText: true, pattern: '^\\d{2}/\\d{2}/\\d{4}$', patternMsg: 'Nhập theo dạng dd/mm/yyyy' }
const DMYT = { ph: 'dd/mm/yyyy hh:mm', dateText: true, pattern: '^\\d{2}/\\d{2}/\\d{4}( \\d{2}:\\d{2})?$', patternMsg: 'Nhập theo dạng dd/mm/yyyy hh:mm' }
const SIGN_SECTION = { title: 'Lập phiếu & ký duyệt', fields: [
  { k: 'creatorName', label: 'Người lập phiếu', span: 6 },
  { k: 'creatorTitle', label: 'Chức danh người lập', span: 6 },
  { k: 'verifierName', label: 'Người kiểm tra (BĐH)', span: 6 },
  { k: 'verifierTitle', label: 'Chức danh người kiểm tra', span: 6 },
  { k: 'signatoryName', label: 'Người ký duyệt', span: 6 },
  { k: 'signatoryTitle', label: 'Chức vụ người ký', span: 6 },
] }
const LECTURER_SECTION = { title: 'Giảng viên & học phần', desc: 'Tự điền từ chuyến công tác / hồ sơ GV', fields: [
  { k: 'lecturerName', label: 'Họ và tên giảng viên', req: true, span: 6 },
  { k: 'lecturerTitle', label: 'Chức danh / Học vị', span: 6 },
  { k: 'nationality', label: 'Quốc tịch', span: 4 },
  { k: 'passport', label: 'Số hộ chiếu', span: 3 },
  { k: 'passportIssued', label: 'Nơi cấp hộ chiếu', span: 5 },
  { k: 'courseName', label: 'Học phần giảng dạy', span: 8 },
  { k: 'courseCode', label: 'Mã HP', span: 4 },
  { k: 'className', label: 'Lớp', span: 4 },
  { k: 'cohort', label: 'Khóa', span: 2 },
  { k: 'teachHours', label: 'Số giờ giảng', type: 'number', max: 300, int: true, suffix: 'giờ', span: 3 },
  { k: 'teachFrom', label: 'Giảng từ ngày', span: 3, ...DMY },
  { k: 'teachTo', label: 'Đến ngày', span: 3, ...DMY },
] }
const DOC_SECTION = (extra = []) => ({ title: 'Thông tin văn bản', fields: [
  { k: 'docNumber', label: 'Số văn bản / Ký hiệu', req: true, span: 5, ph: 'VD: 1152/PĐN-KTC-2026' },
  { k: 'docDate', label: 'Ngày lập văn bản', span: 7, ph: 'ngày … tháng … năm 2026' },
  ...extra,
] })

TEMPLATES.flightReq.form = [
  DOC_SECTION([{ k: 'recipients', label: 'Kính gửi / Nơi nhận', span: 12 }]),
  LECTURER_SECTION,
  { title: 'Lịch trình & yêu cầu đặt vé', fields: [
    { k: 'flightRoute', label: 'Hành trình bay', span: 12 },
    { k: 'outFlight', label: 'Chuyến bay chiều đi', span: 4 },
    { k: 'departAt', label: 'Khởi hành', span: 4, ...DMYT },
    { k: 'arriveAt', label: 'Đến SGN', span: 4, ...DMYT },
    { k: 'returnFlight', label: 'Chuyến bay chiều về', span: 4 },
    { k: 'returnAt', label: 'Giờ bay về', span: 4, ...DMYT },
    { k: 'ticketCost', label: 'Dự toán vé máy bay', type: 'number', suffix: '₫', span: 4, digits: 12 },
    { k: 'flightClass', label: 'Hạng vé', span: 6 },
    { k: 'baggageAllowance', label: 'Tiêu chuẩn hành lý', span: 6 },
    { k: 'seatPreference', label: 'Chỗ ngồi', type: 'select', options: ['Cạnh lối đi (Aisle seat)', 'Cạnh cửa sổ (Window seat)', 'Không yêu cầu'], span: 6 },
    { k: 'dietPreference', label: 'Chế độ ăn', type: 'select', options: ['Không yêu cầu (suất ăn tiêu chuẩn)', 'Ăn chay (Vegetarian)', 'Không ăn thịt heo', 'Không ăn hải sản', 'Halal'], span: 6 },
    { k: 'notes', label: 'Ghi chú bổ sung', type: 'long' },
  ] },
  SIGN_SECTION,
]
TEMPLATES.missionOrder.form = [
  DOC_SECTION([{ k: 'assignmentBasis', label: 'Căn cứ phân công', span: 12 }]),
  LECTURER_SECTION,
  { title: 'Địa điểm & ký', fields: [
    { k: 'missionLocation', label: 'Địa điểm công tác', span: 12 },
    { k: 'signatoryName', label: 'Người ký', span: 6 },
    { k: 'signatoryTitle', label: 'Chức vụ người ký', span: 6 },
    { k: 'notes', label: 'Ghi chú', type: 'long' },
  ] },
]
TEMPLATES.advanceReq.form = [
  DOC_SECTION(),
  LECTURER_SECTION,
  { ...SIGN_SECTION, fields: [...SIGN_SECTION.fields, { k: 'notes', label: 'Ghi chú', type: 'long' }] },
]
Object.assign(TEMPLATES, OFFICIAL_TEMPLATES, TICKET_TEMPLATES)

/* Ô bắt buộc của từng mẫu: chưa điền đủ thì chưa cho xuất Word/PDF (vẫn tự lưu nháp) */
const REQUIRED = {
  flightReq: ['docNumber', 'recipients', 'lecturerName', 'passport', 'courseName', 'teachFrom', 'teachTo', 'flightRoute', 'outFlight', 'departAt', 'returnFlight', 'returnAt', 'creatorName', 'signatoryName', 'signatoryTitle'],
  missionOrder: ['docNumber', 'lecturerName', 'passport', 'courseName', 'teachHours', 'teachFrom', 'teachTo', 'missionLocation', 'signatoryName'],
  advanceReq: ['docNumber', 'lecturerName', 'courseName', 'teachFrom', 'teachTo', 'creatorName', 'signatoryName'],
  contractInfo: ['docNumber', 'signDate', 'validFrom', 'validTo', 'aName', 'aTitle', 'aUnit', 'aOrg', 'aAddress', 'aPhone',
    'bName', 'bDob', 'bTitle', 'bDegree', 'bSpecialization', 'bEmail', 'bPhone', 'bAddress', 'bBankAccount', 'bBankName', 'bTaxCode', 'bPassport', 'bPassportDate', 'bPassportPlace', 'payMethod', 'payDays', 'copies', 'hrTitle'],
  payTable: ['docDate', 'lecturerName', 'currency', 'estimateNo', 'contractNo', 'items', 'basisVi', 'basisEn', 'preparerName', 'headName'],
  hotelReq: ['department', 'purpose', 'basis', 'guests', 'rooms', 'checkIn', 'checkOut', 'docDate', 'service', 'guestList', 'contactName', 'contactPhone', 'headName', 'officeName'],
  ticketContract: ['contractNo', 'contractDate', 'payMethod', 'routeText', 'items', 'aOrg', 'aRepName', 'aRepTitle', 'aAddress', 'aTax', 'aAccount', 'bOrg', 'bShortName', 'bRepName', 'bRepTitle', 'bAddress', 'bTax', 'bAccount'],
  ticketHandover: ['contractNo', 'contractDate', 'handoverDate', 'deliveryMode', 'ticketCountText', 'aRecvName', 'aRecvTitle', 'aPhone', 'bDelivName', 'bDelivTitle', 'bPhone', 'passengers', 'items', 'aOrg', 'aAddress', 'bOrg', 'bShortName', 'bAddress'],
  ticketAccept: ['contractNo', 'contractDate', 'acceptDate', 'routeText', 'items', 'aOrg', 'aRepName', 'aRepTitle', 'aAddress', 'aTax', 'aAccount', 'bOrg', 'bShortName', 'bRepName', 'bRepTitle', 'bAddress', 'bTax', 'bAccount'],
}
for (const [id, keys] of Object.entries(REQUIRED)) {
  const t = TEMPLATES[id]
  if (t?.form) t.form = t.form.map((sec) => ({ ...sec, fields: sec.fields.map((f) => (keys.includes(f.k) ? { ...f, req: true } : f)) }))
}

/* Dữ liệu ban đầu cho một mẫu: mẫu chính thức dùng defaults(), mẫu cũ dùng auto-fill + ô trống mặc định */
export function templateDefaults(templateId, auto, ctx) {
  const t = TEMPLATES[templateId]
  if (t?.defaults) return t.defaults(auto, ctx)
  return {
    ...auto,
    ...(t?.defaultBlankFields || {}),
    docDate: t?.defaultBlankFields?.docDate || ctx.today.split('-').reverse().join('/'),
    creatorName: ctx.meName || auto.creatorName,
  }
}

/* ---------- Tự động trích xuất thông tin (Auto-fill Data Extraction) ---------- */
export function extractAutoFillData(item = {}, allItems = [], users = []) {
  // item có thể là chuyến công tác (trips), giảng viên (lecturers), buổi học (sessions), hoặc văn bản (docs)
  const isTrip = item.module === 'trips' || item.teachHours != null || item.outFlight != null
  const isLecturer = item.module === 'lecturers' || item.fullName != null
  const isSession = item.module === 'sessions'

  let trip = isTrip ? item : null
  let lecturer = null

  if (isTrip) {
    lecturer = allItems.find((x) => x.module === 'lecturers' && sameName(x.fullName, item.lecturer))
  } else if (isLecturer) {
    lecturer = item
    trip = allItems.find((x) => x.module === 'trips' && sameName(x.lecturer, item.fullName))
  } else if (isSession) {
    lecturer = allItems.find((x) => x.module === 'lecturers' && sameName(x.fullName, item.lecturer))
    trip = allItems.find((x) => x.module === 'trips' && sameName(x.lecturer, item.lecturer))
  }

  // Chỉ lấy dữ liệu có thật trong hồ sơ. Ô nào chưa có thì để trống: giấy tờ hiện "……" và chưa cho xuất
  // nếu đó là ô bắt buộc (xem REQUIRED). KHÔNG điền giá trị mẫu ở đây.
  const lecturerName = trip?.lecturer || lecturer?.fullName || item.lecturer || ''
  const isRennes = lecturer?.side === 'Rennes'
  const lecturerTitle = lecturer?.academicTitle || ''
  const nationality = lecturer?.nationality || ''
  const passport = lecturer?.passport || ''
  const passportIssued = lecturer?.passportIssued || ''
  const organization = lecturer?.organization || (isRennes ? 'Đại học Rennes (Université de Rennes, France)' : '')
  const email = lecturer?.email || ''
  const phone = lecturer?.phone || ''

  // Học phần & lớp
  const courseName = trip?.course || item.course || ''
  const courseCode = item.courseCode || trip?.courseCode || ''
  const className = trip?.className || item.className || ''
  const cohort = item.cohort || trip?.cohort || ''
  const teachHours = trip?.teachHours || item.teachHours || ''

  // Lịch công tác
  const day = (v) => (v ? d(v) : '')
  const moment = (v) => (v ? (v.length > 10 ? dt(v) : d(v)) : '')
  const teachFrom = day(trip?.teachFrom)
  const teachTo = day(trip?.teachTo)
  const departAt = moment(trip?.departAt)
  const arriveAt = moment(trip?.arriveAt)
  const returnAt = moment(trip?.returnAt)
  const outFlight = trip?.outFlight || ''
  const returnFlight = trip?.returnFlight || ''
  const leg = (v) => (/([A-Z]{3})\s*(?:→|->|-|–)\s*([A-Z]{3})/.exec(v || '') || []).slice(1, 3).join(' → ')
  const flightRoute = [leg(outFlight), leg(returnFlight)].filter(Boolean).join(' / ')

  // Khách sạn
  const hotelName = trip?.hotel || ''
  const hotelAddress = trip?.hotelAddress || ''
  const checkIn = day(trip?.checkIn)
  const checkOut = day(trip?.checkOut)
  const nights = trip?.checkIn && trip?.checkOut ? Math.max(1, Math.round((new Date(trip.checkOut) - new Date(trip.checkIn)) / 864e5)) : ''
  const roomType = trip?.roomType || ''

  // Chi phí
  const calc = trip ? tripCalc(trip) : null
  const ticketCost = trip?.ticketCost || ''
  const hotelCost = trip?.hotelCost || ''

  // Người phụ trách / ký
  const creatorName = users.find((u) => u.id === item.createdBy)?.name || ''
  const verifierName = 'TS. Tô Công Nguyên Bảo'
  const signatoryName = 'TS. Lê Đạt Chí'

  return {
    lecturerName,
    lecturerTitle,
    nationality,
    passport,
    passportIssued,
    organization,
    email,
    phone,
    courseName,
    courseCode,
    className,
    cohort,
    teachHours,
    teachFrom,
    teachTo,
    departAt,
    arriveAt,
    returnAt,
    outFlight,
    returnFlight,
    flightRoute,
    hotelName,
    hotelAddress,
    checkIn,
    checkOut,
    nights,
    roomType,
    ticketCost,
    hotelCost,
    creatorName,
    verifierName,
    signatoryName,
    calc,
    rawTrip: trip,
    rawLecturer: lecturer,
  }
}

/* ---------- HTML Render Engine (Cho Preview trực quan & In PDF) ---------- */
export function renderTemplateHtml(templateId, data = {}) {
  if (TEMPLATES[templateId]?.render) return TEMPLATES[templateId].render(data)
  const dateStr = data.docDate || `ngày ${new Date().getDate()} tháng ${new Date().getMonth() + 1} năm ${new Date().getFullYear()}`
  const cityDate = `TP. Hồ Chí Minh, ${dateStr}`

  const headerHtml = (orgTop, orgMain, docNo) => `
    <div style="display:flex;justify-content:space-between;text-align:center;font-size:12pt;line-height:1.35;margin-bottom:14px">
      <div style="width:48%">
        <div style="font-size:11.5pt">${esc(orgTop)}</div>
        <div style="font-weight:bold;font-size:12pt">${esc(orgMain)}</div>
        <div style="font-style:italic;font-size:11.5pt;margin-top:2px">Số: <b>${esc(docNo || '……/PĐN-KTC')}</b></div>
      </div>
      <div style="width:52%">
        <div style="font-weight:bold;font-size:12pt">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
        <div style="font-weight:bold;font-size:12.5pt;border-bottom:1.5px solid #222;display:inline-block;padding-bottom:1px">Độc lập – Tự do – Hạnh phúc</div>
        <div style="font-style:italic;font-size:11.5pt;margin-top:4px">${cityDate}</div>
      </div>
    </div>
  `

  const tableCss = `style="width:100%;border-collapse:collapse;margin:12px 0;font-size:12pt"`
  const tdCss = `style="border:1px solid #000;padding:3px 6px;vertical-align:top"`
  const tdKeyCss = `style="border:1px solid #000;padding:3px 6px;width:34%;font-weight:bold;vertical-align:top"`

  if (templateId === 'flightReq') {
    return `
      ${headerHtml('ĐẠI HỌC KINH TẾ TP. HỒ CHÍ MINH', 'KHOA TÀI CHÍNH', data.docNumber)}
      <h1 style="font-size:15pt;text-align:center;text-transform:uppercase;margin:20px 0 4px">PHIẾU ĐỀ NGHỊ ĐẶT VÉ MÁY BAY</h1>
      <div style="text-align:center;font-style:italic;font-size:11.5pt;margin-bottom:16px">(Phục vụ giảng viên quốc tế giảng dạy chương trình cử nhân song bằng UEH – Université de Rennes)</div>
      
      <p style="font-size:12pt;font-style:italic;margin:10px 0"><b>Kính gửi:</b> ${esc(data.recipients || 'Ban Giám hiệu UEH; Phòng Tài chính – Kế toán; Đại lý vé máy bay.')}</p>

      <div style="font-weight:bold;font-size:12.5pt;margin-top:14px;color:#03616a">1. THÔNG TIN GIẢNG VIÊN VÀ HỌC PHẦN</div>
      <table ${tableCss}>
        <tr><td ${tdKeyCss}>Họ và tên giảng viên</td><td ${tdCss}><b>${val(data.lecturerName)}</b></td></tr>
        <tr><td ${tdKeyCss}>Chức danh / Quốc tịch</td><td ${tdCss}>${val(data.lecturerTitle)} · Quốc tịch: ${val(data.nationality)}</td></tr>
        <tr><td ${tdKeyCss}>Số hộ chiếu (Passport)</td><td ${tdCss}><b>${val(data.passport)}</b> (Nơi cấp: ${val(data.passportIssued)})</td></tr>
        <tr><td ${tdKeyCss}>Đơn vị công tác</td><td ${tdCss}>${val(data.organization)}</td></tr>
        <tr><td ${tdKeyCss}>Học phần giảng dạy</td><td ${tdCss}><b>${val(data.courseName)}</b> (Mã HP: ${val(data.courseCode)})</td></tr>
        <tr><td ${tdKeyCss}>Khóa / Lớp phụ trách</td><td ${tdCss}>${val(data.className)}${data.cohort ? ` (Khóa ${esc(data.cohort)})` : ''}</td></tr>
        <tr><td ${tdKeyCss}>Thời gian giảng dạy</td><td ${tdCss}>Từ <b>${val(data.teachFrom)}</b> đến <b>${val(data.teachTo)}</b> (Tổng số: <b>${val(data.teachHours)}</b> giờ)</td></tr>
      </table>

      <div style="font-weight:bold;font-size:12.5pt;margin-top:14px;color:#03616a">2. LỊCH TRÌNH VÀ YÊU CẦU ĐẶT VÉ MÁY BAY</div>
      <table ${tableCss}>
        <tr><td ${tdKeyCss}>Hành trình bay đề xuất</td><td ${tdCss}><b>${val(data.flightRoute)}</b></td></tr>
        <tr><td ${tdKeyCss}>Chặng đi (Paris/Rennes → SGN)</td><td ${tdCss}>Ngày đi: <b>${val(data.departAt)}</b> · Chuyến bay dự kiến: <b>${val(data.outFlight)}</b> · Đến SGN: ${val(data.arriveAt)}</td></tr>
        <tr><td ${tdKeyCss}>Chặng về (SGN → Paris/Rennes)</td><td ${tdCss}>Ngày về: <b>${val(data.returnAt)}</b> · Chuyến bay dự kiến: <b>${val(data.returnFlight)}</b></td></tr>
        <tr><td ${tdKeyCss}>Hạng vé đề xuất</td><td ${tdCss}>${val(data.flightClass)}</td></tr>
        <tr><td ${tdKeyCss}>Tiêu chuẩn hành lý</td><td ${tdCss}>${val(data.baggageAllowance)}</td></tr>
        <tr><td ${tdKeyCss}>Chỗ ngồi & Suất ăn yêu cầu</td><td ${tdCss}>Ghế: ${val(data.seatPreference)} · Suất ăn: ${val(data.dietPreference)}</td></tr>
        <tr><td ${tdKeyCss}>Dự toán chi phí vé</td><td ${tdCss}><b>${data.ticketCost ? vnd(data.ticketCost) + ' VNĐ' : BLANK}</b></td></tr>
        <tr><td ${tdKeyCss}>Ghi chú bổ sung</td><td ${tdCss}>${esc(data.notes || '—')}</td></tr>
      </table>

      <p style="font-size:12pt;font-style:italic;margin-top:14px">Kính đề nghị Ban Giám hiệu và Phòng KHTC xem xét phê duyệt để Khoa tiến hành đặt vé theo đúng lịch trình.</p>

      <div style="display:flex;justify-content:space-between;text-align:center;margin-top:30px">
        <div style="width:32%">
          <b>${esc(data.creatorTitle || 'Người lập phiếu')}</b>
          <i style="display:block;font-size:10.5pt;margin-bottom:60px">(Ký, ghi rõ họ tên)</i>
          <b>${val(data.creatorName)}</b>
        </div>
        <div style="width:34%">
          <b>${esc(data.verifierTitle || 'Ban điều hành CT')}</b>
          <i style="display:block;font-size:10.5pt;margin-bottom:60px">(Ký, ghi rõ họ tên)</i>
          <b>${val(data.verifierName)}</b>
        </div>
        <div style="width:32%">
          <b>${esc(data.signatoryTitle || 'Trưởng khoa phê duyệt')}</b>
          <i style="display:block;font-size:10.5pt;margin-bottom:60px">(Ký, đóng dấu)</i>
          <b>${val(data.signatoryName)}</b>
        </div>
      </div>
    `
  }

  if (templateId === 'missionOrder') {
    return `
      ${headerHtml('BỘ GIÁO DỤC VÀ ĐÀO TẠO', 'ĐẠI HỌC KINH TẾ TP. HỒ CHÍ MINH', data.docNumber)}
      <h1 style="font-size:15pt;text-align:center;text-transform:uppercase;margin:20px 0 4px">CÔNG LỆNH CÔNG TÁC & TIẾP NHẬN GIẢNG VIÊN</h1>
      <div style="text-align:center;font-style:italic;font-size:11.5pt;margin-bottom:16px">(V/v tiếp nhận giảng viên quốc tế giảng dạy chương trình cử nhân song bằng UEH – Université de Rennes)</div>

      <p style="font-size:12pt;font-style:italic;line-height:1.45;margin:8px 0">
        - Căn cứ Biên bản ghi nhớ hợp tác (MOA) ký kết giữa Đại học Kinh tế TP. Hồ Chí Minh và Université de Rennes;<br>
        - Căn cứ Kế hoạch đào tạo và thỏa thuận phân công giảng dạy năm học 2026–2027;<br>
        - Xét đề nghị của Trưởng Khoa Tài chính,
      </p>

      <p style="font-weight:bold;text-align:center;font-size:13pt;margin:16px 0">HIỆU TRƯỞNG ĐẠI HỌC KINH TẾ TP. HỒ CHÍ MINH QUYẾT ĐỊNH:</p>

      <p style="font-size:12pt;margin:6px 0"><b>Điều 1.</b> Tiếp nhận và phân công công tác đối với:</p>
      <div style="margin-left:24px;font-size:12pt;line-height:1.5">
        - Ông/Bà: <b>${val(data.lecturerName)}</b><br>
        - Chức vụ / Đơn vị: Giảng viên Đại học Rennes, Cộng hòa Pháp.<br>
        - Số hộ chiếu: <b>${val(data.passport)}</b> do cơ quan có thẩm quyền của Pháp cấp.
      </div>

      <p style="font-size:12pt;margin:12px 0 6px"><b>Điều 2. Nhiệm vụ chuyên môn:</b></p>
      <div style="margin-left:24px;font-size:12pt;line-height:1.5">
        - Giảng dạy trực tiếp học phần: <b>${val(data.courseName)}</b> (Khối lượng: <b>${val(data.teachHours)}</b> giờ giảng).<br>
        - Khóa / Lớp phụ trách: <b>${val(data.className)}</b>${data.cohort ? ` (Khóa ${esc(data.cohort)})` : ''}.<br>
        - Thực hiện ra đề kiểm tra, chấm thi và chuyển bảng điểm chính thức theo quy định của MOA.
      </div>

      <p style="font-size:12pt;margin:12px 0 6px"><b>Điều 3. Thời gian và địa điểm công tác:</b></p>
      <div style="margin-left:24px;font-size:12pt;line-height:1.5">
        - Thời gian: Từ ngày <b>${val(data.teachFrom)}</b> đến ngày <b>${val(data.teachTo)}</b>.<br>
        - Địa điểm: ${esc(data.missionLocation || 'Cơ sở B UEH (279 Nguyễn Tri Phương, Phường 5, Quận 10, TP. Hồ Chí Minh)')}.
      </div>

      <p style="font-size:12pt;margin:12px 0 6px"><b>Điều 4. Chế độ và kinh phí:</b></p>
      <div style="margin-left:24px;font-size:12pt;line-height:1.5">
        - Thù lao giảng dạy và phụ cấp lưu trú chi trả theo đúng quy định tại Phụ lục tài chính MOA.<br>
        - Vé máy bay quốc tế và phòng khách sạn do UEH đài thọ từ nguồn kinh phí chương trình.
      </div>

      <p style="font-size:12pt;margin:12px 0 6px"><b>Điều 5.</b> Khoa Tài chính, Ban Đào tạo, Ban KHTC và Ông/Bà có tên tại Điều 1 chịu trách nhiệm thi hành Quyết định này./.</p>

      <div style="display:flex;justify-content:space-between;margin-top:30px">
        <div style="width:45%;font-size:11pt;font-style:italic">
          <b>Nơi nhận:</b><br>
          - Như Điều 5;<br>
          - Ban Giám hiệu (để b/c);<br>
          - Lưu: VT, BĐH CT.
        </div>
        <div style="width:50%;text-align:center">
          <b style="font-size:12pt">TL. HIỆU TRƯỞNG</b><br>
          <b style="font-size:12.5pt">TRƯỞNG KHOA TÀI CHÍNH</b><br>
          <i style="display:block;font-size:10.5pt;margin-bottom:65px">(Ký, đóng dấu)</i>
          <b>${esc(data.signatoryName || 'TS. Lê Đạt Chí')}</b>
        </div>
      </div>
    `
  }

  // Fallback / Mẫu chung
  return `
    ${headerHtml('ĐẠI HỌC KINH TẾ TP. HỒ CHÍ MINH', 'KHOA TÀI CHÍNH – BAN ĐIỀU HÀNH RENNES', data.docNumber)}
    <h1 style="font-size:15pt;text-align:center;text-transform:uppercase;margin:20px 0 4px">${esc(TEMPLATES[templateId]?.name || data.name || 'BIỂU MẪU HÀNH CHÍNH')}</h1>
    <div style="text-align:center;font-style:italic;font-size:11.5pt;margin-bottom:16px">Chương trình cử nhân song bằng UEH – Université de Rennes</div>
    <table ${tableCss}>
      <tr><td ${tdKeyCss}>Giảng viên</td><td ${tdCss}><b>${val(data.lecturerName)}</b></td></tr>
      <tr><td ${tdKeyCss}>Học phần</td><td ${tdCss}>${val(data.courseName)}</td></tr>
      <tr><td ${tdKeyCss}>Thời gian</td><td ${tdCss}>${val(data.teachFrom)} – ${val(data.teachTo)}</td></tr>
      <tr><td ${tdKeyCss}>Ghi chú</td><td ${tdCss}>${esc(data.notes || '—')}</td></tr>
    </table>
  `
}
