import { useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import { FaCheckCircle, FaExclamationCircle, FaRedo, FaTimes } from 'react-icons/fa';
import { createDedupe, isPhoneCamera, pickCamera, videoConstraints } from './devices';

const CHOICE_KEY = 'pos_camera_choice';
const TURN_KEY = 'pos_camera_turn';
const HINTS = new Map([[DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.CODE_128]]]);

const RETRY_MS = 3000;
const SIDEWAYS_MS = 300;

// Trình đọc chỉ thấy vạch đứng. Điện thoại cầm dọc mà app webcam gửi hình ngang thì mã nằm nghiêng: xoay khung hình 90° rồi đọc thêm.
const readSideways = (reader, video, canvas) => {
  const { videoWidth: width, videoHeight: height } = video;
  if (!width) return null;
  canvas.width = height;
  canvas.height = width;
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  pen.translate(height, 0);
  pen.rotate(Math.PI / 2);
  pen.drawImage(video, 0, 0);
  try { return reader.decodeFromCanvas(canvas).getText(); } catch { return null; }
};
let audio;

const beep = () => {
  audio ||= new AudioContext();
  // Camera tự bật lại sau khi tải trang: trình duyệt chỉ cho kêu sau lần bấm đầu tiên.
  audio.resume().catch(() => {});
  if (audio.state !== 'running') return;
  const tone = audio.createOscillator();
  tone.frequency.value = 1200;
  tone.connect(audio.destination);
  tone.start();
  tone.stop(audio.currentTime + 0.08);
};

const readChoice = () => {
  try { return JSON.parse(localStorage.getItem(CHOICE_KEY)); } catch { return null; }
};

// Khung quét nằm trên kệ hàng: quét liên tục, mã đọc được đi vào đơn đang bán.
export default function CameraScanner({ cameras, onReady, onCode, onClose, nameOf }) {
  const video = useRef(null);
  const send = useRef(onCode);
  send.current = onCode;
  const ready = useRef(onReady);
  ready.current = onReady;
  const accept = useRef(createDedupe());
  const [choice, setChoice] = useState(readChoice);
  const [turn, setTurn] = useState(() => Number(localStorage.getItem(TURN_KEY)) || 0);
  const [attempt, setAttempt] = useState(0);
  const [last, setLast] = useState('');
  const [error, setError] = useState('');

  // Camera cắm thêm hay rút ra thì tự chuyển sang camera phù hợp.
  const device = pickCamera(cameras, choice);

  useEffect(() => {
    let controls;
    let timer;
    let sideways;
    let closed = false;
    const canvas = document.createElement('canvas');
    const take = (code) => {
      if (!code || !accept.current(code, Date.now())) return;
      beep();
      setLast(code);
      send.current(code);
    };
    const reader = new BrowserMultiFormatReader(HINTS);
    const retry = () => { timer = setTimeout(() => setAttempt((n) => n + 1), RETRY_MS); };
    const start = async () => {
      try {
        controls = await reader.decodeFromConstraints(videoConstraints(device), video.current, (result) => take(result?.getText()));
        if (closed) { controls.stop(); return; }
        setError('');
        clearInterval(sideways);
        sideways = setInterval(() => take(readSideways(reader, video.current, canvas)), SIDEWAYS_MS);
        video.current.srcObject?.getVideoTracks()[0]?.addEventListener('ended', () => {
          setError('Mất hình từ camera, đang thử mở lại…');
          retry();
        });
        // Tên camera chỉ đọc được sau khi đã cho phép.
        ready.current();
      } catch (err) {
        if (closed) return;
        if (err.name === 'NotAllowedError') { setError('Trình duyệt đang chặn camera. Cho phép camera cho trang này rồi bật lại.'); return; }
        setError('Chưa mở được camera, đang thử lại… Kiểm tra app webcam trên iPhone và laptop đang chạy.');
        retry();
      }
    };
    start();
    return () => { closed = true; clearTimeout(timer); clearInterval(sideways); controls?.stop(); };
  }, [device, attempt]);

  const hasPhone = cameras.some((d) => isPhoneCamera(d.label));
  const choose = (id) => {
    const next = id ? { id, overPhone: hasPhone } : null;
    localStorage.setItem(CHOICE_KEY, JSON.stringify(next));
    setChoice(next);
  };
  const rotate = () => {
    const next = (turn + 90) % 360;
    localStorage.setItem(TURN_KEY, next);
    setTurn(next);
  };
  const noPhone = !hasPhone && cameras.some((d) => d.label);
  const name = last && nameOf(last);

  return (
    <aside className="pos-camera" aria-label="Quét bằng camera">
      <div className={`pos-stage${turn % 180 ? ' sideways' : ''}`}>
        <video ref={video} muted playsInline style={{ transform: `translate(-50%, -50%) rotate(${turn}deg)` }} />
        <span className="pos-aim" aria-hidden="true" />
      </div>
      <div className="pos-camera-side">
        <header>
          <select aria-label="Chọn camera" value={cameras.some((d) => d.deviceId === device) ? device : ''} onChange={(e) => choose(e.target.value)}>
            {!device && <option value="">Camera mặc định</option>}
            {cameras.filter((d) => d.deviceId).map((d) => <option key={d.deviceId} value={d.deviceId}>{(d.label || 'Camera').replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)/i, '')}</option>)}
          </select>
          <button type="button" className="pos-icon" onClick={rotate} title="Xoay hình" aria-label="Xoay hình"><FaRedo /></button>
          <button type="button" className="pos-icon" onClick={onClose} title="Tắt camera" aria-label="Tắt camera"><FaTimes /></button>
        </header>
        {last ? (
          <p className={`pos-read${name ? ' ok' : ''}`} role="status">
            {name ? <FaCheckCircle /> : <FaExclamationCircle />}
            <span><b>{name || 'Mã chưa có trong danh mục'}</b><small>{last}</small></span>
          </p>
        ) : <p className="pos-read"><span><b>Đang chờ mã vạch</b><small>Đưa mã vào khung, đủ sáng. Cầm ngang hay dọc đều được.</small></span></p>}
        {error && <small className="pos-camera-note">{error}</small>}
        {noPhone && <small className="pos-camera-note">Chưa thấy camera iPhone, đang dùng camera của laptop.</small>}
      </div>
    </aside>
  );
}
