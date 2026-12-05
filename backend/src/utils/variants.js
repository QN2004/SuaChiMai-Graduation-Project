// Một dòng sản phẩm nhiều size/cỡ (bỉm NB-XXL, sữa 400g/800g): mỗi cỡ vẫn là một sản phẩm riêng
// để giữ giá, tồn, lô và mã vạch; trên web gộp theo variant_group thành một thẻ có nút chọn cỡ.

const SIZE_ORDER = ['NB', 'S', 'M', 'L', 'XL', 'XXL'];

const sizeRank = (row) => {
  const diaper = SIZE_ORDER.indexOf(row.diaper_size);
  if (diaper >= 0) return diaper;
  return Number(row.net_weight_g) || parseFloat(String(row.variant_label).replace(',', '.')) || 0;
};

// rows đã theo thứ tự hiển thị: mỗi dòng sản phẩm giữ vị trí xuất hiện đầu tiên,
// đại diện là cỡ đầu tiên còn hàng.
export const collapseVariants = (rows) => {
  const picked = new Map();
  for (const row of rows) {
    const key = row.variant_group || `#${row.id}`;
    const current = picked.get(key);
    if (!current || (Number(current.stock) <= 0 && Number(row.stock) > 0)) picked.set(key, row);
  }
  return [...picked.values()];
};

export const variantOptions = (rows) => {
  const groups = new Map();
  for (const row of rows.filter((r) => r.variant_group)) {
    if (!groups.has(row.variant_group)) groups.set(row.variant_group, []);
    groups.get(row.variant_group).push(row);
  }
  for (const [key, list] of groups) {
    // Giữ nguyên các trường của sản phẩm để thẻ đổi cỡ tại chỗ và bỏ đúng cỡ đó vào giỏ.
    groups.set(key, list.sort((a, b) => sizeRank(a) - sizeRank(b)).map((r) => ({ ...r, label: r.variant_label })));
  }
  return groups;
};
