// Service worker cho cả web (cửa hàng, quản trị, quầy): giữ khung ứng dụng để mở được khi mất mạng.
// Ảnh hàng đã xem cũng được giữ. Dữ liệu API (có đăng nhập) luôn đi thẳng ra mạng.
const CACHE = 'pos-shell-v1';
const SHELL = '/index.html';
// Tệp đã lưu dùng cho mọi yêu cầu cùng đường dẫn, kể cả khi máy chủ gửi Vary (Origin, mã nén).
const ANY = { ignoreVary: true };
// Tên tệp đổi mỗi khi nội dung đổi, nên lấy từ bộ đệm trước được.
const HASHED = /^\/(assets|uploads)\//;
// Tên cố định: có mạng thì lấy bản mới, mất mạng mới dùng bản đã lưu.
const NAMED = /^\/(images\/|[^/]+\.(png|svg|ico)$)/;
// Mở thẳng các đường dẫn này là xem dữ liệu của máy chủ, không phải trang của ứng dụng.
const SERVER = /^\/(api|uploads)(\/|$)/;

const isPage = (response) => response.ok && Boolean(response.headers.get('content-type')?.includes('text/html'));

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
  const hit = await cache.match(request, ANY);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
};

const networkFirst = async (request) => {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
  } catch (error) {
    const hit = await cache.match(request, ANY);
    if (hit) return hit;
    throw error;
  }
};

const savedShell = async () => (await caches.open(CACHE)).match(SHELL, ANY);

self.addEventListener('install', (event) => {
  event.waitUntil(fetch(SHELL).then((response) => {
    if (!isPage(response)) throw new Error(`shell ${response.status}`);
    return keepShell(response);
  }));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    if (SERVER.test(url.pathname)) return;
    // Có mạng thì dùng bản mới nhất; mất mạng hay máy chủ lỗi thì mở bản đã lưu.
    const page = fetch(request);
    event.respondWith(page.then(
      async (response) => (response.status >= 500 && await savedShell()) || response,
      savedShell
    ));
    event.waitUntil(page.then((response) => (isPage(response) ? keepShell(response.clone()) : null)).catch(() => {}));
    return;
  }
  if (HASHED.test(url.pathname)) event.respondWith(fromCacheFirst(request));
  else if (NAMED.test(url.pathname)) event.respondWith(networkFirst(request));
});
