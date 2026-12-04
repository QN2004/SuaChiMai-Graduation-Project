// Service worker của quầy (phạm vi /pos): giữ khung ứng dụng để mở được khi mất mạng.
// Ảnh hàng đã xem cũng được giữ. Dữ liệu API (có đăng nhập) luôn đi thẳng ra mạng.
const CACHE = 'pos-shell-v1';
const SHELL = '/index.html';
// Tên tệp đổi mỗi khi nội dung đổi, nên lấy từ bộ đệm trước được.
const STATIC = /^\/(assets\/|uploads\/|images\/|pos-[^/]*\.png$)/;

const assetsIn = (html) => [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);

// Lưu trang mới cùng các tệp nó cần, rồi bỏ mã và kiểu của bản cũ.
const keepShell = async (response) => {
  const cache = await caches.open(CACHE);
  const assets = assetsIn(await response.clone().text());
  await cache.addAll(assets);
  await cache.put(SHELL, response);
  for (const request of await cache.keys()) {
    const path = new URL(request.url).pathname;
    if (/^\/assets\/.*\.(js|css)$/.test(path) && !assets.includes(path)) await cache.delete(request);
  }
};

const fromCacheFirst = async (request) => {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
};

self.addEventListener('install', (event) => {
  event.waitUntil(fetch(SHELL).then(keepShell));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    // Có mạng thì dùng bản mới nhất; mất mạng thì mở bản đã lưu.
    const page = fetch(request);
    event.respondWith(page.catch(async () => (await caches.open(CACHE)).match(SHELL)));
    event.waitUntil(page.then((response) => (response.ok ? keepShell(response.clone()) : null)).catch(() => {}));
    return;
  }
  if (STATIC.test(url.pathname)) event.respondWith(fromCacheFirst(request));
});
