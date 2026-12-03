# Phần 4 · Giỏ hàng và đặt hàng (≈ 50 giây)

**Thẻ mở đầu:** PHẦN 4 · **Đặt hàng** · "Cảnh báo an toàn · Giá theo lô · Thanh toán"
**Tài khoản:** `minhanh@gmail.com`, bé Bông 3 tháng, dị ứng đạm sữa bò.
**Sản phẩm (dữ liệu mẫu):**
- #93 Sữa a2 Platinum Premium Infant Formula số 2 400g (6–12 tháng), giá 474.000 đ (giá gốc 499.000 đ) → không hợp tuổi và có đạm sữa bò.
- #6 Sữa Meiji Infant Formula 800g (0–12 tháng), giá 575.000 đ; lô cận date còn 8 hộp giảm 20% = 460.000 đ, HSD 16/01/2027; lô sau HSD 20/04/2028.

| # | Hình ảnh / thao tác | Ghi chú hiện trên màn hình | Thẻ bước | Lời thoại | Tốc độ |
|---|---|---|---|---|---|
| 1 | Mở trang #93 → khối cảnh báo hồ sơ bé | "Lưu ý theo hồ sơ bé Bông" | 1/4 Cảnh báo an toàn — Theo tuổi và cơ địa của bé | Khi khách xem một sản phẩm chưa hợp với bé, trang sản phẩm hiện cảnh báo ngay: bé Bông mới ba tháng và bị dị ứng đạm sữa bò. Cảnh báo chỉ nhắc, không chặn mua, vì khách có thể mua cho người khác. | tải ×5 |
| 2 | Mở trang #6 → khối "Hàng cận date – giảm 20%" | "Giảm 20% cho 8 hộp cận date", "HSD lô" | 2/4 Giá theo lô — Hàng cận date giảm giá minh bạch | Sản phẩm này có tám hộp thuộc lô sắp hết hạn, nên được giảm hai mươi phần trăm, kèm hạn sử dụng rõ ràng. | tải ×5 |
| 3 | Tăng số lượng lên 10, bấm "Thêm vào giỏ" | "Số lượng: 10" | (giữ 2/4) | Khách mua mười hộp, | bấm ×3 |
| 3a | Bấm "+" liên tục tới khi chạm tồn kho | "Không vượt quá tồn kho" | (giữ 2/4) | Số lượng không thể vượt quá hàng còn bán được. | ×3 |
| 4 | Mở giỏ hàng → hai dòng giá; con trỏ tới khối cảnh báo hồ sơ bé | "8 × 460.000 đ", "2 × 575.000 đ", "Cảnh báo dị ứng ở giỏ" | (giữ 2/4) | hệ thống tự tách: tám hộp giá giảm, hai hộp còn lại giá thường, lấy lô có hạn sử dụng gần nhất trước. Giỏ vẫn nhắc bé Bông dị ứng đạm sữa bò, và chỉ nhắc chứ không chặn đặt hàng. | ×1 |
| 5 | Bấm "Tiến hành thanh toán"; thông tin nhận hàng điền sẵn từ hồ sơ; cảnh báo bé vẫn hiện | "Điền sẵn từ hồ sơ", "Cảnh báo vẫn hiện khi thanh toán" | 3/4 Thanh toán — COD hoặc ZaloPay quét QR | Ở bước thanh toán, thông tin nhận hàng được điền sẵn, và cảnh báo theo hồ sơ bé vẫn nằm trên đơn. | tải ×5 |
| 6 | Chọn "Thanh toán qua ZaloPay" (đổi giữa COD và ZaloPay) | "Thanh toán online qua ZaloPay" | (giữ 3/4) | Khách chọn thanh toán khi nhận hàng, hoặc thanh toán online qua ZaloPay. | ×1 |
| 6a | Bấm "Xác nhận đặt hàng" → cổng ZaloPay → "Mở ứng dụng Zalopay" → mã QR. Người thật quét bằng app ZaloPay Sandbox; đoạn chờ được tua nhanh (×80) | "Quét mã bằng app ZaloPay" | (giữ 3/4) | Bấm đặt hàng, đơn được tạo và khách chuyển sang cổng ZaloPay. Khách quét mã QR bằng ứng dụng ZaloPay để trả tiền. | tua ×80 khi chờ |
| 7 | Cổng đưa khách về trang chi tiết đơn → trạng thái tiền "Đã thanh toán" | "Đã thanh toán" | 4/4 Đặt hàng thành công — Tự xác nhận khi đã trả tiền | Trả tiền xong, khách quay lại trang đơn hàng. Hệ thống tự ghi nhận đã thanh toán, và tồn kho được trừ đúng từng lô. Quá ba mươi phút chưa trả tiền thì đơn tự hủy, hàng về kho. | tải ×5 |

**Chuyển sang phần sau:** mờ qua trắng.

## Cần xác nhận khi quay
- Ví ZaloPay Sandbox của người quét phải đủ số dư cho tổng đơn (4.830.000 đ). Ảnh QR được script xuất ra `out/p4/zalopay_qr.png` (kèm cờ `QR_READY`) để người thật quét; QR hết hạn sau khoảng 15 phút và hạn thanh toán của đơn là 30 phút, nên phải quét trong thời gian đó.
- Đơn của phần 4 là đơn ZaloPay đã trả tiền: khách không tự hủy được (phải liên hệ cửa hàng để hoàn tiền), nên phần 5 không dùng lại đơn này mà tạo sẵn một đơn COD chờ xác nhận để diễn cảnh hủy.
- Chạy `resetdb.sh` trước khi quay phần 4 (mã giao dịch gửi ZaloPay có thêm phần ngẫu nhiên nên nạp lại DB không còn bị trùng mã).
