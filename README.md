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
