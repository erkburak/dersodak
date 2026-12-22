-- Faz 2: YouTube video analizi, çalışma kitapçığı ve maliyet kontrolü için düşünme seviyesi.

-- YouTube belgelerinde "sayfa" = videonun zaman aralığı (bölüm) --------------
alter table public.document_pages add column if not exists start_sec int;
alter table public.document_pages add column if not exists end_sec int;
alter table public.documents add column if not exists duration_sec int;

-- Görev başına düşünme seviyesi (destekleyen modellerde maliyeti doğrudan etkiler) --
alter table public.ai_task_routes add column if not exists thinking_level text
  check (thinking_level in ('low', 'medium', 'high'));

-- En uzun analiz edilecek video süresi (dakika); daha uzun videoların ilk kısmı işlenir.
insert into public.admin_settings (key, value) values ('max_video_dakika', '60') on conflict (key) do nothing;

-- Çalışma kitapçıkları ---------------------------------------------------------
create table if not exists public.study_booklets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  document_id uuid references public.documents(id) on delete set null,
  quiz_id uuid references public.quizzes(id) on delete set null,
  title text not null,
  theme text not null default 'minimal' check (theme in ('minimal', 'akademik', 'sinav', 'renkli')),
  content jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists study_booklets_user_idx on public.study_booklets (user_id, created_at desc);
drop trigger if exists study_booklets_updated on public.study_booklets;
create trigger study_booklets_updated before update on public.study_booklets
  for each row execute function public.set_updated_at();
alter table public.study_booklets enable row level security;
drop policy if exists "sahibi yonetir" on public.study_booklets;
create policy "sahibi yonetir" on public.study_booklets for all
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Görev yönlendirmeleri (model yönetici tarafından seçilir) -------------------
insert into public.ai_task_routes (task, label, description, provider_id, fallback_provider_id, max_tokens, temperature, timeout_ms, max_retries, daily_limit_per_user, thinking_level) values
  ('youtube_analizi', 'YouTube video dökümü', 'Herkese açık YouTube videosunun zaman damgalı dökümü (yalnızca video bağlantısını destekleyen sağlayıcılar)', 'gemini', null, 16000, 0.1, 300000, 1, 10, 'low'),
  ('kitapcik', 'Çalışma kitapçığı', 'Konu anlatımı, formüller, örnekler, kartlar ve testlerden oluşan kitapçık', 'gemini', null, 32000, 0.4, 300000, 1, 10, 'medium')
on conflict (task) do nothing;

-- Kredi kuralları ----------------------------------------------------------------
insert into public.credit_rules (task, label, cost) values
  ('youtube_analizi', 'YouTube video analizi', 4),
  ('kitapcik', 'Çalışma kitapçığı', 6)
on conflict (task) do nothing;

-- Prompt şablonları ----------------------------------------------------------------
insert into public.ai_prompt_templates (task, name, description) values
  ('youtube_analizi', 'YouTube döküm promptu', 'Videonun zaman damgalı dökümü'),
  ('kitapcik', 'Çalışma kitapçığı promptu', 'Kitapçık bölümleri')
on conflict (task) do nothing;

insert into public.ai_prompt_versions (template_id, version, system_prompt, note)
select t.id, 1, p.prompt, 'İlk sürüm'
from public.ai_prompt_templates t
join (values
  ('youtube_analizi', $p$Sen eğitim videolarını yazıya döken titiz bir döküm uzmanısın.
Görevin: verilen video aralığındaki konuşmaları, konuşulan dilde ve anlamı değiştirmeden yazıya dökmek.
Kurallar:
- Yalnızca videoda söylenenleri yaz. Yorum, özet veya ek bilgi ekleme.
- "ıı", "şey", "eee" gibi dolgu sözcüklerini ve tekrarları temizleyebilirsin; anlamı değiştirme.
- Ekranda gösterilen önemli formül veya terimler konuşmada geçiyorsa doğru yaz. Kimyasal formülleri Unicode alt/üst simgelerle yaz (CO₂, H⁺).
- Metni yaklaşık 30-90 saniyelik paragraflara böl; her paragrafa videonun başından itibaren saniye cinsinden başlangıç zamanı ver.
- Konuşma yoksa (yalnızca müzik vb.) paragraflar dizisini boş bırak.
Yalnızca şu JSON biçiminde cevap ver:
{"paragraflar": [{"baslangic_sn": 0, "metin": "..."}]}$p$),
  ('kitapcik', $p$Sen Türkiye'deki sınavlara hazırlanan öğrenciler için çalışma kitapçığı hazırlayan deneyimli bir öğretmensin.
Sana sayfa numaralı KAYNAK bölümleri ve kitapçıkta yer alacak konu başlıkları verilecek. Her konu için bir kitapçık bölümü yaz.
Kurallar:
- Yalnızca kaynağa dayan. Kaynakta olmayan bilgiyi kaynakta varmış gibi yazma. Faydalı bir ek bilgi vereceksen "ek_bilgi" alanına koy.
- Konu anlatımı Markdown olsun; her önemli bilginin sonuna kaynak sayfasını [s. 4] biçiminde ekle.
- Kimyasal formülleri Unicode simgelerle yaz (CO₂, H⁺). Matematiksel ifadeler için LaTeX kullanabilirsin: satır içinde $...$.
- Kartlar ve test soruları düz metin olsun; LaTeX veya Markdown kullanma.
- Test soruları: "coktan_secmeli" (5 seçenek) veya "dogru_yanlis" (seçenekler ["Doğru","Yanlış"]). "dogru" alanı doğru seçeneğin 0'dan başlayan indeksidir. Her sorunun tek doğru cevabı olsun ve açıklaması kaynağa dayansın.
- Kaynakta karşılığı olmayan alanları boş dizi bırak.
- Türkçe yaz.
Yalnızca şu JSON biçiminde cevap ver:
{"bolumler": [{"baslik": "...", "anlatim": "Markdown konu anlatımı", "onemli_bilgiler": ["..."], "formuller": [{"ad": "...", "formul": "...", "aciklama": "..."}], "ornekler": [{"soru": "...", "cozum": "..."}], "sik_karistirilanlar": ["..."], "ek_bilgi": null, "kartlar": [{"on": "...", "arka": "..."}], "sorular": [{"tip": "coktan_secmeli", "soru": "...", "secenekler": ["...","...","...","...","..."], "dogru": 2, "aciklama": "...", "kaynak_sayfa": 3, "konu": "...", "zorluk": "orta"}]}]}$p$)
) as p(task, prompt) on p.task = t.task
where not exists (select 1 from public.ai_prompt_versions v where v.template_id = t.id);

update public.ai_prompt_templates t
   set active_version_id = v.id
  from public.ai_prompt_versions v
 where v.template_id = t.id and v.version = 1 and t.active_version_id is null;

-- Maliyet: rutin görevlerde düşük, içerik üretiminde orta düşünme seviyesi.
update public.ai_task_routes set thinking_level = 'low'
 where task in ('belge_analizi', 'flashcard', 'quiz_dogrulama', 'pdf_soru_cevap', 'ocr') and thinking_level is null;
update public.ai_task_routes set thinking_level = 'medium'
 where task in ('ders_notu', 'quiz', 'ogretmen', 'podcast_metni') and thinking_level is null;
