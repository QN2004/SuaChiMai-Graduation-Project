import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import vm from 'node:vm';
import { keepSignedIn } from '../utils/session.js';

const publicFile = (name) => new URL(`../../public/${name}`, import.meta.url);

test('manifest quầy mở thẳng /pos trong cửa sổ riêng, có đủ icon để cài', () => {
  const manifest = JSON.parse(readFileSync(publicFile('pos.webmanifest'), 'utf8'));
  assert.deepEqual([manifest.start_url, manifest.scope, manifest.display], ['/pos', '/', 'standalone']);
  assert.ok(manifest.name && manifest.short_name);
  for (const size of ['192x192', '512x512']) assert.ok(manifest.icons.some((i) => i.sizes === size && i.purpose !== 'maskable'));
  assert.ok(manifest.icons.some((i) => i.purpose === 'maskable'));
  for (const icon of manifest.icons) {
    const png = readFileSync(publicFile(icon.src.slice(1)));
    assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, icon.sizes);
  }
  assert.ok(existsSync(publicFile('pos-sw.js')));
});

const ORIGIN = 'http://localhost:3000';
const SHELL = '<script type="module" src="/assets/app-1.js"></script><link rel="stylesheet" href="/assets/app-1.css">';

// Chạy service worker thật với mạng và bộ đệm giả.
const startWorker = () => {
  const stored = new Map();
  const net = { online: true, asked: [], html: SHELL };
  const key = (req) => new URL(typeof req === 'string' ? req : req.url, ORIGIN).pathname;
  const response = (body) => ({ ok: true, body, clone() { return response(body); }, text: async () => body });
  const fetch = async (req) => {
    if (!net.online) throw new TypeError('offline');
    const path = key(req);
    net.asked.push(path);
    return response(path.startsWith('/assets/') ? `file ${path}` : net.html);
  };
  const cache = {
    match: async (req) => stored.get(key(req))?.clone(),
    put: async (req, res) => { stored.set(key(req), res); },
    addAll: async (list) => { for (const item of list) stored.set(key(item), await fetch(item)); },
    keys: async () => [...stored.keys()].map((path) => ({ url: ORIGIN + path })),
    delete: async (req) => stored.delete(key(req))
  };
  const handlers = {};
  const self = { location: { origin: ORIGIN }, addEventListener: (type, fn) => { handlers[type] = fn; }, skipWaiting() {}, clients: { claim: async () => {} } };
  vm.runInNewContext(readFileSync(publicFile('pos-sw.js'), 'utf8'), { self, fetch, URL, caches: { open: async () => cache } });

  const fire = async (type, request) => {
    const waits = [];
    let answer;
    handlers[type]({ request, waitUntil: (p) => waits.push(p), respondWith: (p) => { answer = p; } });
    const result = answer ? await answer : undefined;
    await Promise.all(waits);
    return result;
  };
  const get = (path, mode = 'cors', method = 'GET') => fire('fetch', { url: ORIGIN + path, mode, method });
  return { net, stored, install: () => fire('install'), get };
};

test('đã cài thì mất mạng vẫn mở được khung quầy', async () => {
  const sw = startWorker();
  await sw.install();
  sw.net.online = false;
  assert.equal((await sw.get('/pos/orders', 'navigate')).body, SHELL);
  assert.equal((await sw.get('/assets/app-1.js')).body, 'file /assets/app-1.js');
});

test('có mạng thì luôn lấy bản mới, bỏ tệp của bản cũ', async () => {
  const sw = startWorker();
  await sw.install();
  sw.net.html = SHELL.replaceAll('app-1', 'app-2');
  assert.equal((await sw.get('/pos', 'navigate')).body, sw.net.html);
  assert.deepEqual([...sw.stored.keys()].sort(), ['/assets/app-2.css', '/assets/app-2.js', '/index.html']);
});

test('ảnh hàng đã xem vẫn hiện khi mất mạng', async () => {
  const sw = startWorker();
  await sw.install();
  await sw.get('/uploads/a.webp');
  sw.net.online = false;
  assert.equal((await sw.get('/uploads/a.webp')).body, SHELL);
});

test('dữ liệu API và lệnh ghi không bao giờ đi qua bộ đệm', async () => {
  const sw = startWorker();
  await sw.install();
  assert.equal(await sw.get('/api/pos/catalog'), undefined);
  assert.equal(await sw.get('/api/pos/sales', 'cors', 'POST'), undefined);
});

test('mất mạng hay máy chủ lỗi không đăng xuất, chỉ khi máy chủ từ chối tài khoản', () => {
  assert.equal(keepSignedIn({ message: 'Không thể kết nối máy chủ' }), true);
  assert.equal(keepSignedIn({ status: 502 }), true);
  for (const status of [401, 403, 404]) assert.equal(keepSignedIn({ status }), false);
});
