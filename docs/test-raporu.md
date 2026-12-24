# MenuMind Test ve Hata Yönetimi Raporu

## 1. Testin amacı ve kapsamı

MenuMind sistemindeki temel müşteri, garson ve yönetici işlemlerinin, veritabanı ile API iletişiminin, hatalı veri girişlerinin ve güvenlik kontrollerinin doğrulanması amaçlandı. Bu rapor sıfırdan kurulum, Knex geçişi, modüler backend ve güvenlik düzenlemesinden sonra gerçekleşen testlerin sonuçlarını içerir.

## 2. Test ortamı ve yöntemi

- İşletim sistemi: Windows.
- Sunucu: Node.js 22, Express.js ve Knex Query Builder.
- Veritabanı: PostgreSQL 18; ayrı, geçici test veritabanı.
- Test yöntemi: Node.js `fetch` ve `assert` ile HTTP istekleri gönderildi, JSON yanıtları ve gerekli veritabanı kayıtları kontrol edildi.
- Demo verileri: 34 ürün, 3 mutfak, 6 masa, bir garson ve bir yönetici hesabı.
- Test edilen son güvenlik düzenlemesinde istekler oturum çerezi ve CSRF tokeni ile gerçekleştirildi.

Test işlemleri mevcut restoran verilerinden ayrı bir test veritabanında gerçekleştirildi. Test senaryolarının tamamı ilgili API uç noktaları üzerinden çalıştırıldı; tarayıcıda yapılan görsel kontroller ayrıca değerlendirilir. Aşağıda yer alan **Başarılı** sonuçları gözlenen test çıktılarıdır.

## 3. Temel işlev ve entegrasyon testleri

| ID | Test senaryosu | Beklenen sonuç | Gözlenen sonuç | Durum |
|---|---|---|---|---|
| T01 | Boş veritabanında kurulum | Şema, örnek veriler ve personel hesapları oluşur. | Kurulum komutları başarılı; 34 ürün, 3 mutfak ve 6 masa listelendi, iki personel hesabıyla giriş yapıldı. | Başarılı |
| T02 | Dolu veritabanında kurulum komutu | Mevcut tablolar korunur, yeniden kurulum reddedilir. | İkinci kurulum komutu hata koduyla durdu. | Başarılı |
| T03 | PostgreSQL ve API bağlantısı | Veritabanı kontrolleri ile menü uçları yanıt verir. | `/api/database-check` ve `/api/menu` başarılı yanıt döndürdü. | Başarılı |
| T04 | Garson ve yönetici girişi | Doğru hesap ve rol bilgisi döner. | İki demo personel hesabı doğrulandı. | Başarılı |
| T05 | Masa QR görseli ve doğrulama | Geçerli QR bağlantısı doğru masayı getirir. | PNG QR görseli oluşturuldu, iki masanın tokenleri farklı ve token sorgusunda doğru masa numarası döndü. | Başarılı |
| T06 | Kampanyalı ürün fiyatı | %10 indirim 180 TL fiyatı 162 TL'ye düşürür. | Menü API'sinde 162 TL görüldü. | Başarılı |
| T07 | Güncel olmayan sepet fiyatı | Fiyat değişmişse sipariş reddedilir. | HTTP 409 döndü. | Başarılı |
| T08 | Sipariş oluşturma | Sipariş doğru masa ve fiyatla kaydedilir. | HTTP 201, durum yeni, iki ürün tutarı 324 TL; diğer masada sipariş görülmedi. | Başarılı |
| T09 | Garson ve müşteri sipariş takibi | Garson siparişi görür, durum güncellenir. | Hazırlanıyor, hazır ve teslim edildi geçişleri uygulandı; müşteri sorgusunda teslim edildi görüldü. | Başarılı |
| T10 | Hesap isteme | Teslim edilen siparişler hesapta, tutar doğru görünür. | Hesapta ilk sipariş için 324 TL görüldü. | Başarılı |
| T11 | Tahsil edilmemiş ciro | Ödemeden önce bekleyen tutar 324 TL, tahsilat sıfır olmalıdır. | Yönetici özet API'si bu değerleri döndürdü. | Başarılı |
| T12 | Demo ödeme | Ödeme kaydı oluşturulur ve tutar rapora yansır. | HTTP 200; veritabanında 324 TL, ödeme durumu ödendi; raporda 324 TL. | Başarılı |
| T13 | Kısmi masa hesabı ve masa kapatma | Açık sipariş varken masa dolu, son ödeme sonrası boş olmalıdır. | İlk 324 TL ödemeden sonra masa dolu, ikinci 162 TL ödemeden sonra boş oldu; ciro 486 TL ve iki ödeme kaydı görüldü. | Başarılı |
| T14 | Ürün oluşturma | Ürün veritabanına kaydedilir. | HTTP 201, oluşturulan ürün kimliği döndü. | Başarılı |
| T15 | Ürün listeleme ve düzenleme | Düzenlenen ürün ve alerjen ilişkileri güncellenir. | Yeni ürün adı, 140 TL fiyat ve doğru alerjen ID'si listelendi. | Başarılı |
| T16 | Ürünü menüden kaldırma ve yeniden açma | Satışa kapatılan ürün müşteri menüsünden çıkar, tekrar açılınca görünür. | DELETE ve PATCH işlemleri sonrasında menü API'sindeki görünürlük doğru değişti. | Başarılı |
| T17 | Kampanyayı pasifleştirme | Kampanya aktif listesinden çıkar. | Kampanya durum güncellemesi sonrası aktif kampanya sorgusu null döndü. | Başarılı |
| T18 | Masa ekleme ve kapasite güncelleme | Yeni masa ve benzersiz QR oluşur; kapasite değişir. | 99 numaralı test masası oluştu ve kapasite 2'den 4'e güncellendi. | Başarılı |
| T19 | Personel hesabı oluşturma | Personel veritabanına eklenir ve listelenir. | HTTP 201, yeni test personeli yönetici listesinde görüldü. | Başarılı |
| T20 | Oturum kapatma | Oturum sonlanır ve korunan API erişimine izin verilmez. | Kullanıcı sorgusu null, yönetici paneli isteği HTTP 401 döndü. | Başarılı |

## 4. Hatalı veri girişleri ve hata yönetimi

| ID | Test senaryosu | Beklenen sonuç | Gözlenen sonuç | Durum |
|---|---|---|---|---|
| T21 | QR tokeni olmadan sipariş | İşlem reddedilir. | HTTP 400. | Başarılı |
| T22 | Geçersiz QR biçimi | Hatalı sorgu veritabanına ulaşmadan reddedilir. | HTTP 400. | Başarılı |
| T23 | Sipariş kaleminde geçersiz veri (null) | Sipariş oluşturulmaz. | HTTP 400. | Başarılı |
| T24 | Boş hesap isteme | Teslim edilmiş/hesap istenmiş sipariş yoksa işlem reddedilir. | HTTP 400. | Başarılı |
| T25 | Hatalı demo CVV | Ödeme kaydı oluşmaz. | HTTP 400, raporda ödeme sayısı sıfır. | Başarılı |
| T26 | Aynı hesabı tekrar ödeme | Tekrarlanan ödeme reddedilir. | HTTP 400; ödeme sayısı artmadı. | Başarılı |
| T27 | Ürün adı 120 karakterden uzun | Hatalı girdi reddedilir. | HTTP 400. | Başarılı |
| T28 | Var olmayan kategori ID ile ürün ekleme | İlişki hatası kontrollü biçimde yönetilir. | HTTP 400. | Başarılı |
| T29 | Geçersiz kampanya tarihi | Takvimde olmayan tarih reddedilir. | HTTP 400. | Başarılı |
| T30 | Negatif masa kapasitesi | Kayıt oluşturulmaz. | HTTP 400. | Başarılı |
| T31 | Geçersiz yapay zekâ mesajı (nesne) | Metin olmayan girdi reddedilir. | HTTP 400. | Başarılı |
| T32 | Geçersiz e-posta biçimi | Giriş isteği reddedilir. | HTTP 400. | Başarılı |
| T33 | Yapay zekâ anahtarı yapılandırılmadan istek gönderme | Uygulama çalışmaya devam eder; ilgili servis kullanılamıyor yanıtı verir. | HTTP 503, diğer API işlemleri başarılı. | Başarılı |

## 5. Güvenlik testleri

| ID | Test senaryosu | Beklenen sonuç | Gözlenen sonuç | Durum |
|---|---|---|---|---|
| T34 | Garsonun yönetici raporuna erişmesi | Rol yetkisi olmayan istek reddedilir. | HTTP 403. | Başarılı |
| T35 | CSRF tokeni olmayan giriş isteği | Güvenlik kontrolü işlemi engeller. | HTTP 403. | Başarılı |
| T36 | Yeni oturumda eski CSRF tokeni kullanımı | Eski token geçersiz kabul edilir. | HTTP 403. | Başarılı |
| T37 | Yetkisiz farklı kaynaktan API isteği | CORS politikası isteği reddeder. | HTTP 403, izin veren CORS başlığı bulunmadı. | Başarılı |
| T38 | Uygulamanın kendi kaynağından API isteği | İstek kabul edilir. | Doğru Access-Control-Allow-Origin başlığı döndü. | Başarılı |
| T39 | HTTP güvenlik başlıkları | CSP ve X-Frame-Options başlıkları mevcut olmalıdır. | CSP ve X-Frame-Options DENY yanıt başlıklarında doğrulandı. | Başarılı |
| T40 | Başarılı girişte oturum yenileme | Oturum kimliği değişir ve eski oturum geçersiz kalır. | Yeni çerez farklı, eski oturum için kullanıcı null döndü. | Başarılı |
| T41 | Tekrarlanan hatalı girişler | Beş hatalı deneme sonrası giriş sınırlandırılır. | İlk beş istek HTTP 401, altıncı istek HTTP 429 döndü. | Başarılı |

## 6. Örnek uçtan uca ödeme senaryosu

| Aşama | Test verisi | Gözlenen tutar |
|---|---|---:|
| İlk ürün fiyatı | Miso Çorbası | 180 TL |
| Kampanya | %10 indirim | 162 TL |
| Sipariş | 2 adet ürün | 324 TL |
| Hesap | Teslim edilmiş ilk sipariş | 324 TL |
| Ödeme kaydı | İlk demo ödeme | 324 TL |
| Yönetici raporu | İlk tahsilat | 324 TL |
| İkinci ödeme | 1 adet ürün | 162 TL |
| Toplam tahsilat | 2 başarılı ödeme | 486 TL |

Bu senaryoda siparişin doğru masaya bağlanması, kampanyanın sunucu tarafından hesaplanması, ödeme kaydının veritabanında oluşması ve satış raporunun tutarlı kalması API ve PostgreSQL üzerinden doğrulandı.

## 7. Test değerlendirmesi

- Bu raporda 41 başarılı kontrol kaydı listelenmiştir. Bir test akışı birden fazla kontrol içerebilir.
- Testler sırasında geçersiz girişlerde uygun HTTP yanıtlarının gönderildiği ve ilgili kayıtların oluşturulmasının engellendiği gözlemlendi.
- Knex Query Builder'a geçişten sonra önceki SQL şemasıyla oluşturulan ayrı test veritabanındaki 486 TL tahsilat verisi de yeni sunucuyla okunabildi.
- HTML düzenlemesinden sonra ödeme ve sipariş takip öğelerinin tek bir body etiketi içinde bulunduğu otomatik olarak kontrol edildi.

### Tamamlanmamış veya kapsam dışı testler

| Senaryo | Durum |
|---|---|
| Telefon kamerasıyla fiziksel QR okutma | Henüz uçtan uca doğrulanmadı. |
| Son sürümde mobil, tablet ve farklı tarayıcılarda ayrıntılı görsel kontrol | Henüz sistematik olarak doğrulanmadı. |
| Son güvenlik düzenlemesinden sonra tarayıcı üzerinden butonlara basarak tam sipariş akışı | API düzeyi başarılı; tarayıcı düzeyi ayrıca doğrulanmadı. |
| Son güvenlik testinde canlı OpenAI öneri isteği | API anahtarı olmadan servis hata davranışı test edildi; canlı öneri isteği gönderilmedi. |
| Docker Compose ile canlı uçtan uca kurulum | Compose yapılandırması kontrol edildi; canlı Docker testi sonraya bırakıldı. |

API uç noktalarının giriş ve yanıt örnekleri [API dokümantasyonunda](api.md) yer almaktadır.

