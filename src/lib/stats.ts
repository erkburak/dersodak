import "server-only";
import { sql } from "./db";

const TZ = "Europe/Istanbul";

export async function getDashboardStats(userId: string) {
  const [today] = await sql<{ minutes: number }[]>`
    select coalesce(sum(duration_seconds),0)::int / 60 as minutes from study_sessions
    where user_id = ${userId} and (started_at at time zone ${TZ})::date = (now() at time zone ${TZ})::date`;
  const [total] = await sql<{ minutes: number }[]>`
    select coalesce(sum(duration_seconds),0)::int / 60 as minutes from study_sessions where user_id = ${userId}`;
  const [answers] = await sql<{ total: number; correct: number }[]>`
    select count(*)::int as total, count(*) filter (where is_correct)::int as correct
    from quiz_answers a join quiz_attempts t on t.id = a.attempt_id
    where a.user_id = ${userId} and t.status = 'tamamlandi' and (a.selected_option_id is not null or a.answer_text is not null)`;
  const [cards] = await sql<{ learned: number; due: number }[]>`
    select count(*) filter (where repetitions >= 2)::int as learned,
           count(*) filter (where due_at <= now())::int as due
    from flashcards where user_id = ${userId}`;
  const days = await sql<{ d: string }[]>`
    select distinct (started_at at time zone ${TZ})::date::text as d from study_sessions
    where user_id = ${userId} and started_at > now() - interval '400 days'
    union
    select distinct (reviewed_at at time zone ${TZ})::date::text from flashcard_reviews
    where user_id = ${userId} and reviewed_at > now() - interval '400 days'`;
  const week = await sql<{ d: string; minutes: number }[]>`
    select g::date::text as d, coalesce(sum(s.duration_seconds),0)::int / 60 as minutes
    from generate_series((now() at time zone ${TZ})::date - 6, (now() at time zone ${TZ})::date, interval '1 day') g
    left join study_sessions s on s.user_id = ${userId} and (s.started_at at time zone ${TZ})::date = g::date
    group by g order by g`;
  const topics = await sql<{ topic: string; correct_count: number; total_count: number }[]>`
    select topic, correct_count, total_count from learning_progress
    where user_id = ${userId} and total_count >= 3 order by last_studied_at desc limit 40`;

  return {
    todayMinutes: today.minutes,
    totalMinutes: total.minutes,
    questionsSolved: answers.total,
    successRate: answers.total ? Math.round((answers.correct / answers.total) * 100) : null,
    cardsLearned: cards.learned,
    cardsDue: cards.due,
    streak: computeStreak(new Set(days.map((r) => r.d))),
    week,
    strong: topics.filter((t) => t.correct_count / t.total_count >= 0.75).slice(0, 5),
    weak: topics.filter((t) => t.correct_count / t.total_count < 0.6).sort((a, b) => a.correct_count / a.total_count - b.correct_count / b.total_count).slice(0, 5),
  };
}

/** Güncel çalışma serisi (gün). Rozet kontrolleri için tek başına kullanılır. */
export async function getStreak(userId: string) {
  const days = await sql<{ d: string }[]>`
    select distinct (started_at at time zone ${TZ})::date::text as d from study_sessions
    where user_id = ${userId} and started_at > now() - interval '400 days'
    union
    select distinct (reviewed_at at time zone ${TZ})::date::text from flashcard_reviews
    where user_id = ${userId} and reviewed_at > now() - interval '400 days'`;
  return computeStreak(new Set(days.map((r) => r.d)));
}

function computeStreak(days: Set<string>): number {
  const fmt = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: TZ });
  const cursor = new Date();
  if (!days.has(fmt(cursor))) cursor.setDate(cursor.getDate() - 1); // bugün henüz çalışmadıysa dünden say
  let streak = 0;
  while (days.has(fmt(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}
