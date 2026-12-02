CREATE DATABASE IF NOT EXISTS milk_store CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE milk_store;

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS contacts;
DROP TABLE IF EXISTS reviews;
DROP TABLE IF EXISTS payments;
DROP TABLE IF EXISTS order_detail_batches;
DROP TABLE IF EXISTS order_details;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS product_batches;
DROP TABLE IF EXISTS products;
DROP TABLE IF EXISTS brands;
DROP TABLE IF EXISTS categories;
DROP TABLE IF EXISTS baby_profiles;
DROP TABLE IF EXISTS users;
SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(100) NOT NULL,
  email VARCHAR(100) UNIQUE NOT NULL,
  phone VARCHAR(20),
  password VARCHAR(255) NOT NULL,
  role ENUM('user','admin') DEFAULT 'user',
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
  audience ENUM('CHILD','MOTHER','ADULT') NOT NULL DEFAULT 'CHILD',
  stage_min_months INT NULL,
  stage_max_months INT NULL,
  cmpa_safe TINYINT NOT NULL DEFAULT 0,
  lactose_free TINYINT NOT NULL DEFAULT 0,
  net_weight_g INT NULL,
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
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_products_category FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL,
  CONSTRAINT fk_products_brand FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE SET NULL
);

-- Lô hàng: products.stock = tổng remaining của các lô còn bán được (backend đồng bộ lại).
CREATE TABLE product_batches (
  id INT AUTO_INCREMENT PRIMARY KEY,
  product_id INT NOT NULL,
  lot_number VARCHAR(50) NOT NULL,
  manufactured_date DATE NOT NULL,
  expiry_date DATE NOT NULL,
  quantity INT NOT NULL,
  remaining INT NOT NULL,
  discount_percent TINYINT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_product_lot (product_id, lot_number),
  KEY idx_batches_fefo (product_id, expiry_date),
  CONSTRAINT chk_batch_dates CHECK (manufactured_date < expiry_date),
  CONSTRAINT chk_batch_remaining CHECK (remaining >= 0 AND remaining <= quantity),
  CONSTRAINT chk_batch_discount CHECK (discount_percent IS NULL OR discount_percent BETWEEN 1 AND 90),
  CONSTRAINT fk_batches_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

CREATE TABLE orders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_number VARCHAR(50),
  user_id INT,
  customer_name VARCHAR(100) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  address TEXT NOT NULL,
  note TEXT,
  total_amount DECIMAL(12,2) NOT NULL,
  payment_method ENUM('COD','BANK_TRANSFER','ONLINE') DEFAULT 'COD',
  payment_status ENUM('UNPAID','PAID') DEFAULT 'UNPAID',
  order_status ENUM('PENDING','CONFIRMED','SHIPPING','COMPLETED','CANCELLED') DEFAULT 'PENDING',
  -- Lý do khi đơn ở trạng thái Đã hủy: khách hủy, cửa hàng hủy, giao thất bại, hoàn hàng.
  cancel_reason ENUM('CUSTOMER','STORE','DELIVERY_FAILED','RETURNED','PAYMENT_TIMEOUT') NULL,
  completed_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_orders_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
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
