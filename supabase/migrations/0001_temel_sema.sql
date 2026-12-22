-- =====================================================================
-- Dersodak — Temel şema (Faz 1–4 vizyonunu destekler)
-- Sunucu tarafı yazımlar doğrudan Postgres bağlantısıyla yapılır;
-- PostgREST (publishable key) yüzeyi RLS ile korunur.
-- =====================================================================

create extension if not exists vector with schema extensions;
create extension if not exists citext with schema extensions;

-- ---------------------------------------------------------------------
-- Yardımcılar
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

create or replace function public.generate_user_code() returns text
language plpgsql as $$
declare
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code text;
  i int;
begin
  loop
    code := '';
    for i in 1..8 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.profiles where user_code = code);
  end loop;
  return code;
end $$;

-- ---------------------------------------------------------------------
-- Kullanıcılar
-- ---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  username extensions.citext unique,
  user_code text not null unique,
  avatar_url text,
  role text not null default 'user' check (role in ('user','admin')),
  is_active boolean not null default true,
  onboarding_completed boolean not null default false,
  daily_goal_minutes int check (daily_goal_minutes between 5 and 600),
  plan_slug text not null default 'ucretsiz',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();

create table public.user_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  profile_visibility text not null default 'arkadaslar' check (profile_visibility in ('herkes','arkadaslar','gizli')),
  allow_friend_requests boolean not null default true,
  show_in_leaderboards boolean not null default true,
  email_notifications boolean not null default true,
  teacher_style text not null default 'standart',
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Sınav & ders kataloğu
-- ---------------------------------------------------------------------
create table public.exam_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  sort_order int not null default 0
);

create table public.exams (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.exam_categories(id) on delete set null,
  slug text not null unique,
  name text not null,
  short_description text,
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams(id) on delete cascade,
  slug text not null,
  name text not null,
  sort_order int not null default 0,
  unique (exam_id, slug)
);

create table public.units (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  slug text not null,
  name text not null,
  sort_order int not null default 0,
  unique (subject_id, slug)
);

create table public.topics (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  unit_id uuid references public.units(id) on delete set null,
  slug text not null,
  name text not null,
  sort_order int not null default 0,
  unique (subject_id, slug)
);

create table public.user_exam_targets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  exam_id uuid not null references public.exams(id) on delete cascade,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (user_id, exam_id)
);
create index on public.user_exam_targets (user_id);

-- ---------------------------------------------------------------------
-- Dokümanlar
-- ---------------------------------------------------------------------
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  file_name text,
  mime_type text,
  size_bytes bigint,
  storage_path text,
  source_type text not null default 'dosya' check (source_type in ('dosya','youtube','metin')),
  source_url text,
  status text not null default 'yuklendi' check (status in ('yuklendi','isleniyor','hazir','hata')),
  error_message text,
  page_count int,
  char_count int,
  exam_id uuid references public.exams(id) on delete set null,
  subject_id uuid references public.subjects(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.documents (user_id, created_at desc);
create trigger documents_updated before update on public.documents
  for each row execute function public.set_updated_at();

create table public.document_pages (
  id bigint generated always as identity primary key,
  document_id uuid not null references public.documents(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  page_number int not null,
  content text not null,
  unique (document_id, page_number)
);

create table public.document_chunks (
  id bigint generated always as identity primary key,
  document_id uuid not null references public.documents(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  chunk_index int not null,
  page_start int not null,
  page_end int not null,
  heading text,
  content text not null,
  token_estimate int not null default 0,
  embedding extensions.vector,
  embedding_model text,
  fts tsvector generated always as (to_tsvector('turkish'::regconfig, coalesce(heading,'') || ' ' || content)) stored,
  unique (document_id, chunk_index)
);
create index on public.document_chunks using gin (fts);
create index on public.document_chunks (document_id);

create table public.document_analyses (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null unique references public.documents(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  summary text,
  topics jsonb not null default '[]'::jsonb,
  suggested_exam text,
  created_at timestamptz not null default now()
);

-- Arka plan işleri (analiz, not, kart, quiz, podcast...)
create table public.generation_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  document_id uuid references public.documents(id) on delete cascade,
  kind text not null,
  status text not null default 'bekliyor' check (status in ('bekliyor','calisiyor','tamamlandi','hata')),
  params jsonb not null default '{}'::jsonb,
  result_type text,
  result_id uuid,
  progress int not null default 0,
  error_message text,
  credit_transaction_id bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);
create index on public.generation_jobs (user_id, created_at desc);
create index on public.generation_jobs (document_id);
create trigger generation_jobs_updated before update on public.generation_jobs
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Ders notları
-- ---------------------------------------------------------------------
create table public.generated_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  document_id uuid references public.documents(id) on delete set null,
  title text not null,
  level text not null check (level in ('hizli','standart','detayli')),
  content_md text not null,
  is_edited boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.generated_notes (user_id, created_at desc);
create trigger generated_notes_updated before update on public.generated_notes
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Bilgi kartları
-- ---------------------------------------------------------------------
create table public.flashcard_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  document_id uuid references public.documents(id) on delete set null,
  title text not null,
  description text,
  is_public boolean not null default false,
  share_slug text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.flashcard_sets (user_id, created_at desc);

create table public.flashcards (
  id uuid primary key default gen_random_uuid(),
  set_id uuid not null references public.flashcard_sets(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  position int not null default 0,
  front text not null,
  back text not null,
  explanation text,
  source_page int,
  topic text,
  is_favorite boolean not null default false,
  ease numeric(4,2) not null default 2.50,
  interval_days numeric(8,2) not null default 0,
  repetitions int not null default 0,
  lapses int not null default 0,
  due_at timestamptz not null default now(),
  last_reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.flashcards (set_id, position);
create index on public.flashcards (user_id, due_at);

create table public.flashcard_reviews (
  id bigint generated always as identity primary key,
  flashcard_id uuid not null references public.flashcards(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  rating text not null check (rating in ('ogrenmedim','zorlandim','ogrendim')),
  prev_interval numeric(8,2),
  new_interval numeric(8,2),
  reviewed_at timestamptz not null default now()
);
create index on public.flashcard_reviews (user_id, reviewed_at desc);

-- ---------------------------------------------------------------------
-- Quiz & deneme
-- ---------------------------------------------------------------------
create table public.quizzes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  document_id uuid references public.documents(id) on delete set null,
  title text not null,
  kind text not null default 'quiz' check (kind in ('quiz','deneme','dogru_yanlis','acik_uclu')),
  difficulty text not null default 'karisik' check (difficulty in ('kolay','orta','zor','karisik')),
  question_types text[] not null default array['coktan_secmeli'],
  time_limit_seconds int,
  question_count int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.quizzes (user_id, created_at desc);

create table public.quiz_questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  position int not null,
  type text not null check (type in ('coktan_secmeli','dogru_yanlis','bosluk_doldurma','eslestirme','acik_uclu')),
  prompt text not null,
  correct_answer text,
  explanation text,
  source_page int,
  topic text,
  difficulty text,
  data jsonb not null default '{}'::jsonb,
  unique (quiz_id, position)
);

create table public.quiz_options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.quiz_questions(id) on delete cascade,
  position int not null,
  label text not null,
  text text not null,
  is_correct boolean not null default false,
  unique (question_id, position)
);

create table public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'devam' check (status in ('devam','tamamlandi')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  duration_seconds int,
  correct_count int not null default 0,
  wrong_count int not null default 0,
  empty_count int not null default 0,
  score_percent numeric(5,2)
);
create index on public.quiz_attempts (user_id, started_at desc);

create table public.quiz_answers (
  id bigint generated always as identity primary key,
  attempt_id uuid not null references public.quiz_attempts(id) on delete cascade,
  question_id uuid not null references public.quiz_questions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  selected_option_id uuid references public.quiz_options(id) on delete set null,
  answer_text text,
  is_correct boolean,
  is_marked boolean not null default false,
  answered_at timestamptz not null default now(),
  unique (attempt_id, question_id)
);

-- ---------------------------------------------------------------------
-- AI öğretmen
-- ---------------------------------------------------------------------
create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  document_id uuid references public.documents(id) on delete set null,
  title text not null,
  mode text not null default 'anlat',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.ai_conversations (user_id, updated_at desc);

create table public.ai_messages (
  id bigint generated always as identity primary key,
  conversation_id uuid not null references public.ai_conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null,
  citations jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index on public.ai_messages (conversation_id, id);

-- ---------------------------------------------------------------------
-- Sesli ders / podcast (Faz 2)
-- ---------------------------------------------------------------------
create table public.audio_generations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  document_id uuid references public.documents(id) on delete set null,
  format text not null check (format in ('kisa_ozet','detayli_ders','sohbet','soru_cevap','hizli_tekrar')),
  title text not null,
  script text,
  storage_path text,
  duration_seconds int,
  chapters jsonb not null default '[]'::jsonb,
  status text not null default 'bekliyor',
  last_position_seconds int not null default 0,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Çalışma takibi & plan
-- ---------------------------------------------------------------------
create table public.study_sessions (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  activity text not null check (activity in ('flashcard','quiz','not','ogretmen','podcast','diger')),
  ref_id uuid,
  started_at timestamptz not null default now(),
  duration_seconds int not null check (duration_seconds between 0 and 43200),
  created_at timestamptz not null default now()
);
create index on public.study_sessions (user_id, started_at desc);

create table public.study_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  exam_id uuid references public.exams(id) on delete set null,
  start_date date,
  end_date date,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.study_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  plan_id uuid references public.study_plans(id) on delete cascade,
  title text not null,
  task_type text not null,
  ref_id uuid,
  due_date date,
  target_count int,
  status text not null default 'bekliyor' check (status in ('bekliyor','tamamlandi','atlandi')),
  completed_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.study_tasks (user_id, due_date);

create table public.learning_progress (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  topic text not null,
  subject_id uuid references public.subjects(id) on delete set null,
  correct_count int not null default 0,
  total_count int not null default 0,
  last_studied_at timestamptz not null default now(),
  unique (user_id, topic)
);

-- ---------------------------------------------------------------------
-- Sosyal (Faz 3)
-- ---------------------------------------------------------------------
create table public.friendship_requests (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null references public.profiles(id) on delete cascade,
  to_user uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'beklemede' check (status in ('beklemede','kabul','red')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  unique (from_user, to_user),
  check (from_user <> to_user)
);

create table public.friendships (
  user_id uuid not null references public.profiles(id) on delete cascade,
  friend_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, friend_id),
  check (user_id <> friend_id)
);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  description text,
  invite_code text not null unique default encode(gen_random_bytes(6), 'hex'),
  is_private boolean not null default true,
  weekly_goal jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'uye' check (role in ('sahip','yonetici','uye')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles(id) on delete cascade,
  group_id uuid references public.groups(id) on delete cascade,
  quiz_id uuid references public.quizzes(id) on delete set null,
  title text not null,
  settings jsonb not null default '{}'::jsonb,
  status text not null default 'bekliyor' check (status in ('bekliyor','aktif','bitti','iptal')),
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.challenge_participants (
  challenge_id uuid not null references public.challenges(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'davetli' check (status in ('davetli','kabul','red','tamamladi')),
  attempt_id uuid references public.quiz_attempts(id) on delete set null,
  score numeric(8,2),
  finished_at timestamptz,
  primary key (challenge_id, user_id)
);

-- Puanlar yalnızca sunucu tarafından yazılır (ödeme puan kazandırmaz)
create table public.point_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  source text not null,
  ref_id uuid,
  points int not null,
  created_at timestamptz not null default now()
);
create index on public.point_events (user_id, created_at desc);

create table public.leaderboards (
  id bigint generated always as identity primary key,
  period_type text not null default 'haftalik',
  period_start date not null,
  league text not null default 'bronz' check (league in ('bronz','gumus','altin','elmas')),
  user_id uuid not null references public.profiles(id) on delete cascade,
  points int not null default 0,
  rank int,
  unique (period_type, period_start, user_id)
);

create table public.achievements (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text not null,
  icon text,
  criteria jsonb not null default '{}'::jsonb,
  points int not null default 0,
  is_active boolean not null default true
);

create table public.user_achievements (
  user_id uuid not null references public.profiles(id) on delete cascade,
  achievement_id uuid not null references public.achievements(id) on delete cascade,
  earned_at timestamptz not null default now(),
  primary key (user_id, achievement_id)
);

-- ---------------------------------------------------------------------
-- Kredi, üyelik, ödeme
-- ---------------------------------------------------------------------
create table public.subscription_plans (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text,
  price_try numeric(10,2),
  billing_interval text check (billing_interval in ('aylik','yillik')),
  monthly_credits int not null default 0,
  features jsonb not null default '[]'::jsonb,
  limits jsonb not null default '{}'::jsonb,
  is_purchasable boolean not null default false,
  is_active boolean not null default true,
  sort_order int not null default 0
);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  plan_id uuid not null references public.subscription_plans(id),
  status text not null check (status in ('aktif','iptal','sona_erdi','beklemede')),
  provider text,
  provider_ref text,
  current_period_start timestamptz,
  current_period_end timestamptz,
  created_at timestamptz not null default now()
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  subscription_id uuid references public.subscriptions(id) on delete set null,
  amount numeric(10,2) not null,
  currency text not null default 'TRY',
  provider text not null,
  provider_ref text,
  status text not null check (status in ('beklemede','basarili','basarisiz','iade')),
  created_at timestamptz not null default now()
);

create table public.credit_wallets (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  balance int not null default 0 check (balance >= 0),
  updated_at timestamptz not null default now()
);

create table public.credit_transactions (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  amount int not null,
  balance_after int not null,
  kind text not null check (kind in ('kayit_bonusu','harcama','iade','admin','abonelik','paket')),
  task text,
  job_id uuid,
  refund_of bigint unique references public.credit_transactions(id),
  description text,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index on public.credit_transactions (user_id, created_at desc);

create table public.credit_rules (
  task text primary key,
  label text not null,
  cost int not null check (cost >= 0),
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null,
  title text not null,
  body text,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.notifications (user_id, created_at desc);

-- ---------------------------------------------------------------------
-- Yapay zekâ yönetimi (yalnızca sunucu erişir — RLS politikası YOK)
-- ---------------------------------------------------------------------
create table public.ai_providers (
  id text primary key check (id in ('gemini','openai','anthropic')),
  name text not null,
  api_key_encrypted text,
  api_key_hint text,
  is_active boolean not null default false,
  default_model text,
  last_tested_at timestamptz,
  last_test_ok boolean,
  last_test_message text,
  updated_at timestamptz not null default now()
);

create table public.ai_models (
  id uuid primary key default gen_random_uuid(),
  provider_id text not null references public.ai_providers(id) on delete cascade,
  model_id text not null,
  display_name text,
  kind text not null default 'metin' check (kind in ('metin','embedding','ses','diger')),
  input_price_per_mtok numeric(12,4),
  output_price_per_mtok numeric(12,4),
  supports_vision boolean not null default false,
  context_window int,
  is_enabled boolean not null default true,
  source text not null default 'api' check (source in ('api','manuel')),
  updated_at timestamptz not null default now(),
  unique (provider_id, model_id)
);

create table public.ai_task_routes (
  task text primary key,
  label text not null,
  description text,
  provider_id text references public.ai_providers(id),
  model_id text,
  fallback_provider_id text references public.ai_providers(id),
  fallback_model_id text,
  fallback_enabled boolean not null default false,
  is_active boolean not null default true,
  max_tokens int not null default 8192 check (max_tokens between 64 and 128000),
  temperature numeric(3,2) check (temperature between 0 and 2),
  timeout_ms int not null default 120000 check (timeout_ms between 5000 and 600000),
  max_retries int not null default 1 check (max_retries between 0 and 5),
  daily_limit_per_user int,
  updated_at timestamptz not null default now()
);

create table public.ai_prompt_templates (
  id uuid primary key default gen_random_uuid(),
  task text not null unique,
  name text not null,
  description text,
  active_version_id uuid,
  updated_at timestamptz not null default now()
);

create table public.ai_prompt_versions (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.ai_prompt_templates(id) on delete cascade,
  version int not null,
  system_prompt text not null,
  note text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (template_id, version)
);
alter table public.ai_prompt_templates
  add constraint ai_prompt_templates_active_fk foreign key (active_version_id)
  references public.ai_prompt_versions(id) on delete set null;

create table public.ai_usage_logs (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles(id) on delete set null,
  task text not null,
  provider_id text,
  model_id text,
  input_tokens int not null default 0,
  output_tokens int not null default 0,
  estimated_cost_usd numeric(12,6) not null default 0,
  duration_ms int,
  success boolean not null,
  is_fallback boolean not null default false,
  error_message text,
  job_id uuid,
  created_at timestamptz not null default now()
);
create index on public.ai_usage_logs (created_at desc);
create index on public.ai_usage_logs (user_id, task, created_at desc);

create table public.admin_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table public.admin_audit_logs (
  id bigint generated always as identity primary key,
  admin_id uuid references public.profiles(id) on delete set null,
  action text not null,
  target text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.content_library (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid references public.exams(id) on delete set null,
  subject_id uuid references public.subjects(id) on delete set null,
  unit_id uuid references public.units(id) on delete set null,
  topic_id uuid references public.topics(id) on delete set null,
  title text not null,
  kind text not null,
  content jsonb not null default '{}'::jsonb,
  storage_path text,
  license text not null,
  is_published boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Kredi fonksiyonları (atomik). Yalnızca sunucu (postgres rolü) çağırır.
-- ---------------------------------------------------------------------
create or replace function public.spend_credits(p_user uuid, p_amount int, p_task text, p_job uuid, p_desc text)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  v_balance int;
  v_tx bigint;
begin
  if p_amount < 0 then raise exception 'GECERSIZ_MIKTAR'; end if;
  update credit_wallets set balance = balance - p_amount, updated_at = now()
   where user_id = p_user and balance >= p_amount
   returning balance into v_balance;
  if not found then raise exception 'YETERSIZ_KREDI'; end if;
  insert into credit_transactions(user_id, amount, balance_after, kind, task, job_id, description)
  values (p_user, -p_amount, v_balance, 'harcama', p_task, p_job, p_desc)
  returning id into v_tx;
  return v_tx;
end $$;

create or replace function public.refund_credits(p_tx bigint, p_desc text)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  v_orig credit_transactions%rowtype;
  v_balance int;
  v_tx bigint;
begin
  select * into v_orig from credit_transactions where id = p_tx for update;
  if not found or v_orig.kind <> 'harcama' or v_orig.amount = 0 then return null; end if;
  if exists (select 1 from credit_transactions where refund_of = p_tx) then return null; end if;
  update credit_wallets set balance = balance + (-v_orig.amount), updated_at = now()
   where user_id = v_orig.user_id returning balance into v_balance;
  insert into credit_transactions(user_id, amount, balance_after, kind, task, job_id, refund_of, description)
  values (v_orig.user_id, -v_orig.amount, v_balance, 'iade', v_orig.task, v_orig.job_id, p_tx, p_desc)
  returning id into v_tx;
  return v_tx;
end $$;

create or replace function public.admin_adjust_credits(p_user uuid, p_amount int, p_admin uuid, p_desc text)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_balance int;
begin
  update credit_wallets set balance = balance + p_amount, updated_at = now()
   where user_id = p_user and balance + p_amount >= 0
   returning balance into v_balance;
  if not found then raise exception 'GECERSIZ_BAKIYE'; end if;
  insert into credit_transactions(user_id, amount, balance_after, kind, description, created_by)
  values (p_user, p_amount, v_balance, 'admin', p_desc, p_admin);
  return v_balance;
end $$;

revoke all on function public.spend_credits(uuid,int,text,uuid,text) from public, anon, authenticated;
revoke all on function public.refund_credits(bigint,text) from public, anon, authenticated;
revoke all on function public.admin_adjust_credits(uuid,int,uuid,text) from public, anon, authenticated;
revoke all on function public.generate_user_code() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Yeni kullanıcı tetikleyicisi
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_bonus int;
begin
  insert into profiles (id, display_name, user_code)
  values (new.id, nullif(trim(coalesce(new.raw_user_meta_data->>'display_name', new.raw_user_meta_data->>'full_name', '')), ''), generate_user_code());
  insert into user_preferences (user_id) values (new.id);
  select coalesce((value)::text::int, 0) into v_bonus from admin_settings where key = 'kayit_bonusu';
  v_bonus := coalesce(v_bonus, 0);
  insert into credit_wallets (user_id, balance) values (new.id, v_bonus);
  if v_bonus > 0 then
    insert into credit_transactions (user_id, amount, balance_after, kind, description)
    values (new.id, v_bonus, v_bonus, 'kayit_bonusu', 'Hoş geldin kredisi');
  end if;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Herkese açık katalog tabloları (salt okuma)
create policy "katalog okunabilir" on public.exam_categories for select using (true);
create policy "katalog okunabilir" on public.exams for select using (is_active);
create policy "katalog okunabilir" on public.subjects for select using (true);
create policy "katalog okunabilir" on public.units for select using (true);
create policy "katalog okunabilir" on public.topics for select using (true);
create policy "katalog okunabilir" on public.achievements for select using (is_active);
create policy "katalog okunabilir" on public.subscription_plans for select using (is_active);
create policy "katalog okunabilir" on public.credit_rules for select using (true);
create policy "yayinlanmis icerik" on public.content_library for select using (is_published);

-- Profil: kendi kaydını görür; yalnızca izinli sütunları günceller
create policy "kendi profilim" on public.profiles for select using (id = (select auth.uid()));
create policy "kendi profilimi guncelle" on public.profiles for update using (id = (select auth.uid())) with check (id = (select auth.uid()));
revoke update on public.profiles from anon, authenticated;
grant update (display_name, username, avatar_url, daily_goal_minutes) on public.profiles to authenticated;

create policy "kendi tercihlerim" on public.user_preferences for all
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Kullanıcıya ait tablolar: tam sahiplik
do $$
declare t text;
begin
  foreach t in array array[
    'user_exam_targets','documents','generated_notes','flashcard_sets','flashcards',
    'ai_conversations','study_plans','study_tasks','audio_generations'
  ] loop
    execute format('create policy "sahibi yonetir" on public.%I for all using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;

-- Sunucunun yazdığı, kullanıcının yalnızca okuduğu tablolar
do $$
declare t text;
begin
  foreach t in array array[
    'document_pages','document_chunks','document_analyses','generation_jobs','flashcard_reviews',
    'quizzes','quiz_questions','quiz_attempts','quiz_answers','ai_messages','study_sessions',
    'learning_progress','credit_wallets','credit_transactions','notifications','point_events',
    'subscriptions','user_achievements'
  ] loop
    execute format('create policy "sahibi okur" on public.%I for select using (user_id = (select auth.uid()))', t);
  end loop;
end $$;

create policy "sahibi okur" on public.quiz_options for select using (
  exists (select 1 from public.quiz_questions q where q.id = question_id and q.user_id = (select auth.uid()))
);

-- Sosyal
create policy "kendi arkadasliklarim" on public.friendships for select using (user_id = (select auth.uid()) or friend_id = (select auth.uid()));
create policy "kendi isteklerim" on public.friendship_requests for select using (from_user = (select auth.uid()) or to_user = (select auth.uid()));
create policy "uyesi oldugum gruplar" on public.groups for select using (
  owner_id = (select auth.uid()) or exists (select 1 from public.group_members m where m.group_id = id and m.user_id = (select auth.uid()))
);
create policy "kendi grup uyeligim" on public.group_members for select using (user_id = (select auth.uid()));
create policy "katildigim yarismalar" on public.challenge_participants for select using (user_id = (select auth.uid()));
create policy "katildigim yarismalar" on public.challenges for select using (
  creator_id = (select auth.uid()) or exists (select 1 from public.challenge_participants p where p.challenge_id = id and p.user_id = (select auth.uid()))
);
create policy "lig tablosu" on public.leaderboards for select to authenticated using (true);

-- ai_providers, ai_models, ai_task_routes, ai_prompt_*, ai_usage_logs, admin_settings,
-- admin_audit_logs, payments: politika yok => PostgREST üzerinden erişilemez.

-- ---------------------------------------------------------------------
-- Depolama: özel "belgeler" kovası, klasör = kullanıcı id
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('belgeler', 'belgeler', false, 52428800)
on conflict (id) do nothing;

create policy "belge yukle" on storage.objects for insert to authenticated
  with check (bucket_id = 'belgeler' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "belge oku" on storage.objects for select to authenticated
  using (bucket_id = 'belgeler' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "belge sil" on storage.objects for delete to authenticated
  using (bucket_id = 'belgeler' and (storage.foldername(name))[1] = (select auth.uid())::text);
