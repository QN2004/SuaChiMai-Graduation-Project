import test from 'node:test';
import assert from 'node:assert/strict';
import { applyQueue, discard, drainPending, enqueue, flushQueue, loadCatalog, loadQueue, retry, saveCatalog, waiting } from './offline.js';
import { newBoard, updateCart, activeCart } from './board.js';

const memory = () => {
  const data = new Map();
  return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k) };
};
const entry = (id, items = [{ product_id: 1, unit_factor: 1, quantity: 1, unit_price: 10000 }]) => ({
  sale: { client_uuid: id, receipt_code: `M-${id}`, sold_at: '2026-12-05T03:00:00.000Z', items }
});

test('đơn chờ gửi nằm trên máy, thêm lại cùng đơn không nhân đôi', () => {
  const storage = memory();
  enqueue(storage, entry('a'));
  enqueue(storage, entry('b'));
  enqueue(storage, entry('a'));
  assert.deepEqual(loadQueue(storage).map((e) => e.sale.client_uuid), ['a', 'b']);
});

test('gửi lần lượt theo thứ tự bán, chỉ xóa đơn máy chủ đã xác nhận', async () => {
  const storage = memory();
  ['a', 'b'].forEach((id) => enqueue(storage, entry(id)));
  const posted = [];
  const result = await flushQueue(storage, async (sale) => { posted.push(sale.client_uuid); return { id: posted.length }; });
  assert.deepEqual([posted, result.sent.length, result.stopped, loadQueue(storage)], [['a', 'b'], 2, null, []]);
});

test('mất mạng hay lỗi máy chủ: dừng lại, giữ nguyên hàng đợi', async () => {
  for (const status of [undefined, 502]) {
    const storage = memory();
    ['a', 'b'].forEach((id) => enqueue(storage, entry(id)));
    let calls = 0;
    const result = await flushQueue(storage, async () => { calls += 1; throw { status }; });
    assert.deepEqual([calls, result.stopped, waiting(loadQueue(storage)).length], [1, 'offline', 2]);
  }
});

test('hết phiên đăng nhập: dừng và báo cần đăng nhập lại', async () => {
  const storage = memory();
  enqueue(storage, entry('a'));
  const result = await flushQueue(storage, async () => { throw { status: 401 }; });
  assert.deepEqual([result.stopped, loadQueue(storage).length], ['login', 1]);
});

test('đơn bị từ chối ở lại kèm lý do, đơn sau vẫn gửi; gửi lại hoặc bỏ được', async () => {
  const storage = memory();
  ['a', 'b'].forEach((id) => enqueue(storage, entry(id)));
  await flushQueue(storage, async (sale) => { if (sale.client_uuid === 'a') throw { status: 422, message: 'Giảm giá không hợp lệ' }; return {}; });
  assert.deepEqual(loadQueue(storage).map((e) => [e.sale.client_uuid, e.error]), [['a', 'Giảm giá không hợp lệ']]);
  assert.equal(waiting(loadQueue(storage)).length, 0);
  retry(storage, 'a');
  assert.equal(waiting(loadQueue(storage)).length, 1);
  discard(storage, 'a');
  assert.deepEqual(loadQueue(storage), []);
});

test('đơn thêm vào trong lúc đang gửi không bị mất', async () => {
  const storage = memory();
  enqueue(storage, entry('a'));
  const posted = [];
  await flushQueue(storage, async (sale) => { posted.push(sale.client_uuid); if (sale.client_uuid === 'a') enqueue(storage, entry('b')); return {}; });
  assert.deepEqual([posted, loadQueue(storage)], [['a', 'b'], []]);
});

test('danh mục lưu trên máy trừ phần đã bán đang chờ gửi', () => {
  const storage = memory();
  const catalog = {
    generated_at: 'x',
    products: [{ id: 1, usage_days: 5, units: [], batches: [{ id: 7, lot_number: 'A', expiry_date: '2027-01-01', remaining: 3 }, { id: 8, lot_number: 'B', expiry_date: '2027-02-01', remaining: 5 }] }]
  };
  saveCatalog(storage, catalog);
  const queue = [entry('a', [{ product_id: 1, unit_factor: 4, quantity: 1, unit_price: 1 }])];
  const shown = applyQueue(loadCatalog(storage), queue, '2026-12-05');
  assert.deepEqual(shown.products[0].batches.map((b) => b.remaining), [0, 4]);
  assert.deepEqual(loadCatalog(storage).products[0].batches.map((b) => b.remaining), [3, 5]);
});

test('đơn đang chờ xác nhận của bản cũ được chuyển vào hàng đợi', () => {
  const storage = memory();
  let board = newBoard();
  const id = activeCart(board).client_uuid;
  board = updateCart(board, id, { pending: { sale: { client_uuid: id, items: [] }, paid: 0 } });
  const next = drainPending(board, storage);
  assert.deepEqual(loadQueue(storage).map((e) => e.sale.client_uuid), [id]);
  assert.equal(next.carts.some((c) => c.pending), false);
});
