-- Bán tại quầy. Chạy một lần trên database đã có sẵn (sao lưu trước):
--   docker exec suachimai-mysql mysqldump -uroot -proot milk_store > backup-truoc-pos.sql
--   docker exec -i suachimai-mysql mysql -uroot -proot --default-character-set=utf8mb4 milk_store < database/migrations/2026-12-05-pos.sql
ALTER TABLE users MODIFY role ENUM('user','staff','admin') DEFAULT 'user';

CREATE TABLE stores (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL
);
INSERT INTO stores(id, name) VALUES (1, 'Cửa hàng 1');

ALTER TABLE products
  MODIFY audience ENUM('CHILD','MOTHER','ADULT','OTHER') NOT NULL DEFAULT 'CHILD',
  ADD sell_online TINYINT NOT NULL DEFAULT 1,
  ADD track_expiry TINYINT NOT NULL DEFAULT 1;

CREATE TABLE product_units (
  id INT AUTO_INCREMENT PRIMARY KEY,
  product_id INT NOT NULL,
  name VARCHAR(40) NOT NULL,
  factor INT NOT NULL,
  barcode VARCHAR(64) NULL UNIQUE,
  price DECIMAL(12,2) NOT NULL,
  UNIQUE KEY uq_unit_name (product_id, name),
  CONSTRAINT chk_unit_factor CHECK (factor > 0),
  CONSTRAINT fk_units_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

ALTER TABLE product_batches
  MODIFY manufactured_date DATE NULL,
  MODIFY expiry_date DATE NULL,
  ADD store_id INT NOT NULL DEFAULT 1;

ALTER TABLE orders
  MODIFY customer_name VARCHAR(100) NULL,
  MODIFY phone VARCHAR(20) NULL,
  MODIFY address TEXT NULL,
  MODIFY payment_method ENUM('COD','BANK_TRANSFER','ONLINE','CASH','QR_TRANSFER') DEFAULT 'COD',
  ADD channel ENUM('WEB','POS') NOT NULL DEFAULT 'WEB',
  ADD store_id INT NOT NULL DEFAULT 1,
  ADD client_uuid CHAR(36) NULL UNIQUE,
  ADD receipt_code VARCHAR(40) NULL,
  ADD staff_id INT NULL,
  ADD sold_at DATETIME NULL,
  ADD discount_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD needs_review TINYINT NOT NULL DEFAULT 0,
  ADD CONSTRAINT fk_orders_staff FOREIGN KEY (staff_id) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE order_details
  ADD unit_name VARCHAR(40) NULL,
  ADD unit_factor INT NOT NULL DEFAULT 1;

CREATE TABLE stock_issues (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  product_id INT NULL,
  missing_quantity INT NOT NULL,
  note VARCHAR(255) NULL,
  resolved_by INT NULL,
  resolved_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_issues_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_issues_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
);
