import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { addProduct, resetTestDb, skip, startTestApp } from './helpers/db.js';

let app;
const ids = {};
before(async () => {
  if (skip) return;
  await resetTestDb();
  app = await startTestApp();
  const add = (name, patch = {}) => addProduct(app.query, { name, price: 100000, usageDays: 5, lots: [{ lot: 'A', days: 300, qty: 5 }], ...patch });
  ids.sale = await add('Giảm giá niêm yết');
  ids.clearance = await add('Xả lô cận date', { lots: [{ lot: 'CD', days: 15, qty: 5 }] });
  ids.normal = await add('Giá thường');
  ids.counterOnly = await add('Chỉ tại quầy giảm giá', { sellOnline: 0 });
  ids.units = await add('Có đơn vị riêng');
  await app.query('UPDATE products SET sale_price=80000 WHERE id IN (?,?,?)', [ids.sale, ids.counterOnly, ids.units]);
  await app.query('UPDATE product_batches SET discount_percent=30 WHERE product_id=?', [ids.clearance]);
  await app.query("INSERT INTO product_units(product_id,name,factor,price) VALUES(?, 'Hộp', 1, 100000)", [ids.units]);
});
after(async () => { if (app) await app.close(); });

test('web lọc hàng đang giảm: giá khuyến mãi hoặc lô cận date đang xả, không gồm hàng chỉ bán tại quầy', { skip }, async () => {
  const res = await app.call('GET', '/api/products?onSale=1');
  assert.deepEqual(res.data.items.map((p) => p.id).sort((a, b) => a - b), [ids.sale, ids.clearance, ids.units]);
  assert.equal(res.data.total, 3);
  assert.equal((await app.call('GET', '/api/products')).data.total, 4);
});

test('web không có hàng nào giảm thì trả danh sách rỗng, không phải tất cả', { skip }, async () => {
  const res = await app.call('GET', '/api/products?onSale=1&q=Giá thường');
  assert.deepEqual([res.data.items, res.data.total], [[], 0]);
});

test('danh mục quầy cho biết giảm giá', { skip }, async () => {
  const products = (await app.call('GET', '/api/pos/catalog', { as: 'staff' })).data.products;
  const pick = (id) => {
    const p = products.find((item) => item.id === id);
    return [p.sale_percent, p.original_price, p.clearance_percent];
  };
  assert.deepEqual(pick(ids.sale), [20, 100000, null]);
  assert.deepEqual(pick(ids.clearance), [null, null, 30]);
  assert.deepEqual(pick(ids.normal), [null, null, null]);
  assert.deepEqual(pick(ids.counterOnly), [20, 100000, null]);
  // Quầy thu theo giá của từng đơn vị đã khai, giá khuyến mãi của sản phẩm không áp vào.
  assert.deepEqual(pick(ids.units), [null, null, null]);
});
