// Nút ngắt mạng của quầy: giả lập mất internet cho riêng các trang /pos, web bán hàng không bị ảnh hưởng.
const KEY = 'pos_cut';

export const isCut = (storage) => storage.getItem(KEY) === '1';

export const setCut = (storage, on) => (on ? storage.setItem(KEY, '1') : storage.removeItem(KEY));

export const blocksRequest = (storage, pathname) => /^\/pos(\/|$)/.test(pathname) && isCut(storage);
