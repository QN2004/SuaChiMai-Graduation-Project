import test from 'node:test';
import assert from 'node:assert/strict';
import { addCart, activeCart, cashSuggestions, closeCart, loadBoard, newBoard, refundPreview, saveBoard, selectCart, updateCart } from './board.js';
import { addUnit, newCart, saveCart, toSale } from './cart.js';

const memory = () => {
  const map = new Map();
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
};
const product = { id: 1, name: 'Sữa' };
const unit = { id: null, name: 'Hộp', factor: 1, price: 10000 };

test('bảng mới có một đơn trống đang mở', () => {
  const board = newBoard();
  assert.equal(board.carts.length, 1);
  assert.deepEqual([activeCart(board).no, activeCart(board).method, activeCart(board).paid, activeCart(board).customer], [1, 'CASH', '', null]);
});

test('mở thêm đơn thì đơn mới được chọn, số đơn không trùng', () => {
  const board = addCart(addCart(newBoard()));
  assert.deepEqual(board.carts.map((c) => c.no), [1, 2, 3]);
  assert.equal(activeCart(board).no, 3);
  assert.equal(activeCart(selectCart(board, board.carts[0].client_uuid)).no, 1);
});

test('sửa một đơn không đụng đơn khác', () => {
  const board = addCart(newBoard());
  const first = board.carts[0].client_uuid;
  const next = updateCart(board, first, (cart) => addUnit(cart, product, unit));
  assert.deepEqual(next.carts.map((c) => c.lines.length), [1, 0]);
  assert.equal(updateCart(next, first, { discount: 5000 }).carts[0].discount, 5000);
});

test('đóng đơn đang mở thì chuyển sang đơn bên cạnh; đóng đơn cuối thì có đơn trống mới', () => {
  const board = addCart(addCart(newBoard()));
  const middle = selectCart(board, board.carts[1].client_uuid);
  const closed = closeCart(middle, middle.active);
  assert.deepEqual(closed.carts.map((c) => c.no), [1, 3]);
  assert.equal(activeCart(closed).no, 3);
  const last = newBoard();
  const again = closeCart(last, last.active);
  assert.equal(again.carts.length, 1);
  assert.notEqual(again.active, last.active);
});

test('lưu và mở lại giữ nguyên các đơn', () => {
  const storage = memory();
  const board = addCart(newBoard());
  saveBoard(storage, board);
  assert.deepEqual(loadBoard(storage), board);
});

test('giỏ của bản một đơn được chuyển sang bảng, giữ đơn đang chờ xác nhận', () => {
  const storage = memory();
  const cart = addUnit(newCart(), product, unit);
  const sale = toSale(cart, { paymentMethod: 'QR_TRANSFER', receiptCode: 'M1', soldAt: '2026-12-05T01:00:00Z' });
  saveCart(storage, { ...cart, pending: { sale, paid: 0 } });
  const board = loadBoard(storage);
  assert.equal(activeCart(board).client_uuid, cart.client_uuid);
  assert.equal(activeCart(board).method, 'QR_TRANSFER');
  assert.equal(activeCart(board).pending.sale.receipt_code, 'M1');
  assert.equal(storage.getItem('pos_cart'), null);
});

test('dữ liệu hỏng thì mở bảng mới', () => {
  const storage = memory();
  storage.setItem('pos_carts', '{hỏng');
  assert.equal(loadBoard(storage).carts.length, 1);
});

test('đơn có khách gửi customer_id, đơn khách lẻ thì không', () => {
  const cart = addUnit(activeCart(newBoard()), product, unit);
  const info = { paymentMethod: 'CASH', receiptCode: 'M1', soldAt: '2026-12-05T01:00:00Z' };
  assert.equal('customer_id' in toSale(cart, info), false);
  assert.equal(toSale({ ...cart, customer: { id: 7, name: 'Lan' } }, info).customer_id, 7);
});

test('gợi ý tiền khách đưa: đúng số phải trả và các mức làm tròn, không trùng', () => {
  assert.deepEqual(cashSuggestions(57600), [57600, 60000, 100000, 200000, 500000]);
  assert.deepEqual(cashSuggestions(100000), [100000, 200000, 500000]);
  assert.deepEqual(cashSuggestions(0), []);
});

test('xem trước tiền hoàn theo giá thực thu, trả hết thì đúng số còn lại', () => {
  const order = { total_amount: '10000.00', refunded: 0, items: [{ id: 1, price: '10000.00', total_price: '30000.00', quantity: 3, returned_quantity: 0 }] };
  assert.equal(refundPreview(order, { 1: 1 }), 3333);
  assert.equal(refundPreview({ ...order, refunded: 6666, items: [{ ...order.items[0], returned_quantity: 2 }] }, { 1: 1 }), 3334);
  assert.equal(refundPreview(order, { 1: 3 }), 10000);
  assert.equal(refundPreview(order, {}), 0);
});

test('hàng đã giảm cận date hoàn theo tiền thực thu của dòng', () => {
  const order = { total_amount: '240000.00', refunded: 0, items: [{ id: 1, price: '100000.00', total_price: '240000.00', quantity: 3, returned_quantity: 0 }] };
  assert.equal(refundPreview(order, { 1: 1 }), 80000);
});
