# JARVIS MOBILE

İnternete ihtiyaç duymadan, **telefonun kendi işlemcisinde** çalışan kişisel yapay zekâ asistanı (Android ve iOS).

- Türkçe sohbet: Qwen 3.5 (0.8B / 2B / 4B) — `llama.rn`
- Türkçe konuşma tanıma: Whisper (çok dilli) — `whisper.rn`
- Türkçe seslendirme: Piper sesleri — `react-native-sherpa-onnx`
- Kalıcı hafıza: SQLite (yalnızca telefonda saklanır)
- Telefon işlemleri: not, görev, hatırlatıcı, alarm/zamanlayıcı, takvim, uygulama açma, pil/depolama bilgisi

> Modeller yalnızca **ilk kurulumda bir kez** internetten indirilir. Sonrasında uçak modunda da çalışır.
> Sohbetleriniz, notlarınız ve hafızanız hiçbir sunucuya gönderilmez.

---

## 1. Önemli: Expo Go ile çalışmaz

Bu uygulama yerel (native) yapay zekâ kütüphaneleri kullandığı için **Expo Go'da açılmaz**.
Telefona kurulabilir bir dosya (Android için **APK**) bulutta, **EAS Build** ile üretilir.
Bilgisayarınızda Android Studio veya Xcode kurmanız gerekmez.

## 2. Gerekenler

| Gereken | Nereden |
|---|---|
| Bilgisayar (Windows, Mac veya Linux) | — |
| Node.js 22 (LTS) | https://nodejs.org |
| Git | https://git-scm.com |
| Ücretsiz Expo hesabı | https://expo.dev/signup |
| (Yalnızca iPhone için) Ücretli Apple Developer hesabı | https://developer.apple.com/programs |

**Güvenlik:** Şifrenizi, doğrulama kodunuzu veya erişim anahtarlarınızı kimseyle (yapay zekâ sohbetleri dahil) paylaşmayın.
Girişi her zaman kendiniz, kendi terminalinizde yaparsınız.

## 3. Projeyi indirme ve hazırlama

Bir terminal (Windows'ta "PowerShell") açın ve sırayla yazın:

```bash
git clone https://github.com/bnMASTER/Jarvis-mobile.git
cd Jarvis-mobile
git checkout claude/jarvis-mobile-dev-0jpv0k
npm install
```

`npm install` birkaç dakika sürebilir (yapay zekâ kütüphanelerinin hazır dosyaları indirilir).

## 4. Android: kurulabilir APK üretme

```bash
npx eas-cli@latest login          # Expo e-postanız ve şifreniz (kendiniz yazarsınız)
npx eas-cli@latest init           # Projeyi Expo hesabınıza bağlar; soruya "Y" deyin
npx eas-cli@latest build -p android --profile preview
```

- Derleme bulutta yaklaşık 15–30 dakika sürer.
- Bittiğinde terminalde bir **bağlantı** ve **QR kod** görünür. Telefonla QR kodu okutun → APK'yı indirin → açın.
- Telefon "bilinmeyen kaynaklar" uyarısı verirse, bu kurulum için izin verin.
- Uygulama, bilgisayar veya geliştirme sunucusu olmadan tek başına çalışır.

## 5. iPhone: dahili (ad-hoc) kurulum

1. Apple Developer hesabınız olmalı (yıllık ücretli).
2. iPhone'unuzu kaydedin:
   ```bash
   npx eas-cli@latest device:create
   ```
   Çıkan bağlantıyı iPhone'da Safari ile açıp profili yükleyin.
3. Derleyin:
   ```bash
   npx eas-cli@latest build -p ios --profile preview
   ```
   EAS, Apple hesabınıza **kendi ekranınızda** giriş yapmanızı ister; sertifikaları otomatik oluşturur.
4. Bitince verilen bağlantıyı iPhone'da açıp yükleyin.
5. iOS 16+ ise: **Ayarlar → Gizlilik ve Güvenlik → Geliştirici Modu**'nu açmanız gerekebilir.

Uygulama, büyük modeller için Apple'ın "Increased Memory Limit" yetkisini ister (otomatik ayarlıdır).

## 6. İlk açılış

1. Uygulama telefonunuzu inceler: RAM, boş RAM, işlemci, depolama, ekran kartı hızlandırma.
2. **Panel** ekranında önerilen model görünür → **Modeller** ekranına gidin.
3. Sırayla indirin (Wi-Fi önerilir):
   - Önerilen **Qwen 3.5** modeli (sohbet)
   - **Whisper Base** (konuşma tanıma) — veya güçlü telefonlarda Whisper Small
   - **Fahrettin** veya **Fettah** Türkçe sesi (seslendirme)
4. İndirme kesilirse **Devam** düğmesiyle kaldığı yerden sürer. Bitince dosya boyutu ve SHA-256 imzası doğrulanır.
5. Model otomatik yüklenir; durum **"Çevrimdışı kullanıma hazır"** olur.
6. Mikrofon düğmesine **bir kez** basın → konuşun → **tekrar** basın. Metin sohbete düşer, cevap sesli okunur.

## 7. Model kaynakları ve lisanslar

| Model | Kaynak | Boyut | Lisans |
|---|---|---|---|
| Qwen 3.5 0.8B Q4_K_M | huggingface.co/unsloth/Qwen3.5-0.8B-GGUF | ~533 MB | Apache-2.0 |
| Qwen 3.5 2B Q4_K_M | huggingface.co/unsloth/Qwen3.5-2B-GGUF | ~1,3 GB | Apache-2.0 |
| Qwen 3.5 4B Q4_K_M | huggingface.co/unsloth/Qwen3.5-4B-GGUF | ~2,7 GB | Apache-2.0 |
| (yedek kaynak) | huggingface.co/bartowski/Qwen_Qwen3.5-*-GGUF | — | Apache-2.0 |
| Whisper Base / Small q5_1 | huggingface.co/ggerganov/whisper.cpp | 57 / 181 MB | MIT |
| Piper tr_TR fahrettin / fettah | github.com/k2-fsa/sherpa-onnx → releases → tts-models | ~67 MB | Model MIT, veri CC0 |
| Piper tr_TR dfki | aynı yer | ~67 MB | **CC BY-NC-SA 4.0 — yalnızca ticari olmayan kullanım** |

- Seslendirme paketlerindeki `espeak-ng-data` GPL-3.0 lisanslıdır.
- Qwen dosyalarının gerçek boyutu ve SHA-256 imzası, indirme öncesinde Hugging Face API'sinden okunur ve indirme sonrası doğrulanır.
  Piper seslerinin imzaları uygulamanın içine yazılıdır.
- Uygulamada hiçbir gerçek kişi veya film karakteri sesi kullanılmaz, ses klonlama yoktur.
- Simgeler ve arayüz özgündür (`scripts/generate-icons.py` ile üretilmiştir).

## 8. Gizlilik

- Tüm veriler (sohbetler, hafıza, notlar, görevler) telefondaki SQLite veritabanında durur.
- Android yedeklemesi ve iCloud yedeklemesi bu veriler için kapalıdır.
- İnternet yalnızca, sizin bastığınız **model indirme** işlemi için kullanılır.
- **Hafıza → Tüm kişisel verileri sil** ile her şey kalıcı olarak silinir.

## 9. Telefon işlemleri

Yapay zekâ yalnızca önceden tanımlı, doğrulanan araçları kullanabilir. Ürettiği metin **asla komut olarak çalıştırılmaz**.

| İşlem | Android | iOS |
|---|---|---|
| Not, görev, hatırlatıcı | ✔ | ✔ |
| Alarm / zamanlayıcı | Saat uygulamasıyla (onay ister) | Apple'ın alarm API'si yok → **bildirim** önerilir (onay ister) |
| Takvim etkinliği | ✔ (izin + onay) | ✔ (izin + onay) |
| Uygulama açma | İzin listesindeki uygulamalar (onay ister) | Aynı |
| Pil / depolama / bellek bilgisi | ✔ | ✔ |

## 10. Sorun giderme

| Sorun | Çözüm |
|---|---|
| "Yetersiz bellek" / uygulama model yüklerken kapanıyor | Uygulama bunu bir sonraki açılışta fark eder ve daha küçük model önerir. Modeller ekranından 0.8B'yi seçin. Arka plandaki uygulamaları kapatın. |
| Cevaplar yavaş | Ayarlar → bağlam uzunluğunu düşürün; daha küçük model seçin; telefon ısınmışsa biraz bekleyin (uygulama ısınınca kendini yavaşlatır). |
| Mikrofon çalışmıyor | Telefon Ayarları → Uygulamalar → JARVIS → İzinler → Mikrofon'u açın. Whisper modelinin indirildiğini kontrol edin. |
| Ses çıkmıyor | Bir Türkçe ses modeli indirin; Ayarlar'da "Yanıtları sesli oku" açık olsun; telefonun sessiz modunu kontrol edin. |
| Hatırlatıcı bildirimi gelmiyor | Bildirim iznini açın. Android'de pil tasarrufu ayarlarından JARVIS'i "kısıtlamasız" yapın. |
| İndirme hep yarıda kalıyor | Wi-Fi kullanın, depolamada yer açın, **Devam** düğmesine basın. |
| EAS derlemesi başarısız | Terminaldeki bağlantıdan derleme kaydını açın; `npm install` komutunu tekrar çalıştırıp yeniden deneyin. |

## 11. Geliştiriciler için

```bash
npm run typecheck     # TypeScript kontrolü
npm run test:logic    # Model önerici / metin işleme testleri
npx expo lint
npx eas-cli@latest build -p android --profile development   # geliştirme sürümü
npx expo start --dev-client
```

- Klasörler: `src/app` (ekranlar), `src/core` (motor, ses, hafıza, araçlar), `src/components` (arayüz), `modules/jarvis-device` (yerel donanım modülü), `plugins/` (Expo yapılandırma eklentisi).
- `android/` ve `ios/` klasörleri otomatik üretilir; elle düzenlemeyin.
- Kütüphane seçimleri, alternatifler ve durum: [PROGRESS.md](PROGRESS.md). Cihaz testi adımları: [docs/TEST_PLAN.md](docs/TEST_PLAN.md).
