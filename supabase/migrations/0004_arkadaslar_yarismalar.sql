-- Faz 3 (ilk adım): arkadaşlar ve bire bir yarışmalar.
-- Arkadaşlık ve yarışma tabloları 0001'de tanımlı; burada yarışma ile quiz kopyası bağlanır,
-- puan kuralları ve gerekli indeksler eklenir. Bütün yazma işlemleri sunucuda yapılır.

-- Her yarışmacı aynı soruların kendi kopyasını çözer; kopya yarışmaya bağlıdır.
alter table public.quizzes add column if not exists challenge_id uuid references public.challenges(id) on delete set null;
create index if not exists quizzes_challenge_idx on public.quizzes (challenge_id) where challenge_id is not null;

create index if not exists friendship_requests_to_idx on public.friendship_requests (to_user, status);
create index if not exists friendships_friend_idx on public.friendships (friend_id);
create index if not exists challenge_participants_user_idx on public.challenge_participants (user_id, status);
create index if not exists notifications_unread_idx on public.notifications (user_id) where read_at is null;
create index if not exists point_events_ref_idx on public.point_events (ref_id, user_id);

-- Bildirimler: kullanıcı kendi bildirimini okundu olarak işaretleyebilir (yazma sunucuda).
drop policy if exists "sahibi okur" on public.notifications;
create policy "sahibi okur" on public.notifications for select using (user_id = (select auth.uid()));

-- Puan kuralları (yönetici ayarlarından değiştirilebilir). Ödeme puan kazandırmaz.
insert into public.admin_settings (key, value) values
  ('puan_yarisma_galibiyet', '30'),
  ('puan_yarisma_beraberlik', '20'),
  ('puan_yarisma_katilim', '10'),
  ('puan_yarisma_gunluk_sinir', '10')
on conflict (key) do nothing;
