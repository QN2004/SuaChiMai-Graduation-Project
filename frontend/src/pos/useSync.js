import { useCallback, useEffect, useRef, useState } from 'react';
import api, { API_URL } from '../api/client';
import { useUiFeedback } from '../context/UiFeedbackContext';
import { discard, flushQueue, loadQueue, retry, waiting } from './offline';
import { keepStream } from './stream';
import { isCut } from './netcut';

const post = (sale) => api.post('/pos/sales', sale, { timeout: 15000 });

// Gửi hàng đợi đơn và giữ kênh đẩy với máy chủ.
export default function useSync({ onSynced }) {
  const { toast } = useUiFeedback();
  const [queue, setQueue] = useState(() => loadQueue(localStorage));
  const [connected, setConnected] = useState(null);
  const [webOrders, setWebOrders] = useState(0);
  // Chỉ mở kênh khi hàng đợi đã gửi hết: máy chủ coi quầy kết nối nghĩa là kho đã khớp.
  const [ready, setReady] = useState(() => !waiting(loadQueue(localStorage)).length);
  const running = useRef(false);

  const refresh = useCallback(() => setQueue(loadQueue(localStorage)), []);

  const flush = useCallback(async () => {
    refresh();
    // Ngắt mạng bằng tay: đóng cả kênh đẩy để máy chủ biết quầy đã rời.
    if (isCut(localStorage)) { setConnected(false); setReady(false); return; }
    if (running.current) return;
    running.current = true;
    try {
      const { sent, stopped } = await flushQueue(localStorage, post);
      if (sent.length) {
        const short = sent.filter(({ result }) => result.data?.shortages?.length);
        if (short.length) toast(`Đơn ${short.map((s) => s.entry.sale.receipt_code).join(', ')}: tồn phần mềm không đủ, cần kiểm tra kho.`, 'error');
        await onSynced();
      }
      if (stopped) { setConnected(false); setReady(false); } else setReady(true);
    } finally {
      running.current = false;
      refresh();
    }
  }, [onSynced, refresh, toast]);

  const pending = waiting(queue).length;
  useEffect(() => { flush(); }, [flush]);
  useEffect(() => {
    window.addEventListener('online', flush);
    return () => window.removeEventListener('online', flush);
  }, [flush]);
  useEffect(() => {
    if (!pending && ready) return undefined;
    const timer = setInterval(flush, 8000);
    return () => clearInterval(timer);
  }, [pending, ready, flush]);

  useEffect(() => {
    if (!ready) return undefined;
    return keepStream(`${API_URL}/api/pos/stream`, {
      token: () => localStorage.getItem('milk_token'),
      onOpen: () => { setConnected(true); flush(); onSynced(); },
      onClose: () => setConnected(false),
      onEvent: ({ event, data }) => {
        if (event !== 'web-order') return;
        setWebOrders((n) => n + 1);
        toast(`Có đơn web mới ${data?.order_number || ''}`, 'info');
      }
    });
  }, [ready, flush, onSynced, toast]);

  return {
    queue, pending, connected, webOrders, flush,
    seenWebOrders: useCallback(() => setWebOrders(0), []),
    retry: (uuid) => { retry(localStorage, uuid); flush(); },
    discard: (uuid) => { discard(localStorage, uuid); refresh(); }
  };
}
