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

// Lô CD cận date (còn 15 ngày trên vòng đời 115) được duyệt giảm 30%, lô A còn xa hạn.
const withClearance = async (name, lots = [{ lot: 'CD', days: 15, qty: 2 }, { lot: 'A', days: 300, qty: 9 }]) => {
  const id = await addProduct(app.query, { name, price: 100000, usageDays: 5, lots });
  await app.query('UPDATE product_batches SET discount_percent=30 WHERE product_id=?', [id]);
  return id;
};
const saleBody = (items, patch = {}) => ({
  client_uuid: randomUUID(), receipt_code: 'MCD-0512-001', sold_at: new Date().toISOString(),
  payment_method: 'CASH', discount_amount: 0, items, ...patch
});
const line = (productId, patch = {}) => ({ product_id: productId, unit_id: null, unit_name: 'Sản phẩm', unit_factor: 1, quantity: 1, unit_price: 100000, ...patch });
const sell = (body) => app.call('POST', '/api/pos/sales', { as: 'staff', body });
const detailsOf = (orderId) => app.query('SELECT id, price, quantity, total_price FROM order_details WHERE order_id=? ORDER BY id', [orderId]);

test('danh mục quầy gắn mức giảm cho lô đang cận date, kể cả lô web đã ngừng bán', { skip }, async () => {
  const id = await withClearance('Mức giảm theo lô', [{ lot: 'NGAN', days: 8, qty: 1 }, { lot: 'CD', days: 15, qty: 1 }, { lot: 'A', days: 300, qty: 1 }]);
  const products = (await app.call('GET', '/api/pos/catalog', { as: 'staff' })).data.products;
  const product = products.find((p) => p.id === id);
  assert.deepEqual(product.batches.map((b) => [b.lot_number, b.discount_percent]), [['NGAN', 30], ['CD', 30], ['A', null]]);
  assert.equal(product.clearance_percent, 30);
});

test('bán quầy trừ giá đúng phần hàng lấy từ lô cận date', { skip }, async () => {
  const id = await withClearance('Trừ như web');
  const res = await sell(saleBody([line(id, { quantity: 3, clearance_discount: 60000 })]));
  assert.equal(res.status, 200);
  assert.deepEqual([res.data.total_amount, res.data.needs_review], [240000, false]);
  const [detail] = await detailsOf(res.data.id);
  assert.deepEqual([Number(detail.price), detail.quantity, Number(detail.total_price)], [100000, 3, 240000]);
});

test('đơn vị Lốc chỉ được giảm trên số hộp thuộc lô cận date', { skip }, async () => {
  const id = await withClearance('Lốc lẫn lô');
  const unit = await app.query("INSERT INTO product_units(product_id,name,factor,price) VALUES(?, 'Lốc', 4, 380000)", [id]);
  const res = await sell(saleBody([line(id, { unit_id: unit.insertId, unit_name: 'Lốc', unit_factor: 4, unit_price: 380000, clearance_discount: 57000 })]));
  assert.deepEqual([res.data.total_amount, res.data.needs_review], [323000, false]);
});

test('máy quầy tính giảm lệch với máy chủ: giữ số đã thu, đánh dấu cần kiểm tra', { skip }, async () => {
  const id = await withClearance('Danh mục cũ');
  const res = await sell(saleBody([line(id)]));
  assert.deepEqual([res.status, res.data.total_amount, res.data.needs_review], [200, 100000, true]);
});

test('mức giảm lớn hơn tiền dòng hàng bị từ chối', { skip }, async () => {
  const id = await withClearance('Giảm quá tay');
  const res = await sell(saleBody([line(id, { clearance_discount: 100001 })]));
  assert.equal(res.status >= 400 && res.status < 500, true);
});

test('trả hàng đã giảm cận date chỉ hoàn số tiền thực thu', { skip }, async () => {
  const id = await withClearance('Trả hàng giảm');
  const res = await sell(saleBody([line(id, { quantity: 3, clearance_discount: 60000 })]));
  const [detail] = await detailsOf(res.data.id);
  const back = (quantity) => app.call('POST', `/api/pos/sales/${res.data.id}/returns`, {
    as: 'staff', body: { client_uuid: randomUUID(), refund_method: 'CASH', items: [{ order_detail_id: detail.id, quantity }] }
  });
  assert.equal((await back(1)).data.refund_amount, 80000);
  assert.equal((await back(2)).data.refund_amount, 160000);
});
