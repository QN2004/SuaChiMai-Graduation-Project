import { useEffect, useState } from 'react';
import api from '../api/client';

// Gắn khách vào đơn: gõ tên hoặc số điện thoại, chưa có thì thêm ngay tại chỗ.
export default function CustomerPicker({ value, onChange, disabled, inputRef }) {
  const [text, setText] = useState('');
  const [found, setFound] = useState(null);
  const [adding, setAdding] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const term = text.trim();
    if (term.length < 2) { setFound(null); return undefined; }
    let stale = false;
    const timer = setTimeout(() => {
      api.get('/pos/customers', { params: { q: term } })
        .then((res) => { if (!stale) { setFound(res.data.slice(0, 6)); setError(''); } })
        .catch((err) => { if (!stale) setError(err.message || 'Không tìm được khách'); });
    }, 250);
    return () => { stale = true; clearTimeout(timer); };
  }, [text]);

  const reset = () => { setText(''); setFound(null); setAdding(null); setError(''); };
  const choose = (customer) => { onChange({ id: customer.id, name: customer.name, phone: customer.phone }); reset(); };
  const startAdding = () => {
    const digits = /^[\d\s.]+$/.test(text.trim());
    setAdding({ name: digits ? '' : text.trim(), phone: digits ? text.trim() : '' });
  };
  const create = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const { data } = await api.post('/pos/customers', adding);
      choose(data);
    } catch (err) {
      setError(err.message || 'Không thêm được khách');
    } finally {
      setBusy(false);
    }
  };
  const onEnter = (action) => (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    action();
  };

  if (value) {
    return (
      <div className="pos-customer chosen">
        <div><b>{value.name}</b><small>{value.phone}</small></div>
        <button type="button" disabled={disabled} onClick={() => onChange(null)} aria-label="Bỏ khách khỏi đơn">×</button>
      </div>
    );
  }

  return (
    <div className="pos-customer">
      {adding ? (
        <div className="pos-customer-new">
          <input autoFocus aria-label="Tên khách" placeholder="Tên khách" value={adding.name} onChange={(e) => setAdding({ ...adding, name: e.target.value })} onKeyDown={onEnter(create)} />
          <input aria-label="Số điện thoại" placeholder="Số điện thoại" inputMode="tel" value={adding.phone} onChange={(e) => setAdding({ ...adding, phone: e.target.value })} onKeyDown={onEnter(create)} />
          <button type="button" className="pos-primary" disabled={busy} onClick={create}>Lưu khách</button>
          <button type="button" onClick={reset}>Thôi</button>
        </div>
      ) : (
        <input
          ref={inputRef}
          disabled={disabled}
          aria-label="Tìm khách theo tên hoặc số điện thoại"
          placeholder="Khách lẻ. Gõ tên hoặc SĐT (F4)"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onEnter(() => { if (found?.length === 1) choose(found[0]); else if (found && !found.length) startAdding(); })}
        />
      )}
      {error && <small className="pos-field-error">{error}</small>}
      {!adding && found && (
        <ul className="pos-suggest">
          {found.map((c) => <li key={c.id}><button type="button" onClick={() => choose(c)}><b>{c.name}</b><span>{c.phone}</span></button></li>)}
          <li><button type="button" onClick={startAdding}>+ Thêm khách mới</button></li>
        </ul>
      )}
    </div>
  );
}
