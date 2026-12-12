# Kör Yörünge — Changelog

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
