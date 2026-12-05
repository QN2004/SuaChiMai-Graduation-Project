-- Nghiệp vụ quầy: khách theo số điện thoại, đổi trả, thu chi, chốt quỹ.
-- Chạy một lần, sau 2026-12-05-pos.sql (sao lưu trước):
--   docker exec -i suachimai-mysql mysql -uroot -proot --default-character-set=utf8mb4 milk_store < database/migrations/2026-12-05-pos-quay.sql
CREATE TABLE customers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  phone VARCHAR(20) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  note VARCHAR(255) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE orders
  ADD customer_id INT NULL,
  ADD CONSTRAINT fk_orders_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL;

-- Số đơn vị nhỏ nhất của lần xuất lô này đã được khách trả lại.
ALTER TABLE order_detail_batches ADD returned INT NOT NULL DEFAULT 0;

CREATE TABLE pos_returns (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  client_uuid CHAR(36) NOT NULL UNIQUE,
  staff_id INT NULL,
  refund_amount DECIMAL(12,2) NOT NULL,
  refund_method ENUM('CASH','QR_TRANSFER') NOT NULL,
  reason VARCHAR(255) NULL,
  created_at DATETIME NOT NULL,
  CONSTRAINT fk_returns_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_returns_staff FOREIGN KEY (staff_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE pos_return_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  return_id INT NOT NULL,
  order_detail_id INT NOT NULL,
  quantity INT NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  restock TINYINT NOT NULL DEFAULT 1,
  CONSTRAINT fk_return_items_return FOREIGN KEY (return_id) REFERENCES pos_returns(id) ON DELETE CASCADE,
  CONSTRAINT fk_return_items_detail FOREIGN KEY (order_detail_id) REFERENCES order_details(id) ON DELETE CASCADE
);

-- Phiếu thu, chi ngoài bán hàng. Phiếu nhập sai thì quản trị hủy, không xóa.
CREATE TABLE cash_entries (
  id INT AUTO_INCREMENT PRIMARY KEY,
  type ENUM('IN','OUT') NOT NULL,
  method ENUM('CASH','QR_TRANSFER') NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  category VARCHAR(60) NOT NULL,
  note VARCHAR(255) NULL,
  staff_id INT NULL,
  created_at DATETIME NOT NULL,
  voided_at DATETIME NULL,
  voided_by INT NULL,
  CONSTRAINT fk_cash_staff FOREIGN KEY (staff_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE day_closings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  business_date DATE NOT NULL,
  opening_cash DECIMAL(12,2) NOT NULL,
  expected_cash DECIMAL(12,2) NOT NULL,
  counted_cash DECIMAL(12,2) NOT NULL,
  note VARCHAR(255) NULL,
  staff_id INT NULL,
  created_at DATETIME NOT NULL,
  CONSTRAINT fk_closings_staff FOREIGN KEY (staff_id) REFERENCES users(id) ON DELETE SET NULL
);
