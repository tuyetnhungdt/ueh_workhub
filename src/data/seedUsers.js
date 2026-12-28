import { ROLES, USER_STATUS } from './rbac.js'

// Bốn người dùng nội bộ (hiện ở màn hình đăng nhập)
export const SEED_USERS = [
  { id: 'u1', name: 'TS. Tô Công Nguyên Bảo', email: 'baotcn@ueh.edu.vn', role: ROLES.SUPER_ADMIN, status: USER_STATUS.ACTIVE, title: 'Quản lý dự án', color: '#03616a' },
  { id: 'u2', name: 'ThS. Nguyễn Văn Thiện Tâm', email: 'tamnvt@ueh.edu.vn', role: ROLES.ACADEMIC_ADMIN, status: USER_STATUS.ACTIVE, title: 'Nhân sự chính', color: '#d4712f' },
  { id: 'u3', name: 'ThS. Hoàng Thị Phương Anh', email: 'anhhtp@ueh.edu.vn', role: ROLES.PROGRAM_OFFICER, status: USER_STATUS.ACTIVE, title: 'Nhân sự chính', color: '#2563eb' },
  { id: 'u4', name: 'Đào Thị Tuyết Nhung', email: 'tuyetnhungdt@ueh.edu.vn', role: ROLES.ASSISTANT, status: USER_STATUS.ACTIVE, title: 'Trợ lý', color: '#0891b2' },
]
