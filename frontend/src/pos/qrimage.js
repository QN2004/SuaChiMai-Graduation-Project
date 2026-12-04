import { BarcodeFormat, EncodeHintType, QRCodeWriter } from '@zxing/library';

// Một đường SVG gồm các ô đen, chừa viền trắng 4 ô để máy quét nhận ra mã.
export const qrImage = (text) => {
  const matrix = new QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, 0, 0, new Map([[EncodeHintType.MARGIN, 4]]));
  const size = matrix.getWidth();
  let path = '';
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) if (matrix.get(x, y)) path += `M${x} ${y}h1v1h-1z`;
  }
  return { size, path };
};
