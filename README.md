# KÖR YÖRÜNGE V2.8.0

Node.js 20+, Express, Socket.IO, Canvas and WebRTC tabanlı çevrimiçi sosyal çıkarım oyunu. Bu sürüm V2.7.0 projesinin üzerine üç bağımsız harita geometrisi, A* bot navigasyonu ve itiraz/ceza moderasyonu ekler.

## V2.8.0

- **Üç gerçek harita planı:** Yörünge İstasyonu, Kriyo Üssü ve Nebula Laboratuvarı farklı oda ve koridor geometrilerine sahiptir. Sunucu çarpışma denetimi, görev noktaları, spawn/toplantı alanı, havalandırma ve tamir paneli seçilen haritaya göre değişir. Her haritada 15 görev noktası bulunur.
- **Gelişmiş bot navigasyonu:** `pathfinding.js` sınırlı A* ızgara araması ve waypoint cache kullanır. Mürettebat botları görev rotası izler ve yakındaki sabotajcıdan uzaklaşmaya çalışır; sabotajcı botlar yaşayan mürettebatı takip eder. Bot stratejisi hâlâ deterministik/temel oyun davranışıdır; insan benzeri muhakeme veya doğal dil konuşması değildir.
- **EN/TR arayüz:** Ayarlardan Türkçe/English seçilir; ortak menü, görev, rol, harita ve birçok durum metni çevrilir. Bazı dinamik sunucu hata mesajları ve uzun açıklamalar hâlâ Türkçe olabilir; bu sürüm çeviri kapsamını genişletir ancak tam profesyonel lokalizasyon iddiasında bulunmaz.
- **Renk erişilebilirliği:** Renk körlüğü paleti, büyük yazı ve yüksek kontrast seçenekleri korunur.
- **İtiraz ve moderasyon:** Oyuncular hesap ekranındaki “İtirazlarım” alanından itiraz gönderebilir ve durumunu takip edebilir. `/admin.html` raporları, itirazları ve cezaları yönetir. Admin `warning`, `mute`, `ban` uygulayabilir; dakika `0` süresizdir. Kabul edilen itiraz ilgili hesabın etkin cezasını kaldırır. Ban hesapla girişte, mute sohbet gönderiminde kontrol edilir.
- **Mevcut sistemler:** Roller, görevler, hayaletler, mağaza/kozmetik, tekrar, PWA, TURN, Sentry, arkadaşlar ve hesap sistemi korunur.

## Kurulum

```bash
npm install
cp .env.example .env
# AUTH_SECRET ve ADMIN_TOKEN değerlerini güçlü rastgele sırlarla değiştir
npm start
```

- Oyun: `http://localhost:3000`
- Sağlık kontrolü: `/health`
- Moderasyon: `/admin.html`

## Üretim ayarları

`AUTH_SECRET` en az 32 karakterlik güçlü bir sır olmalıdır. Moderasyon için `ADMIN_TOKEN` belirleyin ve yalnızca HTTPS üzerinden erişin. Kalıcı hesap/itiraz/tekrar/ceza kayıtları için Supabase; oda durumunun kurtarılması için Redis önerilir. TURN ve Sentry isteğe bağlıdır; bunlar için `.env.example` dosyasındaki değişkenleri yapılandırın.

## Test

```bash
npm test
```

V2.8.0 test raporu `TEST_REPORT.md` içindedir. Kaynak/harita/yol bulma/API smoke testleri bu pakette çalıştırılmıştır. Gerçek çoklu Socket.IO istemci testi `socket.io-client` dev bağımlılığı kurulduğunda çalışır. Canlı sunucuya dağıtım, gerçek cihaz tarayıcı QA'sı ve üretim ağ koşulları bu yerel test raporunun kapsamında değildir.
