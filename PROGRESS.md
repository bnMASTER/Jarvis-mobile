# PROGRESS

## Tamamlanan

- [x] Expo SDK 57 + React Native 0.86 + TypeScript iskeleti, Expo Router (7 ekran + geçmiş)
- [x] Yerel donanım modülü `modules/jarvis-device` (Kotlin/Swift): toplam/boş RAM, CPU özellikleri (dotprod, i8mm, fp16), ısı durumu, güç tasarrufu, iCloud yedek dışlama
- [x] Donanım analizi + model önerici (dosya boyutu + KV önbelleği + ek yük, boş RAM, önceki yükleme çökmeleri)
- [x] Model yönetimi: HF API ile dosya/boyut/SHA-256 doğrulama, arka planda devam ettirilebilir indirme, GGUF imza kontrolü, sil/değiştir
- [x] llama.rn motoru: Jinja şablonu, düşünme kapalı, akış, durdurma, GPU (Metal/OpenCL) → CPU geri dönüşü, ısıya göre iş parçacığı kısma
- [x] Whisper bas-konuş (Türkçe, sessizlik kontrolü, 45 sn sınır)
- [x] Piper/Sherpa Türkçe TTS: cümle cümle, durdurulabilir, mikrofonla çakışmaz, seviye animasyonu
- [x] SQLite hafıza: konuşmalar, tercihler, kayıtlı bilgiler, notlar, görevler, hatırlatıcılar; ilgili bağlam seçimi; görüntüle/düzenle/sil/tümünü sil
- [x] Doğrulanmış araçlar (14 araç), hassas işlemler için onay, iOS alarm yerine dürüst bildirim önerisi
- [x] Özgün fütüristik arayüz, animasyonlu enerji çekirdeği, dalga formu, dikey + yatay
- [x] Gizlilik: Android/iCloud yedekleme kapalı, veriler yalnızca cihazda
- [x] EAS profilleri: development, preview (Android APK / iOS ad-hoc), production
- [x] README (Türkçe), cihaz test planı (`docs/TEST_PLAN.md`)

## Bu ortamda yapılan doğrulamalar

| Kontrol | Sonuç |
|---|---|
| `npx tsc --noEmit` | ✅ geçti |
| `npm run test:logic` (15 test: katalog, önerici, metin işleme) | ✅ 15/15 |
| `expo prebuild --clean` (Android + iOS yerel proje üretimi) | ✅ geçti; izinler, OpenCL kütüphaneleri, FFmpeg kapalı doğrulandı |
| `expo export` Android + iOS (JS paketleri, Hermes) | ✅ geçti |

## Yapılamayan / test EDİLMEMİŞ olanlar

| Konu | Neden |
|---|---|
| Gradle / Xcode yerel derleme | Bu ortamda Android SDK ve macOS yok → ilk EAS derlemesinde doğrulanacak |
| Gerçek cihazda model indirme/yükleme, sohbet, STT, TTS, bildirim, takvim, alarm | Fiziksel cihaz yok → `docs/TEST_PLAN.md` |
| `expo-doctor`, `expo lint` | Ağ erişimi kısıtlı |
| Gerçek token/sn hızları, bellek tahminlerinin doğruluğu | Cihazda ölçülmeli; uygulama ölçümleri SQLite'a kaydeder |

## Kütüphane kararları ve alternatifler

| Karar | Neden | Alternatif |
|---|---|---|
| llama.rn 0.12.9 | `qwen35` mimarisini içeren kararlı sürüm, Metal + OpenCL | — |
| whisper.rn 0.7.4, `whisper.rn/index` içe aktarımı | Paketin `exports` alanında kök giriş yok | — |
| Mikrofon kaydı için Sherpa PCM akışı | Ham 16 kHz PCM verir, ek kütüphane gerekmez | whisper.rn RealtimeTranscriber |
| `react-native-sherpa-onnx` 0.4.4 + background-downloader 4.8.0 | Sherpa 4.x istiyor (5.x uyumsuz) | — |
| FFmpeg kapalı (`SHERPA_ONNX_DISABLE_FFMPEG`) | APK boyutu; WAV yeterli | — |
| Ses çalma: expo-audio | Expo'nun önerdiği modül | — |
| Model dosyaları: unsloth GGUF | Doğrulanmış Q4_K_M dosyaları | bartowski (otomatik yedek) |

## Kalan / sonraki adımlar

1. İlk EAS Android `preview` derlemesi ve hata varsa düzeltme
2. `docs/TEST_PLAN.md` adımlarının gerçek cihazda uygulanması
3. Ölçülen hızlara göre bellek ve bağlam varsayılanlarının ince ayarı
