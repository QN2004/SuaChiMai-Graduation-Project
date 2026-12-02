// Đơn thanh toán online phải trả tiền trong khoảng này kể từ lúc đặt, quá hạn sẽ tự hủy và hoàn kho.
export const paymentTimeoutMs = () => Math.max(1, Number(process.env.ONLINE_PAYMENT_TIMEOUT_MINUTES) || 30) * 60 * 1000;

export const isAwaitingOnlinePayment = (order) =>
  order.payment_method === 'ONLINE' && order.payment_status === 'UNPAID' && order.order_status === 'PENDING';

export const paymentExpiresAt = (order) =>
  isAwaitingOnlinePayment(order) ? new Date(new Date(order.created_at).getTime() + paymentTimeoutMs()).toISOString() : null;
