CREATE TABLE IF NOT EXISTS cuisines (
  id SERIAL PRIMARY KEY,
  name VARCHAR(80) NOT NULL UNIQUE
);

ALTER TABLE products
ADD COLUMN IF NOT EXISTS cuisine_id INTEGER REFERENCES cuisines(id);

INSERT INTO cuisines (name)
VALUES
  ('Asya Mutfağı'),
  ('Türk Mutfağı'),
  ('İtalyan Mutfağı')
ON CONFLICT (name) DO NOTHING;

UPDATE products
SET cuisine_id = (
  SELECT id FROM cuisines WHERE name = 'Asya Mutfağı'
)
WHERE name IN (
  'Tempura Roll',
  'California Roll',
  'Sebzeli Noodle',
  'Miso Çorbası',
  'Yeşil Çay'
);

INSERT INTO products (category_id, cuisine_id, name, description, price)
SELECT
  (SELECT id FROM categories WHERE name = 'Ana Yemek'),
  (SELECT id FROM cuisines WHERE name = 'Türk Mutfağı'),
  'Adana Kebap',
  'Acılı kıyma kebabı, közlenmiş sebzeler ve lavaş ile servis edilir.',
  380
WHERE NOT EXISTS (
  SELECT 1 FROM products WHERE name = 'Adana Kebap'
);

INSERT INTO products (category_id, cuisine_id, name, description, price)
SELECT
  (SELECT id FROM categories WHERE name = 'Ana Yemek'),
  (SELECT id FROM cuisines WHERE name = 'Türk Mutfağı'),
  'Mantı',
  'Yoğurt ve tereyağlı sos eşliğinde sunulan geleneksel mantı.',
  270
WHERE NOT EXISTS (
  SELECT 1 FROM products WHERE name = 'Mantı'
);

INSERT INTO products (category_id, cuisine_id, name, description, price)
SELECT
  (SELECT id FROM categories WHERE name = 'Başlangıç'),
  (SELECT id FROM cuisines WHERE name = 'Türk Mutfağı'),
  'İçli Köfte',
  'Baharatlı kıymalı iç harçla hazırlanan çıtır bulgur köftesi.',
  190
WHERE NOT EXISTS (
  SELECT 1 FROM products WHERE name = 'İçli Köfte'
);

INSERT INTO products (category_id, cuisine_id, name, description, price)
SELECT
  (SELECT id FROM categories WHERE name = 'Başlangıç'),
  (SELECT id FROM cuisines WHERE name = 'Türk Mutfağı'),
  'Mercimek Çorbası',
  'Kırmızı mercimek ve geleneksel baharatlarla hazırlanan sıcak çorba.',
  120
WHERE NOT EXISTS (
  SELECT 1 FROM products WHERE name = 'Mercimek Çorbası'
);

INSERT INTO products (category_id, cuisine_id, name, description, price)
SELECT
  (SELECT id FROM categories WHERE name = 'Ana Yemek'),
  (SELECT id FROM cuisines WHERE name = 'İtalyan Mutfağı'),
  'Margherita Pizza',
  'Domates sosu, mozzarella ve taze fesleğenli ince hamur pizza.',
  310
WHERE NOT EXISTS (
  SELECT 1 FROM products WHERE name = 'Margherita Pizza'
);

INSERT INTO products (category_id, cuisine_id, name, description, price)
SELECT
  (SELECT id FROM categories WHERE name = 'Ana Yemek'),
  (SELECT id FROM cuisines WHERE name = 'İtalyan Mutfağı'),
  'Pepperoni Pizza',
  'Mozzarella, domates sosu ve pepperoni ile hazırlanan pizza.',
  340
WHERE NOT EXISTS (
  SELECT 1 FROM products WHERE name = 'Pepperoni Pizza'
);

INSERT INTO products (category_id, cuisine_id, name, description, price)
SELECT
  (SELECT id FROM categories WHERE name = 'Ana Yemek'),
  (SELECT id FROM cuisines WHERE name = 'İtalyan Mutfağı'),
  'Fettuccine Alfredo',
  'Kremalı parmesan sos ile hazırlanan taze fettuccine makarna.',
  295
WHERE NOT EXISTS (
  SELECT 1 FROM products WHERE name = 'Fettuccine Alfredo'
);

INSERT INTO products (category_id, cuisine_id, name, description, price)
SELECT
  (SELECT id FROM categories WHERE name = 'Ana Yemek'),
  (SELECT id FROM cuisines WHERE name = 'İtalyan Mutfağı'),
  'Lazanya',
  'Kat kat makarna, kıymalı sos ve beşamel ile hazırlanan fırın yemeği.',
  330
WHERE NOT EXISTS (
  SELECT 1 FROM products WHERE name = 'Lazanya'
);

INSERT INTO product_allergens (product_id, allergen_id)
SELECT products.id, allergens.id
FROM products, allergens
WHERE products.name IN (
  'Mantı',
  'İçli Köfte',
  'Margherita Pizza',
  'Pepperoni Pizza',
  'Fettuccine Alfredo',
  'Lazanya'
)
AND allergens.name = 'Gluten'
ON CONFLICT DO NOTHING;

INSERT INTO product_allergens (product_id, allergen_id)
SELECT products.id, allergens.id
FROM products, allergens
WHERE products.name IN (
  'Mantı',
  'Margherita Pizza',
  'Pepperoni Pizza',
  'Fettuccine Alfredo',
  'Lazanya'
)
AND allergens.name = 'Süt ürünü'
ON CONFLICT DO NOTHING;