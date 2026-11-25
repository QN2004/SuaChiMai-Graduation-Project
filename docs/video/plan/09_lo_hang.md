# Phần 8 · Lô hàng và hạn sử dụng (≈ 55 giây)

**Thẻ mở đầu:** PHẦN 8 · **Lô hàng – hạn sử dụng** · "Nhập theo lô · Bán theo FEFO · Giảm giá cận date"
**Số liệu (dữ liệu mẫu ngày 26/11/2026):** 106 lô: 98 bình thường, 4 cận date, 2 ngừng bán online, 2 hết hạn; 2 lô cận date chưa duyệt giảm giá.

| # | Hình ảnh / thao tác | Ghi chú hiện trên màn hình | Thẻ bước | Lời thoại | Tốc độ |
|---|---|---|---|---|---|
| 1 | Mở "Lô hàng – HSD", con trỏ qua 4 ô thống kê | "Còn hàng", "Cận date", "Ngừng bán online", "Đã hết hạn" | 1/4 Theo dõi lô — Mỗi lô một hạn sử dụng | Hàng được nhập theo từng lô có ngày sản xuất và hạn sử dụng. Hệ thống tự phân loại: bình thường, cận date, ngừng bán và hết hạn. | ×1 |
| 2 | Chọn sản phẩm, nhập số lô "LDEMO01", NSX, HSD, số lượng 20; bấm "Nhập lô" | "Nhập lô mới", toast thành công | 2/4 Nhập lô — Tồn kho cập nhật ngay | Khi nhập lô mới, tồn kho bán được tăng ngay. | gõ ×5 |
| 2a | Bấm "Sửa" trên lô LDEMO01, đổi số lượng, lưu | "Sửa lô chưa xuất" | (giữ 2/4) | Lô chưa bán cho đơn nào thì sửa được số lượng và hạn sử dụng. | gõ ×4 |
| 3 | Nhập lại đúng số lô đó → lỗi trùng | "Số lô đã tồn tại" | (giữ 2/4) | Số lô bị trùng sẽ bị từ chối. | gõ ×5 |
| 3a | Con trỏ tới một lô đã bán, cột thao tác hiện "Đã xuất đơn" (không có nút Sửa) | "Lô đã xuất thì không sửa" | (giữ 2/4) | Lô đã xuất cho đơn hàng thì khóa sửa, để lịch sử xuất kho không bị đổi. | ×1 |
| 4 | Lọc trạng thái "Cận date", bấm "Tạo giảm 10%" ở một lô chờ duyệt | "Gợi ý giảm 10%", toast "Đã áp dụng" | 3/4 Giảm giá cận date — Xả hàng minh bạch | Lô sắp hết hạn được gợi ý mức giảm giá. Quản trị viên chỉ cần duyệt, khách sẽ thấy nhãn cận date kèm hạn sử dụng. | ×1 |
| 5 | Lọc "Ngừng bán online" → dòng lô bị khóa và lý do | "HSD quá ngắn – không bán online" | 4/4 Tự khóa lô — Không bán hàng sắp hết hạn | Lô còn quá ít hạn để khách kịp dùng sẽ tự động ngừng bán online, và khi bán, hệ thống luôn xuất lô có hạn gần nhất trước. | ×1 |
| 6 | (chèn) Sơ đồ FEFO dạng hình động 4 giây: 3 lô xếp theo HSD, mũi tên lấy lô gần hết hạn trước | — | (giữ 4/4) | (không đọc thêm, nhạc nền) | — |

**Chuyển sang phần sau:** mờ qua trắng.

## Cần xác nhận khi quay
- Lô "LDEMO01" cần xóa sau khi quay (đặt lại dữ liệu sau phần quản trị).
- Chọn lô cận date chưa duyệt từ danh sách thật; mức gợi ý (10/20/30%) đọc theo nút hiển thị.
- Sơ đồ FEFO dùng lại sơ đồ đã có trong báo cáo (đã tô màu), thêm hiệu ứng hiện lần lượt.
