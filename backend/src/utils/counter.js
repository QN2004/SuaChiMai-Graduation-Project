// Quy tắc bán tại quầy: khách cầm hàng trên tay nên chỉ chặn lô đã hết hạn (không cộng ngày giao),
// và nhận cả khi tồn trên phần mềm không đủ (ghi lệch kho để kiểm tra sau).
import { EXPIRY_CONFIG, allocateFEFO, batchPrice, classifyBatch, effectiveDiscount, todayVN } from './expiry.js';

const DAY_MS = 86400000;
const daysBetween = (from, to) => (Date.parse(String(to).slice(0, 10)) - Date.parse(from)) / DAY_MS;

export const allocateCounter = (batches, baseQty, usageDays, today = todayVN()) => {
  const usable = batches.filter((b) => Number(b.remaining) > 0 && (!b.expiry_date || String(b.expiry_date).slice(0, 10) >= today));
  const available = usable.reduce((sum, b) => sum + Number(b.remaining), 0);
  const taken = Math.min(baseQty, available);
  const parts = taken > 0 ? allocateFEFO(usable, taken) : [];
  const shortDated = parts.some((p) => p.batch.expiry_date && daysBetween(today, p.batch.expiry_date) < (Number(usageDays) || 0));
  return { parts, shortage: baseQty - taken, shortDated };
};

// Mức xả của lô khi bán tại quầy: như web, chỉ tính khi lô đang cận date. Khách cầm hàng về ngay nên
// không cộng thời gian giao: lô web đã ngừng bán mà chưa hết hạn vẫn giữ mức giảm đã duyệt.
export const counterDiscount = (batch, today = todayVN()) =>
  effectiveDiscount(batch, classifyBatch(batch, 0, today, { nearExpiryPercent: EXPIRY_CONFIG.nearExpiryPercent, deliveryDays: 0 }));

// Số tiền được trừ trên một dòng: chỉ các đơn vị nhỏ nhất lấy từ lô đang xả.
export const clearanceOff = (parts, unitPrice, factor, today = todayVN()) => parts.reduce((sum, part) => {
  const percent = counterDiscount(part.batch, today);
  return percent ? sum + Math.round(((unitPrice - batchPrice(unitPrice, percent)) * part.quantity) / factor) : sum;
}, 0);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const METHODS = ['CASH', 'QR_TRANSFER'];
const MAX_AHEAD_MS = 10 * 60 * 1000;
const isPositiveInt = (value) => Number.isInteger(value) && value > 0;
const isMoney = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0;

export const saleSubtotal = (items) => items.reduce((sum, item) => sum + item.unit_price * item.quantity - (item.clearance_discount || 0), 0);

// Trả về thông báo lỗi, hoặc null nếu đơn hợp lệ.
export const validateSale = (body, now = new Date()) => {
  const { client_uuid: uuid, receipt_code: receipt, sold_at: soldAt, payment_method: method, discount_amount: discount = 0, items } = body || {};
  if (!UUID.test(String(uuid || ''))) return 'Mã đơn (client_uuid) không hợp lệ';
  if (!String(receipt || '').trim() || String(receipt).length > 40) return 'Mã hóa đơn không hợp lệ';
  const soldTime = Date.parse(soldAt);
  if (typeof soldAt !== 'string' || Number.isNaN(soldTime)) return 'Thời điểm bán không hợp lệ';
  if (soldTime > now.getTime() + MAX_AHEAD_MS) return 'Thời điểm bán đang ở tương lai, kiểm tra đồng hồ máy';
  if (!METHODS.includes(method)) return 'Cách trả tiền không hợp lệ';
  if (!Array.isArray(items) || !items.length) return 'Đơn chưa có sản phẩm';
  for (const item of items) {
    if (!isPositiveInt(item?.product_id)) return 'Sản phẩm không hợp lệ';
    if (!isPositiveInt(item.quantity) || !isPositiveInt(item.unit_factor)) return 'Số lượng phải là số nguyên dương';
    if (!isMoney(item.unit_price)) return 'Đơn giá không hợp lệ';
    const off = item.clearance_discount ?? 0;
    if (!isMoney(off) || off > item.unit_price * item.quantity) return 'Giảm giá cận date không hợp lệ';
  }
  if (!isMoney(discount) || discount > saleSubtotal(items)) return 'Giảm giá không hợp lệ';
  if (body.customer_id !== undefined && body.customer_id !== null && !isPositiveInt(body.customer_id)) return 'Khách hàng không hợp lệ';
  return null;
};

// Hàng chưa nhập mã của nhà sản xuất vẫn quét được: EAN-13 đầu 20 là dải cửa hàng tự cấp.
export const internalBarcode = (productId) => {
  const digits = `20${String(productId).padStart(10, '0')}`;
  const sum = [...digits].reduce((total, digit, i) => total + Number(digit) * (i % 2 ? 3 : 1), 0);
  return `${digits}${(10 - (sum % 10)) % 10}`;
};
