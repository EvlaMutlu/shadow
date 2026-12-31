# Gölge Yönetici Programı

Site: https://evlamutlu.github.io/shadow/ (GitHub Pages + Firebase projesi `shadow-aa4d1`)

Admin girişi: https://evlamutlu.github.io/shadow/admin/ — ana sayfada Öğrenci, Danışman (akademisyen ve asistan) ve Yönetici (manager) girişleri ayrıdır.

| Rol | Ne yapar | Giriş |
|---|---|---|
| Admin | Kişileri ekler, eşleştirir, kod verir; görevleri, ayarları, program bilgilerini ve istatistikleri yönetir | E-posta ve şifre |
| Öğrenci | Haftalık rapor ve kanıt dosyası gönderir; puan, yorum ve manager değerlendirmesini görür | Kod |
| Academic Supervisor | Kendi öğrencilerinin raporlarını okur, puanlar, yorumlar | Kod |
| Research Assistant | Yorum yazar; öğrenci adına giriş, akademisyen adına puan yapar (kayıtta adı görünür) | Kod |
| Manager | Atanan öğrenciyi değerlendirir; haftalık raporları görmez | Kod |

## Kurulum (bir kez)

1. Firebase → Authentication → Users: admin hesabı (`evla.mutlu@antalya.edu.tr`) ekli olmalı. **Kuralları yayınlamadan önce ekleyin.**
2. Firestore → Rules: `firestore.rules` dosyasının tamamını yapıştırın → Publish.
3. Storage → Rules: `storage.rules` dosyasının tamamını yapıştırın → Publish. Firestore erişim izni sorulursa onaylayın.
4. GitHub → Settings → Pages: Deploy from a branch → `main` / root → Save.
5. `/admin` sayfasında giriş → Ayarlar: içerik dosyasını (.json) yükleyin, 1. haftanın pazartesi gününü girin.

Bu depo herkese açıktır: öğrenci adı, giriş kodu, iletişim bilgisi veya içerik dosyası (.json) eklemeyin.
