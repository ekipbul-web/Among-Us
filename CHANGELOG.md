# Kör Yörünge — Changelog

## 2.1.0 — Profesyonel arayüz ve davet akışı
- **Oda kur / Odaya katıl ayrıldı:** Ana ekranda iki net seçenek var; her biri kendi sayfasında açılır. Karışıklık yaratan ortak form kaldırıldı.
- **Davet bağlantısı doğrulama:** `/#KOD` bağlantısıyla gelen oyuncu için sunucu önce odayı doğrular (`POST /api/room-info`). Başarılıysa doğrudan yalnızca **Oyuncu adı** ve (oda şifreliyse) **Oda şifresi** alanları açılır. Geçersiz kod, dolu oda ve başlamış oyun için ayrı açıklayıcı ekranlar vardır.
- **Açık oda listesi:** "Odaya katıl" ekranında şifreli/şifresiz açık odalar listelenir (`GET /api/rooms`). Gizli odalar listelenmez.
- **Yeniden tasarlanan arayüz:** Tutarlı tasarım sistemi, SVG simgeler, yeni lobi, toplantı, oyun sonu ve HUD stilleri; telefon ve bilgisayar için duyarlı yerleşim.
- **Yeni lobi:** Davet bağlantısını kopyalama/paylaşma, oyuncu kartları, kapasite göstergesi, segmentli oyun ayarları, kurucu devri, oda şifresini değiştirme/kaldırma, lobi sohbeti, odadan ayrılma.
- **Ayarlar penceresi:** Efekt sesi aç/kapat ve seviye, titreşim, oyun içinden ayarlara ve odadan ayrılmaya erişim.
- **Şifre göster/gizle**, Enter ile gönderme, İstatistikleri sıfırlama.
- **PWA hazırlığı:** `manifest.webmanifest` ve simge; bağlantı önizlemesi için Open Graph etiketleri.
- **Bağlantı iyileştirmeleri:** Bağlantı koparsa üstte uyarı çubuğu; yeniden bağlanırken oda şifresi hatırlanır; sunucu yeniden başlarsa kullanıcı takılı kalmaz, açıklayıcı ekrana döner.

### Düzeltilen hatalar
- Masaüstünde ad ve sohbet alanlarına **boşluk yazılamıyordu** (oyun tuşu yakalaması yazı alanlarını da engelliyordu).
- Oda şifreli kurulduğunda, bağlantı kopup yeniden bağlanırken şifre gönderilmediği için odaya dönülemiyordu.
- Bildirim (toast) animasyonu ekranda kayıyordu; profil önizleme tuvali yanlış konumlanabiliyordu.
- Odadan ayrılan oyuncunun tamamlanamayan görevleri mürettebatın görev çubuğunu doldurmasını engelliyordu.
- `index.html` önbelleğe alındığı için güncelleme sonrası eski sürüm görünebiliyordu (HTML artık `no-cache`).

## 2.0.0
- Şifre korumalı odalar (scrypt + salt ile saklanan parola özeti).
- Açık/gizli oda seçimi ve 4/6/8/10 oyuncu kapasitesi.
- Kurucu ayarlarından oyuncu kapasitesi, görev sayısı ve görünürlük ayarı.
- 15 görev noktası.
- İletişim sabotajı ve panelden onarım.
- Kapı kilitleme sabotajı ve panelden erken açma.
- Yerel arkadaş listesi ve yerel kariyer istatistikleri.
- Önceki WebRTC yakınlık sesi, akustik duvar zayıflatması, reaktör ve ışık sabotajları korundu.

## Bilinen sınırlar
- Arkadaşlar ve kariyer istatistikleri cihazın tarayıcı depolamasında tutulur; hesaplar arası eşitleme yoktur.
- Oda/oyun state'i RAM'dedir; ücretsiz Render servisi uykuya geçtiğinde veya yeniden başlatıldığında odalar kaybolabilir.
- WebRTC için STUN kullanılır. Bazı ağlarda TURN gerekebilir.
