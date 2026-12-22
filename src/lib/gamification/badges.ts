import "server-only";
import { sql } from "../db";
import { getStreak } from "../stats";
import { awardPoints } from "./points";

const TZ = "Europe/Istanbul";

/** Rozet ölçütlerinde kullanılabilen metrikler ve kullanıcıya gösterilen birimleri. */
export const BADGE_METRICS = {
  documents: { label: "analiz edilen belge", unit: "belge" },
  quizzes: { label: "bitirilen quiz", unit: "quiz" },
  correct: { label: "doğru cevap", unit: "doğru" },
  perfect_quizzes: { label: "%100 alınan quiz (10+ soru)", unit: "quiz" },
  reviews: { label: "kart tekrarı", unit: "tekrar" },
  teacher_messages: { label: "AI öğretmene soru", unit: "soru" },
  podcasts: { label: "oluşturulan podcast", unit: "podcast" },
  booklets: { label: "oluşturulan kitapçık", unit: "kitapçık" },
  streak: { label: "günlük seri", unit: "gün" },
  goal_days: { label: "hedefin tutulduğu gün", unit: "gün" },
  study_minutes: { label: "toplam çalışma", unit: "dk" },
  friends: { label: "arkadaş", unit: "arkadaş" },
  challenge_wins: { label: "kazanılan yarışma", unit: "galibiyet" },
  league_level: { label: "ulaşılan lig (1 Bronz – 4 Elmas)", unit: "seviye" },
  league_firsts: { label: "birinci bitirilen hafta", unit: "hafta" },
  night_sessions: { label: "gece çalışması", unit: "kez" },
  early_sessions: { label: "sabah erken çalışma", unit: "kez" },
} as const;
export type BadgeMetric = keyof typeof BADGE_METRICS;
export type Metrics = Record<BadgeMetric, number>;

export const BADGE_CATEGORIES = {
  baslangic: { label: "İlk adımlar", tone: "from-sky-400 to-blue-500", soft: "bg-sky-50 text-sky-700" },
  quiz: { label: "Quiz", tone: "from-emerald-400 to-teal-500", soft: "bg-emerald-50 text-emerald-700" },
  kart: { label: "Bilgi kartları", tone: "from-amber-300 to-orange-400", soft: "bg-amber-50 text-amber-700" },
  seri: { label: "Seri ve emek", tone: "from-orange-400 to-rose-500", soft: "bg-orange-50 text-orange-700" },
  sosyal: { label: "Arkadaşlar", tone: "from-violet-400 to-fuchsia-500", soft: "bg-violet-50 text-violet-700" },
  lig: { label: "Ligler", tone: "from-yellow-300 to-amber-500", soft: "bg-yellow-50 text-yellow-800" },
  gizli: { label: "Gizli rozetler", tone: "from-indigo-400 to-slate-600", soft: "bg-indigo-50 text-indigo-700" },
} as const;
export type BadgeCategory = keyof typeof BADGE_CATEGORIES;
export const categoryInfo = (c: string) => BADGE_CATEGORIES[c as BadgeCategory] ?? BADGE_CATEGORIES.baslangic;

export type Badge = {
  id: string;
  slug: string;
  name: string;
  description: string;
  icon: string | null;
  criteria: Partial<Record<BadgeMetric, number>>;
  points: number;
  category: string;
  is_secret: boolean;
  earned_at: Date | null;
  seen_at: Date | null;
};

/** Rozet ölçütlerinin tamamı için kullanıcının güncel değerleri (tek sorgu + seri). */
export async function loadMetrics(userId: string): Promise<Metrics> {
  const [m] = await sql<Omit<Metrics, "streak">[]>`
    select
      (select count(*) from documents where user_id = ${userId} and status = 'hazir')::int as documents,
      (select count(*) from quiz_attempts where user_id = ${userId} and status = 'tamamlandi')::int as quizzes,
      (select coalesce(sum(correct_count), 0) from quiz_attempts where user_id = ${userId} and status = 'tamamlandi')::int as correct,
      (select count(*) from quiz_attempts a join quizzes q on q.id = a.quiz_id
        where a.user_id = ${userId} and a.status = 'tamamlandi' and q.question_count >= 10 and a.score_percent >= 100)::int as perfect_quizzes,
      (select count(*) from flashcard_reviews where user_id = ${userId})::int as reviews,
      (select count(*) from ai_messages m join ai_conversations c on c.id = m.conversation_id
        where c.user_id = ${userId} and m.role = 'user')::int as teacher_messages,
      (select count(*) from audio_generations where user_id = ${userId} and status = 'hazir')::int as podcasts,
      (select count(*) from study_booklets where user_id = ${userId})::int as booklets,
      (select coalesce(sum(duration_seconds), 0) / 60 from study_sessions where user_id = ${userId})::int as study_minutes,
      (select count(*) from (
         select 1 from study_sessions s where s.user_id = ${userId}
         group by (s.started_at at time zone ${TZ})::date
         having sum(s.duration_seconds) >= (select greatest(daily_goal_minutes, 1) * 60 from profiles where id = ${userId})
       ) g)::int as goal_days,
      (select count(*) from friendships where user_id = ${userId})::int as friends,
      (select count(*) from challenges c join challenge_participants p on p.challenge_id = c.id and p.user_id = ${userId}
        where c.status = 'bitti' and c.settings->>'winner' = ${userId})::int as challenge_wins,
      (select coalesce(max(array_position(array['bronz','gumus','altin','elmas'], league)), 0) from leaderboards where user_id = ${userId})::int as league_level,
      (select count(*) from leaderboards where user_id = ${userId} and rank = 1 and outcome is not null and points > 0)::int as league_firsts,
      (select count(*) from study_sessions where user_id = ${userId}
        and extract(hour from started_at at time zone ${TZ}) < 4)::int as night_sessions,
      (select count(*) from study_sessions where user_id = ${userId}
        and extract(hour from started_at at time zone ${TZ}) between 4 and 6)::int as early_sessions`;
  return { ...m, streak: await getStreak(userId) };
}

export function badgeProgress(b: Pick<Badge, "criteria">, metrics: Metrics) {
  const entries = Object.entries(b.criteria) as [BadgeMetric, number][];
  if (!entries.length) return { current: 0, target: 1, ratio: 0, metric: null as BadgeMetric | null };
  // Birden fazla ölçüt varsa en geride olanı gösterilir.
  let worst = { current: 0, target: 1, ratio: 1, metric: entries[0][0] as BadgeMetric | null };
  for (const [k, target] of entries) {
    const current = metrics[k] ?? 0;
    const ratio = target > 0 ? Math.min(1, current / target) : 1;
    if (ratio <= worst.ratio) worst = { current: Math.min(current, target), target, ratio, metric: k };
  }
  return worst;
}

const meets = (b: Pick<Badge, "criteria">, metrics: Metrics) =>
  Object.keys(b.criteria).length > 0 &&
  (Object.entries(b.criteria) as [BadgeMetric, number][]).every(([k, v]) => (metrics[k] ?? 0) >= Number(v));

/** Tüm rozetler ve kullanıcının kazanma durumu. */
export async function listBadges(userId: string) {
  return sql<Badge[]>`
    select a.id, a.slug, a.name, a.description, a.icon, a.criteria, a.points, a.category, a.is_secret,
      ua.earned_at, ua.seen_at
    from achievements a
    left join user_achievements ua on ua.achievement_id = a.id and ua.user_id = ${userId}
    where a.is_active or ua.earned_at is not null
    order by array_position(array['baslangic','quiz','kart','seri','sosyal','lig','gizli'], a.category), a.sort_order, a.name`;
}

/**
 * Hak edilen rozetleri verir: kayıt, rozet puanı (haftalık lige sayılır) ve bildirim tek işlemde.
 * Aynı rozet iki kez verilmez. Yeni kazanılan rozetleri döndürür.
 */
export async function checkBadges(userId: string) {
  const open = await sql<Pick<Badge, "id" | "slug" | "name" | "icon" | "description" | "criteria" | "points">[]>`
    select a.id, a.slug, a.name, a.icon, a.description, a.criteria, a.points from achievements a
    where a.is_active and not exists (select 1 from user_achievements ua where ua.achievement_id = a.id and ua.user_id = ${userId})`;
  if (!open.length) return [];
  const metrics = await loadMetrics(userId);
  const earned = open.filter((b) => meets(b, metrics));
  if (!earned.length) return [];
  const given: typeof earned = [];
  await sql.begin(async (tx) => {
    for (const b of earned) {
      const rows = await tx`
        insert into user_achievements (user_id, achievement_id) values (${userId}, ${b.id})
        on conflict do nothing returning achievement_id`;
      if (!rows.length) continue;
      given.push(b);
      if (b.points > 0) await awardPoints(tx, userId, "rozet", b.points, { refKey: `rozet:${b.slug}`, refId: b.id });
      await tx`
        insert into notifications (user_id, type, title, body, link)
        values (${userId}, 'rozet', ${`Yeni rozet: ${b.icon ?? "🏅"} ${b.name}`}, ${`${b.description}${b.points ? ` +${b.points} puan` : ""}`}, '/panel/rozetler')`;
    }
  });
  return given;
}

/** Henüz gösterilmemiş yeni rozetler (panelde kutlama için). */
export async function unseenBadges(userId: string) {
  return sql<{ slug: string; name: string; icon: string | null; points: number }[]>`
    select a.slug, a.name, a.icon, a.points from user_achievements ua join achievements a on a.id = ua.achievement_id
    where ua.user_id = ${userId} and ua.seen_at is null order by ua.earned_at`;
}

export async function markBadgesSeen(userId: string) {
  await sql`update user_achievements set seen_at = now() where user_id = ${userId} and seen_at is null`;
}

export function formatMetric(metric: BadgeMetric | null, value: number) {
  if (!metric) return String(value);
  if (metric === "study_minutes") return value >= 60 ? `${Math.floor(value / 60)} sa ${value % 60 ? `${value % 60} dk` : ""}`.trim() : `${value} dk`;
  if (metric === "league_level") return ["—", "Bronz", "Gümüş", "Altın", "Elmas"][value] ?? String(value);
  return `${value} ${BADGE_METRICS[metric].unit}`;
}

/** İlerleme metni: "7 doğru / 100 doğru" veya ligde "Gümüş → Altın". */
export function progressText(metric: BadgeMetric | null, current: number, target: number) {
  if (metric === "league_level") return `${formatMetric(metric, current)} → ${formatMetric(metric, target)}`;
  return `${formatMetric(metric, current)} / ${formatMetric(metric, target)}`;
}
