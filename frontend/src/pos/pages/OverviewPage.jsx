import { Link } from 'react-router-dom';
import api from '../../api/client';
import { money } from '../../utils/format';
import { Empty, ErrorNote, Page, Stat, useLoad } from '../ui';

const shortDay = (date) => date.slice(5).split('-').reverse().join('/');

// Bảy cột một màu: chỉ ghi số cho hôm nay và ngày cao nhất, ngày khác xem khi trỏ vào.
function WeekChart({ days }) {
  const max = Math.max(...days.map((d) => d.total), 0);
  return (
    <figure className="pos-week">
      <div aria-hidden="true">
        {days.map((day, index) => {
          const labelled = index === days.length - 1 || (max > 0 && day.total === max);
          return (
            <div key={day.date} className="pos-week-day" tabIndex={-1}>
              <div className="pos-week-plot">
                <span className={labelled ? 'on' : ''}>{money(day.total)}</span>
                <i style={{ height: `${max > 0 ? Math.max(0, day.total / max) * 100 : 0}%` }} />
              </div>
              <small>{index === days.length - 1 ? 'Hôm nay' : shortDay(day.date)}</small>
            </div>
          );
        })}
      </div>
      <table className="pos-sr">
        <caption>Doanh thu quầy 7 ngày</caption>
        <tbody>{days.map((d) => <tr key={d.date}><th>{shortDay(d.date)}</th><td>{money(d.total)}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}

export default function OverviewPage() {
  const { data, error, reload } = useLoad(() => api.get('/pos/overview'));
  const today = data?.today;
  const todos = data ? [
    [data.pending_web, 'đơn web chờ xác nhận', '/pos/orders?tab=web'],
    [data.open_issues, 'lệch kho chưa xử lý', '/pos/orders?review=1'],
    [data.expiry.expired, 'lô đã hết hạn còn trên kệ', '/pos/stock?filter=EXPIRED'],
    [data.expiry.blocked, 'lô hạn quá ngắn, đã ngừng bán online', '/pos/stock?filter=BLOCKED'],
    [data.expiry.near, 'lô cận date', '/pos/stock?filter=NEAR_EXPIRY']
  ].filter(([count]) => count > 0) : [];

  return (
    <Page actions={<button type="button" onClick={reload}>Tải lại</button>}>
      <ErrorNote error={error} onRetry={reload} />
      {!data ? (!error && <Empty>Đang tải...</Empty>) : (
        <>
          <div className="pos-stats">
            <Stat tone="main" label="Doanh thu quầy" value={money(today.sales.total - today.returns.total)} note={`${today.sales.count} đơn, đã trừ hoàn trả`} />
            <Stat label="Tiền mặt bán được" value={money(today.sales.cash)} />
            <Stat label="ZaloPay" value={money(today.sales.transfer)} />
            <Stat label="Khách trả hàng" value={money(today.returns.total)} note={`${today.returns.count} phiếu`} />
            <Stat label="Thu ngoài bán hàng" value={money(today.cash_in + today.transfer_in)} />
            <Stat label="Chi" value={money(today.cash_out + today.transfer_out)} />
          </div>
          <div className="pos-cols">
            <section className="pos-card wide">
              <h2>Doanh thu 7 ngày</h2>
              <WeekChart days={data.last7} />
            </section>
            <section className="pos-card">
              <h2>Việc cần làm</h2>
              {todos.length ? (
                <ul className="pos-todo">{todos.map(([count, label, to]) => <li key={to}><Link to={to}><b>{count}</b> {label}</Link></li>)}</ul>
              ) : <Empty>Không có việc tồn.</Empty>}
            </section>
            <section className="pos-card">
              <h2>Bán chạy hôm nay</h2>
              {today.top_products.length ? (
                <ul className="pos-list">{today.top_products.map((p) => <li key={p.product_name}><span>{p.product_name}<small>{p.quantity} đã bán</small></span><b>{money(p.total)}</b></li>)}</ul>
              ) : <Empty>Chưa bán được đơn nào.</Empty>}
            </section>
            <section className="pos-card">
              <h2>Sắp hết hàng</h2>
              {data.low_stock.length ? (
                <ul className="pos-list">{data.low_stock.map((p) => <li key={p.id}><span>{p.name}</span><b className={p.quantity ? '' : 'out'}>Còn {p.quantity}</b></li>)}</ul>
              ) : <Empty>Hàng còn đủ.</Empty>}
            </section>
          </div>
        </>
      )}
    </Page>
  );
}
