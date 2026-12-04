import test from 'node:test';
import assert from 'node:assert/strict';
import { BinaryBitmap, HybridBinarizer, QRCodeReader, RGBLuminanceSource } from '@zxing/library';
import { qrImage } from './qrimage.js';

// Vẽ đường SVG thành điểm ảnh rồi đọc lại bằng trình đọc QR.
const read = ({ size, path }, scale = 4) => {
  const side = size * scale;
  const pixels = new Uint8ClampedArray(side * side).fill(255);
  for (const [, x, y] of path.matchAll(/M(\d+) (\d+)h1v1h-1z/g)) {
    for (let dy = 0; dy < scale; dy += 1) pixels.fill(0, (Number(y) * scale + dy) * side + Number(x) * scale, (Number(y) * scale + dy) * side + (Number(x) + 1) * scale);
  }
  return new QRCodeReader().decode(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(pixels, side, side)))).getText();
};

test('hình QR vẽ ra đọc lại được đúng đường dẫn thanh toán', () => {
  const url = `https://qcgateway.zalopay.vn/openinapp?order=${'eyJ6cHRyYW5zdG9rZW4iOiJBQ'.repeat(5)}`;
  assert.equal(read(qrImage(url)), url);
});
