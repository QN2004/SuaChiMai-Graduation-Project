import { query } from '../config/db.js';
import { BATCH_STATUS, classifyBatch, todayVN } from '../utils/expiry.js';
import { SaleError, dayRange, isAmount, roundMoney, text, vnDay } from '../utils/posRules.js';

const byMethod = (rows) => {
  const sum = (key, method) => rows.filter((r) => !method || r.method === method).reduce((total, r) => total + Number(r[key] || 0), 0);
  return { count: sum('count'), total: sum('total'), cash: sum('total', 'CASH'), transfer: sum('total', 'QR_TRANSFER') };
};

const latestClosing = async (date) => {
  const [row] = await query(
    `SELECT d.id, d.opening_cash, d.expected_cash, d.counted_cash, d.note, d.created_at, u.full_name AS staff_name
     FROM day_closings d LEFT JOIN users u ON u.id=d.staff_id WHERE d.business_date=? ORDER BY d.id DESC LIMIT 1`,
    [date]
  );
  if (!row) return null;
  const [opening, expected, counted] = [row.opening_cash, row.expected_cash, row.counted_cash].map(Number);
  return { ...row, opening_cash: opening, expected_cash: expected, counted_cash: counted, difference: roundMoney(counted - expected) };
};

// Tổng kết một ngày: bán, trả, thu chi và phần tiền mặt trong két phải thay đổi.
export const daySummary = async (date = todayVN()) => {
  const range = dayRange(date);
  const completed = "o.channel='POS' AND o.order_status='COMPLETED' AND o.sold_at >= ? AND o.sold_at < ?";
  const [sales, returns, cash, [voided], top, closing] = await Promise.all([
    query(`SELECT o.payment_method AS method, COUNT(*) count, SUM(o.total_amount) total, SUM(o.discount_amount) discount FROM orders o WHERE ${completed} GROUP BY o.payment_method`, range),
    query('SELECT refund_method AS method, COUNT(*) count, SUM(refund_amount) total FROM pos_returns WHERE created_at >= ? AND created_at < ? GROUP BY refund_method', range),
    query('SELECT type, method, SUM(amount) total FROM cash_entries WHERE voided_at IS NULL AND created_at >= ? AND created_at < ? GROUP BY type, method', range),
    query("SELECT COUNT(*) total FROM orders WHERE channel='POS' AND order_status='CANCELLED' AND sold_at >= ? AND sold_at < ?", range),
    query(`SELECT od.product_name, SUM(od.quantity*od.unit_factor) quantity, SUM(od.total_price) total FROM order_details od JOIN orders o ON o.id=od.order_id WHERE ${completed} GROUP BY od.product_id, od.product_name ORDER BY total DESC LIMIT 5`, range),
    latestClosing(date)
  ]);
  const entry = (type, method) => cash.filter((r) => r.type === type && r.method === method).reduce((total, r) => total + Number(r.total), 0);
  const sold = { ...byMethod(sales), discount: sales.reduce((total, r) => total + Number(r.discount), 0) };
  const returned = byMethod(returns);
  return {
    date,
    sales: sold,
    returns: returned,
    cash_in: entry('IN', 'CASH'),
    cash_out: entry('OUT', 'CASH'),
    transfer_in: entry('IN', 'QR_TRANSFER'),
    transfer_out: entry('OUT', 'QR_TRANSFER'),
    voided_count: voided.total,
    expected_cash_change: roundMoney(sold.cash - returned.cash + entry('IN', 'CASH') - entry('OUT', 'CASH')),
    top_products: top.map((r) => ({ product_name: r.product_name, quantity: Number(r.quantity), total: Number(r.total) })),
    closing
  };
};

// Chốt quỹ hôm nay: máy chủ tự tính số tiền mặt đáng lẽ phải có trong két.
export const closeDay = async (body, staffId) => {
  if (!isAmount(body?.opening_cash) || !isAmount(body.counted_cash)) throw new SaleError('Nhập tiền đầu ngày và tiền đếm được');
  const date = todayVN();
  const summary = await daySummary(date);
  const expected = roundMoney(body.opening_cash + summary.expected_cash_change);
  await query(
    'INSERT INTO day_closings(business_date, opening_cash, expected_cash, counted_cash, note, staff_id, created_at) VALUES(?,?,?,?,?,?,?)',
    [date, body.opening_cash, expected, body.counted_cash, text(body.note, 255), staffId, new Date()]
  );
  return { expected_cash: expected, difference: roundMoney(body.counted_cash - expected) };
};

// Doanh thu quầy theo ngày: tiền bán trừ tiền hoàn trong ngày đó.
const netByDay = async (days) => {
  const range = [dayRange(days[0])[0], dayRange(days.at(-1))[1]];
  const rows = await query(
    `SELECT sold_at AS at, total_amount AS amount FROM orders WHERE channel='POS' AND order_status='COMPLETED' AND sold_at >= ? AND sold_at < ?
     UNION ALL
     SELECT created_at, -refund_amount FROM pos_returns WHERE created_at >= ? AND created_at < ?`,
    [...range, ...range]
  );
  const totals = new Map(days.map((day) => [day, 0]));
  for (const row of rows) {
    const day = vnDay(row.at);
    if (totals.has(day)) totals.set(day, roundMoney(totals.get(day) + Number(row.amount)));
  }
  return days.map((date) => ({ date, total: totals.get(date) }));
};

export const overview = async () => {
  const now = Date.now();
  const days = [6, 5, 4, 3, 2, 1, 0].map((back) => vnDay(new Date(now - back * 86400000)));
  const [today, last7, [web], [issues], batches, lowStock] = await Promise.all([
    daySummary(),
    netByDay(days),
    query("SELECT COUNT(*) total FROM orders WHERE channel='WEB' AND order_status='PENDING'"),
    query('SELECT COUNT(*) total FROM stock_issues WHERE resolved_at IS NULL'),
    query('SELECT b.manufactured_date, b.expiry_date, b.remaining, p.usage_days FROM product_batches b JOIN products p ON p.id=b.product_id WHERE b.remaining>0 AND p.status=1'),
    query(
      `SELECT p.id, p.name, COALESCE(SUM(b.remaining),0) AS quantity FROM products p
       LEFT JOIN product_batches b ON b.product_id=p.id AND (b.expiry_date IS NULL OR b.expiry_date >= ?)
       WHERE p.status=1 GROUP BY p.id, p.name HAVING quantity <= 5 ORDER BY quantity, p.name LIMIT 10`,
      [todayVN()]
    )
  ]);
  const statuses = batches.map((b) => classifyBatch(b, b.usage_days).status);
  const count = (status) => statuses.filter((s) => s === status).length;
  return {
    today,
    last7,
    pending_web: web.total,
    open_issues: issues.total,
    expiry: { expired: count(BATCH_STATUS.EXPIRED), blocked: count(BATCH_STATUS.BLOCKED), near: count(BATCH_STATUS.NEAR_EXPIRY) },
    low_stock: lowStock.map((p) => ({ ...p, quantity: Number(p.quantity) }))
  };
};
