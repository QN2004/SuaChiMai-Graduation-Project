import { query } from '../config/db.js';
import { SaleError, text } from '../utils/posRules.js';

const normalizePhone = (value) => String(value ?? '').replace(/[\s.\-()]/g, '');

const customerSelect = `
  SELECT c.id, c.name, c.phone, c.note, c.created_at,
    (SELECT COUNT(*) FROM orders o WHERE o.customer_id=c.id AND o.order_status='COMPLETED') AS order_count,
    (SELECT COALESCE(SUM(o.total_amount),0) FROM orders o WHERE o.customer_id=c.id AND o.order_status='COMPLETED')
    - (SELECT COALESCE(SUM(r.refund_amount),0) FROM pos_returns r JOIN orders o ON o.id=r.order_id WHERE o.customer_id=c.id) AS total_spent
  FROM customers c
`;
const shape = (row) => ({ ...row, total_spent: Number(row.total_spent) });

export const listCustomers = async (search = '') => {
  const like = `%${String(search).trim()}%`;
  const rows = await query(`${customerSelect} WHERE c.name LIKE ? OR c.phone LIKE ? ORDER BY c.id DESC LIMIT 30`, [like, like]);
  return rows.map(shape);
};

export const createCustomer = async (body) => {
  const name = text(body?.name, 100);
  const phone = normalizePhone(body?.phone);
  if (!name) throw new SaleError('Vui lòng nhập tên khách');
  if (!/^0\d{9,10}$/.test(phone)) throw new SaleError('Số điện thoại gồm 10 hoặc 11 số, bắt đầu bằng 0');
  try {
    const result = await query('INSERT INTO customers(name, phone, note) VALUES(?,?,?)', [name, phone, text(body.note, 255)]);
    const [row] = await query(`${customerSelect} WHERE c.id=?`, [result.insertId]);
    return shape(row);
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') throw new SaleError(`Số ${phone} đã có trong danh sách khách`, 409);
    throw err;
  }
};

// Lịch sử mua gồm đơn tại quầy gắn khách và đơn web đặt bằng cùng số điện thoại.
export const getCustomer = async (id) => {
  const [row] = await query(`${customerSelect} WHERE c.id=?`, [id]);
  if (!row) throw new SaleError('Không tìm thấy khách', 404);
  const orders = await query(
    `SELECT o.id, o.channel, o.order_status, o.total_amount, o.receipt_code, o.order_number,
       COALESCE(o.sold_at, o.created_at) AS bought_at,
       (SELECT GROUP_CONCAT(CONCAT(od.quantity, ' × ', od.product_name) SEPARATOR '; ') FROM order_details od WHERE od.order_id=o.id) AS summary
     FROM orders o WHERE o.customer_id=? OR (o.channel='WEB' AND o.phone=?)
     ORDER BY bought_at DESC, o.id DESC LIMIT 30`,
    [id, row.phone]
  );
  return { customer: shape(row), orders };
};
