import { pool, query } from '../config/db.js';
import { todayVN } from '../utils/expiry.js';
import { allocateCounter, clearanceOff, counterDiscount, internalBarcode, saleSubtotal } from '../utils/counter.js';
import { SaleError, dayRange, roundMoney, vnDay } from '../utils/posRules.js';
import { restoreStock, syncProductStock } from './stock.service.js';

export { SaleError };

// Danh mục cho quầy: mọi sản phẩm đang bán (cả hàng không bán online), đơn vị và lô còn hạn.
export const getCatalog = async () => {
  const [products, units, batches] = await Promise.all([
    query(`SELECT p.id, p.name, p.image, p.price, p.sale_price, p.usage_days, p.stock, p.track_expiry, c.name AS category_name
      FROM products p LEFT JOIN categories c ON c.id=p.category_id WHERE p.status=1 ORDER BY p.name`),
    query('SELECT id, product_id, name, factor, barcode, price FROM product_units ORDER BY factor, id'),
    query(
      `SELECT id, product_id, lot_number, manufactured_date, expiry_date, remaining, discount_percent FROM product_batches
       WHERE remaining > 0 AND (expiry_date IS NULL OR expiry_date >= ?)
       ORDER BY expiry_date IS NULL, expiry_date, id`,
      [todayVN()]
    )
  ]);
  const group = (rows) => rows.reduce((map, { product_id: id, ...row }) => map.set(id, [...(map.get(id) || []), row]), new Map());
  const unitsBy = group(units.map((u) => ({ ...u, price: Number(u.price) })));
  const batchesBy = group(batches);
  // Giá quầy lấy theo đơn vị; giá khuyến mãi của sản phẩm chỉ áp khi chưa khai đơn vị riêng.
  const saleInfo = (p) => {
    const reduced = !unitsBy.has(p.id) && Number(p.sale_price) > 0 && Number(p.sale_price) < Number(p.price);
    return {
      original_price: reduced ? Number(p.price) : null,
      sale_percent: reduced ? Math.round((1 - Number(p.sale_price) / Number(p.price)) * 100) : null
    };
  };
  // Mỗi lô kèm mức xả quầy được trừ; nhãn trên kệ lấy theo lô bán ra kế tiếp.
  const lotsOf = (p) => (batchesBy.get(p.id) || []).map((batch) => {
    const { manufactured_date: made, discount_percent: approved, ...lot } = batch;
    return { ...lot, discount_percent: counterDiscount(batch) };
  });
  const unitsOf = (p) => {
    const units = unitsBy.get(p.id) || [{ id: null, name: 'Sản phẩm', factor: 1, barcode: null, price: Number(p.sale_price || p.price) }];
    const single = units.find((u) => u.factor === 1);
    return units.map((u) => (u === single && !u.barcode ? { ...u, barcode: internalBarcode(p.id) } : u));
  };
  return {
    generated_at: new Date().toISOString(),
    products: products.map((p) => ({
      id: p.id,
      name: p.name,
      image: p.image,
      usage_days: p.usage_days,
      stock: p.stock,
      track_expiry: p.track_expiry,
      category_name: p.category_name,
      ...saleInfo(p),
      clearance_percent: lotsOf(p)[0]?.discount_percent || null,
      units: unitsOf(p),
      batches: lotsOf(p)
    }))
  };
};

const findByUuid = async (uuid) => {
  const [order] = await query('SELECT id, receipt_code, total_amount, needs_review FROM orders WHERE client_uuid=?', [uuid]);
  if (!order) return null;
  const issues = await query('SELECT product_id, missing_quantity AS missing FROM stock_issues WHERE order_id=?', [order.id]);
  return {
    id: order.id,
    receipt_code: order.receipt_code,
    total_amount: Number(order.total_amount),
    duplicate: true,
    needs_review: Boolean(order.needs_review),
    shortages: issues
  };
};

// Giá và hệ số hiện tại của đơn vị đang bán; null nếu đơn vị đã bị xóa.
const currentUnit = async (conn, product, unitId) => {
  if (!unitId) return { factor: 1, price: Number(product.sale_price || product.price) };
  const [rows] = await conn.execute('SELECT factor, price FROM product_units WHERE id=? AND product_id=?', [unitId, product.id]);
  return rows.length ? { factor: rows[0].factor, price: Number(rows[0].price) } : null;
};

// Đường duy nhất tạo đơn tại quầy. Gửi lại cùng client_uuid trả về đơn đã lưu.
export const createSale = async (body, staffId) => {
  const existing = await findByUuid(body.client_uuid);
  if (existing) return existing;

  const discount = body.discount_amount || 0;
  const total = roundMoney(saleSubtotal(body.items) - discount);
  const soldAt = new Date(body.sold_at);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    // Đơn bán lúc mất mạng có thể do người khác gửi bù: giữ người bán, ghi thêm người gửi.
    let sellerId = staffId;
    if (Number.isInteger(body.seller_id) && body.seller_id !== staffId) {
      const [rows] = await conn.execute("SELECT id FROM users WHERE id=? AND role IN ('staff','admin')", [body.seller_id]);
      if (rows.length) sellerId = body.seller_id;
    }
    // Khóa sản phẩm theo id tăng dần (cùng thứ tự với đơn web) để không deadlock.
    let customer = null;
    if (body.customer_id) {
      const [rows] = await conn.execute('SELECT id, name, phone FROM customers WHERE id=?', [body.customer_id]);
      if (!rows.length) throw new SaleError('Khách đã chọn không còn trong danh sách');
      [customer] = rows;
    }
    const products = new Map();
    for (const id of [...new Set(body.items.map((item) => item.product_id))].sort((a, b) => a - b)) {
      const [rows] = await conn.execute('SELECT id, name, price, sale_price, usage_days FROM products WHERE id=? FOR UPDATE', [id]);
      if (!rows.length) throw new SaleError(`Sản phẩm #${id} không tồn tại`);
      products.set(id, rows[0]);
    }

    const [order] = await conn.execute(
      `INSERT INTO orders(order_number, total_amount, payment_method, payment_status, order_status, completed_at,
         channel, client_uuid, receipt_code, staff_id, sold_at, discount_amount, customer_id, customer_name, phone, synced_by)
       VALUES(?,?,?,'PAID','COMPLETED',?,'POS',?,?,?,?,?,?,?,?,?)`,
      [`POS${Date.now()}${Math.floor(Math.random() * 1000)}`, total, body.payment_method, soldAt,
        body.client_uuid, String(body.receipt_code).trim(), sellerId, soldAt, discount,
        customer?.id ?? null, customer?.name ?? null, customer?.phone ?? null, sellerId === staffId ? null : staffId]
    );

    const shortages = new Map();
    let needsReview = false;
    for (const item of body.items) {
      const product = products.get(item.product_id);
      const unit = await currentUnit(conn, product, item.unit_id);
      if (!unit || unit.factor !== item.unit_factor || unit.price !== item.unit_price) needsReview = true;
      const unitName = String(item.unit_name || 'Sản phẩm').slice(0, 40);
      const [batches] = await conn.execute('SELECT * FROM product_batches WHERE product_id=? AND remaining>0 FOR UPDATE', [product.id]);
      const { parts, shortage } = allocateCounter(batches, item.quantity * item.unit_factor, product.usage_days, vnDay(soldAt));
      // Giữ đúng số quầy đã thu; lệch với mức xả máy chủ tính thì đánh dấu để kiểm tra.
      const off = item.clearance_discount || 0;
      if (off !== clearanceOff(parts, item.unit_price, item.unit_factor, vnDay(soldAt))) needsReview = true;
      const [detail] = await conn.execute(
        'INSERT INTO order_details(order_id, product_id, product_name, price, quantity, total_price, unit_name, unit_factor) VALUES(?,?,?,?,?,?,?,?)',
        [order.insertId, product.id, product.name, item.unit_price, item.quantity, roundMoney(item.unit_price * item.quantity - off), unitName, item.unit_factor]
      );
      for (const part of parts) {
        await conn.execute(
          'INSERT INTO order_detail_batches(order_detail_id, batch_id, lot_number, expiry_date, quantity) VALUES(?,?,?,?,?)',
          [detail.insertId, part.batch.id, part.batch.lot_number, part.batch.expiry_date, part.quantity]
        );
        await conn.execute('UPDATE product_batches SET remaining=remaining-? WHERE id=?', [part.quantity, part.batch.id]);
      }
      if (shortage) shortages.set(product.id, (shortages.get(product.id) || 0) + shortage);
    }

    for (const [productId, missing] of shortages) {
      await conn.execute('INSERT INTO stock_issues(order_id, product_id, missing_quantity) VALUES(?,?,?)', [order.insertId, productId, missing]);
    }
    needsReview = needsReview || shortages.size > 0;
    if (needsReview) await conn.execute('UPDATE orders SET needs_review=1 WHERE id=?', [order.insertId]);
    await syncProductStock(conn, [...products.keys()]);
    await conn.commit();
    return {
      id: order.insertId,
      receipt_code: String(body.receipt_code).trim(),
      total_amount: total,
      duplicate: false,
      needs_review: needsReview,
      shortages: [...shortages].map(([productId, missing]) => ({ product_id: productId, missing }))
    };
  } catch (err) {
    await conn.rollback();
    if (err.code === 'ER_DUP_ENTRY') {
      const saved = await findByUuid(body.client_uuid);
      if (saved) return saved;
    }
    throw err;
  } finally {
    conn.release();
  }
};

const saleSelect = `
  SELECT o.id, o.receipt_code, o.sold_at, o.total_amount, o.discount_amount, o.payment_method, o.order_status,
    o.needs_review, o.customer_id, o.customer_name, o.phone, u.full_name AS staff_name
  FROM orders o LEFT JOIN users u ON u.id=o.staff_id
  WHERE o.channel='POS'`;

// Gắn dòng hàng, lệch kho và tiền đã hoàn vào danh sách đơn.
const withLines = async (orders) => {
  if (!orders.length) return [];
  const ids = orders.map((o) => o.id);
  const [[items], [issues], [returns]] = await Promise.all([
    pool.query(
      `SELECT od.id, od.order_id, od.product_id, od.product_name, od.unit_name, od.unit_factor, od.price, od.quantity, od.total_price,
         (SELECT COALESCE(SUM(i.quantity),0) FROM pos_return_items i WHERE i.order_detail_id=od.id) AS returned_quantity
       FROM order_details od WHERE od.order_id IN (?) ORDER BY od.id`,
      [ids]
    ),
    pool.query('SELECT id, order_id, product_id, missing_quantity, note, resolved_at FROM stock_issues WHERE order_id IN (?) ORDER BY id', [ids]),
    pool.query('SELECT order_id, SUM(refund_amount) AS refunded FROM pos_returns WHERE order_id IN (?) GROUP BY order_id', [ids])
  ]);
  // Đơn web chưa giao của hàng bị thiếu: cửa hàng cần gọi khách đổi lô, đổi hàng hoặc hủy.
  const short = [...new Set(issues.filter((i) => !i.resolved_at).map((i) => i.product_id))];
  const [web] = short.length
    ? await pool.query(
      `SELECT DISTINCT od.product_id, o.id, o.order_number, o.customer_name, o.phone FROM orders o JOIN order_details od ON od.order_id=o.id
       WHERE o.channel='WEB' AND o.order_status IN ('PENDING','CONFIRMED') AND od.product_id IN (?) ORDER BY o.id`,
      [short]
    )
    : [[]];
  return orders.map((order) => ({
    ...order,
    refunded: Number(returns.find((r) => r.order_id === order.id)?.refunded || 0),
    items: items.filter((item) => item.order_id === order.id).map((item) => ({ ...item, returned_quantity: Number(item.returned_quantity) })),
    issues: issues.filter((issue) => issue.order_id === order.id)
      .map((issue) => ({ ...issue, web_orders: issue.resolved_at ? [] : web.filter((w) => w.product_id === issue.product_id) }))
  }));
};

// Đơn quầy theo ngày (giờ Việt Nam). search: tìm mã hóa đơn hoặc số điện thoại ở mọi ngày.
// needsReview không kèm ngày: mọi đơn còn cần kiểm tra.
export const listSales = async ({ date, needsReview = false, search = '' }) => {
  const where = [];
  const params = [];
  const term = String(search).trim();
  if (term) {
    where.push('(o.receipt_code LIKE ? OR o.phone LIKE ?)');
    params.push(`%${term}%`, `%${term}%`);
  } else if (date || !needsReview) {
    where.push('o.sold_at >= ? AND o.sold_at < ?');
    params.push(...dayRange(date || todayVN()));
  }
  if (needsReview) where.push('o.needs_review=1');
  const orders = await query(`${saleSelect}${where.map((w) => ` AND ${w}`).join('')} ORDER BY o.sold_at DESC, o.id DESC LIMIT 200`, params);
  return withLines(orders);
};

export const getSale = async (id) => {
  const orders = await query(`${saleSelect} AND o.id=?`, [id]);
  if (!orders.length) throw new SaleError('Không tìm thấy đơn tại quầy', 404);
  return (await withLines(orders))[0];
};

export const voidSale = async (orderId, adminId) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.execute("SELECT * FROM orders WHERE id=? AND channel='POS' FOR UPDATE", [orderId]);
    if (!rows.length) throw new SaleError('Không tìm thấy đơn tại quầy', 404);
    if (rows[0].order_status !== 'COMPLETED') throw new SaleError('Đơn này đã được hủy', 400);
    if (vnDay(rows[0].sold_at) !== todayVN()) throw new SaleError('Chỉ hủy được đơn bán trong ngày hôm nay', 400);
    const [returns] = await conn.execute('SELECT id FROM pos_returns WHERE order_id=? LIMIT 1', [orderId]);
    if (returns.length) throw new SaleError('Đơn đã có phiếu trả hàng, không hủy được', 400);
    await restoreStock(conn, orderId);
    await conn.execute(
      "UPDATE orders SET order_status='CANCELLED', cancel_reason='STORE', payment_status='UNPAID', completed_at=NULL, needs_review=0 WHERE id=?",
      [orderId]
    );
    await conn.execute(
      "UPDATE stock_issues SET resolved_by=?, resolved_at=NOW(), note='Đã hủy đơn' WHERE order_id=? AND resolved_at IS NULL",
      [adminId, orderId]
    );
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};

export const resolveIssue = async (issueId, adminId, note) => {
  const [issue] = await query('SELECT order_id, resolved_at FROM stock_issues WHERE id=?', [issueId]);
  if (!issue) throw new SaleError('Không tìm thấy lệch kho', 404);
  if (issue.resolved_at) throw new SaleError('Lệch kho này đã được xử lý', 400);
  await query('UPDATE stock_issues SET resolved_by=?, resolved_at=NOW(), note=? WHERE id=?', [adminId, String(note || '').trim().slice(0, 255) || null, issueId]);
  // Đơn hết lệch kho thì bỏ dấu cần kiểm tra.
  await query(
    'UPDATE orders SET needs_review=0 WHERE id=? AND NOT EXISTS (SELECT 1 FROM stock_issues WHERE order_id=? AND resolved_at IS NULL)',
    [issue.order_id, issue.order_id]
  );
};
