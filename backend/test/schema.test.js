import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { connect, resetTestDb, skip, startTestApp } from './helpers/db.js';

const columns = async (database) => {
  const conn = await connect();
  const [rows] = await conn.query(
    `SELECT TABLE_NAME t, COLUMN_NAME c, COLUMN_TYPE ty, IS_NULLABLE n FROM information_schema.columns
     WHERE table_schema=? ORDER BY t, c`, [database]);
  await conn.end();
  return rows.map((r) => `${r.t}.${r.c} ${r.ty} ${r.n}`);
};

test('cấu trúc mới có đủ cột bán tại quầy và API chạy được', { skip }, async () => {
  await resetTestDb();
  const list = (await columns('milk_store_test')).join('\n');
  for (const name of ['orders.channel', 'orders.client_uuid', 'orders.staff_id', 'orders.sold_at', 'orders.needs_review',
    'products.sell_online', 'products.track_expiry', 'product_units.barcode', 'stock_issues.missing_quantity',
    'order_details.unit_factor', 'product_batches.store_id', 'stores.name', 'customers.phone', 'orders.customer_id',
    'pos_returns.refund_amount', 'pos_return_items.restock', 'order_detail_batches.returned', 'cash_entries.voided_at', 'day_closings.counted_cash',
    'products.diaper_size', 'products.fit_min_kg', 'products.fit_max_kg', 'products.variant_group', 'products.variant_label']) {
    assert.ok(list.includes(`${name} `), name);
  }
  assert.match(list, /users\.role enum\('user','staff','admin'\)/);
  const app = await startTestApp();
  assert.equal((await app.call('GET', '/')).success, true);
  await app.close();
});

test('file nâng cấp đưa database cũ về đúng cấu trúc mới', { skip }, async () => {
  const oldSql = execFileSync('git', ['show', 'd5c3172:database/milk_store.sql'], { encoding: 'utf8' });
  await resetTestDb();
  await resetTestDb(oldSql, 'milk_store_upgrade_test');
  const conn = await connect({ database: 'milk_store_upgrade_test' });
  try {
    for (const file of ['2026-12-05-pos.sql', '2026-12-05-pos-quay.sql', '2026-12-05-pos-offline.sql', '2026-12-05-diapers.sql']) {
      await conn.query(readFileSync(new URL(`../../database/migrations/${file}`, import.meta.url), 'utf8'));
    }
  } finally {
    await conn.end();
  }
  assert.deepEqual(await columns('milk_store_upgrade_test'), await columns('milk_store_test'));
});
