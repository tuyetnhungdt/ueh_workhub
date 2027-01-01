// Bố cục biểu mẫu nhập liệu theo từng phân hệ: nhóm trường thành các mục đánh số
// và bổ sung quy tắc kiểm tra (số nguyên, giới hạn, không vượt quá trường khác…).
import { ROW_BREAK } from '../components/SmartForm.jsx'

const WIDE = ['checklist', 'file', 'links', 'long']

export const FORM_SECTIONS = {
  exams: [
    ['Thông tin kỳ thi', ['course', 'examType', 'className', 'date', 'start', 'room', 'proctor', 'count', 'status']],
    // ngắt hàng trước "Phòng thi" để mục này có 2 hàng, cao bằng mục "Chấm thi (Rennes)" bên cạnh
    ['Đề thi & phòng thi', ['paperStatus', 'paperCopies', ROW_BREAK, 'roomStatus'], 5],
    ['Chấm thi (Rennes)', ['grader', 'sendMethod', 'scriptsSentAt', 'scriptsCount', 'gradesReceivedAt'], 7],
    ['Duyệt & công bố điểm', ['councilStatus', 'councilDate', 'publishedAt'], 5],
    ['Tiến độ, file & ghi chú', ['steps', 'files', 'violations', 'note']],
  ],
  lecturers: [
    ['Thông tin giảng viên', ['fullName', 'side', 'academicTitle', 'dob', 'email', 'phone', 'specialization']],
    ['Học phần & giờ giảng', ['courses', 'cohorts', 'hoursPlanned', 'hoursDone', 'rateEur']],
    ['Hợp đồng & nghiệm thu', ['contractNo', 'contractFrom', 'contractTo', 'contractStatus', 'gradesSent', 'acceptance', 'acceptanceDate', 'payStatus']],
    ['Giấy tờ & tài khoản', ['passport', 'passportIssued', 'taxCode', 'bankAccount', 'bankName', 'address']],
    ['Sở thích & hậu cần', ['diet', 'seatPref', 'allergies', 'fruits', 'drinks', 'hotelPref', 'otherPrefs']],
    ['Hồ sơ & ghi chú', ['syllabi', 'docs', 'files', 'note']],
  ],
  trips: [
    ['Giảng viên & học phần', ['lecturer', 'delegation', 'course', 'className', 'teachFrom', 'teachTo', 'teachHours', 'contractNo']],
    ['Chuyến bay', ['outFlight', 'departAt', 'arriveAt', 'returnFlight', 'returnAt']],
    ['Khách sạn, visa & đón tiễn', ['hotel', 'bookingCode', 'hotelStatus', 'checkIn', 'checkOut', 'visa', 'pickup']],
    ['Định mức chi phí (MOA)', ['rateEur', 'taxRate', 'perDiemDays', 'perDiemRate', 'tgvEur', 'fx', 'ticketCost', 'hotelCost', 'otherCost']],
    ['Tạm ứng & thanh toán', ['advanceBy', 'advanceEur', 'advanceStatus', 'payStatus']],
    ['Bước của đoàn & phê duyệt', ['status', 'tripApprovedBy', 'tripApprovedAt']],
    ['Việc cần làm & hồ sơ', ['steps', 'files', 'note']],
  ],
  students: [
    ['Thông tin cá nhân', ['studentId', 'fullName', 'dob', 'gender', 'email', 'phone']],
    ['Học tập', ['className', 'cohort', 'yearLevel', 'dualDegree', 'academicStatus', 'credits']],
    ['Học phí', ['tuitionStatus', 'tuitionAmount', 'tuitionPaid', 'tuitionNote']],
    ['Tài khoản Rennes', ['rennesId', 'rennesEmail', 'lmsAccount', 'accountStatus', 'accountDate']],
    ['Xét chuyển giai đoạn 2', ['englishLevel', 'b2Status', 'rennesForm', 'phase2']],
    ['Vi phạm & ghi chú', ['violations', 'note']],
  ],
  sessions: [
    ['Học phần & giảng viên', ['course', 'courseCode', 'lecturer', 'side', 'className', 'teachingGroup']],
    ['Thời gian & địa điểm', ['date', 'start', 'end', 'room', 'mode']],
    ['Xác nhận lịch', ['status', 'uehConfirmed', 'rennesConfirmed', 'scheduleVersion']],
    ['Ghi chú', ['note']],
  ],
  expenses: [
    ['Nội dung chi', ['date', 'item', 'category', 'tripId', 'amount', 'currency', 'payer', 'reimburse', 'payee']],
    ['Chứng từ & hóa đơn', ['voucher', 'invoiceNo', 'invoiceDate', 'vendorTax', 'pitWithheld', 'settleBatch']],
    ['Duyệt & chi', ['status', 'approvedBy', 'approvedAt', 'rejectReason', 'paidAt', 'settledAt']],
    ['Kiểm tra chứng từ & file', ['checks', 'files', 'note']],
  ],
  transfers: [
    ['Đợt chuyển & danh sách SV', ['term', 'cohortScope', 'studentCount', 'feePerStudent', 'fx', 'requestDate']],
    ['Duyệt & chuyển tiền', ['proposalNo', 'approvedBy', 'approvedAt', 'transferDate', 'beneficiary', 'swiftRef', 'status']],
    ['Đối soát với Rennes', ['rennesConfirmedAt', 'receivedEur', 'debt']],
    ['Quy trình, file & ghi chú', ['steps', 'files', 'note']],
  ],
  docs: [
    ['Thông tin văn bản', ['title', 'docType', 'number', 'date', 'expiry', 'partner', 'status', 'owner']],
    ['Trình ký & file', ['signers', 'files', 'drive']],
    ['Góp ý & ghi chú', ['note']],
  ],
}

// Quy tắc kiểm tra bổ sung theo phân hệ → trường
export const FIELD_RULES = {
  exams: { count: { max: 500 }, paperCopies: { max: 1000 }, scriptsCount: { maxOf: 'count' } },
  lecturers: { hoursPlanned: { max: 2000 }, hoursDone: { max: 2000 }, rateEur: { max: 1000 } },
  trips: { teachHours: { max: 300 }, taxRate: { max: 100, unit: '%' }, perDiemDays: { max: 60 }, tgvEur: { max: 150, help: 'MOA: tối đa €150' }, fx: { max: 100000 } },
  students: { credits: { max: 250 }, tuitionPaid: { maxOf: 'tuitionAmount' } },
  transfers: { studentCount: { max: 1000 } },
}

/* Trả về [{ title, fields }] cho một phân hệ */
export function buildSections(m) {
  const rules = FIELD_RULES[m.id] || {}
  const withRules = (fd) => (rules[fd.k] ? { ...fd, ...rules[fd.k] } : fd)
  const byKey = Object.fromEntries(m.fields.map((fd) => [fd.k, fd]))
  const def = FORM_SECTIONS[m.id]
  if (def) {
    const seen = new Set()
    const out = def.map(([title, keys, width]) => ({
      title,
      width: width || 12, // bề rộng mục / 12 cột: 2 mục cộng lại = 12 thì nằm chung 1 hàng (5+7, 4+8, 6+6…)
      fields: keys.flatMap((k) => {
        if (k === ROW_BREAK) return [{ __break: true }]
        if (!byKey[k] || seen.has(k)) return []
        seen.add(k)
        return [withRules(byKey[k])]
      }),
    })).filter((s) => s.fields.length)
    const rest = m.fields.filter((fd) => !seen.has(fd.k)).map(withRules)
    if (rest.length) {
      const last = out[out.length - 1]
      const plain = rest.filter((fd) => !WIDE.includes(fd.type))
      if (plain.length) {
        // tự ghép đôi "Thông tin khác" với mục đứng ngay trước nó nếu mục đó đã có bề rộng <12
        // (vd: mục "Duyệt & công bố điểm" rộng 5 → "Thông tin khác" rộng 7, 2 mục nằm chung 1 hàng)
        const prevW = out[out.length - 2]?.width
        const w = prevW && prevW < 12 ? 12 - prevW : 12
        out.splice(Math.max(0, out.length - 1), 0, { title: 'Thông tin khác', width: w, fields: plain })
      }
      const wide = rest.filter((fd) => WIDE.includes(fd.type))
      if (wide.length) last.fields.push(...wide)
    }
    return out
  }
  const main = m.fields.filter((fd) => !WIDE.includes(fd.type)).map(withRules)
  const extra = m.fields.filter((fd) => WIDE.includes(fd.type)).map(withRules)
  const out = []
  if (main.length) out.push({ title: 'Thông tin chính', fields: main })
  if (extra.length) out.push({ title: 'Tiến độ, hồ sơ & ghi chú', fields: extra })
  return out
}
