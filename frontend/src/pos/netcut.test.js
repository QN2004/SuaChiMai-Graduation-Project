import test from 'node:test';
import assert from 'node:assert/strict';
import { blocksRequest, isCut, setCut } from './netcut.js';

const memory = () => {
  const data = new Map();
  return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k) };
};

test('nút ngắt mạng được nhớ qua lần mở lại, nối lại thì thôi chặn', () => {
  const storage = memory();
  assert.equal(isCut(storage), false);
  setCut(storage, true);
  assert.equal(isCut(storage), true);
  setCut(storage, false);
  assert.equal(isCut(storage), false);
});

test('ngắt mạng chỉ chặn các trang quầy, web bán hàng vẫn gọi máy chủ bình thường', () => {
  const storage = memory();
  setCut(storage, true);
  for (const path of ['/pos', '/pos/orders', '/pos/day']) assert.equal(blocksRequest(storage, path), true, path);
  for (const path of ['/', '/products', '/admin', '/login', '/posts']) assert.equal(blocksRequest(storage, path), false, path);
  setCut(storage, false);
  assert.equal(blocksRequest(storage, '/pos'), false);
});
