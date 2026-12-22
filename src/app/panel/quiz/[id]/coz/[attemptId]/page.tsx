import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { requireProfile } from "@/lib/auth";
import { sql } from "@/lib/db";
import { Player, type PlayerQuestion } from "./player";

export const metadata = { title: "Quiz çözülüyor" };

export default async function SolvePage({ params }: PageProps<"/panel/quiz/[id]/coz/[attemptId]">) {
  const profile = await requireProfile();
  const { id, attemptId } = await params;
  if (!z.string().uuid().safeParse(id).success || !z.string().uuid().safeParse(attemptId).success) notFound();
  const [a] = await sql<{ status: string; started_at: Date; time_limit_seconds: number | null; title: string }[]>`
    select a.status, a.started_at, q.time_limit_seconds, q.title from quiz_attempts a join quizzes q on q.id = a.quiz_id
    where a.id = ${attemptId} and a.quiz_id = ${id} and a.user_id = ${profile.id}`;
  if (!a) notFound();
  if (a.status !== "devam") redirect(`/panel/quiz/${id}/sonuc/${attemptId}`);

  // Doğru cevap ve açıklamalar bu sayfaya hiç gönderilmez.
  const rows = await sql<{ id: string; type: string; prompt: string; topic: string | null; options: { id: string; label: string; text: string }[] | null }[]>`
    select qq.id, qq.type, qq.prompt, qq.topic,
      (select json_agg(json_build_object('id', o.id, 'label', o.label, 'text', o.text) order by o.position) from quiz_options o where o.question_id = qq.id) as options
    from quiz_questions qq where qq.quiz_id = ${id} order by qq.position`;
  const saved = await sql<{ question_id: string; selected_option_id: string | null; answer_text: string | null; is_marked: boolean }[]>`
    select question_id, selected_option_id, answer_text, is_marked from quiz_answers where attempt_id = ${attemptId}`;

  const questions: PlayerQuestion[] = rows.map((r) => ({ ...r, options: r.options ?? [] }));
  const initial = Object.fromEntries(saved.map((s) => [s.question_id, { optionId: s.selected_option_id, text: s.answer_text, marked: s.is_marked }]));
  const deadline = a.time_limit_seconds ? a.started_at.getTime() + a.time_limit_seconds * 1000 : null;

  return <Player attemptId={attemptId} title={a.title} questions={questions} initial={initial} deadline={deadline} />;
}
