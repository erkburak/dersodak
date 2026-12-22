import "server-only";
import { sql } from "../db";
import { ensureMembership } from "./league";
import { getRules, type Db } from "./rules";

const TZ = "Europe/Istanbul";

/**
 * Puan verir ve kullanıcıyı bu haftanın ligine yerleştirir. Günlük sınır aşılmaz;
 * ref_key verilirse aynı olay ikinci kez puan kazandırmaz. Verilen puanı döndürür.
 */
export async function awardPoints(
  tx: Db,
  userId: string,
  source: string,
  points: number,
  opts: { refKey?: string; refId?: string | null; dailyCap?: number } = {},
): Promise<number> {
  let amount = Math.max(0, Math.round(points));
  if (opts.dailyCap != null) {
    const [{ today }] = await tx<{ today: number }[]>`
      select coalesce(sum(points), 0)::int as today from point_events
      where user_id = ${userId} and source = ${source} and (created_at at time zone ${TZ})::date = (now() at time zone ${TZ})::date`;
    amount = Math.min(amount, Math.max(0, opts.dailyCap - today));
  }
  if (amount <= 0) return 0;
  const rows = await tx`
    insert into point_events (user_id, source, ref_id, ref_key, points)
    values (${userId}, ${source}, ${opts.refId ?? null}, ${opts.refKey ?? null}, ${amount})
    on conflict do nothing returning id`;
  if (!rows.length) return 0;
  await ensureMembership(tx, userId);
  return amount;
}

/** Quiz bitince: her quizin yalnızca ilk çözümü puan kazandırır (yarışma kopyaları yarışmadan puan alır). */
export async function pointsForQuiz(tx: Db, userId: string, attemptId: string) {
  const [a] = await tx<{ quiz_id: string; correct: number; challenge: boolean; first: boolean }[]>`
    select t.quiz_id, t.correct_count as correct, q.challenge_id is not null as challenge,
      not exists (select 1 from quiz_attempts o where o.quiz_id = t.quiz_id and o.user_id = ${userId} and o.status = 'tamamlandi' and o.id <> t.id) as first
    from quiz_attempts t join quizzes q on q.id = t.quiz_id where t.id = ${attemptId} and t.user_id = ${userId}`;
  if (!a || a.challenge || !a.first) return 0;
  const rules = await getRules(tx);
  return awardPoints(tx, userId, "quiz", a.correct * rules.puan_quiz_dogru + rules.puan_quiz_tamamlama, {
    refKey: `quiz:${attemptId}`,
    refId: a.quiz_id,
    dailyCap: rules.puan_quiz_gunluk_sinir,
  });
}

export async function pointsForCardReview(tx: Db, userId: string) {
  const rules = await getRules(tx);
  return awardPoints(tx, userId, "kart", rules.puan_kart_tekrar, { dailyCap: rules.puan_kart_gunluk_sinir });
}

export type Quest = { key: string; title: string; current: number; target: number; unit: string; href: string; done: boolean };

/** Bugünün üç görevi; ilerleme gerçek etkinliklerden hesaplanır. */
export async function getDailyQuests(userId: string, db: Db = sql) {
  const rules = await getRules(db);
  const [s] = await db<{ minutes: number; goal: number; cards: number; answers: number; goal_bonus: boolean; quest_bonus: boolean; today: string; points: number }[]>`
    select
      (select coalesce(sum(duration_seconds), 0)::int / 60 from study_sessions where user_id = ${userId} and (started_at at time zone ${TZ})::date = (now() at time zone ${TZ})::date) as minutes,
      (select coalesce(daily_goal_minutes, 30) from profiles where id = ${userId}) as goal,
      (select count(*)::int from flashcard_reviews where user_id = ${userId} and (reviewed_at at time zone ${TZ})::date = (now() at time zone ${TZ})::date) as cards,
      (select count(*)::int from quiz_answers a join quiz_attempts t on t.id = a.attempt_id
        where a.user_id = ${userId} and t.status = 'tamamlandi' and (t.finished_at at time zone ${TZ})::date = (now() at time zone ${TZ})::date
          and (a.selected_option_id is not null or a.answer_text is not null)) as answers,
      exists (select 1 from point_events where user_id = ${userId} and source = 'gunluk_hedef' and ref_key = 'hedef:' || (now() at time zone ${TZ})::date) as goal_bonus,
      exists (select 1 from point_events where user_id = ${userId} and source = 'gunluk_gorev' and ref_key = 'gorev:' || (now() at time zone ${TZ})::date) as quest_bonus,
      (now() at time zone ${TZ})::date::text as today,
      (select coalesce(sum(points), 0)::int from point_events where user_id = ${userId} and (created_at at time zone ${TZ})::date = (now() at time zone ${TZ})::date) as points`;
  const quests: Quest[] = [
    { key: "hedef", title: `${s.goal} dakika çalış`, current: Math.min(s.minutes, s.goal), target: s.goal, unit: "dk", href: "/panel/kartlar", done: s.minutes >= s.goal },
    { key: "kart", title: `${rules.gorev_kart_sayisi} bilgi kartı tekrar et`, current: Math.min(s.cards, rules.gorev_kart_sayisi), target: rules.gorev_kart_sayisi, unit: "kart", href: "/panel/kartlar/tekrar", done: s.cards >= rules.gorev_kart_sayisi },
    { key: "soru", title: `${rules.gorev_soru_sayisi} soru çöz`, current: Math.min(s.answers, rules.gorev_soru_sayisi), target: rules.gorev_soru_sayisi, unit: "soru", href: "/panel/quizler", done: s.answers >= rules.gorev_soru_sayisi },
  ];
  return {
    quests,
    today: s.today,
    todayPoints: s.points,
    goalBonus: rules.puan_gunluk_hedef,
    questBonus: rules.puan_gunluk_gorevler,
    goalBonusTaken: s.goal_bonus,
    questBonusTaken: s.quest_bonus,
  };
}

/** Günlük hedef ve "tüm görevler" bonuslarını hak edildiyse bir kez verir. Her etkinlikten sonra çağrılır. */
export async function checkDailyBonuses(userId: string) {
  const q = await getDailyQuests(userId);
  if (!(q.goalBonusTaken && q.questBonusTaken)) {
    await sql.begin(async (tx) => {
      if (!q.goalBonusTaken && q.quests[0].done) {
        await awardPoints(tx, userId, "gunluk_hedef", q.goalBonus, { refKey: `hedef:${q.today}` });
      }
      if (!q.questBonusTaken && q.quests.every((x) => x.done)) {
        await awardPoints(tx, userId, "gunluk_gorev", q.questBonus, { refKey: `gorev:${q.today}` });
      }
    });
  }
  // Etkinlik sonrası rozetler de kontrol edilir (rozet modülü bu dosyadaki awardPoints'i kullanır).
  const { checkBadges } = await import("./badges");
  await checkBadges(userId).catch((e) => console.error("Rozet kontrolü", e));
}
