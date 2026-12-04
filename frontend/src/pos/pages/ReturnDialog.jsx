import { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { FaTimes } from 'react-icons/fa';
import api from '../../api/client';
import { useUiFeedback } from '../../context/UiFeedbackContext';
import { money, paymentText } from '../../utils/format';
import { isRejected, newCart } from '../cart';
import { refundPreview } from '../board';
import { dateTime, Empty, ErrorNote, Segmented, useLoad } from '../ui';

const REASONS = ['Khách đổi ý', 'Hàng lỗi, móp méo', 'Bé không hợp sữa', 'Bán nhầm hàng'];

function ReturnForm({ orderId, onDone }) {
  const { toast, confirm } = useUiFeedback();
  const { loadCatalog } = useOutletContext();
  const { data: order, error, reload } = useLoad(() => api.get(`/pos/sales/${orderId}`), [orderId]);
  const [quantities, setQuantities] = useState({});
  const [damaged, setDamaged] = useState({});
  const [method, setMethod] = useState('CASH');
  const [reason, setReason] = useState(REASONS[0]);
  // Phiếu đã gửi mà chưa có câu trả lời: giữ nguyên để gửi lại, máy chủ không hoàn tiền hai lần.
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);

  if (!order) return <><ErrorNote error={error} onRetry={reload} />{!error && <Empty>Đang tải đơn...</Empty>}</>;

  const refund = refundPreview(order, quantities);
  const picked = order.items.filter((i) => quantities[i.id] > 0);
  const locked = busy || Boolean(pending);

  const send = async () => {
    let body = pending;
    if (!body) {
      const yes = await confirm({ title: `Hoàn ${money(refund)} cho khách?`, message: `${method === 'CASH' ? 'Trả tiền mặt' : 'Chuyển khoản lại'} cho đơn ${order.receipt_code}. Phiếu trả đã lưu thì không sửa được.`, confirmText: 'Lưu phiếu trả', cancelText: 'Xem lại', tone: 'primary' });
      if (!yes) return;
      body = {
        client_uuid: newCart().client_uuid,
        refund_method: method,
        reason,
        items: picked.map((i) => ({ order_detail_id: i.id, quantity: quantities[i.id], restock: !damaged[i.id] }))
      };
    }
    setPending(body);
    setBusy(true);
    try {
      const { data } = await api.post(`/pos/sales/${order.id}/returns`, body);
      toast(`Đã lưu phiếu trả, hoàn ${money(data.refund_amount)}`);
      setPending(null);
      setQuantities({});
      setDamaged({});
      reload();
      loadCatalog();
      onDone();
    } catch (err) {
      if (isRejected(err)) { setPending(null); reload(); }
      toast(isRejected(err) ? err.message : 'Chưa xác nhận được phiếu, bấm gửi lại.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <h2>{order.receipt_code}</h2>
      <p className="pos-sum">Bán {dateTime(order.sold_at)}, {order.customer_name || 'khách lẻ'}, {paymentText[order.payment_method]}, thu {money(order.total_amount)}{order.refunded > 0 && `, đã hoàn ${money(order.refunded)}`}</p>
      {order.order_status === 'CANCELLED' ? <p className="pos-note bad">Đơn này đã hủy nên không trả hàng được.</p> : (
        <>
          <ul className="pos-list">
            {order.items.map((item) => {
              const open = item.quantity - item.returned_quantity;
              const value = quantities[item.id] || 0;
              const set = (n) => setQuantities({ ...quantities, [item.id]: Math.min(open, Math.max(0, n)) });
              return (
                <li key={item.id}>
                  <span>{item.product_name}
                    <small>{item.unit_name} × {money(item.price)}{Number(item.total_price) < item.price * item.quantity && ' (đã giảm cận date)'}, đã mua {item.quantity}{item.returned_quantity > 0 && `, đã trả ${item.returned_quantity}`}</small>
                    {value > 0 && <label className="pos-check"><input type="checkbox" disabled={locked} checked={Boolean(damaged[item.id])} onChange={(e) => setDamaged({ ...damaged, [item.id]: e.target.checked })} /> Hàng hỏng, không nhập lại kho</label>}
                  </span>
                  {open ? (
                    <span className="pos-qty">
                      <button type="button" disabled={locked} aria-label="Bớt số trả" onClick={() => set(value - 1)}>−</button>
                      <input disabled={locked} inputMode="numeric" aria-label={`Số lượng trả ${item.product_name}`} value={value} onChange={(e) => set(Number(e.target.value.replace(/\D/g, '')))} />
                      <button type="button" disabled={locked} aria-label="Thêm số trả" onClick={() => set(value + 1)}>+</button>
                    </span>
                  ) : <span className="pos-tag">Đã trả hết</span>}
                </li>
              );
            })}
          </ul>
          <div className="pos-form">
            <label>Lý do
              <select disabled={locked} value={reason} onChange={(e) => setReason(e.target.value)}>{REASONS.map((r) => <option key={r}>{r}</option>)}</select>
            </label>
            <Segmented label="Cách hoàn tiền" disabled={locked} value={method} onChange={setMethod} options={[['CASH', 'Hoàn tiền mặt'], ['QR_TRANSFER', 'Chuyển khoản lại']]} />
          </div>
          <div className="pos-due"><span>Hoàn cho khách</span><strong>{money(refund)}</strong></div>
          <p className="pos-hint">Đổi hàng: lưu phiếu trả này, rồi bán món mới ở màn Bán hàng.</p>
          <button type="button" className="pos-primary pos-big" disabled={busy || (!pending && !picked.length)} onClick={send}>{busy ? 'Đang lưu...' : pending ? 'Gửi lại phiếu trả' : 'Lưu phiếu trả'}</button>
        </>
      )}
    </>
  );
}

export default function ReturnDialog({ orderId, onDone, onClose }) {
  return (
    <div className="pos-modal" role="dialog" aria-modal="true" aria-label="Khách trả hàng">
      <section className="pos-card">
        <button type="button" className="pos-x close" aria-label="Đóng" onClick={onClose}><FaTimes /></button>
        <ReturnForm key={orderId} orderId={orderId} onDone={onDone} />
      </section>
    </div>
  );
}
