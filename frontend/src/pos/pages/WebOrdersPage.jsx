import { useState } from 'react';
import api from '../../api/client';
import { useUiFeedback } from '../../context/UiFeedbackContext';
import { money, orderCode, paymentText, statusText } from '../../utils/format';
import { cancelReasonText, orderStatusLabel } from '../../utils/baby';
import { formatExpiry } from '../../utils/expiry';
import { dateTime, Empty, ErrorNote, Page, Segmented, useLoad } from '../ui';

// Bước kế tiếp của đơn web, khớp ORDER_TRANSITIONS ở máy chủ.
const NEXT = { PENDING: ['CONFIRMED', 'Xác nhận đơn'], CONFIRMED: ['SHIPPING', 'Giao cho người ship'], SHIPPING: ['COMPLETED', 'Đã giao xong'] };
const FILTERS = [['PENDING', 'Chờ xác nhận'], ['CONFIRMED', 'Cần soạn hàng'], ['SHIPPING', 'Đang giao'], ['', 'Tất cả']];

export default function WebOrdersPage() {
  const { toast, confirm } = useUiFeedback();
  const [status, setStatus] = useState('PENDING');
  const [open, setOpen] = useState(null);
  const [busy, setBusy] = useState(false);
  const { data: orders, error, reload } = useLoad(() => api.get('/orders', { params: { channel: 'WEB', status } }), [status]);

  const show = async (id) => {
    try {
      const { data } = await api.get(`/orders/${id}`);
      setOpen(data);
    } catch (err) {
      toast(err.message || 'Không mở được đơn', 'error');
    }
  };

  const update = async (order, changes, success) => {
    if (busy) return;
    setBusy(true);
    try {
      await api.put(`/orders/${order.id}/status`, changes);
      toast(success);
      await show(order.id);
    } catch (err) {
      toast(err.message || 'Không cập nhật được đơn', 'error');
    } finally {
      setBusy(false);
      reload();
    }
  };

  const cancel = async (order, reason) => {
    const label = reason === 'STORE' ? 'Hủy đơn' : cancelReasonText[reason];
    const yes = await confirm({ title: `${label}?`, message: `Đơn ${orderCode(order)} chuyển sang Đã hủy, hàng trả về đúng các lô đã xuất.`, confirmText: label, cancelText: 'Giữ đơn' });
    if (yes) update(order, { order_status: 'CANCELLED', cancel_reason: reason }, 'Đã hủy đơn');
  };

  return (
    <Page actions={<><Segmented label="Lọc đơn" value={status} onChange={(v) => { setStatus(v); setOpen(null); }} options={FILTERS} /><button type="button" onClick={reload}>Tải lại</button></>}>
      <ErrorNote error={error} onRetry={reload} />
      <div className="pos-split">
        <ul className="pos-pick">
          {orders?.map((order) => (
            <li key={order.id}>
              <button type="button" aria-pressed={open?.id === order.id} onClick={() => show(order.id)}>
                <span><b>{order.customer_name}</b><small>{orderCode(order)}, {dateTime(order.created_at)}</small></span>
                <span className="end"><b>{money(order.total_amount)}</b><small>{orderStatusLabel(order, statusText)}</small></span>
              </button>
            </li>
          ))}
          {orders && !orders.length && <li><Empty>Không có đơn nào ở mục này.</Empty></li>}
        </ul>
        <section className="pos-card">
          {!open ? <Empty>Chọn một đơn để soạn hàng.</Empty> : (
            <>
              <h2>{orderCode(open)} <span className="pos-tag">{orderStatusLabel(open, statusText)}</span></h2>
              {open.needs_review ? <p className="pos-note warn">Đặt lúc quầy mất kết nối. Lấy hàng thật để riêng rồi mới xác nhận.</p> : null}
              <dl className="pos-facts">
                <dt>Khách</dt><dd>{open.customer_name}, <a href={`tel:${open.phone}`}>{open.phone}</a></dd>
                <dt>Giao đến</dt><dd>{open.address}</dd>
                {open.note && <><dt>Ghi chú</dt><dd>{open.note}</dd></>}
                <dt>Thanh toán</dt><dd>{paymentText[open.payment_method]}, {open.payment_status === 'PAID' ? 'đã trả tiền' : 'chưa trả tiền'}</dd>
              </dl>
              <ul className="pos-list">
                {open.items.map((item) => (
                  <li key={item.id}>
                    <span>{item.quantity} × {item.product_name}
                      <small>{item.batches.map((b) => <span className="pos-lot" key={b.lot_number}><i>{b.lot_number}</i>{formatExpiry(b.expiry_date)} × {b.quantity}</span>)}</small>
                    </span>
                    <b>{money(item.total_price)}</b>
                  </li>
                ))}
                <li className="total"><span>Tổng đơn</span><b>{money(open.total_amount)}</b></li>
              </ul>
              <div className="pos-tools">
                {NEXT[open.order_status] && <button type="button" className="pos-primary" disabled={busy} onClick={() => update(open, { order_status: NEXT[open.order_status][0] }, 'Đã cập nhật đơn')}>{NEXT[open.order_status][1]}</button>}
                {open.payment_status !== 'PAID' && open.order_status !== 'CANCELLED' && <button type="button" disabled={busy} onClick={() => update(open, { payment_status: 'PAID' }, 'Đã ghi nhận thu tiền')}>Đã thu tiền</button>}
                {NEXT[open.order_status] && (open.order_status === 'PENDING' ? ['STORE'] : ['STORE', 'DELIVERY_FAILED', 'RETURNED']).map((reason) => (
                  <button type="button" key={reason} className="pos-danger" disabled={busy} onClick={() => cancel(open, reason)}>{reason === 'STORE' ? 'Hủy đơn' : cancelReasonText[reason]}</button>
                ))}
              </div>
            </>
          )}
        </section>
      </div>
    </Page>
  );
}
