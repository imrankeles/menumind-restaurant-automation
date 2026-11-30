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

INSERT INTO categories (name)
VALUES ('Tatlı')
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

-- Asya mutfağı menüsünü sıcak yemek ve tatlı seçenekleriyle genişletir.
INSERT INTO products (category_id, cuisine_id, name, description, price)
SELECT
  (SELECT id FROM categories WHERE name = 'Sushi'),
  (SELECT id FROM cuisines WHERE name = 'Asya Mutfağı'),
  'Somon Nigiri',
  'Taze somon dilimleri ve hafif sirkeli pirinç ile hazırlanan klasik nigiri.',
  320
WHERE NOT EXISTS (
  SELECT 1 FROM products WHERE name = 'Somon Nigiri'
);

INSERT INTO products (category_id, cuisine_id, name, description, price)
SELECT
  (SELECT id FROM categories WHERE name = 'Ana Yemek'),
  (SELECT id FROM cuisines WHERE name = 'Asya Mutfağı'),
  'Tavuk Teriyaki',
  'Teriyaki soslu tavuk, yasemin pirinci ve mevsim sebzeleri ile servis edilir.',
  345
WHERE NOT EXISTS (
  SELECT 1 FROM products WHERE name = 'Tavuk Teriyaki'
);

INSERT INTO products (category_id, cuisine_id, name, description, price)
SELECT
  (SELECT id FROM categories WHERE name = 'Ana Yemek'),
  (SELECT id FROM cuisines WHERE name = 'Asya Mutfağı'),
  'Karidesli Pad Thai',
  'Pirinç eriştesi, karides, sebzeler ve özel Pad Thai sosuyla hazırlanır.',
  360
WHERE NOT EXISTS (
  SELECT 1 FROM products WHERE name = 'Karidesli Pad Thai'
);

INSERT INTO products (category_id, cuisine_id, name, description, price)
SELECT
  (SELECT id FROM categories WHERE name = 'Başlangıç'),
  (SELECT id FROM cuisines WHERE name = 'Asya Mutfağı'),
  'Sebzeli Gyoza',
  'Sebzeli iç harçla hazırlanan, tavada hafif kızartılmış altı adet Japon mantısı.',
  210
WHERE NOT EXISTS (
  SELECT 1 FROM products WHERE name = 'Sebzeli Gyoza'
);

INSERT INTO products (category_id, cuisine_id, name, description, price)
SELECT
  (SELECT id FROM categories WHERE name = 'Tatlı'),
  (SELECT id FROM cuisines WHERE name = 'Asya Mutfağı'),
  'Mochi Trio',
  'Çilek, mango ve matcha aromalı üç farklı yumuşak pirinç tatlısı.',
  175
WHERE NOT EXISTS (
  SELECT 1 FROM products WHERE name = 'Mochi Trio'
);

INSERT INTO products (category_id, cuisine_id, name, description, price)
SELECT
  (SELECT id FROM categories WHERE name = 'Tatlı'),
  (SELECT id FROM cuisines WHERE name = 'Asya Mutfağı'),
  'Matcha Cheesecake',
  'Matcha çayı aromalı, hafif kremalı cheesecake ve kırmızı meyve sosu.',
  195
WHERE NOT EXISTS (
  SELECT 1 FROM products WHERE name = 'Matcha Cheesecake'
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

-- Asya mutfağındaki ürünlerin alerjen bilgileri.
INSERT INTO allergens (name)
VALUES
  ('Balık'),
  ('Yer fıstığı'),
  ('Yumurta')
ON CONFLICT (name) DO NOTHING;

INSERT INTO product_allergens (product_id, allergen_id)
SELECT products.id, allergens.id
FROM products, allergens
WHERE products.name IN ('Tempura Roll', 'California Roll')
  AND allergens.name IN ('Kabuklu deniz ürünü', 'Gluten', 'Yumurta')
ON CONFLICT DO NOTHING;

INSERT INTO product_allergens (product_id, allergen_id)
SELECT products.id, allergens.id
FROM products, allergens
WHERE products.name IN ('California Roll', 'Somon Nigiri')
  AND allergens.name = 'Balık'
ON CONFLICT DO NOTHING;

INSERT INTO product_allergens (product_id, allergen_id)
SELECT products.id, allergens.id
FROM products, allergens
WHERE products.name IN ('Sebzeli Noodle', 'Tavuk Teriyaki', 'Sebzeli Gyoza')
  AND allergens.name IN ('Gluten', 'Soya')
ON CONFLICT DO NOTHING;

INSERT INTO product_allergens (product_id, allergen_id)
SELECT products.id, allergens.id
FROM products, allergens
WHERE products.name = 'Miso Çorbası'
  AND allergens.name = 'Soya'
ON CONFLICT DO NOTHING;

INSERT INTO product_allergens (product_id, allergen_id)
SELECT products.id, allergens.id
FROM products, allergens
WHERE products.name = 'Karidesli Pad Thai'
  AND allergens.name IN ('Kabuklu deniz ürünü', 'Yer fıstığı', 'Soya', 'Yumurta')
ON CONFLICT DO NOTHING;

INSERT INTO product_allergens (product_id, allergen_id)
SELECT products.id, allergens.id
FROM products, allergens
WHERE products.name = 'Matcha Cheesecake'
  AND allergens.name IN ('Gluten', 'Süt ürünü', 'Yumurta')
ON CONFLICT DO NOTHING;

-- Türk mutfağının tamamlayıcı ürünleri.
INSERT INTO products (category_id, cuisine_id, name, description, price)
SELECT
  (SELECT id FROM categories WHERE name = 'Başlangıç'),
  (SELECT id FROM cuisines WHERE name = 'Türk Mutfağı'),
  'Haydari',
  'Süzme yoğurt, dereotu ve sarımsakla hazırlanan serinletici meze.',
  130
WHERE NOT EXISTS (SELECT 1 FROM products WHERE name = 'Haydari');

INSERT INTO products (category_id, cuisine_id, name, description, price)
SELECT
  (SELECT id FROM categories WHERE name = 'Başlangıç'),
  (SELECT id FROM cuisines WHERE name = 'Türk Mutfağı'),
  'Etli Yaprak Sarma',
  'Baharatlı pirinçli ve kıymalı iç harçla hazırlanan zeytinyağlı yaprak sarma.',
  185
WHERE NOT EXISTS (SELECT 1 FROM products WHERE name = 'Etli Yaprak Sarma');

INSERT INTO products (category_id, cuisine_id, name, description, price)
SELECT
  (SELECT id FROM categories WHERE name = 'Ana Yemek'),
  (SELECT id FROM cuisines WHERE name = 'Türk Mutfağı'),
  'Tavuk Şiş',
  'Izgara tavuk şiş, bulgur pilavı, közlenmiş sebzeler ve lavaş ile servis edilir.',
  330
WHERE NOT EXISTS (SELECT 1 FROM products WHERE name = 'Tavuk Şiş');

INSERT INTO products (category_id, cuisine_id, name, description, price)
SELECT
  (SELECT id FROM categories WHERE name = 'Tatlı'),
  (SELECT id FROM cuisines WHERE name = 'Türk Mutfağı'),
  'Baklava',
  'İncecik yufka, Antep fıstığı ve şerbetle hazırlanan klasik baklava.',
  190
WHERE NOT EXISTS (SELECT 1 FROM products WHERE name = 'Baklava');

INSERT INTO products (category_id, cuisine_id, name, description, price)
SELECT
  (SELECT id FROM categories WHERE name = 'Tatlı'),
  (SELECT id FROM cuisines WHERE name = 'Türk Mutfağı'),
  'Künefe',
  'Kadayıf, uzayan peynir ve fıstıkla hazırlanan sıcak geleneksel tatlı.',
  210
WHERE NOT EXISTS (SELECT 1 FROM products WHERE name = 'Künefe');

INSERT INTO products (category_id, cuisine_id, name, description, price)
SELECT
  (SELECT id FROM categories WHERE name = 'Tatlı'),
  (SELECT id FROM cuisines WHERE name = 'Türk Mutfağı'),
  'Fırın Sütlaç',
  'Fırında hafifçe kızartılmış, sütlü ve pirinçli geleneksel tatlı.',
  130
WHERE NOT EXISTS (SELECT 1 FROM products WHERE name = 'Fırın Sütlaç');

INSERT INTO products (category_id, cuisine_id, name, description, price)
SELECT
  (SELECT id FROM categories WHERE name = 'İçecek'),
  (SELECT id FROM cuisines WHERE name = 'Türk Mutfağı'),
  'Türk Çayı',
  'İnce belli bardakta servis edilen taze demlenmiş siyah çay.',
  45
WHERE NOT EXISTS (SELECT 1 FROM products WHERE name = 'Türk Çayı');

INSERT INTO products (category_id, cuisine_id, name, description, price)
SELECT
  (SELECT id FROM categories WHERE name = 'İçecek'),
  (SELECT id FROM cuisines WHERE name = 'Türk Mutfağı'),
  'Şalgam',
  'Geleneksel baharatlı ve fermente şalgam suyu.',
  55
WHERE NOT EXISTS (SELECT 1 FROM products WHERE name = 'Şalgam');

INSERT INTO products (category_id, cuisine_id, name, description, price)
SELECT
  (SELECT id FROM categories WHERE name = 'İçecek'),
  (SELECT id FROM cuisines WHERE name = 'Türk Mutfağı'),
  'Ayran',
  'Yoğurt, su ve tuzla hazırlanan serinletici geleneksel içecek.',
  45
WHERE NOT EXISTS (SELECT 1 FROM products WHERE name = 'Ayran');

INSERT INTO allergens (name)
VALUES ('Kabuklu yemişler')
ON CONFLICT (name) DO NOTHING;

INSERT INTO product_allergens (product_id, allergen_id)
SELECT products.id, allergens.id
FROM products, allergens
WHERE products.name = 'Haydari'
  AND allergens.name = 'Süt ürünü'
ON CONFLICT DO NOTHING;

INSERT INTO product_allergens (product_id, allergen_id)
SELECT products.id, allergens.id
FROM products, allergens
WHERE products.name IN ('Adana Kebap', 'Tavuk Şiş')
  AND allergens.name = 'Gluten'
ON CONFLICT DO NOTHING;

INSERT INTO product_allergens (product_id, allergen_id)
SELECT products.id, allergens.id
FROM products, allergens
WHERE products.name = 'Baklava'
  AND allergens.name IN ('Gluten', 'Süt ürünü', 'Kabuklu yemişler')
ON CONFLICT DO NOTHING;

INSERT INTO product_allergens (product_id, allergen_id)
SELECT products.id, allergens.id
FROM products, allergens
WHERE products.name = 'Künefe'
  AND allergens.name IN ('Gluten', 'Süt ürünü')
ON CONFLICT DO NOTHING;

INSERT INTO product_allergens (product_id, allergen_id)
SELECT products.id, allergens.id
FROM products, allergens
WHERE products.name = 'Fırın Sütlaç'
  AND allergens.name = 'Süt ürünü'
ON CONFLICT DO NOTHING;

INSERT INTO product_allergens (product_id, allergen_id)
SELECT products.id, allergens.id
FROM products, allergens
WHERE products.name = 'Ayran'
  AND allergens.name = 'Süt ürünü'
ON CONFLICT DO NOTHING;

-- İtalyan mutfağının tamamlayıcı ürünleri.
INSERT INTO products (category_id, cuisine_id, name, description, price)
SELECT
  (SELECT id FROM categories WHERE name = 'Başlangıç'),
  (SELECT id FROM cuisines WHERE name = 'İtalyan Mutfağı'),
  'Bruschetta',
  'Kıtır ekmek üzerinde domates, fesleğen ve peynirle hazırlanan İtalyan başlangıcı.',
  175
WHERE NOT EXISTS (SELECT 1 FROM products WHERE name = 'Bruschetta');

INSERT INTO products (category_id, cuisine_id, name, description, price)
SELECT
  (SELECT id FROM categories WHERE name = 'Başlangıç'),
  (SELECT id FROM cuisines WHERE name = 'İtalyan Mutfağı'),
  'Minestrone Çorbası',
  'Mevsim sebzeleri, fasulye ve küçük makarnayla hazırlanan geleneksel İtalyan çorbası.',
  155
WHERE NOT EXISTS (SELECT 1 FROM products WHERE name = 'Minestrone Çorbası');

INSERT INTO products (category_id, cuisine_id, name, description, price)
SELECT
  (SELECT id FROM categories WHERE name = 'Ana Yemek'),
  (SELECT id FROM cuisines WHERE name = 'İtalyan Mutfağı'),
  'Penne Arrabbiata',
  'Acılı domates sosu, sarımsak ve fesleğen ile hazırlanan penne makarna.',
  285
WHERE NOT EXISTS (SELECT 1 FROM products WHERE name = 'Penne Arrabbiata');

INSERT INTO products (category_id, cuisine_id, name, description, price)
SELECT
  (SELECT id FROM categories WHERE name = 'Ana Yemek'),
  (SELECT id FROM cuisines WHERE name = 'İtalyan Mutfağı'),
  'Mantarlı Risotto',
  'Parmesan ve mantarlarla kremamsı kıvamda hazırlanan İtalyan risottosu.',
  310
WHERE NOT EXISTS (SELECT 1 FROM products WHERE name = 'Mantarlı Risotto');

INSERT INTO products (category_id, cuisine_id, name, description, price)
SELECT
  (SELECT id FROM categories WHERE name = 'Tatlı'),
  (SELECT id FROM cuisines WHERE name = 'İtalyan Mutfağı'),
  'Tiramisu',
  'Kahveyle ıslatılmış kedi dili bisküvisi ve mascarpone kremasıyla hazırlanan tatlı.',
  185
WHERE NOT EXISTS (SELECT 1 FROM products WHERE name = 'Tiramisu');

INSERT INTO products (category_id, cuisine_id, name, description, price)
SELECT
  (SELECT id FROM categories WHERE name = 'Tatlı'),
  (SELECT id FROM cuisines WHERE name = 'İtalyan Mutfağı'),
  'Panna Cotta',
  'Vanilyalı İtalyan sütlü tatlısı, kırmızı meyve sosu eşliğinde servis edilir.',
  165
WHERE NOT EXISTS (SELECT 1 FROM products WHERE name = 'Panna Cotta');

INSERT INTO product_allergens (product_id, allergen_id)
SELECT products.id, allergens.id
FROM products, allergens
WHERE products.name IN ('Bruschetta', 'Minestrone Çorbası', 'Penne Arrabbiata')
  AND allergens.name = 'Gluten'
ON CONFLICT DO NOTHING;

INSERT INTO product_allergens (product_id, allergen_id)
SELECT products.id, allergens.id
FROM products, allergens
WHERE products.name IN ('Bruschetta', 'Mantarlı Risotto', 'Tiramisu', 'Panna Cotta')
  AND allergens.name = 'Süt ürünü'
ON CONFLICT DO NOTHING;

INSERT INTO product_allergens (product_id, allergen_id)
SELECT products.id, allergens.id
FROM products, allergens
WHERE products.name = 'Tiramisu'
  AND allergens.name = 'Yumurta'
ON CONFLICT DO NOTHING;
