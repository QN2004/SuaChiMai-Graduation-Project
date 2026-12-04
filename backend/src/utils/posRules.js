// Quy tắc dữ liệu dùng chung cho các nghiệp vụ tại quầy.
export class SaleError extends Error {
  constructor(message, status = 422) {
    super(message);
    this.status = status;
  }
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const MONEY_METHODS = ['CASH', 'QR_TRANSFER'];
const MAX_MONEY = 1e10;

export const vnDay = (date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(date);
export const roundMoney = (value) => Math.round(value * 100) / 100;
export const isAmount = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= MAX_MONEY;
export const text = (value, max) => String(value ?? '').trim().slice(0, max) || null;

// Khoảng thời gian của một ngày theo giờ Việt Nam: [đầu ngày, đầu ngày kế tiếp).
export const dayRange = (date) => {
  const start = new Date(`${date}T00:00:00+07:00`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date)) || Number.isNaN(start.getTime())) throw new SaleError('Ngày không hợp lệ');
  return [start, new Date(start.getTime() + 86400000)];
};
