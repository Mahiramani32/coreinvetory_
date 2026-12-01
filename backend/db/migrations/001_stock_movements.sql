-- Migration 001: stock ledger (append-only history of every stock change)
-- Run once on an EXISTING database:  mysql -u root -p coreninventory < backend/db/migrations/001_stock_movements.sql
-- (Fresh installs already get this table from backend/db/schema.sql)

CREATE TABLE IF NOT EXISTS stock_movements (
  id INT AUTO_INCREMENT PRIMARY KEY,
  product_id INT NOT NULL,
  movement_type ENUM('OPENING','PURCHASE','SALE','ADJUSTMENT') NOT NULL,
  quantity_change INT NOT NULL,
  quantity_before INT NOT NULL,
  quantity_after INT NOT NULL,
  reason VARCHAR(255) NULL,
  reference_id INT NULL,
  user_id INT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_product_time (product_id, created_at),
  INDEX idx_type_time (movement_type, created_at),
  FOREIGN KEY (product_id) REFERENCES products(id),
  FOREIGN KEY (user_id) REFERENCES users(id)
);

-- Give every existing product an opening balance so the ledger adds up to current stock.
-- Safe to re-run: only products with no ledger rows yet are touched.
INSERT INTO stock_movements
  (product_id, movement_type, quantity_change, quantity_before, quantity_after, reason)
SELECT p.id, 'OPENING', p.quantity, 0, p.quantity, 'Opening balance (migrated)'
FROM products p
WHERE p.quantity > 0
  AND NOT EXISTS (SELECT 1 FROM stock_movements m WHERE m.product_id = p.id);
