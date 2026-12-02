import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import { createZaloPayProvider } from './zalopay.js';

const config = { appId: '1', key1: 'key-one', key2: 'key-two', endpoint: 'https://sandbox.example/v2' };
const hmac = (key, data) => crypto.createHmac('sha256', key).update(data).digest('hex');
const make = (fetchImpl) => createZaloPayProvider({ getConfig: () => config, fetchImpl });
const jsonResponse = (body) => async () => ({ status: 200, text: async () => JSON.stringify(body) });

test('makeTxnRef dùng ngày giờ Việt Nam', () => {
  // 18:00 UTC ngày 26/11 đã là 01:00 ngày 27/11 ở Việt Nam.
  assert.equal(make().makeTxnRef(42, new Date('2026-11-26T18:00:00Z'), () => 0.123456), '261127_42123456');
  // hai lần gọi cùng paymentId vẫn ra mã khác nhau
  assert.notEqual(make().makeTxnRef(1), make().makeTxnRef(1));
});

test('createPayment ký mac bằng key1 đúng thứ tự trường và trả về order_url', async () => {
  let sent;
  const provider = make(async (url, init) => {
    sent = { url, fields: Object.fromEntries(new URLSearchParams(init.body)) };
    return { status: 200, text: async () => JSON.stringify({ return_code: 1, order_url: 'https://gw/pay', zp_trans_token: 'tok' }) };
  });
  const result = await provider.createPayment({ txnRef: '261127_1', amount: 150000.4, description: 'd', returnUrl: 'http://x/y', callbackUrl: 'https://api/cb', userRef: 7 });
  assert.deepEqual(result, { redirectUrl: 'https://gw/pay', providerRef: 'tok' });
  assert.equal(sent.url, 'https://sandbox.example/v2/create');
  const f = sent.fields;
  assert.equal(f.amount, '150000');
  assert.equal(f.callback_url, 'https://api/cb');
  assert.equal(f.mac, hmac('key-one', ['1', f.app_trans_id, f.app_user, f.amount, f.app_time, f.embed_data, f.item].join('|')));
  assert.equal(JSON.parse(f.embed_data).redirecturl, 'http://x/y');
});

test('createPayment báo lỗi khi ZaloPay từ chối', async () => {
  const provider = make(jsonResponse({ return_code: 2, return_message: 'fail', sub_return_message: 'sai mac' }));
  await assert.rejects(provider.createPayment({ txnRef: 'a', amount: 1000, description: 'd', returnUrl: 'u' }), /sai mac/);
});

test('verifyCallback chấp nhận chữ ký key2 và từ chối chữ ký sai', () => {
  const provider = make();
  const data = JSON.stringify({ app_id: 1, app_trans_id: '261127_9', amount: 50000, zp_trans_id: 123 });
  assert.deepEqual(provider.verifyCallback({ data, mac: hmac('key-two', data) }), {
    ok: true, txnRef: '261127_9', amount: 50000, providerTxnId: '123'
  });
  assert.equal(provider.verifyCallback({ data, mac: hmac('key-one', data) }).ok, false);
  assert.equal(provider.verifyCallback({ data, mac: 'abc' }).ok, false);
  assert.equal(provider.verifyCallback({}).ok, false);
});

test('verifyCallback từ chối app_id lạ dù chữ ký đúng', () => {
  const data = JSON.stringify({ app_id: 999, app_trans_id: 'x', amount: 1 });
  assert.equal(make().verifyCallback({ data, mac: hmac('key-two', data) }).ok, false);
});

test('queryStatus ánh xạ return_code và ký mac app_id|app_trans_id|key1', async () => {
  let fields;
  const provider = make(async (url, init) => {
    fields = Object.fromEntries(new URLSearchParams(init.body));
    return { status: 200, text: async () => JSON.stringify({ return_code: 1, amount: 50000, zp_trans_id: 5 }) };
  });
  assert.deepEqual(await provider.queryStatus('261127_9'), { status: 'PAID', amount: 50000, providerTxnId: '5' });
  assert.equal(fields.mac, hmac('key-one', '1|261127_9|key-one'));
  assert.equal((await make(jsonResponse({ return_code: 3 })).queryStatus('a')).status, 'PENDING');
  assert.equal((await make(jsonResponse({ return_code: 2 })).queryStatus('a')).status, 'FAILED');
});
