// Khách trả hàng của đơn quầy: hoàn tiền theo giá thực thu, hàng còn tốt quay về đúng lô đã xuất.
import { pool, query } from '../config/db.js';
import { syncProductStock } from './stock.service.js';
import { MONEY_METHODS, SaleError, UUID, roundMoney, text } from '../utils/posRules.js';

const validate = (body) => {
  if (!UUID.test(String(body?.client_uuid || ''))) return 'Mã phiếu trả không hợp lệ';
  if (!MONEY_METHODS.includes(body.refund_method)) return 'Cách hoàn tiền không hợp lệ';
  if (!Array.isArray(body.items) || !body.items.length) return 'Chọn hàng khách trả';
  const seen = new Set();
  for (const item of body.items) {
    if (!Number.isInteger(item?.order_detail_id) || seen.has(item.order_detail_id)) return 'Dòng hàng trả không hợp lệ';
    if (!Number.isInteger(item.quantity) || item.quantity < 1) return 'Số lượng trả phải là số nguyên dương';
    seen.add(item.order_detail_id);
  }
  return null;
};

const saved = (row) => ({ id: row.id, refund_amount: Number(row.refund_amount), duplicate: true });
const findByUuid = async (uuid) => {
  const [row] = await query('SELECT id, refund_amount FROM pos_returns WHERE client_uuid=?', [uuid]);
  return row ? saved(row) : null;
};

// Trả `base` đơn vị nhỏ nhất về các lô của một dòng hàng, lô xa hạn nhận trước.
const returnToBatches = async (conn, detailId, base, restock) => {
  const [allocations] = await conn.execute(
    `SELECT id, batch_id, quantity, returned FROM order_detail_batches WHERE order_detail_id=? AND quantity>returned
     ORDER BY expiry_date IS NULL DESC, expiry_date DESC, id DESC FOR UPDATE`,
    [detailId]
  );
  let left = base;
  for (const part of allocations) {
    const take = Math.min(part.quantity - part.returned, left);
    if (take <= 0) break;
    await conn.execute('UPDATE order_detail_batches SET returned=returned+? WHERE id=?', [take, part.id]);
    if (restock && part.batch_id) await conn.execute('UPDATE product_batches SET remaining=remaining+? WHERE id=?', [take, part.batch_id]);
    left -= take;
  }
};

export const createReturn = async (orderId, body, staffId) => {
  const error = validate(body);
  if (error) throw new SaleError(error);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    // Khóa đơn trước: hai phiếu trả của cùng một đơn phải xếp hàng lần lượt.
    const [orders] = await conn.execute("SELECT * FROM orders WHERE id=? AND channel='POS' FOR UPDATE", [orderId]);
    if (!orders.length) throw new SaleError('Không tìm thấy đơn tại quầy', 404);
    const [same] = await conn.execute('SELECT id, refund_amount FROM pos_returns WHERE client_uuid=? FOR UPDATE', [body.client_uuid]);
    if (same.length) {
      await conn.rollback();
      return saved(same[0]);
    }
    const order = orders[0];
    if (order.order_status !== 'COMPLETED') throw new SaleError('Đơn đã hủy, không trả hàng được', 400);
    const [details] = await conn.execute(
      `SELECT od.*, (SELECT COALESCE(SUM(i.quantity),0) FROM pos_return_items i WHERE i.order_detail_id=od.id) AS returned_quantity
       FROM order_details od WHERE od.order_id=?`,
      [orderId]
    );
    const [[past]] = await conn.execute('SELECT COALESCE(SUM(refund_amount),0) AS total FROM pos_returns WHERE order_id=?', [orderId]);
    const subtotal = details.reduce((sum, d) => sum + Number(d.total_price), 0);
    const ratio = subtotal ? Number(order.total_amount) / subtotal : 0;

    const lines = body.items.map((item) => {
      const detail = details.find((d) => d.id === item.order_detail_id);
      if (!detail) throw new SaleError('Dòng hàng không thuộc đơn này');
      const open = detail.quantity - Number(detail.returned_quantity);
      if (item.quantity > open) throw new SaleError(`${detail.product_name}: chỉ còn trả được ${open}`);
      return { detail, quantity: item.quantity, restock: item.restock !== false, amount: Math.round((Number(detail.total_price) / detail.quantity) * item.quantity * ratio) };
    });
    const everything = details.every(
      (d) => d.quantity === Number(d.returned_quantity) + (lines.find((l) => l.detail.id === d.id)?.quantity || 0)
    );
    // Trả hết đơn thì hoàn đúng số còn lại, tránh lệch do làm tròn từng lần.
    let left = roundMoney(Number(order.total_amount) - Number(past.total));
    lines.forEach((l, index) => {
      l.amount = everything && index === lines.length - 1 ? left : Math.min(l.amount, left);
      left = roundMoney(left - l.amount);
    });
    const refund = roundMoney(lines.reduce((sum, l) => sum + l.amount, 0));

    const productIds = [...new Set(lines.map((l) => l.detail.product_id).filter(Boolean))].sort((a, b) => a - b);
    for (const id of productIds) await conn.execute('SELECT id FROM products WHERE id=? FOR UPDATE', [id]);

    const [created] = await conn.execute(
      'INSERT INTO pos_returns(order_id, client_uuid, staff_id, refund_amount, refund_method, reason, created_at) VALUES(?,?,?,?,?,?,?)',
      [orderId, body.client_uuid, staffId, refund, body.refund_method, text(body.reason, 255), new Date()]
    );
    for (const l of lines) {
      await conn.execute(
        'INSERT INTO pos_return_items(return_id, order_detail_id, quantity, amount, restock) VALUES(?,?,?,?,?)',
        [created.insertId, l.detail.id, l.quantity, l.amount, l.restock ? 1 : 0]
      );
      await returnToBatches(conn, l.detail.id, l.quantity * l.detail.unit_factor, l.restock);
    }
    await syncProductStock(conn, productIds);
    await conn.commit();
    return { id: created.insertId, refund_amount: refund, duplicate: false };
  } catch (err) {
    await conn.rollback();
    if (err.code === 'ER_DUP_ENTRY') {
      const existing = await findByUuid(body.client_uuid);
      if (existing) return existing;
    }
    throw err;
  } finally {
    conn.release();
  }
};
