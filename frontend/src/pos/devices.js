// Nhận diện thiết bị ở quầy. Hàm thuần; phần nghe cắm rút nằm ở useDevices.
export const isPhoneCamera = (label) => /camo|ivcam|iriun|droidcam|iphone/i.test(label || '');

// Ưu tiên camera iPhone, trừ khi người bán chọn camera khác trong lúc iPhone đang có. '' là camera mặc định của máy.
export const pickCamera = (cameras, choice) => {
  const phone = cameras.find((c) => isPhoneCamera(c.label));
  const chosen = choice && cameras.find((c) => c.deviceId === choice.id);
  if (chosen && (choice.overPhone || !phone || isPhoneCamera(chosen.label))) return chosen.deviceId;
  return phone?.deviceId || '';
};

export const videoConstraints = (deviceId) => ({
  video: { ...(deviceId && { deviceId: { exact: deviceId } }), width: { ideal: 1920 }, height: { ideal: 1080 } }
});

// Camera từ điện thoại vừa xuất hiện thì mở luôn khung quét.
export const opensCamera = (event) => event?.kind === 'camera' && event.connected;

export const splitSerial = (text) => {
  const parts = text.split(/[\r\n]+/);
  const rest = parts.pop();
  return { codes: parts.map((p) => p.trim()).filter(Boolean), rest };
};

// Camera đọc liên tục: mã còn nằm trong khung thì chỉ tính một lần, đưa ra khỏi khung đủ lâu mới tính lại.
export const createDedupe = (windowMs = 1500) => {
  let last = '';
  let at = 0;
  return (code, nowMs) => {
    const same = code === last && nowMs - at < windowMs;
    last = code;
    at = nowMs;
    return !same;
  };
};
