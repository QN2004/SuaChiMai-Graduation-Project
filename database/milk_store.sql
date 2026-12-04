CREATE DATABASE IF NOT EXISTS milk_store CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE milk_store;

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS day_closings;
DROP TABLE IF EXISTS cash_entries;
DROP TABLE IF EXISTS pos_return_items;
DROP TABLE IF EXISTS pos_returns;
DROP TABLE IF EXISTS stock_issues;
DROP TABLE IF EXISTS contacts;
DROP TABLE IF EXISTS reviews;
DROP TABLE IF EXISTS payments;
DROP TABLE IF EXISTS order_detail_batches;
DROP TABLE IF EXISTS order_details;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS product_batches;
DROP TABLE IF EXISTS product_units;
DROP TABLE IF EXISTS products;
DROP TABLE IF EXISTS brands;
DROP TABLE IF EXISTS categories;
DROP TABLE IF EXISTS baby_profiles;
DROP TABLE IF EXISTS customers;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS stores;
SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(100) NOT NULL,
  email VARCHAR(100) UNIQUE NOT NULL,
  phone VARCHAR(20),
  password VARCHAR(255) NOT NULL,
  role ENUM('user','staff','admin') DEFAULT 'user',
  status TINYINT DEFAULT 1,
  address TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Hồ sơ bé: mỗi khách có thể tạo nhiều bé, một bé đang chọn (is_default) dùng cho tư vấn và cảnh báo.
CREATE TABLE baby_profiles (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  name VARCHAR(60) NOT NULL,
  birth_date DATE NOT NULL,
  weight_kg DECIMAL(4,1) NULL,
  conditions VARCHAR(200) NOT NULL DEFAULT '',
  is_default TINYINT NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_baby_weight CHECK (weight_kg IS NULL OR weight_kg BETWEEN 0.5 AND 60),
  CONSTRAINT fk_babies_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Cửa hàng bán trực tiếp; hiện chỉ có một.
CREATE TABLE stores (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL
);
INSERT INTO stores(id, name) VALUES (1, 'Cửa hàng 1');

CREATE TABLE categories (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  slug VARCHAR(150) UNIQUE,
  description TEXT,
  image VARCHAR(255),
  status TINYINT DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE brands (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  slug VARCHAR(150) UNIQUE,
  description TEXT,
  logo VARCHAR(255),
  status TINYINT DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE products (
  id INT AUTO_INCREMENT PRIMARY KEY,
  category_id INT,
  brand_id INT,
  name VARCHAR(200) NOT NULL,
  slug VARCHAR(220) UNIQUE,
  image VARCHAR(255),
  price DECIMAL(12,2) NOT NULL,
  sale_price DECIMAL(12,2) NULL,
  stock INT DEFAULT 0,
  usage_days INT NOT NULL DEFAULT 30,
  -- Thông tin cho tư vấn theo hồ sơ bé: giai đoạn tuổi (tháng), đối tượng, an toàn dị ứng.
  audience ENUM('CHILD','MOTHER','ADULT','OTHER') NOT NULL DEFAULT 'CHILD',
  stage_min_months INT NULL,
  stage_max_months INT NULL,
  cmpa_safe TINYINT NOT NULL DEFAULT 0,
  lactose_free TINYINT NOT NULL DEFAULT 0,
  net_weight_g INT NULL,
  -- Bỉm, tã: size và dải cân nặng khuyến nghị trên bao bì, dùng để gợi ý theo hồ sơ bé.
  diaper_size VARCHAR(4) NULL,
  fit_min_kg DECIMAL(4,1) NULL,
  fit_max_kg DECIMAL(4,1) NULL,
  -- Một dòng sản phẩm nhiều size/cỡ: mỗi cỡ là một dòng riêng (giá, tồn, lô riêng), gộp theo variant_group.
  variant_group VARCHAR(120) NULL,
  variant_label VARCHAR(30) NULL,
  age_range VARCHAR(100),
  origin VARCHAR(100),
  weight VARCHAR(100),
  ingredients TEXT,
  benefits TEXT,
  usage_instructions TEXT,
  short_description TEXT,
  description TEXT,
  status TINYINT DEFAULT 1,
  is_featured TINYINT DEFAULT 0,
  sell_online TINYINT NOT NULL DEFAULT 1,
  track_expiry TINYINT NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_products_category FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL,
  CONSTRAINT fk_products_brand FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE SET NULL
);

-- Đơn vị bán tại quầy (hộp, lốc, thùng); factor = số đơn vị nhỏ nhất.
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

-- Lô hàng: products.stock = tổng remaining của các lô còn bán được (backend đồng bộ lại).
CREATE TABLE product_batches (
  id INT AUTO_INCREMENT PRIMARY KEY,
  product_id INT NOT NULL,
  lot_number VARCHAR(50) NOT NULL,
  manufactured_date DATE NULL,
  expiry_date DATE NULL,
  quantity INT NOT NULL,
  remaining INT NOT NULL,
  discount_percent TINYINT NULL,
  store_id INT NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_product_lot (product_id, lot_number),
  KEY idx_batches_fefo (product_id, expiry_date),
  CONSTRAINT chk_batch_dates CHECK (manufactured_date < expiry_date),
  CONSTRAINT chk_batch_remaining CHECK (remaining >= 0 AND remaining <= quantity),
  CONSTRAINT chk_batch_discount CHECK (discount_percent IS NULL OR discount_percent BETWEEN 1 AND 90),
  CONSTRAINT fk_batches_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

--   docker exec -i suachimai-mysql mysql -uroot -proot --default-character-set=utf8mb4 milk_store < database/migrations/2026-12-05-pos-quay.sql
CREATE TABLE customers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  phone VARCHAR(20) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  note VARCHAR(255) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE orders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_number VARCHAR(50),
  user_id INT,
  -- Đơn tại quầy không bắt buộc thông tin khách; đơn web vẫn bắt buộc ở API.
  customer_name VARCHAR(100) NULL,
  phone VARCHAR(20) NULL,
  address TEXT NULL,
  note TEXT,
  total_amount DECIMAL(12,2) NOT NULL,
  payment_method ENUM('COD','BANK_TRANSFER','ONLINE','CASH','QR_TRANSFER') DEFAULT 'COD',
  payment_status ENUM('UNPAID','PAID') DEFAULT 'UNPAID',
  order_status ENUM('PENDING','CONFIRMED','SHIPPING','COMPLETED','CANCELLED') DEFAULT 'PENDING',
  -- Lý do khi đơn ở trạng thái Đã hủy: khách hủy, cửa hàng hủy, giao thất bại, hoàn hàng.
  cancel_reason ENUM('CUSTOMER','STORE','DELIVERY_FAILED','RETURNED','PAYMENT_TIMEOUT') NULL,
  completed_at DATETIME NULL,
  channel ENUM('WEB','POS') NOT NULL DEFAULT 'WEB',
  store_id INT NOT NULL DEFAULT 1,
  client_uuid CHAR(36) NULL UNIQUE,
  receipt_code VARCHAR(40) NULL,
  staff_id INT NULL,
  sold_at DATETIME NULL,
  discount_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  needs_review TINYINT NOT NULL DEFAULT 0,
  customer_id INT NULL,
  synced_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_orders_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_orders_staff FOREIGN KEY (staff_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_orders_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL
);

-- Giao dịch thanh toán online qua cổng (ZaloPay...). Một đơn có thể có nhiều lần thử.
CREATE TABLE payments (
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

CREATE TABLE order_details (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT,
  product_id INT,
  product_name VARCHAR(200),
  price DECIMAL(12,2),
  quantity INT,
  total_price DECIMAL(12,2),
  unit_name VARCHAR(40) NULL,
  unit_factor INT NOT NULL DEFAULT 1,
  CONSTRAINT fk_order_details_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_order_details_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
);

-- Mỗi dòng đơn lấy bao nhiêu từ lô nào (FEFO); hủy đơn trả về đúng lô này.
CREATE TABLE order_detail_batches (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_detail_id INT NOT NULL,
  batch_id INT NULL,
  lot_number VARCHAR(50),
  expiry_date DATE,
  quantity INT NOT NULL,
  returned INT NOT NULL DEFAULT 0,
  CONSTRAINT fk_odb_detail FOREIGN KEY (order_detail_id) REFERENCES order_details(id) ON DELETE CASCADE,
  CONSTRAINT fk_odb_batch FOREIGN KEY (batch_id) REFERENCES product_batches(id) ON DELETE SET NULL
);

CREATE TABLE reviews (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT,
  product_id INT,
  rating INT,
  comment TEXT,
  status TINYINT DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_reviews_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_reviews_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

CREATE TABLE contacts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(100),
  email VARCHAR(100),
  phone VARCHAR(20),
  message TEXT,
  status ENUM('new','read','replied') DEFAULT 'new',
  reply_message TEXT NULL,
  replied_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Phần bán tại quầy vượt tồn trong hệ thống, chờ quản lý đối chiếu.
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
