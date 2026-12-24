# MenuMind

Yapay zekâ destekli restoran menü asistanı ve garson otomasyonu.

## Kullanılan Teknolojiler

| Teknoloji | Projedeki görevi |
| --- | --- |
| HTML5, CSS3, JavaScript | Müşteri menüsü, personel girişi, garson ve yönetici panelleri ile responsive arayüzlerin geliştirilmesi. |
| Fetch API, HTTP ve JSON | İstemci ile sunucu arasındaki veri alışverişi. |
| Node.js ve Express.js | REST API uçlarının, sayfa rotalarının ve sunucu tarafındaki iş mantığının geliştirilmesi. |
| PostgreSQL | Kullanıcı, ürün, masa, sipariş, ödeme ve kampanya verilerinin ilişkisel olarak saklanması. |
| Knex Query Builder ve Schema Builder | Parametreli veritabanı sorguları, transaction işlemleri ve ilk veritabanı kurulumunun yönetilmesi. |
| TypeScript | `server/database/knex.ts` dosyasındaki veritabanı bağlantı yapılandırması. |
| pgAdmin 4 | PostgreSQL veritabanının yönetilmesi ve kayıtların incelenmesi. |
| Express Session ve bcryptjs | Sunucu tarafında oturum yönetimi ve parola hashleme işlemleri. |
| OpenAI Responses API | Müşterinin isteklerine ve menü verilerine göre yemek önerileri oluşturulması. |
| QRCode (qrcode) | Her masaya ait menü bağlantısının QR görseline dönüştürülmesi. |
| dotenv, npm ve nodemon | Ortam değişkenlerinin yüklenmesi, paket yönetimi ve geliştirme sunucusunun yönetilmesi. |
| Visual Studio Code, Git ve GitHub | Kod geliştirme, sürüm kontrolü ve proje kaynak kodlarının yönetilmesi. |

## İlk Kurulum

Node.js 22.18 veya üstü, npm ve PostgreSQL 13 veya üstü gerekir. pgAdmin ile `menumind_db` adında **yeni, boş bir veritabanı** oluştur. Bilgisayarında bu isimde bir veritabanı varsa yeni bir isim seç ve aynı ismi `DB_NAME` alanına yaz.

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

Veritabanı bağlantısı `server/database/knex.ts` dosyasında Knex ile yapılandırılır. API işlemleri Query Builder metotlarını, ilk kurulum ise `database/setup.js` içindeki Schema Builder ve seed metotlarını kullanır. SQL dosyaları önceki şema ve başlangıç verilerinin belgelenmesi için saklanır.

- [Müşteri menüsü](http://localhost:3000/) ve [personel girişi](http://localhost:3000/giris)
- Garson hesabı `ayseyilmaz@menumind.local`
- Yönetici hesabı `denizkaya@menumind.local`

İlk sipariş için yönetici panelinde **Masalar → QR görüntüle** üzerinden bir masa bağlantısı aç. Yönetici paneli localhost üzerinden açıldığında QR kodu bilgisayarın yerel ağ adresini otomatik kullanır (varsa Wi-Fi önceliklidir). Telefon aynı ağa bağlı olmalıdır. Farklı bir erişim adresi kullanmak için `server/.env` dosyasında `QR_BASE_URL` tanımlanabilir.

## Proje Amacı

Müşterilerin restoran menüsünde damak zevklerine, beslenme tercihlerine ve alerjen bilgilerine uygun seçim yapmasına yardımcı olmak.

## API Dokümantasyonu

[MenuMind API dokümantasyonu](docs/api.md) tüm API uç noktalarını, HTTP metotlarını, erişim yetkilerini, istek ve yanıt biçimlerini, durum kodlarını ve örnek işlemleri açıklar.

## Test ve Hata Yönetimi

[MenuMind test raporu](docs/test-raporu.md) gerçekleştirilen temel işlev, veri doğrulama, güvenlik ve sipariş-ödeme kontrollerinin beklenen ve gözlenen sonuçlarını içerir.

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
