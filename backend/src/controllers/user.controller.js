import bcrypt from 'bcryptjs';
import { query } from '../config/db.js';
import { fail, ok } from '../utils/response.js';

export const listUsers = async (req, res, next) => {
  try {
    const role = req.query.role === 'staff' ? 'staff' : 'user';
    const rows = await query('SELECT id, full_name, email, phone, role, status, address, created_at FROM users WHERE role=? ORDER BY id DESC', [role]);
    ok(res, 'Thành công', rows);
  } catch (err) {
    next(err);
  }
};

export const updateUserStatus = async (req, res, next) => {
  try {
    await query('UPDATE users SET status=? WHERE id=? AND role IN ("user","staff")', [req.body.status, req.params.id]);
    ok(res, 'Cập nhật khách hàng thành công');
  } catch (err) {
    next(err);
  }
};

// Chỉ admin tạo được tài khoản nhân viên quầy.
export const createStaff = async (req, res, next) => {
  try {
    const fullName = String(req.body.full_name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    if (!fullName) return fail(res, 422, 'Vui lòng nhập họ tên');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail(res, 422, 'Email không hợp lệ');
    if (password.length < 6) return fail(res, 422, 'Mật khẩu tối thiểu 6 ký tự');
    const result = await query(
      "INSERT INTO users(full_name,email,phone,password,role) VALUES(?,?,?,?,'staff')",
      [fullName, email, String(req.body.phone || '').trim() || null, await bcrypt.hash(password, 10)]
    );
    ok(res, 'Đã tạo tài khoản nhân viên', { id: result.insertId });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return fail(res, 409, 'Email đã tồn tại');
    next(err);
  }
};
