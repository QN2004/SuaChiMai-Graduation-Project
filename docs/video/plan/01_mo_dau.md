# Mở đầu (≈ 20 giây)

Mục tiêu: trong 20 giây người xem biết đây là gì, dành cho ai, và sẽ xem những gì — theo phong cách video giới thiệu ứng dụng thương mại.

## Bố cục và chuyển động theo từng mốc

| Giây | Hình ảnh | Chuyển động / hiệu ứng | Âm thanh |
|---|---|---|---|
| 0,0–1,2 | Nền trắng; một giọt sữa hồng rơi từ trên xuống giữa màn hình, chạm "mặt sữa" tạo vòng sóng lan ra | Giọt rơi có gia tốc, vòng sóng lan 3 lớp rồi tan thành nền gradient hồng – kem – xanh ngọc nhạt | Nhạc nền vào (mờ vào 1,5 giây); âm "tách" nhỏ khi giọt chạm. Lời 1 bắt đầu 0,9 giây |
| 1,2–3,0 | Biểu tượng logo (chai sữa cách điệu trong giọt) hiện ở giữa; chữ **Sữa Chi Mai** viết hiện dần từng chữ, bên dưới là "Đại Nghĩa · Đại Lộc · Quảng Nam" | Logo phóng 0,8 → 1,0 có nảy nhẹ; chữ chạy ánh sáng quét ngang một lần | — |
| 3,0–5,5 | Logo thu nhỏ lên góc trái trên; tiêu đề lớn: **"Mua sữa đúng cho bé — không cần đoán"** (hai dòng, dòng hai màu hồng đậm). Dòng bên dưới hiển thị tên đề tài **Xây dựng hệ thống thông tin quản lý bỉm sữa Chi Mai tích hợp AI tư vấn sản phẩm**. | Tiêu đề trượt lên từng dòng cách nhau 0,25 giây; nền có 3 vòng tròn mờ trôi chậm (hiệu ứng thị sai) | — |
| 5,5–9,0 | Khung trình duyệt giả lập (bo góc, đổ bóng) chứa ảnh động trang chủ thật; hai thẻ nổi hai bên: bên trái "Tư vấn theo hồ sơ bé", bên phải "Trợ lý AI Mai" | Khung trình duyệt trượt vào từ dưới, nghiêng 6° rồi thẳng lại; hai thẻ nảy ra lần lượt (cách nhau 0,25 giây) rồi trôi nhẹ lên xuống | Lời 2 bắt đầu 6,7 |
| 9,0–14,0 | Bốn "tuyến" đối tượng xếp thành đường đi ngang (như lộ trình): **Khách vãng lai → Khách hàng → Quản trị viên → Trợ lý AI**; mỗi tuyến có biểu tượng + 2–3 chức năng chính | Đường kẻ hồng vẽ từ trái sang phải, đến mỗi nút thì biểu tượng nảy lên và các dòng chức năng hiện lần lượt; nút hiện tại sáng, các nút khác mờ | Lời 3 bắt đầu 9,2 (đọc nối theo từng nút) |
| 14,0–18,0 | Thanh tiến độ "Phần 1 → Phần 11" chạy ngang đáy; chữ "Bắt đầu thôi" ở giữa | Các nút phần lấp lánh lần lượt, sau đó mọi thứ thu về tâm | Lời 4 bắt đầu 14,3 |
| 18,0–20,0 | Màn hình trắng sáng dần rồi phóng vào thẻ "PHẦN 1 · Khách vãng lai" | Chuyển cảnh phóng vào (zoomin) 0,8 giây | Nhạc nền tiếp tục |

## Lời thoại (giọng chuẩn, tốc độ nhanh hơn bản cũ)

| # | Bắt đầu | Lời đọc |
|---|---|---|
| 1 | 0,9 | Em xin giới thiệu đồ án “Xây dựng hệ thống thông tin quản lý bỉm sữa Chi Mai tích hợp AI tư vấn sản phẩm”. |
| 2 | 6,7 | Khách hàng được tư vấn theo hồ sơ của bé, và có thêm trợ lý AI tên là Mai trả lời ngay trên website. |
| 3 | 9,2 | Video này đi qua bốn nhóm chức năng: khách vãng lai, khách hàng đã đăng nhập, quản trị viên, và trợ lý AI. |
| 4 | 14,3 | Bắt đầu thôi. |

## Ghi chú thực hiện
- Tất cả hình trong mở đầu dựng bằng HTML/CSS rồi quay lại (không dùng ảnh nền sẵn): giọt sữa và vòng sóng bằng SVG + animation, logo vẽ bằng SVG từ chai sữa trong giọt.
- Ảnh trang chủ trong khung trình duyệt là ảnh thật chụp lúc quay.
- Mốc chữ và hiệu ứng khớp nhạc: mỗi chuyển cảnh nằm trên nhịp của nhạc nền (120 nhịp/phút → mỗi nhịp 0,5 giây), nên cắt cảnh ở các mốc 1,5 / 3,0 / 5,5 / 9,0 / 14,0 giây.
- Màu: hồng `#e11d48`, hồng đậm `#be185d`, mận `#9d174d`, xanh ngọc `#0f766e` (cho tuyến quản trị), nền kem `#fff6f8`.
