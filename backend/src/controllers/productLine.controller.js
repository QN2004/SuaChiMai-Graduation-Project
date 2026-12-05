// Một sản phẩm nhiều size/quy cách do quản trị sửa chung một lần. Trong CSDL mỗi size vẫn là một dòng
// products (giá, tồn, lô, mã vạch riêng), cùng variant_group; thông tin chung được ghi đồng loạt ở đây.
import { pool } from '../config/db.js';
import { fail, ok } from '../utils/response.js';
import { makeSlug } from '../utils/slug.js';
import { normalizeProductPayload, productFields } from './product.controller.js';

const SIZE_FIELDS = ['price', 'sale_price', 'usage_days', 'net_weight_g', 'weight', 'image', 'diaper_size', 'fit_min_kg', 'fit_max_kg', 'status', 'age_range'];
const LINE_FIELDS = ['category_id', 'brand_id', 'image', 'age_range', 'audience', 'stage_min_months', 'stage_max_months', 'cmpa_safe', 'lactose_free', 'sell_online', 'track_expiry', 'origin', 'ingredients', 'benefits', 'usage_instructions', 'short_description', 'description', 'is_featured'];

const pick = (source, keys) => Object.fromEntries(keys.filter((key) => source[key] !== undefined).map((key) => [key, source[key]]));

class Refused extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const parseLine = (body) => {
  const name = String(body?.name ?? '').trim();
  if (!name || name.length > 120) throw new Refused(422, 'Tên sản phẩm cần từ 1 đến 120 ký tự');
  if (!Array.isArray(body.sizes) || !body.sizes.length || body.sizes.length > 20) throw new Refused(422, 'Cần từ 1 đến 20 size');
  const seen = new Set();
  const sizes = body.sizes.map((size) => {
    const label = String(size?.label ?? '').trim();
    if (!label || label.length > 30) throw new Refused(422, 'Mỗi size cần tên từ 1 đến 30 ký tự');
    if (seen.has(label.toLowerCase())) throw new Refused(422, `Size ${label} bị trùng`);
    seen.add(label.toLowerCase());
    if (size.price === '' || size.price === null || !(Number(size.price) >= 0)) throw new Refused(422, `Giá của size ${label} không hợp lệ`);
    const own = pick(size, SIZE_FIELDS);
    // Size không có ảnh hoặc mô tả tuổi riêng thì dùng của sản phẩm.
    for (const key of ['image', 'age_range']) if (!own[key]) delete own[key];
    return { id: size.id ? Number(size.id) : null, label, data: { ...pick(body, LINE_FIELDS), ...own } };
  });
  return { name, sizes };
};

const freeSlug = async (conn, name, id) => {
  const base = makeSlug(name);
  for (let n = 1; ; n += 1) {
    const slug = n === 1 ? base : `${base}-${n}`;
    const [used] = await conn.execute('SELECT id FROM products WHERE slug=? AND id<>?', [slug, id || 0]);
    if (!used.length) return slug;
  }
};

// Các dòng products thuộc sản phẩm chứa :id (một dòng nếu sản phẩm chưa chia size).
const lockLine = async (conn, id) => {
  const [[row]] = await conn.execute('SELECT * FROM products WHERE id=? FOR UPDATE', [id]);
  if (!row) throw new Refused(404, 'Không tìm thấy sản phẩm');
  if (!row.variant_group) return [row];
  const [rows] = await conn.execute('SELECT * FROM products WHERE variant_group=? FOR UPDATE', [row.variant_group]);
  return rows;
};

const removeSize = async (conn, row) => {
  const [[used]] = await conn.execute(
    'SELECT EXISTS(SELECT 1 FROM order_details WHERE product_id=?) OR EXISTS(SELECT 1 FROM product_batches WHERE product_id=?) AS yes',
    [row.id, row.id]
  );
  if (Number(used.yes)) throw new Refused(409, `Không bỏ được size ${row.variant_label || row.name}: đã có đơn hàng hoặc lô hàng. Hãy bỏ chọn “Đang bán” cho size này.`);
  await conn.execute('DELETE FROM products WHERE id=?', [row.id]);
};

const saveLine = async (conn, lineId, body) => {
  const { name, sizes } = parseLine(body);
  const current = lineId ? await lockLine(conn, lineId) : [];
  const byId = new Map(current.map((row) => [row.id, row]));
  if (sizes.some((size) => size.id && !byId.has(size.id))) throw new Refused(422, 'Có size không thuộc sản phẩm này');
  const [namesakes] = await conn.execute('SELECT id FROM products WHERE variant_group=?', [name]);
  if (namesakes.some((row) => !byId.has(row.id))) throw new Refused(409, `Đã có sản phẩm tên “${name}”`);

  const kept = new Set(sizes.map((size) => size.id));
  for (const row of current.filter((r) => !kept.has(r.id))) await removeSize(conn, row);

  const ids = [];
  for (const { id, label, data } of sizes) {
    const old = byId.get(id);
    // Đổi tên sản phẩm hoặc tên size mới đặt lại tên và đường dẫn; còn lại giữ nguyên.
    const renamed = !old || old.variant_group !== name || old.variant_label !== label;
    const values = normalizeProductPayload({
      ...(old ? {} : { usage_days: 30, audience: 'CHILD', cmpa_safe: 0, lactose_free: 0, sell_online: 1, track_expiry: 1, status: 1, is_featured: 0 }),
      ...data,
      variant_group: name,
      variant_label: label
    });
    if (renamed) {
      values.name = `${name} ${label}`;
      values.slug = await freeSlug(conn, values.name, id);
    }
    const fields = productFields.filter((key) => values[key] !== undefined);
    const params = fields.map((key) => values[key]);
    if (old) {
      await conn.execute(`UPDATE products SET ${fields.map((f) => `${f}=?`).join(',')} WHERE id=?`, [...params, id]);
      ids.push(id);
    } else {
      const [result] = await conn.execute(`INSERT INTO products(${fields.join(',')}) VALUES(${fields.map(() => '?').join(',')})`, params);
      ids.push(result.insertId);
    }
  }
  return ids;
};

const inTransaction = async (res, next, work) => {
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();
    const [message, data] = await work(conn);
    await conn.commit();
    ok(res, message, data);
  } catch (err) {
    await conn?.rollback();
    if (err instanceof Refused) return fail(res, err.status, err.message);
    next(err);
  } finally {
    conn?.release();
  }
};

export const createLine = (req, res, next) => inTransaction(res, next, async (conn) => ['Thêm sản phẩm thành công', { ids: await saveLine(conn, null, req.body) }]);

export const updateLine = (req, res, next) => inTransaction(res, next, async (conn) => ['Cập nhật sản phẩm thành công', { ids: await saveLine(conn, req.params.id, req.body) }]);

export const deleteLine = (req, res, next) => inTransaction(res, next, async (conn) => {
  for (const row of await lockLine(conn, req.params.id)) await conn.execute('DELETE FROM products WHERE id=?', [row.id]);
  return ['Xóa sản phẩm thành công'];
});
