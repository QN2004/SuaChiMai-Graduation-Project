import { createZaloPayProvider } from './providers/zalopay.js';

// Mỗi cổng thanh toán là một provider có cùng giao diện:
// id, name, isConfigured(), makeTxnRef(paymentId), createPayment(), verifyCallback(body), callbackReply(ok, message), queryStatus(txnRef).
// Thêm cổng mới: viết provider mới rồi đăng ký ở đây.
const zalopay = createZaloPayProvider();
const providers = new Map([[zalopay.id, zalopay]]);

export const listProviders = () =>
  [...providers.values()].filter((provider) => provider.isConfigured()).map(({ id, name }) => ({ id, name }));

export const getProvider = (id) => {
  const provider = providers.get(String(id || '').toLowerCase());
  return provider?.isConfigured() ? provider : null;
};
