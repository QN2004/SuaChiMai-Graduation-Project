import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { addProduct, resetTestDb, skip, startTestApp } from './helpers/db.js';
import { createPresence } from '../src/services/presence.js';

process.env.STORE_OPEN = '00:00-24:00';
process.env.GUARD_GRACE_MS = '40';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const at = (hhmm) => Date.parse(`2026-12-05T${hhmm}:00+07:00`);

test('quầy mất liên lạc quá 1 phút trong giờ mở cửa thì web mới thận trọng', () => {
  let now = at('09:00');
  const presence = createPresence({ now: () => now, config: () => ({ open: '07:00-21:00', graceMs: 60000 }) });
  assert.equal(presence.cautious(), false); // chưa quầy nào từng kết nối: không chặn web
  const first = presence.join(() => {});
  const second = presence.join(() => {});
  first();
  now = at('09:10');
  assert.equal(presence.cautious(), false); // còn một máy
  second();
  now = at('09:10') + 59000;
  assert.equal(presence.cautious(), false);
  now = at('09:12');
  assert.equal(presence.cautious(), true);
  now = at('22:00');
  assert.equal(presence.cautious(), false); // ngoài giờ mở cửa
  now = at('09:12');
  presence.join(() => {});
  assert.equal(presence.cautious(), false);
});

test('tin đơn web mới được đẩy tới mọi quầy đang kết nối', () => {
  const presence = createPresence();
  const seen = [];
  const leave = presence.join((event, data) => seen.push([event, data]));
  presence.broadcast('web-order', { id: 1 });
  leave();
  presence.broadcast('web-order', { id: 2 });
  assert.deepEqual(seen, [['web-order', { id: 1 }]]);
});

let app;
before(async () => {
  if (skip) return;
  await resetTestDb();
  app = await startTestApp();
});
after(async () => { if (app) await app.close(); });

const saleBody = (productId, patch = {}) => ({
  client_uuid: randomUUID(), receipt_code: 'MOF-0512-001', sold_at: new Date().toISOString(), payment_method: 'CASH', discount_amount: 0,
  items: [{ product_id: productId, unit_id: null, unit_name: 'Sản phẩm', unit_factor: 1, quantity: 1, unit_price: 10000 }], ...patch
});
const webOrder = (productId, quantity = 1) => app.call('POST', '/api/orders', {
  as: 'user', body: { customer_name: 'Khách web', phone: '0900000000', address: 'Đại Lộc', items: [{ product_id: productId, quantity }] }
});
const stream = async () => {
  const controller = new AbortController();
  const response = await fetch(`${app.url}/api/pos/stream`, { headers: { Authorization: `Bearer ${app.tokenFor('staff')}` }, signal: controller.signal });
  const reader = response.body.getReader();
  const read = async () => new TextDecoder().decode((await reader.read()).value);
  return { response, read, close: () => controller.abort() };
};

test('đơn gửi bù giữ người bán ban đầu và ghi người gửi', { skip }, async () => {
  const id = await addProduct(app.query, { name: 'Gửi bù', lots: [{ lot: 'A', days: 200, qty: 9 }] });
  const res = await app.call('POST', '/api/pos/sales', { as: 'admin', body: saleBody(id, { seller_id: app.ids.staff }) });
  const [order] = await app.query('SELECT staff_id, synced_by FROM orders WHERE id=?', [res.data.id]);
  assert.deepEqual([order.staff_id, order.synced_by], [app.ids.staff, app.ids.admin]);
  // Không gán đơn cho tài khoản khách.
  const other = await app.call('POST', '/api/pos/sales', { as: 'staff', body: saleBody(id, { seller_id: app.ids.user }) });
  const [kept] = await app.query('SELECT staff_id, synced_by FROM orders WHERE id=?', [other.data.id]);
  assert.deepEqual([kept.staff_id, kept.synced_by], [app.ids.staff, null]);
});

test('quầy mất kết nối: web không bán hàng còn ít, đơn khác chờ cửa hàng xác nhận, kết nối lại thì bình thường', { skip }, async () => {
  const few = await addProduct(app.query, { name: 'Còn ít', lots: [{ lot: 'A', days: 200, qty: 5 }] });
  const many = await addProduct(app.query, { name: 'Còn nhiều', lots: [{ lot: 'A', days: 200, qty: 30 }] });
  assert.equal((await app.call('GET', '/api/pos/stream', { as: 'user' })).status, 403);
  const counter = await stream();
  assert.match(counter.response.headers.get('content-type'), /event-stream/);
  await counter.read();
  const pushed = counter.read();
  const normal = await webOrder(few);
  assert.equal(normal.status, 200);
  assert.match(await pushed, /event: web-order/);

  counter.close();
  await sleep(150);
  assert.deepEqual((await app.call('GET', '/api/orders/store-status')).data, { cautious: true, threshold: 5 });
  const blocked = await webOrder(few);
  assert.equal(blocked.status, 400);
  assert.match(blocked.message, /liên hệ cửa hàng/i);
  const preview = await app.call('POST', '/api/orders/preview', { body: { items: [{ product_id: few, quantity: 1 }] } });
  assert.match(preview.data.problems[0].message, /liên hệ cửa hàng/i);
  const flagged = await webOrder(many);
  assert.equal(flagged.status, 200);
  const flag = async () => (await app.query('SELECT needs_review FROM orders WHERE id=?', [flagged.data.id]))[0].needs_review;
  assert.equal(await flag(), 1);
  await app.call('PUT', `/api/orders/${flagged.data.id}/status`, { as: 'staff', body: { order_status: 'CONFIRMED' } });
  assert.equal(await flag(), 0);

  const back = await stream();
  await back.read();
  assert.equal((await app.call('GET', '/api/orders/store-status')).data.cautious, false);
  back.close();
});

test('lệch kho liệt kê đơn web chưa giao của sản phẩm bị thiếu', { skip }, async () => {
  const id = await addProduct(app.query, { name: 'Bán trùng', lots: [{ lot: 'A', days: 200, qty: 1 }] });
  const back = await stream();
  await back.read();
  const web = await webOrder(id);
  back.close();
  const sale = await app.call('POST', '/api/pos/sales', { as: 'staff', body: saleBody(id) });
  const detail = await app.call('GET', `/api/pos/sales/${sale.data.id}`, { as: 'staff' });
  assert.deepEqual(detail.data.issues[0].web_orders.map((o) => [o.order_number, o.phone]), [[web.data.order_number, '0900000000']]);
});
