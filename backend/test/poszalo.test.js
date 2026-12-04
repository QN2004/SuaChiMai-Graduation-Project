import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { addProduct, resetTestDb, skip, startTestApp } from './helpers/db.js';

// Cổng ZaloPay giả chạy tại chỗ: nhớ giao dịch được tạo, trả trạng thái do bài thử đặt.
const gateway = { created: [], paid: new Map() };
let app;
let server;
const KEYS = ['ZALOPAY_APP_ID', 'ZALOPAY_KEY1', 'ZALOPAY_KEY2', 'ZALOPAY_ENDPOINT'];
const saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
const configure = () => Object.assign(process.env, {
  ZALOPAY_APP_ID: '1', ZALOPAY_KEY1: 'khoa-thu-1', ZALOPAY_KEY2: 'khoa-thu-2', ZALOPAY_ENDPOINT: `http://127.0.0.1:${server.address().port}`
});

before(async () => {
  if (skip) return;
  server = createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      const body = Object.fromEntries(new URLSearchParams(raw));
      let reply;
      if (req.url === '/create') {
        gateway.created.push(body);
        reply = { return_code: 1, order_url: `https://gateway.test/pay/${body.app_trans_id}` };
      } else {
        const amount = gateway.paid.get(body.app_trans_id);
        reply = amount ? { return_code: 1, amount, zp_trans_id: 99 } : { return_code: 3 };
      }
      res.end(JSON.stringify(reply));
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  await resetTestDb();
  app = await startTestApp();
});
after(async () => {
  for (const key of KEYS) { if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key]; }
  if (app) await app.close();
  server?.close();
});

const start = (body, as = 'staff') => app.call('POST', '/api/pos/zalopay', { as, body });
const sale = (productId, patch) => ({
  client_uuid: randomUUID(), receipt_code: 'MZL-0512-001', sold_at: new Date().toISOString(), payment_method: 'QR_TRANSFER', discount_amount: 0,
  items: [{ product_id: productId, unit_id: null, unit_name: 'Sản phẩm', unit_factor: 1, quantity: 1, unit_price: 10000 }], ...patch
});
const payments = (orderId) => app.query('SELECT provider, txn_ref, amount, status FROM payments WHERE order_id=?', [orderId]);

test('chưa điền khóa ZaloPay thì quầy được báo rõ', { skip }, async () => {
  for (const key of KEYS) delete process.env[key];
  const res = await start({ amount: 10000, receipt_code: 'MZL-0512-001' });
  assert.equal(res.status, 400);
  assert.match(res.message, /ZaloPay/);
});

test('quầy tạo giao dịch ZaloPay đúng số tiền và hỏi được trạng thái', { skip }, async () => {
  configure();
  assert.equal((await start({ amount: 10000, receipt_code: 'X' }, 'user')).status, 403);
  assert.equal((await start({ amount: 0, receipt_code: 'X' })).status, 422);
  const res = await start({ amount: 10000, receipt_code: 'MZL-0512-001' });
  assert.equal(res.status, 200);
  const { txn_ref: ref, pay_url: url } = res.data;
  assert.match(ref, /^\d{6}_Q\d{6}$/);
  assert.equal(url, `https://gateway.test/pay/${ref}`);
  assert.equal(gateway.created.at(-1).amount, '10000');
  assert.match(gateway.created.at(-1).description, /MZL-0512-001/);
  const pending = await app.call('GET', `/api/pos/zalopay/${ref}`, { as: 'staff' });
  assert.equal(pending.data.status, 'PENDING');
  gateway.paid.set(ref, 10000);
  const done = await app.call('GET', `/api/pos/zalopay/${ref}`, { as: 'staff' });
  assert.deepEqual([done.data.status, done.data.amount], ['PAID', 10000]);
  assert.equal((await app.call('GET', '/api/pos/zalopay/abc', { as: 'staff' })).status, 422);
});

test('đơn trả bằng ZaloPay được ghi giao dịch khi cổng xác nhận đúng số tiền, mỗi giao dịch một đơn', { skip }, async () => {
  configure();
  const id = await addProduct(app.query, { name: 'Sữa ZaloPay', lots: [{ lot: 'A', days: 200, qty: 10 }] });
  gateway.paid.set('261205_Q000001', 10000);
  const first = await app.call('POST', '/api/pos/sales', { as: 'staff', body: sale(id, { zalopay_txn: '261205_Q000001' }) });
  assert.equal(first.status, 200);
  const rows = await payments(first.data.id);
  assert.deepEqual(rows.map((r) => [r.provider, r.txn_ref, Number(r.amount), r.status]), [['zalopay', '261205_Q000001', 10000, 'PAID']]);
  const again = await app.call('POST', '/api/pos/sales', { as: 'staff', body: sale(id, { zalopay_txn: '261205_Q000001' }) });
  assert.equal(again.status, 200);
  assert.deepEqual(await payments(again.data.id), []);
  gateway.paid.set('261205_Q000002', 5000);
  for (const ref of ['261205_Q000002', '261205_Q000003']) {
    const res = await app.call('POST', '/api/pos/sales', { as: 'staff', body: sale(id, { zalopay_txn: ref }) });
    assert.equal(res.status, 200);
    assert.deepEqual(await payments(res.data.id), []);
  }
});
