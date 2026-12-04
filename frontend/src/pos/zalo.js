// Giao dịch ZaloPay của một đơn đang bán: { txn_ref, pay_url, amount, made_at }.
const REUSE_MS = 10 * 60 * 1000;

export const reusable = (made, amount, now = Date.now()) => Boolean(made && made.amount === amount && now - made.made_at < REUSE_MS);

export const settled = (result, amount) => result?.status === 'PAID' && result.amount === amount;
