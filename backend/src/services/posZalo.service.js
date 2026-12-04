// ZaloPay tại quầy: đưa khách mã QR của giao dịch, quầy hỏi cổng cho tới khi tiền về.
import { query } from '../config/db.js';
import { getProvider } from '../payments/index.js';
import { SaleError } from '../utils/posRules.js';

const TXN = /^\d{6}_Q\d{1,30}$/;

const zalopay = () => {
  const provider = getProvider('zalopay');
  if (!provider) throw new SaleError('Máy chủ chưa có khóa ZaloPay sandbox (ZALOPAY_APP_ID, ZALOPAY_KEY1, ZALOPAY_KEY2 trong .env)', 400);
  return provider;
};

const ask = async (action) => {
  try {
    return await action();
  } catch (err) {
    if (err instanceof SaleError) throw err;
    throw new SaleError(`Không gọi được ZaloPay: ${err.message}`, 502);
  }
};

export const startCounterPayment = async ({ amount, receipt_code: receipt } = {}) => {
  const provider = zalopay();
  if (!Number.isInteger(amount) || amount < 1000) throw new SaleError('Số tiền thanh toán ZaloPay phải từ 1.000 đồng', 422);
  const txnRef = provider.makeTxnRef('Q');
  const { redirectUrl } = await ask(() => provider.createPayment({
    txnRef,
    amount,
    description: `Sua Chi Mai - phieu ${String(receipt || '').slice(0, 40)}`,
    returnUrl: process.env.PUBLIC_WEB_URL || 'http://localhost:3000',
    callbackUrl: undefined,
    userRef: 'quay'
  }));
  return { txn_ref: txnRef, pay_url: redirectUrl, amount };
};

export const counterPaymentStatus = async (txnRef) => {
  const provider = zalopay();
  if (!TXN.test(txnRef)) throw new SaleError('Mã giao dịch không hợp lệ', 422);
  const { status, amount = null } = await ask(() => provider.queryStatus(txnRef));
  return { status, amount };
};

// Chỉ ghi giao dịch khi chính cổng xác nhận đã trả đúng số tiền. Không xác nhận được thì đơn vẫn lưu
// như người bán đã thấy tiền về. Mỗi giao dịch chỉ gắn được vào một đơn.
export const recordCounterPayment = async (order, txnRef) => {
  const provider = getProvider('zalopay');
  if (!provider || !TXN.test(String(txnRef))) return;
  try {
    const result = await provider.queryStatus(txnRef);
    if (result.status !== 'PAID' || result.amount !== Number(order.total_amount)) return;
    await query(
      `INSERT IGNORE INTO payments(order_id, provider, txn_ref, provider_txn_id, amount, status, paid_at)
       VALUES(?,'zalopay',?,?,?,'PAID',NOW())`,
      [order.id, txnRef, result.providerTxnId, result.amount]
    );
  } catch (err) {
    console.error(`Chưa ghi được giao dịch ZaloPay ${txnRef}: ${err.message}`);
  }
};
