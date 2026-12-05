// Trang quản trị coi một dòng nhiều size (cùng variant_group) là một sản phẩm.

const SIZE_ORDER = ['NB', 'S', 'M', 'L', 'XL', 'XXL'];
const SIZE_KEYS = ['id', 'price', 'sale_price', 'usage_days', 'net_weight_g', 'weight', 'image', 'diaper_size', 'fit_min_kg', 'fit_max_kg', 'status'];
// Trường thuộc từng size: không gửi ở phần thông tin chung.
const FORM_SKIP = ['id', 'slug', 'price', 'sale_price', 'usage_days', 'net_weight_g', 'weight', 'diaper_size', 'fit_min_kg', 'fit_max_kg', 'status', 'stock', 'variant_group', 'variant_label'];

const rank = (row) => {
  const diaper = SIZE_ORDER.indexOf(row.diaper_size);
  return diaper >= 0 ? diaper : Number(row.net_weight_g) || parseFloat(String(row.variant_label).replace(',', '.')) || 0;
};

const sellPrice = (row) => Number(row.sale_price || row.price);

export const groupProducts = (rows) => {
  const groups = new Map();
  for (const row of rows) {
    const key = row.variant_group || `#${row.id}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  return [...groups].map(([key, list]) => {
    const sizes = [...list].sort((a, b) => rank(a) - rank(b));
    const prices = sizes.map(sellPrice);
    const isLine = Boolean(sizes[0].variant_group);
    return {
      key,
      id: sizes[0].id,
      isLine,
      name: isLine ? sizes[0].variant_group : sizes[0].name,
      sizes,
      stock: sizes.reduce((sum, s) => sum + (Number(s.stock) || 0), 0),
      minPrice: Math.min(...prices),
      maxPrice: Math.max(...prices),
      active: sizes.some((s) => Number(s.status) === 1)
    };
  });
};

export const sharedImage = (rows) => rows[0]?.image || '';

export const lineSizes = (rows) => rows.map((row) => ({
  ...Object.fromEntries(SIZE_KEYS.map((key) => [key, row[key] ?? ''])),
  ...Object.fromEntries(['price', 'sale_price', 'fit_min_kg', 'fit_max_kg'].map((key) => [key, row[key] == null || row[key] === '' ? '' : String(Number(row[key]))])),
  label: row.variant_label || '',
  image: row.image && row.image !== sharedImage(rows) ? row.image : '',
  stock: row.stock
}));

const kg = (value) => String(Number(value)).replace('.', ',');
const diaperAge = ({ fit_min_kg: min, fit_max_kg: max }) => {
  if (min && max) return `Bé ${kg(min)}–${kg(max)} kg`;
  if (max) return `Bé dưới ${kg(max)} kg`;
  return min ? `Bé từ ${kg(min)} kg` : '';
};

export const linePayload = (form, sizes) => ({
  ...Object.fromEntries(Object.entries(form).filter(([key]) => !FORM_SKIP.includes(key))),
  name: String(form.name).trim(),
  sizes: sizes.map((size) => ({
    ...Object.fromEntries(SIZE_KEYS.filter((key) => size[key] !== undefined).map((key) => [key, size[key]])),
    label: String(size.label).trim(),
    age_range: (size.diaper_size && diaperAge(size)) || form.age_range || ''
  }))
});
