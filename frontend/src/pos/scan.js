// Máy quét USB hoạt động như bàn phím: gõ cả chuỗi rất nhanh rồi Enter.
// createKeyBuffer nhận từng phím và trả về mã khi nhận ra một lần quét, ngược lại trả null.
export const SCAN_GAP_MS = 50;

export const createKeyBuffer = ({ maxGapMs = SCAN_GAP_MS, minLength = 6 } = {}) => {
  let text = '';
  let lastAt = 0;
  return (key, nowMs) => {
    if (key !== 'Enter' && key.length !== 1) return null; // Shift, CapsLock... máy quét chèn vào giữa chuỗi
    if (nowMs - lastAt > maxGapMs) text = '';
    lastAt = nowMs;
    if (key !== 'Enter') {
      text += key;
      return null;
    }
    const code = text.length >= minLength ? text : null;
    text = '';
    return code;
  };
};
