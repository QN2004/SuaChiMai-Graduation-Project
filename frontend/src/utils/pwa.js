import { useEffect, useSyncExternalStore } from 'react';

// Quầy cài thành một ứng dụng riêng; mọi trang còn lại thuộc ứng dụng cửa hàng.
export const manifestFor = (pathname) => (/^\/pos(\/|$)/.test(pathname) ? '/pos.webmanifest' : '/site.webmanifest');

// Lời mời cài của trình duyệt chỉ phát một lần: giữ lại để chuyển trang vẫn còn nút cài.
let offer = null;
const listeners = new Set();
const setOffer = (next) => { offer = next; listeners.forEach((fn) => fn()); };
const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

// Bản trước đăng ký riêng cho /pos. Bản mới chạy rồi mới gỡ, để quầy không lúc nào mất bộ đệm.
const register = async () => {
  const registration = await navigator.serviceWorker.register('/sw.js');
  const worker = registration.installing || registration.waiting || registration.active;
  const dropOld = async () => {
    if (worker.state !== 'activated') return;
    for (const other of await navigator.serviceWorker.getRegistrations()) {
      if (new URL(other.scope).pathname === '/pos') await other.unregister();
    }
  };
  worker.addEventListener('statechange', dropOld);
  await dropOld();
};

// Gọi một lần khi mở web, trước khi vẽ giao diện: lời mời cài có thể đến rất sớm.
export const startPwa = () => {
  window.addEventListener('beforeinstallprompt', (event) => { event.preventDefault(); setOffer(event); });
  window.addEventListener('appinstalled', () => setOffer(null));
  // Bản dev không đăng ký để không giữ tệp cũ khi đang sửa mã.
  if (import.meta.env.PROD && navigator.serviceWorker) register().catch(() => {});
};

export const useManifest = (pathname) => {
  const href = manifestFor(pathname);
  useEffect(() => {
    let link = document.querySelector('link[rel="manifest"]');
    if (link?.getAttribute('href') === href) return;
    // Lời mời đang giữ thuộc ứng dụng kia: bỏ đi, chờ trình duyệt mời lại.
    setOffer(null);
    if (!link) {
      link = Object.assign(document.createElement('link'), { rel: 'manifest' });
      document.head.append(link);
    }
    link.setAttribute('href', href);
  }, [href]);
};

// Trả về hàm cài khi trình duyệt cho phép, ngược lại null.
export const useInstall = () => {
  const available = useSyncExternalStore(subscribe, () => Boolean(offer));
  const install = async () => {
    const event = offer;
    if (!event) return;
    setOffer(null);
    await event.prompt();
  };
  return available ? install : null;
};
