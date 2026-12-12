-- Unified Bansify Plus membership across all Bansify apps.
-- Pricing: 1 Month ₹29, 3 Months ₹79, 12 Months ₹249 (integer paise).

ALTER TABLE prices ADD COLUMN interval_count INTEGER NOT NULL DEFAULT 1;

UPDATE products
   SET description = 'One unified plan for all Bansify apps — verified badge, +100 GB Drive storage and Plus perks.',
       active = 1
 WHERE code = 'bansify_plus';

UPDATE products
   SET active = 0
 WHERE code IN ('verified_badge', 'drive_storage_100');

UPDATE prices
   SET active = 0
 WHERE id IN ('price_plus_m', 'price_blue_m', 'price_drive_m');

INSERT OR IGNORE INTO prices (id, product_id, currency, amount_paise, interval, interval_count, active, created_at) VALUES
  ('price_plus_1m',  'prod_plus', 'INR',  2900, 'month', 1, 1, 0),
  ('price_plus_3m',  'prod_plus', 'INR',  7900, 'month', 3, 1, 0),
  ('price_plus_12m', 'prod_plus', 'INR', 24900, 'year',  1, 1, 0);
