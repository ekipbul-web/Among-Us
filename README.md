# KÖR YÖRÜNGE v2.3 Professional

Node.js + Express + Socket.IO + Canvas tabanlı çevrimiçi sosyal çıkarım oyunu.

## v2.3 yenilikleri
- 15 farklı uzay kıyafeti rengi ve karakter dolabı; eski 6 şapka / 5 vizör seçimi korunur.
- Hesap oluşturma ve giriş: e-posta veya doğrulama yoktur. Kullanıcı adı + şifre yeterlidir.
- Şifreler scrypt ile salt kullanılarak hashlenir; istemciye hash gönderilmez.
- Sunucu tarafında hesap profili, kozmetik seçimi, XP ve kariyer istatistikleri.
- Hesaba bağlı arkadaş ekleme/silme.
- Yeni görev mini oyunları: hafıza dizisi, basınç dolumu, numune analizi, frekans ayarı ve valf dengeleme.
- Yeni sabotajlar: oksijen arızası ve güvenlik kamera sistemi kesintisi.
- Supabase REST depolaması; yerel JSON fallback.
- Önceki oda/Socket.IO/WebRTC sistemleri korunmuştur.

## Yerel kurulum
```bash
npm install
npm start
```
Tarayıcıdan `http://localhost:3000` açın.

## Kalıcı ücretsiz depolama (Supabase)
Render'ın ücretsiz web servis dosya sistemi kalıcı değildir. Sadece `data/*.json` dosyasına güvenmek, servis yeniden oluşturulduğunda hesapları kaybettirebilir. Kalıcı hesaplar için Supabase'in ücretsiz projesini kullanın:

1. Supabase'te ücretsiz proje oluşturun.
2. SQL Editor'de `supabase-schema.sql` dosyasının tamamını çalıştırın.
3. Project URL ve `service_role` anahtarını alın.
4. Render > Environment bölümüne şu değişkenleri ekleyin:
   - `SUPABASE_URL` = Supabase Project URL
   - `SUPABASE_SERVICE_ROLE_KEY` = service_role key
   - `AUTH_SECRET` = en az 32 karakterlik rastgele gizli anahtar
5. `service_role` anahtarını asla HTML/JavaScript içine veya GitHub'a koymayın. Sadece Render Environment'da tutun.
6. Deploy sonrası `/api/storage-status` adresi `persistent: true` ve `mode: supabase` göstermeli.

Supabase tablo şeması `supabase-schema.sql` içindedir. RLS açık tutulur; tarayıcıya anon yazma izni verilmez. Backend service-role anahtarıyla erişir.

## Yerel JSON fallback uyarısı
Supabase değişkenleri tanımlı değilse `data/ky-records.json` kullanılır. Yerel geliştirme için uygundur. Render Free'de kalıcı depolama garantisi vermez. `/api/storage-status` durumunu kontrol edin.

## Render
- Runtime: Node
- Build command: `npm install`
- Start command: `npm start`
- Health check: `/health`
- `render.yaml` temel Web Service tanımını içerir.

## Hesap güvenliği
- E-posta doğrulaması yoktur; kullanıcı adı tekil olmalıdır.
- Şifre en az 8 karakterdir; scrypt ile hashlenir.
- Oturum tokenı 30 gün geçerlidir.
- `AUTH_SECRET` sabit tutulmalıdır; değiştirilirse aktif oturum tokenları geçersiz olur.
- Üretimde Supabase service-role anahtarını yalnızca sunucu ortam değişkeninde tutun.

## Sınırlamalar / henüz tamamlanmayanlar
- Arkadaş listesi sunucuya kaydolur; canlı çevrimiçi/çevrimdışı presence ve doğrudan davet bildirimi henüz yoktur.
- 15 kıyafet, 15 renk varyantlı uzay giysisidir; ayrı 3D model, özel rig ve animasyon seti değildir.
- Güvenlik kamerası sabotajı için sayaç ve tamir akışı vardır; izlenebilir CCTV ekranı henüz eklenmemiştir.
- Harita Canvas 2.5D'dir; gerçek 3D geometri değildir.
- Gerçek cihazlar arası WebRTC testleri ve Render üzerinde canlı yük testi bu geliştirme ortamında doğrulanamaz.

## Test
```bash
npm test
```
Kaynak kodu smoke testleri ve varsa Socket.IO entegrasyon testleri çalışır.
