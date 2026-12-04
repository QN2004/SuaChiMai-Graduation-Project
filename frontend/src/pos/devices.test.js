import test from 'node:test';
import assert from 'node:assert/strict';
import { createDedupe, isPhoneCamera, opensCamera, pickCamera, splitSerial, videoConstraints } from './devices.js';
import { parseEvents } from './stream.js';

test('nhận ra camera iPhone qua tên ứng dụng webcam', () => {
  for (const label of ['Camo', 'e2eSoft iVCam', 'Iriun Webcam', 'iPhone Camera']) assert.equal(isPhoneCamera(label), true, label);
  assert.equal(isPhoneCamera('Integrated Webcam'), false);
});

test('máy quét cổng COM gửi từng đoạn: ghép thành mã theo dấu xuống dòng', () => {
  const first = splitSerial('89300000');
  assert.deepEqual(first, { codes: [], rest: '89300000' });
  assert.deepEqual(splitSerial(`${first.rest}00001\r\n8934\r12`), { codes: ['8930000000001', '8934'], rest: '12' });
});

test('camera đọc lại cùng một mã trong 1,5 giây chỉ tính một lần', () => {
  const accept = createDedupe(1500);
  assert.deepEqual([accept('a', 1000), accept('a', 1400), accept('b', 1500), accept('a', 1600), accept('a', 3200)], [true, false, true, true, true]);
});

test('tách tin đẩy từ máy chủ, bỏ gói giữ kết nối, giữ phần chưa trọn', () => {
  const { events, rest } = parseEvents(': ok\n\nevent: web-order\ndata: {"id":3}\n\n: ping\n\nevent: web-o');
  assert.deepEqual([events, rest], [[{ event: 'web-order', data: { id: 3 } }], 'event: web-o']);
});

test('để yên mã trước camera quét liên tục không cộng dồn, đưa ra rồi đưa lại mới tính', () => {
  const accept = createDedupe(1500);
  const held = [0, 500, 1000, 1500, 2000, 2500, 3000, 3500].map((at) => accept('a', at));
  assert.deepEqual(held, [true, false, false, false, false, false, false, false]);
  assert.equal(accept('a', 5200), true);
});

const laptop = { deviceId: 'lap', label: 'USB2.0 HD UVC WebCam' };
const phone = { deviceId: 'ip', label: 'e2eSoft iVCam' };

test('chọn camera: iPhone được ưu tiên, trừ khi người bán đã chọn camera đang còn', () => {
  assert.equal(pickCamera([laptop, phone], null), 'ip');
  assert.equal(pickCamera([laptop, phone], { id: 'lap', overPhone: true }), 'lap');
  assert.equal(pickCamera([laptop, phone], { id: 'da-rut', overPhone: true }), 'ip');
  assert.equal(pickCamera([laptop], { id: 'ip', overPhone: false }), '');
});

test('chọn camera laptop lúc chưa có camera iPhone thì khi iPhone xuất hiện vẫn chuyển sang iPhone', () => {
  assert.equal(pickCamera([laptop], { id: 'lap', overPhone: false }), 'lap');
  assert.equal(pickCamera([laptop, phone], { id: 'lap', overPhone: false }), 'ip');
});

test('xin hình độ phân giải cao: mặc định 640x480 không đọc nổi mã cầm hơi xa', () => {
  assert.deepEqual(videoConstraints('ip'), { video: { deviceId: { exact: 'ip' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
  assert.deepEqual(videoConstraints(''), { video: { width: { ideal: 1920 }, height: { ideal: 1080 } } });
});

test('camera tự mở khi camera iPhone mới xuất hiện, thiết bị khác thì không', () => {
  assert.equal(opensCamera({ kind: 'camera', connected: true }), true);
  assert.equal(opensCamera({ kind: 'camera', connected: false }), false);
  assert.equal(opensCamera({ kind: 'scanner', connected: true }), false);
  assert.equal(opensCamera(null), false);
});
