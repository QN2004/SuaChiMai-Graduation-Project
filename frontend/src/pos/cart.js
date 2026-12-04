// Giỏ hàng tại quầy: hàm thuần để chạy được test, trang PosPage chỉ hiển thị.
const CART_KEY = 'pos_cart';
const DEVICE_KEY = 'pos_device';
const COUNTER_KEY = 'pos_receipt_counter';

// crypto.randomUUID chỉ có trên https / localhost; máy quầy có thể mở bằng IP nội bộ.
const uuid = () => {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

export const newCart = () => ({ client_uuid: uuid(), lines: [], discount: 0, pending: null });

export const addUnit = (cart, product, unit) => {
  const key = `${product.id}:${unit.id ?? 0}`;
  const exists = cart.lines.some((line) => line.key === key);
  const lines = exists
    ? cart.lines.map((line) => (line.key === key ? { ...line, quantity: line.quantity + 1 } : line))
    : [...cart.lines, { key, product_id: product.id, name: product.name, unit_id: unit.id, unit_name: unit.name, unit_factor: unit.factor, unit_price: unit.price, quantity: 1 }];
  return { ...cart, lines };
};

export const addByBarcode = (cart, catalog, code) => {
  for (const product of catalog.products) {
    const unit = product.units.find((u) => u.barcode && u.barcode === code);
    if (unit) return { cart: addUnit(cart, product, unit), found: true };
  }
  return { cart, found: false };
};

export const setQuantity = (cart, key, quantity) => ({
  ...cart,
  lines: quantity > 0
    ? cart.lines.map((line) => (line.key === key ? { ...line, quantity: Math.floor(quantity) } : line))
    : cart.lines.filter((line) => line.key !== key)
});

// Tiền một dòng sau khi trừ phần lô cận date (clearance do planLines tính).
export const lineTotal = (line) => line.unit_price * line.quantity - (line.clearance || 0);

export const totals = (cart, paid = 0) => {
  const subtotal = cart.lines.reduce((sum, line) => sum + lineTotal(line), 0);
  const discount = Math.min(Math.max(Number(cart.discount) || 0, 0), subtotal);
  const total = subtotal - discount;
  return { subtotal, discount, total, change: (Number(paid) || 0) - total };
};

const DAY_MS = 86400000;

// Xem trước lô sẽ xuất cho từng dòng và tiền được trừ (cùng quy tắc với máy chủ: bỏ lô hết hạn, gần hạn xuất trước).
export const planLines = (cart, catalog, today) => {
  const left = new Map();
  const products = new Map(catalog.products.map((p) => [p.id, p]));
  return cart.lines.map((line) => {
    const product = products.get(line.product_id);
    let need = line.quantity * line.unit_factor;
    const parts = [];
    let clearance = 0;
    for (const batch of product?.batches || []) {
      if (batch.expiry_date && batch.expiry_date < today) continue;
      const available = left.has(batch.id) ? left.get(batch.id) : Number(batch.remaining);
      const take = Math.min(available, need);
      if (take <= 0) continue;
      left.set(batch.id, available - take);
      need -= take;
      const percent = batch.discount_percent;
      if (percent) clearance += Math.round(((line.unit_price - Math.round((line.unit_price * (100 - percent)) / 100)) * take) / line.unit_factor);
      parts.push({ lot_number: batch.lot_number, expiry_date: batch.expiry_date, quantity: take, ...(percent ? { discount_percent: percent } : {}) });
    }
    const shortDated = parts.some((p) => p.expiry_date && (Date.parse(p.expiry_date) - Date.parse(today)) / DAY_MS < product.usage_days);
    return { ...line, parts, clearance, shortage: need, shortDated };
  });
};

// Giá một đơn vị trên kệ, đã trừ nếu lô bán ra kế tiếp đang xả.
export const shelfPrice = (product, unit, today) =>
  lineTotal(planLines(addUnit({ lines: [] }, product, unit), { products: [product] }, today)[0]);

const plain = (text) => String(text || '').normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLowerCase();

export const searchProducts = (catalog, text) => {
  const words = plain(text).split(/\s+/).filter(Boolean);
  return catalog.products.filter((p) => {
    const haystack = plain(`${p.name} ${p.units.map((u) => u.barcode || '').join(' ')}`);
    return words.every((word) => haystack.includes(word));
  });
};

const onSale = (p) => Boolean(p.sale_percent || p.clearance_percent);

export const filterShelf = (products, key) => (key === 'sale' ? products.filter(onSale) : products);

export const toSale = (cart, { paymentMethod, receiptCode, soldAt }) => ({
  client_uuid: cart.client_uuid,
  receipt_code: receiptCode,
  sold_at: soldAt,
  payment_method: paymentMethod,
  discount_amount: totals(cart).discount,
  ...(paymentMethod === 'QR_TRANSFER' && cart.zalo ? { zalopay_txn: cart.zalo.txn_ref } : {}),
  ...(cart.customer ? { customer_id: cart.customer.id } : {}),
  items: cart.lines.map(({ product_id, unit_id, unit_name, unit_factor, quantity, unit_price, clearance }) => ({
    product_id, unit_id, unit_name, unit_factor, quantity, unit_price, ...(clearance ? { clearance_discount: clearance } : {})
  }))
});

// Máy chủ từ chối rõ ràng (đơn chắc chắn chưa lưu). Mất mạng, 401, lỗi 5xx: chưa biết, phải gửi lại đúng đơn đó.
export const isRejected = (error) => error?.status >= 400 && error.status < 500 && error.status !== 401;

export const saveCart = (storage, cart) => storage.setItem(CART_KEY, JSON.stringify(cart));

export const loadCart = (storage) => {
  try {
    const cart = JSON.parse(storage.getItem(CART_KEY));
    if (cart?.client_uuid && Array.isArray(cart.lines)) return cart;
  } catch {
    // dữ liệu hỏng: bỏ, tạo giỏ mới
  }
  return newCart();
};

export const nextReceiptCode = (storage, date = new Date()) => {
  let device = storage.getItem(DEVICE_KEY);
  if (!device) {
    device = Math.random().toString(36).slice(2, 4).toUpperCase().padEnd(2, '0');
    storage.setItem(DEVICE_KEY, device);
  }
  const day = `${String(date.getDate()).padStart(2, '0')}${String(date.getMonth() + 1).padStart(2, '0')}`;
  const [lastDay, lastNumber] = String(storage.getItem(COUNTER_KEY) || '').split(':');
  const number = lastDay === day ? Number(lastNumber) + 1 : 1;
  storage.setItem(COUNTER_KEY, `${day}:${number}`);
  return `M${device}-${day}-${String(number).padStart(3, '0')}`;
};

// Đơn đã đưa mã thanh toán cho khách thì giữ nguyên mã hóa đơn đó khi lưu, để đối chiếu được.
export const receiptCodeFor = (cart, storage, date) => cart.receiptCode || nextReceiptCode(storage, date);

// Ghi chú giao hàng chỉ có nghĩa trên web; tại quầy khách cầm hộp thật.
export const tidyName = (name) => name.replace(/\s*[-*(]\s*giao (bao bì|mẫu) ngẫu nhiên\s*\)?\s*$/i, '');

export const stockLevel = (stock) => (stock <= 0 ? 'out' : stock <= 5 ? 'low' : 'ok');

export const inCart = (cart) => cart.lines.reduce((counts, line) => counts.set(line.product_id, (counts.get(line.product_id) || 0) + line.quantity), new Map());
