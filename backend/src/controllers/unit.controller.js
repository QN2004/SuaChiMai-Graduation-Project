// Đơn vị bán (hộp, lốc, thùng) và mã vạch. factor = số đơn vị nhỏ nhất trong một đơn vị bán.
import { pool, query } from '../config/db.js';
import { fail, ok } from '../utils/response.js';

const MAX_UNITS = 20;

// Trả về { units } đã chuẩn hóa, hoặc { error }.
const parseUnits = (input) => {
  if (!Array.isArray(input) || input.length > MAX_UNITS) return { error: `Danh sách đơn vị không hợp lệ (tối đa ${MAX_UNITS})` };
  const units = [];
  for (const raw of input) {
    const name = String(raw?.name ?? '').trim();
    const barcode = String(raw?.barcode ?? '').trim() || null;
    const price = raw?.price === '' || raw?.price === null ? NaN : Number(raw?.price);
    if (!name || name.length > 40) return { error: 'Tên đơn vị từ 1 đến 40 ký tự' };
    if (!Number.isInteger(raw.factor) || raw.factor < 1) return { error: `Quy đổi của ${name} phải là số nguyên dương` };
    if (!Number.isFinite(price) || price < 0) return { error: `Giá của ${name} không hợp lệ` };
    if (barcode && barcode.length > 64) return { error: `Mã vạch của ${name} quá dài` };
    if (units.some((u) => u.name.toLowerCase() === name.toLowerCase())) return { error: `Đơn vị ${name} bị trùng` };
    if (barcode && units.some((u) => u.barcode === barcode)) return { error: `Mã vạch ${barcode} bị nhập hai lần` };
    units.push({ name, factor: raw.factor, barcode, price });
  }
  return { units };
};

export const listUnits = async (req, res, next) => {
  try {
    const rows = await query('SELECT id, name, factor, barcode, price FROM product_units WHERE product_id=? ORDER BY factor, id', [req.params.id]);
    ok(res, 'Thành công', rows.map((row) => ({ ...row, price: Number(row.price) })));
  } catch (err) {
    next(err);
  }
};

// Thay toàn bộ danh sách. Đơn vị giữ nguyên tên thì giữ nguyên id (giỏ đang bán ở quầy còn khớp).
export const saveUnits = async (req, res, next) => {
  const { units, error } = parseUnits(req.body?.units);
  if (error) return fail(res, 422, error);
  const productId = req.params.id;
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();
    const [products] = await conn.execute('SELECT id FROM products WHERE id=? FOR UPDATE', [productId]);
    if (!products.length) {
      await conn.rollback();
      return fail(res, 404, 'Không tìm thấy sản phẩm');
    }
    for (const { barcode } of units.filter((u) => u.barcode)) {
      const [used] = await conn.execute(
        'SELECT p.name FROM product_units u JOIN products p ON p.id=u.product_id WHERE u.barcode=? AND u.product_id<>?',
        [barcode, productId]
      );
      if (used.length) {
        await conn.rollback();
        return fail(res, 409, `Mã vạch ${barcode} đã dùng cho ${used[0].name}`);
      }
    }
    const [current] = await conn.execute('SELECT id, name FROM product_units WHERE product_id=?', [productId]);
    const idByName = new Map(current.map((u) => [u.name.toLowerCase(), u.id]));
    const kept = new Set(units.map((u) => idByName.get(u.name.toLowerCase())).filter(Boolean));
    for (const old of current.filter((u) => !kept.has(u.id))) {
      await conn.execute('DELETE FROM product_units WHERE id=?', [old.id]);
    }
    // Gỡ mã trước để đổi mã qua lại giữa hai đơn vị không vướng ràng buộc duy nhất.
    await conn.execute('UPDATE product_units SET barcode=NULL WHERE product_id=?', [productId]);
    for (const unit of units) {
      const id = idByName.get(unit.name.toLowerCase());
      const values = [unit.name, unit.factor, unit.barcode, unit.price];
      if (id) await conn.execute('UPDATE product_units SET name=?, factor=?, barcode=?, price=? WHERE id=?', [...values, id]);
      else await conn.execute('INSERT INTO product_units(name, factor, barcode, price, product_id) VALUES(?,?,?,?,?)', [...values, productId]);
    }
    await conn.commit();
    ok(res, 'Đã lưu đơn vị và mã vạch');
  } catch (err) {
    await conn?.rollback();
    // Tên chỉ khác dấu, hoặc người khác vừa lưu cùng mã.
    if (err.code === 'ER_DUP_ENTRY') return fail(res, 409, 'Tên đơn vị hoặc mã vạch bị trùng');
    next(err);
  } finally {
    conn?.release();
  }
};
