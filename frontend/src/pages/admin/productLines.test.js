import test from 'node:test';
import assert from 'node:assert/strict';
import { groupProducts, linePayload, lineSizes, sharedImage } from './productLines.js';

const row = (id, group, label, extra = {}) => ({ id, name: `SP ${id}`, variant_group: group, variant_label: label, price: '100000.00', sale_price: null, stock: 2, status: 1, image: `/${id}.jpg`, ...extra });

test('danh sách quản trị: mỗi sản phẩm một dòng, các size gộp lại và xếp từ nhỏ đến lớn', () => {
  const rows = [row(3, 'Tã A', 'L', { diaper_size: 'L' }), row(2, null, null), row(1, 'Tã A', 'S', { diaper_size: 'S', stock: 5, sale_price: '90000.00' })];
  const list = groupProducts(rows);
  assert.deepEqual(list.map((p) => [p.name, p.isLine, p.sizes.map((s) => s.id)]), [['Tã A', true, [1, 3]], ['SP 2', false, [2]]]);
  assert.deepEqual([list[0].stock, list[0].minPrice, list[0].maxPrice, list[0].active], [7, 90000, 100000, true]);
});

test('mở sản phẩm nhiều size: ảnh trùng ảnh chung thì để trống, ảnh riêng thì giữ', () => {
  const rows = [row(1, 'Sữa B', '400g', { image: '/chung.jpg' }), row(2, 'Sữa B', '800g')];
  assert.equal(sharedImage(rows), '/chung.jpg');
  assert.deepEqual(lineSizes(rows).map((s) => [s.id, s.label, s.image, s.sale_price]), [[1, '400g', '', ''], [2, '800g', '/2.jpg', '']]);
  // Số thập phân từ CSDL hiện gọn trong ô nhập.
  assert.deepEqual(lineSizes([row(1, 'Sữa B', '400g', { price: '299000.00', sale_price: '269000.00', fit_min_kg: '5.0' })]).map((s) => [s.price, s.sale_price, s.fit_min_kg, s.fit_max_kg]), [['299000', '269000', '5', '']]);
});

test('gửi lưu: thông tin chung một lần, tuổi của size bỉm lấy theo dải cân', () => {
  const form = { name: ' Tã A ', age_range: 'chung', price: '1', variant_group: 'cũ', audience: 'OTHER', description: 'Mô tả' };
  const sizes = [
    { uid: 9, id: 1, label: 'S', price: '100', sale_price: '', diaper_size: 'S', fit_min_kg: '4.0', fit_max_kg: '8.0', status: 1, stock: 3, units: [], image: '' },
    { uid: 10, label: 'Hộp', price: '200', sale_price: '', diaper_size: '', fit_min_kg: '', fit_max_kg: '', status: 0, image: '/x.jpg' }
  ];
  const body = linePayload(form, sizes);
  assert.equal(body.name, 'Tã A');
  assert.equal(body.description, 'Mô tả');
  assert.ok(!('price' in body) && !('variant_group' in body));
  assert.deepEqual(body.sizes.map((s) => [s.id, s.label, s.age_range, s.image, s.status]), [[1, 'S', 'Bé 4–8 kg', '', 1], [undefined, 'Hộp', 'chung', '/x.jpg', 0]]);
  assert.ok(body.sizes.every((s) => !('uid' in s) && !('stock' in s) && !('units' in s)));
});
