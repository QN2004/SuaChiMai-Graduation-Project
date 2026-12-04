// Test tích hợp chỉ chạy trên database riêng milk_store_test (cần TEST_DB=1 và MySQL đang chạy).
import { readFileSync } from 'node:fs';
import mysql from 'mysql2/promise';

export const skip = process.env.TEST_DB ? false : 'đặt TEST_DB=1 để chạy test tích hợp';

const DB = 'milk_store_test';
Object.assign(process.env, {
  DB_HOST: process.env.TEST_DB_HOST || '127.0.0.1',
  DB_PORT: process.env.TEST_DB_PORT || '3306',
  DB_USER: 'root',
  DB_PASSWORD: process.env.TEST_DB_PASSWORD || 'root',
  DB_NAME: DB,
  JWT_SECRET: 'test_secret'
});

export const schemaSql = () => readFileSync(new URL('../../../database/milk_store.sql', import.meta.url), 'utf8');

export const connect = (options = {}) => mysql.createConnection({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  multipleStatements: true,
  dateStrings: ['DATE'],
  ...options
});

// Dựng lại database test từ file SQL cho trước (mặc định là cấu trúc hiện tại).
export const resetTestDb = async (sql = schemaSql(), database = DB) => {
  if (!database.endsWith('_test')) throw new Error('Chỉ được dựng lại database test');
  const conn = await connect();
  try {
    await conn.query(`DROP DATABASE IF EXISTS ${database}`);
    await conn.query(sql.replace(/\bmilk_store\b/g, database));
  } finally {
    await conn.end();
  }
};

export const startTestApp = async () => {
  const { default: app } = await import('../../src/app.js');
  const { pool, query } = await import('../../src/config/db.js');
  const { default: jwt } = await import('jsonwebtoken');
  const ids = {};
  for (const role of ['admin', 'staff', 'user']) {
    const result = await query('INSERT INTO users(full_name,email,password,role) VALUES(?,?,?,?)', [role, `${role}@test.local`, 'x', role]);
    ids[role] = result.insertId;
  }
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  const tokenFor = (role) => jwt.sign({ id: ids[role], role }, process.env.JWT_SECRET);
  // call('GET', '/api/...', { as: 'staff', body })
  const call = async (method, path, { as, body } = {}) => {
    const response = await fetch(url + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(as ? { Authorization: `Bearer ${tokenFor(as)}` } : {}) },
      body: body ? JSON.stringify(body) : undefined
    });
    const payload = await response.json();
    return { status: response.status, ...payload };
  };
  const close = async () => {
    server.closeAllConnections();
    server.close();
    await pool.end();
  };
  return { url, ids, call, query, tokenFor, close };
};

// Một sản phẩm kèm các lô [{lot, days, qty}] (days = số ngày còn lại; null = không theo dõi hạn).
export const addProduct = async (query, { name, price = 10000, usageDays = 14, sellOnline = 1, lots = [] }) => {
  const product = await query(
    'INSERT INTO products(name,slug,price,usage_days,sell_online,track_expiry) VALUES(?,?,?,?,?,?)',
    [name, `sp-${Math.random().toString(36).slice(2)}`, price, usageDays, sellOnline, lots.some((l) => l.days === null) ? 0 : 1]
  );
  for (const lot of lots) {
    await query(
      `INSERT INTO product_batches(product_id,lot_number,manufactured_date,expiry_date,quantity,remaining)
       VALUES(?,?,IF(? IS NULL,NULL,CURDATE() - INTERVAL 100 DAY),CURDATE() + INTERVAL ? DAY,?,?)`,
      [product.insertId, lot.lot, lot.days, lot.days, lot.qty, lot.qty]
    );
  }
  const { syncProductStock } = await import('../../src/services/stock.service.js');
  const { pool } = await import('../../src/config/db.js');
  await syncProductStock(pool, [product.insertId]);
  return product.insertId;
};
