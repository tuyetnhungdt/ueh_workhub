import { DEFAULT_CATEGORIES, DEFAULT_TAGS } from '../lib/utils.js'
import { RENNES_STREAMS, CURRENT_TASKS, LEGACY_CHECKLIST, COHORTS, TEACHING_GROUPS } from './rennes.js'
import { buildItems } from '../modules/seedItems.js'
import { ROLES, USER_STATUS, getDefaultRolePermissions } from './rbac.js'

// Dữ liệu khởi tạo: CHỈ dữ liệu thật (gói bàn giao UEH–Rennes v1.0 + hồ sơ trong thư mục Rennes). Không có dữ liệu mẫu.
export const SEED_USERS = [
  { id: 'u1', name: 'TS. Tô Công Nguyên Bảo', email: 'baotcn@ueh.edu.vn', role: ROLES.SUPER_ADMIN, status: USER_STATUS.ACTIVE, title: 'Quản lý dự án', color: '#03616a' },
  { id: 'u2', name: 'ThS. Nguyễn Văn Thiện Tâm', email: 'tamnvt@ueh.edu.vn', role: ROLES.ACADEMIC_ADMIN, status: USER_STATUS.ACTIVE, title: 'Nhân sự chính', color: '#d4712f' },
  { id: 'u3', name: 'ThS. Hoàng Thị Phương Anh', email: 'anhhtp@ueh.edu.vn', role: ROLES.PROGRAM_OFFICER, status: USER_STATUS.ACTIVE, title: 'Nhân sự chính', color: '#2563eb' },
  { id: 'u4', name: 'Đào Thị Tuyết Nhung', email: 'tuyetnhungdt@ueh.edu.vn', role: ROLES.ASSISTANT, status: USER_STATUS.ACTIVE, title: 'Trợ lý', color: '#0891b2' },
]

export const SEED_V = 53 // 53: thêm 67 sinh viên (44 K50–K51 đã nộp học phí đợt 1 + 23 K52) và file danh sách thu học phí đợt 1; 52: ghi bên chi / người nhận cho khoản chi; 51: thêm 8 đầu việc dự kiến 01–02/2027 từ ghi chú tay Rennes, tên công việc sạch (bỏ 'nhắc ai đó'/deadline khỏi tiêu đề); 50: đề thi giữa kỳ Phái sinh (Martin) + cuối kỳ Chuỗi thời gian (Tavera) từ thư mục cập nhật 10/12; bỏ file syllabus sai của Martin (thực ra là đề thi); 49: khoản chi từ Thu – Chi Đề án vào đúng đoàn và nhóm chi; 48: đặt tên giấy tờ theo Tên GV_Tên giấy tờ_Đợt; 47: tách diễn giải số tiền khỏi tên khoản chi; 46: syllabus GV, văn bản CTĐT K50–K52; 45: bỏ toàn bộ dữ liệu mẫu, chỉ còn dữ liệu thật

export function buildSeed() {
  const projects = [
    {
      id: 'p1',
      name: 'Song bằng UEH – Rennes',
      code: 'UEHR-2026',
      description: 'Cử nhân song bằng UEH – Université de Rennes. Điều phối 10 hạng mục vận hành: hành chính, học vụ, khảo thí, giảng viên, hậu cần, tài chính, công tác sinh viên và dữ liệu.',
      color: '#ea580c',
      startDate: '2026-07-01', // năm học 2026–2027 (UEH-RENNES teaching plan 2026-2027)
      endDate: '2027-08-31',
      createdBy: 'u1',
      createdAt: '2026-11-14T00:00:00.000Z',
      cohorts: COHORTS,
      teachingGroups: TEACHING_GROUPS,
      members: [
        { userId: 'u1', role: 'manager' },
        { userId: 'u2', role: 'academic_admin' },
        { userId: 'u3', role: 'program_officer' },
        { userId: 'u4', role: 'assistant' },
      ],
      rolePermissions: getDefaultRolePermissions({ id: 'p1' }),
      categories: DEFAULT_CATEGORIES.map((c) => ({
        ...c,
        ownerId: {
          c01: 'u2',
          c02: 'u2',
          c03: 'u2',
          c04: 'u2',
          c05: 'u2',
          c06: 'u3',
          c07: 'u3',
          c08: 'u3',
          c09: 'u3',
          c10: 'u3',
        }[c.id] || 'u2',
      })),
      assistantAssignments: {
        c01: 'u4',
        c02: 'u4',
        c03: 'u4',
        c04: 'u4',
        c05: 'u4',
        c06: 'u4',
        c07: 'u4',
        c08: 'u4',
        c09: 'u4',
        c10: 'u4',
      },
      tags: DEFAULT_TAGS.map((t) => ({ ...t })),
      joinCode: 'RNS6-K7QA',
    },
    {
      id: 'p2',
      name: 'Tuyển sinh K53 – Song bằng',
      code: 'TS53-2026',
      description: 'Chiến dịch tuyển sinh khóa K53 chương trình cử nhân song bằng: truyền thông, tư vấn, hồ sơ và nhập học.',
      color: '#ea580c',
      startDate: null,
      endDate: null,
      createdBy: 'u1',
      createdAt: '2026-11-14T00:00:00.000Z',
      members: [
        { userId: 'u1', role: 'manager' },
      ],
      rolePermissions: getDefaultRolePermissions({ id: 'p2' }),
      categories: [
        { id: 'k1', no: '01', name: 'Truyền thông tuyển sinh', icon: 'Megaphone' },
        { id: 'k2', no: '02', name: 'Tư vấn & sự kiện', icon: 'MessagesSquare' },
        { id: 'k3', no: '03', name: 'Hồ sơ & nhập học', icon: 'FileText' },
      ],
      joinCode: 'K53T-2M9X',
      tags: [{ id: 'tg1', name: 'MKT', color: '#16a34a' }, { id: 'tg2', name: 'Sự kiện', color: '#d4712f' }, { id: 'tg3', name: 'Thiết kế', color: '#ca8a04' }],
    },
    {
      id: 'p3',
      name: 'Đầu tư mạo hiểm Gia Lai',
      code: 'QDTMH-GL1',
      partner: 'UBND Tỉnh Gia Lai – Sở Khoa học & Công nghệ – UEH',
      objective: 'Hoàn thiện hồ sơ Đề án, Tờ trình và dự thảo Nghị quyết thành lập Quỹ.',
      description: 'Dự án Tư vấn: Xây dựng Đề án Thành lập Quỹ Đầu tư Mạo hiểm tỉnh Gia Lai. Đơn vị phối hợp: UBND Tỉnh Gia Lai – Sở Khoa học & Công nghệ – UEH. Mục tiêu: Hoàn thiện hồ sơ Đề án, Tờ trình và dự thảo Nghị quyết thành lập Quỹ.',
      color: '#ea580c',
      startDate: null,
      endDate: null,
      createdBy: 'u1',
      createdAt: '2026-11-14T00:00:00.000Z',
      members: [
        { userId: 'u1', role: 'manager' },
        { userId: 'u2', role: 'academic_admin' },
        { userId: 'u3', role: 'program_officer' },
      ],
      rolePermissions: getDefaultRolePermissions({ id: 'p3' }),
      categories: [
        { id: 'gl01', no: '01', name: 'Văn bản & Thư viện Pháp lý', icon: 'FileText', ownerId: 'u1' },
        { id: 'gl02', no: '02', name: 'Khảo sát & Dữ liệu Đầu vào', icon: 'Database', ownerId: null },
        { id: 'gl03', no: '03', name: 'Soạn thảo & Biên tập Đề án', icon: 'BookOpenCheck', ownerId: 'u2' },
        { id: 'gl04', no: '04', name: 'Lịch làm việc & Đoàn công tác', icon: 'CalendarClock', ownerId: 'u1' },
        { id: 'gl05', no: '05', name: 'Nhóm Chuyên gia & Phân công Biên soạn', icon: 'UsersRound', ownerId: 'u1' },
        { id: 'gl06', no: '06', name: 'Chi phí & Quyết toán Hợp đồng Tư vấn', icon: 'Calculator', ownerId: 'u3' },
      ],
      joinCode: 'GLVF-2026',
      tags: [
        { id: 'glt1', name: 'Pháp lý', color: '#0284c7' },
        { id: 'glt2', name: 'Vốn mồi', color: '#d97706' },
        { id: 'glt3', name: 'Hậu cần Pleiku', color: '#059669' },
        { id: 'glt4', name: 'PII Gia Lai', color: '#7c3aed' },
      ],
      modulesConfig: [
        { moduleKey: 'gl_docs', isEnabled: true, customTitle: 'Văn bản & Thư viện Pháp lý', customDesc: 'Công văn đi/đến (Sở KH&CN, Sở Tài chính), Tờ trình UBND tỉnh, Thư viện pháp lý (Luật, Nghị định 365/366, Nghị quyết HĐND) và tài liệu tham khảo.', customIcon: 'FileText', sortOrder: 1 },
        { moduleKey: 'gl_surveys', isEnabled: true, customTitle: 'Khảo sát & Dữ liệu Đầu vào', customDesc: 'Báo cáo số liệu các sở ngành gửi lại Sở KH&CN, chỉ số PII, báo cáo KTXH Gia Lai, số liệu DN & HTX.', customIcon: 'Database', sortOrder: 2 },
        { moduleKey: 'gl_drafts', isEnabled: true, customTitle: 'Soạn thảo & Biên tập Đề án', customDesc: 'Phiên bản đề cương, Dự thảo Đề án v1.0, v6.3, Bản tóm tắt rút gọn, Bản chuẩn format UEH và link Google Docs trực tuyến.', customIcon: 'BookOpenCheck', sortOrder: 3 },
        { moduleKey: 'gl_meetings', isEnabled: true, customTitle: 'Lịch làm việc & Đoàn công tác', customDesc: 'Lịch làm việc trực tiếp tại Tỉnh, Hội thảo tham vấn chuyên gia và Hậu cần công tác Pleiku (vé máy bay, khách sạn, xe đưa đón).', customIcon: 'CalendarClock', sortOrder: 4 },
        { moduleKey: 'gl_experts', isEnabled: true, customTitle: 'Nhóm Chuyên gia & Phân công Biên soạn', customDesc: 'Danh sách chuyên gia tư vấn UEH, phân công phụ trách phần đề án: Cơ sở pháp lý, Mô hình vận hành quỹ, Cơ chế thoái vốn...', customIcon: 'UsersRound', sortOrder: 5 },
        { moduleKey: 'gl_finance', isEnabled: true, customTitle: 'Chi phí & Quyết toán Hợp đồng Tư vấn', customDesc: 'Tạm ứng, thù lao viết chuyên đề, công tác phí khảo sát, hồ sơ thanh quyết toán với Sở KH&CN.', customIcon: 'Calculator', sortOrder: 6 },
      ],
    },
  ]

  const tasks = []
  const T0 = '2026-11-14T00:00:00.000Z' // ngày xuất gói bàn giao UEH–Rennes v1.0
  const REAL_RUNS = {
    'Tờ trình học phí K52': '2027-02-05',
    'Nộp danh sách & chuyển lệ phí cho Rennes – gộp K50 + K51 (đầu năm 3)': '2027-09-01',
    // Dự kiến các đầu việc tháng 01–02/2027 (ghi tay, cập nhật 11/12/2026)
    'Thư ngỏ cho K52 trong Khoa Tài chính': '2027-01-12',
    'Thu học phí đợt 2 – K50, K51': '2027-01-16',
    'Thu học phí đợt 1 – K52': '2027-01-20',
    'Cập nhật lịch giảng của Rennes cho K52': '2027-01-20',
    'Chuyển tiền học phí K50, K51 cho Rennes (900€/SV)': '2027-02-06',
    'Gửi danh sách SV được Rennes công nhận chuyển tiếp năm 3': '2027-02-10',
    'Công nhận bảng điểm và chuyển đổi điểm học kỳ 1': '2027-02-15',
    'Xây dựng quy trình vận hành và lưu trữ hồ sơ, dữ liệu chương trình': '2027-02-20',
  }
  const REAL_RUN_NOTES = {
    'Tờ trình học phí K52': [
      'Nhắc Quản lý TS. Tô Công Nguyên Bảo làm tờ trình học phí K52, hoàn thành trước Tết.',
      '',
      'Kết quả chính:',
      '• Mức tăng thêm so với chương trình TATP: 86 triệu (tính tương tự K51, có điều chỉnh chi phí vé máy bay tối đa, dự phòng, phụ cấp quản lý) – do đơn giá TATP thấp hơn phương án tính theo tín chỉ trước đó. Giữ nguyên tổng học phí toàn khóa như đã công bố khi tuyển sinh.',
      '• Tổng học phí toàn khóa: 306 triệu (tương đồng phương án cũ 305 triệu: 1,5 triệu/tín chỉ tiếng Việt & 2,55 triệu/tín chỉ tiếng Anh).',
      '• Phương án thu: học phí theo tín chỉ TATP + phần tăng thêm 86 triệu, chia 2 đợt như K50, K51 (đợt 1: 56 triệu sau khi đăng ký chính thức; đợt 2: 30 triệu đầu HK6).',
      '',
      'Căn cứ: Thư ngỏ đăng ký song bằng K52 (Văn bản & hồ sơ).',
    ].join('\n'),
    'Nộp danh sách & chuyển lệ phí cho Rennes – gộp K50 + K51 (đầu năm 3)': [
      'Theo thỏa thuận, đầu năm 3 nộp danh sách SV và chuyển lệ phí cho Rennes (chi phí cố định theo mỗi SV).',
      '',
      '• K50 đang HK5 (đầu năm 3), K51 đang HK3 (đầu năm 2); mỗi khóa cách nhau 1 năm.',
      '• Hai khóa gom tổ chức chung song bằng → mọi thủ tục đăng ký và chuyển tiền làm 1 lần.',
      '• Thời điểm: cuối năm 3 của K50 và đầu năm 3 của K51 – vẫn đúng thỏa thuận.',
      '• Điều kiện trước: thu xong học phí đợt 2 của K50, K51 rồi mới gửi danh sách và chuyển tiền cho Rennes.',
    ].join('\n'),
  }
  const NOTE_SRC = 'Theo ghi chú kế hoạch tay "Rennes 01–02/2027" (ảnh chụp, cập nhật 11/12/2026) – ngày cụ thể là ước lượng trong tháng, cần chốt lại khi có lịch chính thức.'
  Object.assign(REAL_RUN_NOTES, {
    'Thư ngỏ cho K52 trong Khoa Tài chính': NOTE_SRC,
    'Thu học phí đợt 2 – K50, K51': NOTE_SRC,
    'Thu học phí đợt 1 – K52': NOTE_SRC,
    'Cập nhật lịch giảng của Rennes cho K52': NOTE_SRC,
    'Chuyển tiền học phí K50, K51 cho Rennes (900€/SV)': `${NOTE_SRC}\n\nMức 900 €/SV theo MOA (175 € lệ phí + 725 € quản lý văn bằng).`,
    'Gửi danh sách SV được Rennes công nhận chuyển tiếp năm 3': NOTE_SRC,
    'Công nhận bảng điểm và chuyển đổi điểm học kỳ 1': NOTE_SRC,
    'Xây dựng quy trình vận hành và lưu trữ hồ sơ, dữ liệu chương trình': NOTE_SRC,
  })
  // ---- p1: 40 đầu việc thường xuyên (khung quy trình + SOP). Không tạo "đợt" mẫu. ----
  let n = 0
  for (const [cat, list] of Object.entries(RENNES_STREAMS)) {
    list.forEach(([title, cadence, owner, tag, sop, runs = []]) => {
      n++
      const sid = 's' + String(n).padStart(2, '0')
      tasks.push({
        id: sid, projectId: 'p1', categoryId: cat, title, isStream: true, cadence, ownerId: null, sop,
        description: '', assigneeIds: [], createdBy: 'u1', priority: 'medium', status: 'doing',
        startDate: null, dueDate: null, checklist: [], tagIds: tag ? [tag] : [], parentId: null,
        createdAt: T0, updatedAt: T0, completedAt: null,
      })
      // Chỉ giữ các đợt có thật (do người dùng giao), bỏ các đợt mẫu
      runs.filter(([rt]) => REAL_RUNS[rt]).forEach(([rt, who, status, , priority, doneSteps], j) => {
        const rid = sid + 'r' + (j + 1)
        tasks.push({
          id: rid, projectId: 'p1', categoryId: cat, title: rt, parentId: sid, description: REAL_RUN_NOTES[rt] || '', assigneeIds: [who], createdBy: 'u1',
          priority, status, startDate: null, dueDate: REAL_RUNS[rt],
          checklist: sop.map((text, k) => ({ id: rid + 'c' + k, text, done: k < doneSteps })), tagIds: tag ? [tag] : [],
          createdAt: T0, updatedAt: T0, completedAt: null,
        })
      })
    })
  }

  // ---- 34 công việc thực tế từ gói bàn giao Rennes v1.0 (27 việc vận hành + 7 hành chính) ----
  const OP_STREAM_MAP = {
    'OP-001': 's09', // Kế hoạch đào tạo
    'OP-002': 's14', // Quy đổi điểm & Tín chỉ
    'OP-003': 's37', // Quản trị dữ liệu
    'OP-004': 's25', // Nghĩa vụ học phí
    'OP-005': 's18', // Hồ sơ & Hợp đồng
    'OP-006': 's18', // Hồ sơ & Hợp đồng
    'OP-007': 's31', // Lưu trữ chứng từ
    'OP-008': 's21', // Vé máy bay, KS & Visa
    'OP-009': 's17', // Phân công giảng viên
    'OP-010': 's21', // Vé máy bay, KS & Visa
    'OP-011': 's21', // Vé máy bay, KS & Visa
    'OP-012': 's34', // Khảo sát & Phản hồi
    'OP-013': 's09', // Kế hoạch đào tạo
    'OP-014': 's33', // Chăm sóc sinh viên
    'OP-015': 's31', // Lưu trữ chứng từ
    'OP-016': 's10', // Lịch giảng & Phòng học
    'OP-017': 's04', // Điều hành và theo dõi
    'OP-018': 's36', // Cải tiến chất lượng
    'OP-019': 's21', // Vé máy bay, KS & Visa
    'OP-020': 's39', // Tiến độ & Rủi ro
    'OP-021': 's06', // Hồ sơ & Đăng ký
    'OP-022': 's11', // Trùng lịch & Pre-course
    'OP-023': 's07', // Tài khoản & Email
    'OP-024': 's10', // Lịch giảng & Phòng học
    'OP-025': 's10', // Lịch giảng & Phòng học
    'OP-026': 's38', // Báo cáo định kỳ
    'OP-027': 's10', // Lịch giảng & Phòng học
    'ADM-001': 's09', // Kế hoạch đào tạo
    'ADM-002': 's33', // Chăm sóc sinh viên
    'ADM-003': 's33', // Chăm sóc sinh viên
    'ADM-004': 's27', // Đề nghị chuyển tiền
    'ADM-005': 's12', // Theo dõi & Điều chỉnh
    'ADM-006': 's14', // Quy đổi điểm & Tín chỉ
    'ADM-007': 's02', // Văn bản xác nhận
  }

  CURRENT_TASKS.forEach((t, i) => {
    const id = 'task_' + (t.external_ref ? t.external_ref.toLowerCase().replace(/[^a-z0-9]/g, '_') : 'op_' + (i + 1))
    const catCodeNum = parseInt(t.category_code, 10) || 1
    const catId = 'c' + String(catCodeNum).padStart(2, '0')
    const p = t.priority === 'P0' ? 'urgent' : t.priority === 'P1' ? 'high' : t.priority === 'P2' ? 'medium' : 'low'
    const st = t.status === 'Hoàn tất' ? 'done' : t.status === 'Đang thực hiện' ? 'doing' : t.status === 'Chờ duyệt' ? 'review' : 'todo'
    const tag = t.teaching_group === 'K50–K51' ? 'tg5' : t.teaching_group === 'K52' ? 'tg1' : null
    const parentStreamId = OP_STREAM_MAP[t.external_ref] || ('s' + String((catCodeNum - 1) * 4 + 1).padStart(2, '0'))
    const due = /^\d{4}-\d{2}-\d{2}/.test(t.deadline || '') ? t.deadline.slice(0, 10) : null
    tasks.push({
      id, projectId: 'p1', externalRef: t.external_ref, categoryId: catId, title: t.title,
      teachingGroup: t.teaching_group || 'Chung', cohortScope: t.cohort_scope || '',
      description: t.verification ? `[Tiến độ/Xác minh]: ${t.verification}${t.follow_up ? `
[Follow-up]: ${t.follow_up}` : ''}` : '',
      verification: t.verification || '', followUp: t.follow_up || '', sourceStatus: t.status, sourceTable: t.source_table,
      sourceOwner: t.owner || '',
      assigneeIds: [], createdBy: 'u1', priority: p, status: st, startDate: null, dueDate: due,
      checklist: [], tagIds: tag ? [tag] : [], parentId: parentStreamId,
      createdAt: T0, updatedAt: T0, completedAt: st === 'done' ? T0 : null, isStream: false,
    })
  })

  // ---- 56 đầu việc đối soát từ Checklist K50–K51 (có 18 dòng cờ mâu thuẫn) ----
  const checklist = LEGACY_CHECKLIST.map((c) => ({
    id: c.source_task_code,
    projectId: 'p1',
    sourceCode: c.source_task_code,
    legacyGroup: c.legacy_group,
    title: c.task_title,
    detail: c.detail,
    legacyRole: c.legacy_owner_role,
    timelineOriginal: c.timeline_original,
    sourceStatus: c.source_status,
    priority: c.priority_source,
    semester: c.semester_source,
    sourceProgressPct: c.progress_source_pct,
    categoryCode: c.category_code,
    categoryId: 'c' + String(c.category_code).padStart(2, '0'),
    verificationStatus: c.verification_status, // 'Chờ đối chiếu'
    progressConflict: c.progress_conflict,
    conflictReason: c.progress_conflict ? 'Tiến độ nguồn ghi 100% nhưng cần xác minh tài liệu & chứng từ thực tế theo tiêu chí nghiệm thu' : '',
    sourceType: c.source_type,
    relatedLiveTask: c.related_live_task,
    notes: '',
  }))

  // p2 (Tuyển sinh K53) và p3 (Gia Lai): giữ khung dự án, chưa có dữ liệu thật → để trống.
  return { v: SEED_V, users: SEED_USERS, projects, tasks, comments: [], activities: [], notifications: [], items: buildItems('p1'), checklist, emailReminders: [] }
}
