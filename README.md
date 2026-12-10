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

## Oyun sınırları
- Oda başına 3–10 oyuncu.
- Host/kurucu bağlantısı kesilirse sunucu mevcut bağlı oyunculardan yeni kurucu seçer.
- Oyun state'i sunucu belleğindedir; kalıcı hesap/veritabanı sistemi bu pakete dahil değildir.
