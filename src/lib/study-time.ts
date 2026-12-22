import "server-only";
import { z } from "zod";
import { sql } from "./db";
import { checkDailyBonuses } from "./gamification/points";

const ACTIVITIES = ["flashcard", "quiz", "not", "ogretmen", "podcast", "diger"] as const;

/**
 * Çalışma süresi kaydı. Kötüye kullanıma karşı tek kayıt en fazla 5 dakika,
 * son 24 saatte toplam 16 saatle sınırlıdır.
 */
export async function recordStudyTime(userId: string, activity: unknown, refId: unknown, seconds: unknown) {
  const act = z.enum(ACTIVITIES).safeParse(activity);
  if (!act.success) return;
  const ref = typeof refId === "string" && z.string().uuid().safeParse(refId).success ? refId : null;
  const secs = Math.min(300, Math.max(0, Math.round(Number(seconds) || 0)));
  if (secs < 5) return;
  const [today] = await sql<{ s: number }[]>`
    select coalesce(sum(duration_seconds),0)::int as s from study_sessions
    where user_id = ${userId} and started_at > now() - interval '24 hours'`;
  if (today.s > 16 * 3600) return;
  await sql`
    insert into study_sessions (user_id, activity, ref_id, started_at, duration_seconds)
    values (${userId}, ${act.data}, ${ref}, now() - make_interval(secs => ${secs}), ${secs})`;
  await checkDailyBonuses(userId).catch((e) => console.error("Günlük bonus", e));
}
