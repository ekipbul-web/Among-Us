# KÖR YÖRÜNGE V2.4.1 — Online altyapı güncellemesi

Node.js 20+, Express, Socket.IO, Canvas ve WebRTC tabanlı çevrimiçi sosyal çıkarım oyunu. V2.3 istemci, harita, karakter görünümü, görevler, sabotajlar ve oda oyun kuralları korunmuştur.

## V2.4.1 değişiklikleri

- Hesap tokenları gerçek Socket.IO oturumlarına bağlanır; hesaplı oyuncuların maç kimliği ve sunucu doğrulamalı maç sonuçları hesap istatistiklerine yazılır.
- Arkadaşlık isteği gönderme/kabul/ret, arkadaş silme, anlık oda daveti ve çevrimdışı davet kutusu eklendi.
- Redis oda snapshot saklama/geri yükleme, oda bazlı presence anahtarları ve 40 saniyelik yeniden bağlanma toparlanması eklendi.
- Güvenlik konsolundan erişilen dört bölgeli CCTV izleme paneli eklendi; erişim ve kamera kesintisi sunucuda doğrulanır.
- Sürüm 2.4.1.

## V2.4.0 temel değişiklikleri

- Sürüm 2.4.0; mevcut oyun döngüsü ve istemci görünümü korunur.
- `AUTH_SECRET` production ortamında zorunludur (en az 32 karakter); yerel geliştirme için yalnızca development fallback vardır.
- Login parola karşılaştırması hatalı/bozuk hash verilerinde güvenli biçimde başarısız olur.
- Supabase Storage, güncel `SUPABASE_SECRET_KEY` ve geriye dönük `SUPABASE_SERVICE_ROLE_KEY` değişkenlerini destekler.
- (2.4.0 davranışı; 2.4.1'de güncellendi.) İstemci stats endpoint'i kapalıdır; 2.4.1'de maç sonucu sunucudan hesap istatistiklerine yazılır.
- `/api/rtc-config` STUN ve isteğe bağlı TURN yapılandırmasını sunar. TURN olmadan her NAT/ağ kombinasyonunda ses garantisi yoktur.
- 2.4.0'da eklenen Redis presence/health desteği 2.4.1'de oda snapshot ve geri yükleme ile genişletildi. Redis hesap veritabanı değildir.
- Socket.IO paket hız sınırı eklendi; mevcut oyun aksiyon sınırı korunur.
- 4 ve 10 Socket.IO istemcisiyle gerçek oda entegrasyon testi eklendi (bağımlılıklar kurulduğunda çalışır).
- Supabase migration, GitHub Actions CI, environment örneği ve hafif HTTP yük smoke testi eklendi.

## Yerel kurulum

```bash
npm install
cp .env.example .env
# .env içinde AUTH_SECRET değerini değiştir
npm start
```

Uygulama: `http://localhost:3000` — sağlık: `/health`.

## Supabase kurulumu

1. Supabase projesi oluşturun.
2. SQL Editor içinde `database/migrations/001_ky_records.sql` dosyasını çalıştırın.
3. Render Environment içine `SUPABASE_URL` ve yeni `SUPABASE_SECRET_KEY` girin. Eski projelerde geçici olarak `SUPABASE_SERVICE_ROLE_KEY` kullanılabilir.
4. Secret/service-role anahtarını asla tarayıcıya, GitHub'a veya loglara koymayın.
5. `/api/storage-status` ile aktif depolama modunu kontrol edin.

Eski `ky_records` tablosu korunur; kayıt anahtarları ve JSON payload yapısı değişmez.

## Redis kurulumu

1. Upstash Redis veya uyumlu Redis sağlayıcısında TLS bağlantı URL'si alın.
2. Render `REDIS_URL` değişkenini tanımlayın.
3. `/health` yanıtında `redis: ready` görünmesini doğrulayın.

Redis oda snapshot'larını, yeniden başlatma sonrası oda geri yüklemesini ve 45 saniyelik oda bazlı presence lease'lerini destekler. Bağlantısı kesilen oyuncular 40 saniyelik toparlanma penceresinde geri dönebilir. Bu dağıtım tek Node oyun sunucusu instance'ı varsayar; birden fazla instance ile yatay ölçekleme, dağıtık oda kilidi ve Socket.IO Redis adapter bu sürümde yoktur. Oda devamı için Redis bağlantısı aktif olmalıdır.

## TURN / WebRTC kurulumu

1. Metered veya başka bir TURN sağlayıcısından TURN URL, kullanıcı adı ve credential alın.
2. Render'a `TURN_URL`, `TURN_USERNAME`, `TURN_CREDENTIAL` ekleyin. `TURN_URL` virgülle ayrılmış birden fazla `turn:` / `turns:` URL içerebilir.
3. İstemci `/api/rtc-config` üzerinden ICE sunucularını alır.
4. Gerçek TURN kimlik bilgileriyle farklı mobil operatör ve Wi-Fi ağlarında test edin. Sadece Google STUN her ağda bağlantı sağlamaz.

Bu sürümde TURN credential'ları ortam değişkeninde statik tutulur; sağlayıcı API'sinden kısa ömürlü dinamik credential üretimi entegre değildir.

## Render dağıtımı

- GitHub deposuna yükleyin, Render'da Web Service oluşturun.
- Build: `npm install`; Start: `npm start`; Health path: `/health`.
- `render.yaml` başlangıç yapılandırmasını içerir. `AUTH_SECRET` ve Supabase/Redis/TURN değerlerini Dashboard > Environment'da tanımlayın.
- Ücretsiz Render servisleri boşta kalınca uyuyabilir; ilk istek gecikebilir. Ücretsiz plan kalıcı disk, kesintisiz çalışma veya yüksek eşzamanlılık garantisi vermez.
- Supabase ve Upstash ücretsiz kotaları/limitleri değişebilir; kullanım ve saklama limitlerini sağlayıcı panellerinden kontrol edin.

## Testler

```bash
npm test
npm run test:load
```

`npm test`, mevcut kaynak/storage testlerini ve `socket.io-client` kuruluysa 4/10 gerçek istemci entegrasyon testini çalıştırır. `test:load` 100 paralel health isteğiyle hafif smoke ölçümü yapar; profesyonel kapasite/load benchmark'ı değildir.

## Bilinen kapsam sınırları — tamamlandı olarak sunulmaz

- Redis snapshot'ları oda/maç durumunu yeniden başlatma sonrası geri yükler; ancak çoklu instance oda koordinasyonu ve dağıtık oda kilidi yoktur. Tek Node oyun sunucusu instance'ı kullanın.
- WebRTC için STUN + opsiyonel statik TURN vardır; sağlayıcıdan dinamik TURN token üretimi ve ses kalite telemetrisi yoktur.
- Arkadaşlık istek gönderme/kabul/ret ve oda daveti tamamlandı. Anlık davet bildirimi tek instance içinde Socket.IO ile iletilir; çevrimdışı davetler kalıcı storage inbox'ında 10 dakika tutulur. Canlı çevrimiçi arkadaş listesi çoklu instance için dağıtık presence olarak sunulmaz.
- Hesap tokenı Socket.IO oturumuna bağlanır; maç sonuçları sunucu tarafından hesap istatistiklerine yazılır ve maç/oyuncu ledger kaydıyla yinelenen sonuçlar engellenir. İstemci stats endpoint'i kapalı kalır.
- Doktor/dedektif/mühendis/güvenlik/hacker rol seti, bot oyuncular, tam etkileşimli yeni nesne kataloğu, raporlama/moderasyon paneli, çoklu instance CCTV akış yönlendirmesi, dil/erişilebilirlik seçenekleri ve tam görsel yenileme bu teslimatta tamamlanmış değildir.
- Sentry DSN örnek değişkeni yalnızca dokümantasyon amaçlıdır; Sentry SDK entegre edilmemiştir.
- Android cihaz üzerinde gerçek fiziksel cihaz testi bu ortamda yapılamadı. Mobil düzen korunmuştur; cihaz uyumluluğu garantisi verilmez.
- PostgreSQL'e özel normalize tablolar yerine mevcut Supabase PostgREST `ky_records` JSON kayıt şeması korunmuştur.

## Güvenlik notları

- Production'da AUTH_SECRET tanımlayın ve periyodik rotasyon planı uygulayın.
- Supabase secret/service role anahtarları yalnızca sunucuda kalmalıdır.
- `ALLOWED_ORIGINS` gerekiyorsa tam origin listesi olarak ayarlanmalıdır.
- Yerel JSON fallback yalnızca geliştirme içindir; Render ephemeral filesystem üzerinde kalıcı değildir.
