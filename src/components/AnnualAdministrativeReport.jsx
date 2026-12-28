import { useState, useMemo } from 'react'
import * as L from 'lucide-react'
import { fmtDate, todayStr, money } from '../lib/utils.js'
import { tripCalc, MOA, MODULE } from '../modules/schema.js'
import { isGiaLaiProject } from '../modules/ops.js'
import { useStore } from '../data/store.jsx'
import { useToast } from './ui.jsx'

export default function AnnualAdministrativeReport({ project, items, onBackToDashboard }) {
  const { me } = useStore()
  const toast = useToast()
  const [viewMode, setViewMode] = useState('preview') // 'preview' | 'edit'

  // Trích xuất số liệu tự động từ các phân hệ Bàn làm việc
  const by = (id) => items.filter((x) => x.module === id)
  const st = by('students')
  const ses = by('sessions')
  const tk = by('tickets')
  const ex = by('expenses')
  const tr = by('trips')
  const tf = by('transfers')
  const dc = by('docs')
  const lc = by('lecturers')

  const paidCount = st.filter((s) => s.tuitionStatus === 'Đã đóng' || s.tuitionStatus === 'Miễn giảm').length
  const dualCount = st.filter((s) => s.dualDegree === 'Có').length
  const accCount = st.filter((s) => ['Đã cấp', 'Đã kích hoạt'].includes(s.accountStatus)).length
  const tuitionPercent = st.length ? Math.round((paidCount / st.length) * 100) : 0

  const taughtSes = ses.filter((s) => s.status === 'Đã dạy').length
  const courseCount = new Set(ses.map((s) => s.course)).size

  // khoản EUR tính riêng, không cộng lẫn vào VND
  const exVnd = ex.filter((e) => (e.currency || 'VND') === 'VND')
  const totalExpEur = ex.filter((e) => e.currency === 'EUR').reduce((s, r) => s + (+r.amount || 0), 0)
  const totalExpVnd = exVnd.reduce((s, r) => s + (+r.amount || 0), 0)
  const paidExpVnd = exVnd.filter((e) => ['Đã chi', 'Đã quyết toán'].includes(e.status)).reduce((s, r) => s + (+r.amount || 0), 0)

  const exCat = exVnd.reduce((a, r) => {
    const k = r.category || 'Khác'
    a[k] = (a[k] || 0) + (+r.amount || 0)
    return a
  }, {})

  // mỗi loại chi có thật là một dòng, nên tổng các dòng luôn bằng dòng TỔNG CỘNG
  const settled = (rows) => (rows.length ? `${rows.filter((e) => ['Đã chi', 'Đã quyết toán'].includes(e.status)).length}/${rows.length} khoản đã chi hoặc quyết toán` : 'Chưa có khoản chi')
  const expRows = Object.entries(exCat).sort((a, b) => b[1] - a[1]).map(([cat, amount], i) => ({ label: `${i + 1}. ${cat}`, amount, note: settled(exVnd.filter((e) => (e.category || 'Khác') === cat)) }))
  // cả danh sách chưa nhập ô này thì ghi "chưa nhập", không báo là 0
  const known = (k, v) => (st.some((x) => x[k]) ? v : 'chưa nhập')
  const somePaid = st.filter((x) => +x.tuitionPaid > 0).length
  const stDual = known('dualDegree', `${dualCount} sinh viên`)
  const stAcc = known('accountStatus', `${accCount}/${st.length} sinh viên`)
  const stPaid = known('tuitionStatus', `${paidCount}/${st.length} (${tuitionPercent}%) đã hoàn thành`) + (somePaid ? `; ${somePaid}/${st.length} đã có ghi nhận nộp tiền` : '')

  const transfersEur = tf.filter((t) => ['Đã chuyển', 'Rennes đã xác nhận'].includes(t.status)).reduce((x, t) => x + (MODULE.transfers?.computed?.totalEur?.fn(t) || 0), 0)
  const totalDebtEur = tf.reduce((s, r) => s + (+r.debt || 0), 0)

  const isP2 = project?.id === 'p2' || /tuyển sinh|admissions/i.test(project?.name || '')
  const isP3 = isGiaLaiProject(project) || /gia lai|quỹ đầu tư|venture/i.test(project?.name || '')

  // Chỉ điền sẵn thể thức văn bản và SỐ LIỆU TÍNH TỪ WEB. Số văn bản, nhận định, đánh giá, kiến nghị để trống
  // cho người lập báo cáo tự viết – không điền câu mẫu như thể đã xảy ra.
  const getInitialFormData = () => {
    const now = new Date()
    const y = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1
    const count = (id) => by(id).length
    const base = {
      docNumber: '',
      locationDate: `TP. Hồ Chí Minh, ngày ${now.getDate()} tháng ${now.getMonth() + 1} năm ${now.getFullYear()}`,
      academicYear: `Năm học ${y} – ${y + 1}`,
      basis: '', pros: '', cons: '', overallAssessment: '', recommendations: '',
      financeOverview: `Tổng kinh phí đã ghi nhận trên hệ thống: ${money(totalExpVnd) || 0} đồng, trong đó đã chi hoặc đã quyết toán: ${money(paidExpVnd) || 0} đồng.${totalExpEur ? ` Các khoản bằng EUR: € ${totalExpEur.toLocaleString('vi-VN')}.` : ''}`,
      recipientsList: 'Như kính gửi;\nLưu: Văn thư.',
      reporterName: me?.name || '',
      reporterTitle: me?.title || '',
      approverName: 'TS. Tô Công Nguyên Bảo',
      approverTitle: 'Quản lý dự án',
    }
    if (isP2) {
      return {
        ...base,
        senderDept: 'TRƯỜNG KINH DOANH\nKHOA TÀI CHÍNH',
        reportTitle: `BÁO CÁO CÔNG TÁC TUYỂN SINH ${(project?.name || '').toUpperCase()}`,
        recipient: 'Kính gửi: Ban Giám hiệu Đại học Kinh tế TP. Hồ Chí Minh.',
        studentOverview: `Số thí sinh/sinh viên đang có trên hệ thống: ${st.length}; học phí: ${stPaid}.`,
        academicOverview: `Số văn bản đã lưu: ${dc.length}.`,
        logisticsOverview: `Số yêu cầu hỗ trợ đã tiếp nhận: ${tk.length}.`,
      }
    }
    if (isP3) {
      const fin = by('gl_finance').reduce((x, r) => x + (+r.amount || +r.cost || 0), 0)
      return {
        ...base,
        senderDept: 'TRƯỜNG KINH DOANH\nKHOA TÀI CHÍNH',
        reportTitle: `BÁO CÁO TIẾN ĐỘ DỰ ÁN ${(project?.name || '').toUpperCase()}`,
        recipient: 'Kính gửi: Ủy ban Nhân dân tỉnh Gia Lai.',
        studentOverview: `Khảo sát và dữ liệu đầu vào: ${count('gl_surveys')} bộ số liệu; văn bản, hồ sơ: ${count('gl_docs')}.`,
        academicOverview: `Bản thảo đề án và tài liệu soạn thảo: ${count('gl_drafts')}; chuyên gia tham gia: ${count('gl_experts')}.`,
        logisticsOverview: `Buổi làm việc, hội thảo: ${count('gl_meetings')}; đợt công tác: ${count('gl_trips')}.`,
        financeOverview: `Tổng chi phí đã ghi nhận trên hệ thống: ${money(fin) || 0} đồng.`,
      }
    }
    return {
      ...base,
      senderDept: 'TRƯỜNG KINH DOANH\nKHOA TÀI CHÍNH\nBAN ĐIỀU PHỐI CHƯƠNG TRÌNH SONG BẰNG',
      reportTitle: `BÁO CÁO THƯỜNG NIÊN CÔNG TÁC VẬN HÀNH CHƯƠNG TRÌNH ${(project?.name || '').toUpperCase()}`,
      recipient: 'Kính gửi: Ban Giám hiệu Đại học Kinh tế TP. Hồ Chí Minh.',
      studentOverview: `Chương trình có ${st.length} sinh viên trên hệ thống, sinh viên đăng ký song bằng: ${stDual}. Học phí: ${stPaid}. Đã cấp tài khoản Rennes: ${stAcc}.`,
      academicOverview: `Đã xếp ${ses.length} buổi giảng của ${courseCount} học phần, trong đó đã dạy ${taughtSes}/${ses.length} buổi.`,
      logisticsOverview: `Số đoàn công tác đã ghi nhận: ${tr.length}.`,
      financeOverview: `${base.financeOverview} Học phí đã chuyển đối tác: € ${transfersEur.toLocaleString('vi-VN')}; công nợ hiện tại: € ${totalDebtEur.toLocaleString('vi-VN')}.`,
    }
  }
  const BLANK = '………………………………………………'
  const blank = (v) => (String(v || '').trim() ? v : BLANK)

  // Khởi tạo state nội dung báo cáo có thể chỉnh sửa
  const [formData, setFormData] = useState(getInitialFormData)

  const setF = (k, v) => setFormData((prev) => ({ ...prev, [k]: v }))

  // Đặt lại số liệu tự động mới nhất
  const handleRefreshAutoData = () => {
    const fresh = getInitialFormData()
    setFormData((prev) => ({
      ...prev,
      studentOverview: fresh.studentOverview,
      academicOverview: fresh.academicOverview,
      logisticsOverview: fresh.logisticsOverview,
      financeOverview: fresh.financeOverview,
    }))
    toast('Đã cập nhật đồng bộ các số liệu mới nhất từ Bàn làm việc vào nội dung báo cáo!')
  }

  // In / Xuất PDF chuẩn văn bản hành chính A4
  const handlePrintPDF = () => {
    const printWin = window.open('', '_blank', 'width=900,height=1000')
    if (!printWin) {
      alert('Trình duyệt đã chặn cửa sổ in pop-up. Vui lòng cho phép pop-up để in/xuất PDF.')
      return
    }

    const htmlContent = `
      <!DOCTYPE html>
      <html lang="vi">
      <head>
        <meta charset="utf-8">
        <title>Báo cáo Thường niên – ${project?.name || ''}</title>
        <style>
          @page {
            size: A4 portrait;
            margin: 20mm 15mm 20mm 25mm; /* Chuẩn căn lề văn bản NĐ 30/2020 */
          }
          * { box-sizing: border-box; }
          body {
            font-family: "Times New Roman", Times, serif;
            font-size: 13pt;
            line-height: 1.45;
            color: #000;
            background: #fff;
            margin: 0;
            padding: 0;
          }
          .header-tbl { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
          .header-tbl td { vertical-align: top; border: none; padding: 0; }
          .header-left { text-align: center; width: 45%; }
          .header-right { text-align: center; width: 55%; }
          .sub-line { width: 120px; height: 1px; background: #000; margin: 4px auto 0; }
          .title-section { text-align: center; margin: 25px 0 20px; }
          .title-section h1 { font-size: 15pt; font-weight: bold; text-transform: uppercase; margin: 0 0 6px; }
          .title-section h2 { font-size: 13pt; font-weight: bold; font-style: italic; margin: 0; }
          .recipient-box { margin: 15px 0 20px; font-weight: bold; line-height: 1.5; }
          .section-title { font-weight: bold; text-transform: uppercase; margin: 18px 0 6px; font-size: 13pt; }
          .data-tbl { width: 100%; border-collapse: collapse; margin: 12px 0; font-size: 12pt; }
          .data-tbl th, .data-tbl td { border: 1px solid #000; padding: 3px 6px; }
          .data-tbl th { font-weight: bold; text-align: center; vertical-align: middle; }
          .footer-sign { width: 100%; border-collapse: collapse; margin-top: 35px; page-break-inside: avoid; }
          .footer-sign td { vertical-align: top; border: none; padding: 0; }
          @media print {
            body { margin: 0; padding: 0; }
          }
        </style>
      </head>
      <body>
        <table class="header-tbl">
          <tr>
            <td class="header-left">
              <b>ĐẠI HỌC KINH TẾ TP. HỒ CHÍ MINH</b><br />
              ${formData.senderDept.replace(/\n/g, '<br />')}<br />
              <div class="sub-line"></div>
              <div style="margin-top: 6px; font-size: 12pt;">Số: ${formData.docNumber || '……………'}</div>
            </td>
            <td class="header-right">
              <b>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</b><br />
              <b>Độc lập – Tự do – Hạnh phúc</b><br />
              <div class="sub-line" style="width: 160px;"></div>
              <div style="margin-top: 6px; font-style: italic; font-size: 12pt;">${formData.locationDate}</div>
            </td>
          </tr>
        </table>

        <div class="title-section">
          <h1>${formData.reportTitle}</h1>
          <h2>(${formData.academicYear})</h2>
        </div>

        <div class="recipient-box">
          ${formData.recipient.replace(/\n/g, '<br />')}
        </div>

        <div style="font-style: italic; margin-bottom: 16px;">
          ${blank(formData.basis).replace(/\n/g, '<br />')}
        </div>

        <p>Ban Điều phối Chương trình trân trọng báo cáo Ban Giám hiệu Đại học Kinh tế TP. Hồ Chí Minh kết quả triển khai công tác vận hành thường niên với các nội dung chi tiết như sau:</p>

        <div class="section-title">I. TÌNH HÌNH TUYỂN SINH & QUẢN LÝ SINH VIÊN</div>
        <p>${formData.studentOverview.replace(/\n/g, '<br />')}</p>
        <table class="data-tbl">
          <thead>
            <tr>
              <th>Tổng số SV</th>
              <th>Đăng ký song bằng</th>
              <th>Học phí</th>
              <th>Đã cấp tài khoản Rennes LMS</th>
            </tr>
          </thead>
          <tbody>
            <tr style="text-align: center;">
              <td><b>${st.length}</b> sinh viên</td>
              <td><b>${stDual}</b></td>
              <td><b>${stPaid}</b></td>
              <td><b>${stAcc}</b></td>
            </tr>
          </tbody>
        </table>

        <div class="section-title">II. KẾ HOẠCH ĐÀO TẠO & HOẠT ĐỘNG GIẢNG DẠY</div>
        <p>${formData.academicOverview.replace(/\n/g, '<br />')}</p>
        <table class="data-tbl">
          <thead>
            <tr>
              <th>Tổng số buổi giảng</th>
              <th>Học phần chuyên ngành</th>
              <th>Số buổi đã giảng dạy</th>
              <th>Tiến độ học phần</th>
            </tr>
          </thead>
          <tbody>
            <tr style="text-align: center;">
              <td><b>${ses.length}</b> buổi</td>
              <td><b>${courseCount}</b> môn học</td>
              <td><b>${taughtSes}</b> buổi</td>
              <td><b>${ses.length ? Math.round((taughtSes / ses.length) * 100) : 0}%</b> đã dạy</td>
            </tr>
          </tbody>
        </table>

        <div class="section-title">III. CÔNG TÁC HẬU CẦN ĐOÀN CÔNG TÁC GIẢNG VIÊN</div>
        <p>${formData.logisticsOverview.replace(/\n/g, '<br />')}</p>

        <div class="section-title">IV. BÁO CÁO QUẢN LÝ TÀI CHÍNH, CHI TIÊU & QUYẾT TOÁN</div>
        <p>${formData.financeOverview.replace(/\n/g, '<br />')}</p>
        <table class="data-tbl">
          <thead>
            <tr>
              <th>Hạng mục kinh phí</th>
              <th>Giá trị ghi nhận (VNĐ)</th>
              <th>Tình trạng chứng từ</th>
            </tr>
          </thead>
          <tbody>
            ${expRows.map((r) => `<tr>
              <td>${r.label}</td>
              <td style="text-align: right;"><b>${money(r.amount)}</b></td>
              <td>${r.note}</td>
            </tr>`).join('')}
            <tr>
              <td><b>TỔNG CỘNG KINH PHÍ ĐÃ GHI NHẬN (VNĐ)</b></td>
              <td style="text-align: right;"><b>${money(totalExpVnd)}</b></td>
              <td><b>${settled(exVnd)}</b></td>
            </tr>
          </tbody>
        </table>

        <div class="section-title">V. ĐÁNH GIÁ CHUNG & HIỆU QUẢ HOẠT ĐỘNG</div>
        <p><b>1. Thuận lợi:</b><br />${blank(formData.pros).replace(/\n/g, '<br />')}</p>
        <p><b>2. Khó khăn, vướng mắc:</b><br />${blank(formData.cons).replace(/\n/g, '<br />')}</p>
        <p><b>3. Đánh giá tổng thể:</b><br />${blank(formData.overallAssessment).replace(/\n/g, '<br />')}</p>

        <div class="section-title">VI. KIẾN NGHỊ & ĐỀ XUẤT CHO NĂM HỌC TIẾP THEO</div>
        <p>${blank(formData.recommendations).replace(/\n/g, '<br />')}</p>

        <p>Ban Điều phối kính trình Ban Giám hiệu Đại học Kinh tế TP. Hồ Chí Minh xem xét, chỉ đạo và tạo điều kiện để chương trình tiếp tục triển khai thắng lợi các mục tiêu trong giai đoạn tiếp theo./.</p>

        <table class="footer-sign">
          <tr>
            <td style="width: 50%;">
              <b><i>Nơi nhận:</i></b><br />
              ${formData.recipientsList.replace(/\n/g, '<br />')}
            </td>
            <td style="width: 50%; text-align: center;">
              <b>TM. BAN ĐIỀU PHỐI CHƯƠNG TRÌNH</b><br />
              <b>TRƯỞNG BAN / LÃNH ĐẠO ĐƠN VỊ</b><br />
              <br /><br /><br /><br />
              <b>${formData.approverName}</b><br />
              <span style="font-size: 11pt; font-style: italic;">(Ký, ghi rõ họ tên và đóng dấu)</span>
            </td>
          </tr>
        </table>
      </body>
      </html>
    `
    printWin.document.write(htmlContent)
    printWin.document.close()
    printWin.onload = function () {
      printWin.print()
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Top Navigation & Action Bar */}
      <div className="card card-pad row between wrap" style={{ gap: 10, alignItems: 'center' }}>
        <div className="row wrap" style={{ gap: 8, alignItems: 'center' }}>
          <div className="seg">
            <button
              type="button"
              className={viewMode === 'preview' ? 'on' : ''}
              onClick={() => setViewMode('preview')}
            >
              <L.FileCheck2 size={14} style={{ marginRight: 6 }} />
              Xem trước Thể thức Văn bản In (A4)
            </button>
            <button
              type="button"
              className={viewMode === 'edit' ? 'on' : ''}
              onClick={() => setViewMode('edit')}
            >
              <L.Edit3 size={14} style={{ marginRight: 6 }} />
              Chỉnh sửa Nội dung Báo cáo
            </button>
          </div>

          <button
            type="button"
            className="btn sm ghost"
            onClick={onBackToDashboard}
            title="Xem bảng thống kê số liệu dạng thẻ dashboard"
          >
            <L.LayoutGrid size={14} />
            Bảng số liệu tổng hợp (Dashboard)
          </button>
        </div>

        <div className="row wrap" style={{ gap: 8, alignItems: 'center' }}>
          <button
            type="button"
            className="btn sm"
            style={{ background: '#f0fdf4', borderColor: '#86efac', color: '#166534' }}
            onClick={handleRefreshAutoData}
            title="Lấy lại số liệu tự động mới nhất từ các phân hệ Bàn làm việc"
          >
            <L.RotateCw size={14} />
            Đồng bộ số liệu từ Bàn làm việc
          </button>

          <button
            type="button"
            className="btn sm primary"
            style={{ background: 'var(--teal-700)', borderColor: 'var(--teal-700)' }}
            onClick={handlePrintPDF}
          >
            <L.Printer size={15} />
            In / Xuất Văn bản PDF
          </button>
        </div>
      </div>

      {/* VIEW 1: CHẾ ĐỘ XEM TRƯỚC VĂN BẢN HÀNH CHÍNH (PREVIEW A4) */}
      {viewMode === 'preview' && (
        <div
          style={{
            background: '#525659',
            padding: '30px 16px',
            borderRadius: 12,
            display: 'flex',
            justifyContent: 'center',
            overflowX: 'auto',
          }}
        >
          <div
            style={{
              width: '210mm',
              minHeight: '297mm',
              background: '#ffffff',
              boxShadow: '0 8px 24px rgba(0,0,0,0.3)',
              padding: '20mm 15mm 20mm 25mm',
              fontFamily: '"Times New Roman", Times, serif',
              fontSize: '13pt',
              lineHeight: 1.45,
              color: '#111827',
            }}
          >
            {/* Header Quốc hiệu / Tiêu ngữ */}
            <div style={{ display: 'grid', gridTemplateColumns: '45% 55%', marginBottom: 20 }}>
              <div style={{ textAlign: 'center' }}>
                <b style={{ fontSize: '12pt', display: 'block' }}>ĐẠI HỌC KINH TẾ TP. HỒ CHÍ MINH</b>
                <div style={{ whiteSpace: 'pre-line', fontSize: '11.5pt', fontWeight: 600 }}>
                  {formData.senderDept}
                </div>
                <div style={{ width: 110, height: 1, background: '#000', margin: '4px auto 6px' }} />
                <div style={{ fontSize: '11.5pt' }}>Số: {formData.docNumber || '……………'}</div>
              </div>

              <div style={{ textAlign: 'center' }}>
                <b style={{ fontSize: '12pt', display: 'block' }}>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</b>
                <b style={{ fontSize: '12pt', display: 'block' }}>Độc lập – Tự do – Hạnh phúc</b>
                <div style={{ width: 140, height: 1, background: '#000', margin: '4px auto 6px' }} />
                <div style={{ fontStyle: 'italic', fontSize: '11.5pt' }}>{formData.locationDate}</div>
              </div>
            </div>

            {/* Tiêu đề Báo cáo */}
            <div style={{ textAlign: 'center', margin: '24px 0 18px' }}>
              <h1 style={{ fontSize: '15pt', fontWeight: 'bold', margin: '0 0 6px', textTransform: 'uppercase' }}>
                {formData.reportTitle}
              </h1>
              <h2 style={{ fontSize: '13pt', fontWeight: 'bold', fontStyle: 'italic', margin: 0 }}>
                ({formData.academicYear})
              </h2>
            </div>

            {/* Kính gửi */}
            <div style={{ fontWeight: 'bold', margin: '16px 0', whiteSpace: 'pre-line' }}>
              {formData.recipient}
            </div>

            {/* Căn cứ */}
            <div style={{ fontStyle: 'italic', margin: '0 0 16px', whiteSpace: 'pre-line', fontSize: '12pt' }}>
              {blank(formData.basis)}
            </div>

            <p style={{ textIndent: 28, margin: '0 0 14px' }}>
              Ban Điều phối Chương trình trân trọng báo cáo Ban Giám hiệu Đại học Kinh tế TP. Hồ Chí Minh kết quả triển khai công tác vận hành thường niên với các nội dung chi tiết như sau:
            </p>

            {/* Phần I: Tuyển sinh & Sinh viên */}
            <div style={{ fontWeight: 'bold', textTransform: 'uppercase', margin: '18px 0 6px', fontSize: '13pt' }}>
              I. TÌNH HÌNH TUYỂN SINH & QUẢN LÝ SINH VIÊN
            </div>
            <p style={{ textIndent: 28, margin: '0 0 10px', whiteSpace: 'pre-line' }}>
              {formData.studentOverview}
            </p>
            <table style={{ width: '100%', borderCollapse: 'collapse', margin: '10px 0 16px', fontSize: '11.5pt' }}>
              <thead>
                <tr>
                  <th style={{ border: '1px solid #000', padding: '3px 6px' }}>Tổng số SV</th>
                  <th style={{ border: '1px solid #000', padding: '3px 6px' }}>Đăng ký song bằng</th>
                  <th style={{ border: '1px solid #000', padding: '3px 6px' }}>Học phí</th>
                  <th style={{ border: '1px solid #000', padding: '3px 6px' }}>Đã cấp tài khoản Rennes LMS</th>
                </tr>
              </thead>
              <tbody>
                <tr style={{ textAlign: 'center' }}>
                  <td style={{ border: '1px solid #000', padding: '3px 6px' }}><b>{st.length}</b> sinh viên</td>
                  <td style={{ border: '1px solid #000', padding: '3px 6px' }}><b>{stDual}</b></td>
                  <td style={{ border: '1px solid #000', padding: '3px 6px' }}><b>{stPaid}</b></td>
                  <td style={{ border: '1px solid #000', padding: '3px 6px' }}><b>{stAcc}</b></td>
                </tr>
              </tbody>
            </table>

            {/* Phần II: Đào tạo & Giảng dạy */}
            <div style={{ fontWeight: 'bold', textTransform: 'uppercase', margin: '18px 0 6px', fontSize: '13pt' }}>
              II. KẾ HOẠCH ĐÀO TẠO & HOẠT ĐỘNG GIẢNG DẠY
            </div>
            <p style={{ textIndent: 28, margin: '0 0 10px', whiteSpace: 'pre-line' }}>
              {formData.academicOverview}
            </p>
            <table style={{ width: '100%', borderCollapse: 'collapse', margin: '10px 0 16px', fontSize: '11.5pt' }}>
              <thead>
                <tr>
                  <th style={{ border: '1px solid #000', padding: '3px 6px' }}>Tổng số buổi giảng</th>
                  <th style={{ border: '1px solid #000', padding: '3px 6px' }}>Học phần chuyên ngành</th>
                  <th style={{ border: '1px solid #000', padding: '3px 6px' }}>Số buổi đã hoàn thành</th>
                  <th style={{ border: '1px solid #000', padding: '3px 6px' }}>Tỷ lệ tiến độ</th>
                </tr>
              </thead>
              <tbody>
                <tr style={{ textAlign: 'center' }}>
                  <td style={{ border: '1px solid #000', padding: '3px 6px' }}><b>{ses.length}</b> buổi</td>
                  <td style={{ border: '1px solid #000', padding: '3px 6px' }}><b>{courseCount}</b> môn học</td>
                  <td style={{ border: '1px solid #000', padding: '3px 6px' }}><b>{taughtSes}</b> buổi</td>
                  <td style={{ border: '1px solid #000', padding: '3px 6px' }}><b>{ses.length ? Math.round((taughtSes / ses.length) * 100) : 0}%</b> hoàn tất</td>
                </tr>
              </tbody>
            </table>

            {/* Phần III: Hậu cần đoàn công tác */}
            <div style={{ fontWeight: 'bold', textTransform: 'uppercase', margin: '18px 0 6px', fontSize: '13pt' }}>
              III. CÔNG TÁC HẬU CẦN ĐOÀN CÔNG TÁC GIẢNG VIÊN
            </div>
            <p style={{ textIndent: 28, margin: '0 0 14px', whiteSpace: 'pre-line' }}>
              {formData.logisticsOverview}
            </p>

            {/* Phần IV: Tài chính & Chi tiêu */}
            <div style={{ fontWeight: 'bold', textTransform: 'uppercase', margin: '18px 0 6px', fontSize: '13pt' }}>
              IV. BÁO CÁO QUẢN LÝ TÀI CHÍNH, CHI TIÊU & QUYẾT TOÁN
            </div>
            <p style={{ textIndent: 28, margin: '0 0 10px', whiteSpace: 'pre-line' }}>
              {formData.financeOverview}
            </p>
            <table style={{ width: '100%', borderCollapse: 'collapse', margin: '10px 0 16px', fontSize: '11.5pt' }}>
              <thead>
                <tr>
                  <th style={{ border: '1px solid #000', padding: '3px 6px' }}>Hạng mục kinh phí</th>
                  <th style={{ border: '1px solid #000', padding: '3px 6px', textAlign: 'right' }}>Giá trị ghi nhận (VNĐ)</th>
                  <th style={{ border: '1px solid #000', padding: '3px 6px' }}>Ghi chú tình trạng chứng từ</th>
                </tr>
              </thead>
              <tbody>
                {expRows.map((r) => (
                  <tr key={r.label}>
                    <td style={{ border: '1px solid #000', padding: '3px 6px' }}>{r.label}</td>
                    <td style={{ border: '1px solid #000', padding: '3px 6px', textAlign: 'right' }}><b>{money(r.amount)}</b></td>
                    <td style={{ border: '1px solid #000', padding: '3px 6px' }}>{r.note}</td>
                  </tr>
                ))}
                <tr>
                  <td style={{ border: '1px solid #000', padding: '3px 6px' }}><b>TỔNG CỘNG KINH PHÍ ĐÃ GHI NHẬN (VNĐ)</b></td>
                  <td style={{ border: '1px solid #000', padding: '3px 6px', textAlign: 'right' }}><b>{money(totalExpVnd)}</b></td>
                  <td style={{ border: '1px solid #000', padding: '3px 6px' }}><b>{settled(exVnd)}</b></td>
                </tr>
              </tbody>
            </table>

            {/* Phần V: Đánh giá chung */}
            <div style={{ fontWeight: 'bold', textTransform: 'uppercase', margin: '18px 0 6px', fontSize: '13pt' }}>
              V. ĐÁNH GIÁ HIỆU QUẢ HOẠT ĐỘNG
            </div>
            <div style={{ margin: '0 0 8px' }}>
              <b>1. Thuận lợi:</b>
              <div style={{ whiteSpace: 'pre-line', textIndent: 28 }}>{blank(formData.pros)}</div>
            </div>
            <div style={{ margin: '0 0 8px' }}>
              <b>2. Khó khăn, vướng mắc:</b>
              <div style={{ whiteSpace: 'pre-line', textIndent: 28 }}>{blank(formData.cons)}</div>
            </div>
            <div style={{ margin: '0 0 14px' }}>
              <b>3. Đánh giá tổng kết:</b>
              <div style={{ whiteSpace: 'pre-line', textIndent: 28 }}>{blank(formData.overallAssessment)}</div>
            </div>

            {/* Phần VI: Kiến nghị & Đề xuất */}
            <div style={{ fontWeight: 'bold', textTransform: 'uppercase', margin: '18px 0 6px', fontSize: '13pt' }}>
              VI. KIẾN NGHỊ & ĐỀ XUẤT CHO NĂM HỌC TIẾP THEO
            </div>
            <div style={{ whiteSpace: 'pre-line', textIndent: 28, margin: '0 0 16px' }}>
              {blank(formData.recommendations)}
            </div>

            <p style={{ textIndent: 28, margin: '0 0 30px' }}>
              Ban Điều phối kính trình Ban Giám hiệu Đại học Kinh tế TP. Hồ Chí Minh xem xét, chỉ đạo và tạo điều kiện để chương trình tiếp tục triển khai thắng lợi các mục tiêu trong giai đoạn tiếp theo./.
            </p>

            {/* Khối chữ ký hai bên */}
            <div style={{ display: 'grid', gridTemplateColumns: '50% 50%', marginTop: 20 }}>
              <div>
                <b><i>Nơi nhận:</i></b>
                <div style={{ whiteSpace: 'pre-line', fontSize: '11pt', marginTop: 4 }}>
                  {formData.recipientsList}
                </div>
              </div>

              <div style={{ textAlign: 'center' }}>
                <b>TM. BAN ĐIỀU PHỐI CHƯƠNG TRÌNH</b><br />
                <b>TRƯỞNG BAN / LÃNH ĐẠO ĐƠN VỊ</b><br />
                <div style={{ height: 60 }} />
                <b>{formData.approverName}</b><br />
                <span style={{ fontSize: '10.5pt', fontStyle: 'italic' }}>(Ký, ghi rõ họ tên và đóng dấu)</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: CHẾ ĐỘ CHỈNH SỬA NỘI DUNG (EDIT FORM) */}
      {viewMode === 'edit' && (
        <div className="card card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="row between" style={{ alignItems: 'center', borderBottom: '1px solid #f1f5f9', paddingBottom: 10 }}>
            <div>
              <b style={{ fontSize: 15 }}>Chỉnh sửa thông tin & Số liệu Báo cáo Thường niên</b>
              <div className="small muted">Mọi thay đổi sẽ được phản ánh trực tiếp vào văn bản mẫu in A4</div>
            </div>
            <button className="btn sm primary" onClick={() => setViewMode('preview')}>
              <L.Eye size={14} />
              Xem bản in A4
            </button>
          </div>

          {/* Form Fields: Thể thức đầu văn bản */}
          <div className="grid2">
            <div className="field">
              <label>Đơn vị gửi báo cáo</label>
              <textarea
                className="textarea"
                rows={2}
                value={formData.senderDept}
                onChange={(e) => setF('senderDept', e.target.value)}
              />
            </div>
            <div className="field">
              <label>Số hiệu văn bản & Ngày tháng</label>
              <input
                className="input"
                style={{ marginBottom: 6 }}
                value={formData.docNumber}
                onChange={(e) => setF('docNumber', e.target.value)}
                placeholder="Số: .../BC-KTC-ĐH"
              />
              <input
                className="input"
                value={formData.locationDate}
                onChange={(e) => setF('locationDate', e.target.value)}
              />
            </div>
          </div>

          <div className="grid2">
            <div className="field">
              <label>Tiêu đề báo cáo</label>
              <input
                className="input"
                style={{ fontWeight: 600 }}
                value={formData.reportTitle}
                onChange={(e) => setF('reportTitle', e.target.value)}
              />
            </div>
            <div className="field">
              <label>Niên độ / Năm học</label>
              <input
                className="input"
                value={formData.academicYear}
                onChange={(e) => setF('academicYear', e.target.value)}
              />
            </div>
          </div>

          <div className="field">
            <label>Nơi nhận (Kính gửi: gửi cho ai?)</label>
            <textarea
              className="textarea"
              rows={2}
              value={formData.recipient}
              onChange={(e) => setF('recipient', e.target.value)}
              placeholder="VD: Ban Giám hiệu UEH; Ban Đào tạo; Ban Tài chính - Kế toán..."
            />
          </div>

          <div className="field">
            <label>Căn cứ pháp lý & Văn bản liên quan</label>
            <textarea
              className="textarea"
              rows={2}
              value={formData.basis}
              onChange={(e) => setF('basis', e.target.value)}
            />
          </div>

          {/* Phần I & II */}
          <div className="field">
            <label>I. Tình hình Tuyển sinh & Quản lý Sinh viên (Nội dung & Số liệu)</label>
            <textarea
              className="textarea"
              rows={3}
              value={formData.studentOverview}
              onChange={(e) => setF('studentOverview', e.target.value)}
            />
          </div>

          <div className="field">
            <label>II. Kế hoạch Đào tạo & Hoạt động Giảng dạy</label>
            <textarea
              className="textarea"
              rows={3}
              value={formData.academicOverview}
              onChange={(e) => setF('academicOverview', e.target.value)}
            />
          </div>

          {/* Phần III & IV */}
          <div className="field">
            <label>III. Công tác Hậu cần Đoàn Công tác Giảng viên (Vé máy bay, khách sạn, đón tiễn)</label>
            <textarea
              className="textarea"
              rows={3}
              value={formData.logisticsOverview}
              onChange={(e) => setF('logisticsOverview', e.target.value)}
            />
          </div>

          <div className="field">
            <label>IV. Báo cáo Chi tiêu & Quyết toán Kinh phí (Chi bao nhiêu, chuyển tiền đối tác)</label>
            <textarea
              className="textarea"
              rows={3}
              value={formData.financeOverview}
              onChange={(e) => setF('financeOverview', e.target.value)}
            />
          </div>

          {/* Phần V: Đánh giá hiệu quả hoạt động */}
          <div className="field">
            <label>V.1. Thuận lợi trong quá trình triển khai</label>
            <textarea
              className="textarea"
              rows={2}
              value={formData.pros}
              onChange={(e) => setF('pros', e.target.value)}
            />
          </div>

          <div className="field">
            <label>V.2. Khó khăn, vướng mắc phát sinh</label>
            <textarea
              className="textarea"
              rows={2}
              value={formData.cons}
              onChange={(e) => setF('cons', e.target.value)}
            />
          </div>

          <div className="field">
            <label>V.3. Đánh giá chung về hiệu quả hoạt động</label>
            <textarea
              className="textarea"
              rows={2}
              value={formData.overallAssessment}
              onChange={(e) => setF('overallAssessment', e.target.value)}
            />
          </div>

          {/* Phần VI: Kiến nghị & Ký tên */}
          <div className="field">
            <label>VI. Kiến nghị & Đề xuất với Ban Giám hiệu UEH</label>
            <textarea
              className="textarea"
              rows={3}
              value={formData.recommendations}
              onChange={(e) => setF('recommendations', e.target.value)}
            />
          </div>

          <div className="grid2">
            <div className="field">
              <label>Họ tên Lãnh đạo phê duyệt báo cáo</label>
              <input
                className="input"
                value={formData.approverName}
                onChange={(e) => setF('approverName', e.target.value)}
              />
            </div>
            <div className="field">
              <label>Chức danh Lãnh đạo</label>
              <input
                className="input"
                value={formData.approverTitle}
                onChange={(e) => setF('approverTitle', e.target.value)}
              />
            </div>
          </div>

          <div className="row end" style={{ gap: 8, marginTop: 10 }}>
            <button className="btn primary" onClick={() => setViewMode('preview')}>
              <L.Check size={15} />
              Hoàn tất chỉnh sửa & Xem bản in
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
