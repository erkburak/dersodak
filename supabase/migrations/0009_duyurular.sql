-- Panel üst çubuğunda gösterilen, yönetim panelinden yönetilen duyurular
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  emoji text not null default '📣' check (char_length(emoji) <= 16),
  title text not null check (char_length(title) between 1 and 60),
  body text not null default '' check (char_length(body) <= 110),
  theme text not null default 'sari' check (theme in ('sari','mavi','yesil','pembe','koyu')),
  link_url text check (link_url ~ '^(/([^/\\]|$)|https://)'),
  link_label text check (char_length(link_label) <= 24),
  starts_at timestamptz,
  ends_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  -- İçerik değişince güncellenir; duyuruyu kapatmış kullanıcılar yeni hâlini tekrar görür.
  updated_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);
create index if not exists announcements_active_idx on public.announcements (is_active, created_at desc);

-- Politika yok: yalnızca sunucu okur, yalnızca yönetici yazar.
alter table public.announcements enable row level security;

insert into public.announcements (emoji, title, body, theme, link_url, link_label)
select '⚔️', 'Arkadaşına meydan oku', 'Aynı soruları çözün, kazanan lig puanını kapsın. Yarışmak kredi harcamaz.', 'mavi', '/panel/arkadaslar', 'Yarışmaya başla'
where not exists (select 1 from public.announcements);
