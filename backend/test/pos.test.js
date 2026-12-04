import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { addProduct, resetTestDb, skip, startTestApp } from './helpers/db.js';
import { internalBarcode } from '../src/utils/counter.js';

let app;

before(async () => {
  if (skip) return;
  await resetTestDb();
  app = await startTestApp();
});
after(async () => { if (app) await app.close(); });

const saleBody = (items, patch = {}) => ({
  client_uuid: randomUUID(),
  receipt_code: 'MAA-0512-001',
  sold_at: new Date().toISOString(),
  payment_method: 'CASH',
  discount_amount: 0,
  items,
  ...patch
});
const line = (productId, patch = {}) => ({ product_id: productId, unit_id: null, unit_name: 'Sản phẩm', unit_factor: 1, quantity: 1, unit_price: 10000, ...patch });
const sell = (body, as = 'staff') => app.call('POST', '/api/pos/sales', { as, body });
const remaining = async (productId) => (await app.query('SELECT lot_number, remaining FROM product_batches WHERE product_id=? ORDER BY id', [productId])).map((r) => r.remaining);
const stockOf = async (productId) => (await app.query('SELECT stock FROM products WHERE id=?', [productId]))[0].stock;

test('khách không phải nhân viên không dùng được API quầy', { skip }, async () => {
  assert.equal((await app.call('GET', '/api/pos/catalog', { as: 'user' })).status, 403);
  assert.equal((await sell(saleBody([]), 'user')).status, 403);
});

test('danh mục quầy gồm hàng chỉ bán tại quầy, đơn vị mặc định và lô còn hạn', { skip }, async () => {
  const id = await addProduct(app.query, { name: 'Bỉm chỉ tại quầy', price: 50000, sellOnline: 0, lots: [{ lot: 'OLD', days: -1, qty: 3 }, { lot: 'OK', days: 200, qty: 8 }] });
  const res = await app.call('GET', '/api/pos/catalog', { as: 'staff' });
  assert.equal(res.status, 200);
  const product = res.data.products.find((p) => p.id === id);
  assert.deepEqual(product.units, [{ id: null, name: 'Sản phẩm', factor: 1, barcode: internalBarcode(id), price: 50000 }]);
  assert.deepEqual(product.batches.map((b) => b.lot_number), ['OK']);
});

test('bán một Lốc 4 trừ bốn đơn vị và lưu đơn hoàn thành', { skip }, async () => {
  const id = await addProduct(app.query, { name: 'Sữa hộp', lots: [{ lot: 'A', days: 200, qty: 10 }] });
  const unit = await app.query('INSERT INTO product_units(product_id,name,factor,barcode,price) VALUES(?,?,?,?,?)', [id, 'Lốc', 4, '8930000000001', 38000]);
  const res = await sell(saleBody([line(id, { unit_id: unit.insertId, unit_name: 'Lốc', unit_factor: 4, unit_price: 38000 })], { discount_amount: 3000 }));
  assert.equal(res.status, 200);
  assert.equal(res.data.total_amount, 35000);
  assert.equal(res.data.needs_review, false);
  assert.deepEqual(res.data.shortages, []);
  assert.deepEqual(await remaining(id), [6]);
  assert.equal(await stockOf(id), 6);
  const [order] = await app.query('SELECT * FROM orders WHERE id=?', [res.data.id]);
  assert.deepEqual(
    [order.channel, order.order_status, order.payment_status, order.payment_method, order.user_id, order.staff_id, Number(order.total_amount), Number(order.discount_amount)],
    ['POS', 'COMPLETED', 'PAID', 'CASH', null, app.ids.staff, 35000, 3000]
  );
  const [detail] = await app.query('SELECT od.quantity, od.unit_name, od.unit_factor, odb.quantity AS base FROM order_details od JOIN order_detail_batches odb ON odb.order_detail_id=od.id WHERE od.order_id=?', [res.data.id]);
  assert.deepEqual([detail.quantity, detail.unit_name, detail.unit_factor, detail.base], [1, 'Lốc', 4, 4]);
});

test('gửi lại cùng client_uuid chỉ tạo một đơn và trừ kho một lần', { skip }, async () => {
  const id = await addProduct(app.query, { name: 'Gửi lại', lots: [{ lot: 'A', days: 200, qty: 10 }] });
  const body = saleBody([line(id)]);
  const [a, b] = await Promise.all([sell(body), sell(body)]);
  const c = await sell(body);
  assert.deepEqual([a.status, b.status, c.status], [200, 200, 200]);
  assert.equal(new Set([a.data.id, b.data.id, c.data.id]).size, 1);
  assert.equal(c.data.duplicate, true);
  assert.deepEqual(await remaining(id), [9]);
});

test('hai quầy cùng bán hộp cuối: nhận cả hai, ghi một lệch kho, không âm', { skip }, async () => {
  const id = await addProduct(app.query, { name: 'Hộp cuối', lots: [{ lot: 'A', days: 200, qty: 1 }] });
  const results = await Promise.all([sell(saleBody([line(id)])), sell(saleBody([line(id)]))]);
  assert.deepEqual(results.map((r) => r.status), [200, 200]);
  assert.equal(results.filter((r) => r.data.needs_review).length, 1);
  assert.deepEqual(await remaining(id), [0]);
  const issues = await app.query('SELECT * FROM stock_issues WHERE product_id=?', [id]);
  assert.deepEqual(issues.map((i) => i.missing_quantity), [1]);
});

test('giá thu khác giá hiện tại thì giữ giá đã thu và đánh dấu cần kiểm tra', { skip }, async () => {
  const id = await addProduct(app.query, { name: 'Lệch giá', price: 12000, lots: [{ lot: 'A', days: 200, qty: 5 }] });
  const res = await sell(saleBody([line(id, { unit_price: 10000 })]));
  assert.equal(res.data.total_amount, 10000);
  assert.equal(res.data.needs_review, true);
});

test('đơn sai bị 422 và không trừ kho', { skip }, async () => {
  const id = await addProduct(app.query, { name: 'Sai đơn', lots: [{ lot: 'A', days: 200, qty: 5 }] });
  for (const body of [saleBody([line(id)], { client_uuid: 'x' }), saleBody([line(id), line(999999)]), saleBody([line(id, { quantity: -1 })])]) {
    assert.equal((await sell(body)).status, 422);
  }
  assert.deepEqual(await remaining(id), [5]);
});

test('danh sách đơn quầy theo ngày và lọc đơn cần kiểm tra', { skip }, async () => {
  const id = await addProduct(app.query, { name: 'Danh sách', lots: [{ lot: 'A', days: 200, qty: 1 }] });
  const sold = await sell(saleBody([line(id, { quantity: 2 })]));
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
  const res = await app.call('GET', `/api/pos/sales?date=${today}&needs_review=1`, { as: 'staff' });
  const order = res.data.find((o) => o.id === sold.data.id);
  assert.equal(order.items[0].product_name, 'Danh sách');
  assert.deepEqual(order.issues.map((i) => i.missing_quantity), [1]);
  assert.ok(res.data.every((o) => o.needs_review === 1));
  assert.deepEqual((await app.call('GET', '/api/pos/sales?date=2020-01-01', { as: 'staff' })).data, []);
});

test('chỉ admin hủy được đơn quầy trong ngày, hàng về đúng lô', { skip }, async () => {
  const id = await addProduct(app.query, { name: 'Hủy đơn', lots: [{ lot: 'A', days: 200, qty: 2 }] });
  const sold = await sell(saleBody([line(id, { quantity: 3 })]));
  const path = `/api/pos/sales/${sold.data.id}/void`;
  assert.equal((await app.call('PUT', `/api/orders/${sold.data.id}/status`, { as: 'admin', body: { payment_status: 'UNPAID' } })).status, 400);
  assert.equal((await app.call('POST', path, { as: 'staff' })).status, 403);
  assert.equal((await app.call('POST', path, { as: 'admin' })).status, 200);
  assert.deepEqual(await remaining(id), [2]);
  const [order] = await app.query('SELECT order_status, payment_status, cancel_reason, needs_review FROM orders WHERE id=?', [sold.data.id]);
  assert.deepEqual(order, { order_status: 'CANCELLED', payment_status: 'UNPAID', cancel_reason: 'STORE', needs_review: 0 });
  const [issue] = await app.query('SELECT resolved_by FROM stock_issues WHERE order_id=?', [sold.data.id]);
  assert.equal(issue.resolved_by, app.ids.admin);
  assert.equal((await app.call('POST', path, { as: 'admin' })).status, 400);

  const old = await sell(saleBody([line(id)], { sold_at: new Date(Date.now() - 2 * 86400000).toISOString() }));
  assert.equal((await app.call('POST', `/api/pos/sales/${old.data.id}/void`, { as: 'admin' })).status, 400);
});

test('admin xác nhận đã xử lý lệch kho', { skip }, async () => {
  const id = await addProduct(app.query, { name: 'Xử lý lệch', lots: [] });
  const sold = await sell(saleBody([line(id)]));
  const [issue] = await app.query('SELECT id FROM stock_issues WHERE order_id=?', [sold.data.id]);
  const path = `/api/pos/stock-issues/${issue.id}/resolve`;
  assert.equal((await app.call('POST', path, { as: 'staff', body: { note: 'đã đếm lại' } })).status, 403);
  assert.equal((await app.call('POST', path, { as: 'admin', body: { note: 'đã đếm lại' } })).status, 200);
  const [order] = await app.query('SELECT needs_review FROM orders WHERE id=?', [sold.data.id]);
  assert.equal(order.needs_review, 0);
});

test('đơn vị lẻ chưa có mã vạch nhà sản xuất thì quầy dùng mã nội bộ, thùng thì không', { skip }, async () => {
  const id = await addProduct(app.query, { name: 'Sữa chưa nhập mã', lots: [{ lot: 'A', days: 200, qty: 10 }] });
  await app.query('INSERT INTO product_units(product_id,name,factor,barcode,price) VALUES(?,?,?,?,?),(?,?,?,?,?)', [id, 'Hộp', 1, null, 10000, id, 'Thùng', 48, null, 450000]);
  const product = (await app.call('GET', '/api/pos/catalog', { as: 'staff' })).data.products.find((p) => p.id === id);
  assert.deepEqual(product.units.map((u) => u.barcode), [internalBarcode(id), null]);
});
