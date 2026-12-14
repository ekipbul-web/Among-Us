# Değişiklik günlüğü

## 2.6.0 — Roller, topluluk ve hesap özellikleri

- Beş özel mürettebat rolü ve temel rol yetenekleri eklendi.
- Hayalet görevleri, hızlı sohbet ve emote genişletmesi eklendi.
- Hesap liderlik tablosu, maç geçmişi ve XP sezon mağazası API/UI eklendi.
- Oyuncu/hata raporlama formu ve kalıcı rapor kaydı eklendi.
- Coturn shared-secret tabanlı kısa ömürlü TURN credential ve isteğe bağlı Sentry entegrasyonu eklendi.
- Service worker cache sürümü güncellendi.
- Harita seçimi, botlar, replay, tam yerelleştirme ve moderasyon paneli bu sürümde tamamlanmadı.

## 2.5.0 — PWA ve erişilebilirlik temeli

- PWA manifesti PNG 192/512 ikonlarla güncellendi.
- Service worker eklendi: uygulama kabuğu ve statik varlıklar çevrimdışı açılış için önbelleğe alınır; API ve Socket.IO istekleri önbelleğe alınmaz.
- Özellik merkezine adım adım öğretici eklendi.
- Büyük yazı ve yüksek kontrast seçenekleri yerel olarak saklanır.
- Ana ekrana yükleme istemi eklendi.
- Sağlık uç noktasının sürümü 2.5.0 olarak güncellendi.

## 2.4.1 — Online temel altyapı güncellemesi



- Hesap token'ı Socket.IO el sıkışmasına bağlandı. Hesaplı oyuncunun oda oturumu, profil adı ve maç katılımcısı sunucu tarafında ilişkilendiriliyor.
- Maç başlangıcında sunucu tarafından benzersiz maç kimliği oluşturuluyor. Maç bitince hesaplı oyuncuların oyun, galibiyet, rol, görev, etkisizleştirme ve XP istatistikleri sunucu sonucundan güncelleniyor; maç/oyuncu kayıt defteri tekrar yazımı engelliyor.
- Arkadaş ekleme doğrudan karşılıklı ekleme olmaktan çıkarıldı; istek gönderme, gelen isteği kabul/ret ve arkadaş silme akışları eklendi.
- Arkadaşlara oda daveti gönderme, çevrimiçiyse Socket.IO bildirimi ve çevrimdışıysa 10 dakikalık davet kutusu eklendi.
- Redis ile oda snapshot'ları (oyuncu/maç durumu, sahiplik anahtarları, yasaklılar) periyodik saklanıyor; servis yeniden başladığında odalar geri yükleniyor. Yeniden bağlanan oyuncular için 40 saniyelik toparlanma penceresi korunuyor.
- Presence anahtarları oda koduyla ayrıştırıldı; aynı oyuncu ID'sinin farklı odalarda çakışması önlendi.
- Güvenlik odasındaki konsoldan 20 saniyelik, dört bölgeli CCTV izleme paneli eklendi. Sunucu kamera görüntüsüne yalnızca yaşayan mürettebatın konsoldan erişmesine izin veriyor; sabotaj sırasında feed kapanıyor.
- Sürüm ve sağlık uç noktası 2.4.1 olarak güncellendi.

## Bilinen üretim sınırları

- Redis snapshot saklama/geri yükleme sağlar; bu sürüm çoklu Node instance arasında canlı oda sahipliği/işlem kilidi veya Socket.IO Redis adapter sağlamaz. Aynı Redis veritabanını kullanan birden fazla oyun sunucusu instance'ı ile yatay ölçekleme desteklenmiş sayılmaz. Tek oyun sunucusu instance'ı kullanın.
- Arkadaşların canlı çevrimiçi durumu tek instance içindeki socket bağlantılarından belirlenir. Davetler ayrıca Redis değil kalıcı storage inbox kaydına yazılır; çevrimdışı davetler girişte alınabilir.
- Maç sonuçları Supabase veya yerel storage adapter'ına yazılır. Üretimde Supabase kullanın; yerel JSON dosyası ephemeral host üzerinde kalıcı değildir.
- Gerçek cihazlarda Android/WebRTC ve ağ testi bu teslimat ortamında yapılamadı. TURN servisi gerektiren NAT koşullarını ayrıca test edin.


## V2.7.0

- Oda kurma/lobi ayarlarına 3 görsel harita teması ve 0–4 sunucu botu seçimi eklendi.
- Botlar görev rotasına yönelir, sabotajcı botlar yakındaki insan oyuncuları avlar ve toplantılarda oy kullanır.
- Maç başına saniyelik durum kareleri kaydedilir; katılımcı hesaplar 2D tekrar oynatımını açabilir.
- EN/TR dil seçimi ve dinamik metin sözlüğü, renk körlüğü paleti eklendi.
- ADMIN_TOKEN korumalı moderasyon rapor kuyruğu ve `public/admin.html` paneli eklendi.
- Satın alınan kozmetiklerin kuşanılması profile bağlandı; Aurora izi, Yörünge tacı ve Bulutsu kıyafeti görünüm verisine uygulanır.
- PWA cache anahtarı ve sürüm 2.7.0 olarak yenilendi.
- Sınırlar: harita seçenekleri aynı geometriyi paylaşır; AI temel davranışlıdır; EN/TR sözlüğü henüz tüm metinleri kapsamıyor; replay ses kaydı değildir.

## V2.8.0 — 2026-12-14

- Replaced the three map presets with separate room/corridor geometry, map-specific task locations, spawn/meeting/panel positions, vents, and server collision validation.
- Added a bounded A* grid pathfinder for bot navigation, waypoint caching, nearest-target hunting, task routing, and crew threat evasion.
- Expanded the EN dictionary for map names, role/action labels, task names, account flows, and common game states; map room labels now follow the selected language.
- Added authenticated player appeal submission/history and moderation review workflows.
- Added administrator warning, mute, and ban sanctions with bounded durations, expiry handling, ban enforcement at room entry, and mute enforcement for chat.
- Rebuilt `/admin.html` with Reports, Appeals, and Sanctions sections.
- Added map reachability, A*, appeal, sanction, and client integration smoke tests.
