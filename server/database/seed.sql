INSERT INTO categories (name)
VALUES
  ('Sushi'),
  ('Ana Yemek'),
  ('Başlangıç'),
  ('İçecek')
ON CONFLICT (name) DO NOTHING;

INSERT INTO allergens (name)
VALUES
  ('Gluten'),
  ('Kabuklu deniz ürünü'),
  ('Soya'),
  ('Süt ürünü')
ON CONFLICT (name) DO NOTHING;

INSERT INTO products (category_id, name, description, price)
VALUES
(
  (SELECT id FROM categories WHERE name = 'Sushi'),
  'Tempura Roll',
  'Kızartılmış karides, avokado ve salatalık ile hazırlanan sushi rulo.',
  290
),
(
  (SELECT id FROM categories WHERE name = 'Sushi'),
  'California Roll',
  'Surimi, avokado ve salatalık ile hazırlanan hafif sushi rulo.',
  260
),
(
  (SELECT id FROM categories WHERE name = 'Ana Yemek'),
  'Sebzeli Noodle',
  'Taze sebzeler ve soya sosu ile hazırlanan noodle.',
  220
),
(
  (SELECT id FROM categories WHERE name = 'Başlangıç'),
  'Miso Çorbası',
  'Miso ezmesi, tofu ve deniz yosunu ile hazırlanan geleneksel çorba.',
  110
),
(
  (SELECT id FROM categories WHERE name = 'İçecek'),
  'Yeşil Çay',
  'Sushi çeşitleriyle uyumlu, şekersiz sıcak yeşil çay.',
  65
);

INSERT INTO product_allergens (product_id, allergen_id)
SELECT products.id, allergens.id
FROM products, allergens
WHERE products.name = 'Tempura Roll'
  AND allergens.name = 'Kabuklu deniz ürünü'
ON CONFLICT DO NOTHING;

INSERT INTO product_allergens (product_id, allergen_id)
SELECT products.id, allergens.id
FROM products, allergens
WHERE products.name = 'California Roll'
  AND allergens.name = 'Kabuklu deniz ürünü'
ON CONFLICT DO NOTHING;

INSERT INTO product_allergens (product_id, allergen_id)
SELECT products.id, allergens.id
FROM products, allergens
WHERE products.name = 'Sebzeli Noodle'
  AND allergens.name = 'Gluten'
ON CONFLICT DO NOTHING;

INSERT INTO product_allergens (product_id, allergen_id)
SELECT products.id, allergens.id
FROM products, allergens
WHERE products.name = 'Sebzeli Noodle'
  AND allergens.name = 'Soya'
ON CONFLICT DO NOTHING;

INSERT INTO restaurant_tables (table_number, capacity, status)
VALUES
  (1, 2, 'bos'),
  (2, 2, 'dolu'),
  (3, 4, 'bos'),
  (4, 4, 'rezerve'),
  (5, 6, 'bos'),
  (6, 6, 'bos')
ON CONFLICT (table_number) DO NOTHING;