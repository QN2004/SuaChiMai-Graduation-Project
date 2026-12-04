import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FaPrint, FaRedo } from 'react-icons/fa';
import api from '../api/client';
import { money } from '../utils/format';
import QrCode from './QrCode';
import { ReceiptBody } from './Receipt';
import { reusable, settled } from './zalo';

const ASK_MS = 3000;

// Đưa khách mã ZaloPay của đúng đơn này và chờ tiền về. Cổng xác nhận đủ tiền thì đơn tự lưu.
export default function ZaloDialog({ made, amount, receipt, onMade, onPaid, onClose }) {
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const current = useRef(made);
  current.current = made;
  const calls = useRef({});
  calls.current = { onMade, onPaid, onClose };

  useEffect(() => {
    let stopped = false;
    let timer;
    const status = (txn) => api.get(`/pos/zalopay/${txn}`, { timeout: 20000 }).then((res) => res.data);
    const wait = (txn) => {
      timer = setTimeout(async () => {
        let result;
        try { result = await status(txn); } catch { /* mất mạng chốc lát: hỏi lại */ }
        if (stopped) return;
        if (settled(result, amount)) calls.current.onPaid();
        else wait(txn);
      }, ASK_MS);
    };
    const start = async () => {
      setError('');
      try {
        let order = current.current;
        // Khách có thể đã trả vào mã cũ sau khi đóng hộp: hỏi trước khi tạo mã mới.
        if (order?.amount === amount) {
          const result = await status(order.txn_ref);
          if (stopped) return;
          if (settled(result, amount)) { calls.current.onPaid(); return; }
          if (result.status === 'FAILED') order = null;
        }
        if (!reusable(order, amount)) {
          const res = await api.post('/pos/zalopay', { amount, receipt_code: receipt.receipt_code }, { timeout: 20000 });
          if (stopped) return;
          order = { ...res.data, made_at: Date.now() };
          calls.current.onMade(order);
        }
        wait(order.txn_ref);
      } catch (err) {
        if (!stopped) setError(err.message || 'Không tạo được mã ZaloPay');
      }
    };
    start();
    return () => { stopped = true; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [amount, attempt]);

  useEffect(() => {
    const listener = (event) => { if (event.key === 'Escape') calls.current.onClose(); };
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  const ready = !error && made?.amount === amount;

  // Đặt ngay dưới khung quầy như phiếu bán hàng, để lệnh in chỉ lấy phiếu.
  return createPortal(
    <div className="pos-overlay" role="dialog" aria-modal="true" aria-label="Thanh toán ZaloPay">
      <div className="pos-dialog pos-zalo">
        <style>{'@page { size: 80mm auto; margin: 4mm; }'}</style>
        <h2>Khách quét để trả bằng ZaloPay</h2>
        <strong>{money(amount)}</strong>
        {ready ? <QrCode className="pos-zalo-qr" text={made.pay_url} label={`Mã ZaloPay ${money(amount)}`} />
          : <p className={`pos-note ${error ? 'warn' : 'ok'}`}>{error || 'Đang tạo mã...'}</p>}
        <p className="pos-hint" role="status">
          {error ? 'Có thể đóng lại rồi nhận tiền mặt, hoặc tự kiểm tra tiền và đánh dấu "Đã thấy tiền về".' : 'Đang chờ khách trả. Cổng báo đã nhận tiền thì đơn tự lưu.'}
        </p>
        {ready && <div className="pos-receipt pos-print-only"><ReceiptBody receipt={receipt} payUrl={made.pay_url} /></div>}
        <div className="pos-actions">
          <button type="button" onClick={onClose}>Đóng</button>
          {error ? <button type="button" className="pos-primary" onClick={() => setAttempt((n) => n + 1)}><FaRedo /> Thử lại</button>
            : <button type="button" className="pos-primary" disabled={!ready} onClick={() => window.print()}><FaPrint /> In phiếu có mã QR</button>}
        </div>
      </div>
    </div>,
    document.querySelector('.pos-app')
  );
}
