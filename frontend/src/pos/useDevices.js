import { useCallback, useEffect, useRef, useState } from 'react';
import { isPhoneCamera, splitSerial } from './devices';

const LABEL = { scanner: 'Máy quét', camera: 'Camera' };

// Theo dõi cắm rút. Trình duyệt chỉ báo thiết bị đã được bấm "Cho phép" một lần trên máy này.
export default function useDevices({ onCode }) {
  const [scanners, setScanners] = useState(0);
  const [inputs, setInputs] = useState([]);
  const [keyboardAt, setKeyboardAt] = useState(null);
  const [event, setEvent] = useState(null);
  const [error, setError] = useState('');
  const send = useRef(onCode);
  send.current = onCode;
  const ports = useRef(new Map());
  const knownCameras = useRef(null);
  const typed = useRef(false);
  const reread = useRef(() => {});

  const announce = useCallback((kind, connected, name) => setEvent({ kind, connected, name: name || LABEL[kind], id: Date.now() }), []);
  useEffect(() => {
    if (!event) return undefined;
    const timer = setTimeout(() => setEvent(null), 4500);
    return () => clearTimeout(timer);
  }, [event]);

  const openPort = useCallback(async (port) => {
    if (ports.current.has(port)) return;
    ports.current.set(port, null);
    try {
      await port.open({ baudRate: 9600 });
    } catch {
      ports.current.delete(port);
      setError('Không mở được cổng máy quét. Đóng phần mềm khác đang dùng cổng này rồi cắm lại.');
      return;
    }
    setError('');
    setScanners(ports.current.size);
    const decoder = new TextDecoder();
    let rest = '';
    try {
      const reader = port.readable.getReader();
      ports.current.set(port, reader);
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          const parsed = splitSerial(rest + decoder.decode(value, { stream: true }));
          rest = parsed.rest;
          parsed.codes.forEach((code) => send.current(code));
        }
      } finally {
        reader.releaseLock();
      }
    } catch {
      // rút cáp khi đang đọc
    }
    ports.current.delete(port);
    setScanners(ports.current.size);
    port.close().catch(() => {});
  }, []);

  useEffect(() => {
    const { serial, mediaDevices } = navigator;
    const serialIn = ({ target }) => { announce('scanner', true); openPort(target); };
    const serialOut = () => announce('scanner', false);
    const readCameras = async () => {
      // Tên camera để trống khi trình duyệt chưa được cho phép dùng camera.
      const found = (await mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput' && d.deviceId);
      setInputs(found.map(({ deviceId, label }) => ({ deviceId, label })));
      const list = found.map((d) => d.label).filter(isPhoneCamera);
      const before = knownCameras.current;
      knownCameras.current = list;
      if (!before) return;
      list.filter((name) => !before.includes(name)).forEach((name) => announce('camera', true, name));
      before.filter((name) => !list.includes(name)).forEach((name) => announce('camera', false, name));
    };
    const camerasChanged = () => { readCameras().catch(() => {}); };

    serial?.getPorts().then((list) => list.forEach(openPort)).catch(() => {});
    serial?.addEventListener('connect', serialIn);
    serial?.addEventListener('disconnect', serialOut);
    if (mediaDevices) {
      reread.current = camerasChanged;
      camerasChanged();
    }
    mediaDevices?.addEventListener('devicechange', camerasChanged);
    const opened = ports.current;
    return () => {
      serial?.removeEventListener('connect', serialIn);
      serial?.removeEventListener('disconnect', serialOut);
      mediaDevices?.removeEventListener('devicechange', camerasChanged);
      opened.forEach((reader) => reader?.cancel().catch(() => {}));
    };
  }, [announce, openPort]);

  const refreshCameras = useCallback(() => reread.current(), []);
  const cameras = inputs.map((d) => d.label).filter(isPhoneCamera);

  // Người dùng bấm Hủy ở hộp chọn của trình duyệt thì thôi, không báo lỗi.
  const ask = async (request) => {
    try {
      await request();
    } catch (err) {
      if (err.name !== 'NotFoundError') setError('Trình duyệt không cho truy cập thiết bị này.');
    }
  };

  return {
    scanners, cameras, inputs, refreshCameras, keyboardAt, event, error,
    supports: { serial: Boolean(navigator.serial) },
    count: scanners + cameras.length,
    allowScanner: () => ask(async () => {
      const port = await navigator.serial.requestPort();
      announce('scanner', true);
      openPort(port);
    }),
    // Máy quét chế độ bàn phím không báo lúc cắm: chỉ biết khi nó quét.
    sawKeyboardScan: () => {
      if (!typed.current) announce('scanner', true, 'Máy quét (chế độ bàn phím)');
      typed.current = true;
      setKeyboardAt(Date.now());
    }
  };
}
