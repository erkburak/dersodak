# Dersodak — Ürün ve Teknik Mimari

> Yükle. Çalış. Yarış. Notunu yükselt.

Bu belge; ürün mimarisini, sayfa haritasını, kullanıcı akışlarını, veritabanı ilişkilerini, yapay zekâ sağlayıcı mimarisini, yönetim paneli tasarımını, kredi/maliyet sistemini ve geliştirme sırasını özetler. Kod ile çelişki olursa kod esas alınır.

---

## 1. Genel mimari

```
Tarayıcı (Next.js App Router, React 19, Tailwind v4)
   │  Server Components + Server Actions (tüm veri işlemleri sunucuda)
   ▼
Next.js sunucusu
   ├── src/proxy.ts            → oturum yenileme, /panel /hosgeldin /yonetim koruması
   ├── src/lib/auth.ts         → getClaims ile doğrulanmış kullanıcı, rol kontrolü
   ├── src/lib/db.ts           → Postgres (doğrudan bağlantı, sunucu tarafı)
   ├── src/lib/ai/*            → sağlayıcı bağdaştırıcıları + yönlendirici
   ├── src/lib/documents/*     → ayrıştırma, parçalama, erişim (RAG)
   ├── src/lib/generators/*    → not, kart, quiz üreticileri + doğrulayıcı
   ├── src/lib/credits.ts      → atomik kredi harcama / iade
   └── src/lib/jobs.ts         → arka plan işleri (generation_jobs + after())
   ▼
Supabase
   ├── Auth (e-posta/şifre, Google, doğrulama, şifre sıfırlama)
   ├── Postgres 17 + pgvector + RLS
   └── Storage: özel "belgeler" kovası (yol: {kullanıcı_id}/{uuid}.{uzantı})
   ▼
Yapay zekâ sağlayıcıları: Google Gemini · OpenAI · Anthropic Claude
```

**Güvenlik ilkeleri**
- Sunucu, veritabanına doğrudan bağlantıyla erişir (RLS'yi atlar); bu yüzden **her sorgu `user_id` ile açıkça filtrelenir**. RLS yine de tüm tablolarda açıktır: tarayıcıya verilen yayımlanabilir anahtarla PostgREST üzerinden başka kullanıcının verisine erişilemez.
- Dosyalar özel kovada; depolama politikaları yalnızca `auth.uid()` klasörüne izin verir.
- API anahtarları AES-256-GCM ile şifrelenir (`APP_ENCRYPTION_KEY`), yalnızca son 4 karakter ipucu olarak gösterilir, tarayıcıya ve loglara hiç gitmez.
- Kredi fonksiyonları `security definer`, anon/authenticated rollerinden yetkisi alınmıştır.

## 2. Sayfa haritası (tamamı Türkçe URL)

| Alan | Rota | Açıklama |
|---|---|---|
| Site | `/` | Landing: hero, özellikler, nasıl çalışır, sınavlar, AI öğretmen, yarışma, SSS, CTA |
| | `/ozellikler`, `/ozellikler/[slug]` | 8 özellik sayfası (`pdf-ozetleme`, `yapay-zeka-ogretmen`, `flashcard-olusturma`, `pdf-den-quiz-olusturma`, `youtube-video-ozetleme`, …) |
| | `/sinavlar`, `/sinavlar/[slug]` | TYT, AYT, YDS, YÖKDİL, KPSS, ALES, DGS, LGS |
| | `/universite/vize-final` | Üniversite sayfası |
| | `/gizlilik`, `/kvkk`, `/kullanim-kosullari` | Yasal metinler |
| | `/paylasim/kartlar/[slug]` | Paylaşılan kart seti (indekslenmez) |
| | `/sitemap.xml`, `/robots.txt` | Teknik SEO |
| Kimlik | `/giris`, `/kayit`, `/sifremi-unuttum`, `/sifre-yenile`, `/giris/dogrula` | E-posta + Google; doğrulama/OAuth dönüşü |
| Onboarding | `/hosgeldin` (`?duzenle=1`) | 5 adımlı tanışma sihirbazı |
| Panel | `/panel` | Kişisel dashboard |
| | `/panel/dosyalar`, `/yukle`, `/[id]`, `/[id]/sayfa/[no]` | Belge listesi, yükleme, analiz ve üretim ekranı, kaynak sayfa görüntüleyici |
| | `/panel/notlar`, `/[id]` | Akıllı ders notları (düzenle, PDF indir) |
| | `/panel/kartlar`, `/tekrar`, `/[id]`, `/[id]/yazdir` | Bilgi kartları, aralıklı tekrar, paylaşım, PDF |
| | `/panel/quizler`, `/panel/quiz/[id]`, `/coz/[attemptId]`, `/sonuc/[attemptId]` | Quiz/deneme listesi, çözme, sonuç |
| | `/panel/ogretmen`, `/[id]` | AI öğretmen dersleri |
| | `/panel/profil` (`#krediler`), `/panel/profil/disa-aktar` | Profil, gizlilik, krediler, veri indirme, hesap silme |
| Yönetim | `/yonetim` | Genel bakış |
| | `/yonetim/yapay-zeka` | Sağlayıcılar (anahtar, test, aktif/pasif, varsayılan model) |
| | `/yonetim/yapay-zeka/modeller` | Model kataloğu, fiyatlar, manuel model ID |
| | `/yonetim/yapay-zeka/gorevler` | Görev yönlendirme ve fallback |
| | `/yonetim/yapay-zeka/promptlar`, `/[gorev]` | Sürümlü sistem promptları |
| | `/yonetim/yapay-zeka/kullanim` | Kullanım ve maliyet raporu |
| | `/yonetim/kullanicilar`, `/[id]` | Kullanıcı arama, kredi düzeltme, aktif/pasif |
| | `/yonetim/krediler` | Kredi kuralları, kayıt hediyesi |

## 3. Temel kullanıcı akışları

1. **Kayıt → onboarding → panel**: kayıt (şartlar onayı) → e-posta doğrulama bağlantısı `/giris/dogrula?sonra=/hosgeldin` → hitap adı → sınav(lar) (çoklu) → sınava özel sorular → günlük hedef → "Harika, {ad}!" → `/panel?hosgeldin=1`. Kayıt tetikleyicisi profil, tercih ve kayıt hediyesi kredili cüzdan oluşturur.
2. **Belge yükleme**: tarayıcı dosyayı doğrudan özel kovaya yükler → `registerDocument` yolu doğrular, kaydı oluşturur, krediyi düşer, analiz işini `after()` ile başlatır → sayfa `JobWatcher` ile ilerlemeyi gerçek iş tablosundan izler.
3. **Analiz hattı**: indir → ayrıştır (unpdf sayfa sayfa / mammoth / PPTX slayt slayt / TXT; görselde ve taranmış sayfalarda AI OCR) → sayfaları sakla → ~1800 karakterlik parçalar (sayfa aralığı korunur) → varsa embedding → map-reduce özet + konu başlıkları (sayfa aralıklarıyla) → `hazir`. Uzun belgeler tek seferde modele gönderilmez.
4. **Materyal üretimi**: "Dosyan hazır! Şimdi nasıl çalışmak istersin?" → tür, seviye, sayı, zorluk, konu (sayfa aralığı) → iş + kredi → üretici → sonuç belgeye bağlanır. Aynı anda en çok 3 iş.
5. **Quiz**: başlat → çözme ekranına doğru cevaplar hiç gönderilmez → her cevap anında kaydedilir → süre sunucuda da denetlenir (30 sn tolerans) → bitişte sunucuda puanlama, konu ilerlemesi ve çalışma süresi → sonuç: doğru/yanlış/boş, yüzde, süre, konu bazlı başarı, açıklamalar, kaynak sayfası, "yanlışlarımı tekrar çöz", zayıf konular için AI öğretmen önerisi.
6. **Bilgi kartı**: çevir → Öğrenmedim / Zorlandım / Öğrendim (klavye 1-2-3, mobilde kaydırma) → SM-2 tabanlı zamanlama sunucuda → öğrenilemeyen kart oturum sonunda tekrar gelir.
7. **AI öğretmen**: belge + mod (Bana anlat, Soru sorarak öğret, Sınava hazırla, Eksiklerimi bul, Örneklerle açıkla, Hızlı tekrar) → her mesajda ilgili parçalar getirilir (vektör → Türkçe tam metin → ilk parçalar) → cevaptaki `[s. N]` etiketleri kaynak sayfaya bağlanır; belgesiz sohbette kaynak dışı bilgi açıkça belirtilir.

## 4. Veritabanı (öne çıkan ilişkiler)

```
auth.users 1─1 profiles 1─1 user_preferences, credit_wallets
profiles 1─n user_exam_targets n─1 exams n─1 exam_categories; exams 1─n subjects 1─n units 1─n topics
profiles 1─n documents 1─n document_pages, document_chunks (fts + embedding), 1─1 document_analyses
documents 1─n generation_jobs ─(result)→ generated_notes | flashcard_sets | quizzes
flashcard_sets 1─n flashcards 1─n flashcard_reviews
quizzes 1─n quiz_questions 1─n quiz_options; quizzes 1─n quiz_attempts 1─n quiz_answers
ai_conversations 1─n ai_messages (citations jsonb)
credit_wallets ← credit_transactions (refund_of UNIQUE → aynı işlem iki kez iade edilemez)
ai_providers 1─n ai_models; ai_task_routes → (sağlayıcı, model, fallback sağlayıcı/model)
ai_prompt_templates 1─n ai_prompt_versions (active_version_id); ai_usage_logs
Sosyal (Faz 3 için hazır): friendship_requests, friendships, groups, group_members, challenges, challenge_participants, point_events, leaderboards, achievements, user_achievements
Ticari (Faz 4 için hazır): subscription_plans, subscriptions, payments
```

Tüm kullanıcı tablolarında `user_id` indeksi ve `on delete cascade`; hesap silindiğinde her şey silinir (test edildi).

## 5. Yapay zekâ sağlayıcı mimarisi

- Ortak arayüz `AIProvider` (`generate`, `listModels`, `embed`), üç bağımsız bağdaştırıcı: `GeminiProvider`, `OpenAIProvider`, `ClaudeProvider`. Uygulamanın geri kalanı sağlayıcıya özgü API'yi bilmez.
- `runGenerate({ task, userId }, …)`: görev rotasını okur → birincil sağlayıcı/model → yeniden deneme (üstel bekleme) → hata sınıfına göre fallback sağlayıcı → her deneme `ai_usage_logs`'a (token, tahmini maliyet, süre, durum, fallback bilgisi).
- Model adları koda sabitlenmez: sağlayıcının model listesi API'den çekilir; desteklenmeyen durumlar için manuel model ID. Fiyatlar (1M token başına USD) model kataloğunda yönetilir; maliyet bu değerlerle hesaplanır.
- Sistem promptları görev başına sürümlüdür; etkin sürüm değiştirilebilir, geçmiş saklanır.
- Görevler: `belge_analizi`, `ocr`, `embedding`, `ders_notu`, `flashcard`, `quiz`, `quiz_dogrulama`, `ogretmen`, `pdf_soru_cevap`, `podcast_metni`.

## 6. Yönetim ekranları ve bağlantı testi

- **Sağlayıcı kartı**: parola alanı gibi çalışan anahtar girişi, maskeli ipucu (`sk-••••1234`), Kaydet / Sil, Aktif-Pasif, varsayılan model, "Bağlantıyı test et", son test tarihi ve durumu.
- **Bağlantı testi (sunucu tarafı)**: (1) anahtarla model listesini çek → kimlik doğrulama ve erişim kontrolü, (2) varsayılan model seçiliyse çok kısa bir üretim çağrısı → modelin gerçekten çalıştığı doğrulanır, (3) sonuç ve hata mesajı (anahtar içermeden) kaydedilir.
- **Görev yönlendirme**: görev başına sağlayıcı, model, aktif, maksimum token, sıcaklık, zaman aşımı, yeniden deneme, günlük kullanım limiti, fallback sağlayıcı/model.
- **Kullanım raporu**: günlük/aylık, sağlayıcı, model, görev ve kullanıcı bazında token ve maliyet; başarısız işlemler.

## 7. Kredi ve maliyet kontrolü

- Her işlemin kredi bedeli `credit_rules` tablosundan (yönetimden düzenlenir).
- Akış: **önce harca** (`spend_credits`, satır kilidi + bakiye ≥ 0 kısıtı, atomik) → iş → **başarısızsa iade** (`refund_credits`, `refund_of` UNIQUE ile tek sefer). 15 dakikayı aşan takılı işler otomatik "hata"ya çekilip iade edilir.
- Ödeme altyapısı entegre edilmeden satın alma gösterilmez; Premium "yakında" olarak belirtilir.
- Kötüye kullanım: aynı anda en çok 3 iş, görev başına günlük limit, çalışma süresi kaydında oturum başına 5 dk / günlük 16 saat sınırı.

## 8. Geliştirme sırası

**Faz 1 (bu sürüm)**: landing + SEO, kayıt/giriş, onboarding, dashboard, belge yükleme ve analiz, AI yönetim merkezi (3 sağlayıcı, modeller, yönlendirme, fallback, promptlar, kullanım/maliyet), ders notu, bilgi kartı + aralıklı tekrar, quiz/deneme/doğru-yanlış/açık uçlu, AI öğretmen, kaynak sayfa referansları, profil, kredi altyapısı, KVKK veri indirme ve hesap silme.

**OCR ve PPTX** (migration 0007): Metni olmayan sayfalar algılanır; kullanıcı ek krediyi onaylamadan okunmaz (`ocr_sayfa`: her 3 sayfa 1 kredi, üst sınır `ocr_max_sayfa`). Sayfalar 4'erli alt PDF olarak gönderilir, eksik kalanlar tek tek denenir; yarıdan fazlası okunamazsa iş başarısız sayılır ve kredi iade edilir.

**Logo**: `src/assets/dersodak-logo.png` (kaynak: `yuklediklerim/dersodak-logo.png`, kenar boşluğu kırpılmış), `src/components/logo.tsx` üzerinden kullanılır. `src/app` içindeki `favicon.ico`, `icon.png`, `apple-icon.png` ve `opengraph-image.png` aynı logodan üretildi; logo değişirse bunlar da yenilenmeli. Ana renk de logodan gelir (`#0f7490`); tonları `globals.css` içindeki `--color-brand-*` değişkenlerindedir.

**Duyurular** (migration 0009, `announcements`): Yönetim → Duyurular'dan eklenir, panelin üst çubuğunda (mobilde ana sayfanın üstünde) görünür. Zamanlanabilir; en yeni 5 yayın gösterilir, soru çözerken gizlenir. Kullanıcının kapattıkları `duyuru_kapali` çerezinde tutulur; anahtar `updated_at` içerdiği için düzenlenen duyuru yeniden görünür.

**Fotoğraftan çalışma** (migration 0008, `source_type = 'foto'`): Tarayıcı en fazla 20 fotoğrafı yönünü düzeltip küçülterek tek PDF'te toplar (her fotoğraf bir sayfa). Sunucu özgün JPEG'leri çıkarıp tek tek okur; okunamayan yeri olan fotoğraflar kullanıcıya bildirilir, hiçbiri okunamazsa kredi iade edilir.

**Faz 2**: kişisel çalışma planı, gelişmiş ilerleme grafikleri, YouTube (yalnızca erişilebilir altyazı), podcast/sesli ders, çalışma kitapçığı, hazır içerik kütüphanesi, eşleştirme soru tipi, dayanıklı iş kuyruğu (Workflow/kuyruk servisi).

**Faz 3**: arkadaşlar, bire bir yarışma (sunucu doğrulamalı), gruplar, haftalık ligler, rozetler, günlük görevler, bildirimler.

**Faz 4**: gerçek ödeme sağlayıcısıyla Premium ve kredi paketleri, gelişmiş analizler, üniversite ders kütüphanesi.
