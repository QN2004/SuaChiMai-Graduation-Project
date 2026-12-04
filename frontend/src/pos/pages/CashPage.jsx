import { useState } from 'react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useUiFeedback } from '../../context/UiFeedbackContext';
import { money } from '../../utils/format';
import { ErrorNote, Page, Segmented, Stat, time, todayVN, useLoad } from '../ui';

const CATEGORIES = {
  IN: ['Thu khác', 'Bổ sung tiền lẻ', 'Thu hộ phí ship'],
  OUT: ['Mua vật tư', 'Trả phí ship', 'Điện nước', 'Trả tiền nhà cung cấp', 'Nộp tiền cho chủ', 'Chi khác']
};
const blank = { type: 'OUT', method: 'CASH', amount: '', category: CATEGORIES.OUT[0], note: '' };

export default function CashPage() {
  const { isAdmin } = useAuth();
  const { toast, confirm } = useUiFeedback();
  const [date, setDate] = useState(todayVN);
  const [form, setForm] = useState(blank);
  const [busy, setBusy] = useState(false);
  const { data, error, reload } = useLoad(() => api.get('/pos/cash', { params: { date } }), [date]);
  const entries = data?.entries || [];
  const total = (type) => entries.filter((e) => e.type === type && !e.voided_at).reduce((s, e) => s + e.amount, 0);

  const save = async (event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      await api.post('/pos/cash', { ...form, amount: Number(form.amount) });
      toast(form.type === 'IN' ? 'Đã lưu phiếu thu' : 'Đã lưu phiếu chi');
      setForm({ ...blank, type: form.type, category: CATEGORIES[form.type][0] });
      if (date !== todayVN()) setDate(todayVN()); else reload();
    } catch (err) {
      toast(err.message || 'Chưa lưu được, kiểm tra danh sách trước khi nhập lại', 'error');
      reload();
    } finally {
      setBusy(false);
    }
  };

  const voidEntry = async (entry) => {
    const yes = await confirm({ title: 'Hủy phiếu này?', message: `${entry.category}, ${money(entry.amount)}. Phiếu vẫn hiện trong sổ nhưng không tính vào tổng.`, confirmText: 'Hủy phiếu', cancelText: 'Giữ lại' });
    if (!yes) return;
    try {
      await api.post(`/pos/cash/${entry.id}/void`);
      toast('Đã hủy phiếu');
      reload();
    } catch (err) {
      toast(err.message || 'Không hủy được', 'error');
    }
  };

  return (
    <Page actions={<input type="date" aria-label="Ngày" value={date} max={todayVN()} onChange={(e) => setDate(e.target.value || todayVN())} />}>
      <ErrorNote error={error} onRetry={reload} />
      <div className="pos-split">
        <form className="pos-card pos-form" onSubmit={save}>
          <h2>Lập phiếu</h2>
          <Segmented label="Loại phiếu" value={form.type} onChange={(type) => setForm({ ...form, type, category: CATEGORIES[type][0] })} options={[['OUT', 'Phiếu chi'], ['IN', 'Phiếu thu']]} />
          <label>Số tiền<input type="number" min="1" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></label>
          <label>Hạng mục<select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{CATEGORIES[form.type].map((c) => <option key={c}>{c}</option>)}</select></label>
          <Segmented label="Tiền lấy từ đâu" value={form.method} onChange={(method) => setForm({ ...form, method })} options={[['CASH', 'Tiền mặt trong két'], ['QR_TRANSFER', 'Chuyển khoản']]} />
          <label>Ghi chú<input maxLength={255} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></label>
          <button type="submit" className="pos-primary pos-big" disabled={busy}>{form.type === 'IN' ? 'Lưu phiếu thu' : 'Lưu phiếu chi'}</button>
        </form>
        <div>
          <div className="pos-stats">
            <Stat label="Tổng thu" value={money(total('IN'))} />
            <Stat label="Tổng chi" value={money(total('OUT'))} />
          </div>
          <div className="pos-scroll">
            <table>
              <thead><tr><th>Giờ</th><th>Hạng mục</th><th>Nguồn tiền</th><th className="pos-num">Số tiền</th><th /></tr></thead>
              <tbody>
                {entries.length ? entries.map((e) => (
                  <tr key={e.id} className={e.voided_at ? 'pos-void' : ''}>
                    <td>{time(e.created_at)}</td>
                    <td>{e.category}<small>{[e.note, e.staff_name].filter(Boolean).join(', ')}</small></td>
                    <td>{e.method === 'CASH' ? 'Tiền mặt' : 'Chuyển khoản'}</td>
                    <td className="pos-num">{e.type === 'IN' ? '+' : '−'}{money(e.amount)}</td>
                    <td className="pos-row-actions">{e.voided_at ? <span className="pos-tag">Đã hủy</span> : isAdmin && <button type="button" onClick={() => voidEntry(e)}>Hủy</button>}</td>
                  </tr>
                )) : <tr><td colSpan="5" className="pos-empty">{data ? 'Chưa có phiếu nào trong ngày.' : 'Đang tải...'}</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </Page>
  );
}
