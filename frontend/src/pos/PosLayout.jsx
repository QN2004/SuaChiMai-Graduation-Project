import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { FaDownload, FaPlug, FaSignOutAlt, FaTools, FaWifi } from 'react-icons/fa';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useUiFeedback } from '../context/UiFeedbackContext';
import useDocumentMeta from '../hooks/useDocumentMeta';
import { loadBoard, saveBoard } from './board';
import { useInstall } from '../utils/pwa';
import useSync from './useSync';
import useDevices from './useDevices';
import CameraScanner from './CameraScanner';
import { opensCamera } from './devices';
import { isCut, setCut } from './netcut';
import DevicePanel, { DevicePop } from './DevicePanel';
import SyncDialog from './SyncDialog';
import { applyQueue, drainPending, keepImages, loadCatalog as loadStoredCatalog, saveCatalog } from './offline';
import Receipt from './Receipt';
import { dateTime, ErrorNote, todayVN } from './ui';
import './pos.css';

// Đã bật camera thì mở lại quầy vẫn quét tiếp, cho tới khi người bán tắt.
const CAMERA_ON = 'pos_camera_on';

const NAV = [
  { to: '/pos', label: 'Bán hàng', end: true },
  { to: '/pos/orders', label: 'Đơn hàng' },
  { to: '/pos/stock', label: 'Kho' },
  { to: '/pos/day', label: 'Cuối ngày' }
];

export default function PosLayout() {
  const { user, isAdmin, logout } = useAuth();
  const { pathname } = useLocation();
  const { confirm } = useUiFeedback();
  const navigate = useNavigate();
  // Mất mạng vẫn bán được theo danh mục lưu trên máy.
  const [stored, setStored] = useState(() => loadStoredCatalog(localStorage));
  const [catalogError, setCatalogError] = useState('');
  // Đơn đang bán dở nằm ở khung ngoài: chuyển trang không làm mất.
  const [board, setBoard] = useState(() => drainPending(loadBoard(localStorage), localStorage));
  const [receipt, setReceipt] = useState(null);
  const [dialog, setDialog] = useState('');
  const [camera, setCamera] = useState(() => localStorage.getItem(CAMERA_ON) === '1');
  const [scanned, setScanned] = useState(null);
  const install = useInstall();
  const [cut, setCutState] = useState(() => isCut(localStorage));

  useDocumentMeta({ title: 'Quầy bán hàng | Sữa Chi Mai', favicon: '/favicon-admin.ico' });

  const loadCatalog = useCallback(() => api.get('/pos/catalog', { timeout: 15000 })
    .then((res) => {
      setStored(res.data);
      setCatalogError('');
      try { saveCatalog(localStorage, res.data); } catch { /* hết chỗ lưu: vẫn bán online được */ }
      keepImages(res.data.products.map((p) => p.image)).catch(() => {});
    })
    .catch((err) => setCatalogError(err.message || 'Không tải được danh mục')), []);

  const sync = useSync({ onSynced: loadCatalog });
  const catalog = useMemo(() => applyQueue(stored, sync.queue, todayVN()), [stored, sync.queue]);

  // Mã từ máy quét cổng COM và camera đi vào đơn đang bán.
  const receive = useCallback((code) => {
    setScanned({ code, seq: `${Date.now()}-${Math.random()}` });
    if (window.location.pathname !== '/pos') navigate('/pos');
  }, [navigate]);
  const devices = useDevices({ onCode: receive });

  useEffect(() => { loadCatalog(); }, [loadCatalog]);
  useEffect(() => { localStorage.setItem(CAMERA_ON, camera ? '1' : ''); }, [camera]);
  const { event: plugged, inputs } = devices;
  useEffect(() => { if (opensCamera(plugged, inputs)) setCamera(true); }, [plugged]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { saveBoard(localStorage, board); }, [board]);
  useEffect(() => { navigator.storage?.persist?.(); }, []);
  const { webOrders, seenWebOrders } = sync;
  useEffect(() => { if (pathname === '/pos/orders' && webOrders) seenWebOrders(); }, [pathname, webOrders, seenWebOrders]);

  const signOut = async () => {
    if (sync.queue.length) {
      const yes = await confirm({
        title: `Còn ${sync.queue.length} đơn chưa lên máy chủ`,
        message: 'Đơn vẫn nằm trên máy này và chỉ được gửi sau khi đăng nhập lại ở quầy.',
        confirmText: 'Vẫn đăng xuất',
        cancelText: 'Ở lại'
      });
      if (!yes) return;
    }
    logout();
  };

  const toggleCut = () => {
    setCut(localStorage, !cut);
    setCutState(!cut);
    loadCatalog();
    sync.flush();
  };

  const waiting = board.carts.filter((c) => c.lines.length).length;

  return (
    <div className="pos-app">
      <header className="pos-top">
        <strong className="pos-brand">Sữa Chi Mai</strong>
        <nav aria-label="Chức năng quầy">
          {NAV.map(({ to, label, end }) => (
            <NavLink key={to} to={to} end={end}>
              {label}
              {end && waiting > 0 && pathname !== '/pos' && <em>{waiting}</em>}
              {to === '/pos/orders' && webOrders > 0 && <em title="Đơn web mới">{webOrders}</em>}
            </NavLink>
          ))}
        </nav>
        <span className="pos-who">{user.full_name}</span>
        {(sync.connected === false || sync.queue.length > 0) && (
          <button type="button" className={`pos-link${sync.connected === false ? ' off' : ''}`} onClick={() => setDialog('sync')}>
            {sync.connected === false ? 'Mất mạng' : 'Đơn chờ'}{sync.queue.length > 0 && <em>{sync.queue.length}</em>}
          </button>
        )}
        <button type="button" className={`pos-icon pos-cut${cut ? ' on' : ''}`} aria-pressed={cut} onClick={toggleCut} title={cut ? 'Nối lại mạng cho quầy' : 'Ngắt mạng của quầy (web vẫn chạy)'} aria-label={cut ? 'Nối lại mạng' : 'Ngắt mạng'}><FaWifi /><span>{cut ? 'Nối lại' : 'Ngắt mạng'}</span></button>
        <button type="button" className="pos-icon pos-plug" onClick={() => setDialog('devices')} title="Thiết bị" aria-label="Thiết bị"><FaPlug />{devices.count > 0 && <i />}</button>
        {install && <button type="button" className="pos-icon pos-install" onClick={install} title="Cài quầy vào máy này" aria-label="Cài quầy vào máy này"><FaDownload /><span>Cài vào máy</span></button>}
        {isAdmin && <Link className="pos-icon" to="/admin" title="Trang quản trị" aria-label="Trang quản trị"><FaTools /></Link>}
        <button type="button" className="pos-icon" onClick={signOut} title="Đăng xuất" aria-label="Đăng xuất"><FaSignOutAlt /></button>
      </header>

      <main className="pos-content">
        {(cut || catalogError) && stored.products.length > 0
          ? <p className="pos-note warn" role="status">{cut ? 'Quầy đang ngắt mạng' : 'Mất mạng'}: đang bán theo danh mục lưu lúc {dateTime(stored.generated_at)}. Đơn sẽ tự gửi khi {cut ? 'bấm Nối lại' : 'có mạng'}.</p>
          : <ErrorNote error={catalogError} onRetry={loadCatalog} />}
        <Outlet context={{ scanner: camera && <CameraScanner cameras={devices.inputs} onReady={devices.refreshCameras} onCode={receive} onClose={() => setCamera(false)} nameOf={(code) => catalog.products.find((p) => p.units.some((u) => u.barcode === code))?.name} />, catalog, loadCatalog, board, setBoard, receipt, showReceipt: setReceipt, sync, devices, scanned, clearScanned: () => setScanned(null) }} />
      </main>

      {receipt && <Receipt receipt={receipt} onClose={() => setReceipt(null)} />}
      {dialog === 'sync' && <SyncDialog sync={sync} onClose={() => setDialog('')} />}
      {dialog === 'devices' && <DevicePanel devices={devices} onCamera={() => { setCamera(true); setDialog(''); navigate('/pos'); }} onClose={() => setDialog('')} />}
      <DevicePop event={devices.event} />
    </div>
  );
}
