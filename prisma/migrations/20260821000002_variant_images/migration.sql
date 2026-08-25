-- Images can belong to a variant, not just to the product.
--
-- A 500 g pack and a 5 kg sack are the same product and different
-- photographs. Without this the gallery shows the same picture whichever
-- option the customer picks, which quietly makes the variant selector look
-- broken.
--
-- Nullable on purpose: an image with no variant belongs to the product as a
-- whole and shows for every option, which stays the common case.
ALTER TABLE product_images ADD COLUMN "variantId" UUID;

ALTER TABLE product_images
  ADD CONSTRAINT "product_images_variantId_fkey"
  FOREIGN KEY ("variantId") REFERENCES product_variants(id)
  ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "product_images_variantId_position_idx"
  ON product_images ("variantId", position);
