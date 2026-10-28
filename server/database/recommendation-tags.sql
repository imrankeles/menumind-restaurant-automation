CREATE TABLE IF NOT EXISTS recommendation_tags (
  id SERIAL PRIMARY KEY,
  name VARCHAR(50) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS product_recommendation_tags (
  product_id INTEGER REFERENCES products(id) ON DELETE CASCADE,
  recommendation_tag_id INTEGER REFERENCES recommendation_tags(id) ON DELETE CASCADE,
  PRIMARY KEY (product_id, recommendation_tag_id)
);

INSERT INTO recommendation_tags (name)
VALUES
  ('hafif'),
  ('doyurucu'),
  ('vegan'),
  ('pisimis')
ON CONFLICT (name) DO NOTHING;

INSERT INTO product_recommendation_tags (product_id, recommendation_tag_id)
SELECT products.id, recommendation_tags.id
FROM products, recommendation_tags
WHERE products.name = 'Tempura Roll'
  AND recommendation_tags.name IN ('pisimis', 'hafif')
ON CONFLICT DO NOTHING;

INSERT INTO product_recommendation_tags (product_id, recommendation_tag_id)
SELECT products.id, recommendation_tags.id
FROM products, recommendation_tags
WHERE products.name = 'California Roll'
  AND recommendation_tags.name IN ('pisimis', 'hafif')
ON CONFLICT DO NOTHING;

INSERT INTO product_recommendation_tags (product_id, recommendation_tag_id)
SELECT products.id, recommendation_tags.id
FROM products, recommendation_tags
WHERE products.name = 'Sebzeli Noodle'
  AND recommendation_tags.name IN ('vegan', 'doyurucu', 'pisimis')
ON CONFLICT DO NOTHING;

INSERT INTO product_recommendation_tags (product_id, recommendation_tag_id)
SELECT products.id, recommendation_tags.id
FROM products, recommendation_tags
WHERE products.name = 'Miso Çorbası'
  AND recommendation_tags.name IN ('hafif', 'pisimis')
ON CONFLICT DO NOTHING;

INSERT INTO product_recommendation_tags (product_id, recommendation_tag_id)
SELECT products.id, recommendation_tags.id
FROM products, recommendation_tags
WHERE products.name = 'Yeşil Çay'
  AND recommendation_tags.name IN ('hafif', 'vegan')
ON CONFLICT DO NOTHING;