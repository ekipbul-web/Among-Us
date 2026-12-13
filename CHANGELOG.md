# Değişiklik günlüğü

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
