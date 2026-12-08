# Fiziksel Cihaz Test Planı

Her adımın sonucunu **Geçti / Kaldı / Atlandı** olarak not edin. Kaldı ise ekran görüntüsü + telefon modeli + RAM bilgisini ekleyin.
Önerilen cihazlar: düşük RAM'li bir Android (3–4 GB), orta/üst bir Android (8 GB+) ve bir iPhone (A14 veya üstü).

## A. Kurulum ve ilk açılış
1. Preview APK / iOS ad-hoc sürümünü kurun. Bilgisayar bağlı **değilken** açın → uygulama açılmalı.
2. Panel: durum "Hazır" veya kurulum kartı görünmeli; çekirdek animasyonu akıcı olmalı.
3. Sistem bilgileri: RAM, boş RAM, CPU mimarisi, depolama, işletim sistemi, GPU satırları dolu ve mantıklı olmalı.
4. Telefonu yan çevirin → tüm ekranlar yatayda taşmadan görünmeli.

## B. Model yönetimi
1. Önerilen Qwen modelinin rozetinde "Önerilen" yazmalı; RAM'e sığmayan model "Uyumsuz/Riskli" görünmeli.
2. İndirmeyi başlatın → ilerleme çubuğu ve MB değerleri artmalı.
3. %30'da **Duraklat** → **Devam** → kaldığı yerden sürmeli.
4. İndirme sırasında uygulamayı kapatıp açın → indirme yeniden bağlanmalı veya devam ettirilebilmeli.
5. Wi-Fi'yi kesin → Türkçe hata mesajı; bağlantı gelince **Devam** çalışmalı.
6. Bitince "Doğrulanıyor" → "Kurulu" olmalı. Sil → dosya kaybolmalı, depolama alanı geri gelmeli.
7. Whisper Base ve Fahrettin sesini indirin (ses paketi açılırken "Paket açılıyor" görülmeli).

## C. Sohbet (yerel model)
1. Durum "Model yükleniyor" → "Çevrimdışı kullanıma hazır".
2. "Merhaba, kendini kısaca tanıt." → Türkçe, akışlı (kelime kelime) cevap; `<think>` gibi etiketler **görünmemeli**.
3. Uzun bir cevap isteyin → **Durdur** düğmesi üretimi hemen kesmeli.
4. Cevap gelirken ekranı kaydırın/sekme değiştirin → arayüz donmamalı.
5. **Yeni sohbet** → boş ekran; Geçmiş'ten eski sohbet açılabilmeli.
6. Modeller'den başka model seçin → eski model boşaltılıp yenisi yüklenmeli.
7. Sistem bilgileri'nde token/sn değeri görünmeli (not alın).

## D. Ses tanıma (Whisper)
1. Mikrofon düğmesine ilk basışta izin istenmeli. **Reddedin** → Türkçe açıklama, uygulama çökmemeli.
2. İzni verin. Basın → durum "Dinliyor", dalga formu sesle hareket etmeli.
3. "Yarın saat dokuzda toplantım var, not al." deyip tekrar basın → metin doğru Türkçe karakterlerle (ç, ğ, ı, ö, ş, ü) çıkmalı.
4. Hiç konuşmadan basıp bırakın → "Ses algılanmadı" benzeri mesaj, boş mesaj gönderilmemeli.

## E. Seslendirme (Piper)
1. Cevap sesli okunmalı; durum "Konuşuyor", çekirdek sesle nabız atmalı.
2. Okuma sırasında **Durdur** → ses hemen kesilmeli.
3. Okuma sırasında mikrofona basın → ses kesilip dinlemeye geçmeli (çakışma yok).
4. Ayarlar → "Sesi dene" ve konuşma hızı değişikliği çalışmalı.

## F. Hafıza
1. "Benim adım Ahmet, kahveyi şekersiz içerim, bunu hatırla." → onay penceresi → Onayla.
2. Hafıza ekranında kayıt görünmeli; düzenleyin ve kaydedin.
3. Yeni sohbet: "Kahvemi nasıl içerim?" → hafızadaki bilgiyi kullanmalı.
4. "Hafıza kullanımı: KAPALI" → aynı soru → hafızayı kullanmamalı.
5. **Tüm kişisel verileri sil** → sohbetler, notlar, görevler, hafıza ve planlı bildirimler silinmeli.

## G. Telefon işlemleri
1. "Süt almayı not al." → Notlar'da görünmeli.
2. "Yarın 10'da annemi aramayı hatırlat." → hatırlatıcı + bildirim izni; saatinde bildirim gelmeli (uygulama kapalıyken de).
3. "5 dakikalık zamanlayıcı kur." → onay penceresi. Android: Saat uygulaması açılmalı. iOS: bildirim önerisi gelmeli, sahte "alarm kuruldu" denmemeli.
4. "Cuma 14:00 için takvime dişçi ekle." → takvim izni + onay → takvimde görünmeli.
5. "Hesap makinesini aç." → onay → açılmalı. Listede olmayan uygulama → kibarca reddetmeli.
6. "Pilim ve depolamam ne durumda?" → gerçek değerler.
7. Belirsiz istek ("şunu ayarla") → işlem yapmadan soru sormalı.

## H. Çevrimdışı, performans, dayanıklılık
1. **Uçak modu** → sohbet, ses tanıma, seslendirme, hafıza çalışmalı.
2. 10 dakika sürekli sohbet → telefon ısınınca yavaşlama olabilir, çökme olmamalı.
3. Düşük RAM'li telefonda 4B modeli zorla yükleyin → çökerse, tekrar açılışta "daha küçük model" önerisi gelmeli.
4. Uygulama arka plandayken 5 dk bekleyin → geri dönünce model yeniden yüklenebilmeli.
5. Pil tasarrufu modunu açın → cevap üretimi biraz yavaşlamalı (daha az işlemci çekirdeği kullanılır), çökme olmamalı.
6. Ekran okuyucuyu (TalkBack/VoiceOver) kısaca açın → ana düğmeler okunabilmeli.
