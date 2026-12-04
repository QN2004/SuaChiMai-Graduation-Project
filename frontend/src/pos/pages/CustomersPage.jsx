import { useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import api from '../../api/client';
import { useUiFeedback } from '../../context/UiFeedbackContext';
import { money, orderCode, statusText } from '../../utils/format';
import { activeCart, addCart, updateCart } from '../board';
import { dateTime, Empty, ErrorNote, Page, useLoad } from '../ui';

const blank = { name: '', phone: '', note: '' };

function Detail({ id }) {
  const navigate = useNavigate();
  const { setBoard } = useOutletContext();
  const { data, error, reload } = useLoad(() => api.get(`/pos/customers/${id}`), [id]);
  if (!data) return <><ErrorNote error={error} onRetry={reload} />{!error && <Empty>Đang tải...</Empty>}</>;
  const { customer, orders } = data;

  // Dùng đơn trống đang mở; đơn đã có hàng hoặc đã có khách thì mở đơn mới.
  const sell = () => {
    setBoard((board) => {
      const current = activeCart(board);
      const base = current.lines.length || current.customer ? addCart(board) : board;
      return updateCart(base, base.active, { customer: { id: customer.id, name: customer.name, phone: customer.phone } });
    });
    navigate('/pos');
  };

  return (
    <>
      <h2>{customer.name}</h2>
      <p className="pos-sum"><a href={`tel:${customer.phone}`}>{customer.phone}</a>. Đã mua tại quầy <b>{money(customer.total_spent)}</b>, {customer.order_count} đơn.</p>
      {customer.note && <p className="pos-note warn">{customer.note}</p>}
      <button type="button" className="pos-primary" onClick={sell}>Bán cho khách này</button>
      <h3>Đã mua</h3>
      {orders.length ? (
        <ul className="pos-list">
          {orders.map((o) => (
            <li key={o.id}>
              <span>{o.summary}<small>{dateTime(o.bought_at)}, {o.channel === 'POS' ? `tại quầy ${o.receipt_code}` : `trên web ${orderCode(o)}`}, {statusText[o.order_status]}</small></span>
              <b>{money(o.total_amount)}</b>
            </li>
          ))}
        </ul>
      ) : <Empty>Khách chưa có đơn nào.</Empty>}
    </>
  );
}

export default function CustomersPage() {
  const { toast } = useUiFeedback();
  const [search, setSearch] = useState('');
  const [chosen, setChosen] = useState(null);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const { data: customers, error, reload } = useLoad(() => api.get('/pos/customers', { params: { q: search.trim() } }), [search]);
  const field = (name) => ({ value: form[name], onChange: (e) => setForm({ ...form, [name]: e.target.value }) });

  const save = async (event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const { data } = await api.post('/pos/customers', form);
      toast('Đã thêm khách');
      setForm(null);
      setChosen(data.id);
      reload();
    } catch (err) {
      toast(err.message || 'Không thêm được khách', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page actions={<button type="button" className="pos-primary" onClick={() => { setForm(blank); setChosen(null); }}>Thêm khách</button>}>
      <ErrorNote error={error} onRetry={reload} />
      <div className="pos-split">
        <div>
          <input className="pos-scan" autoFocus aria-label="Tìm khách" placeholder="Tên hoặc số điện thoại" value={search} onChange={(e) => setSearch(e.target.value)} />
          <ul className="pos-pick">
            {customers?.map((c) => (
              <li key={c.id}>
                <button type="button" aria-pressed={chosen === c.id} onClick={() => { setChosen(c.id); setForm(null); }}>
                  <span><b>{c.name}</b><small>{c.phone}</small></span>
                  <span className="end"><b>{money(c.total_spent)}</b><small>{c.order_count} đơn</small></span>
                </button>
              </li>
            ))}
            {customers && !customers.length && <li><Empty>Chưa có khách nào khớp.</Empty></li>}
          </ul>
        </div>
        <section className="pos-card">
          {form ? (
            <form className="pos-form" onSubmit={save}>
              <h2>Khách mới</h2>
              <label>Tên khách<input autoFocus required maxLength={100} {...field('name')} /></label>
              <label>Số điện thoại<input required inputMode="tel" {...field('phone')} /></label>
              <label>Ghi chú<input maxLength={255} placeholder="Tuổi của bé, loại sữa hay mua..." {...field('note')} /></label>
              <div className="pos-tools"><button type="submit" className="pos-primary" disabled={busy}>Lưu khách</button><button type="button" onClick={() => setForm(null)}>Thôi</button></div>
            </form>
          ) : chosen ? <Detail key={chosen} id={chosen} /> : <Empty>Chọn khách để xem đã mua gì.</Empty>}
        </section>
      </div>
    </Page>
  );
}
