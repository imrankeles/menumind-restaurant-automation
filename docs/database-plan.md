# MenuMind Veritabani Plani

## roles

Kullanici rollerini tutar.

- id
- name

Roller:

- Musteri
- Garson
- Yonetici

## users

Sistemdeki musterileri, garsonlari ve yoneticileri tutar.

- id
- role_id
- full_name
- email
- password_hash
- created_at

## restaurant_tables

Restorandaki masalari ve anlik durumlarini tutar.

- id
- table_number
- status

Masa durumlari:

- Bos
- Dolu

## categories

Menu kategorilerini tutar.

- id
- name

Ornek kategoriler:

- Sushi
- Ana Yemek
- Icecek
- Tatli

## products

Menu urunlerini tutar.

- id
- category_id
- name
- description
- price
- allergens
- tags
- is_active

## orders

Garson tarafindan olusturulan siparisleri tutar.

- id
- table_id
- customer_id
- waiter_id
- status
- total_amount
- discount_amount
- created_at
- completed_at

## order_items

Bir siparisin icindeki urunleri tutar.

- id
- order_id
- product_id
- quantity
- unit_price
- note

## reviews

Musterilerin urunler icin biraktigi puan ve yorumlari tutar.

- id
- customer_id
- product_id
- rating
- comment
- created_at

## discounts

Musterilere tanimlanan indirim haklarini tutar.

- id
- customer_id
- discount_percentage
- status
- created_at
- expires_at