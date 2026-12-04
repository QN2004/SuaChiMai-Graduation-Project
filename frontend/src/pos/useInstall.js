import { useEffect, useState } from 'react';

// Lời mời cài của trình duyệt chỉ phát một lần: giữ lại để chuyển trang vẫn còn nút cài.
let offer = null;

// Gắn manifest và service worker khi đang ở quầy (khách mua hàng không bị mời cài).
export default function useInstall() {
  const [available, setAvailable] = useState(Boolean(offer));

  useEffect(() => {
    const onOffer = (event) => { event.preventDefault(); offer = event; setAvailable(true); };
    const onInstalled = () => { offer = null; setAvailable(false); };
    window.addEventListener('beforeinstallprompt', onOffer);
    window.addEventListener('appinstalled', onInstalled);
    const link = Object.assign(document.createElement('link'), { rel: 'manifest', href: '/pos.webmanifest' });
    document.head.append(link);
    // Bản dev không đăng ký để không giữ tệp cũ khi đang sửa mã.
    if (import.meta.env.PROD) navigator.serviceWorker?.register('/pos-sw.js', { scope: '/pos' }).catch(() => {});
    return () => {
      window.removeEventListener('beforeinstallprompt', onOffer);
      window.removeEventListener('appinstalled', onInstalled);
      link.remove();
    };
  }, []);

  const install = async () => {
    if (!offer) return;
    const event = offer;
    offer = null;
    setAvailable(false);
    await event.prompt();
  };

  return available ? install : null;
}
