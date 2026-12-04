import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

const VN = { timeZone: 'Asia/Ho_Chi_Minh' };
export const todayVN = () => new Intl.DateTimeFormat('en-CA', VN).format(new Date());
export const time = (value) => new Date(value).toLocaleTimeString('vi-VN', { ...VN, hour: '2-digit', minute: '2-digit', hour12: false });
export const dateTime = (value) => new Date(value).toLocaleString('vi-VN', { ...VN, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });

// Tải dữ liệu theo params; bỏ qua câu trả lời đến muộn của lần hỏi cũ.
export function useLoad(request, deps = []) {
  const [state, setState] = useState({ data: null, error: '', loading: true });
  const latest = useRef(0);
  const reload = useCallback(async () => {
    const turn = ++latest.current;
    setState((s) => ({ ...s, loading: true }));
    try {
      const res = await request();
      if (turn === latest.current) setState({ data: res.data, error: '', loading: false });
    } catch (err) {
      if (turn === latest.current) setState((s) => ({ ...s, error: err.message || 'Không tải được dữ liệu', loading: false }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { reload(); }, [reload]);
  return { ...state, reload };
}

export function Page({ actions, children }) {
  return (
    <div className="pos-page">
      {actions && <div className="pos-tools end">{actions}</div>}
      {children}
    </div>
  );
}

// Một mục trên thanh trên cùng gồm vài thẻ; thẻ đang mở nằm trên địa chỉ (?tab=).
export function Hub({ title, tabs }) {
  const [params, setParams] = useSearchParams();
  const current = tabs.find(([key]) => key === params.get('tab')) || tabs[0];
  return (
    <>
      <header className="pos-hub">
        <h1>{title}</h1>
        <Segmented label={title} value={current[0]} onChange={(tab) => setParams({ tab })} options={tabs.map(([key, label]) => [key, label])} />
      </header>
      {current[2]}
    </>
  );
}

export function Segmented({ value, onChange, options, disabled, label }) {
  return (
    <div className="pos-seg" role="group" aria-label={label}>
      {options.map(([key, text]) => (
        <button type="button" key={key} disabled={disabled} aria-pressed={value === key} onClick={() => onChange(key)}>{text}</button>
      ))}
    </div>
  );
}

export const ErrorNote = ({ error, onRetry }) => (error
  ? <p className="pos-note bad" role="alert">{error} {onRetry && <button type="button" onClick={onRetry}>Thử lại</button>}</p>
  : null);

export const Empty = ({ children }) => <p className="pos-empty">{children}</p>;

export function Stat({ label, value, note, tone }) {
  return (
    <div className={`pos-stat${tone ? ` ${tone}` : ''}`}>
      <span>{label}</span>
      <strong>{value}</strong>
      {note && <small>{note}</small>}
    </div>
  );
}
