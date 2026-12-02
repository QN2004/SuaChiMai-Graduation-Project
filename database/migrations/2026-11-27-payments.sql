-- Thanh toán online qua cổng (ZaloPay). Chạy một lần trên database đã có sẵn:
--   docker exec -i suachimai-mysql mysql -uroot -proot milk_store < database/migrations/2026-11-27-payments.sql
ALTER TABLE orders MODIFY payment_method ENUM('COD','BANK_TRANSFER','ONLINE') DEFAULT 'COD';
ALTER TABLE orders MODIFY cancel_reason ENUM('CUSTOMER','STORE','DELIVERY_FAILED','RETURNED','PAYMENT_TIMEOUT') NULL;

CREATE TABLE IF NOT EXISTS payments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  provider VARCHAR(30) NOT NULL,
  txn_ref VARCHAR(64) NULL,
  provider_ref VARCHAR(255) NULL,
  provider_txn_id VARCHAR(64) NULL,
  amount DECIMAL(12,2) NOT NULL,
  status ENUM('PENDING','PAID','FAILED','EXPIRED') NOT NULL DEFAULT 'PENDING',
  pay_url TEXT NULL,
  paid_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_payments_txn (provider, txn_ref),
  KEY idx_payments_order (order_id),
  CONSTRAINT fk_payments_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
);
