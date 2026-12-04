// Bán khi mất mạng: mọi đơn quầy đi qua hàng đợi trên máy rồi mới gửi. Một đường ghi đơn duy nhất
// nên có mạng hay không đều chạy như nhau; gửi lại an toàn vì máy chủ nhận theo client_uuid.
import { closeCart } from './board.js';
import { isRejected, planLines } from './cart.js';

const QUEUE_KEY = 'pos_queue';
const CATALOG_KEY = 'pos_catalog';

const read = (storage, key, fallback) => {
  try {
    return JSON.parse(storage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};

export const loadQueue = (storage) => {
  const queue = read(storage, QUEUE_KEY, []);
  return Array.isArray(queue) ? queue : [];
};
const saveQueue = (storage, queue) => storage.setItem(QUEUE_KEY, JSON.stringify(queue));
const uuidOf = (entry) => entry.sale.client_uuid;

export const enqueue = (storage, entry) => {
  const queue = loadQueue(storage);
  if (!queue.some((e) => uuidOf(e) === uuidOf(entry))) saveQueue(storage, [...queue, { error: null, ...entry }]);
};
export const discard = (storage, uuid) => saveQueue(storage, loadQueue(storage).filter((e) => uuidOf(e) !== uuid));
const mark = (storage, uuid, error) => saveQueue(storage, loadQueue(storage).map((e) => (uuidOf(e) === uuid ? { ...e, error } : e)));
export const retry = (storage, uuid) => mark(storage, uuid, null);

// Đơn còn tự gửi được (đơn bị máy chủ từ chối đứng chờ người xử lý).
export const waiting = (queue) => queue.filter((e) => !e.error);

// Gửi tuần tự. stopped: null = hết việc, 'offline' = thử lại sau, 'login' = phải đăng nhập lại.
export const flushQueue = async (storage, post) => {
  const sent = [];
  for (;;) {
    // Đọc lại mỗi vòng: có thể vừa bán thêm đơn trong lúc đang gửi.
    const [next] = waiting(loadQueue(storage));
    if (!next) return { sent, stopped: null };
    try {
      const result = await post(next.sale);
      discard(storage, uuidOf(next));
      sent.push({ entry: next, result });
    } catch (error) {
      if (!isRejected(error)) return { sent, stopped: error?.status === 401 ? 'login' : 'offline' };
      mark(storage, uuidOf(next), error.message || 'Máy chủ không nhận đơn này');
    }
  }
};

export const saveCatalog = (storage, catalog) => storage.setItem(CATALOG_KEY, JSON.stringify(catalog));
export const loadCatalog = (storage) => {
  const catalog = read(storage, CATALOG_KEY, null);
  return catalog?.products ? catalog : { products: [] };
};

// Tải sẵn ảnh hàng vào bộ đệm của quầy để mất mạng vẫn nhìn ra món. Lỗi từng ảnh thì bỏ qua.
export const keepImages = async (urls, { caches: store = globalThis.caches, fetch: get = globalThis.fetch } = {}) => {
  if (!store) return;
  const cache = await store.open('pos-shell-v1');
  for (const url of urls) {
    if (!url?.startsWith('/') || await cache.match(url)) continue;
    try {
      const response = await get(url);
      if (response.ok) await cache.put(url, response);
    } catch {
      return; // mất mạng giữa chừng
    }
  }
};

// Tồn hiển thị = tồn máy chủ trừ các đơn chưa gửi (kể cả đơn bị từ chối: hàng đã ra khỏi cửa hàng).
export const applyQueue = (catalog, queue, today) => {
  if (!queue.length) return catalog;
  const products = catalog.products.map((p) => ({ ...p, batches: p.batches.map((b) => ({ ...b })) }));
  const next = { ...catalog, products };
  const lines = queue.flatMap((e) => e.sale.items).map((item, key) => ({ ...item, key }));
  const used = new Map();
  for (const line of planLines({ lines }, next, today)) {
    for (const part of line.parts) used.set(`${line.product_id}:${part.lot_number}`, (used.get(`${line.product_id}:${part.lot_number}`) || 0) + part.quantity);
  }
  for (const product of products) {
    for (const batch of product.batches) batch.remaining = Number(batch.remaining) - (used.get(`${product.id}:${batch.lot_number}`) || 0);
  }
  return next;
};

// Bản trước giữ đơn đang chờ xác nhận ngay trong giỏ: chuyển sang hàng đợi.
export const drainPending = (board, storage) => board.carts.filter((c) => c.pending).reduce((next, cart) => {
  enqueue(storage, { sale: cart.pending.sale });
  return closeCart(next, cart.client_uuid);
}, board);
