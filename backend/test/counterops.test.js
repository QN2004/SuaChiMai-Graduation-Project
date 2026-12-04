import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { addProduct, resetTestDb, skip, startTestApp } from './helpers/db.js';

let app;
before(async () => {
  if (skip) return;
  await resetTestDb();
  app = await startTestApp();
});
after(async () => { if (app) await app.close(); });

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
const get = (path, as = 'staff') => app.call('GET', path, { as });
const post = (path, body, as = 'staff') => app.call('POST', path, { as, body });
const remaining = async (productId) => (await app.query('SELECT remaining FROM product_batches WHERE product_id=? ORDER BY id', [productId])).map((r) => r.remaining);
const sell = async (items, patch = {}) => (await post('/api/pos/sales', {
  client_uuid: randomUUID(), receipt_code: `T-${randomUUID().slice(0, 8)}`, sold_at: new Date().toISOString(),
  payment_method: 'CASH', discount_amount: 0, items, ...patch
})).data;
const line = (productId, quantity, price = 10000, factor = 1) => ({ product_id: productId, unit_id: null, unit_name: 'Sản phẩm', unit_factor: factor, quantity, unit_price: price });
const detailOf = async (orderId) => (await get(`/api/pos/sales/${orderId}`)).data;
const giveBack = (orderId, items, patch = {}) => post(`/api/pos/sales/${orderId}/returns`, { client_uuid: randomUUID(), refund_method: 'CASH', reason: 'đổi ý', items, ...patch });

test('thêm khách theo số điện thoại, không trùng, tìm được', { skip }, async () => {
  const res = await post('/api/pos/customers', { name: 'Chị Lan', phone: '0901 222 333' });
  assert.equal(res.status, 200);
  assert.equal(res.data.phone, '0901222333');
  assert.equal((await post('/api/pos/customers', { name: 'Khác', phone: '0901222333' })).status, 409);
  assert.equal((await post('/api/pos/customers', { name: 'Sai', phone: '12' })).status, 422);
  assert.equal((await post('/api/pos/customers', { name: ' ', phone: '0901222444' })).status, 422);
  assert.deepEqual((await get('/api/pos/customers?q=lan')).data.map((c) => c.id), [res.data.id]);
  assert.equal((await get('/api/pos/customers', 'user')).status, 403);
});

test('đơn quầy gắn khách và hiện trong lịch sử mua của khách', { skip }, async () => {
  const customer = (await post('/api/pos/customers', { name: 'Anh Tú', phone: '0902000111' })).data;
  const id = await addProduct(app.query, { name: 'Khách mua', lots: [{ lot: 'A', days: 200, qty: 5 }] });
  const sale = await sell([line(id, 2)], { customer_id: customer.id });
  const info = (await get(`/api/pos/customers/${customer.id}`)).data;
  assert.equal(info.customer.total_spent, 20000);
  assert.deepEqual(info.orders.map((o) => [o.id, o.channel]), [[sale.id, 'POS']]);
  const [order] = await app.query('SELECT customer_name, phone FROM orders WHERE id=?', [sale.id]);
  assert.deepEqual(order, { customer_name: 'Anh Tú', phone: '0902000111' });
  const bad = await post('/api/pos/sales', { client_uuid: randomUUID(), receipt_code: 'T-1', sold_at: new Date().toISOString(), payment_method: 'CASH', discount_amount: 0, customer_id: 99999, items: [line(id, 1)] });
  assert.equal(bad.status, 422);
});

test('trả hàng: hoàn tiền theo giảm giá, nhập lại đúng lô, không trả quá số đã mua', { skip }, async () => {
  const id = await addProduct(app.query, { name: 'Trả hàng', lots: [{ lot: 'GAN', days: 100, qty: 2 }, { lot: 'XA', days: 300, qty: 10 }] });
  const sale = await sell([line(id, 3)], { discount_amount: 3000 }); // thu 27.000
  const [item] = (await detailOf(sale.id)).items;
  const first = await giveBack(sale.id, [{ order_detail_id: item.id, quantity: 2, restock: true }]);
  assert.equal(first.status, 200);
  assert.equal(first.data.refund_amount, 18000);
  assert.deepEqual(await remaining(id), [1, 10]); // lô xa hạn nhận lại trước
  assert.equal((await giveBack(sale.id, [{ order_detail_id: item.id, quantity: 2, restock: true }])).status, 422);
  const last = await giveBack(sale.id, [{ order_detail_id: item.id, quantity: 1, restock: false }]);
  assert.equal(last.data.refund_amount, 9000);
  assert.deepEqual(await remaining(id), [1, 10]); // hàng hỏng không nhập lại
  const after = await detailOf(sale.id);
  assert.equal(after.items[0].returned_quantity, 3);
  assert.equal(after.refunded, 27000);
  assert.equal((await post(`/api/pos/sales/${sale.id}/void`, undefined, 'admin')).status, 400);
});

test('hoàn hết từng phần không lệch quá số đã thu', { skip }, async () => {
  const id = await addProduct(app.query, { name: 'Làm tròn', lots: [{ lot: 'A', days: 200, qty: 10 }] });
  const sale = await sell([line(id, 3)], { discount_amount: 20000 }); // thu 10.000 cho 3 món
  const [item] = (await detailOf(sale.id)).items;
  const refunds = [];
  for (let i = 0; i < 3; i += 1) refunds.push((await giveBack(sale.id, [{ order_detail_id: item.id, quantity: 1, restock: true }])).data.refund_amount);
  assert.equal(refunds.reduce((a, b) => a + b, 0), 10000);
});

test('gửi lại cùng phiếu trả chỉ hoàn một lần; dữ liệu sai bị từ chối', { skip }, async () => {
  const id = await addProduct(app.query, { name: 'Trả hai lần', lots: [{ lot: 'A', days: 200, qty: 10 }] });
  const sale = await sell([line(id, 4)]);
  const [item] = (await detailOf(sale.id)).items;
  const uuid = randomUUID();
  const items = [{ order_detail_id: item.id, quantity: 1, restock: true }];
  const [a, b] = await Promise.all([giveBack(sale.id, items, { client_uuid: uuid }), giveBack(sale.id, items, { client_uuid: uuid })]);
  assert.deepEqual([a.status, b.status], [200, 200]);
  assert.equal(a.data.id, b.data.id);
  assert.deepEqual(await remaining(id), [7]);
  for (const bad of [[], [{ order_detail_id: 999999, quantity: 1 }], [{ order_detail_id: item.id, quantity: 0 }], [items[0], items[0]]]) {
    assert.equal((await giveBack(sale.id, bad)).status, 422, JSON.stringify(bad));
  }
  assert.equal((await giveBack(sale.id, items, { refund_method: 'COD' })).status, 422);
  assert.equal((await giveBack(999999, items)).status, 404);
});

test('thu chi, tổng kết ngày và chốt quỹ', { skip }, async () => {
  await resetTestDb();
  const [admin, staff, user] = [app.ids.admin, app.ids.staff, app.ids.user];
  for (const [id, role] of [[admin, 'admin'], [staff, 'staff'], [user, 'user']]) {
    await app.query('INSERT INTO users(id,full_name,email,password,role) VALUES(?,?,?,?,?)', [id, role, `${role}@test.local`, 'x', role]);
  }
  const id = await addProduct(app.query, { name: 'Tổng kết', lots: [{ lot: 'A', days: 200, qty: 100 }] });
  const cash = await sell([line(id, 5)]);
  await sell([line(id, 3)], { payment_method: 'QR_TRANSFER' });
  const voided = await sell([line(id, 1)]);
  await post(`/api/pos/sales/${voided.id}/void`, undefined, 'admin');
  const [item] = (await detailOf(cash.id)).items;
  await giveBack(cash.id, [{ order_detail_id: item.id, quantity: 1, restock: true }]);

  const income = await post('/api/pos/cash', { type: 'IN', method: 'CASH', amount: 100000, category: 'Thu khác' });
  assert.equal(income.status, 200);
  await post('/api/pos/cash', { type: 'OUT', method: 'CASH', amount: 30000, category: 'Mua túi', note: 'túi nilon' });
  const wrong = await post('/api/pos/cash', { type: 'OUT', method: 'CASH', amount: 5000, category: 'Nhầm' });
  assert.equal((await post(`/api/pos/cash/${wrong.data.id}/void`, undefined, 'staff')).status, 403);
  assert.equal((await post(`/api/pos/cash/${wrong.data.id}/void`, undefined, 'admin')).status, 200);
  for (const bad of [{ type: 'X', method: 'CASH', amount: 1, category: 'a' }, { type: 'IN', method: 'CASH', amount: 0, category: 'a' }, { type: 'IN', method: 'CASH', amount: 1, category: '' }]) {
    assert.equal((await post('/api/pos/cash', bad)).status, 422);
  }
  const book = (await get(`/api/pos/cash?date=${today()}`)).data;
  assert.equal(book.entries.length, 3);

  const summary = (await get(`/api/pos/summary?date=${today()}`)).data;
  assert.deepEqual(summary.sales, { count: 2, total: 80000, cash: 50000, transfer: 30000, discount: 0 });
  assert.deepEqual(summary.returns, { count: 1, total: 10000, cash: 10000, transfer: 0 });
  assert.deepEqual([summary.cash_in, summary.cash_out, summary.voided_count], [100000, 30000, 1]);
  assert.equal(summary.expected_cash_change, 110000); // 50.000 − 10.000 + 100.000 − 30.000

  const closing = await post('/api/pos/closings', { opening_cash: 500000, counted_cash: 600000 });
  assert.deepEqual([closing.data.expected_cash, closing.data.difference], [610000, -10000]);
  assert.equal((await get(`/api/pos/summary?date=${today()}`)).data.closing.difference, -10000);
  assert.equal((await post('/api/pos/closings', { opening_cash: -1, counted_cash: 0 })).status, 422);

  const overview = (await get('/api/pos/overview')).data;
  assert.equal(overview.today.sales.total, 80000);
  assert.equal(overview.last7.length, 7);
  assert.deepEqual(overview.last7.at(-1), { date: today(), total: 70000 });
  const stats = (await get('/api/statistics/dashboard', 'admin')).data;
  assert.equal(Number(stats.revenue.total), 70000); // doanh thu đã trừ tiền hoàn
});

test('đơn cần kiểm tra xem được mọi ngày; tìm theo mã; lọc đơn web', { skip }, async () => {
  const id = await addProduct(app.query, { name: 'Thiếu cũ', lots: [] });
  const old = await sell([line(id, 1)], { sold_at: new Date(Date.now() - 3 * 86400000).toISOString(), receipt_code: 'CU-001' });
  assert.ok((await get('/api/pos/sales?needs_review=1')).data.some((o) => o.id === old.id));
  assert.deepEqual((await get('/api/pos/sales?q=CU-001')).data.map((o) => o.id), [old.id]);
  assert.deepEqual((await get('/api/orders?channel=WEB')).data, []);
});

test('danh mục quầy có nhóm hàng và cờ theo dõi hạn', { skip }, async () => {
  const product = (await get('/api/pos/catalog')).data.products[0];
  for (const key of ['category_name', 'track_expiry', 'stock']) assert.ok(key in product, key);
});
