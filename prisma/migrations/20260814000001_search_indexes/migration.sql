-- Indexes Prisma's schema language can't express.

-- Trigram matching, so "amul buter" still finds "Amul Butter".
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS products_search_trgm_idx
  ON products USING GIN ("searchText" gin_trgm_ops);

CREATE INDEX IF NOT EXISTS products_name_trgm_idx
  ON products USING GIN (name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS stores_name_trgm_idx
  ON stores USING GIN (name gin_trgm_ops);

-- Ranked full-text search over the denormalised blob.
CREATE INDEX IF NOT EXISTS products_fts_idx
  ON products USING GIN (to_tsvector('english', "searchText"));

-- Partial indexes: the vast majority of reads want live rows only, so keep
-- the deleted and inactive ones out of the index entirely.
CREATE INDEX IF NOT EXISTS stores_live_location_idx
  ON stores (lat, lng)
  WHERE status = 'ACTIVE' AND "deletedAt" IS NULL;

CREATE INDEX IF NOT EXISTS products_live_store_idx
  ON products ("storeId", "createdAt" DESC)
  WHERE "isActive" = true AND "deletedAt" IS NULL;

-- The retailer's order queue: open orders for one shop, newest first.
CREATE INDEX IF NOT EXISTS orders_store_open_idx
  ON orders ("storeId", "createdAt" DESC)
  WHERE status IN ('PENDING', 'CONFIRMED', 'PROCESSING', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY');

-- The notification bell only ever counts unread rows.
CREATE INDEX IF NOT EXISTS notifications_unread_idx
  ON notifications ("userId", "createdAt" DESC)
  WHERE "readAt" IS NULL;

-- Stock that needs a retailer's attention.
CREATE INDEX IF NOT EXISTS inventories_low_stock_idx
  ON inventories ("onHand")
  WHERE "onHand" <= "lowStockAt";

-- Integrity rules the application must never be the only thing enforcing.
ALTER TABLE inventories
  ADD CONSTRAINT inventories_onhand_non_negative CHECK ("onHand" >= 0),
  ADD CONSTRAINT inventories_reserved_non_negative CHECK (reserved >= 0),
  ADD CONSTRAINT inventories_reserved_within_onhand CHECK (reserved <= "onHand"),
  -- Exactly one of product or variant owns a stock row, never both or neither.
  ADD CONSTRAINT inventories_one_owner CHECK (
    ("productId" IS NOT NULL AND "variantId" IS NULL) OR
    ("productId" IS NULL AND "variantId" IS NOT NULL)
  );

ALTER TABLE orders
  ADD CONSTRAINT orders_total_non_negative CHECK ("totalPaise" >= 0),
  ADD CONSTRAINT orders_discount_within_subtotal CHECK ("discountPaise" <= "subtotalPaise");

ALTER TABLE order_items
  ADD CONSTRAINT order_items_quantity_positive CHECK (quantity > 0);

ALTER TABLE cart_items
  ADD CONSTRAINT cart_items_quantity_positive CHECK (quantity > 0);

ALTER TABLE reviews
  ADD CONSTRAINT reviews_rating_range CHECK (rating BETWEEN 1 AND 5);

ALTER TABLE payments
  ADD CONSTRAINT payments_refund_within_amount CHECK ("refundedPaise" <= "amountPaise");
