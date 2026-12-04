import test from 'node:test';
import assert from 'node:assert/strict';
import { addByBarcode, addUnit, inCart, stockLevel, tidyName, isRejected, loadCart, newCart, nextReceiptCode, planLines, receiptCodeFor, saveCart, filterShelf, searchProducts, shelfPrice, setQuantity, toSale, totals } from './cart.js';

const catalog = {
  products: [{
    id: 1, name: 'Sữa Đặc Biệt', usage_days: 14,
    units: [
      { id: 11, name: 'Hộp', factor: 1, barcode: '8930000000001', price: 10000 },
      { id: 12, name: 'Thùng', factor: 48, barcode: '8930000000048', price: 450000 }
    ],
    batches: [{ id: 5, lot_number: 'GAN', expiry_date: '2026-12-10', remaining: 2 }, { id: 6, lot_number: 'XA', expiry_date: '2027-08-01', remaining: 40 }]
  }]
};
const memory = () => {
  const map = new Map();
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
};
const scan = (cart, code) => addByBarcode(cart, catalog, code).cart;

test('quét hai lần cùng mã được một dòng số lượng 2', () => {
  const cart = scan(scan(newCart(), '8930000000001'), '8930000000001');
  assert.deepEqual(cart.lines.map((l) => [l.unit_name, l.quantity]), [['Hộp', 2]]);
});

test('mã Thùng tạo dòng đơn vị Thùng với giá thùng', () => {
  const [line] = scan(newCart(), '8930000000048').lines;
  assert.deepEqual([line.unit_name, line.unit_factor, line.unit_price], ['Thùng', 48, 450000]);
});

test('mã lạ báo không tìm thấy và giữ nguyên giỏ', () => {
  const cart = newCart();
  const result = addByBarcode(cart, catalog, '000000');
  assert.equal(result.found, false);
  assert.equal(result.cart, cart);
});

test('số lượng 0 thì bỏ dòng', () => {
  const cart = scan(newCart(), '8930000000001');
  assert.deepEqual(setQuantity(cart, cart.lines[0].key, 0).lines, []);
});

test('giảm giá không vượt tổng và tính tiền thừa', () => {
  const cart = scan(newCart(), '8930000000001');
  assert.deepEqual(totals({ ...cart, discount: 3000 }, 20000), { subtotal: 10000, discount: 3000, total: 7000, change: 13000 });
  assert.equal(totals({ ...cart, discount: 99999 }, 0).total, 0);
  assert.equal(totals({ ...cart, discount: -5 }, 0).total, 10000);
});

test('mỗi dòng cho biết lô sẽ xuất, hạn ngắn và số thiếu, tính cộng dồn theo sản phẩm', () => {
  const [product] = catalog.products;
  const cart = addUnit(scan(newCart(), '8930000000048'), product, product.units[0]);
  const [thung, hop] = planLines(cart, catalog, '2026-12-05');
  assert.deepEqual(thung.parts.map((p) => [p.lot_number, p.quantity]), [['GAN', 2], ['XA', 40]]);
  assert.equal(thung.shortage, 6);
  assert.equal(thung.shortDated, true);
  assert.deepEqual([hop.parts, hop.shortage], [[], 1]);
});

test('đơn gửi lên giữ client_uuid của giỏ và giảm giá đã chặn', () => {
  const cart = { ...scan(newCart(), '8930000000001'), discount: 99999 };
  const sale = toSale(cart, { paymentMethod: 'CASH', receiptCode: 'MAA-0512-001', soldAt: '2026-12-05T03:00:00.000Z' });
  assert.equal(sale.client_uuid, cart.client_uuid);
  assert.match(sale.client_uuid, /^[0-9a-f-]{36}$/);
  assert.equal(sale.discount_amount, 10000);
  assert.deepEqual(sale.items, [{ product_id: 1, unit_id: 11, unit_name: 'Hộp', unit_factor: 1, quantity: 1, unit_price: 10000 }]);
});

test('lưu rồi tải lại giữ nguyên giỏ; dữ liệu hỏng thì tạo giỏ mới', () => {
  const storage = memory();
  const cart = scan(newCart(), '8930000000001');
  saveCart(storage, cart);
  assert.deepEqual(loadCart(storage), cart);
  storage.setItem('pos_cart', '{hỏng');
  assert.deepEqual(loadCart(storage).lines, []);
});

test('mã hóa đơn tăng dần trong ngày, sang ngày mới đếm lại', () => {
  const storage = memory();
  const first = nextReceiptCode(storage, new Date(2026, 11, 5));
  assert.match(first, /^M[A-Z0-9]{2}-0512-001$/);
  assert.equal(nextReceiptCode(storage, new Date(2026, 11, 5)), first.replace(/001$/, '002'));
  assert.equal(nextReceiptCode(storage, new Date(2026, 11, 6)), first.replace('0512', '0612'));
});

test('tìm hàng không cần gõ dấu', () => {
  assert.equal(searchProducts(catalog, 'sua dac').length, 1);
  assert.equal(searchProducts(catalog, 'bỉm').length, 0);
});

test('chỉ khi máy chủ từ chối rõ ràng mới được sửa lại đơn đã gửi', () => {
  assert.deepEqual([{ status: 422 }, { status: 403 }, { status: 401 }, { status: 500 }, { status: 502 }, {}].map(isRejected), [true, true, false, false, false, false]);
});

test('lọc kệ hàng: tất cả hoặc đang giảm giá', () => {
  const products = [
    { id: 1, sale_percent: 20, clearance_percent: null },
    { id: 2, sale_percent: null, clearance_percent: 30 },
    { id: 3, sale_percent: null, clearance_percent: null }
  ];
  const ids = (key) => filterShelf(products, key).map((p) => p.id);
  assert.deepEqual(ids(''), [1, 2, 3]);
  assert.deepEqual(ids('sale'), [1, 2]);
  assert.deepEqual(ids('web'), [1, 2, 3]);
});

const clearanceCatalog = {
  products: [{
    id: 9, name: 'Sữa cận date', usage_days: 5,
    units: [{ id: null, name: 'Sản phẩm', factor: 1, price: 100000 }, { id: 3, name: 'Lốc', factor: 4, price: 380000 }],
    batches: [
      { id: 1, lot_number: 'CD', expiry_date: '2026-12-20', remaining: 2, discount_percent: 30 },
      { id: 2, lot_number: 'A', expiry_date: '2027-12-01', remaining: 9, discount_percent: null }
    ]
  }]
};

test('chỉ phần hàng lấy từ lô cận date được giảm, tổng tiền và đơn gửi đi đều trừ', () => {
  const product = clearanceCatalog.products[0];
  let cart = setQuantity(addUnit(newCart(), product, product.units[0]), '9:0', 3);
  const lines = planLines(cart, clearanceCatalog, '2026-12-05');
  assert.equal(lines[0].clearance, 60000);
  cart = { ...cart, lines };
  assert.deepEqual([totals(cart).subtotal, totals(cart).total], [240000, 240000]);
  assert.equal(totals({ ...cart, discount: 999999 }).total, 0);
  const sale = toSale(cart, { paymentMethod: 'CASH', receiptCode: 'M-1', soldAt: '2026-12-05T03:00:00.000Z' });
  assert.equal(sale.items[0].clearance_discount, 60000);
});

test('lốc lẫn hai lô chỉ giảm theo số hộp lô cận date, hàng thường không gửi mức giảm', () => {
  const product = clearanceCatalog.products[0];
  const pack = addUnit(newCart(), product, product.units[1]);
  assert.equal(planLines(pack, clearanceCatalog, '2026-12-05')[0].clearance, 57000);
  const plainSale = toSale(pack, { paymentMethod: 'CASH', receiptCode: 'M-2', soldAt: '2026-12-05T03:00:00.000Z' });
  assert.equal('clearance_discount' in plainSale.items[0], false);
});

test('giá trên kệ của đơn vị đã trừ phần lô cận date bán ra kế tiếp', () => {
  const product = clearanceCatalog.products[0];
  assert.equal(shelfPrice(product, product.units[0], '2026-12-05'), 70000);
  assert.equal(shelfPrice(product, product.units[1], '2026-12-05'), 323000);
});

test('tên trên kệ quầy bỏ ghi chú giao hàng, giữ nguyên cỡ và độ tuổi', () => {
  assert.equal(tidyName('Frisolac Gold 2, 800g (Giao bao bì ngẫu nhiên)'), 'Frisolac Gold 2, 800g');
  assert.equal(tidyName('Sữa ColosBaby 800g (1 - 10 tuổi) - Giao bao bì ngẫu nhiên'), 'Sữa ColosBaby 800g (1 - 10 tuổi)');
  assert.equal(tidyName('Similac Mom Hương Vani, 400g *Giao bao bì ngẫu nhiên'), 'Similac Mom Hương Vani, 400g');
  assert.equal(tidyName('Váng sữa Hoff (Giao mẫu ngẫu nhiên)'), 'Váng sữa Hoff');
  assert.equal(tidyName('Sữa vị cam (giao bao bì ngẫu nhiên)'), 'Sữa vị cam');
  assert.equal(tidyName('Aptamil 800g (12-24 tháng)'), 'Aptamil 800g (12-24 tháng)');
});

test('tồn trên kệ: hết, sắp hết từ 5 trở xuống, còn đủ', () => {
  assert.deepEqual([0, 1, 5, 6].map(stockLevel), ['out', 'low', 'low', 'ok']);
});

test('thẻ hàng biết đơn đang bán đã có mấy món đó, cộng mọi đơn vị', () => {
  const [product] = catalog.products;
  let cart = newCart();
  cart = addUnit(cart, product, product.units[0]);
  cart = addUnit(cart, product, product.units[0]);
  cart = addUnit(cart, product, product.units[1]);
  assert.deepEqual([...inCart(cart)], [[1, 3]]);
});

test('đơn đã đưa mã thanh toán cho khách thì lưu đúng mã hóa đơn đó và kèm mã giao dịch', () => {
  const storage = memory();
  const date = new Date(2026, 11, 5);
  assert.equal(receiptCodeFor({ receiptCode: 'MAB-0512-007' }, storage, date), 'MAB-0512-007');
  assert.match(receiptCodeFor({}, storage, date), /-0512-001$/);
  const cart = { client_uuid: 'a', lines: [], zalo: { txn_ref: '261205_Q000001' } };
  const sale = toSale(cart, { paymentMethod: 'QR_TRANSFER', receiptCode: 'x', soldAt: 'y' });
  assert.equal(sale.zalopay_txn, '261205_Q000001');
  assert.equal(toSale(cart, { paymentMethod: 'CASH', receiptCode: 'x', soldAt: 'y' }).zalopay_txn, undefined);
});
