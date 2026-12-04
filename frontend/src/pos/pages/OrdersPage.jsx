import { useState } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import { FaPrint, FaRedo, FaTimes, FaUndo } from 'react-icons/fa';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useUiFeedback } from '../../context/UiFeedbackContext';
import { money, paymentText } from '../../utils/format';
import { tidyName } from '../cart';
import { dateTime, ErrorNote, Page, todayVN, useLoad } from '../ui';
import ReturnDialog from './ReturnDialog';

export default function OrdersPage() {
  const { isAdmin } = useAuth();
  const { toast, confirm } = useUiFeedback();
  const { showReceipt, loadCatalog } = useOutletContext();
  const [params, setParams] = useSearchParams();
  const returning = params.get('order');
  const [date, setDate] = useState(todayVN);
  const [search, setSearch] = useState('');
  const [onlyReview, setOnlyReview] = useState(params.get('review') === '1');
  const term = search.trim();
  const { data: orders, error, reload } = useLoad(
    () => api.get('/pos/sales', { params: term ? { q: term } : onlyReview ? { needs_review: 1 } : { date } }),
    [date, term, onlyReview]
  );

  const act = async (request, success) => {
    try {
      await request();
      toast(success);
      reload();
      loadCatalog();
    } catch (err) {
      toast(err.message || 'Không thực hiện được', 'error');
    }
  };

  const voidOrder = async (order) => {
    const yes = await confirm({ title: `Hủy đơn ${order.receipt_code}?`, message: 'Hàng được trả về đúng các lô đã xuất. Tiền trả lại khách do bạn tự xử lý.', confirmText: 'Hủy đơn', cancelText: 'Giữ đơn' });
    if (yes) act(() => api.post(`/pos/sales/${order.id}/void`), 'Đã hủy đơn');
  };

  const sold = (orders || []).filter((o) => o.order_status === 'COMPLETED');
  const sum = (method) => sold.filter((o) => o.payment_method === method).reduce((s, o) => s + Number(o.total_amount), 0);

  return (
    <Page>
      <div className="pos-filters">
        <input className="pos-filter-search" aria-label="Tìm theo mã hóa đơn hoặc số điện thoại" placeholder="Tìm mã hóa đơn hoặc số điện thoại" value={search} onChange={(e) => setSearch(e.target.value)} />
        <input type="date" aria-label="Ngày bán" value={date} max={todayVN()} disabled={Boolean(term) || onlyReview} onChange={(e) => setDate(e.target.value || todayVN())} />
        <label className="pos-check"><input type="checkbox" checked={onlyReview} disabled={Boolean(term)} onChange={(e) => setOnlyReview(e.target.checked)} /> Cần kiểm tra</label>
        <button type="button" onClick={reload}><FaRedo /> Tải lại</button>
      </div>
      <ErrorNote error={error} onRetry={reload} />
      {!term && !onlyReview && (
        <dl className="pos-stats">
          <div><dt>Số đơn</dt><dd>{sold.length}</dd></div>
          <div><dt>Tiền mặt</dt><dd>{money(sum('CASH'))}</dd></div>
          <div><dt>ZaloPay</dt><dd>{money(sum('QR_TRANSFER'))}</dd></div>
        </dl>
      )}
      <div className="pos-scroll">
        <table className="pos-cards pos-orders">
          <thead><tr><th>Đơn</th><th>Khách</th><th>Hàng mua</th><th>Thu bằng</th><th className="pos-num">Tổng</th><th><span className="pos-hidden">Thao tác</span></th></tr></thead>
          <tbody>
            {orders?.length ? orders.map((order) => (
              <tr key={order.id} className={order.order_status === 'CANCELLED' ? 'pos-void' : ''}>
                <td>
                  <b>{order.receipt_code}</b>
                  <small>{dateTime(order.sold_at)}</small>
                  <small>{order.staff_name}</small>
                  {order.order_status === 'CANCELLED' ? <span className="pos-tag">Đã hủy</span>
                    : order.needs_review ? <span className="pos-tag warn">Cần kiểm tra</span> : null}
                </td>
                <td>{order.customer_name || 'Khách lẻ'}<small>{order.phone}</small></td>
                <td>
                  <ul className="pos-bought">
                    {order.items.map((i) => (
                      <li key={i.id}>
                        <b>{i.quantity}×</b>
                        <span>{tidyName(i.product_name)}{i.unit_name !== 'Sản phẩm' && ` (${i.unit_name})`}{i.returned_quantity > 0 && <span className="pos-tag warn">trả {i.returned_quantity}</span>}</span>
                      </li>
                    ))}
                  </ul>
                  {order.issues.filter((i) => !i.resolved_at).map((issue) => (
                    <div key={issue.id} className="pos-issue">
                      Thiếu {issue.missing_quantity} {order.items.find((i) => i.product_id === issue.product_id)?.product_name}
                      {issue.web_orders?.map((w) => <small key={w.id}>Đơn web chưa giao {w.order_number}: {w.customer_name}, {w.phone}</small>)}
                      {isAdmin && <button type="button" onClick={() => act(() => api.post(`/pos/stock-issues/${issue.id}/resolve`, {}), 'Đã ghi nhận xử lý')}>Đã xử lý</button>}
                    </div>
                  ))}
                </td>
                <td>{paymentText[order.payment_method]}</td>
                <td className="pos-num"><b>{money(order.total_amount)}</b>{order.refunded > 0 && <small>hoàn {money(order.refunded)}</small>}</td>
                <td className="pos-row-actions">
                  <div>
                    <button type="button" onClick={() => showReceipt({ ...order, discount: order.discount_amount, total: Number(order.total_amount) })}><FaPrint /> In lại</button>
                    {order.order_status === 'COMPLETED' && <button type="button" onClick={() => setParams({ order: order.id })}><FaUndo /> Trả hàng</button>}
                    {isAdmin && order.order_status === 'COMPLETED' && !order.refunded && date === todayVN() && <button type="button" className="pos-danger" onClick={() => voidOrder(order)}><FaTimes /> Hủy đơn</button>}
                  </div>
                </td>
              </tr>
            )) : <tr><td colSpan="6" className="pos-empty">{orders ? 'Không có đơn nào.' : 'Đang tải...'}</td></tr>}
          </tbody>
        </table>
      </div>
      {returning && <ReturnDialog orderId={returning} onDone={reload} onClose={() => setParams({})} />}
    </Page>
  );
}
