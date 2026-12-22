"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { sql } from "@/lib/db";
import { actionUser } from "@/lib/auth";
import { onAttemptFinalized } from "@/lib/social/challenges";
import { checkDailyBonuses, pointsForQuiz } from "@/lib/gamification/points";

const uuid = z.string().uuid();
const GRACE_SECONDS = 30;

type AttemptRow = { id: string; quiz_id: string; status: string; started_at: Date; time_limit_seconds: number | null };

async function loadAttempt(userId: string, attemptId: string) {
  const [a] = await sql<AttemptRow[]>`
    select a.id, a.quiz_id, a.status, a.started_at, q.time_limit_seconds
    from quiz_attempts a join quizzes q on q.id = a.quiz_id
    where a.id = ${uuid.parse(attemptId)} and a.user_id = ${userId}`;
  return a ?? null;
}

function expired(a: AttemptRow) {
  return a.time_limit_seconds != null && Date.now() > a.started_at.getTime() + (a.time_limit_seconds + GRACE_SECONDS) * 1000;
}

export async function startAttempt(form: FormData) {
  const user = await actionUser();
  const quizId = uuid.parse(form.get("quizId"));
  const [quiz] = await sql<{ id: string; challenge_id: string | null }[]>`select id, challenge_id from quizzes where id = ${quizId} and user_id = ${user.id}`;
  if (!quiz) redirect("/panel/quizler");
  // Yarışma soruları yalnızca yarışma sayfasından, tek hakla çözülür.
  if (quiz.challenge_id) redirect(`/panel/yarismalar/${quiz.challenge_id}`);
  const [open] = await sql<{ id: string }[]>`
    select id from quiz_attempts where quiz_id = ${quizId} and user_id = ${user.id} and status = 'devam' order by started_at desc limit 1`;
  const restart = form.get("yeniden") === "1";
  if (open && !restart) redirect(`/panel/quiz/${quizId}/coz/${open.id}`);
  if (open && restart) await finalize(user.id, open.id);
  const [a] = await sql<{ id: string }[]>`insert into quiz_attempts (quiz_id, user_id) values (${quizId}, ${user.id}) returning id`;
  redirect(`/panel/quiz/${quizId}/coz/${a.id}`);
}

/** Cevabı kaydeder. Doğruluk bilgisi istemciye gönderilmez; puanlama bitişte sunucuda yapılır. */
export async function saveAnswer(input: { attemptId: string; questionId: string; optionId?: string | null; text?: string | null; marked?: boolean }) {
  const user = await actionUser();
  const a = await loadAttempt(user.id, input.attemptId);
  if (!a || a.status !== "devam") return { ok: false as const, reason: "bitti" };
  if (expired(a)) return { ok: false as const, reason: "sure" };
  const questionId = uuid.parse(input.questionId);
  const [q] = await sql<{ id: string }[]>`select id from quiz_questions where id = ${questionId} and quiz_id = ${a.quiz_id}`;
  if (!q) return { ok: false as const, reason: "soru" };

  let optionId: string | null | undefined = undefined;
  if (input.optionId !== undefined) {
    optionId = input.optionId ? uuid.parse(input.optionId) : null;
    if (optionId) {
      const [o] = await sql`select 1 from quiz_options where id = ${optionId} and question_id = ${questionId}`;
      if (!o) return { ok: false as const, reason: "secenek" };
    }
  }
  const text = input.text === undefined ? undefined : (input.text ?? "").slice(0, 5000) || null;

  await sql`
    insert into quiz_answers (attempt_id, question_id, user_id, selected_option_id, answer_text, is_marked)
    values (${a.id}, ${questionId}, ${user.id}, ${optionId ?? null}, ${text ?? null}, ${input.marked ?? false})
    on conflict (attempt_id, question_id) do update set
      selected_option_id = ${optionId === undefined ? sql`quiz_answers.selected_option_id` : sql`${optionId}`},
      answer_text = ${text === undefined ? sql`quiz_answers.answer_text` : sql`${text}`},
      is_marked = ${input.marked === undefined ? sql`quiz_answers.is_marked` : sql`${input.marked}`},
      answered_at = now()`;
  return { ok: true as const };
}

/** Denemeyi bitirir ve sunucuda puanlar. Aynı deneme iki kez puanlanamaz. */
async function finalize(userId: string, attemptId: string) {
  const done = await sql.begin(async (tx) => {
    const [a] = await tx<{ id: string; quiz_id: string; started_at: Date; time_limit_seconds: number | null }[]>`
      update quiz_attempts t set status = 'tamamlandi', finished_at = now()
      from quizzes q where q.id = t.quiz_id and t.id = ${attemptId} and t.user_id = ${userId} and t.status = 'devam'
      returning t.id, t.quiz_id, t.started_at, q.time_limit_seconds`;
    if (!a) return null;

    // Seçmeli sorular: seçilen seçeneğin doğruluğu. Açık uçlu sorular öz değerlendirmeye kalır (null).
    await tx`
      update quiz_answers ans set is_correct = o.is_correct
      from quiz_options o where ans.attempt_id = ${a.id} and o.id = ans.selected_option_id`;

    const [s] = await tx<{ correct: number; wrong: number; empty: number }[]>`
      select
        count(*) filter (where ans.is_correct is true)::int as correct,
        count(*) filter (where ans.is_correct is false)::int as wrong,
        count(*) filter (where qq.type <> 'acik_uclu' and ans.selected_option_id is null)::int as empty
      from quiz_questions qq left join quiz_answers ans on ans.question_id = qq.id and ans.attempt_id = ${a.id}
      where qq.quiz_id = ${a.quiz_id}`;
    const graded = s.correct + s.wrong + s.empty;
    const elapsed = Math.round((Date.now() - a.started_at.getTime()) / 1000);
    const duration = Math.min(a.time_limit_seconds ?? 3 * 3600, elapsed, 3 * 3600);
    await tx`
      update quiz_attempts set correct_count = ${s.correct}, wrong_count = ${s.wrong}, empty_count = ${s.empty},
        score_percent = ${graded ? Math.round((s.correct / graded) * 10000) / 100 : null}, duration_seconds = ${duration}
      where id = ${a.id}`;

    // Konu bazlı ilerleme (boş bırakılanlar da toplamda sayılır).
    await tx`
      insert into learning_progress (user_id, topic, correct_count, total_count, last_studied_at)
      select ${userId}, coalesce(nullif(qq.topic, ''), 'Genel'),
        count(*) filter (where ans.is_correct is true), count(*), now()
      from quiz_questions qq left join quiz_answers ans on ans.question_id = qq.id and ans.attempt_id = ${a.id}
      where qq.quiz_id = ${a.quiz_id} and qq.type <> 'acik_uclu'
      group by 2
      on conflict (user_id, topic) do update set
        correct_count = learning_progress.correct_count + excluded.correct_count,
        total_count = learning_progress.total_count + excluded.total_count,
        last_studied_at = now()`;
    await onAttemptFinalized(tx, a.id);
    await pointsForQuiz(tx, userId, a.id);
    if (duration >= 5) {
      await tx`
        insert into study_sessions (user_id, activity, ref_id, started_at, duration_seconds)
        values (${userId}, 'quiz', ${a.quiz_id}, ${a.started_at}, ${duration})`;
    }
    return a;
  });
  if (done) await checkDailyBonuses(userId).catch((e) => console.error("Günlük bonus", e));
  return done;
}

export async function finishAttempt(attemptId: string) {
  const user = await actionUser();
  const a = await loadAttempt(user.id, attemptId);
  if (!a) redirect("/panel/quizler");
  if (a.status === "devam") await finalize(user.id, a.id);
  revalidatePath("/panel");
  const [q] = await sql<{ challenge_id: string | null }[]>`select challenge_id from quizzes where id = ${a.quiz_id}`;
  if (q?.challenge_id) redirect(`/panel/yarismalar/${q.challenge_id}?bitti=1`);
  redirect(`/panel/quiz/${a.quiz_id}/sonuc/${a.id}`);
}

/** Açık uçlu soruda öğrencinin örnek cevapla karşılaştırarak yaptığı öz değerlendirme. */
export async function selfGrade(form: FormData) {
  const user = await actionUser();
  const attemptId = uuid.parse(form.get("attemptId"));
  const questionId = uuid.parse(form.get("questionId"));
  const correct = form.get("dogru") === "1";
  const [a] = await sql<{ quiz_id: string }[]>`select quiz_id from quiz_attempts where id = ${attemptId} and user_id = ${user.id} and status = 'tamamlandi'`;
  if (!a) return;
  const [q] = await sql<{ topic: string | null }[]>`select topic from quiz_questions where id = ${questionId} and quiz_id = ${a.quiz_id} and type = 'acik_uclu'`;
  if (!q) return;
  await sql.begin(async (tx) => {
    const [prev] = await tx<{ is_correct: boolean | null }[]>`
      insert into quiz_answers (attempt_id, question_id, user_id, is_correct) values (${attemptId}, ${questionId}, ${user.id}, ${correct})
      on conflict (attempt_id, question_id) do update set is_correct = excluded.is_correct
      returning (select is_correct from quiz_answers where attempt_id = ${attemptId} and question_id = ${questionId}) as is_correct`;
    const [s] = await tx<{ correct: number; wrong: number; empty: number }[]>`
      select count(*) filter (where ans.is_correct is true)::int as correct,
             count(*) filter (where ans.is_correct is false)::int as wrong,
             count(*) filter (where qq.type <> 'acik_uclu' and ans.selected_option_id is null)::int as empty
      from quiz_questions qq left join quiz_answers ans on ans.question_id = qq.id and ans.attempt_id = ${attemptId}
      where qq.quiz_id = ${a.quiz_id}`;
    const graded = s.correct + s.wrong + s.empty;
    await tx`update quiz_attempts set correct_count = ${s.correct}, wrong_count = ${s.wrong}, empty_count = ${s.empty},
      score_percent = ${graded ? Math.round((s.correct / graded) * 10000) / 100 : null} where id = ${attemptId}`;
    if (prev?.is_correct == null) {
      await tx`
        insert into learning_progress (user_id, topic, correct_count, total_count) values (${user.id}, ${q.topic || "Genel"}, ${correct ? 1 : 0}, 1)
        on conflict (user_id, topic) do update set correct_count = learning_progress.correct_count + excluded.correct_count,
          total_count = learning_progress.total_count + 1, last_studied_at = now()`;
    }
  });
  revalidatePath(`/panel/quiz/${a.quiz_id}/sonuc/${attemptId}`);
}

/** Yanlış ve boş bırakılan sorulardan (AI kullanmadan) yeni bir tekrar quizi oluşturur. */
export async function retryWrong(form: FormData) {
  const user = await actionUser();
  const attemptId = uuid.parse(form.get("attemptId"));
  const newId = await sql.begin(async (tx) => {
    const [src] = await tx<{ quiz_id: string; title: string; document_id: string | null; difficulty: string; question_types: string[] }[]>`
      select q.id as quiz_id, q.title, q.document_id, q.difficulty, q.question_types
      from quiz_attempts a join quizzes q on q.id = a.quiz_id where a.id = ${attemptId} and a.user_id = ${user.id} and a.status = 'tamamlandi'`;
    if (!src) return null;
    const wrong = await tx<{ id: string }[]>`
      select qq.id from quiz_questions qq left join quiz_answers ans on ans.question_id = qq.id and ans.attempt_id = ${attemptId}
      where qq.quiz_id = ${src.quiz_id} and (ans.is_correct is not true) order by qq.position`;
    if (!wrong.length) return null;
    const title = `${src.title.replace(/ — Yanlışlarım$/, "")} — Yanlışlarım`.slice(0, 200);
    const [nq] = await tx<{ id: string }[]>`
      insert into quizzes (user_id, document_id, title, kind, difficulty, question_types, question_count)
      values (${user.id}, ${src.document_id}, ${title}, 'quiz', ${src.difficulty}, ${src.question_types}, ${wrong.length}) returning id`;
    for (let i = 0; i < wrong.length; i++) {
      const [q] = await tx<{ id: string }[]>`
        insert into quiz_questions (quiz_id, user_id, position, type, prompt, correct_answer, explanation, source_page, topic, difficulty, data)
        select ${nq.id}, ${user.id}, ${i}, type, prompt, correct_answer, explanation, source_page, topic, difficulty, data
        from quiz_questions where id = ${wrong[i].id} returning id`;
      await tx`
        insert into quiz_options (question_id, position, label, text, is_correct)
        select ${q.id}, position, label, text, is_correct from quiz_options where question_id = ${wrong[i].id}`;
    }
    return nq.id;
  });
  if (!newId) redirect("/panel/quizler");
  redirect(`/panel/quiz/${newId}`);
}

export async function deleteQuiz(form: FormData) {
  const user = await actionUser();
  const [q] = await sql<{ document_id: string | null }[]>`delete from quizzes where id = ${uuid.parse(form.get("quizId"))} and user_id = ${user.id} returning document_id`;
  revalidatePath("/panel/quizler");
  redirect(q?.document_id ? `/panel/dosyalar/${q.document_id}` : "/panel/quizler");
}
