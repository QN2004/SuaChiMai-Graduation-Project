import test from 'node:test';
import assert from 'node:assert/strict';
import { reusable, settled } from './zalo.js';

const now = Date.parse('2026-12-05T10:00:00Z');
const made = { txn_ref: '261205_Q000001', pay_url: 'https://x', amount: 691000, made_at: now };

test('mã đã tạo dùng lại được khi số tiền còn nguyên và chưa quá 10 phút', () => {
  assert.equal(reusable(made, 691000, now + 9 * 60000), true);
  assert.equal(reusable(made, 700000, now), false);
  assert.equal(reusable(made, 691000, now + 11 * 60000), false);
  assert.equal(reusable(undefined, 691000, now), false);
});

test('chỉ tự lưu đơn khi cổng báo đã trả đủ đúng số tiền', () => {
  assert.equal(settled({ status: 'PAID', amount: 691000 }, 691000), true);
  assert.equal(settled({ status: 'PAID', amount: 1000 }, 691000), false);
  assert.equal(settled({ status: 'PENDING', amount: null }, 691000), false);
});
