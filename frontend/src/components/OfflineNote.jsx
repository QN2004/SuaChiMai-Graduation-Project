import { useSyncExternalStore } from 'react';

const subscribe = (fn) => {
  window.addEventListener('online', fn);
  window.addEventListener('offline', fn);
  return () => {
    window.removeEventListener('online', fn);
    window.removeEventListener('offline', fn);
  };
};

// Khung trang mở được khi mất mạng nhưng dữ liệu thì không: báo rõ để khỏi tưởng cửa hàng trống.
export default function OfflineNote() {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine);
  if (online) return null;
  return <p className="offline-note" role="status">Đang mất mạng. Dữ liệu sẽ tải được khi có mạng trở lại.</p>;
}
