# Kế hoạch video demo Sữa Chi Mai — Tổng quan

Video giới thiệu website như một sản phẩm thương mại: quay màn hình thật, tua nhanh các thao tác nhập/bấm, lời đọc khớp từng thao tác, ghi chú hiện đúng lúc, chuyển cảnh mượt giữa các phân đoạn.

## Danh sách phân đoạn

| # | File | Phân đoạn | Vai trò | Dài (ước tính) |
|---|---|---|---|---|
| 0 | [01_mo_dau.md](01_mo_dau.md) | Mở đầu | — | 0:20 |
| 1 | [02_cua_hang.md](02_cua_hang.md) | Cửa hàng | Khách | 1:15 |
| 2 | [03_tai_khoan.md](03_tai_khoan.md) | Tài khoản | Khách | 0:50 |
| 3 | [04_ho_so_be.md](04_ho_so_be.md) | Hồ sơ của bé | Khách hàng | 0:50 |
| 4 | [05_dat_hang.md](05_dat_hang.md) | Giỏ hàng và đặt hàng | Khách hàng | 0:50 |
| 5 | [06_sau_mua.md](06_sau_mua.md) | Đơn hàng, nhắc mua lại, đánh giá | Khách hàng | 0:45 |
| 6 | [07_tro_ly_mai.md](07_tro_ly_mai.md) | Trợ lý AI Mai | Khách / Khách hàng | 1:10 |
| 7 | [08_quan_tri_tong_quan.md](08_quan_tri_tong_quan.md) | Tổng quan quản trị và sản phẩm | Quản trị viên | 1:05 |
| 8 | [09_lo_hang.md](09_lo_hang.md) | Lô hàng và hạn sử dụng | Quản trị viên | 0:55 |
| 9 | [10_xu_ly_don.md](10_xu_ly_don.md) | Xử lý đơn hàng | Quản trị viên | 0:40 |
| 10 | [11_khach_danh_gia_lien_he.md](11_khach_danh_gia_lien_he.md) | Khách hàng, đánh giá, liên hệ | Quản trị viên | 0:40 |
| 11 | [13_dien_thoai.md](13_dien_thoai.md) | Giao diện điện thoại | Khách | 0:15 |
| 12 | [12_ket_thuc.md](12_ket_thuc.md) | Kết thúc | — | 0:12 |
| | | **Tổng** | | **≈ 9:00** |

Có thể xuất thêm bản rút gọn (≈ 5:00) gồm: Mở đầu, 1, 3, 4, 6, 7, 8, 9, Kết thúc. Phần điện thoại chỉ giữ ở bản đầy đủ.

## Phong cách hình ảnh (áp dụng cho mọi phân đoạn)

| Thành phần | Quy cách |
|---|---|
| Khung hình | 1920×1080, 30 khung/giây, giao diện máy tính; không zoom vào/ra |
| Bảng màu | Hồng chủ đạo `#e11d48`, hồng đậm `#be185d`, mận `#9d174d`, chữ `#1f2a37`, nền trắng/hồng nhạt; phụ xanh ngọc `#0f766e` cho phần quản trị |
| Phông chữ | DejaVu Sans (đủ dấu tiếng Việt) |
| Con trỏ | Mũi tên hồng viền trắng, đổ bóng; di chuyển có tăng/giảm tốc, 0,25–0,65 giây mỗi quãng; vòng sáng hồng lan ra khi bấm |
| Ghi chú (callout) | Khung bo góc viền hồng 4px + quầng sáng, nhãn hình viên thuốc màu hồng chữ trắng; hiện ngay khi con trỏ bắt đầu đi tới phần tử (hiệu ứng nảy nhẹ 0,35 giây); tự đặt dưới phần tử nếu phía trên không đủ chỗ; tắt khi chuyển nhịp |
| Thẻ bước | Góc trái trên, ngay dưới thanh đầu trang (không che logo); thẻ trắng bo góc, viền hồng trái, ô số bước, 3 dòng: "TÊN PHÂN ĐOẠN · BƯỚC x/y", tên chức năng, mô tả ngắn; trượt vào từ trái + hiện dần 0,45 giây, mờ dần khi đổi bước |
| Thẻ mở đầu phân đoạn | 3 giây; nền gradient phóng chậm 5%; lớp "PHẦN n" hiện ở 0,15s, tiêu đề trượt lên ở 0,35s, mô tả ở 0,7s, gạch chân ở 0,95s |
| Chuyển cảnh | Thẻ mở đầu → quay màn hình: phóng vào (zoomin) 0,8 giây. Hết phân đoạn → phân đoạn sau: mờ qua trắng 0,5 giây. Trong phân đoạn, đổi trang được tua nhanh nên không cần hiệu ứng |
| Tua nhanh | Gõ chữ ×4, tải trang/chờ kết quả ×5–6, chờ AI trả lời ×8–10; các khoảnh khắc có kết quả và lời đọc giữ ×1 |
| Giọng đọc | Piper `vi_VN-vais1000-medium`, chậm 1.2; mỗi câu bắt đầu 0,15 giây sau thao tác; hình giữ đủ lâu theo độ dài câu (đứng hình nếu thiếu, tối đa ~0,3 giây) |
| Nhạc nền | Giai điệu rải hợp âm C–Am–F–G tự tổng hợp, −25 LUFS; tự hạ mạnh khi có giọng (nén tỉ lệ 10); mờ vào 1,5 giây đầu video, mờ ra 3 giây cuối |
| Chữ số trong lời đọc | Viết bằng chữ ("sáu mươi ba", "bốn trăm bảy mươi tư nghìn") để giọng đọc chuẩn |

## Chuẩn bị trước khi quay

1. Sao lưu CSDL hiện tại, đặt lại dữ liệu mẫu (`milk_store.sql` + `seed_data.sql`), khởi động lại backend. Các số liệu trong kịch bản lấy từ dữ liệu mẫu ngày 26/11/2026; hạn sử dụng và tháng tuổi tính theo ngày quay nên phải kiểm tra lại số liệu ngay trước khi tạo giọng đọc.
2. Mỗi phân đoạn quay độc lập. Phân đoạn có thay đổi dữ liệu (đặt hàng, hủy, nhập lô, khóa khách) được quay theo đúng thứ tự trong bảng; nếu quay lại một phân đoạn thì đặt lại dữ liệu trước.
3. Dify chỉ bật khi quay phân đoạn 6 (máy thiếu RAM); kiểm tra tín dụng OpenRouter trước khi quay.
4. Tắt thông báo lưu mật khẩu và dịch trang của trình duyệt (đã cấu hình trong script quay).

## Quy trình dựng mỗi phân đoạn

1. Viết lời thoại theo số liệu thật → tạo giọng đọc từng câu → đo độ dài.
2. Quay: mỗi câu là một "nhịp", script ghi mốc thời gian nhịp và vùng tua nhanh, giữ hình theo độ dài câu.
3. Dựng: tua nhanh → cắt theo nhịp (đứng hình nếu cần) → chồng thẻ bước → thẻ mở đầu + chuyển cảnh → ghép giọng đúng mốc → nhạc nền.
4. Ghép các phân đoạn + mở đầu + kết thúc thành video hoàn chỉnh.

## Đối chiếu với báo cáo chỉnh sửa (docs/reviews/BaoCaoReview_SuaChiMai.pdf)

| Nội dung trong báo cáo chỉnh sửa | Thể hiện trong video |
|---|---|
| Admin hủy / giao thất bại / hoàn hàng, trả về đúng lô; đơn Hoàn thành và Đã hủy không đổi được | Phần 9, nhịp 5–5a |
| Khách chỉ hủy đơn chờ xác nhận | Phần 5, nhịp 2 |
| Chỉ khóa/mở, không xóa cứng khách | Phần 10, nhịp 1–2 |
| AI chỉ trả mã, backend đối chiếu MySQL; tên/giá/tồn/HSD đọc từ CSDL | Phần 6, nhịp 2 |
| Tư vấn theo bé do backend lọc, không phụ thuộc tín dụng mô hình | Phần 6, nhịp 5 |
| Đặt hàng trong một giao dịch, thiếu hàng thì rollback; không vượt tồn | Phần 4, nhịp 3a và 7 (lời đọc; không dựng lỗi thiếu hàng giả trên giao diện) |
| Lưu tên, giá, lô tại thời điểm đặt | Phần 9, nhịp 6 |
| Doanh thu chỉ tính đơn Hoàn thành | Phần 9, nhịp 3 và 5a |
| Lô: phân loại bình thường / cận date (gợi ý 10–20–30%) / ngừng bán online / hết hạn; FEFO | Phần 8, nhịp 1–6 |
| Đơn tách dòng giá cận date và giá thường | Phần 4, nhịp 4 |
| Khách thấy HSD và mức giảm, không thấy số lô; nhãn "Ngừng bán online" khác "Hết hàng" | Phần 1, nhịp 4–7a; Phần 4, nhịp 2 và 7 |
| Admin mở "Chi tiết lô" để đối chiếu | Phần 9, nhịp 6 |
| Hồ sơ bé: nhiều hồ sơ, tháng tuổi, giai đoạn sữa, size bỉm, cơ địa | Phần 3, nhịp 1–4 |
| Hành trình 5 giai đoạn, xem trước tối đa 4 sản phẩm | Phần 3, nhịp 5–6 |
| Khớp đúng cả mốc tuổi bắt đầu và kết thúc (bé 9 tháng chỉ nhận 6–12 tháng) | Phần 3, nhịp 6 |
| Cảnh báo sai tuổi / đạm bò / lactose; chỉ nhắc, không chặn | Phần 4, nhịp 1 (tuổi + đạm bò); lactose chỉ nêu trong danh sách cơ địa ở Phần 3 |
| Không có sản phẩm phù hợp thì để trống, khuyên hỏi bác sĩ | Phần 3, nhịp 2a; Phần 6, nhịp 5 |
| Nhắc mua lại (≤ 3 ngày), trang chủ và trang Hồ sơ bé, nút Đặt lại | Phần 5, nhịp 3 (trang chủ) và 3a (trang Hồ sơ bé) |
| Cảnh báo an toàn ngay trên giỏ hàng và bước thanh toán | Phần 4, nhịp 4 và 5 |
| Đăng xuất xóa JWT trên trình duyệt | Phần 2, nhịp 6 |
| Sai mật khẩu: một thông báo chung | Phần 2, nhịp 3a |
| Sửa và xóa hồ sơ bé; danh sách cơ địa gồm lactose | Phần 3, nhịp 3 và 7 |
| Thêm, sửa, ẩn, xóa sản phẩm | Phần 7, nhịp 4–5 |
| Thêm, sửa, xóa danh mục và thương hiệu | Phần 7, nhịp 6 |
| Sửa lô chưa xuất; lô đã xuất đơn thì không sửa | Phần 8, nhịp 2a và 3a |
| Tiến trình đơn trên trang chi tiết | Phần 5, nhịp 2 |
| Liên hệ: Mới → Đã đọc → Đã phản hồi | Phần 10, nhịp 4 |
| Dùng được trên điện thoại | Phần 11 |

## Đối chiếu user story (báo cáo nội dung, Phụ lục A)

17/18 user story đã có cảnh quay. US13 không quay vì báo cáo ghi chưa triển khai.

| US | Nội dung trong báo cáo | Trong video |
|---|---|---|
| US01 | Đăng ký; mật khẩu tối thiểu 6 ký tự | Phần 2, nhịp 1–3 |
| US02 | Đăng nhập, đăng xuất; khách vào cửa hàng, quản trị vào khu quản trị; tài khoản khóa không vào được | Phần 2, nhịp 3a–4 và 6; Phần 7, nhịp 1–2; Phần 10, nhịp 1–2 |
| US03 | Xem và sửa hồ sơ, địa chỉ nhận hàng | Phần 2, nhịp 5 |
| US04 | Trang chủ (nổi bật, mới, bán chạy); lọc danh mục, thương hiệu, giá; sắp xếp; phân trang 12; tìm kiếm | Phần 1, nhịp 1 và 3–6 |
| US05 | Chi tiết: giá, độ tuổi, thành phần, đánh giá, sản phẩm liên quan, HSD, nhãn cận date, Ngừng bán online | Phần 1, nhịp 7–9 |
| US06 | Thêm, sửa, xóa giỏ; không vượt tồn; giỏ lưu trên trình duyệt; thanh toán thì phải đăng nhập | Phần 1, nhịp 10–12 |
| US07 | Đặt hàng COD hoặc ZaloPay (quét QR ở cổng sandbox, tự xác nhận, quá hạn tự hủy); trừ tồn trong một giao dịch; tách dòng giá cận date; lưu giá lúc đặt | Phần 4, nhịp 3–7; Phần 9, nhịp 6 |
| US08 | Lọc đơn, xem tiến trình, hủy đơn chờ xác nhận, trả hàng về đúng lô | Phần 5, nhịp 1–2 |
| US09 | Đánh giá 1–5 sao sau khi nhận hàng; hiện trên trang sản phẩm | Phần 5, nhịp 4–5 |
| US10 | Gửi liên hệ không cần tài khoản; hỏi Mai (so sánh, ảnh, chính sách, tra đơn, ngoài phạm vi) | Phần 1, nhịp 13; Phần 6; Phần 10, nhịp 4 |
| US11 | Thêm, sửa, ẩn, xóa sản phẩm; tải ảnh | Phần 7, nhịp 4–5 |
| US12 | Thêm, sửa, xóa danh mục và thương hiệu | Phần 7, nhịp 6 |
| US13 | Quản lý banner và tin tức | Không quay — báo cáo: chưa triển khai |
| US14 | Lọc đơn, chuyển đúng bước, thanh toán, hủy / giao thất bại / hoàn hàng, khóa đơn hoàn thành và đã hủy | Phần 9 |
| US15 | Khóa và mở tài khoản, không xóa khách | Phần 10, nhịp 1–2 |
| US16 | Doanh thu, doanh thu theo tháng, đơn chờ, hàng sắp hết, cảnh báo HSD | Phần 7, nhịp 2–3. Khối "Bán chạy" cho khách ở Phần 1, nhịp 1. API hàng bán chạy của quản trị không có màn hình riêng |
| US17 | Nhập lô, từ chối số lô trùng, phân loại, duyệt giảm cận date, tự khóa, FEFO, sửa lô chưa xuất | Phần 8; giá khách thấy ở Phần 1 và Phần 4 |
| US18 | Nhiều hồ sơ, sửa/xóa, công thức, size bỉm, cơ địa, hành trình 5 giai đoạn, gợi ý đúng mốc tuổi, cảnh báo giỏ, nhắc mua lại | Phần 3; Phần 4, nhịp 1 và 4–5; Phần 5, nhịp 3–3a; Phần 6, nhịp 5 |

Không dựng thành cảnh riêng: số liệu kiểm thử (25 đơn vị + 51 API), Swagger, quy tắc định dạng báo cáo, hai khách đặt cùng lúc bị thiếu hàng (chỉ nói trong lời đọc Phần 4), đặt % giảm về 0, và đủ sáu kho tri thức của Mai (chỉ quay một câu về phí giao hàng; cách pha, dị ứng, đổi trả, giờ mở cửa đi cùng cơ chế). Giao diện quản trị chỉ ẩn/hiện đánh giá, không có nút xóa.
