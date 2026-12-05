import { query } from '../config/db.js';
import { variantOptions } from '../utils/variants.js';
import { attachExpiryInfo } from './stock.service.js';

// Gắn danh sách cỡ (variants) cho những sản phẩm thuộc một dòng có từ 2 cỡ đang bán online.
export const attachVariants = async (products) => {
  const names = [...new Set(products.map((p) => p.variant_group).filter(Boolean))];
  if (!names.length) return products;
  const rows = await query(
    `SELECT p.*, c.name AS category_name, b.name AS brand_name,
       COALESCE(AVG(r.rating),0) AS average_rating, COUNT(DISTINCT r.id) AS review_count
     FROM products p
     LEFT JOIN categories c ON c.id=p.category_id
     LEFT JOIN brands b ON b.id=p.brand_id
     LEFT JOIN reviews r ON r.product_id=p.id AND r.status=1
     WHERE p.status=1 AND p.sell_online=1 AND p.variant_group IN (${names.map(() => '?').join(',')})
     GROUP BY p.id`,
    names
  );
  const options = variantOptions(await attachExpiryInfo(rows));
  for (const product of products) {
    const list = options.get(product.variant_group);
    if (list?.length > 1) product.variants = list;
  }
  return products;
};
