# MenuMind

Yapay zekâ destekli restoran menü asistanı ve garson otomasyonu.

## İlk Kurulum

Node.js 22, npm ve PostgreSQL 13 veya üstü gerekir. pgAdmin ile `menumind_db` adında **yeni, boş bir veritabanı** oluştur. Bilgisayarında bu isimde bir veritabanı varsa yeni bir isim seç ve aynı ismi `DB_NAME` alanına yaz.

VS Code terminalini proje kökünde aç ve çalıştır:

```powershell
npm ci
cd server
npm ci
if (-not (Test-Path -LiteralPath .env)) { Copy-Item .env.example .env }
```

`server/.env` dosyasında `DB_NAME`, `DB_USER`, `DB_PASSWORD` ve gerekiyorsa `DB_HOST` ile `DB_PORT` alanlarını PostgreSQL ayarlarına göre doldur. `SESSION_SECRET` için rastgele ve yalnızca bu uygulamaya ait bir değer kullan. `DEMO_WAITER_PASSWORD` ve `DEMO_ADMIN_PASSWORD` alanlarına kendin birer şifre belirle.

`OPENAI_API_KEY` yalnızca yapay zekâ asistanı için gerekir. Demo ödeme formunda `DEMO_CARD_*` alanlarındaki örnek değerleri kullan.

Aynı terminalde, `server` klasöründen çalıştır:

```powershell
npm run db:init
npm run db:seed-users
npm run dev
```

`db:init`, şema ile örnek menüyü, fiyatları ve masaları tek işlemde kurar. Hedef veritabanının `public` şemasında bir tablo varsa işlem durur. `db:seed-users` demo personel hesaplarını hazırlar. Bu komutu yeniden çalıştırmak demo hesap şifrelerini `.env` dosyasındaki değerlerle günceller.

- [Müşteri menüsü](http://localhost:3000/) ve [personel girişi](http://localhost:3000/giris)
- Garson hesabı `ayseyilmaz@menumind.local`
- Yönetici hesabı `denizkaya@menumind.local`

İlk sipariş için yönetici panelinde **Masalar → QR görüntüle** üzerinden bir masa bağlantısı aç. Telefonla denemek için QR kodunu oluştururken yönetici panelini telefonun da erişebildiği bir sunucu adresinden aç.

## Proje Amacı

Müşterilerin restoran menüsünde damak zevklerine, beslenme tercihlerine ve alerjen bilgilerine uygun seçim yapmasına yardımcı olmak.

## Kullanıcı Rolleri

- Müşteri
- Garson
- Yönetici

## Sayfa Yönlendirme ve Yetkilendirme

Uygulamada sayfa rotaları rol tabanlı olarak yönetilir:

| Rota | Sayfa | Erisim |
| --- | --- | --- |
| `/` | Müşteri menüsü | Herkes |
| `/giris` | Personel girişi | Herkes |
| `/garson` | Garson paneli | Garson ve yonetici |
| `/yonetici` | Yönetici paneli | Yalnızca yönetici |

Sunucu tarafında korunan rotalara giriş yapmadan erişilmeye çalışıldığında kullanıcı `/giris` sayfasına yönlendirilir. Giriş sonrası kullanıcı rolü kontrol edilir ve uygun panele geri dönüş yapılır. API uçlarında da ek rol kontrolü bulunur.
