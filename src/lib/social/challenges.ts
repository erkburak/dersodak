import "server-only";
import type postgres from "postgres";
import { sql } from "../db";
import { AppError } from "../errors";
import { areFriends, displayName, notify, type PublicUser } from "./friends";
import { awardPoints } from "../gamification/points";

type Db = postgres.Sql | postgres.TransactionSql;

/** Davet ve çözme süresi: davet edilen 48 saat içinde kabul edip çözmeli. */
export const CHALLENGE_WINDOW_HOURS = 48;
const GRACE_SECONDS = 60;

export type ChallengeSettings = {
  question_count: number;
  time_limit_seconds: number | null;
  source_quiz_id: string;
  source_title: string;
  /** Meydan okuyan bu quizi daha önce çözmeye başladıysa soruları görmüş olabilir; rakibe açıkça gösterilir. */
  creator_seen?: boolean;
  winner?: string; // kullanıcı id'si veya "berabere"
  reason?: string;
};

async function setting(key: string, fallback: number) {
  const [r] = await sql<{ v: number }[]>`select (value)::text::int as v from admin_settings where key = ${key}`;
  return r?.v ?? fallback;
}

/**
 * Bire bir yarışma oluşturur. Adalet için kaynak quizden rastgele seçilen sorular, aynı sırayla ve
 * aynı seçenek dizilişiyle her iki yarışmacıya ayrı bir kopya olarak verilir. Açık uçlu sorular
 * öz değerlendirmeli olduğundan yarışmaya alınmaz. Kredi harcanmaz (yeni yapay zekâ çağrısı yok).
 */
export async function createChallenge(me: PublicUser, opts: { friendId: string; sourceQuizId: string; questionCount: number; minutes: number | null }) {
  if (!(await areFriends(me.id, opts.friendId))) throw new AppError("Yalnızca arkadaşlarına meydan okuyabilirsin.");
  const [src] = await sql<{ id: string; title: string; document_id: string | null; difficulty: string; kind: string }[]>`
    select id, title, document_id, difficulty, kind from quizzes where id = ${opts.sourceQuizId} and user_id = ${me.id} and challenge_id is null`;
  if (!src) throw new AppError("Quiz bulunamadı.");
  const pool = await sql<{ id: string }[]>`
    select id from quiz_questions where quiz_id = ${src.id} and type <> 'acik_uclu' order by random() limit ${opts.questionCount}`;
  if (pool.length < 3) throw new AppError("Bu quizde yarışmaya uygun en az 3 soru yok (açık uçlu sorular yarışmada kullanılmaz).");

  const [{ open }] = await sql<{ open: number }[]>`
    select count(*)::int as open from challenges where creator_id = ${me.id} and status in ('bekliyor','aktif')`;
  if (open >= 10) throw new AppError("Aynı anda en fazla 10 açık yarışman olabilir.");

  const [seen] = await sql`select 1 from quiz_attempts where quiz_id = ${src.id} and user_id = ${me.id} limit 1`;
  const settings: ChallengeSettings = {
    creator_seen: !!seen,
    question_count: pool.length,
    time_limit_seconds: opts.minutes ? opts.minutes * 60 : null,
    source_quiz_id: src.id,
    source_title: src.title,
  };
  const ids = pool.map((p) => p.id);

  const challengeId = await sql.begin(async (tx) => {
    const [c] = await tx<{ id: string }[]>`
      insert into challenges (creator_id, quiz_id, title, settings, status, starts_at, ends_at)
      values (${me.id}, ${src.id}, ${`${src.title.replace(/\s+—\s+.*$/, "")} yarışı`.slice(0, 160)}, ${tx.json(settings as never)}, 'bekliyor', now(),
              now() + make_interval(hours => ${CHALLENGE_WINDOW_HOURS}))
      returning id`;
    await tx`
      insert into challenge_participants (challenge_id, user_id, status)
      values (${c.id}, ${me.id}, 'kabul'), (${c.id}, ${opts.friendId}, 'davetli')`;
    for (const userId of [me.id, opts.friendId]) await copyQuiz(tx, c.id, src, ids, userId, settings);
    return c.id;
  });
  await notify(opts.friendId, "yarisma_daveti", `${displayName(me)} sana meydan okudu!`, `${settings.question_count} soruluk yarışa davetlisin.`, `/panel/yarismalar/${challengeId}`);
  return challengeId;
}

async function copyQuiz(
  tx: Db,
  challengeId: string,
  src: { title: string; document_id: string | null; difficulty: string },
  questionIds: string[],
  userId: string,
  settings: ChallengeSettings,
) {
  const [q] = await tx<{ id: string }[]>`
    insert into quizzes (user_id, document_id, title, kind, difficulty, question_types, time_limit_seconds, question_count, challenge_id)
    select ${userId}, null, ${`Yarışma: ${settings.source_title}`.slice(0, 200)}, 'quiz', ${src.difficulty},
      coalesce(array_agg(distinct type), array['coktan_secmeli']), ${settings.time_limit_seconds}, ${questionIds.length}, ${challengeId}
    from quiz_questions where id in ${tx(questionIds)}
    returning id`;
  for (let i = 0; i < questionIds.length; i++) {
    const [nq] = await tx<{ id: string }[]>`
      insert into quiz_questions (quiz_id, user_id, position, type, prompt, correct_answer, explanation, source_page, topic, difficulty)
      select ${q.id}, ${userId}, ${i}, type, prompt, correct_answer, explanation, null, topic, difficulty from quiz_questions where id = ${questionIds[i]}
      returning id`;
    await tx`
      insert into quiz_options (question_id, position, label, text, is_correct)
      select ${nq.id}, position, label, text, is_correct from quiz_options where question_id = ${questionIds[i]}`;
  }
}

export type ChallengeView = {
  id: string;
  title: string;
  status: "bekliyor" | "aktif" | "bitti" | "iptal";
  settings: ChallengeSettings;
  creator_id: string;
  ends_at: Date;
  created_at: Date;
  hours_left: number;
  participants: (PublicUser & { status: string; attempt_id: string | null; score: string | null; finished_at: Date | null; correct: number | null; wrong: number | null; empty: number | null; duration: number | null; attempt_status: string | null })[];
};

export async function loadChallenge(meId: string, id: string): Promise<ChallengeView | null> {
  const [c] = await sql<Omit<ChallengeView, "participants">[]>`
    select c.id, c.title, c.status, c.settings, c.creator_id, c.ends_at, c.created_at,
      greatest(0, round(extract(epoch from c.ends_at - now()) / 3600))::int as hours_left from challenges c
    where c.id = ${id} and exists (select 1 from challenge_participants p where p.challenge_id = c.id and p.user_id = ${meId})`;
  if (!c) return null;
  const participants = await sql<ChallengeView["participants"]>`
    select pr.id, pr.display_name, pr.username::text, pr.user_code, p.status, p.attempt_id, p.score::text, p.finished_at,
      a.correct_count as correct, a.wrong_count as wrong, a.empty_count as empty, a.duration_seconds as duration, a.status as attempt_status
    from challenge_participants p join profiles pr on pr.id = p.user_id
    left join quiz_attempts a on a.id = p.attempt_id
    where p.challenge_id = ${id}
    order by (pr.id = ${c.creator_id}) desc`;
  return { ...c, participants };
}

export async function myChallengeQuiz(meId: string, challengeId: string) {
  const [q] = await sql<{ id: string }[]>`select id from quizzes where challenge_id = ${challengeId} and user_id = ${meId}`;
  return q?.id ?? null;
}

export async function respondChallenge(me: PublicUser, challengeId: string, accept: boolean) {
  const [p] = await sql<{ creator_id: string; status: string }[]>`
    select c.creator_id, c.status from challenge_participants p join challenges c on c.id = p.challenge_id
    where p.challenge_id = ${challengeId} and p.user_id = ${me.id} and p.status = 'davetli' and c.status = 'bekliyor' and c.ends_at > now()`;
  if (!p) throw new AppError("Bu davet artık geçerli değil.");
  if (accept) {
    await sql.begin(async (tx) => {
      await tx`update challenge_participants set status = 'kabul' where challenge_id = ${challengeId} and user_id = ${me.id}`;
      await tx`update challenges set status = 'aktif' where id = ${challengeId} and status = 'bekliyor'`;
    });
    await notify(p.creator_id, "yarisma_kabul", `${displayName(me)} meydan okumanı kabul etti`, null, `/panel/yarismalar/${challengeId}`);
  } else {
    await cancelInternal(challengeId, "reddedildi");
    await sql`update challenge_participants set status = 'red' where challenge_id = ${challengeId} and user_id = ${me.id}`;
    await notify(p.creator_id, "yarisma_red", `${displayName(me)} meydan okumanı reddetti`, null, `/panel/yarismalar/${challengeId}`);
  }
}

/** Davet edilen henüz çözmeye başlamadıysa yarışmayı oluşturan iptal edebilir. */
export async function cancelChallenge(meId: string, challengeId: string) {
  const [c] = await sql<{ id: string }[]>`
    select c.id from challenges c where c.id = ${challengeId} and c.creator_id = ${meId} and c.status in ('bekliyor','aktif')
      and not exists (select 1 from challenge_participants p where p.challenge_id = c.id and p.attempt_id is not null)`;
  // Kendi skorunu gördükten sonra iptal etmek adil olmaz; başlanmış yarışma iptal edilemez.
  if (!c) throw new AppError("Çözülmeye başlanmış yarışma iptal edilemez.");
  await cancelInternal(challengeId, "iptal edildi");
}

async function cancelInternal(challengeId: string, reason: string) {
  await sql.begin(async (tx) => {
    await tx`update challenges set status = 'iptal', settings = settings || ${tx.json({ reason })} where id = ${challengeId}`;
    // Çözülmemiş kopyalar silinir; başlanmış deneme varsa geçmiş için kalır.
    await tx`delete from quizzes q where q.challenge_id = ${challengeId} and not exists (select 1 from quiz_attempts a where a.quiz_id = q.id)`;
  });
}

/** Yarışma denemesini başlatır. Her yarışmacının tek hakkı vardır; açık deneme varsa ona devam edilir. */
export async function startChallengeAttempt(meId: string, challengeId: string): Promise<{ quizId: string; attemptId: string; finished: boolean }> {
  return sql.begin(async (tx) => {
    const [p] = await tx<{ status: string; attempt_id: string | null; c_status: string; ends_at: Date }[]>`
      select p.status, p.attempt_id, c.status as c_status, c.ends_at from challenge_participants p join challenges c on c.id = p.challenge_id
      where p.challenge_id = ${challengeId} and p.user_id = ${meId} for update of p`;
    if (!p) throw new AppError("Yarışma bulunamadı.");
    const [quiz] = await tx<{ id: string }[]>`select id from quizzes where challenge_id = ${challengeId} and user_id = ${meId}`;
    if (!quiz) throw new AppError("Yarışma soruları bulunamadı.");
    if (p.attempt_id) {
      const [a] = await tx<{ status: string }[]>`select status from quiz_attempts where id = ${p.attempt_id}`;
      return { quizId: quiz.id, attemptId: p.attempt_id, finished: a?.status === "tamamlandi" };
    }
    if (p.status !== "kabul") throw new AppError("Önce daveti kabul etmelisin.");
    if (!["bekliyor", "aktif"].includes(p.c_status) || p.ends_at.getTime() < Date.now()) throw new AppError("Bu yarışmanın süresi doldu.");
    const [a] = await tx<{ id: string }[]>`insert into quiz_attempts (quiz_id, user_id) values (${quiz.id}, ${meId}) returning id`;
    await tx`update challenge_participants set attempt_id = ${a.id} where challenge_id = ${challengeId} and user_id = ${meId}`;
    return { quizId: quiz.id, attemptId: a.id, finished: false };
  });
}

/**
 * Quiz denemesi puanlandığında çağrılır (aynı işlem içinde). Deneme bir yarışmaya aitse sonucu yazar,
 * herkes bitirdiyse kazananı belirler. Puanlama tamamen sunucudadır.
 */
export async function onAttemptFinalized(tx: Db, attemptId: string) {
  const [p] = await tx<{ challenge_id: string; user_id: string; score: string | null }[]>`
    select p.challenge_id, p.user_id, a.score_percent::text as score
    from challenge_participants p join quiz_attempts a on a.id = p.attempt_id
    where p.attempt_id = ${attemptId}`;
  if (!p) return;
  await tx`
    update challenge_participants set status = 'tamamladi', score = ${p.score ?? 0}, finished_at = now()
    where challenge_id = ${p.challenge_id} and user_id = ${p.user_id} and status <> 'tamamladi'`;
  const [{ remaining }] = await tx<{ remaining: number }[]>`
    select count(*)::int as remaining from challenge_participants where challenge_id = ${p.challenge_id} and status <> 'tamamladi'`;
  if (remaining === 0) await settle(tx, p.challenge_id);
}

/** Süresi dolan yarışmaları kapatır (sayfa görüntülenirken çağrılır). */
export async function settleExpired(userId: string) {
  const rows = await sql<{ id: string }[]>`
    select c.id from challenges c join challenge_participants p on p.challenge_id = c.id and p.user_id = ${userId}
    where c.status in ('bekliyor','aktif')
      and c.ends_at + make_interval(secs => coalesce((c.settings->>'time_limit_seconds')::int, 3 * 3600) + ${GRACE_SECONDS}) < now()`;
  for (const r of rows) {
    await sql.begin(async (tx) => {
      const [c] = await tx<{ status: string }[]>`select status from challenges where id = ${r.id} for update`;
      if (!c || !["bekliyor", "aktif"].includes(c.status)) return;
      const [{ done }] = await tx<{ done: number }[]>`select count(*)::int as done from challenge_participants where challenge_id = ${r.id} and status = 'tamamladi'`;
      if (done === 0) {
        await tx`update challenges set status = 'iptal', settings = settings || ${tx.json({ reason: "süre doldu" })} where id = ${r.id}`;
      } else {
        await settle(tx, r.id);
      }
    });
  }
}

async function settle(tx: Db, challengeId: string) {
  const [locked] = await tx<{ status: string; title: string }[]>`select status, title from challenges where id = ${challengeId} for update`;
  if (!locked || locked.status === "bitti" || locked.status === "iptal") return;
  const rows = await tx<{ user_id: string; finished: boolean; correct: number; duration: number }[]>`
    select p.user_id, p.status = 'tamamladi' as finished, coalesce(a.correct_count, 0) as correct, coalesce(a.duration_seconds, 999999) as duration
    from challenge_participants p left join quiz_attempts a on a.id = p.attempt_id and a.status = 'tamamlandi'
    where p.challenge_id = ${challengeId} and p.status in ('kabul','tamamladi')`;
  const ranked = rows
    .filter((r) => r.finished)
    .sort((a, b) => b.correct - a.correct || a.duration - b.duration);
  let winner: string;
  if (ranked.length === 0) winner = "berabere";
  else if (ranked.length === 1 || ranked[0].correct > ranked[1].correct || ranked[0].duration < ranked[1].duration) winner = ranked[0].user_id;
  else winner = "berabere";

  await tx`update challenges set status = 'bitti', settings = settings || ${tx.json({ winner })} where id = ${challengeId}`;

  const [win, draw, join, cap] = await Promise.all([
    setting("puan_yarisma_galibiyet", 30),
    setting("puan_yarisma_beraberlik", 20),
    setting("puan_yarisma_katilim", 10),
    setting("puan_yarisma_gunluk_sinir", 10),
  ]);
  for (const r of rows.filter((x) => x.finished)) {
    const points = winner === "berabere" ? draw : winner === r.user_id ? win : join;
    const [{ today }] = await tx<{ today: number }[]>`
      select count(*)::int as today from point_events where user_id = ${r.user_id} and source = 'yarisma' and created_at > now() - interval '1 day'`;
    if (today < cap) {
      // Aynı yarışma için ikinci kez puan verilmez (ref_key benzersiz); kullanıcı haftanın ligine katılır.
      await awardPoints(tx, r.user_id, "yarisma", points, { refId: challengeId, refKey: `yarisma:${challengeId}` });
    }
    const title = winner === "berabere" ? "Yarışma berabere bitti" : winner === r.user_id ? "Yarışmayı kazandın! 🏆" : "Yarışma sonuçlandı";
    await tx`
      insert into notifications (user_id, type, title, body, link)
      values (${r.user_id}, 'yarisma_sonuc', ${title}, ${locked.title}, ${`/panel/yarismalar/${challengeId}`})`;
  }
}

export async function listChallenges(meId: string) {
  return sql<{ id: string; title: string; status: string; settings: ChallengeSettings; ends_at: Date; created_at: Date; creator_id: string; my_status: string; opponent: string; opponent_code: string; my_score: string | null; their_score: string | null }[]>`
    select c.id, c.title, c.status, c.settings, c.ends_at, c.created_at, c.creator_id, me.status as my_status,
      coalesce(op.display_name, '#' || op.user_code) as opponent, op.user_code as opponent_code,
      me.score::text as my_score, o.score::text as their_score
    from challenges c
    join challenge_participants me on me.challenge_id = c.id and me.user_id = ${meId}
    join challenge_participants o on o.challenge_id = c.id and o.user_id <> ${meId}
    join profiles op on op.id = o.user_id
    order by case c.status when 'bekliyor' then 0 when 'aktif' then 1 when 'bitti' then 2 else 3 end, c.created_at desc
    limit 60`;
}
