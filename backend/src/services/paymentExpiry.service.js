import { pool } from '../config/db.js';
import { restoreStock } from '../controllers/order.controller.js';
import { isAwaitingOnlinePayment, paymentTimeoutMs } from '../payments/timeout.js';
import { refreshOrderPayment } from './payment.service.js';

const cancelUnpaid = async (orderId) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.execute('SELECT * FROM orders WHERE id=? FOR UPDATE', [orderId]);
    // Có thể khách vừa trả tiền hoặc vừa hủy trong lúc job chạy.
    if (!rows.length || !isAwaitingOnlinePayment(rows[0])) {
      await conn.rollback();
      return false;
    }
    await restoreStock(conn, orderId);
    await conn.execute("UPDATE orders SET order_status='CANCELLED', cancel_reason='PAYMENT_TIMEOUT' WHERE id=?", [orderId]);
    await conn.execute("UPDATE payments SET status='EXPIRED' WHERE order_id=? AND status='PENDING'", [orderId]);
    await conn.commit();
    return true;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};

// Hủy đơn online quá hạn mà chưa thấy tiền. Trước khi hủy hỏi lại cổng thanh toán để không hủy nhầm đơn vừa trả.
export const expireUnpaidOnlineOrders = async () => {
  const cutoff = new Date(Date.now() - paymentTimeoutMs());
  const [orders] = await pool.execute(
    "SELECT * FROM orders WHERE payment_method='ONLINE' AND payment_status='UNPAID' AND order_status='PENDING' AND created_at < ?",
    [cutoff]
  );
  let cancelled = 0;
  for (const order of orders) {
    try {
      const status = await refreshOrderPayment(order);
      if (status.payment_status === 'PAID') continue;
      if (await cancelUnpaid(order.id)) cancelled += 1;
    } catch (err) {
      // Không hỏi được cổng thanh toán thì để lượt sau, không hủy khi chưa chắc.
      console.error(`[payment-expiry] đơn ${order.id}:`, err.message);
    }
  }
  return cancelled;
};

export const startPaymentExpiry = () => {
  const run = () =>
    expireUnpaidOnlineOrders()
      .then((count) => count && console.log(`[payment-expiry] đã hủy ${count} đơn quá hạn thanh toán`))
      .catch((err) => console.error('[payment-expiry]', err.message));
  setTimeout(run, 10 * 1000);
  return setInterval(run, 60 * 1000);
};
