import { query } from '../config/db.js';
import { MONEY_METHODS, SaleError, dayRange, isAmount, text, vnDay } from '../utils/posRules.js';

export const createEntry = async (body, staffId) => {
  const category = text(body?.category, 60);
  if (!['IN', 'OUT'].includes(body?.type)) throw new SaleError('Chọn phiếu thu hoặc phiếu chi');
  if (!MONEY_METHODS.includes(body.method)) throw new SaleError('Cách thanh toán không hợp lệ');
  if (!isAmount(body.amount) || body.amount <= 0) throw new SaleError('Số tiền phải lớn hơn 0');
  if (!category) throw new SaleError('Chọn hạng mục');
  const result = await query(
    'INSERT INTO cash_entries(type, method, amount, category, note, staff_id, created_at) VALUES(?,?,?,?,?,?,?)',
    [body.type, body.method, body.amount, category, text(body.note, 255), staffId, new Date()]
  );
  return { id: result.insertId };
};

export const listEntries = async (date = vnDay(new Date())) => {
  const rows = await query(
    `SELECT e.id, e.type, e.method, e.amount, e.category, e.note, e.created_at, e.voided_at, u.full_name AS staff_name
     FROM cash_entries e LEFT JOIN users u ON u.id=e.staff_id
     WHERE e.created_at >= ? AND e.created_at < ? ORDER BY e.id DESC`,
    dayRange(date)
  );
  return { date, entries: rows.map((r) => ({ ...r, amount: Number(r.amount) })) };
};

export const voidEntry = async (id, adminId) => {
  const result = await query('UPDATE cash_entries SET voided_at=?, voided_by=? WHERE id=? AND voided_at IS NULL', [new Date(), adminId, id]);
  if (!result.affectedRows) throw new SaleError('Phiếu không tồn tại hoặc đã hủy', 400);
};
