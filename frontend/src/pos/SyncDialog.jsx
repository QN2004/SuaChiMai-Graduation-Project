import { useUiFeedback } from '../context/UiFeedbackContext';
import { money } from '../utils/format';
import { totals } from './cart';
import { dateTime, Empty } from './ui';

const amount = (sale) => totals({ lines: sale.items.map((i) => ({ ...i, clearance: i.clearance_discount })), discount: sale.discount_amount }).total;

// Đơn đã bán nhưng máy chủ chưa nhận.
export default function SyncDialog({ sync, onClose }) {
  const { confirm } = useUiFeedback();

  const drop = async (sale) => {
    const yes = await confirm({
      title: `Bỏ đơn ${sale.receipt_code}?`,
      message: 'Đơn này sẽ không bao giờ lên máy chủ, doanh thu và tồn kho sẽ thiếu nó. Nên xuất file trước.',
      confirmText: 'Bỏ đơn',
      cancelText: 'Giữ lại'
    });
    if (yes) sync.discard(sale.client_uuid);
  };
  const exportFile = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(sync.queue, null, 2)], { type: 'application/json' }));
    Object.assign(document.createElement('a'), { href: url, download: 'don-cho-gui.json' }).click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="pos-overlay" role="dialog" aria-modal="true" aria-label="Đơn chờ gửi">
      <div className="pos-dialog wide">
        <h2>Đơn chờ gửi</h2>
        <p className={`pos-note ${sync.connected === false ? 'warn' : 'ok'}`}>
          {sync.connected === false ? 'Đang mất kết nối. Đơn vẫn nằm trên máy này và tự gửi khi có mạng.' : 'Đã kết nối máy chủ.'}
        </p>
        {sync.queue.length ? (
          <ul className="pos-list">
            {sync.queue.map(({ sale, error }) => (
              <li key={sale.client_uuid}>
                <span>{sale.receipt_code}<small>{dateTime(sale.sold_at)}{error && <b className="pos-field-error"> {error}</b>}</small></span>
                <span className="pos-actions">
                  <b>{money(amount(sale))}</b>
                  {error && <button type="button" onClick={() => sync.retry(sale.client_uuid)}>Gửi lại</button>}
                  {error && <button type="button" onClick={() => drop(sale)}>Bỏ</button>}
                </span>
              </li>
            ))}
          </ul>
        ) : <Empty>Mọi đơn đã lên máy chủ.</Empty>}
        <div className="pos-actions">
          {sync.queue.length > 0 && <button type="button" onClick={exportFile}>Xuất file</button>}
          {sync.pending > 0 && <button type="button" onClick={sync.flush}>Gửi ngay</button>}
          <button type="button" className="pos-primary" onClick={onClose}>Đóng</button>
        </div>
      </div>
    </div>
  );
}
