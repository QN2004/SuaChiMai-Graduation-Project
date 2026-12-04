import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { addProduct, resetTestDb, skip, startTestApp } from './helpers/db.js';

let app;
let web;
let counterOnly;
before(async () => {
  if (skip) return;
  await resetTestDb();
  app = await startTestApp();
  web = await addProduct(app.query, { name: 'Sua web', lots: [{ lot: 'A', days: 300, qty: 5 }] });
  counterOnly = await addProduct(app.query, { name: 'Bim tai quay', sellOnline: 0, lots: [{ lot: 'K', days: null, qty: 7 }] });
  await app.query("INSERT INTO categories(id,name) VALUES(1,'c')");
  await app.query('UPDATE products SET category_id=1, is_featured=1');
});
after(() => app?.close());

const order = (productId) => ({ customer_name: 'A', phone: '09', address: 'x', items: [{ product_id: productId, quantity: 1 }] });

test('nhân viên xử lý được đơn nhưng không vào được phần quản trị', { skip }, async () => {
  assert.equal((await app.call('GET', '/api/orders', { as: 'staff' })).status, 200);
  assert.equal((await app.call('GET', '/api/batches', { as: 'staff' })).status, 200);
  assert.equal((await app.call('GET', '/api/orders', { as: 'user' })).status, 403);
  assert.equal((await app.call('GET', '/api/statistics/dashboard', { as: 'staff' })).status, 403);
  assert.equal((await app.call('POST', '/api/products', { as: 'staff', body: { name: 'x', price: 1 } })).status, 403);
  assert.equal((await app.call('GET', '/api/users', { as: 'staff' })).status, 403);

  const placed = await app.call('POST', '/api/orders', { as: 'user', body: order(web) });
  assert.equal((await app.call('GET', `/api/orders/${placed.data.id}`, { as: 'staff' })).status, 200);
  const moved = await app.call('PUT', `/api/orders/${placed.data.id}/status`, { as: 'staff', body: { order_status: 'CONFIRMED' } });
  assert.equal(moved.status, 200);
});

test('admin tạo, liệt kê và khóa nhân viên; đăng ký công khai không thành nhân viên', { skip }, async () => {
  const body = { full_name: 'Thu ngân', email: 'tn@test.local', phone: '0900', password: '123456' };
  assert.equal((await app.call('POST', '/api/users/staff', { as: 'staff', body })).status, 403);
  const created = await app.call('POST', '/api/users/staff', { as: 'admin', body });
  assert.equal(created.status, 200);
  assert.equal((await app.call('POST', '/api/users/staff', { as: 'admin', body })).status, 409);
  assert.equal((await app.call('POST', '/api/users/staff', { as: 'admin', body: { ...body, email: 'b@test.local', password: '123' } })).status, 422);
  const login = await app.call('POST', '/api/auth/login', { body: { email: body.email, password: body.password } });
  assert.equal(login.data.user.role, 'staff');
  const list = await app.call('GET', '/api/users?role=staff', { as: 'admin' });
  assert.ok(list.data.some((u) => u.email === body.email));
  assert.ok((await app.call('GET', '/api/users', { as: 'admin' })).data.every((u) => u.role === 'user'));
  await app.call('PUT', `/api/users/${created.data.id}/status`, { as: 'admin', body: { status: 0 } });
  assert.equal((await app.call('POST', '/api/auth/login', { body: { email: body.email, password: body.password } })).status, 403);

  await app.call('POST', '/api/auth/register', { body: { ...body, email: 'kh@test.local', role: 'staff' } });
  const [row] = await app.query("SELECT role FROM users WHERE email='kh@test.local'");
  assert.equal(row.role, 'user');
});

test('hàng chỉ bán tại quầy không xuất hiện và không đặt được trên web', { skip }, async () => {
  const has = (list) => list.some((p) => p.id === counterOnly);
  assert.equal(has((await app.call('GET', '/api/products')).data.items), false);
  for (const path of ['/api/products/featured', '/api/products/latest', '/api/products/best-selling']) {
    assert.equal(has((await app.call('GET', path)).data), false, path);
  }
  const [row] = await app.query('SELECT slug FROM products WHERE id=?', [counterOnly]);
  assert.equal((await app.call('GET', `/api/products/${counterOnly}`)).status, 404);
  assert.equal((await app.call('GET', `/api/products/slug/${row.slug}`)).status, 404);
  const related = (await app.call('GET', `/api/products/slug/${(await app.query('SELECT slug FROM products WHERE id=?', [web]))[0].slug}`)).data.related;
  assert.equal(has(related), false);
  const placed = await app.call('POST', '/api/orders', { as: 'user', body: order(counterOnly) });
  assert.equal(placed.status, 400);
  assert.match(placed.message, /Bim tai quay/);
  const preview = await app.call('POST', '/api/orders/preview', { body: { items: [{ product_id: counterOnly, quantity: 1 }] } });
  assert.match(preview.data.problems[0].message, /Bim tai quay/);
});

test('lô không có hạn được tính vào tồn, đơn web thiếu địa chỉ bị từ chối', { skip }, async () => {
  const [row] = await app.query('SELECT stock FROM products WHERE id=?', [counterOnly]);
  assert.equal(row.stock, 7);
  const batch = await app.call('POST', '/api/batches', { as: 'staff', body: { product_id: counterOnly, lot_number: 'K2', quantity: 3 } });
  assert.equal(batch.status, 200);
  assert.equal((await app.call('POST', '/api/batches', { as: 'staff', body: { product_id: web, lot_number: 'N', quantity: 3 } })).status, 422);
  const missing = await app.call('POST', '/api/orders', { as: 'user', body: { items: [{ product_id: web, quantity: 1 }] } });
  assert.equal(missing.status, 422);
});
