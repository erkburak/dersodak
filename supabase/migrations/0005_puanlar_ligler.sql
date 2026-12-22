-- Faz 3: puan kaynakları, günlük görevler ve haftalık ligler (Bronz → Gümüş → Altın → Elmas).
-- Puanlar yalnızca sunucuda, öğrenme etkinliklerinden verilir; ödeme puan kazandırmaz.

-- Lig haftası Türkiye saatine göre pazartesi 00:00'da başlar.
create or replace function public.lig_hafta(ts timestamptz) returns date
language sql immutable as $$ select date_trunc('week', ts at time zone 'Europe/Istanbul')::date $$;

create or replace function public.lig_hafta_baslangic(d date) returns timestamptz
language sql immutable as $$ select d::timestamp at time zone 'Europe/Istanbul' $$;

-- Aynı olay için iki kez puan verilmesini engelleyen anahtar (ör. "quiz:<deneme id>", "hedef:2026-12-21").
alter table public.point_events add column if not exists ref_key text;
create unique index if not exists point_events_tekil on public.point_events (user_id, source, ref_key) where ref_key is not null;
create index if not exists point_events_kaynak on public.point_events (user_id, source, created_at desc);

create table if not exists public.league_cohorts (
  id uuid primary key default gen_random_uuid(),
  week_start date not null,
  league text not null check (league in ('bronz','gumus','altin','elmas')),
  settled_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists league_cohorts_hafta on public.league_cohorts (week_start, league);
alter table public.league_cohorts enable row level security;

alter table public.leaderboards add column if not exists cohort_id uuid references public.league_cohorts(id) on delete cascade;
alter table public.leaderboards add column if not exists outcome text check (outcome in ('yukseldi','dustu','kaldi'));
alter table public.leaderboards add column if not exists seen_at timestamptz;
alter table public.leaderboards add column if not exists created_at timestamptz not null default now();
create index if not exists leaderboards_grup on public.leaderboards (cohort_id);
create index if not exists leaderboards_kullanici on public.leaderboards (user_id, period_start desc);

-- Lig tablosu herkese açık olmasın (KVKK): kullanıcı yalnızca kendi satırını okur; sıralama sunucuda hazırlanır.
drop policy if exists "lig tablosu" on public.leaderboards;
drop policy if exists "sahibi okur" on public.leaderboards;
create policy "sahibi okur" on public.leaderboards for select using (user_id = (select auth.uid()));

insert into public.admin_settings (key, value) values
  ('puan_quiz_dogru', '2'),
  ('puan_quiz_tamamlama', '5'),
  ('puan_quiz_gunluk_sinir', '150'),
  ('puan_kart_tekrar', '1'),
  ('puan_kart_gunluk_sinir', '60'),
  ('puan_gunluk_hedef', '20'),
  ('puan_gunluk_gorevler', '25'),
  ('gorev_kart_sayisi', '10'),
  ('gorev_soru_sayisi', '10'),
  ('lig_grup_boyutu', '30'),
  ('lig_yukselme_yuzde', '20'),
  ('lig_dusme_yuzde', '20'),
  ('lig_yukselme_min_puan', '50')
on conflict (key) do nothing;
