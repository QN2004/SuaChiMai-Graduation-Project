import { FaBarcode, FaCamera } from 'react-icons/fa';
import { time } from './ui';

const ICON = { scanner: FaBarcode, camera: FaCamera };

// Thẻ báo cắm hoặc rút thiết bị.
export function DevicePop({ event }) {
  if (!event) return null;
  const Icon = ICON[event.kind];
  return (
    <div key={event.id} className={`pos-pop ${event.connected ? 'in' : 'out'}`} role="status">
      <span className="pos-pop-icon"><Icon /></span>
      <span><b>{event.name}</b><small>{event.connected ? 'Đã kết nối' : 'Đã ngắt kết nối'}</small></span>
    </div>
  );
}

function Row({ icon: Icon, title, on, note, action }) {
  return (
    <li className="pos-device">
      <span className={`pos-device-icon${on ? ' on' : ''}`}><Icon /></span>
      <span><b>{title}</b><small>{note}</small></span>
      {action}
    </li>
  );
}

export default function DevicePanel({ devices, onCamera, onClose }) {
  const { scanners, cameras, inputs, keyboardAt, supports, error } = devices;
  const seen = inputs.map((d) => d.label).filter(Boolean);
  const missing = seen.length
    ? `Đang có: ${seen.join(', ')}. Muốn dùng camera điện thoại thì cài Camo hoặc iVCam trên cả điện thoại và máy tính.`
    : 'Dùng camera của máy, hoặc camera điện thoại qua Camo / iVCam.';
  const unsupported = 'Trình duyệt này không hỗ trợ. Dùng Chrome hoặc Edge.';
  return (
    <div className="pos-overlay" role="dialog" aria-modal="true" aria-label="Thiết bị">
      <div className="pos-dialog wide">
        <h2>Thiết bị</h2>
        {error && <p className="pos-note bad">{error}</p>}
        <ul className="pos-devices">
          <Row icon={FaBarcode} title="Máy quét cầm tay" on={Boolean(keyboardAt)}
            note={keyboardAt ? `Đã nhận. Quét lần cuối ${time(keyboardAt)}` : 'Loại cắm USB hoặc không dây thông thường: cắm vào máy rồi quét thử một mã, quầy tự nhận.'} />
          <Row icon={FaBarcode} title="Máy quét cổng COM" on={scanners > 0}
            note={!supports.serial ? unsupported : scanners ? 'Đang kết nối' : 'Chỉ dùng khi máy quét được cài ở chế độ cổng COM. Bấm cho phép một lần.'}
            action={supports.serial && <button type="button" onClick={devices.allowScanner}>Cho phép</button>} />
          <Row icon={FaCamera} title="Quét bằng camera" on={cameras.length > 0}
            note={cameras.length ? `${cameras.join(', ')}. Đã bật thì quét liên tục cho tới khi bạn tắt.` : missing}
            action={<button type="button" className="pos-primary" onClick={onCamera}>Bật camera</button>} />
        </ul>
        <div className="pos-actions"><button type="button" onClick={onClose}>Đóng</button></div>
      </div>
    </div>
  );
}
