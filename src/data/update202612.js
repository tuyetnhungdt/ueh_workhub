// Cập nhật cuối tháng 12/2026: tin nhắn nhóm Zalo "Song bằng Rennes – Nhóm tài chính, hậu cần" (01/11–29/12/2026)
// và thông tin khoa cung cấp (giờ học thực tế, hợp đồng, lịch dạy bù của GV Martin).
// Dùng chung cho dữ liệu khởi tạo (seedItems.js) và bản vá Supabase (scripts/export-patch-2026-12-31.mjs).
// Không ghi họ tên sinh viên vi phạm ở đây: kho mã nguồn đang công khai.
const Z = 'Nguồn: Zalo nhóm Rennes'
const GIO = 'Giờ học thực tế; thời khóa biểu trên hệ thống UEH ghi'
export const CLASS_HOURS = [['08:00', '11:30'], ['13:15', '16:00']]

/* Mỗi dòng: match = khóa nhận bản ghi (không dùng id vì id trên web khác bản local); half = buổi sáng / chiều;
   set = [trường, giá trị mới, các giá trị cũ được phép thay]; ô trống luôn được điền; giá trị khác (người dùng đã sửa) thì giữ;
   note = câu thêm vào ghi chú nếu chưa có. */
export const UPDATES = []
const upd = (match, set, note, half) => UPDATES.push({ match, set, note, half })

const CONTACT = [
  ['26C1MON50516401', '2026-07-27'], ['26C1FIN50520201', '2026-07-27'], ['26C1FIN50519901', '2026-08-24'],
  ['26C1FIN50520401', '2026-11-02'], ['26C1FIN50520101', '2026-11-30'], ['26C1FIN50520001', '2026-12-07'],
]
const SPECIAL = {
  '2026-12-02|am': { status: 'Hủy', note: `Nghỉ cả ngày 02/12: GV bệnh. Đã dạy bù online ngày 14/12 và 18/12/2026. ${Z}, 01–03/12.` },
  '2026-12-09|am': { end: '12:00', note: 'Kéo dài đến 12:00 để dạy đủ giờ, bù buổi chiều 11/12.' },
  '2026-12-09|pm': { end: '16:30', note: 'Kéo dài đến 16:30 để dạy đủ giờ, bù buổi chiều 11/12.' },
  '2026-12-11|am': { note: 'Có nghỉ giữa buổi khoảng 10:20–11:00: GV dự lễ tốt nghiệp.' },
  '2026-12-11|pm': { status: 'Hủy', note: `Không học do trùng sự kiện của UEH; đã dạy bù bằng cách kéo dài giờ ngày 09/12 và 10/12, không có buổi online. ${Z}, 25/12.` },
}
SPECIAL['2026-12-02|pm'] = SPECIAL['2026-12-02|am']
SPECIAL['2026-12-10|am'] = SPECIAL['2026-12-09|am']
SPECIAL['2026-12-10|pm'] = SPECIAL['2026-12-09|pm']
for (const [courseCode, first] of CONTACT) {
  for (let d = 0; d < 6; d++) {
    const date = new Date(Date.parse(first) + d * 864e5).toISOString().slice(0, 10)
    ;['am', 'pm'].forEach((half, k) => {
      const sp = SPECIAL[`${date}|${half}`] || {}
      const [oldStart, oldEnd] = [['07:10', '10:40'], ['12:45', '16:15']][k]
      upd({ module: 'sessions', courseCode, date }, [
        ['start', CLASS_HOURS[k][0], [oldStart]],
        ['end', sp.end || CLASS_HOURS[k][1], [oldEnd]],
        ['status', sp.status || 'Đã dạy', ['Đã xác nhận', 'Dự kiến', 'Dời lịch']],
      ], [`${GIO} ${oldStart}–${oldEnd}.`, sp.note].filter(Boolean).join('\n'), half)
    })
  }
}

// Giảng viên & đoàn công tác
const C1123 = '1123/HĐTG-ĐHKT-TC'
upd({ module: 'lecturers', fullName: 'Franck Martin' }, [['contractStatus', 'Đang trình ký', ['Đã ký HĐ']]],
  `GV chưa ký hợp đồng 1150 (nhóm nhắc ngày 04/12 và 10/12/2026). ${Z}.`)
upd({ module: 'lecturers', fullName: 'Jean-Christophe Poutineau' }, [
  ['contractNo', C1123], ['contractFrom', '2026-07-24'], ['contractTo', '2027-07-24'], ['contractStatus', 'Đang trình ký', ['Chưa có']],
], 'Hợp đồng 1123 hiệu lực 24/07/2026–24/07/2027, UEH duyệt 26/08/2026; GV chưa ký.')
upd({ module: 'trips', lecturer: 'Jean-Christophe Poutineau', teachFrom: '2026-07-27' }, [['contractNo', C1123]])
upd({ module: 'trips', lecturer: 'Christophe Tavera', teachFrom: '2026-11-02' }, [['teachHours', 36]])
upd({ module: 'trips', lecturer: 'Franck Martin', teachFrom: '2026-11-30' }, [['teachHours', 36], ['bookingCode', 'BK4949']],
  `Còn thiếu thẻ lên máy bay (nhắc ngày 08/12/2026). Nghỉ dạy 02/12 do bệnh, bù online 14/12 và 18/12. ${Z}.`)
upd({ module: 'trips', lecturer: 'Fabien Rondeau', teachFrom: '2026-12-07' }, [
  ['teachHours', 36], ['bookingCode', 'BK4744'], ['checkOut', '2026-12-21', ['2026-12-13']], ['status', 'Hoàn tất', ['Đang công tác']],
], `Ở đến 21/12/2026 theo vé về: phiếu khách sạn đến 20/12, gia hạn thêm 1 ngày. Đã ký nhận sinh hoạt phí ngày 08/12. Tuần 14–19/12 dạy lớp Tài chính ứng dụng (AF004). ${Z}.`)

// Khảo thí
const PS = { module: 'exams', course: 'Sản phẩm phái sinh' }, QT = { module: 'exams', course: 'Tài chính quốc tế' }
for (const className of ['Khóa 50 (CTT)', 'Song bằng · K50 · 01']) {
  upd({ ...PS, examType: 'Cuối kỳ', className }, [
    ['room', 'B2-108, B2-104'], ['proctor', 'Nguyễn Lê Ngân Trang, Hà (thay Tô Công Nguyên Bảo), Lê Thị Hồng Minh, Lê Đặng Vy Linh'],
    ['roomStatus', 'Đã xác nhận', ['Chưa đăng ký', 'Đã đăng ký']], ['status', 'Đã thi', ['Đã xác nhận', 'Dự kiến']],
  ], `Phòng B2-108: Nguyễn Lê Ngân Trang, Hà coi thay Tô Công Nguyên Bảo. Phòng B2-104: Lê Thị Hồng Minh, Lê Đặng Vy Linh. Lịch không ghi lớp nào ngồi phòng nào. Đến 21/12 GV Martin chưa gửi đề. ${Z}.`)
}
for (const className of ['Khóa 51 (CTT)', 'Song bằng · K50 · 01']) {
  upd({ ...QT, examType: 'Cuối kỳ', className }, [
    ['room', 'B2-108'], ['proctor', 'Nguyễn Văn Thiện Tâm, Đào Thị Tuyết Nhung (thay Tô Công Nguyên Bảo)'],
    ['roomStatus', 'Đã xác nhận', ['Chưa đăng ký', 'Đã đăng ký']], ['status', 'Đã thi', ['Đã xác nhận', 'Dự kiến']],
    ['paperStatus', 'Đã nhận đề từ GV', ['Chưa nhận đề']],
    ...(className.startsWith('Song bằng') ? [['violations', '27/12/2026, phòng B2-108: 1 sinh viên song bằng sử dụng tài liệu trong giờ thi. Hình thức xử lý: đình chỉ thi, ghi 0 điểm. Căn cứ: biên bản xử lý sinh viên vi phạm quy chế thi ngày 27/12/2026. Họ tên và MSSV: chờ xác nhận.']] : []),
  ], `Đề thi do GV Rondeau gửi khoảng 20/12/2026. ${Z}.`)
}
upd({ ...PS, examType: 'Giữa kỳ', date: '2026-12-04' }, [
  ['start', '13:15'], ['room', 'B1-403'], ['count', 63], ['status', 'Đã thi'], ['paperStatus', 'Đã bàn giao', ['Đã nhận đề từ GV']],
], `Khoa in và giao đề trưa 04/12. GV mang bài thi về Pháp chấm. ${Z}, 04–08/12.`)
upd({ module: 'exams', course: 'Kinh tế lượng chuỗi thời gian', examType: 'Cuối kỳ' }, [
  ['violations', 'Buổi thi sáng 27/11/2026: 1 sinh viên vi phạm quy chế thi, đã ký xác nhận, ghi 0 điểm. Tin nhắn không ghi lỗi cụ thể, họ tên và tên môn; xếp vào môn này theo lịch học, chờ xác nhận.'],
])

/* Bản ghi mới */
const ONLINE = { course: 'Sản phẩm phái sinh', courseCode: '26C1FIN50520101', lecturer: 'Franck Martin', side: 'Rennes', className: 'K50 · 01', teachingGroup: 'K50–K51', room: '', mode: 'Online', status: 'Đã dạy', uehConfirmed: 'Đã xác nhận', rennesConfirmed: 'Đã xác nhận', scheduleVersion: 'Dạy bù', note: 'Dạy bù online cho ngày nghỉ 02/12/2026 (GV bệnh).' }
const doc = (title, docType, date, note) => ({ title, docType, number: '', date, partner: '', status: '', expiry: '', owner: '', signers: [], docComments: [], files: [], note })
export const NEW_ITEMS = [
  ['sessions', 'i_sessions_bu_20261214_1', { ...ONLINE, date: '2026-12-14', start: '18:45', end: '19:45' }, 'u2'],
  ['sessions', 'i_sessions_bu_20261214_2', { ...ONLINE, date: '2026-12-14', start: '21:15', end: '22:15' }, 'u2'],
  ['sessions', 'i_sessions_bu_20261218', { ...ONLINE, date: '2026-12-18', start: '15:00', end: '19:00' }, 'u2'],
  ['docs', 'i_docs_quy_dinh_diem_20261221', doc('Cách tính điểm các học phần Rennes (21/12/2026)', 'Khác', '2026-12-21',
    `Các học phần Rennes tính điểm theo cách của Rennes. Không áp dụng quy định "thi kết thúc học phần dưới 3 điểm thì chia đôi điểm quá trình", cho cả lớp song bằng và lớp ghép. Thầy Bảo đã gửi email cho chị Chi, anh Huy, chị Oanh ngày 21/12/2026.\nSinh viên ngoài chương trình muốn cải thiện điểm: đăng ký lớp tiếng Anh cùng tên của UEH, không đăng ký 7 học phần Rennes (23/12/2026).\n${Z}.`), 'u2'],
  ['docs', 'i_docs_ma_lop_20261221', doc('Mã lớp các học phần Rennes học kỳ cuối 2026', 'Khác', '2026-12-21',
    `9 mã lớp. Lớp ghép FBDPF1: 26C1MON50516401, 26C1ECO50516201, 26C1FIN50504901, 26C1FIN50504401. Lớp K5051.SBRennes: 26C1FIN50520201, 26C1FIN50519901, 26C1FIN50520401, 26C1FIN50520101, 26C1FIN50520001.\n${Z}, 21/12/2026.`), 'u2'],
  ['docs', 'i_docs_thanh_toan_gv_20261210', doc('Điều kiện chuyển tiền giảng cho Rennes', 'Khác', '2026-12-10',
    `UEH chỉ chuyển được tiền giảng khi giảng viên đã ký hợp đồng; quyết toán theo học kỳ. Đến cuối 12/2026: GV Tavera và GV Rondeau đã ký; GV Martin và GV Poutineau chưa ký.\nBảng kê phải ghi rõ học phần, giảng viên, thời gian (thầy Chí, 12/11/2026).\n${Z}.`), 'u3'],
]

/* Áp dụng lên một mảng bản ghi (dữ liệu khởi tạo) */
export function applyUpdates(items) {
  const blank = (v) => v === undefined || v === null || v === ''
  for (const u of UPDATES) {
    for (const r of items) {
      if (!Object.entries(u.match).every(([k, v]) => r[k] === v)) continue
      if (u.half && (r.start < '12:00') !== (u.half === 'am')) continue
      for (const [k, v, old = []] of u.set) if (blank(r[k]) || old.includes(r[k])) r[k] = v
      if (u.note && !(r.note || '').includes(u.note)) r.note = [r.note, u.note].filter(Boolean).join('\n')
    }
  }
  return items
}
