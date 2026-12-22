import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, ChevronRight, Clock, ListChecks, Play, RotateCcw, Trash2 } from "lucide-react";
import { z } from "zod";
import { requireProfile } from "@/lib/auth";
import { sql } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { DIFFICULTIES, QUESTION_TYPES, type Difficulty, type QuestionType } from "@/lib/generators/quiz";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { deleteQuiz, startAttempt } from "../actions";

export const metadata = { title: "Quiz" };

const KIND: Record<string, string> = { quiz: "Quiz", deneme: "Deneme sınavı", dogru_yanlis: "Doğru / yanlış testi", acik_uclu: "Açık uçlu sorular" };

export default async function QuizPage({ params }: PageProps<"/panel/quiz/[id]">) {
  const profile = await requireProfile();
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const [quiz] = await sql<{ id: string; title: string; kind: string; difficulty: Difficulty; question_types: QuestionType[]; time_limit_seconds: number | null; question_count: number; document_id: string | null; doc_title: string | null; created_at: Date; challenge_id: string | null }[]>`
    select q.id, q.title, q.kind, q.difficulty, q.question_types, q.time_limit_seconds, q.question_count, q.document_id, d.title as doc_title, q.created_at, q.challenge_id
    from quizzes q left join documents d on d.id = q.document_id where q.id = ${id} and q.user_id = ${profile.id}`;
  if (!quiz) notFound();
  if (quiz.challenge_id) redirect(`/panel/yarismalar/${quiz.challenge_id}`);
  const attempts = await sql<{ id: string; status: string; started_at: Date; score_percent: string | null; correct_count: number; wrong_count: number; empty_count: number }[]>`
    select id, status, started_at, score_percent, correct_count, wrong_count, empty_count from quiz_attempts
    where quiz_id = ${id} and user_id = ${profile.id} order by started_at desc limit 20`;
  const open = attempts.find((a) => a.status === "devam");

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href={quiz.document_id ? `/panel/dosyalar/${quiz.document_id}` : "/panel/quizler"} className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-ink">
        <ArrowLeft className="size-4" /> {quiz.doc_title ?? "Quizlerim"}
      </Link>

      <Card className="p-6 sm:p-8">
        <span className="flex size-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600"><ListChecks className="size-6" /></span>
        <h1 className="mt-4 text-2xl font-extrabold tracking-tight">{quiz.title}</h1>
        <div className="mt-3 flex flex-wrap gap-2">
          <Badge tone="brand">{KIND[quiz.kind]}</Badge>
          <Badge>{quiz.question_count} soru</Badge>
          <Badge>{DIFFICULTIES[quiz.difficulty]}</Badge>
          {quiz.question_types.map((t) => <Badge key={t}>{QUESTION_TYPES[t] ?? t}</Badge>)}
          {quiz.time_limit_seconds ? <Badge tone="amber"><Clock className="size-3" /> {Math.round(quiz.time_limit_seconds / 60)} dakika</Badge> : <Badge>Süresiz</Badge>}
        </div>
        <p className="mt-4 text-sm text-slate-500">Sorular belgendeki bilgilere göre hazırlandı ve otomatik tutarlılık kontrolünden geçti. Sonuç ekranında her sorunun açıklamasını ve kaynak sayfasını görebilirsin.</p>
        <div className="mt-6 flex flex-wrap gap-2">
          <form action={startAttempt}>
            <input type="hidden" name="quizId" value={quiz.id} />
            <SubmitButton size="lg" pendingText="Hazırlanıyor"><Play className="size-4" /> {open ? "Kaldığın yerden devam et" : attempts.length ? "Yeniden çöz" : "Başla"}</SubmitButton>
          </form>
          {open && (
            <form action={startAttempt}>
              <input type="hidden" name="quizId" value={quiz.id} />
              <input type="hidden" name="yeniden" value="1" />
              <SubmitButton size="lg" variant="secondary" pendingText="Hazırlanıyor"><RotateCcw className="size-4" /> Baştan başla</SubmitButton>
            </form>
          )}
        </div>
      </Card>

      {attempts.some((a) => a.status === "tamamlandi") && (
        <Card>
          <CardHeader title="Geçmiş denemelerim" />
          <ul className="divide-y divide-line p-2">
            {attempts.filter((a) => a.status === "tamamlandi").map((a) => (
              <li key={a.id}>
                <Link href={`/panel/quiz/${quiz.id}/sonuc/${a.id}`} className="flex items-center gap-3 rounded-xl px-3 py-3 hover:bg-slate-50">
                  <span className="w-14 text-lg font-extrabold tabular-nums">{a.score_percent != null ? `%${Math.round(Number(a.score_percent))}` : "—"}</span>
                  <span className="flex-1 text-sm text-slate-500">{a.correct_count} doğru · {a.wrong_count} yanlış · {a.empty_count} boş</span>
                  <span className="text-xs text-slate-400">{formatDate(a.started_at, true)}</span>
                  <ChevronRight className="size-4 text-slate-300" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <form action={deleteQuiz} className="flex justify-end">
        <input type="hidden" name="quizId" value={quiz.id} />
        <SubmitButton variant="ghost" size="sm" className="text-slate-500 hover:bg-red-50 hover:text-red-600" confirm="Bu quiz, soruları ve tüm denemelerin kalıcı olarak silinecek. Devam edilsin mi?"><Trash2 className="size-4" /> Quizi sil</SubmitButton>
      </form>
    </div>
  );
}
