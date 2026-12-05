-- Đơn bán lúc mất mạng được người khác gửi bù: giữ người bán ban đầu, ghi thêm người gửi.
-- Chạy một lần, sau 2026-12-05-pos-quay.sql:
--   docker exec -i suachimai-mysql mysql -uroot -proot --default-character-set=utf8mb4 milk_store < database/migrations/2026-12-05-pos-offline.sql
ALTER TABLE orders ADD synced_by INT NULL;
