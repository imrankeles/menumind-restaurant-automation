# MenuMind

Yapay zekâ destekli restoran menü asistanı ve garson otomasyonu.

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
