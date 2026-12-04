import { useState } from 'react';
import api from '../../api/client';
import { useUiFeedback } from '../../context/UiFeedbackContext';
import { money } from '../../utils/format';
import { dateTime, Empty, ErrorNote, Page, todayVN, useLoad } from '../ui';

const NOTES = [500000, 200000, 100000, 50000, 20000, 10000, 5000, 2000, 1000];

const Row = ({ label, value, strong }) => <li className={strong ? 'total' : ''}><span>{label}</span><b>{value}</b></li>;

export default function ClosingPage() {
  const { toast, confirm } = useUiFeedback();
  const [date, setDate] = useState(todayVN);
  const [opening, setOpening] = useState('');
  const [sheets, setSheets] = useState({});
  const [counted, setCounted] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const { data, error, reload } = useLoad(() => api.get('/pos/summary', { params: { date } }), [date]);

  const countSheets = (value, text) => {
    const next = { ...sheets, [value]: text.replace(/\D/g, '') };
    setSheets(next);
    setCounted(String(NOTES.reduce((sum, n) => sum + n * (Number(next[n]) || 0), 0)));
  };

  const expected = (Number(opening) || 0) + (data?.expected_cash_change || 0);
  const difference = (Number(counted) || 0) - expected;
  const differenceText = (value) => (value === 0 ? 'Khớp' : value > 0 ? `Thừa ${money(value)}` : `Thiếu ${money(-value)}`);

  const close = async (event) => {
    event.preventDefault();
    if (busy) return;
    const yes = await confirm({ title: 'Chốt quỹ hôm nay?', message: `Đếm được ${money(counted)}. ${differenceText(difference)}.`, confirmText: 'Chốt quỹ', cancelText: 'Đếm lại', tone: 'primary' });
    if (!yes) return;
    setBusy(true);
    try {
      const res = await api.post('/pos/closings', { opening_cash: Number(opening), counted_cash: Number(counted), note });
      toast(`Đã chốt quỹ. ${differenceText(res.data.difference)}`);
      reload();
    } catch (err) {
      toast(err.message || 'Không chốt được quỹ', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page actions={<><input type="date" aria-label="Ngày" value={date} max={todayVN()} onChange={(e) => setDate(e.target.value || todayVN())} /><button type="button" onClick={reload}>Tải lại</button></>}>
      <ErrorNote error={error} onRetry={reload} />
      {!data ? (!error && <Empty>Đang tải...</Empty>) : (
        <div className="pos-split even">
          <section className="pos-card">
            <h2>Trong ngày</h2>
            <ul className="pos-list">
              <Row label={`Bán hàng (${data.sales.count} đơn)`} value={money(data.sales.total)} />
              <Row label="Trong đó tiền mặt" value={money(data.sales.cash)} />
              <Row label="Trong đó ZaloPay" value={money(data.sales.transfer)} />
              <Row label="Đã giảm giá cho khách" value={money(data.sales.discount)} />
              <Row label={`Hoàn trả (${data.returns.count} phiếu)`} value={money(data.returns.total)} />
              <Row label="Thu ngoài bán hàng (tiền mặt)" value={money(data.cash_in)} />
              <Row label="Chi tiền mặt" value={money(data.cash_out)} />
              <Row label="Thu, chi qua chuyển khoản" value={`+${money(data.transfer_in)} / −${money(data.transfer_out)}`} />
              <Row label="Đơn đã hủy" value={data.voided_count} />
              <Row strong label="Tiền mặt trong két thay đổi" value={money(data.expected_cash_change)} />
            </ul>
            {data.closing && (
              <p className={`pos-note ${data.closing.difference ? 'warn' : 'ok'}`}>
                Đã chốt lúc {dateTime(data.closing.created_at)} bởi {data.closing.staff_name}: đếm {money(data.closing.counted_cash)}, cần có {money(data.closing.expected_cash)}. {differenceText(data.closing.difference)}.
              </p>
            )}
          </section>
          {date === todayVN() ? (
            <form className="pos-card pos-form" onSubmit={close}>
              <h2>Đếm két</h2>
              <label>Tiền có sẵn đầu ngày<input type="number" min="0" required value={opening} onChange={(e) => setOpening(e.target.value)} /></label>
              <fieldset className="pos-sheets">
                <legend>Số tờ đang có (tự cộng)</legend>
                {NOTES.map((n) => <label key={n}><span>{n / 1000}K</span><input inputMode="numeric" value={sheets[n] || ''} onChange={(e) => countSheets(n, e.target.value)} /></label>)}
              </fieldset>
              <label>Tổng tiền đếm được<input type="number" min="0" required value={counted} onChange={(e) => setCounted(e.target.value)} /></label>
              <label>Ghi chú<input maxLength={255} value={note} onChange={(e) => setNote(e.target.value)} /></label>
              <div className="pos-due"><span>Két cần có</span><strong>{money(expected)}</strong>{counted !== '' && <em>{differenceText(difference)}</em>}</div>
              <button type="submit" className="pos-primary pos-big" disabled={busy}>Chốt quỹ</button>
            </form>
          ) : <section className="pos-card"><Empty>Chỉ chốt quỹ được cho hôm nay.</Empty></section>}
        </div>
      )}
    </Page>
  );
}
