import test from 'node:test';
import assert from 'node:assert/strict';
import { collapseVariants, variantOptions } from './variants.js';

const row = (id, group, label, extra = {}) => ({ id, slug: `sp-${id}`, name: `SP ${id}`, variant_group: group, variant_label: label, price: 100, sale_price: null, stock: 5, ...extra });

test('mỗi dòng sản phẩm chỉ còn một thẻ, hàng không có size giữ nguyên', () => {
  const rows = [row(4, 'Tã A', 'L'), row(3, null, null), row(2, 'Tã A', 'M'), row(1, null, null)];
  assert.deepEqual(collapseVariants(rows).map((p) => p.id), [4, 3, 1]);
});

test('thẻ đại diện là size đầu tiên còn hàng, giữ vị trí của dòng sản phẩm', () => {
  const rows = [row(4, 'Tã A', 'L', { stock: 0 }), row(3, null, null), row(2, 'Tã A', 'M')];
  assert.deepEqual(collapseVariants(rows).map((p) => p.id), [2, 3]);
});

test('cả dòng hết hàng thì vẫn hiện một thẻ', () => {
  const rows = [row(4, 'Tã A', 'L', { stock: 0 }), row(2, 'Tã A', 'M', { stock: 0 })];
  assert.deepEqual(collapseVariants(rows).map((p) => p.id), [4]);
});

test('danh sách chọn size xếp theo thứ tự size bỉm', () => {
  const rows = ['XL', 'NB', 'XXL', 'M', 'S', 'L'].map((size, i) => row(i + 1, 'Tã A', size, { diaper_size: size }));
  assert.deepEqual(variantOptions(rows).get('Tã A').map((v) => v.label), ['NB', 'S', 'M', 'L', 'XL', 'XXL']);
});

test('danh sách chọn cỡ sữa xếp theo khối lượng, kèm giá và tồn của từng cỡ', () => {
  const rows = [row(1, 'Sữa B', '1,6kg', { net_weight_g: 1600, price: 900, stock: 0 }), row(2, 'Sữa B', '800g', { net_weight_g: 800, price: 500, sale_price: 450 })];
  // Đủ trường để thẻ sản phẩm đổi cỡ tại chỗ và bỏ đúng cỡ đó vào giỏ.
  assert.deepEqual(variantOptions(rows).get('Sữa B').map(({ id, name, slug, label, price, sale_price, stock }) => [id, name, slug, label, price, sale_price, stock]), [
    [2, 'SP 2', 'sp-2', '800g', 500, 450, 5],
    [1, 'SP 1', 'sp-1', '1,6kg', 900, null, 0]
  ]);
});

test('không có khối lượng (hộp theo ml) thì xếp theo số trong nhãn', () => {
  const rows = [row(1, 'Sữa C', '180ml'), row(2, 'Sữa C', '110ml')];
  assert.deepEqual(variantOptions(rows).get('Sữa C').map((v) => v.label), ['110ml', '180ml']);
});
