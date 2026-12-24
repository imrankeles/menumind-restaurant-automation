# MenuMind API Dokümantasyonu

## Genel bilgiler

- Mimari: Node.js, Express.js, Knex Query Builder ve PostgreSQL.
- Temel adres: `http://localhost:3000` (uygulama farklı bir portta çalışıyorsa o port kullanılır).
- API kökü: `/api`.
- İstek ve yanıt biçimi: JSON; QR görseli uçları PNG döndürür.
- JSON gövdesi gönderirken `Content-Type: application/json` kullanılmalıdır.
- Parasal tutarlar TL cinsindedir. PostgreSQL decimal alanları bazı yanıtlarda JSON dizgesi olarak dönebilir.

## Kimlik doğrulama ve yetkilendirme

Personel, `POST /api/auth/login` üzerinden kendi e-posta ve şifresiyle giriş yapar. Başarılı girişte sunucu `menumind.sid` oturum çerezini oluşturur. Korunan API isteklerinde bu çerez gönderilir. Aynı kaynaktan yapılan tarayıcı isteklerinde çerez otomatik gönderilir. Müşteri işlemlerinde personel oturumu yerine geçerli masa QR tokeni kullanılır.

POST, PUT, PATCH ve DELETE istekleri için önce `GET /api/auth/csrf` çağrılarak aynı oturumun CSRF tokeni alınmalıdır. İsteklerde `X-CSRF-Token` başlığı ve oturum çerezi birlikte gönderilir. Başarılı girişte oturum yenilenir; sonraki işlemler için yeni token alınmalıdır. Farklı kaynaklardan API erişimine izin verilmez. Girişte IP başına 30, aynı IP ve e-posta çifti için 5 deneme sınırı 15 dakika boyunca uygulanır; başarılı giriş e-posta/IP sayacını temizler.

| Erişim | Açıklama |
|---|---|
| Herkes | Personel oturumu gerektirmeyen API |
| Masa QR | Geçerli UUID biçimindeki masa tokeni gerektiren müşteri işlemi |
| Garson / Yönetici | `waiter` veya `admin` rolü |
| Yönetici | Yalnızca `admin` rolü |

`:id` veritabanındaki kayıt kimliğini, `:tableNumber` görünen masa numarasını, `:token` masa bağlantısındaki UUID değerini ifade eder.

## HTTP metotları ve durum kodları

| Metot | Kullanım |
|---|---|
| GET | Veri görüntüleme ve listeleme |
| POST | Kayıt oluşturma veya işlem başlatma |
| PUT | Mevcut ürünün bilgilerini güncelleme |
| PATCH | Bir kaydın belirli bir alanını veya durumunu güncelleme |
| DELETE | Ürünü menüden kaldırma (mantıksal silme) |

| Kod | Anlamı |
|---|---|
| 200 OK | İşlem başarılı |
| 201 Created | Yeni kayıt oluşturuldu |
| 400 Bad Request | Hatalı biçim, eksik bilgi veya geçersiz işlem talebi |
| 401 Unauthorized | Geçerli personel oturumu yok veya giriş bilgileri hatalı |
| 403 Forbidden | Personelin ilgili işlemi yapma yetkisi yok |
| 404 Not Found | İstenen masa, sipariş, ürün veya kampanya bulunamadı |
| 409 Conflict | Kayıt çakışması, geçersiz durum geçişi veya değişmiş sepet fiyatı |
| 413 Payload Too Large | İstek gövdesi izin verilen boyutu aşıyor |
| 429 Too Many Requests | Giriş denemesi sınırı aşıldı; Retry-After başlığı bekleme süresini belirtir |
| 500 Internal Server Error | Beklenmeyen sunucu veya veritabanı hatası |
| 503 Service Unavailable | Yapay zekâ servisi veya demo ödeme ayarları kullanılamıyor |

Hata yanıtı örneği:

```json
{
  "message": "Bu sayfaya erişim yetkin yok."
}
```

## API uç noktaları

Aşağıdaki tablolarda ilgili kodlar dışında beklenmeyen sunucu hatalarında `500`, korunan uçlarda oturum ve rol kontrolleri için `401/403`, geçersiz CSRF tokeni veya izinsiz kaynak için `403` dönebilir.

### Genel ve menü işlemleri

| Metot | Endpoint | Erişim | Girdi | Başarılı yanıt / işlev | Diğer kodlar |
|---|---|---|---|---|---|
| GET | `/api/health` | Herkes | — | 200, `{message, status}`; API durumunu gösterir. | — |
| GET | `/api/database-check` | Herkes | — | 200, `{message, currentTime}`; PostgreSQL bağlantısını kontrol eder. | — |
| GET | `/api/cuisines` | Herkes | — | 200, `[{id, name}]`; mutfak türlerini getirir. | — |
| GET | `/api/menu` | Herkes | İsteğe bağlı `?cuisine=Türk Mutfağı` | 200, aktif ürün dizisi; fiyat, indirim, kategori ve alerjen bilgileri. | 400 |
| POST | `/api/chat` | Herkes | `{message}` (1–4000 karakter) | 200, `{reply, recommendations}`; OpenAI üzerinden menü önerisi sunar. | 400, 503 |
| GET | `/api/campaigns/active` | Herkes | — | 200, `{campaign}`; geçerli kampanyayı getirir, kampanya yoksa null döner. | — |

### Masa QR, müşteri siparişi ve ödeme

| Metot | Endpoint | Erişim | Girdi | Başarılı yanıt / işlev | Diğer kodlar |
|---|---|---|---|---|---|
| GET | `/api/tables/qr/:token` | Masa QR | UUID token | 200, `{message, table}`; masa numarası, kapasite ve durumu getirir. | 400, 404 |
| GET | `/api/tables/:tableNumber/qr-image` | Herkes | Masa numarası | 200, PNG QR görseli. | 400, 404 |
| GET | `/api/tables/:tableNumber/qr-download` | Herkes | Masa numarası | 200, indirilebilir PNG QR görseli. | 400, 404 |
| POST | `/api/orders` | Masa QR | `{tableToken, items}` | 201, `{message, order}`; siparişi ve kalemlerini kaydeder. | 400, 404, 409 |
| GET | `/api/tables/qr/:token/orders` | Masa QR | UUID token | 200, `{tableNumber, orders}`; ödenmemiş ve iptal edilmemiş siparişler. | 400, 404 |
| GET | `/api/tables/qr/:token/bill` | Masa QR | UUID token | 200, `{tableNumber, orders, totalAmount}`; hesap istenen siparişler ve tutar. | 400, 404 |
| POST | `/api/tables/qr/:token/request-bill` | Masa QR | UUID token | 200, `{message, tableNumber, totalAmount, orderCount}`; teslim edilen siparişleri hesap istendi durumuna geçirir. | 400 |
| POST | `/api/tables/qr/:token/demo-payment` | Masa QR | `{cardHolder, cardNumber, expiry, cvv}` | 200, `{message, tableNumber, totalAmount, paidOrderCount, cardLast4}`; demo ödemeyi kaydeder. | 400, 503 |

### Personel oturumu ve garson işlemleri

| Metot | Endpoint | Erişim | Girdi | Başarılı yanıt / işlev | Diğer kodlar |
|---|---|---|---|---|---|
| GET | `/api/auth/csrf` | Herkes | Oturum çerezi varsa kullanılır | 200, `{csrfToken}`; yazma işlemleri için oturuma bağlı güvenlik tokeni. | — |
| POST | `/api/auth/login` | Herkes | `{email, password}` | 200, `{message, user}` ve yenilenmiş oturum çerezi. | 400, 401, 429 |
| GET | `/api/auth/me` | Herkes | Oturum çerezi varsa kullanılır | 200, `{user}`; oturum yoksa null. | — |
| POST | `/api/auth/logout` | Herkes | Oturum çerezi varsa kullanılır | 200, `{message}`; oturumu sonlandırır. | — |
| GET | `/api/waiter/orders` | Garson / Yönetici | — | 200, `{orders, tables}`; sipariş ve masa bilgileri. | — |
| PATCH | `/api/waiter/orders/:id/status` | Garson / Yönetici | `{status}` ve sipariş ID | 200, `{message, order}`; sipariş durumunu günceller. | 400, 404, 409 |

Sipariş durum geçişleri:

- `yeni` → `hazırlanıyor` veya `iptal`
- `hazırlanıyor` → `hazır` veya `iptal`
- `hazır` → `teslim edildi`
- `teslim edildi` → `hesap istendi`
- `hesap istendi` → `odendi` (demo ödeme uç noktası ile)
- Ödenen ve iptal edilen siparişler kapanmış kabul edilir.

### Yönetici ürün işlemleri (CRUD)

| Metot | Endpoint | Erişim | Girdi | Başarılı yanıt / işlev | Diğer kodlar |
|---|---|---|---|---|---|
| GET | `/api/admin/products` | Yönetici | — | 200, `{products}`; ürünleri satış durumları ile listeler. | — |
| GET | `/api/admin/product-form-data` | Yönetici | — | 200, `{categories, cuisines, allergens}`; form seçenekleri. | — |
| GET | `/api/admin/product-management` | Yönetici | — | 200, `{products}`; ürünleri alerjenleri ve ilişki ID'leriyle getirir. | — |
| POST | `/api/admin/products` | Yönetici | Ürün JSON gövdesi | 201, `{message, product}`; ürün ekler. | 400 |
| PUT | `/api/admin/products/:id` | Yönetici | Ürün ID ve ürün JSON gövdesi | 200, `{message, product}`; ürün ve alerjen ilişkilerini günceller. | 400, 404 |
| PATCH | `/api/admin/products/:id/availability` | Yönetici | `{isAvailable}` (boolean) | 200, `{message, product}`; satış durumunu değiştirir. | 400, 404 |
| DELETE | `/api/admin/products/:id` | Yönetici | Ürün ID | 200, `{message, product}`; ürünün satış durumunu kapatarak geçmiş sipariş kayıtlarını korur. | 400, 404 |

Ürün gövdesi: `name` (en çok 120 karakter), `price` (pozitif, en çok iki ondalık basamak), `categoryId`, `cuisineId`; isteğe bağlı `description`, `allergenIds` (ID dizisi). Kategori, mutfak ve alerjen ID'leri ürün formu API'sinden alınır.

### Yönetici masa işlemleri

| Metot | Endpoint | Erişim | Girdi | Başarılı yanıt / işlev | Diğer kodlar |
|---|---|---|---|---|---|
| GET | `/api/admin/tables` | Yönetici | — | 200, `{tables}`; masa durumları. | — |
| GET | `/api/admin/table-management` | Yönetici | — | 200, `{tables}`; QR token, kapasite ve aktif sipariş sayısı. | — |
| POST | `/api/admin/tables` | Yönetici | `{tableNumber, capacity}` (pozitif tam sayılar) | 201, `{message, table}`; yeni masa ve QR token oluşturur. | 400, 409 |
| PATCH | `/api/admin/tables/:id/capacity` | Yönetici | Masa ID ve `{capacity}` | 200, `{message, table}`; masa kapasitesini günceller. | 400, 404 |

### Yönetici kampanya işlemleri

| Metot | Endpoint | Erişim | Girdi | Başarılı yanıt / işlev | Diğer kodlar |
|---|---|---|---|---|---|
| GET | `/api/admin/campaigns` | Yönetici | — | 200, `{campaigns}`; kampanya tarihleri ve durumları. | — |
| GET | `/api/admin/campaign-form-data` | Yönetici | — | 200, `{cuisines, categories, products}`; kapsam seçimi için verileri getirir. | — |
| POST | `/api/admin/campaigns` | Yönetici | Kampanya JSON gövdesi | 201, `{message, campaign}`; indirim kampanyası oluşturur. | 400 |
| PATCH | `/api/admin/campaigns/:id/status` | Yönetici | Kampanya ID ve `{isActive}` (boolean) | 200, `{message, campaign}`; kampanyayı etkinleştirir veya kapatır. | 400, 404 |

Kampanya gövdesi: `name` (en çok 120 karakter), `discountPercent` (0'dan büyük, 100'e kadar), `startDate`, `endDate` (YYYY-MM-DD), isteğe bağlı `description` ve `appliesTo` (varsayılan `all`). Kapsama göre `cuisineId`, `categoryId` veya `productIds` zorunludur.

### Yönetici personel ve raporlama

| Metot | Endpoint | Erişim | Girdi | Başarılı yanıt / işlev | Diğer kodlar |
|---|---|---|---|---|---|
| GET | `/api/admin/staff` | Yönetici | — | 200, `{staff}`; garson ve yöneticileri listeler. | — |
| POST | `/api/admin/staff` | Yönetici | `{firstName, lastName, email, phone?, role, password}` | 201, `{message, staff}`; personel hesabı oluşturur. | 400, 409 |
| GET | `/api/admin/dashboard` | Yönetici | — | 200, `{orderSummary, tableSummary, totalRevenue, collectedRevenue, pendingRevenue}`; kontrol merkezi özetleri. | — |
| GET | `/api/admin/reports` | Yönetici | — | 200, `{overview, cancellations, dailySales, topProducts}`; tahsilat ve satış istatistikleri. | — |

Personel oluşturma işleminde ad ve soyad toplamı en çok 100 karakter, e-posta en çok 120 karakter, şifre 6–128 karakter olmalıdır. Telefon isteğe bağlıdır; girildiğinde 05 ile başlayan 11 haneli numara olmalıdır. `role` alanı `waiter` veya `admin` kabul eder.

## Örnek istek ve yanıtlar

Örnek ID ve token değerleri gösterim amaçlıdır. Kendi sistemindeki kayıtların ID'lerini ve masa QR bağlantısını kullan.

### 1. Menü listeleme

```http
GET /api/menu?cuisine=T%C3%BCrk%20Mutfa%C4%9F%C4%B1
```

```json
[
  {
    "id": 1,
    "name": "Mercimek Çorbası",
    "category": "Başlangıç",
    "cuisine": "Türk Mutfağı",
    "price": "190.00",
    "original_price": "190.00",
    "campaign_name": null,
    "discount_percent": null,
    "description": "Geleneksel mercimek çorbası",
    "allergens": []
  }
]
```

### 2. Yeni sipariş

```http
POST /api/orders
Content-Type: application/json
```

```json
{
  "tableToken": "11111111-1111-4111-8111-111111111111",
  "items": [
    {"productId": 1, "quantity": 2, "expectedUnitPrice": 190}
  ]
}
```

Sipariş kalemlerinde pozitif ürün ID'si ve 1–20 adet zorunludur. `expectedUnitPrice` ve `note` isteğe bağlıdır. Fiyat sunucuda kampanya bilgileriyle yeniden hesaplanır; fiyat değiştiyse 409 yanıtıyla `changedPrices` döner.

Örnek 201 yanıtı:

```json
{
  "message": "Sipariş başarıyla oluşturuldu.",
  "order": {
    "id": 12,
    "status": "yeni",
    "totalAmount": 380,
    "createdAt": "2026-12-24T09:00:00.000Z",
    "tableNumber": 1,
    "items": [
      {"productId": 1, "productName": "Mercimek Çorbası", "quantity": 2, "unitPrice": 190, "note": null}
    ]
  }
}
```

### 3. Ürün ekleme ve güncelleme

```http
POST /api/admin/products
Content-Type: application/json
```

```json
{
  "name": "Örnek yemek",
  "description": "Geleneksel tarif",
  "price": 250,
  "categoryId": 1,
  "cuisineId": 1,
  "allergenIds": [1]
}
```

Aynı gövde `PUT /api/admin/products/15` ile mevcut ürüne uygulanabilir. `DELETE /api/admin/products/15` ile ürün menüden kaldırılabilir.

### 4. Sipariş durumunu güncelleme

```http
PATCH /api/waiter/orders/12/status
Content-Type: application/json
```

```json
{"status": "hazırlanıyor"}
```

Örnek 200 yanıtı: `{"message":"Sipariş durumu güncellendi.","order":{"id":12,"status":"hazırlanıyor"}}`.

### 5. Demo ödeme

```http
POST /api/tables/qr/11111111-1111-4111-8111-111111111111/demo-payment
Content-Type: application/json
```

```json
{
  "cardHolder": "MENUMIND DEMO",
  "cardNumber": "4242424242424242",
  "expiry": "12/30",
  "cvv": "123"
}
```

Bu bilgiler örnek demo ayarlarıdır; sistem `server/.env` içindeki demo değerlerini kontrol eder. Kart sahibi, 16 haneli numara, MM/YY biçiminde tarih ve 3–4 rakamlı CVV alanları doğrulanır. Ödeme tamamlandığında hesap istenen siparişler ödendi olarak işaretlenir ve masanın açık siparişi kalmamışsa masa boş duruma geçer.

## API'leri deneme

Windows PowerShell'de uygulama çalışırken aşağıdaki komut kullanılabilir:

```powershell
Invoke-RestMethod 'http://localhost:3000/api/health'
Invoke-RestMethod 'http://localhost:3000/api/menu'
```

Postman'da personel işlemlerini denemek için önce `POST /api/auth/login` ile oturum açılır; sonraki korumalı istekler aynı adres ve çerezle gönderilir. Şifre ve OpenAI anahtarı gibi bilgiler yerel yapılandırmadan alınır.

Postman'da girişten önce ve başarılı girişten sonra `GET /api/auth/csrf` çağrısı yapılır. Yanıttaki token, yazma isteklerinin `X-CSRF-Token` başlığına eklenir; çerez otomatik korunmalıdır.

## Kaynak kod yapısı

API rotaları `server/src/routes/` altında işlevlerine göre ayrılmıştır. Rol kontrolü ve girdi doğrulaması `server/src/middleware/` altında, Knex bağlantısı ve veri sorguları `server/database/` altındadır. Menü asistanı sunucu üzerinden OpenAI Responses API servisini kullanır.

