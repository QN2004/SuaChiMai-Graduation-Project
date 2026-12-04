import { pool } from '../config/db.js';
import { getProvider } from '../payments/index.js';
import { paymentExpiresAt } from '../payments/timeout.js';
import { isStaff } from '../middlewares/auth.js';

// Giao dịch chờ còn dùng lại được trong khoảng này; đơn ZaloPay hết hạn sau ~15 phút.
const REUSE_WINDOW_MS = 10 * 60 * 1000;

const publicUrl = (value, fallback) => String(value || fallback || '').replace(/\/+$/, '');

export const loadPayableOrder = async (orderId, user) => {
  const [rows] = await pool.execute('SELECT * FROM orders WHERE id=?', [orderId]);
  const order = rows[0];
  if (!order || (!isStaff(user) && order.user_id !== user.id)) throw new Error('Không tìm thấy đơn hàng');
  if (order.payment_method !== 'ONLINE') throw new Error('Đơn hàng này không thanh toán online');
  if (order.order_status === 'CANCELLED') throw new Error('Đơn hàng đã hủy');
  if (order.payment_status === 'PAID') throw new Error('Đơn hàng đã được thanh toán');
  const expiresAt = paymentExpiresAt(order);
  if (expiresAt && new Date(expiresAt) < new Date()) throw new Error('Đơn hàng đã quá hạn thanh toán');
  return order;
};

export const createPayment = async ({ order, providerId, user, origin }) => {
  const provider = getProvider(providerId);
  if (!provider) throw new Error('Cổng thanh toán không khả dụng');

  const [recent] = await pool.execute(
    `SELECT id, pay_url FROM payments
     WHERE order_id=? AND provider=? AND status='PENDING' AND pay_url IS NOT NULL AND created_at > ?
     ORDER BY id DESC LIMIT 1`,
    [order.id, provider.id, new Date(Date.now() - REUSE_WINDOW_MS)]
  );
  if (recent.length) return { payment_id: recent[0].id, provider: provider.id, pay_url: recent[0].pay_url };

  const amount = Math.round(Number(order.total_amount));
  const [inserted] = await pool.execute(
    "INSERT INTO payments(order_id, provider, amount, status) VALUES(?,?,?,'PENDING')",
    [order.id, provider.id, amount]
  );
  const paymentId = inserted.insertId;
  const txnRef = provider.makeTxnRef(paymentId);

  try {
    const apiUrl = publicUrl(process.env.PUBLIC_API_URL);
    const webUrl = publicUrl(process.env.PUBLIC_WEB_URL, origin || 'http://localhost:3000');
    const result = await provider.createPayment({
      txnRef,
      amount,
      description: `Thanh toan don hang ${order.order_number}`,
      returnUrl: `${webUrl}/my-orders/${order.id}`,
      callbackUrl: apiUrl ? `${apiUrl}/api/payments/${provider.id}/callback` : '',
      userRef: user.id
    });
    await pool.execute('UPDATE payments SET txn_ref=?, pay_url=?, provider_ref=? WHERE id=?', [
      txnRef,
      result.redirectUrl,
      result.providerRef,
      paymentId
    ]);
    return { payment_id: paymentId, provider: provider.id, pay_url: result.redirectUrl };
  } catch (err) {
    await pool.execute("UPDATE payments SET txn_ref=?, status='FAILED' WHERE id=?", [txnRef, paymentId]);
    throw err;
  }
};

// Đánh dấu đã trả tiền. Idempotent: callback và truy vấn trạng thái có thể cùng tới.
export const settlePayment = async ({ provider, txnRef, amount, providerTxnId }) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.execute('SELECT * FROM payments WHERE provider=? AND txn_ref=? FOR UPDATE', [provider, txnRef]);
    const payment = rows[0];
    if (!payment) throw new Error('Không tìm thấy giao dịch');
    if (amount != null && Math.round(Number(amount)) !== Math.round(Number(payment.amount))) {
      throw new Error('Số tiền không khớp với giao dịch');
    }
    if (payment.status !== 'PAID') {
      await conn.execute("UPDATE payments SET status='PAID', provider_txn_id=?, paid_at=NOW() WHERE id=?", [providerTxnId, payment.id]);
      await conn.execute("UPDATE orders SET payment_status='PAID' WHERE id=?", [payment.order_id]);
    }
    await conn.commit();
    return payment.order_id;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};

// Trạng thái thanh toán của đơn. Hỏi thẳng cổng cho mọi giao dịch còn chờ (khách có thể đã trả ở link cũ).
export const refreshOrderPayment = async (order) => {
  if (order.payment_status === 'PAID') return { payment_status: 'PAID', provider: null };
  const [pending] = await pool.execute("SELECT * FROM payments WHERE order_id=? AND status='PENDING' AND txn_ref IS NOT NULL ORDER BY id DESC", [order.id]);
  for (const payment of pending) {
    const provider = getProvider(payment.provider);
    if (!provider) continue;
    const result = await provider.queryStatus(payment.txn_ref);
    if (result.status === 'PAID') {
      await settlePayment({ provider: payment.provider, txnRef: payment.txn_ref, amount: result.amount, providerTxnId: result.providerTxnId });
      return { payment_status: 'PAID', provider: payment.provider };
    }
  }
  const [latest] = await pool.execute('SELECT provider FROM payments WHERE order_id=? ORDER BY id DESC LIMIT 1', [order.id]);
  return { payment_status: order.payment_status, provider: latest[0]?.provider || null };
};
