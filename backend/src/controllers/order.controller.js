import { pool, query } from '../config/db.js';
import { fail, ok } from '../utils/response.js';
import { isStaff } from '../middlewares/auth.js';
import { buildOrderLines, todayVN } from '../utils/expiry.js';
import { restoreStock, syncProductStock } from '../services/stock.service.js';
import { paymentExpiresAt } from '../payments/timeout.js';
import { presence } from '../services/presence.js';

const ORDER_STATUSES = ['PENDING', 'CONFIRMED', 'SHIPPING', 'COMPLETED', 'CANCELLED'];
const PAYMENT_STATUSES = ['UNPAID', 'PAID'];
const PAYMENT_METHODS = ['COD', 'ONLINE'];
// Lý do khi đơn bị hủy. Giao thất bại / Hoàn hàng chỉ có khi hàng đã rời kho (Đã xác nhận, Đang giao).
export const CANCEL_REASONS = ['CUSTOMER', 'STORE', 'DELIVERY_FAILED', 'RETURNED', 'PAYMENT_TIMEOUT'];
const adminCancelReason = (reason, fromStatus) => {
  const value = reason || 'STORE';
  if (!['STORE', 'DELIVERY_FAILED', 'RETURNED'].includes(value)) throw new Error('Lý do hủy không hợp lệ');
  if (value !== 'STORE' && !['CONFIRMED', 'SHIPPING'].includes(fromStatus)) {
    throw new Error('Giao thất bại / Hoàn hàng chỉ áp dụng cho đơn Đã xác nhận hoặc Đang giao');
  }
  return value;
};

// Trạng thái kế tiếp hợp lệ. COMPLETED và CANCELLED là trạng thái cuối.
// Hủy được từ CONFIRMED/SHIPPING để xử lý bom hàng, giao thất bại, chuyển khoản không thanh toán.
export const ORDER_TRANSITIONS = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['SHIPPING', 'CANCELLED'],
  SHIPPING: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: []
};

const orderDetailSql = `
  SELECT o.*, JSON_ARRAYAGG(JSON_OBJECT(
    'id', od.id, 'product_id', od.product_id, 'product_name', od.product_name,
    'price', od.price, 'quantity', od.quantity, 'total_price', od.total_price,
    'image', p.image, 'slug', p.slug, 'base_name', p.name
  )) AS items
  FROM orders o
  LEFT JOIN order_details od ON od.order_id=o.id
  LEFT JOIN products p ON p.id=od.product_id
`;
export const listOrders = async (req, res, next) => {
  try {
    const { status, q, channel } = req.query;
    const where = [];
    const params = [];
    if (channel === 'WEB' || channel === 'POS') {
      where.push('o.channel=?');
      params.push(channel);
    }
    if (status) {
      where.push('o.order_status=?');
      params.push(status);
    }
    if (q) {
      where.push('(o.id LIKE ? OR o.customer_name LIKE ? OR o.phone LIKE ? OR o.order_number LIKE ?)');
      params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
    }
    const rows = await query(`SELECT o.*, u.email FROM orders o LEFT JOIN users u ON u.id=o.user_id ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY o.id DESC`, params);
    ok(res, 'Thành công', rows);
  } catch (err) {
    next(err);
  }
};
export const myOrders = async (req, res, next) => {
  try {
    const rows = await query(
      `SELECT o.*,
        COUNT(od.id) AS item_count,
        COALESCE(SUM(od.quantity), 0) AS item_qty
      FROM orders o
      LEFT JOIN order_details od ON od.order_id = o.id
      WHERE o.user_id=?
      GROUP BY o.id
      ORDER BY o.id DESC`,
      [req.user.id]
    );
    ok(res, 'Thành công', rows);
  } catch (err) {
    next(err);
  }
};
export const getOrder = async (req, res, next) => {
  try {
    const params = [req.params.id];
    const ownerClause = isStaff(req.user) ? '' : ' AND o.user_id=?';
    if (!isStaff(req.user)) params.push(req.user.id);
    const rows = await query(`${orderDetailSql} WHERE o.id=?${ownerClause} GROUP BY o.id`, params);
    if (!rows.length) return fail(res, 404, 'Không tìm thấy đơn hàng');
    // Truy vết: mỗi dòng đơn lấy bao nhiêu từ lô nào. Khách chỉ thấy HSD, quản trị thấy cả số lô.
    const allocations = await query(
      `SELECT odb.order_detail_id, odb.lot_number, odb.expiry_date, odb.quantity
       FROM order_detail_batches odb JOIN order_details od ON od.id=odb.order_detail_id
       WHERE od.order_id=? ORDER BY odb.expiry_date, odb.id`,
      [rows[0].id]
    );
    const isAdmin = isStaff(req.user);
    const order = rows[0];
    const items = (typeof order.items === 'string' ? JSON.parse(order.items) : order.items || []).map((item) => ({
      ...item,
      batches: allocations
        .filter((a) => a.order_detail_id === item.id)
        .map((a) => (isAdmin ? { lot_number: a.lot_number, expiry_date: a.expiry_date, quantity: a.quantity } : { expiry_date: a.expiry_date, quantity: a.quantity }))
    }));
    ok(res, 'Thành công', { ...order, items, payment_expires_at: paymentExpiresAt(order) });
  } catch (err) {
    next(err);
  }
};
const askStore = (name) => `${name} còn ít và quầy đang mất kết nối, vui lòng liên hệ cửa hàng`;
const mustAskStore = (product) => presence.cautious() && Number(product.stock) <= presence.threshold();

export const storeStatus = (req, res) => ok(res, 'Thành công', { cautious: presence.cautious(), threshold: presence.threshold() });

// Xem trước giá giỏ hàng theo FEFO (không khóa, không trừ tồn). Giá cuối vẫn do createOrder tính.
export const previewOrder = async (req, res, next) => {
  try {
    const items = Array.isArray(req.body.items) ? req.body.items : [];
    const today = todayVN();
    const lines = [];
    const problems = [];
    for (const item of items) {
      const qty = Number(item.quantity);
      const rows = await query('SELECT id, name, price, sale_price, usage_days, sell_online, stock FROM products WHERE id=? AND status=1', [item.product_id]);
      if (!rows.length || !Number.isInteger(qty) || qty < 1) {
        problems.push({ product_id: item.product_id, available: 0, message: 'Sản phẩm không còn bán' });
        continue;
      }
      if (!rows[0].sell_online) {
        problems.push({ product_id: rows[0].id, available: 0, message: `Sản phẩm ${rows[0].name} chỉ bán tại cửa hàng` });
        continue;
      }
      if (mustAskStore(rows[0])) {
        problems.push({ product_id: rows[0].id, available: 0, message: askStore(rows[0].name) });
        continue;
      }
      const batches = await query('SELECT * FROM product_batches WHERE product_id=? AND remaining>0 ORDER BY expiry_date, id', [rows[0].id]);
      const result = buildOrderLines(rows[0], batches, qty, today);
      if (!result.lines) {
        problems.push({ product_id: rows[0].id, available: result.available, message: `Chỉ còn ${result.available} sản phẩm` });
        continue;
      }
      lines.push(...result.lines.map(({ parts, ...line }) => line));
    }
    ok(res, 'Thành công', { lines, problems, total: lines.reduce((sum, line) => sum + line.total_price, 0) });
  } catch (err) {
    next(err);
  }
};
export const createOrder = async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const { customer_name, phone, address, note, payment_method = 'COD', items = [] } = req.body;
    if (!items.length) return fail(res, 422, 'Giỏ hàng đang trống');
    if (!PAYMENT_METHODS.includes(payment_method)) return fail(res, 422, 'Phương thức thanh toán không hợp lệ');
    if (![customer_name, phone, address].every((value) => String(value || '').trim())) {
      return fail(res, 422, 'Vui lòng nhập họ tên, số điện thoại và địa chỉ nhận hàng');
    }
    await conn.beginTransaction();
    const orderNumber = `CM${Date.now()}${Math.floor(Math.random() * 1000)}`;
    let total = 0;
    const lines = [];
    const today = todayVN();
    // Khóa sản phẩm theo id tăng dần để không deadlock với đơn tại quầy.
    for (const item of [...items].sort((a, b) => a.product_id - b.product_id)) {
      const [products] = await conn.execute('SELECT id, name, price, sale_price, usage_days, sell_online, stock FROM products WHERE id=? AND status=1 FOR UPDATE', [item.product_id]);
      if (!products.length) throw new Error('Sản phẩm không tồn tại');
      const product = products[0];
      if (!product.sell_online) throw new Error(`Sản phẩm ${product.name} chỉ bán tại cửa hàng`);
      if (mustAskStore(product)) throw new Error(askStore(product.name));
      const qty = Number(item.quantity);
      if (!Number.isInteger(qty) || qty < 1) throw new Error('Số lượng sản phẩm không hợp lệ');
      // Khóa các lô còn hàng; buildOrderLines chỉ lấy lô còn bán được, theo HSD gần nhất trước (FEFO).
      const [batches] = await conn.execute(
        'SELECT * FROM product_batches WHERE product_id=? AND remaining>0 ORDER BY expiry_date, id FOR UPDATE',
        [product.id]
      );
      const result = buildOrderLines(product, batches, qty, today);
      if (!result.lines) throw new Error(`Sản phẩm ${product.name} không đủ tồn kho`);
      for (const line of result.lines) {
        total += line.total_price;
        lines.push(line);
        for (const part of line.parts) {
          await conn.execute('UPDATE product_batches SET remaining=remaining-? WHERE id=?', [part.quantity, part.batch.id]);
        }
      }
    }
    const [order] = await conn.execute(
      'INSERT INTO orders(order_number, user_id, customer_name, phone, address, note, total_amount, payment_method, payment_status, order_status, needs_review) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
      [orderNumber, req.user.id, customer_name, phone, address, note || null, total, payment_method, 'UNPAID', 'PENDING', presence.cautious() ? 1 : 0]
    );
    for (const line of lines) {
      const [detail] = await conn.execute(
        'INSERT INTO order_details(order_id, product_id, product_name, price, quantity, total_price) VALUES(?,?,?,?,?,?)',
        [order.insertId, line.product_id, line.product_name, line.unit_price, line.quantity, line.total_price]
      );
      for (const part of line.parts) {
        await conn.execute(
          'INSERT INTO order_detail_batches(order_detail_id, batch_id, lot_number, expiry_date, quantity) VALUES(?,?,?,?,?)',
          [detail.insertId, part.batch.id, part.batch.lot_number, part.batch.expiry_date, part.quantity]
        );
      }
    }
    await syncProductStock(conn, lines.map((line) => line.product_id));
    await conn.commit();
    presence.broadcast('web-order', { id: order.insertId, order_number: orderNumber });
    ok(res, 'Đặt hàng thành công', { id: order.insertId, order_number: orderNumber, total_amount: total });
  } catch (err) {
    await conn.rollback();
    fail(res, 400, err.message);
  } finally {
    conn.release();
  }
};
export const updateStatus = async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const { order_status, payment_status } = req.body;
    if (!order_status && !payment_status) return fail(res, 422, 'Vui lòng chọn trạng thái');
    if (order_status && !ORDER_STATUSES.includes(order_status)) {
      return fail(res, 422, 'Trạng thái đơn không hợp lệ');
    }
    if (payment_status && !PAYMENT_STATUSES.includes(payment_status)) {
      return fail(res, 422, 'Trạng thái thanh toán không hợp lệ');
    }

    await conn.beginTransaction();
    const [orders] = await conn.execute('SELECT * FROM orders WHERE id=? FOR UPDATE', [req.params.id]);
    if (!orders.length) {
      await conn.rollback();
      return fail(res, 404, 'Không tìm thấy đơn hàng');
    }

    const order = orders[0];
    if (order.channel === 'POS') throw new Error('Đơn tại quầy không đổi trạng thái ở đây');
    if (order.order_status === 'CANCELLED' && payment_status && payment_status !== order.payment_status) {
      throw new Error('Đơn đã hủy, không thể đổi trạng thái thanh toán');
    }
    if (order_status && order_status !== order.order_status) {
      if (!ORDER_TRANSITIONS[order.order_status].includes(order_status)) {
        throw new Error('Không thể chuyển đơn sang trạng thái này');
      }
      if (order_status === 'CANCELLED') {
        adminCancelReason(req.body.cancel_reason, order.order_status);
        await restoreStock(conn, order.id);
        await conn.execute("UPDATE payments SET status='EXPIRED' WHERE order_id=? AND status='PENDING'", [order.id]);
      }
    }

    const fields = [];
    const params = [];
    if (order_status) {
      // Cửa hàng đã xử lý đơn: bỏ dấu chờ kiểm tra hàng thật.
      fields.push('needs_review=0', 'order_status=?');
      params.push(order_status);
      if (order_status === 'CANCELLED' && order.order_status !== 'CANCELLED') {
        fields.push('cancel_reason=?');
        params.push(adminCancelReason(req.body.cancel_reason, order.order_status));
      }
      if (order_status === 'COMPLETED' && order.order_status !== 'COMPLETED') fields.push('completed_at=NOW()');
    }
    if (payment_status) {
      fields.push('payment_status=?');
      params.push(payment_status);
    }
    await conn.execute(`UPDATE orders SET ${fields.join(',')} WHERE id=?`, [...params, req.params.id]);
    await conn.commit();
    ok(res, 'Cập nhật trạng thái thành công');
  } catch (err) {
    await conn.rollback();
    fail(res, 400, err.message);
  } finally {
    conn.release();
  }
};
export const cancelOrder = async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [orders] = await conn.execute('SELECT * FROM orders WHERE id=? FOR UPDATE', [req.params.id]);
    if (!orders.length) throw new Error('Không tìm thấy đơn hàng');
    const order = orders[0];
    if (!isStaff(req.user) && order.user_id !== req.user.id) throw new Error('Không có quyền hủy đơn');
    const isAdmin = isStaff(req.user);
    // Đơn đã trả tiền online: hủy phải kèm hoàn tiền nên chỉ cửa hàng xử lý, khách không tự hủy.
    if (!isAdmin && order.payment_method === 'ONLINE' && order.payment_status === 'PAID') {
      throw new Error('Đơn đã thanh toán online. Vui lòng liên hệ cửa hàng để hủy và hoàn tiền.');
    }
    // Khách chỉ hủy được đơn chờ xác nhận; quản trị viên còn hủy được đơn đã xác nhận / đang giao
    // (bom hàng, giao thất bại, chuyển khoản không thanh toán) để hoàn lại tồn kho.
    const cancellable = isAdmin ? ORDER_TRANSITIONS[order.order_status].includes('CANCELLED') : order.order_status === 'PENDING';
    if (!cancellable) {
      throw new Error(isAdmin ? 'Không thể hủy đơn đã hoàn thành hoặc đã hủy' : 'Chỉ có thể hủy đơn chờ xác nhận');
    }
    const reason = isAdmin ? adminCancelReason(req.body?.cancel_reason, order.order_status) : 'CUSTOMER';
    await restoreStock(conn, order.id);
    await conn.execute("UPDATE orders SET order_status='CANCELLED', cancel_reason=? WHERE id=?", [reason, order.id]);
    await conn.execute("UPDATE payments SET status='EXPIRED' WHERE order_id=? AND status='PENDING'", [order.id]);
    await conn.commit();
    ok(res, 'Hủy đơn hàng thành công');
  } catch (err) {
    await conn.rollback();
    fail(res, 400, err.message);
  } finally {
    conn.release();
  }
};
