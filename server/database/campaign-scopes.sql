BEGIN;

ALTER TABLE campaigns
  ADD COLUMN IF NOT EXISTS applies_to VARCHAR(20) NOT NULL DEFAULT 'all'
    CHECK (applies_to IN ('all', 'cuisine', 'category', 'products')),
  ADD COLUMN IF NOT EXISTS cuisine_id INTEGER REFERENCES cuisines(id),
  ADD COLUMN IF NOT EXISTS category_id INTEGER REFERENCES categories(id);

CREATE TABLE IF NOT EXISTS campaign_products (
  campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  PRIMARY KEY (campaign_id, product_id)
);

COMMIT;
