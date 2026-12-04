// Nhiều đơn chờ cùng lúc tại quầy. Hàm thuần, trang Bán hàng chỉ hiển thị.
import { loadCart, newCart } from './cart.js';

const BOARD_KEY = 'pos_carts';
const OLD_CART_KEY = 'pos_cart';

const ticket = (no, cart = newCart()) => ({ customer: null, method: 'CASH', paid: '', moneySeen: false, ...cart, no });
const single = (cart) => ({ active: cart.client_uuid, carts: [cart] });

export const newBoard = () => single(ticket(1));

export const activeCart = (board) => board.carts.find((c) => c.client_uuid === board.active) || board.carts[0];

export const selectCart = (board, id) => ({ ...board, active: id });

export const addCart = (board) => {
  const cart = ticket(Math.max(...board.carts.map((c) => c.no)) + 1);
  return { active: cart.client_uuid, carts: [...board.carts, cart] };
};

// patch là object các trường cần đổi, hoặc hàm nhận giỏ cũ trả giỏ mới.
export const updateCart = (board, id, patch) => ({
  ...board,
  carts: board.carts.map((c) => {
    if (c.client_uuid !== id) return c;
    return typeof patch === 'function' ? patch(c) : { ...c, ...patch };
  })
});

export const closeCart = (board, id) => {
  const index = board.carts.findIndex((c) => c.client_uuid === id);
  const carts = board.carts.filter((c) => c.client_uuid !== id);
  if (!carts.length) return newBoard();
  if (board.active !== id) return { ...board, carts };
  return { active: carts[Math.min(index, carts.length - 1)].client_uuid, carts };
};

export const saveBoard = (storage, board) => storage.setItem(BOARD_KEY, JSON.stringify(board));

export const loadBoard = (storage) => {
  try {
    const board = JSON.parse(storage.getItem(BOARD_KEY));
    if (board?.carts?.length && board.carts.every((c) => c.client_uuid && Array.isArray(c.lines))) return board;
  } catch {
    // dữ liệu hỏng: bỏ, mở bảng mới
  }
  if (storage.getItem(OLD_CART_KEY) === null) return newBoard();
  // Máy đang dùng bản một đơn: mang giỏ cũ sang, kể cả đơn đang chờ máy chủ xác nhận.
  const old = loadCart(storage);
  const pending = old.pending;
  const board = single(ticket(1, pending ? { ...old, method: pending.sale.payment_method, paid: pending.paid || '' } : old));
  storage.removeItem(OLD_CART_KEY);
  saveBoard(storage, board);
  return board;
};

export const cashSuggestions = (total) => (total > 0
  ? [...new Set([total, ...[10000, 50000, 100000, 200000, 500000].map((step) => Math.ceil(total / step) * step)])].sort((a, b) => a - b)
  : []);

// Cùng cách tính với máy chủ: hoàn theo tỷ lệ tiền thực thu, trả hết đơn thì hoàn đúng phần còn lại.
export const refundPreview = (order, quantities) => {
  const subtotal = order.items.reduce((sum, i) => sum + Number(i.total_price), 0);
  const ratio = subtotal ? Number(order.total_amount) / subtotal : 0;
  const open = Number(order.total_amount) - Number(order.refunded || 0);
  const picked = order.items.filter((i) => quantities[i.id] > 0);
  if (!picked.length) return 0;
  if (order.items.every((i) => i.quantity === i.returned_quantity + (quantities[i.id] || 0))) return open;
  return Math.min(open, picked.reduce((sum, i) => sum + Math.round((Number(i.total_price) / i.quantity) * quantities[i.id] * ratio), 0));
};
