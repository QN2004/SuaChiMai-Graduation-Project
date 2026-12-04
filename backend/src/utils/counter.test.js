import test from 'node:test';
import assert from 'node:assert/strict';
import { allocateCounter, internalBarcode, validateSale } from './counter.js';

const today = '2026-12-05';
const lot = (id, expiry, remaining) => ({ id, manufactured_date: '2026-01-01', expiry_date: expiry, remaining });

test('tại quầy bỏ lô hết hạn, lấy lô gần hết hạn trước và cảnh báo hạn ngắn', () => {
  const result = allocateCounter([lot(1, '2027-06-01', 5), lot(2, '2026-12-04', 9), lot(3, '2026-12-08', 2)], 4, 14, today);
  assert.deepEqual(result.parts.map((p) => [p.batch.id, p.quantity]), [[3, 2], [1, 2]]);
  assert.equal(result.shortage, 0);
  assert.equal(result.shortDated, true);
});

test('tại quầy thiếu hàng thì lấy hết phần có và báo số thiếu', () => {
  const result = allocateCounter([lot(1, '2027-06-01', 7)], 10, 14, today);
  assert.equal(result.shortage, 3);
  assert.equal(result.shortDated, false);
  assert.equal(result.parts[0].quantity, 7);
});

const now = new Date('2026-12-05T10:00:00+07:00');
const sale = (patch = {}, item = {}) => ({
  client_uuid: '0b8f6c0e-1a2b-4c3d-9e8f-001122334455',
  receipt_code: 'MAA-0512-001',
  sold_at: now.toISOString(),
  payment_method: 'CASH',
  discount_amount: 0,
  items: [{ product_id: 1, unit_id: null, unit_name: 'Sản phẩm', unit_factor: 1, quantity: 2, unit_price: 10000, ...item }],
  ...patch
});

test('đơn quầy hợp lệ', () => assert.equal(validateSale(sale(), now), null));

test('đơn quầy sai dữ liệu bị từ chối', () => {
  const bad = [
    sale({ client_uuid: 'abc' }), sale({ items: [] }), sale({ payment_method: 'COD' }),
    sale({ discount_amount: -1 }), sale({ discount_amount: 20001 }),
    sale({ sold_at: 'hôm qua' }), sale({ sold_at: new Date(now.getTime() + 11 * 60000).toISOString() }),
    sale({}, { quantity: 0 }), sale({}, { quantity: 1.5 }), sale({}, { unit_factor: 0 }),
    sale({}, { unit_price: -5 }), sale({}, { product_id: 'x' })
  ];
  bad.forEach((body, index) => assert.equal(typeof validateSale(body, now), 'string', `trường hợp ${index}`));
});

test('mã vạch nội bộ là EAN-13 đầu 20 (dành cho cửa hàng tự cấp), suy ra từ mã sản phẩm', () => {
  assert.equal(internalBarcode(1), '2000000000015');
  assert.equal(internalBarcode(100), '2000000001005');
});
