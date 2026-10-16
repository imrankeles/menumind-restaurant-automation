# MenuMind Gereksinim Analizi

## Proje Amaci

MenuMind, müşterilerin bilmedikleri restoran menulerinde damak zevklerine, beslenme tercihlerine ve kacinmak istedikleri iceriklere gore uygun yemek secmesine yardimci olan web tabanli bir restoran otomasyonudur.

## Problem

Restoranlarda müşteriler bilmedikleri yemek isimleri, içerikler ve alerjenler nedeniyle seçim yapmakta zorlanabilir. Garsonlar ise masa durumunu, siparişleri ve müşteri tercihlerini aynı anda takip etmekte zorlanabilir.

## Cozum

Sistem, müşteriye restoranın kendi menüsündeki ürünler arasından yapay zeka destekli öneriler sunacaktır. Garson; masaların boş veya dolu durumunu, açık siparişleri ve aktif indirimleri takip edecektir. Yönetici ise menüyü, ürünleri, kullanıcıları ve raporları yönetecektir.

## Kullanici Rolleri

### Musteri

- Menü ürünlerini görüntüler.
- Ürünlerin içerik, alerjen, fiyat ve açıklama bilgilerini inceler.
- Tercihlerine göre yemek ve içecek önerisi alır.
- Yemek sonrasında ürünlere puan ve yorum bırakır.
- Önceki beğenilerine göre kişiselleştirilmiş öneriler görür.

### Garson

- Masaların boş veya dolu durumunu takip eder.
- Müşterinin seçtiği ürünleri sipariş olarak sisteme kaydeder.
- Açık siparişleri görüntüler ve günceller.
- Hesabı kapatır ve masayı tekrar boş duruma getirir.
- Müşterinin aktif indirim hakkını görüntüler ve uygular.

### Yonetici

- Kategori ve ürünleri yönetir.
- Ürünlerin içerik, alerjen ve fiyat bilgilerini düzenler.
- Garson hesaplarını yönetir.
- Masa, sipariş, yorum ve indirim bilgilerini görüntüler.
- Temel satış ve ürün beğeni raporlarını inceler.

## Temel Fonksiyonlar

- Kullanıcı kayıt ve giriş sistemi
- Rol bazlı yetkilendirme
- Menü ve kategori yönetimi
- Yapay zeka destekli menü önerisi
- Masa durum takibi
- Garson üzerinden sipariş oluşturma ve güncelleme
- Müşteri yorum ve puan sistemi
- Sadakat ve indirim yönetimi
- Yönetici raporları

## Proje Sinirlari

- Müşteri uygulama üzerinden doğrudan sipariş vermez.
- Gerçek ödeme altyapısı kullanılmaz.
- Sistem yalnızca restoranın kendi menüsündeki ürünleri önerir.
- Alerjen bilgileri için müşteri restoran personeline danışmalıdır.