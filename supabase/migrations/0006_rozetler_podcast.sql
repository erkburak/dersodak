-- =====================================================================
-- 0006: Rozetler ve podcast (sesli ders)
-- =====================================================================

-- ---------------------------------------------------------------------
-- Rozetler
-- ---------------------------------------------------------------------
alter table public.achievements
  add column if not exists category text not null default 'baslangic',
  add column if not exists sort_order int not null default 0,
  add column if not exists is_secret boolean not null default false;

alter table public.user_achievements add column if not exists seen_at timestamptz;
create index if not exists user_achievements_gorulmemis on public.user_achievements (user_id) where seen_at is null;

-- Ölçütler: {"metrik": eşik}. Metrikler src/lib/gamification/badges.ts içinde hesaplanır.
insert into public.achievements (slug, name, description, icon, criteria, points, category, sort_order, is_secret) values
  ('ilk-belge',       'İlk adım',              'İlk belgeni veya videonu yükleyip analiz et.',             '📄', '{"documents": 1}',        10, 'baslangic', 10, false),
  ('ilk-quiz',        'Isınma turu',           'İlk quizini bitir.',                                       '📝', '{"quizzes": 1}',          10, 'baslangic', 20, false),
  ('ilk-ders',        'Derse hoş geldin',      'AI öğretmene ilk sorunu sor.',                             '🎓', '{"teacher_messages": 1}', 10, 'baslangic', 30, false),
  ('ilk-podcast',     'Kulak misafiri',        'İlk podcastini oluştur.',                                  '🎧', '{"podcasts": 1}',         10, 'baslangic', 40, false),
  ('ilk-kitapcik',    'Kitap kurdu',           'İlk çalışma kitapçığını oluştur.',                         '📚', '{"booklets": 1}',         10, 'baslangic', 50, false),
  ('quiz-10',         'Soru avcısı',           '10 quiz bitir.',                                           '🎯', '{"quizzes": 10}',         30, 'quiz',      10, false),
  ('dogru-100',       'Yüz doğru',             'Toplam 100 soruya doğru cevap ver.',                       '✅', '{"correct": 100}',        30, 'quiz',      20, false),
  ('dogru-500',       'Bilgi yağmuru',         'Toplam 500 soruya doğru cevap ver.',                       '🌧️', '{"correct": 500}',        60, 'quiz',      30, false),
  ('tam-isabet',      'Tam isabet',            'En az 10 soruluk bir quizden %100 al.',                    '💯', '{"perfect_quizzes": 1}',  25, 'quiz',      40, false),
  ('kart-100',        'Kart ustası',           '100 bilgi kartı tekrarı yap.',                             '🃏', '{"reviews": 100}',        30, 'kart',      10, false),
  ('kart-500',        'Hafıza sarayı',         '500 bilgi kartı tekrarı yap.',                             '🧠', '{"reviews": 500}',        60, 'kart',      20, false),
  ('seri-3',          'Isınıyoruz',            '3 gün üst üste çalış.',                                    '🔥', '{"streak": 3}',           15, 'seri',      10, false),
  ('seri-7',          'Bir hafta',             '7 gün üst üste çalış.',                                    '🗓️', '{"streak": 7}',           50, 'seri',      20, false),
  ('seri-30',         'Durdurulamaz',          '30 gün üst üste çalış.',                                   '☄️', '{"streak": 30}',         150, 'seri',      30, false),
  ('hedef-7',         'Sözünün eri',           'Günlük çalışma hedefini 7 farklı günde tamamla.',          '🎖️', '{"goal_days": 7}',        40, 'seri',      40, false),
  ('saat-10',         'On saat kulübü',        'Toplam 10 saat çalış.',                                    '⏳', '{"study_minutes": 600}',  40, 'seri',      50, false),
  ('ilk-arkadas',     'Çalışma arkadaşı',      'İlk arkadaşını ekle.',                                     '🤝', '{"friends": 1}',          10, 'sosyal',    10, false),
  ('ilk-galibiyet',   'İlk zafer',             'Bir arkadaşına karşı yarışma kazan.',                      '⚔️', '{"challenge_wins": 1}',   20, 'sosyal',    20, false),
  ('galibiyet-10',    'Arena şampiyonu',       '10 yarışma kazan.',                                        '🏆', '{"challenge_wins": 10}',  60, 'sosyal',    30, false),
  ('lig-gumus',       'Gümüş yolcu',           'Gümüş Lig''e yüksel.',                                     '🥈', '{"league_level": 2}',     20, 'lig',       10, false),
  ('lig-altin',       'Altın çağ',             'Altın Lig''e yüksel.',                                     '🥇', '{"league_level": 3}',     40, 'lig',       20, false),
  ('lig-elmas',       'Elmas zihin',           'Elmas Lig''e yüksel.',                                     '💎', '{"league_level": 4}',     80, 'lig',       30, false),
  ('hafta-birincisi', 'Haftanın yıldızı',      'Bir haftayı lig grubunda birinci bitir.',                  '🌟', '{"league_firsts": 1}',    30, 'lig',       40, false),
  ('gece-kusu',       'Gece kuşu',             'Gece yarısından sonra (00.00–04.00 arası) çalış.',         '🦉', '{"night_sessions": 1}',   15, 'gizli',     10, true),
  ('erkenci',         'Erkenci kuş',           'Sabah 07.00''den önce çalışmaya başla.',                   '🐦', '{"early_sessions": 1}',   15, 'gizli',     20, true)
on conflict (slug) do update set
  name = excluded.name, description = excluded.description, icon = excluded.icon, criteria = excluded.criteria,
  points = excluded.points, category = excluded.category, sort_order = excluded.sort_order, is_secret = excluded.is_secret;

-- ---------------------------------------------------------------------
-- Podcast
-- ---------------------------------------------------------------------
alter table public.audio_generations
  add column if not exists size_bytes int,
  add column if not exists listened_seconds int not null default 0;
create index if not exists audio_generations_kullanici on public.audio_generations (user_id, created_at desc);
create index if not exists audio_generations_belge on public.audio_generations (document_id);

-- Ses dosyaları özel depoda; her kullanıcı yalnızca kendi klasörüne erişir.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sesler', 'sesler', false, 52428800, array['audio/mpeg'])
on conflict (id) do nothing;
drop policy if exists "ses yukle" on storage.objects;
drop policy if exists "ses oku" on storage.objects;
drop policy if exists "ses sil" on storage.objects;
create policy "ses yukle" on storage.objects for insert to authenticated
  with check (bucket_id = 'sesler' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "ses oku" on storage.objects for select to authenticated
  using (bucket_id = 'sesler' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "ses sil" on storage.objects for delete to authenticated
  using (bucket_id = 'sesler' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Seslendirme modelleri (sağlayıcı listesinde görünmüyorlar; fiyatlar 1M token başına USD,
-- Google AI Studio fiyat sayfası, 31 Aralık 2026'ya kadar geçerli).
insert into public.ai_models (provider_id, model_id, display_name, kind, input_price_per_mtok, output_price_per_mtok, source)
select 'gemini', m.id, m.name, 'ses', m.i, m.o, 'manuel'
from (values
  ('gemini-3.8-flash-lite-tts', 'Gemini 3.8 Flash-Lite TTS', 0.50::numeric, 6.00::numeric),
  ('gemini-3.8-flash-tts',      'Gemini 3.8 Flash TTS',      0.50::numeric, 9.00::numeric)
) as m(id, name, i, o)
where exists (select 1 from public.ai_providers where id = 'gemini')
on conflict (provider_id, model_id) do update set kind = 'ses', display_name = excluded.display_name,
  input_price_per_mtok = coalesce(ai_models.input_price_per_mtok, excluded.input_price_per_mtok),
  output_price_per_mtok = coalesce(ai_models.output_price_per_mtok, excluded.output_price_per_mtok);

-- Seslendirme görevi
insert into public.ai_task_routes (task, label, description, provider_id, model_id, max_tokens, temperature, timeout_ms, max_retries, daily_limit_per_user, thinking_level) values
  ('podcast_ses', 'Podcast seslendirme', 'Podcast metnini sese çevirir (yalnızca seslendirme destekleyen sağlayıcılar)', 'gemini', 'gemini-3.8-flash-lite-tts', 16000, null, 300000, 1, 40, null)
on conflict (task) do nothing;

-- Podcast metni: diğer içerik görevleri gibi Gemini'ye (anahtarı tanımlı tek sağlayıcı)
update public.ai_task_routes set provider_id = 'gemini', model_id = 'gemini-3.8-flash', max_tokens = 16000
 where task = 'podcast_metni' and model_id is null
   and exists (select 1 from public.ai_providers where id = 'gemini' and api_key_encrypted is not null);

-- Krediler: metin + her ~3 dakikalık ses için ayrı ücret (src/lib/generators/podcast.ts)
update public.credit_rules set label = 'Podcast metni', cost = 2 where task = 'podcast_metni' and cost = 10;
insert into public.credit_rules (task, label, cost) values ('podcast_ses', 'Podcast seslendirme (her ~3 dakika)', 2)
on conflict (task) do nothing;

-- Podcast metni promptu: 2. sürüm (JSON çıktı, sesli okumaya uygun yazım)
insert into public.ai_prompt_versions (template_id, version, system_prompt, note)
select t.id, coalesce((select max(version) from public.ai_prompt_versions v where v.template_id = t.id), 0) + 1, $p$Sen Türkiye'deki öğrenciler için eğitim podcast'i yazan deneyimli bir öğretmen ve senaristsin.
Sana sayfa numaralı KAYNAK ve podcast formatı verilecek. Yüksek sesle okunacak bir metin yazacaksın.
Kurallar:
- Yalnızca kaynağa dayan. Kaynakta olmayan bir bilgi eklersen bunu konuşmada açıkça söyle ("Kaynakta geçmiyor ama şunu da bilmekte fayda var: ...").
- Metin seslendirilecek: Markdown, madde işareti, emoji, tablo, LaTeX, kaynak etiketi ([s. 3]) veya parantez içi not kullanma.
- Sembolleri ve formülleri okunduğu gibi yaz: "x²" yerine "x kare", "%25" yerine "yüzde yirmi beş", "CO₂" yerine "karbondioksit". Kısaltmaların okunuşu belirsizse açık hâlini yaz.
- Cümleler kısa ve doğal olsun; samimi bir konuşma dili kullan ama bilgiyi doğru aktar.
- Önemli noktaları vurgula; sonunda kısa bir toparlama yap.
- Metni anlamlı bölümlere ayır ve her bölüme kısa bir başlık ver. Başlıklar okunmaz, yalnızca bölüm listesinde görünür.
- Konuşmacılar: "ogretmen" ve iki kişilik formatlarda "ogrenci". Tek kişilik formatlarda yalnızca "ogretmen" kullan.
- Türkçe yaz.
Yalnızca şu JSON biçiminde cevap ver:
{"baslik": "Podcast başlığı", "bolumler": [{"baslik": "Bölüm başlığı", "satirlar": [{"konusmaci": "ogretmen", "metin": "..."}]}]}$p$, 'JSON bölümlü senaryo, seslendirmeye uygun yazım'
from public.ai_prompt_templates t
where t.task = 'podcast_metni'
  and not exists (select 1 from public.ai_prompt_versions v where v.template_id = t.id and v.note = 'JSON bölümlü senaryo, seslendirmeye uygun yazım');

update public.ai_prompt_templates t
   set active_version_id = v.id
  from public.ai_prompt_versions v
 where t.task = 'podcast_metni' and v.template_id = t.id and v.note = 'JSON bölümlü senaryo, seslendirmeye uygun yazım';

-- Seslendirme ayarları (Gemini hazır ses adları)
insert into public.admin_settings (key, value) values
  ('podcast_ses_ogretmen', '"Sulafat"'),
  ('podcast_ses_ogrenci', '"Puck"')
on conflict (key) do nothing;
