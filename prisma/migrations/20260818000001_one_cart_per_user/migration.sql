-- One cart per signed-in user.
--
-- `ensureCart` used to read-then-create, so two simultaneous "add to basket"
-- clicks raced and produced two carts. The reader takes the first, and every
-- item in the loser is invisible to the customer forever. The application fix
-- is an upsert; this is the constraint that makes the race unrepresentable.
--
-- Existing duplicates have to be merged before the index can be built.

-- The surviving cart per user is the oldest one; id breaks ties so the choice
-- is deterministic if two rows share a timestamp.
CREATE TEMP TABLE cart_merge ON COMMIT DROP AS
WITH ranked AS (
  SELECT
    id,
    "userId",
    ROW_NUMBER() OVER (PARTITION BY "userId" ORDER BY "createdAt", id) AS rn,
    FIRST_VALUE(id) OVER (PARTITION BY "userId" ORDER BY "createdAt", id) AS keep_id
  FROM carts
  WHERE "userId" IS NOT NULL
)
SELECT id AS dup_id, keep_id FROM ranked WHERE rn > 1;

-- 1. Where the keeper already holds the same line, fold the quantities in.
--    IS NOT DISTINCT FROM, because variantId is nullable and `= NULL` is null.
UPDATE cart_items keeper
SET quantity = keeper.quantity + folded.total
FROM (
  SELECT m.keep_id, ci."productId", ci."variantId", SUM(ci.quantity) AS total
  FROM cart_items ci
  JOIN cart_merge m ON m.dup_id = ci."cartId"
  GROUP BY m.keep_id, ci."productId", ci."variantId"
) folded
WHERE keeper."cartId" = folded.keep_id
  AND keeper."productId" = folded."productId"
  AND keeper."variantId" IS NOT DISTINCT FROM folded."variantId";

-- 2. Drop the duplicate lines that were just folded into the keeper.
DELETE FROM cart_items ci
USING cart_merge m
WHERE ci."cartId" = m.dup_id
  AND EXISTS (
    SELECT 1 FROM cart_items keeper
    WHERE keeper."cartId" = m.keep_id
      AND keeper."productId" = ci."productId"
      AND keeper."variantId" IS NOT DISTINCT FROM ci."variantId"
  );

-- 3. Move what is left over to the keeper.
UPDATE cart_items ci
SET "cartId" = m.keep_id
FROM cart_merge m
WHERE ci."cartId" = m.dup_id;

-- 4. The emptied duplicates can go.
DELETE FROM carts c USING cart_merge m WHERE c.id = m.dup_id;

-- 5. Now the constraint can be built. Replaces the plain index, which a
--    unique index already serves for lookups.
DROP INDEX IF EXISTS "carts_userId_idx";
CREATE UNIQUE INDEX "carts_userId_key" ON carts ("userId");
