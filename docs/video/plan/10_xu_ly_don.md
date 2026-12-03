# Phần 9 · Xử lý đơn hàng (≈ 40 giây)

**Thẻ mở đầu:** PHẦN 9 · **Xử lý đơn hàng** · "Đúng quy trình · Tồn kho luôn khớp"
**Số liệu (dữ liệu mẫu):** 10 đơn: 6 hoàn thành, 1 chờ xác nhận, 1 đã xác nhận, 1 đang giao, 1 đã hủy.

| # | Hình ảnh / thao tác | Ghi chú hiện trên màn hình | Thẻ bước | Lời thoại | Tốc độ |
|---|---|---|---|---|---|
| 1 | Mở "Đơn hàng", lọc "Chờ xác nhận" | "Lọc theo trạng thái" | 1/4 Danh sách đơn — Lọc theo trạng thái | Quản trị viên xem đơn mới và lọc theo trạng thái. | ×2 |
| 2 | Mở ô trạng thái của đơn chờ xác nhận → chỉ thấy bước hợp lệ | "Chỉ hiện bước kế tiếp hợp lệ" | 2/4 Quy trình — Chờ xác nhận → Đang giao → Hoàn thành | Ô trạng thái chỉ cho chọn bước kế tiếp hợp lệ, tránh bỏ qua bước hay đặt nhầm. | ×1 |
| 3 | Chọn "Đã xác nhận" → "Đang giao" → "Hoàn thành" (cắt nhanh giữa các bước) | toast "Đã cập nhật đơn hàng" | (giữ 2/4) | Đơn đi lần lượt từ xác nhận, giao hàng đến hoàn thành; doanh thu chỉ tính khi đơn hoàn thành. | ×3 |
| 4 | Đổi "Chưa thanh toán" → "Đã thanh toán" | "Xác nhận đã thu tiền" | 3/4 Thanh toán — Đối soát COD | Trạng thái thanh toán được cập nhật riêng, sau khi thu tiền khi giao. Đơn ZaloPay tự chuyển Đã thanh toán, và đơn đã hủy thì ô thanh toán bị khóa. | ×1 |
| 5 | Đơn đang giao → mở danh sách lý do (Hủy đơn, Giao thất bại, Hoàn hàng) → chọn "Giao thất bại", xác nhận | "3 lý do xử lý", "Trả hàng về đúng lô" | 4/4 Giao thất bại, hoàn hàng — Hàng về kho tự động | Với đơn đã xác nhận hoặc đang giao, quản trị viên chọn hủy đơn, giao thất bại hoặc hoàn hàng. Hệ thống lưu lý do và trả hàng về đúng lô đã xuất. | ×1 |
| 5a | Con trỏ tới ô trạng thái của đơn Hoàn thành và Đã hủy (bị khóa) | "Không đổi được nữa" | (giữ 4/4) | Đơn đã hoàn thành hoặc đã hủy thì không thể đổi trạng thái, nên doanh thu đã ghi luôn chính xác. | ×1 |
| 6 | Bấm "Chi tiết lô" của một đơn → bảng lô đã xuất | "Truy vết lô đã xuất" | (giữ 4/4) | Mỗi đơn lưu lại tên, giá tại thời điểm đặt và đã lấy hàng từ lô nào, nên lịch sử không sai khi giá sản phẩm thay đổi. | ×1 |

**Chuyển sang phần sau:** mờ qua trắng.

## Cần xác nhận khi quay
- Đơn dùng cho từng thao tác lấy theo trạng thái thật lúc quay (đơn mẫu #10 trở xuống và đơn tạo ở phần 4).
- Nhãn lý do trên danh sách sau khi giao thất bại (ví dụ "Đã hủy – Giao thất bại").
