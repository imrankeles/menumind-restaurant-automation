-- MenuMind demo menüsü için 2026 restoran fiyat ölçeğine göre dengeli fiyatlar.
UPDATE products
SET price = CASE name
  -- Asya mutfağı
  WHEN 'Miso Çorbası' THEN 180
  WHEN 'Sebzeli Gyoza' THEN 300
  WHEN 'Tempura Roll' THEN 480
  WHEN 'California Roll' THEN 420
  WHEN 'Somon Nigiri' THEN 520
  WHEN 'Sebzeli Noodle' THEN 340
  WHEN 'Tavuk Teriyaki' THEN 490
  WHEN 'Karidesli Pad Thai' THEN 540
  WHEN 'Mochi Trio' THEN 220
  WHEN 'Matcha Cheesecake' THEN 250
  WHEN 'Yeşil Çay' THEN 85

  -- Türk mutfağı
  WHEN 'Mercimek Çorbası' THEN 190
  WHEN 'Haydari' THEN 180
  WHEN 'İçli Köfte' THEN 260
  WHEN 'Etli Yaprak Sarma' THEN 280
  WHEN 'Adana Kebap' THEN 560
  WHEN 'Mantı' THEN 490
  WHEN 'Tavuk Şiş' THEN 520
  WHEN 'Baklava' THEN 280
  WHEN 'Künefe' THEN 360
  WHEN 'Fırın Sütlaç' THEN 220
  WHEN 'Türk Çayı' THEN 60
  WHEN 'Şalgam' THEN 70
  WHEN 'Ayran' THEN 75

  -- İtalyan mutfağı
  WHEN 'Bruschetta' THEN 260
  WHEN 'Minestrone Çorbası' THEN 220
  WHEN 'Margherita Pizza' THEN 620
  WHEN 'Pepperoni Pizza' THEN 680
  WHEN 'Fettuccine Alfredo' THEN 480
  WHEN 'Lazanya' THEN 520
  WHEN 'Penne Arrabbiata' THEN 430
  WHEN 'Mantarlı Risotto' THEN 550
  WHEN 'Tiramisu' THEN 280
  WHEN 'Panna Cotta' THEN 260
  ELSE price
END
WHERE name IN (
  'Miso Çorbası', 'Sebzeli Gyoza', 'Tempura Roll', 'California Roll',
  'Somon Nigiri', 'Sebzeli Noodle', 'Tavuk Teriyaki', 'Karidesli Pad Thai',
  'Mochi Trio', 'Matcha Cheesecake', 'Yeşil Çay',
  'Mercimek Çorbası', 'Haydari', 'İçli Köfte', 'Etli Yaprak Sarma',
  'Adana Kebap', 'Mantı', 'Tavuk Şiş', 'Baklava', 'Künefe', 'Fırın Sütlaç',
  'Türk Çayı', 'Şalgam', 'Ayran',
  'Bruschetta', 'Minestrone Çorbası', 'Margherita Pizza', 'Pepperoni Pizza',
  'Fettuccine Alfredo', 'Lazanya', 'Penne Arrabbiata', 'Mantarlı Risotto',
  'Tiramisu', 'Panna Cotta'
);
