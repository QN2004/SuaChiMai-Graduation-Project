import { money, paymentText } from '../utils/format';
import { tidyName } from './cart';
import QrCode from './QrCode';

const when = (value) => new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });

// Phiếu 80mm. receipt: { receipt_code, sold_at, staff_name, items, discount, total, payment_method, paid, shortages }
// Có payUrl là phiếu tạm tính in cho khách quét trả tiền.
export function ReceiptBody({ receipt, payUrl }) {
  return (
    <>
      <h2>Sữa Chi Mai</h2>
      <p>{payUrl ? 'Phiếu tạm tính' : 'Phiếu bán hàng'} {receipt.receipt_code}<br />{when(receipt.sold_at)}<br />Nhân viên: {receipt.staff_name}{receipt.customer_name && <><br />Khách: {receipt.customer_name}</>}</p>
      <hr />
      {receipt.items.map((item, index) => {
        const full = item.price * item.quantity;
        const paid = Number(item.total_price ?? full);
        return (
          <div className="pos-receipt-line" key={index}>
            <span>{tidyName(item.product_name)}</span>
            <span>{item.quantity} {item.unit_name !== 'Sản phẩm' && `${item.unit_name} `}× {money(item.price)}</span>
            <b>{money(paid)}</b>
            {paid < full && <small>Giảm cận date −{money(full - paid)}</small>}
          </div>
        );
      })}
      <hr />
      {Number(receipt.discount) > 0 && <div className="pos-row"><span>Giảm giá</span><span>−{money(receipt.discount)}</span></div>}
      <div className="pos-row pos-receipt-total"><span>Tổng cộng</span><b>{money(receipt.total)}</b></div>
      {payUrl ? (
        <div className="pos-center">
          <p>Chưa thanh toán. Mở app ZaloPay, quét mã để trả {money(receipt.total)}.</p>
          <QrCode className="pos-receipt-qr" text={payUrl} label="Mã ZaloPay" />
        </div>
      ) : (
        <>
          <div className="pos-row"><span>{paymentText[receipt.payment_method]}</span><span>{receipt.paid ? money(receipt.paid) : ''}</span></div>
          {receipt.paid > 0 && <div className="pos-row"><span>Tiền thừa</span><span>{money(receipt.paid - receipt.total)}</span></div>}
        </>
      )}
      <p className="pos-center">Cảm ơn quý khách!</p>
    </>
  );
}

export default function Receipt({ receipt, onClose }) {
  return (
    <div className="pos-overlay" role="dialog" aria-modal="true" aria-label="Hóa đơn">
      <div className="pos-dialog pos-bill">
        <style>{'@page { size: 80mm auto; margin: 4mm; }'}</style>
        <div className="pos-receipt"><ReceiptBody receipt={receipt} /></div>
        {receipt.shortages?.length > 0 && <p className="pos-note warn">Tồn trên phần mềm không đủ cho đơn này. Đơn vẫn được lưu và chờ admin kiểm tra kho.</p>}
        <div className="pos-actions">
          <button type="button" onClick={() => window.print()}>In hóa đơn</button>
          <button type="button" className="pos-primary" onClick={onClose} autoFocus>Đơn tiếp theo</button>
        </div>
      </div>
    </div>
  );
}
