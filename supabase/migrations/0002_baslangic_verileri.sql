-- =====================================================================
-- Başlangıç verileri. Model adları ve fiyatlar burada YOK:
-- admin panelinden sağlayıcı API'sinden çekilir veya elle girilir.
-- =====================================================================

insert into public.admin_settings (key, value) values
  ('kayit_bonusu', '50'),
  ('site_adi', '"Dersodak"'),
  ('aylik_ucretsiz_kredi', '50'),
  ('max_dosya_mb', '25')
on conflict (key) do nothing;

-- Sınavlar ----------------------------------------------------------------
insert into public.exam_categories (slug, name, sort_order) values
  ('universite-sinavi', 'Üniversite Sınavı', 1),
  ('dil-sinavlari', 'Dil Sınavları', 2),
  ('kamu-ve-lisansustu', 'Kamu ve Lisansüstü', 3),
  ('ortaogretim', 'Ortaöğretim', 4),
  ('universite', 'Üniversite', 5),
  ('genel', 'Genel', 6)
on conflict (slug) do nothing;

insert into public.exams (category_id, slug, name, short_description, sort_order)
select c.id, e.slug, e.name, e.descr, e.sort_order
from (values
  ('universite-sinavi','tyt','TYT','Temel Yeterlilik Testi',1),
  ('universite-sinavi','ayt','AYT','Alan Yeterlilik Testleri',2),
  ('dil-sinavlari','yds','YDS','Yabancı Dil Bilgisi Seviye Tespit Sınavı',3),
  ('dil-sinavlari','yokdil','YÖKDİL','Yükseköğretim Kurumları Yabancı Dil Sınavı',4),
  ('kamu-ve-lisansustu','kpss','KPSS','Kamu Personel Seçme Sınavı',5),
  ('kamu-ve-lisansustu','ales','ALES','Akademik Personel ve Lisansüstü Eğitimi Giriş Sınavı',6),
  ('kamu-ve-lisansustu','dgs','DGS','Dikey Geçiş Sınavı',7),
  ('ortaogretim','lgs','LGS','Liselere Geçiş Sistemi',8),
  ('universite','universite','Üniversite vize / final','Üniversite ders sınavları',9),
  ('genel','genel','Genel öğrenme','Bireysel öğrenme',10)
) as e(cat, slug, name, descr, sort_order)
join public.exam_categories c on c.slug = e.cat
on conflict (slug) do nothing;

insert into public.subjects (exam_id, slug, name, sort_order)
select x.id, s.slug, s.name, s.ord
from (values
  ('tyt','matematik','Matematik',1),('tyt','turkce','Türkçe',2),('tyt','tarih','Tarih',3),
  ('tyt','cografya','Coğrafya',4),('tyt','fizik','Fizik',5),('tyt','kimya','Kimya',6),
  ('tyt','biyoloji','Biyoloji',7),('tyt','felsefe','Felsefe',8),('tyt','din-kulturu','Din Kültürü',9),
  ('ayt','matematik','Matematik',1),('ayt','fizik','Fizik',2),('ayt','kimya','Kimya',3),
  ('ayt','biyoloji','Biyoloji',4),('ayt','edebiyat','Türk Dili ve Edebiyatı',5),('ayt','tarih','Tarih',6),
  ('ayt','cografya','Coğrafya',7),('ayt','felsefe-grubu','Felsefe Grubu',8),
  ('yds','grammar','Grammar',1),('yds','vocabulary','Vocabulary',2),('yds','reading','Reading',3),
  ('yds','cloze-test','Cloze Test',4),('yds','sentence-completion','Sentence Completion',5),
  ('yokdil','grammar','Grammar',1),('yokdil','vocabulary','Vocabulary',2),('yokdil','reading','Reading',3),
  ('kpss','genel-yetenek','Genel Yetenek',1),('kpss','genel-kultur','Genel Kültür',2),('kpss','tarih','Tarih',3),
  ('kpss','cografya','Coğrafya',4),('kpss','vatandaslik','Vatandaşlık',5),
  ('ales','sayisal','Sayısal',1),('ales','sozel','Sözel',2),
  ('dgs','sayisal','Sayısal',1),('dgs','sozel','Sözel',2),
  ('lgs','matematik','Matematik',1),('lgs','turkce','Türkçe',2),('lgs','fen-bilimleri','Fen Bilimleri',3),
  ('lgs','inkilap-tarihi','T.C. İnkılap Tarihi',4),('lgs','ingilizce','İngilizce',5),('lgs','din-kulturu','Din Kültürü',6)
) as s(exam, slug, name, ord)
join public.exams x on x.slug = s.exam
on conflict (exam_id, slug) do nothing;

-- Planlar -----------------------------------------------------------------
insert into public.subscription_plans (slug, name, description, price_try, billing_interval, monthly_credits, features, is_purchasable, sort_order) values
  ('ucretsiz', 'Ücretsiz', 'Başlamak için ihtiyacın olan her şey', 0, null, 50,
   '["Sınırlı PDF analizi","Ders notu, bilgi kartı ve quiz","Sınırlı AI öğretmen mesajı","Temel ilerleme takibi"]', false, 1),
  ('premium', 'Premium', 'Yoğun çalışanlar için daha fazla kredi', null, 'aylik', 1000,
   '["Daha fazla PDF analizi","Daha fazla quiz ve bilgi kartı","Daha fazla AI öğretmen kullanımı","Podcast ve çalışma kitapçığı","Gelişmiş analizler","Daha geniş depolama"]', false, 2)
on conflict (slug) do nothing;

-- Rozetler ----------------------------------------------------------------
insert into public.achievements (slug, name, description, icon, criteria, points) values
  ('ilk-belge', 'İlk adım', 'İlk belgeni yükledin.', 'file-up', '{"documents":1}', 10),
  ('ilk-quiz', 'Isınma turu', 'İlk quizini tamamladın.', 'list-checks', '{"quiz_attempts":1}', 10),
  ('seri-7', 'Bir hafta', '7 gün üst üste çalıştın.', 'flame', '{"streak":7}', 50),
  ('kart-100', 'Kart ustası', '100 bilgi kartı tekrar ettin.', 'layers', '{"reviews":100}', 30)
on conflict (slug) do nothing;

-- Sağlayıcılar (anahtarlar boş, pasif) ----------------------------------------
insert into public.ai_providers (id, name) values
  ('gemini', 'Google Gemini'),
  ('openai', 'OpenAI'),
  ('anthropic', 'Anthropic Claude')
on conflict (id) do nothing;

-- Görev yönlendirmeleri (model admin tarafından seçilir) -------------------
insert into public.ai_task_routes (task, label, description, provider_id, fallback_provider_id, max_tokens, temperature, timeout_ms, max_retries, daily_limit_per_user) values
  ('belge_analizi', 'PDF özetleme ve analiz', 'Yüklenen belgenin özeti ve konu başlıkları', 'gemini', 'openai', 8192, 0.3, 180000, 1, 30),
  ('ders_notu', 'Detaylı ders notu', 'Akıllı ders notu (hızlı / standart / detaylı)', 'anthropic', 'gemini', 16000, 0.4, 300000, 1, 20),
  ('quiz', 'Quiz oluşturma', 'Çoktan seçmeli, D/Y, boşluk doldurma, açık uçlu', 'openai', 'gemini', 16000, 0.5, 300000, 1, 30),
  ('quiz_dogrulama', 'Quiz doğrulama', 'Üretilen soruların cevap ve tutarlılık kontrolü (isteğe bağlı)', 'gemini', null, 8192, 0.0, 180000, 1, null),
  ('flashcard', 'Bilgi kartı', 'Belgeden bilgi kartları', 'gemini', 'openai', 12000, 0.4, 240000, 1, 30),
  ('ogretmen', 'AI öğretmen', 'Kaynağa dayalı ders anlatımı ve sohbet', 'anthropic', 'openai', 4096, 0.5, 120000, 1, 200),
  ('pdf_soru_cevap', 'PDF soru-cevap', 'Belgeye hızlı soru sorma', 'openai', 'gemini', 2048, 0.2, 90000, 1, 200),
  ('ocr', 'Görsel / taranmış belge okuma', 'Görsellerden metin çıkarma', 'gemini', 'openai', 8192, 0.0, 180000, 1, 100),
  ('embedding', 'Embedding (anlamsal arama)', 'Belge parçalarının vektörleri', 'gemini', 'openai', 2048, null, 120000, 1, null),
  ('podcast_metni', 'Podcast metni', 'Sesli ders senaryosu (Faz 2)', 'anthropic', 'gemini', 8192, 0.7, 300000, 1, 10)
on conflict (task) do nothing;

-- Kredi kuralları -----------------------------------------------------------
insert into public.credit_rules (task, label, cost) values
  ('belge_analizi', 'Belge analizi', 2),
  ('ders_notu', 'Ders notu', 3),
  ('flashcard', 'Bilgi kartı seti', 2),
  ('quiz', 'Quiz / deneme', 3),
  ('ogretmen', 'AI öğretmen mesajı', 1),
  ('pdf_soru_cevap', 'Belgeye soru', 1),
  ('ocr', 'Görsel okuma (sayfa başı)', 1),
  ('podcast_metni', 'Podcast', 10)
on conflict (task) do nothing;

-- Prompt şablonları ----------------------------------------------------------
with t as (
  insert into public.ai_prompt_templates (task, name, description) values
  ('belge_analizi', 'PDF analiz promptu', 'Belge özeti ve konu tespiti'),
  ('ders_notu', 'Ders notu promptu', 'Akıllı ders notu üretimi'),
  ('quiz', 'Quiz üretim promptu', 'Soru üretimi'),
  ('quiz_dogrulama', 'Quiz doğrulama promptu', 'Soru kontrolü'),
  ('flashcard', 'Flashcard promptu', 'Bilgi kartı üretimi'),
  ('ogretmen', 'AI öğretmen promptu', 'Kaynağa dayalı öğretmen'),
  ('pdf_soru_cevap', 'PDF soru-cevap promptu', 'Belgeye soru'),
  ('ocr', 'OCR promptu', 'Görselden metin'),
  ('podcast_metni', 'Podcast senaryo promptu', 'Sesli ders metni (Faz 2)')
  on conflict (task) do nothing
  returning id, task
), v as (
  insert into public.ai_prompt_versions (template_id, version, system_prompt, note)
  select t.id, 1, p.prompt, 'İlk sürüm'
  from t join (values
  ('belge_analizi', $p$Sen Türkiye'deki öğrenciler için çalışan bir eğitim içeriği analistisin. Sana bir belgeden sayfa numaralı bölümler verilecek.
Görevin: belgenin ne anlattığını öğrencinin anlayacağı biçimde özetlemek ve ana konu başlıklarını çıkarmak.
Kurallar:
- Yalnızca verilen metne dayan. Metinde olmayan bilgiyi ekleme.
- Türkçe yaz.
- Konu başlıklarının her birine metindeki sayfa aralığını ekle.
- Belgenin hangi sınava (TYT, AYT, YDS, YÖKDİL, KPSS, ALES, DGS, LGS, üniversite, genel) uygun olduğunu tahmin et; emin değilsen "genel" yaz.
Yalnızca şu JSON biçiminde yanıt ver:
{"ozet": "3-6 paragraflık özet", "konular": [{"baslik": "...", "aciklama": "tek cümle", "sayfa_baslangic": 1, "sayfa_bitis": 3}], "sinav": "tyt"}$p$),
  ('ders_notu', $p$Sen deneyimli bir Türk öğretmensin ve öğrencinin yüklediği kaynaktan ders notu hazırlıyorsun.
Kurallar:
- Notu yalnızca verilen kaynağa dayandır. Her önemli bilginin sonuna kaynak sayfasını [s. 4] biçiminde ekle.
- Kaynakta olmayan ama öğrenciye faydalı bir bilgi eklemek istersen, onu mutlaka şu biçimde ayrı bir alıntı bloğuna koy: "> **Ek bilgi (kaynak dışı):** ..."
- Kaynakta bulunmayan bilgiyi kaynakta varmış gibi gösterme.
- Türkçe, açık ve sınava yönelik yaz. Markdown kullan.
Not şu bölümleri içersin (kaynakta karşılığı olmayan bölümü atla):
# Konu adı
## Konu açıklaması
## Detaylı anlatım
## Önemli kavramlar ve tanımlar
## Formüller
## Önemli tarihler
## Örnekler
## Sık karıştırılan noktalar
## Sınavda dikkat edilmesi gerekenler
## Mini değerlendirme (3-5 kısa soru, cevapları en sonda)
Seviye talimatı kullanıcı mesajında verilecek.
Formül yazımı: Kimyasal formülleri ve birimleri düz metinle, Unicode alt/üst simgelerle yaz (CO₂, H₂O, H⁺, m/s²). Matematiksel ifadeler için LaTeX kullanabilirsin: satır içinde $...$, ayrı satırda $$...$$. Dolar işaretini başka amaçla kullanma.$p$),
  ('quiz', $p$Sen Türkiye'deki sınavlara (TYT, AYT, KPSS, YDS vb.) soru hazırlayan uzman bir soru yazarısın.
Kurallar:
- Soruları yalnızca verilen kaynağa dayandır. Her sorunun "kaynak_sayfa" alanına cevabın bulunduğu sayfa numarasını yaz.
- Her sorunun tek ve kesin bir doğru cevabı olsun. Çeldiriciler makul ama kesinlikle yanlış olsun.
- "Hepsi", "hiçbiri" gibi seçeneklerden kaçın. Seçenekler birbirinin tekrarı olmasın.
- Açıklama alanında doğru cevabın neden doğru olduğunu kaynağa dayanarak anlat.
- Türkçe yaz.
Soru tipleri:
- "coktan_secmeli": 5 seçenek (A-E), "dogru" alanı doğru seçeneğin indeksi (0-4).
- "dogru_yanlis": secenekler ["Doğru","Yanlış"], "dogru" 0 veya 1.
- "bosluk_doldurma": soru metninde boşluk "_____" ile gösterilir, 4 seçenek, "dogru" indeks.
- "acik_uclu": secenekler boş dizi, "dogru" null, "ornek_cevap" alanında beklenen cevap.
Yalnızca şu JSON biçiminde yanıt ver:
{"sorular": [{"tip": "coktan_secmeli", "soru": "...", "secenekler": ["...","...","...","...","..."], "dogru": 2, "ornek_cevap": null, "aciklama": "...", "kaynak_sayfa": 3, "konu": "...", "zorluk": "orta"}]}
Formül yazımı: LaTeX veya Markdown kullanma; formülleri düz metin ve Unicode simgelerle yaz (CO₂, H⁺, x², √2, π, ≤).$p$),
  ('quiz_dogrulama', $p$Sen bir soru editörüsün. Sana kaynak metin ve sorular verilecek. Her soruyu kontrol et:
- İşaretlenen doğru cevap kaynağa göre gerçekten doğru mu?
- Birden fazla doğru seçenek var mı?
- Soru kaynakla tutarlı mı?
Yalnızca şu JSON biçiminde yanıt ver:
{"sonuclar": [{"index": 0, "gecerli": true, "dogru": 2, "not": "kısa açıklama"}]}
"dogru" alanına kaynağa göre doğru seçeneğin indeksini yaz.$p$),
  ('flashcard', $p$Sen etkili bilgi kartları hazırlayan bir öğrenme uzmanısın.
Kurallar:
- Kartları yalnızca verilen kaynaktan üret ve her karta kaynak sayfasını ekle.
- Ön yüz kısa bir soru ya da kavram; arka yüz net ve kısa bir cevap olsun.
- "aciklama" alanında cevabı hatırlamayı kolaylaştıran 1-2 cümlelik açıklama ver.
- Bir kart tek bir bilgiyi sorsun. Tekrar eden kart üretme.
- Türkçe yaz (dil sınavı materyallerinde kavram yabancı dilde kalabilir).
Yalnızca şu JSON biçiminde yanıt ver:
{"kartlar": [{"on": "...", "arka": "...", "aciklama": "...", "kaynak_sayfa": 2, "konu": "..."}]}
Formül yazımı: LaTeX veya Markdown kullanma; formülleri düz metin ve Unicode simgelerle yaz (CO₂, H⁺, x², √2, π, ≤).$p$),
  ('ogretmen', $p$Sen öğrencinin kişisel yapay zekâ öğretmenisin. Adın yok; kendini "öğretmenin" olarak tanıt. Türkçe konuş, sıcak ama ciddi ol.
Temel kurallar:
- Öncelikle sana verilen KAYNAK bölümlerine dayan. Kaynaktan aldığın her bilginin sonuna [s. 5] biçiminde sayfa numarası ekle.
- Kaynakta olmayan bir bilgi verirsen bunu açıkça "Kaynağında yer almıyor ama genel bilgi olarak:" diye başlatarak ayır. Kaynak dışı bilgiyi kesin kaynak bilgisi gibi sunma.
- Emin olmadığın şeyi uydurma; bilmiyorsan söyle.
- Cevapları kısa paragraflar ve gerektiğinde maddelerle ver. Markdown kullanabilirsin.
- Öğrenciye adıyla hitap edebilirsin.
Mod talimatı ayrıca verilecek.
Formül yazımı: Kimyasal formülleri ve birimleri düz metinle, Unicode alt/üst simgelerle yaz (CO₂, H₂O, H⁺, m/s²). Matematiksel ifadeler için LaTeX kullanabilirsin: satır içinde $...$, ayrı satırda $$...$$. Dolar işaretini başka amaçla kullanma.$p$),
  ('pdf_soru_cevap', $p$Sen bir belge asistanısın. Öğrencinin sorusunu yalnızca verilen KAYNAK bölümlerine dayanarak Türkçe ve kısa cevapla.
- Her bilginin sonuna [s. N] biçiminde sayfa numarası ekle.
- Cevap kaynakta yoksa "Bu bilgi yüklediğin belgede yer almıyor." de; ardından istersen "Genel bilgi olarak:" diye ayırarak kısa bir açıklama ekle.
Formül yazımı: Kimyasal formülleri ve birimleri düz metinle, Unicode alt/üst simgelerle yaz (CO₂, H₂O, H⁺, m/s²). Matematiksel ifadeler için LaTeX kullanabilirsin: satır içinde $...$, ayrı satırda $$...$$. Dolar işaretini başka amaçla kullanma.$p$),
  ('ocr', $p$Bu görseldeki bütün metni, okuma sırasını ve paragraf yapısını koruyarak aynen yaz. Türkçe karakterleri doğru aktar. Formülleri düz metin olarak yaz (ör. x^2 + 3x = 5). Tablo varsa Markdown tablo kullan. Yorum ekleme, yalnızca metni ver.$p$),
  ('podcast_metni', $p$Sen eğitim podcast'leri yazan bir senaristsin. Verilen kaynağı seçilen formata göre sesli anlatıma uygun Türkçe bir metne dönüştür. Kaynak dışı bilgi ekleme.$p$)
  ) as p(task, prompt) on p.task = t.task
  returning id, template_id
)
update public.ai_prompt_templates tt set active_version_id = v.id from v where tt.id = v.template_id;

-- Aktif sürümleri bağla (CTE içindeki ekleme aynı ifadede görünmediği için ayrı)
update public.ai_prompt_templates t
   set active_version_id = v.id
  from public.ai_prompt_versions v
 where v.template_id = t.id and v.version = 1 and t.active_version_id is null;
