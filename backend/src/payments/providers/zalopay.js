import crypto from 'crypto';

const hmac = (key, data) => crypto.createHmac('sha256', key).update(data).digest('hex');

// ZaloPay tính app_trans_id theo giờ Việt Nam: yymmdd_xxx.
const vnDatePrefix = (date = new Date()) => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: '2-digit',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);
  const pick = (type) => parts.find((part) => part.type === type).value;
  return `${pick('year')}${pick('month')}${pick('day')}`;
};

const readConfig = () => ({
  appId: process.env.ZALOPAY_APP_ID || '',
  key1: process.env.ZALOPAY_KEY1 || '',
  key2: process.env.ZALOPAY_KEY2 || '',
  endpoint: (process.env.ZALOPAY_ENDPOINT || 'https://sb-openapi.zalopay.vn/v2').replace(/\/+$/, '')
});

const postForm = async (fetchImpl, url, fields) => {
  const response = await fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(fields).toString(),
    signal: AbortSignal.timeout(15000)
  });
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`ZaloPay phản hồi không hợp lệ (HTTP ${response.status})`);
  }
};

// getConfig đọc env mỗi lần gọi vì dotenv chạy sau khi các module được import.
export const createZaloPayProvider = ({ getConfig = readConfig, fetchImpl = fetch } = {}) => ({
  id: 'zalopay',
  name: 'ZaloPay',

  isConfigured: () => {
    const config = getConfig();
    return Boolean(config.appId && config.key1 && config.key2);
  },

  // Mã giao dịch gửi sang ZaloPay (yymmdd_xxx). ZaloPay chống trùng theo app_id trên toàn cổng, mà khóa sandbox dùng chung công khai
  // và bộ đếm payments.id có thể quay lại khi nạp lại DB, nên thêm 6 chữ số ngẫu nhiên sau paymentId.
  makeTxnRef: (paymentId, now = new Date(), random = Math.random) =>
    `${vnDatePrefix(now)}_${paymentId}${String(Math.floor(random() * 1e6)).padStart(6, '0')}`,

  // Trả về { redirectUrl, providerRef }: người mua mở redirectUrl (cổng ZaloPay) rồi quét QR bằng app ZaloPay.
  async createPayment({ txnRef, amount, description, returnUrl, callbackUrl, userRef }) {
    const config = getConfig();
    const order = {
      app_id: config.appId,
      app_trans_id: txnRef,
      app_user: String(userRef || 'guest'),
      app_time: String(Date.now()),
      amount: String(Math.round(amount)),
      item: JSON.stringify([]),
      embed_data: JSON.stringify({ redirecturl: returnUrl }),
      description,
      bank_code: ''
    };
    if (callbackUrl) order.callback_url = callbackUrl;
    order.mac = hmac(
      config.key1,
      [order.app_id, order.app_trans_id, order.app_user, order.amount, order.app_time, order.embed_data, order.item].join('|')
    );

    const result = await postForm(fetchImpl, `${config.endpoint}/create`, order);
    if (result.return_code !== 1 || !result.order_url) {
      throw new Error(`ZaloPay từ chối tạo giao dịch: ${result.sub_return_message || result.return_message || result.return_code}`);
    }
    return { redirectUrl: result.order_url, providerRef: result.zp_trans_token || null };
  },

  // Kiểm tra chữ ký callback (HMAC bằng key2 trên chuỗi `data`).
  verifyCallback(body) {
    const config = getConfig();
    const dataStr = body?.data;
    if (typeof dataStr !== 'string' || typeof body?.mac !== 'string') return { ok: false, message: 'Thiếu dữ liệu callback' };
    const expected = Buffer.from(hmac(config.key2, dataStr));
    const received = Buffer.from(body.mac);
    if (expected.length !== received.length || !crypto.timingSafeEqual(expected, received)) {
      return { ok: false, message: 'mac is not equal' };
    }
    let data;
    try {
      data = JSON.parse(dataStr);
    } catch {
      return { ok: false, message: 'data không phải JSON' };
    }
    if (String(data.app_id) !== String(config.appId)) return { ok: false, message: 'app_id không khớp' };
    return {
      ok: true,
      txnRef: data.app_trans_id,
      amount: Number(data.amount),
      providerTxnId: data.zp_trans_id != null ? String(data.zp_trans_id) : null
    };
  },

  // ZaloPay gọi lại tối đa vài lần nếu không nhận return_code = 1.
  callbackReply: (ok, message = 'success') => ({ return_code: ok ? 1 : 0, return_message: message }),

  // Hỏi trạng thái giao dịch: dùng khi callback chưa tới được máy chủ (chạy localhost, chưa có tunnel).
  async queryStatus(txnRef) {
    const config = getConfig();
    const fields = { app_id: config.appId, app_trans_id: txnRef };
    fields.mac = hmac(config.key1, [fields.app_id, fields.app_trans_id, config.key1].join('|'));
    const result = await postForm(fetchImpl, `${config.endpoint}/query`, fields);
    if (result.return_code === 1) {
      return {
        status: 'PAID',
        amount: result.amount != null ? Number(result.amount) : null,
        providerTxnId: result.zp_trans_id != null ? String(result.zp_trans_id) : null
      };
    }
    // return_code 3: đang xử lý / chưa thanh toán; 2: thất bại.
    return { status: result.return_code === 2 ? 'FAILED' : 'PENDING' };
  }
});
