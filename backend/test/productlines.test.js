import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { addProduct, resetTestDb, skip, startTestApp } from './helpers/db.js';

let app;
before(async () => {
  if (skip) return;
  await resetTestDb();
  app = await startTestApp();
});
after(async () => { if (app) await app.close(); });

const shared = { name: 'Tã thử nghiệm', audience: 'OTHER', origin: 'Nhật Bản', description: 'Mô tả chung', is_featured: 0 };
const sizes = [
  { label: 'S', price: 100000, sale_price: '', diaper_size: 'S', fit_min_kg: 4, fit_max_kg: 8, usage_days: 10, image: '/a.jpg' },
  { label: 'M', price: 120000, sale_price: 110000, diaper_size: 'M', fit_min_kg: 6, fit_max_kg: 11, usage_days: 8, image: '/b.jpg' }
];
const rowsOf = (group) => app.query('SELECT * FROM products WHERE variant_group=? ORDER BY id', [group]);
const create = async (name, list = sizes) => {
  const res = await app.call('POST', '/api/products/lines', { as: 'admin', body: { ...shared, name, sizes: list } });
  assert.equal(res.status, 200, res.message);
  return res.data.ids;
};
const asSizes = (rows) => rows.map((r) => ({ id: r.id, label: r.variant_label, price: Number(r.price), sale_price: r.sale_price, usage_days: r.usage_days, image: r.image }));
const save = (id, body) => app.call('PUT', `/api/products/lines/${id}`, { as: 'admin', body });

test('tạo một sản phẩm nhiều size: thông tin chung nhập một lần, giá riêng từng size', { skip }, async () => {
  const ids = await create('Tã A');
  const rows = await rowsOf('Tã A');
  assert.deepEqual(rows.map((r) => r.id), ids);
  assert.deepEqual(rows.map((r) => [r.name, r.variant_label, Number(r.price), r.sale_price && Number(r.sale_price), r.diaper_size, r.image]), [
    ['Tã A S', 'S', 100000, null, 'S', '/a.jpg'],
    ['Tã A M', 'M', 120000, 110000, 'M', '/b.jpg']
  ]);
  assert.ok(rows.every((r) => r.description === 'Mô tả chung' && r.origin === 'Nhật Bản' && r.audience === 'OTHER'));
  assert.equal(new Set(rows.map((r) => r.slug)).size, 2);
});

test('chỉ quản trị được lưu sản phẩm nhiều size', { skip }, async () => {
  const res = await app.call('POST', '/api/products/lines', { as: 'staff', body: { ...shared, name: 'Tã X', sizes } });
  assert.equal(res.status, 403);
});

test('sửa thông tin chung áp cho mọi size, giữ tên và đường dẫn cũ, thêm được size mới', { skip }, async () => {
  const [first] = await create('Tã B');
  await app.query("UPDATE products SET name='Tã B size S 58 miếng', slug='ta-b-s' WHERE id=?", [first]);
  const list = asSizes(await rowsOf('Tã B'));
  list[1].price = 130000;
  const res = await save(first, { ...shared, name: 'Tã B', description: 'Mô tả mới', sizes: [...list, { label: 'L', price: 140000 }] });
  assert.equal(res.status, 200, res.message);
  const rows = await rowsOf('Tã B');
  assert.deepEqual(rows.map((r) => [r.name, Number(r.price), r.description]), [
    ['Tã B size S 58 miếng', 100000, 'Mô tả mới'],
    ['Tã B M', 130000, 'Mô tả mới'],
    ['Tã B L', 140000, 'Mô tả mới']
  ]);
  assert.equal(rows[0].slug, 'ta-b-s');
});

test('đổi tên sản phẩm thì tên mọi size đổi theo', { skip }, async () => {
  const [first] = await create('Tã C');
  const res = await save(first, { ...shared, name: 'Tã C mới', sizes: asSizes(await rowsOf('Tã C')) });
  assert.equal(res.status, 200, res.message);
  assert.deepEqual((await rowsOf('Tã C mới')).map((r) => r.name), ['Tã C mới S', 'Tã C mới M']);
  assert.equal((await rowsOf('Tã C')).length, 0);
});

test('bỏ một size chưa phát sinh gì thì xóa size đó', { skip }, async () => {
  const [first] = await create('Tã D');
  const res = await save(first, { ...shared, name: 'Tã D', sizes: asSizes(await rowsOf('Tã D')).slice(0, 1) });
  assert.equal(res.status, 200, res.message);
  assert.deepEqual((await rowsOf('Tã D')).map((r) => r.variant_label), ['S']);
});

test('không bỏ được size đã có lô hàng, và không đổi gì cả', { skip }, async () => {
  const [first, second] = await create('Tã E');
  await app.query("INSERT INTO product_batches(product_id,lot_number,expiry_date,quantity,remaining) VALUES(?, 'L1', CURDATE() + INTERVAL 300 DAY, 5, 5)", [second]);
  const res = await save(first, { ...shared, name: 'Tã E', description: 'Không được lưu', sizes: asSizes(await rowsOf('Tã E')).slice(0, 1) });
  assert.equal(res.status, 409);
  assert.match(res.message, /size M/i);
  const rows = await rowsOf('Tã E');
  assert.equal(rows.length, 2);
  assert.ok(rows.every((r) => r.description === 'Mô tả chung'));
});

test('chuyển sản phẩm một size thành nhiều size, size cũ giữ nguyên mã và tồn', { skip }, async () => {
  const id = await addProduct(app.query, { name: 'Sữa Z 400g', price: 200000, usageDays: 7, lots: [{ lot: 'A', days: 300, qty: 4 }] });
  const res = await save(id, { ...shared, audience: 'CHILD', name: 'Sữa Z', sizes: [{ id, label: '400g', price: 200000 }, { label: '800g', price: 380000 }] });
  assert.equal(res.status, 200, res.message);
  const rows = await rowsOf('Sữa Z');
  assert.deepEqual(rows.map((r) => [r.id === id, r.name, r.stock]), [[true, 'Sữa Z 400g', 4], [false, 'Sữa Z 800g', 0]]);
});

test('từ chối size trống, size trùng, tên trùng sản phẩm khác và mã của sản phẩm khác', { skip }, async () => {
  const [first] = await create('Tã F');
  const [other] = await create('Tã G');
  const post = (body) => app.call('POST', '/api/products/lines', { as: 'admin', body: { ...shared, ...body } });
  assert.equal((await post({ name: 'Tã H', sizes: [] })).status, 422);
  assert.equal((await post({ name: 'Tã H', sizes: [{ label: ' ', price: 1 }] })).status, 422);
  assert.equal((await post({ name: 'Tã H', sizes: [{ label: 'S', price: 1 }, { label: 's', price: 2 }] })).status, 422);
  assert.equal((await post({ name: 'Tã H', sizes: [{ label: 'S', price: '' }] })).status, 422);
  assert.equal((await post({ name: 'Tã F', sizes })).status, 409);
  assert.equal((await save(first, { ...shared, name: 'Tã F', sizes: [{ id: other, label: 'S', price: 1 }] })).status, 422);
  assert.equal((await rowsOf('Tã H')).length, 0);
});

test('xóa sản phẩm nhiều size thì xóa hết các size', { skip }, async () => {
  const [first] = await create('Tã I');
  const res = await app.call('DELETE', `/api/products/lines/${first}`, { as: 'admin' });
  assert.equal(res.status, 200, res.message);
  assert.equal((await rowsOf('Tã I')).length, 0);
});
