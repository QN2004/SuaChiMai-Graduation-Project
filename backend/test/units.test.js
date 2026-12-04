import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { addProduct, resetTestDb, skip, startTestApp } from './helpers/db.js';

let app;
let milk;
let other;

before(async () => {
  if (skip) return;
  await resetTestDb();
  app = await startTestApp();
  milk = await addProduct(app.query, { name: 'Sữa hộp 180ml' });
  other = await addProduct(app.query, { name: 'Sữa khác' });
});
after(async () => { if (app) await app.close(); });

const unit = (name, factor, barcode, price) => ({ name, factor, barcode, price });
const full = [unit('Hộp', 1, '0893500000001', 9000), unit('Lốc', 4, '8935000000004', 35000), unit('Thùng', 48, null, 400000)];
const save = (id, units, as = 'admin') => app.call('PUT', `/api/products/${id}/units`, { as, body: { units } });
const read = async (id) => (await app.call('GET', `/api/products/${id}/units`, { as: 'staff' })).data;
const plain = (units) => units.map(({ name, factor, barcode, price }) => ({ name, factor, barcode, price }));

test('lưu ba đơn vị rồi đọc lại đúng, giữ số 0 đầu mã vạch', { skip }, async () => {
  assert.equal((await save(milk, full)).status, 200);
  assert.deepEqual(plain(await read(milk)), full);
});

test('lưu lại giữ nguyên id đơn vị cũ, bỏ đơn vị bị xóa, đổi được mã giữa hai đơn vị', { skip }, async () => {
  const before = await read(milk);
  const res = await save(milk, [unit('Hộp', 1, '8935000000004', 9500), unit('Lốc', 4, '0893500000001', 35000)]);
  assert.equal(res.status, 200);
  const now = await read(milk);
  assert.deepEqual(now.map((u) => u.id), before.slice(0, 2).map((u) => u.id));
  assert.deepEqual(now.map((u) => u.barcode), ['8935000000004', '0893500000001']);
  await save(milk, full);
});

test('mã vạch đã thuộc sản phẩm khác bị 409 và nêu tên sản phẩm', { skip }, async () => {
  const res = await save(other, [unit('Hộp', 1, '8935000000004', 1000)]);
  assert.equal(res.status, 409);
  assert.equal(res.message, 'Mã vạch 8935000000004 đã dùng cho Sữa hộp 180ml');
  assert.deepEqual(await read(other), []);
});

test('dữ liệu sai bị 422 và danh sách cũ còn nguyên', { skip }, async () => {
  const bad = [
    [unit('Hộp', 0, null, 1)], [unit('Hộp', 1.5, null, 1)], [unit('Hộp', 1, null, -1)], [unit(' ', 1, null, 1)],
    [unit('Hộp', 1, null, 1), unit('hộp', 4, null, 1)],
    [unit('Hộp', 1, '111111', 1), unit('Lốc', 4, '111111', 1)],
    'không phải danh sách'
  ];
  for (const units of bad) assert.equal((await save(milk, units)).status, 422, JSON.stringify(units));
  assert.deepEqual(plain(await read(milk)), full);
});

test('chỉ admin sửa đơn vị, khách không xem được', { skip }, async () => {
  assert.equal((await save(milk, [], 'staff')).status, 403);
  assert.equal((await app.call('GET', `/api/products/${milk}/units`, { as: 'user' })).status, 403);
  assert.equal((await save(999999, [])).status, 404);
});

test('mã vừa lưu bán được ở quầy; xóa hết đơn vị thì quầy dùng lại đơn vị mặc định', { skip }, async () => {
  const find = async () => (await app.call('GET', '/api/pos/catalog', { as: 'staff' })).data.products.find((p) => p.id === milk);
  assert.deepEqual((await find()).units.map((u) => u.barcode), ['0893500000001', '8935000000004', null]);
  await save(milk, []);
  assert.deepEqual((await find()).units.map((u) => [u.id, u.name]), [[null, 'Sản phẩm']]);
});
