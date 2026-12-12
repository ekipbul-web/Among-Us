# Kör Yörünge — Socket.IO Backend

Bu sürüm PeerJS oda/kurucu bağlantısını kaldırır. Oda ve oyun durumu Node.js sunucusunda tutulur; tüm oyuncular aynı Socket.IO sunucusuna bağlanır. Oyun başlatma, hareket doğrulama, görevler, öldürme, toplantı ve oylama sunucuda yürütülür.

## Gereksinimler
- Node.js 20 veya üzeri
- npm

## Yerelde çalıştırma
```bash
npm install
npm start
```
Tarayıcıda `http://localhost:3000` adresini aç. `/health` adresi sunucu durumunu verir.

## Ücretsiz Render kurulumu (telefonla da yapılabilir)
1. Bu klasörün içeriğini GitHub deposunun kök dizinine yükle.
2. Render Dashboard → **New** → **Web Service** → GitHub deposunu seç.
3. Runtime: **Node**; Build Command: `npm install`; Start Command: `npm start`.
4. Plan: **Free**; deploy et.
5. Render'ın verdiği `https://...onrender.com` adresini aç. Oyun ve backend aynı adresten çalışır; ayrıca API URL'si girmen gerekmez.

`render.yaml` Render Blueprint kullanımı için ayarlıdır; elle kurulumda yukarıdaki alanları doldurman yeterli.

## Ücretsiz planın önemli sınırları
- Render Free servisleri 15 dakika boyunca gelen HTTP/WebSocket trafiği olmazsa uykuya geçebilir; tekrar açılması yaklaşık bir dakika sürebilir.
- Aylık 750 ücretsiz instance saati vardır; servis yeniden başlatılabilir.
- Odalar RAM'de tutulur. Sunucu uyursa, yeniden başlarsa veya yeniden deploy edilirse açık odalar ve oyun ilerlemesi kaybolur.
- Ücretsiz deneme ve küçük arkadaş grupları için uygundur; kesintisiz/rekabetçi üretim ortamı garantisi değildir.

## Yeni (v1.1)
- **Bağlantı toleransı:** Bağlantısı kopan oyuncu 40 sn içinde aynı cihazla dönerse oyuna kaldığı yerden devam eder (lobide 📴 işareti).
- **Hayalet görevleri:** Ölen mürettebat görevlerini tamamlayabilir (önceden sunucu reddediyordu, görev çubuğu dolmayabiliyordu).
- **Kurucu ayarları:** Sabotajcı sayısı (otomatik/1/2), etkisizleştirme bekleme süresi, toplantı süresi.
- **Oyuncu çıkarma:** Kurucu lobide oyuncuyu atabilir (aynı odaya geri giremez).
- **Oy dökümü:** Toplantı sonucunda kimin kaç oy aldığı gösterilir.
- **Adil rastgelelik:** Rol/görev dağıtımı Fisher-Yates + crypto ile yapılır; hedef olarak en yakın oyuncu seçilir.
- **Güvenlik:** Oda kurma hız sınırı (IP başına 5/dk), katılma hız sınırı, isim temizleme, düzgün SIGTERM kapanışı.

## Yeni (v1.2)
- **Reaktör sabotajı:** Sabotajcı reaktörü kritik hale getirir; 35 sn içinde Motor ve Köprü'deki panelleri iki farklı oyuncu aynı anda tutmazsa sabotajcılar kazanır. Reaktör/ışık sırasında toplantı çağrılamaz.
- **Emote:** Oyun içinde 😀 butonuyla 6 hızlı ifade; yakındaki oyuncular baş üstünde görür.
- **Skor tablosu:** Oda içinde galibiyet/oyun, öldürme ve görev sayıları (lobi + oyun sonu).
- **Hız ayarı:** Kurucu ×0.8 / ×1 / ×1.25 seçebilir (sunucu hız denetimi buna göre ölçeklenir).
- **Karakter:** 6 şapka, 5 vizör rengi, sırt çantası, ana ekranda canlı önizleme.

## Oyun sınırları
- Oda başına 3–10 oyuncu.
- Host/kurucu bağlantısı kesilirse sunucu mevcut bağlı oyunculardan yeni kurucu seçer.
- Oyun state'i sunucu belleğindedir; kalıcı hesap/veritabanı sistemi bu pakete dahil değildir.

## Ses sistemi (v1.3)
- `public/audio/role-reveal.mp3`: Tur başladığında rol ekranında çalar.
- `public/audio/sabotage-alarm.mp3`: Reaktör sabotajı başlatıldığında tüm oyuncularda çalar.
- `public/audio/kill.mp3`: Öldüren oyuncuda ve etkisiz hale getirilen oyuncuda çalar.
- Oyun içindeki 🔊/🔇 düğmesi eklenen ses dosyalarını da kontrol eder.
- İki kez yüklenen aynı sabotaj alarmı dosyasının kopyası pakete eklenmedi.


## Yeni (v1.4)
- **Kritik çok oyunculu hareket hatası düzeltildi:** `gameAction` olayında oyuncu kimliği yanlış socket alanından okunuyordu (`id` yerine `playerId`). Bu nedenle sunucu hareket (`pos`) ve diğer oyun eylemlerini sessizce yok sayıyordu.
- Sunucu artık doğrulanmış `roomCode` + `playerId` üzerinden hareketleri işler; 100 ms oyun durumu yayınında diğer oyuncuların güncel konumları gönderilir.
- Bu düzeltme, istemcinin sunucudan sürekli eski konum alıp 180 birimlik eşik aşılınca başlangıç konumuna geri sıçramasına neden olan durumu da giderir.


## v1.5 — Oyun içi sesli konuşma

- WebRTC üzerinden oda içi gerçek zamanlı ses aktarımı.
- Bas-Konuş: mobilde mikrofon düğmesine basılı tut; masaüstünde `V` tuşunu basılı tut.
- İlk kullanımda tarayıcı mikrofon izni ister. Mikrofon yalnızca basılı tutulurken gönderim yapar.
- Sağdaki hoparlör düğmesi gelen sesleri sessize alır/açar.
- Socket.IO sinyalleşmesi yalnızca aynı odadaki doğrulanmış oyuncular arasında iletilir.
- HTTPS gerekir (Render varsayılan alan adında HTTPS sağlar). Tarayıcıda mikrofon izni verilmelidir.
- STUN ile doğrudan bağlantı denenir. Bazı mobil/veri ağı/NAT koşullarında TURN sunucusu gerekebilir; bu sürümde ücretli TURN hizmeti eklenmemiştir.


## v1.6 — Yakınlık ses sistemi ve bağlantı iyileştirmeleri
- **Yakınlık sesi:** Oyun sırasında sunucu, gerçek oyuncu konumlarından her dinleyici için yalnızca ses seviyesi katsayısı hesaplar; gizli oyuncu koordinatlarını istemciye açmaz. Yaklaşık 120 oyun birimine kadar ses tam, 560 birimden sonra sessiz; aradaki mesafede kademeli azalır.
- **Toplantı:** Toplantı aşamasında oda içindeki sesler tam seviyededir.
- **Bağlantı:** Socket.IO yeniden bağlanma denemeleri sınırsız ve artan bekleme aralıklıdır; bağlantı geri geldiğinde mevcut cihaz anahtarıyla odaya yeniden katılmayı dener.
- **Sunucu yükü:** Oyun mantığı 100 ms aralıkta işlerken istemcilere durum paketleri en fazla yaklaşık 6–7 kez/sn gönderilir. Hareket istemcide yumuşatılarak çizilir.
- **Hata izolasyonu:** Tek bir odanın beklenmeyen tick hatası tüm Node sürecini düşürmesin diye oda döngüsü korumalıdır. HTTP keep-alive ve Socket.IO ping zaman aşımı değerleri mobil bağlantılara daha toleranslı hale getirildi.

### Render bağlantı notu
Render Free planında servis boşta kaldığında uykuya geçebilir ve ilk istek gecikebilir. Bu, kodla tamamen kaldırılamayan platform sınırıdır. UptimeRobot gibi harici bir izleme servisine `https://SENIN-ADRESIN.onrender.com/health` adresini 5 dakikada bir kontrol ettirebilirsin; bu, servisi uyandırmaya yardımcı olur ancak ücretsiz plan için kesintisiz çalışma garantisi vermez. Oda verileri RAM'de olduğundan gerçek sunucu yeniden başlatılırsa mevcut oyun odaları kaybolabilir.


## v1.7 — Akustik, kararlılık ve performans
- **Duvar/koridor ses geçirgenliği:** Sunucu, oyuncular arasındaki ses ışınını harita yürünebilir alanlarına göre örnekler. Görüş hattı duvar/boşluk kesitlerinden geçiyorsa ses seviyesi düşer; birden fazla engelde daha fazla azalır. Açık koridorlardan geçen ses daha az etkilenir.
- **Yumuşak ses geçişi:** İstemci ses seviyesini aniden değiştirmek yerine kareler arasında yumuşatır; mesafe ve duvar etkisi daha doğal duyulur.
- **Akustik hesap önbelleği:** Aynı oda anlık görüntüsünde oyuncu çiftinin akustik hesabı tekrar kullanılabilir; her durum yayınında önbellek yenilenir.
- **Tek zamanlayıcı:** Her oda için ayrı 100 ms zamanlayıcı oluşturmak yerine odalar tek ortak oyun döngüsünde işlenir. Oda hataları izole edilmeye devam eder.
- **Sağlık kontrolü:** `/health` artık uptime, aktif oda/oyuncu sayısı ve yaklaşık heap belleği döndürür.
- **HTTP güvenlik/önbellek başlıkları:** Gereksiz Express imzası kapatıldı; temel güvenlik başlıkları ve statik dosya ETag/önbelleklemesi eklendi.

### Ses davranışı notu
Duvar etkisi, mevcut haritanın oda ve koridor yürünebilir alanlarından türetilir. Gerçek 3B duvar materyali/kapı animasyonu bulunmadığı için fiziksel akustik simülasyon değildir; harita geometrisine dayalı oyun içi ses zayıflatmasıdır.


## v2.0 — Sosyal sistemler, özel odalar ve yeni sabotajlar
- Oda kurarken açık/gizli oda seçimi, isteğe bağlı parola ve 4/6/8/10 oyuncu kapasitesi.
- Odaya girişte parola sunucuda salt + scrypt özetiyle doğrulanır; parola oyun durumunda açık olarak yayınlanmaz.
- Kurucu lobide oyuncu kapasitesi, görev sayısı (4/5/6) ve oda görünürlüğünü değiştirebilir.
- 15 görev noktası ve ek görev çeşitleri.
- İletişim sabotajı: mürettebat elektrik panelinde onarabilir.
- Kapı kilitleme sabotajı: süreli acil durum; panelden erken açılabilir.
- Cihazda saklanan arkadaş listesi ve kariyer istatistik ekranı.
- Eski yakınlık sesi, duvar/koridor ses zayıflatması, WebRTC bas-konuş, toplantı ve reaktör sistemi korunmuştur.

### v2.0 notları ve sınırlar
- Arkadaş listesi bu sürümde cihazın yerel depolamasında tutulur; hesaplar arası çevrimiçi arkadaş eşitlemesi/DM sistemi değildir.
- Kariyer istatistikleri de cihazda tutulur; sunucu belleğindeki oda skorları ayrı kalır. Tarayıcı verisi silinirse yerel kayıtlar sıfırlanır.
- Oda ve oyun verileri RAM'de olduğundan Render yeniden başlatıldığında aktif odalar kapanır.


## v2.1 — Profesyonel arayüz, davet doğrulama, açık odalar
- Ana ekran artık **Oda kur** ve **Odaya katıl** olarak ayrı akışlara bölünür.
- **Davet bağlantısı** (`https://SENIN-ADRESIN.onrender.com/#ABC123`): sayfa açılınca kod sunucuda doğrulanır. Başarılıysa oyuncunun karşısına yalnızca ad ve (gerekirse) oda şifresi alanları çıkar. Kod hatalı, oda dolu veya oyun başlamışsa nedenini anlatan bir ekran gösterilir.
- Sunucu yeni uçlar: `POST /api/room-info` (kod doğrulama; IP başına dakikada 40 istek) ve `GET /api/rooms` (açık oda listesi). Gizli odalar listelenmez; şifreler hiçbir zaman istemciye gönderilmez.
- Yeni socket olayları: `lobbyChat`, `transferHost`, `leaveRoom`.
- Yeni lobi arayüzü: bağlantı paylaşımı, kurucu devri, oda şifresini değiştirme/kaldırma, lobi sohbeti, ayar düğmeleri.
- Ayarlar: efekt sesi, ses seviyesi, titreşim (cihazda saklanır).
- `public/manifest.webmanifest` ve `public/icon.svg` ile ana ekrana eklenebilir uygulama görünümü.

### Not
Davet bağlantısı doğrulaması sunucuda çalıştığı için Render ücretsiz planda sunucu uykudaysa ilk açılışta "Sunucu uyanıyor…" mesajı görünür; bu normaldir ve yaklaşık bir dakika sürebilir.
