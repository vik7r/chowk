-- Every product gets a visual identity that costs no object storage.
--
-- Image upload is optional and often never done by a small shop, which left
-- every card rendering a grey monogram. An emoji is one column, always
-- present, and reads at 16px — where a photo of a soap bar does not.
ALTER TABLE products ADD COLUMN "iconEmoji" VARCHAR(16);
