import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { addProduct, resetTestDb, skip, startTestApp } from './helpers/db.js';

let app;
const ids = {};
before(async () => {
  if (skip) return;
  await resetTestDb();
  app = await startTestApp();
  const add = async (key, name, label, price, qty = 5) => {
    ids[key] = await addProduct(app.query, { name, price, usageDays: 5, lots: [{ lot: 'A', days: 300, qty }] });
    if (label) await app.query('UPDATE products SET variant_group=?, variant_label=?, diaper_size=?, is_featured=1 WHERE id=?', ['Tã thử', label, label, ids[key]]);
  };
  await add('m', 'Tã thử size M', 'M', 200000);
  await add('l', 'Tã thử size L', 'L', 300000, 0);
  await add('s', 'Tã thử size S', 'S', 100000);
  await add('solo', 'Sữa một cỡ', null, 150000);
});
after(async () => { if (app) await app.close(); });

test('danh sách web gộp các size thành một sản phẩm và đếm theo dòng', { skip }, async () => {
  const res = await app.call('GET', '/api/products?limit=1');
  assert.equal(res.data.total, 2);
  assert.equal(res.data.items.length, 1);
  const page2 = await app.call('GET', '/api/products?limit=1&page=2');
  const all = [...res.data.items, ...page2.data.items];
  const group = all.find((p) => p.variant_group === 'Tã thử');
  assert.deepEqual(group.variants.map((v) => v.label), ['S', 'M', 'L']);
});

test('lọc theo giá chọn đại diện trong các size khớp nhưng vẫn cho chọn đủ size', { skip }, async () => {
  const res = await app.call('GET', '/api/products?maxPrice=100000');
  assert.deepEqual(res.data.items.map((p) => p.id), [ids.s]);
  assert.equal(res.data.items[0].variants.length, 3);
});

test('trang chi tiết trả các size cùng dòng, sản phẩm liên quan không lặp lại dòng đó', { skip }, async () => {
  const [{ slug }] = await app.query('SELECT slug FROM products WHERE id=?', [ids.m]);
  const res = await app.call('GET', `/api/products/slug/${slug}`);
  assert.deepEqual(res.data.product.variants.map((v) => [v.label, v.id, v.stock]), [['S', ids.s, 5], ['M', ids.m, 5], ['L', ids.l, 0]]);
  assert.ok(res.data.related.every((p) => p.variant_group !== 'Tã thử'));
});

test('mỗi size trong danh sách có đủ tên, giá, tồn và thông tin lô để thêm giỏ ngay trên thẻ', { skip }, async () => {
  const res = await app.call('GET', '/api/products');
  const small = res.data.items.find((p) => p.variant_group === 'Tã thử').variants[0];
  assert.deepEqual([small.id, small.name, Number(small.price), small.stock, small.usage_days], [ids.s, 'Tã thử size S', 100000, 5, 5]);
  assert.ok(small.next_expiry_date);
  assert.equal(small.near_expiry_discount, null);
});

test('mục nổi bật cũng gộp theo dòng', { skip }, async () => {
  const res = await app.call('GET', '/api/products/featured');
  assert.equal(res.data.filter((p) => p.variant_group === 'Tã thử').length, 1);
});
