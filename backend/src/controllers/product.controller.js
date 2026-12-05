import { query } from '../config/db.js';
import { fail, ok } from '../utils/response.js';
import { makeSlug } from '../utils/slug.js';
import { attachExpiryInfo, getBatchesOnSale } from '../services/stock.service.js';
import { attachVariants } from '../services/variant.service.js';
import { DIAPER_SIZES } from '../utils/babyAdvice.js';
import { collapseVariants } from '../utils/variants.js';

const productSelect = `
  SELECT p.*, c.name AS category_name, b.name AS brand_name,
  COALESCE(AVG(r.rating),0) AS average_rating, COUNT(DISTINCT r.id) AS review_count
  FROM products p
  LEFT JOIN categories c ON c.id=p.category_id
  LEFT JOIN brands b ON b.id=p.brand_id
  LEFT JOIN reviews r ON r.product_id=p.id AND r.status=1
`;

export const productFields = [
  'category_id',
  'brand_id',
  'name',
  'slug',
  'image',
  'price',
  'sale_price',
  'usage_days',
  'age_range',
  'origin',
  'weight',
  'ingredients',
  'benefits',
  'usage_instructions',
  'short_description',
  'description',
  'status',
  'is_featured',
  'audience',
  'stage_min_months',
  'stage_max_months',
  'cmpa_safe',
  'lactose_free',
  'net_weight_g',
  'diaper_size',
  'fit_min_kg',
  'fit_max_kg',
  'variant_group',
  'variant_label',
  'sell_online',
  'track_expiry'
];

// stock không nhận từ form: tồn được tính từ các lô hàng (product_batches).
export const normalizeProductPayload = ({ stock, ...payload }) => ({
  ...payload,
  sale_price: payload.sale_price === '' || payload.sale_price === undefined ? null : payload.sale_price,
  ...(payload.usage_days !== undefined ? { usage_days: Math.max(1, Math.trunc(Number(payload.usage_days)) || 30) } : {}),
  ...Object.fromEntries(['stage_min_months', 'stage_max_months', 'net_weight_g']
    .filter((key) => payload[key] !== undefined)
    .map((key) => [key, payload[key] === '' || payload[key] === null ? null : Math.max(0, Math.trunc(Number(payload[key])) || 0)])),
  ...(payload.diaper_size !== undefined ? { diaper_size: DIAPER_SIZES.some((item) => item.size === payload.diaper_size) ? payload.diaper_size : null } : {}),
  ...Object.fromEntries(['variant_group', 'variant_label']
    .filter((key) => payload[key] !== undefined)
    .map((key) => [key, String(payload[key] ?? '').trim() || null])),
  ...Object.fromEntries(['fit_min_kg', 'fit_max_kg']
    .filter((key) => payload[key] !== undefined)
    .map((key) => [key, Number(payload[key]) > 0 ? Math.min(Number(payload[key]), 60) : null])),
  ...Object.fromEntries(['cmpa_safe', 'lactose_free', 'sell_online', 'track_expiry']
    .filter((key) => payload[key] !== undefined)
    .map((key) => [key, Number(payload[key]) ? 1 : 0])),
  ...(payload.audience !== undefined ? { audience: ['CHILD', 'MOTHER', 'ADULT', 'OTHER'].includes(payload.audience) ? payload.audience : 'CHILD' } : {})
});

// Thẻ sản phẩm trên web: mỗi dòng nhiều cỡ chỉ chiếm một thẻ, kèm danh sách cỡ để chọn.
const toCards = async (rows, limit, offset = 0) => attachVariants(await attachExpiryInfo(collapseVariants(rows).slice(offset, offset + limit)));

// Sản phẩm đang giảm trên web: có giá khuyến mãi, hoặc lô bán ra kế tiếp là lô cận date đã duyệt xả.
const onSaleCondition = async () => {
  const candidates = await query(
    'SELECT DISTINCT p.id, p.price, p.sale_price, p.usage_days, p.stock FROM products p JOIN product_batches b ON b.product_id=p.id WHERE b.remaining>0 AND b.discount_percent IS NOT NULL'
  );
  const clearance = (await attachExpiryInfo(candidates)).filter((p) => p.near_expiry_discount && Number(p.stock) > 0).map((p) => p.id);
  const listed = '(p.sale_price>0 AND p.sale_price<p.price)';
  return {
    sql: clearance.length ? `(${listed} OR p.id IN (${clearance.map(() => '?').join(',')}))` : listed,
    params: clearance
  };
};

export const getProducts = async (req, res, next) => {
  try {
    const { q, category, brand, minPrice, maxPrice, sort = 'latest', page = 1, limit = 12, age_months: ageMonths } = req.query;
    const where = ['p.status=1', 'p.sell_online=1'];
    const params = [];
    // Lọc theo tháng tuổi của bé (trợ lý AI gửi từ hồ sơ bé): bỏ sản phẩm trẻ em sai giai đoạn,
    // vẫn giữ sản phẩm cho mẹ / người lớn.
    if (ageMonths !== undefined && ageMonths !== '' && Number.isInteger(Number(ageMonths)) && Number(ageMonths) >= 0) {
      where.push("(p.audience<>'CHILD' OR (p.stage_min_months <= ? AND (p.stage_max_months IS NULL OR p.stage_max_months > ?)))");
      params.push(Number(ageMonths), Number(ageMonths));
    }
    if (q) {
      // Only name + brand. Searching description causes false hits
      // e.g. "óc chó" matching inside "học cho".
      where.push('(p.name LIKE ? OR COALESCE(b.name, "") LIKE ?)');
      const keyword = `%${q}%`;
      params.push(keyword, keyword);
    }
    if (category) {
      const categoryIds = String(category)
        .split(',')
        .map((value) => Number(value.trim()))
        .filter((value) => Number.isInteger(value) && value > 0);
      if (categoryIds.length) {
        where.push(`p.category_id IN (${categoryIds.map(() => '?').join(',')})`);
        params.push(...categoryIds);
      }
    }
    if (req.query.onSale === '1') {
      const sale = await onSaleCondition();
      where.push(sale.sql);
      params.push(...sale.params);
    }
    if (brand) {
      where.push('p.brand_id=?');
      params.push(brand);
    }
    if (minPrice) {
      where.push('COALESCE(p.sale_price,p.price)>=?');
      params.push(minPrice);
    }
    if (maxPrice) {
      where.push('COALESCE(p.sale_price,p.price)<=?');
      params.push(maxPrice);
    }
    const order = sort === 'price_asc' ? 'COALESCE(p.sale_price,p.price) ASC' : sort === 'price_desc' ? 'COALESCE(p.sale_price,p.price) DESC' : 'p.id DESC';
    const safeLimit = Math.max(1, Number(limit) || 12);
    const safePage = Math.max(1, Number(page) || 1);
    const offset = (safePage - 1) * safeLimit;
    // Gộp cỡ rồi mới phân trang; danh mục vài trăm sản phẩm nên đọc hết dòng khớp là đủ nhanh.
    const rows = await query(`${productSelect} WHERE ${where.join(' AND ')} GROUP BY p.id ORDER BY ${order}`, params);
    ok(res, 'Thành công', { items: await toCards(rows, safeLimit, offset), total: collapseVariants(rows).length, page: safePage, limit: safeLimit });
  } catch (err) {
    next(err);
  }
};

export const getAllProductsAdmin = async (req, res, next) => {
  try {
    const rows = await query(`${productSelect} GROUP BY p.id ORDER BY p.id DESC`);
    ok(res, 'Thành công', await attachExpiryInfo(rows));
  } catch (err) {
    next(err);
  }
};

export const getProduct = async (req, res, next) => {
  try {
    const rows = await query(`${productSelect} WHERE p.id=? AND p.sell_online=1 GROUP BY p.id`, [req.params.id]);
    if (!rows.length) return fail(res, 404, 'Không tìm thấy sản phẩm');
    const batches = await getBatchesOnSale(rows);
    await attachVariants(rows);
    ok(res, 'Thành công', { ...rows[0], batches_on_sale: batches.get(rows[0].id) });
  } catch (err) {
    next(err);
  }
};

export const getProductBySlug = async (req, res, next) => {
  try {
    const rows = await query(`${productSelect} WHERE p.slug=? AND p.status=1 AND p.sell_online=1 GROUP BY p.id`, [req.params.slug]);
    if (!rows.length) return fail(res, 404, 'Không tìm thấy sản phẩm');
    const related = await query(`${productSelect} WHERE p.category_id=? AND p.id<>? AND COALESCE(p.variant_group,'')<>COALESCE(?, '-') AND p.status=1 AND p.sell_online=1 GROUP BY p.id`, [
      rows[0].category_id,
      rows[0].id,
      rows[0].variant_group
    ]);
    const batches = await getBatchesOnSale(rows);
    await attachVariants(rows);
    ok(res, 'Thành công', { product: { ...rows[0], batches_on_sale: batches.get(rows[0].id) }, related: await toCards(related, 4) });
  } catch (err) {
    next(err);
  }
};

export const createProduct = async (req, res, next) => {
  try {
    const fields = productFields;
    req.body = normalizeProductPayload({ usage_days: 30, audience: 'CHILD', cmpa_safe: 0, lactose_free: 0, sell_online: 1, track_expiry: 1, ...req.body });
    req.body.slug = req.body.slug || makeSlug(req.body.name);
    const values = fields.map((f) => req.body[f] ?? null);
    const result = await query(`INSERT INTO products(${fields.join(',')}) VALUES(${fields.map(() => '?').join(',')})`, values);
    ok(res, 'Thêm sản phẩm thành công', { id: result.insertId });
  } catch (err) {
    next(err);
  }
};

export const updateProduct = async (req, res, next) => {
  try {
    req.body = normalizeProductPayload(req.body);
    if (req.body.name && !req.body.slug) req.body.slug = makeSlug(req.body.name);
    const fields = productFields.filter((key) => Object.prototype.hasOwnProperty.call(req.body, key));
    if (!fields.length) return fail(res, 422, 'Không có dữ liệu cập nhật');
    await query(`UPDATE products SET ${fields.map((f) => `${f}=?`).join(',')} WHERE id=?`, [
      ...fields.map((f) => req.body[f]),
      req.params.id
    ]);
    ok(res, 'Cập nhật sản phẩm thành công');
  } catch (err) {
    next(err);
  }
};

export const deleteProduct = async (req, res, next) => {
  try {
    await query('DELETE FROM products WHERE id=?', [req.params.id]);
    ok(res, 'Xóa sản phẩm thành công');
  } catch (err) {
    next(err);
  }
};

export const featured = async (req, res, next) => {
  try {
    const rows = await query(`${productSelect} WHERE p.status=1 AND p.sell_online=1 AND p.is_featured=1 GROUP BY p.id ORDER BY p.id DESC`);
    ok(res, 'Thành công', await toCards(rows, 8));
  } catch (err) {
    next(err);
  }
};

export const latest = async (req, res, next) => {
  try {
    const rows = await query(`${productSelect} WHERE p.status=1 AND p.sell_online=1 GROUP BY p.id ORDER BY p.id DESC`);
    ok(res, 'Thành công', await toCards(rows, 8));
  } catch (err) {
    next(err);
  }
};

export const bestSelling = async (req, res, next) => {
  try {
    const rows = await query(`
      ${productSelect}
      LEFT JOIN order_details od ON od.product_id=p.id
      LEFT JOIN orders o ON o.id=od.order_id AND o.order_status='COMPLETED'
      WHERE p.status=1 AND p.sell_online=1
      GROUP BY p.id
      ORDER BY COALESCE(SUM(CASE WHEN o.id IS NULL THEN 0 ELSE od.quantity END),0) DESC, p.id DESC
    `);
    ok(res, 'Thành công', await toCards(rows, 8));
  } catch (err) {
    next(err);
  }
};
