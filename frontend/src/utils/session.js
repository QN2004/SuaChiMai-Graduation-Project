// Chỉ đăng xuất khi máy chủ trả lời rõ là tài khoản không dùng được. Mất mạng hay máy chủ lỗi
// thì giữ phiên, để quầy đã cài trên máy không bị văng ra ngoài.
export const keepSignedIn = (error) => ![401, 403, 404].includes(error?.status);
