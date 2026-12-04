import { createSale, getCatalog, getSale, listSales, resolveIssue, voidSale } from '../services/pos.service.js';
import { createCustomer, getCustomer, listCustomers } from '../services/customer.service.js';
import { createReturn } from '../services/posReturn.service.js';
import { createEntry, listEntries, voidEntry } from '../services/posCash.service.js';
import { closeDay, daySummary, overview } from '../services/posReport.service.js';
import { presence } from '../services/presence.js';
import { counterPaymentStatus, recordCounterPayment, startCounterPayment } from '../services/posZalo.service.js';
import { SaleError } from '../utils/posRules.js';
import { validateSale } from '../utils/counter.js';
import { fail, ok } from '../utils/response.js';

const handle = (action) => async (req, res, next) => {
  try {
    await action(req, res);
  } catch (err) {
    if (err instanceof SaleError) return fail(res, err.status, err.message);
    next(err);
  }
};

export const catalog = handle(async (req, res) => ok(res, 'Thành công', await getCatalog()));

// Kết nối đẩy của máy quầy: báo cửa hàng đang liên lạc được và đưa đơn web mới xuống quầy.
export const stream = (req, res) => {
  // X-Accel-Buffering: nginx chuyển từng tin ngay, không gom đệm.
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.flushHeaders();
  const leave = presence.join((event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
  res.write(': ok\n\n');
  const ping = setInterval(() => res.write(': ping\n\n'), 20000);
  req.on('close', () => { clearInterval(ping); leave(); });
};

export const createPosSale = handle(async (req, res) => {
  const error = validateSale(req.body);
  if (error) return fail(res, 422, error);
  const order = await createSale(req.body, req.user.id);
  if (req.body.payment_method === 'QR_TRANSFER' && req.body.zalopay_txn) await recordCounterPayment(order, req.body.zalopay_txn);
  ok(res, 'Đã lưu đơn', order);
});

export const zaloStart = handle(async (req, res) => ok(res, 'Đã tạo mã thanh toán', await startCounterPayment(req.body)));
export const zaloStatus = handle(async (req, res) => ok(res, 'Thành công', await counterPaymentStatus(req.params.txn)));

export const posSales = handle(async (req, res) =>
  ok(res, 'Thành công', await listSales({ date: req.query.date || undefined, needsReview: req.query.needs_review === '1', search: req.query.q || '' })));

export const posSale = handle(async (req, res) => ok(res, 'Thành công', await getSale(req.params.id)));
export const posReturn = handle(async (req, res) => ok(res, 'Đã lưu phiếu trả hàng', await createReturn(req.params.id, req.body, req.user.id)));

export const customers = handle(async (req, res) => ok(res, 'Thành công', await listCustomers(req.query.q || '')));
export const customerDetail = handle(async (req, res) => ok(res, 'Thành công', await getCustomer(req.params.id)));
export const addCustomer = handle(async (req, res) => ok(res, 'Đã thêm khách', await createCustomer(req.body)));

export const cashBook = handle(async (req, res) => ok(res, 'Thành công', await listEntries(req.query.date || undefined)));
export const addCashEntry = handle(async (req, res) => ok(res, 'Đã lưu phiếu', await createEntry(req.body, req.user.id)));
export const voidCashEntry = handle(async (req, res) => {
  await voidEntry(req.params.id, req.user.id);
  ok(res, 'Đã hủy phiếu');
});

export const summary = handle(async (req, res) => ok(res, 'Thành công', await daySummary(req.query.date || undefined)));
export const closing = handle(async (req, res) => ok(res, 'Đã chốt quỹ', await closeDay(req.body, req.user.id)));
export const posOverview = handle(async (req, res) => ok(res, 'Thành công', await overview()));

export const voidPosSale = handle(async (req, res) => {
  await voidSale(req.params.id, req.user.id);
  ok(res, 'Đã hủy đơn, hàng được trả về kho');
});

export const resolveStockIssue = handle(async (req, res) => {
  await resolveIssue(req.params.id, req.user.id, req.body?.note);
  ok(res, 'Đã ghi nhận xử lý lệch kho');
});
