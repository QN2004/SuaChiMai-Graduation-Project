import { pool } from '../config/db.js';
import { getProvider, listProviders } from '../payments/index.js';
import { createPayment, loadPayableOrder, refreshOrderPayment, settlePayment } from '../services/payment.service.js';
import { fail, ok } from '../utils/response.js';
import { isStaff } from '../middlewares/auth.js';

export const providers = (req, res) => ok(res, 'Thành công', listProviders());

export const startPayment = async (req, res) => {
  try {
    const { order_id, provider } = req.body;
    const order = await loadPayableOrder(order_id, req.user);
    // Không chọn cổng: dùng lại cổng của lần thử trước, nếu chưa có thì lấy cổng đầu tiên đang bật.
    const [last] = await pool.execute('SELECT provider FROM payments WHERE order_id=? ORDER BY id DESC LIMIT 1', [order.id]);
    const providerId = provider || last[0]?.provider || listProviders()[0]?.id;
    const payment = await createPayment({ order, providerId, user: req.user, origin: req.get('origin') });
    ok(res, 'Đã tạo giao dịch thanh toán', payment);
  } catch (err) {
    fail(res, 400, err.message);
  }
};

export const orderPaymentStatus = async (req, res) => {
  try {
    const [rows] = await pool.execute('SELECT * FROM orders WHERE id=?', [req.params.orderId]);
    const order = rows[0];
    if (!order || (!isStaff(req.user) && order.user_id !== req.user.id)) return fail(res, 404, 'Không tìm thấy đơn hàng');
    ok(res, 'Thành công', await refreshOrderPayment(order));
  } catch (err) {
    fail(res, 400, err.message);
  }
};

// Endpoint công khai cho cổng thanh toán gọi về; tính xác thực nằm ở chữ ký của provider.
export const callback = async (req, res) => {
  const provider = getProvider(req.params.provider);
  if (!provider) return fail(res, 404, 'Cổng thanh toán không tồn tại');
  const verified = provider.verifyCallback(req.body);
  if (!verified.ok) return res.json(provider.callbackReply(false, verified.message));
  try {
    await settlePayment({ provider: provider.id, ...verified });
    res.json(provider.callbackReply(true));
  } catch (err) {
    console.error(`[payments] callback ${provider.id}:`, err.message);
    res.json(provider.callbackReply(false, err.message));
  }
};
