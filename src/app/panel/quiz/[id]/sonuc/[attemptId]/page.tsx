import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Check, CircleDashed, GraduationCap, RotateCcw, X } from "lucide-react";
import { z } from "zod";
import { requireProfile } from "@/lib/auth";
import { sql } from "@/lib/db";
import { formatMinutes } from "@/lib/format";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge, ProgressBar } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { retryWrong, selfGrade, startAttempt } from "../../../actions";

export const metadata = { title: "Quiz sonucu" };

type Row = {
  id: string; position: number; type: string; prompt: string; correct_answer: string | null; explanation: string | null; source_page: number | null; topic: string | null;
  selected_option_id: string | null; answer_text: string | null; is_correct: boolean | null;
  options: { id: string; label: string; text: string; is_correct: boolean }[] | null;
};

export default async function ResultPage({ params }: PageProps<"/panel/quiz/[id]/sonuc/[attemptId]">) {
  const profile = await requireProfile();
  const { id, attemptId } = await params;
  if (!z.string().uuid().safeParse(id).success || !z.string().uuid().safeParse(attemptId).success) notFound();
  const [a] = await sql<{ status: string; correct_count: number; wrong_count: number; empty_count: number; score_percent: string | null; duration_seconds: number | null; title: string; document_id: string | null; challenge_id: string | null; challenge_status: string | null }[]>`
    select a.status, a.correct_count, a.wrong_count, a.empty_count, a.score_percent, a.duration_seconds, q.title, q.document_id,
      q.challenge_id, (select c.status from challenges c where c.id = q.challenge_id) as challenge_status
    from quiz_attempts a join quizzes q on q.id = a.quiz_id where a.id = ${attemptId} and a.quiz_id = ${id} and a.user_id = ${profile.id}`;
  if (!a) notFound();
  if (a.status !== "tamamlandi") redirect(`/panel/quiz/${id}/coz/${attemptId}`);
  // Yarışma sürerken doğru cevaplar gösterilmez (rakibe aktarılmasın).
  if (a.challenge_id && (a.challenge_status === "bekliyor" || a.challenge_status === "aktif")) redirect(`/panel/yarismalar/${a.challenge_id}`);

  const rows = await sql<Row[]>`
    select qq.id, qq.position, qq.type, qq.prompt, qq.correct_answer, qq.explanation, qq.source_page, qq.topic,
      ans.selected_option_id, ans.answer_text, ans.is_correct,
      (select json_agg(json_build_object('id', o.id, 'label', o.label, 'text', o.text, 'is_correct', o.is_correct) order by o.position) from quiz_options o where o.question_id = qq.id) as options
    from quiz_questions qq left join quiz_answers ans on ans.question_id = qq.id and ans.attempt_id = ${attemptId}
    where qq.quiz_id = ${id} order by qq.position`;

  const topics = new Map<string, { c: number; t: number }>();
  for (const r of rows) {
    if (r.type === "acik_uclu" && r.is_correct == null) continue;
    const k = r.topic || "Genel";
    const v = topics.get(k) ?? { c: 0, t: 0 };
    v.t++;
    if (r.is_correct) v.c++;
    topics.set(k, v);
  }
  const topicList = [...topics.entries()].map(([name, v]) => ({ name, pct: Math.round((v.c / v.t) * 100), ...v })).sort((x, y) => x.pct - y.pct);
  const weak = topicList.filter((t) => t.pct < 60);
  const score = a.score_percent != null ? Math.round(Number(a.score_percent)) : null;
  const pending = rows.filter((r) => r.type === "acik_uclu" && r.is_correct == null).length;
  const wrongOrEmpty = rows.filter((r) => r.is_correct !== true).length;
  const message = score == null ? "Açık uçlu cevaplarını değerlendir" : score >= 85 ? "Harika iş çıkardın!" : score >= 60 ? "İyi gidiyorsun, biraz daha tekrar!" : "Eksiklerini birlikte kapatalım.";

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href={`/panel/quiz/${id}`} className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-ink"><ArrowLeft className="size-4" /> {a.title}</Link>

      <Card className="p-6 text-center sm:p-8">
        <p className="text-sm font-semibold text-slate-500">Başarı oranın</p>
        <p className={`mt-1 text-6xl font-extrabold tabular-nums ${score == null ? "text-slate-300" : score >= 70 ? "text-emerald-600" : score >= 50 ? "text-amber-600" : "text-red-600"}`}>{score != null ? `%${score}` : "—"}</p>
        <p className="mt-2 font-bold">{message}</p>
        <div className="mx-auto mt-6 grid max-w-md grid-cols-4 gap-2 text-sm">
          <div className="rounded-xl bg-emerald-50 p-3"><p className="text-xl font-extrabold text-emerald-700">{a.correct_count}</p>Doğru</div>
          <div className="rounded-xl bg-red-50 p-3"><p className="text-xl font-extrabold text-red-700">{a.wrong_count}</p>Yanlış</div>
          <div className="rounded-xl bg-slate-100 p-3"><p className="text-xl font-extrabold text-slate-700">{a.empty_count}</p>Boş</div>
          <div className="rounded-xl bg-brand-50 p-3"><p className="text-xl font-extrabold text-brand-700">{formatMinutes(Math.max(1, Math.round((a.duration_seconds ?? 0) / 60)))}</p>Süre</div>
        </div>
        {pending > 0 && <p className="mt-4 text-sm text-amber-700">{pending} açık uçlu sorunu örnek cevapla karşılaştırıp değerlendirmen bekleniyor.</p>}
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {wrongOrEmpty > 0 && (
            <form action={retryWrong}>
              <input type="hidden" name="attemptId" value={attemptId} />
              <SubmitButton pendingText="Hazırlanıyor"><RotateCcw className="size-4" /> Yanlışlarımı tekrar çöz ({wrongOrEmpty})</SubmitButton>
            </form>
          )}
          <form action={startAttempt}>
            <input type="hidden" name="quizId" value={id} />
            <SubmitButton variant="secondary" pendingText="Hazırlanıyor">Tüm quizi yeniden çöz</SubmitButton>
          </form>
        </div>
      </Card>

      {topicList.length > 0 && (
        <Card>
          <CardHeader title="Konu bazlı başarı" />
          <ul className="space-y-3 p-5">
            {topicList.map((t) => (
              <li key={t.name}>
                <div className="mb-1 flex justify-between text-sm"><span className="font-semibold">{t.name}</span><span className="tabular-nums text-slate-500">{t.c}/{t.t} · %{t.pct}</span></div>
                <ProgressBar value={t.pct} tone={t.pct >= 70 ? "green" : t.pct >= 50 ? "amber" : "brand"} />
              </li>
            ))}
          </ul>
          {weak.length > 0 && a.document_id && (
            <div className="border-t border-line p-5">
              <p className="mb-3 text-sm font-bold">Tekrar önerileri</p>
              <div className="flex flex-wrap gap-2">
                {weak.slice(0, 4).map((t) => (
                  <ButtonLink key={t.name} variant="soft" size="sm" href={`/panel/ogretmen?belge=${a.document_id}&konu=${encodeURIComponent(t.name)}`}><GraduationCap className="size-4" /> {t.name} konusunu AI öğretmenle çalış</ButtonLink>
                ))}
              </div>
            </div>
          )}
        </Card>
      )}

      <div className="space-y-3">
        <h2 className="text-lg font-extrabold">Soruların ve açıklamalar</h2>
        {rows.map((r) => {
          const status = r.is_correct === true ? "dogru" : r.is_correct === false ? "yanlis" : r.type === "acik_uclu" ? "bekliyor" : "bos";
          return (
            <Card key={r.id} className="p-5">
              <div className="mb-3 flex items-center gap-2">
                <span className="text-sm font-bold text-slate-400">{r.position + 1}.</span>
                {status === "dogru" && <Badge tone="green"><Check className="size-3" /> Doğru</Badge>}
                {status === "yanlis" && <Badge tone="red"><X className="size-3" /> Yanlış</Badge>}
                {status === "bos" && <Badge><CircleDashed className="size-3" /> Boş</Badge>}
                {status === "bekliyor" && <Badge tone="amber">Değerlendirmen bekleniyor</Badge>}
                {r.topic && <span className="ml-auto truncate text-xs text-slate-400">{r.topic}</span>}
              </div>
              <p className="whitespace-pre-line font-semibold leading-relaxed">{r.prompt}</p>

              {r.type === "acik_uclu" ? (
                <div className="mt-3 space-y-2 text-sm">
                  <div className="rounded-xl bg-slate-50 p-3"><p className="mb-1 text-xs font-bold text-slate-500">Senin cevabın</p><p className="whitespace-pre-line">{r.answer_text || <i className="text-slate-400">Boş bıraktın</i>}</p></div>
                  <div className="rounded-xl bg-emerald-50 p-3"><p className="mb-1 text-xs font-bold text-emerald-700">Örnek cevap</p><p className="whitespace-pre-line">{r.correct_answer}</p></div>
                  <form action={selfGrade} className="flex flex-wrap items-center gap-2 pt-1">
                    <input type="hidden" name="attemptId" value={attemptId} />
                    <input type="hidden" name="questionId" value={r.id} />
                    <span className="text-xs font-semibold text-slate-500">Cevabın örnekle örtüşüyor mu?</span>
                    <button name="dogru" value="1" className={`rounded-lg px-3 py-1.5 text-xs font-bold ${r.is_correct === true ? "bg-emerald-600 text-white" : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"}`}>Evet, doğru</button>
                    <button name="dogru" value="0" className={`rounded-lg px-3 py-1.5 text-xs font-bold ${r.is_correct === false ? "bg-red-600 text-white" : "bg-red-50 text-red-700 hover:bg-red-100"}`}>Hayır, eksik/yanlış</button>
                  </form>
                </div>
              ) : (
                <ul className="mt-3 space-y-1.5">
                  {(r.options ?? []).map((o) => {
                    const mine = o.id === r.selected_option_id;
                    return (
                      <li key={o.id} className={`flex items-start gap-2.5 rounded-xl border px-3 py-2 text-sm ${o.is_correct ? "border-emerald-300 bg-emerald-50" : mine ? "border-red-300 bg-red-50" : "border-line"}`}>
                        <span className="font-bold">{o.label})</span>
                        <span className="flex-1">{o.text}</span>
                        {o.is_correct && <Check className="size-4 text-emerald-600" />}
                        {mine && !o.is_correct && <X className="size-4 text-red-600" />}
                      </li>
                    );
                  })}
                </ul>
              )}
              {(r.explanation || r.source_page) && (
                <div className="mt-3 rounded-xl bg-brand-50/50 p-3 text-sm text-slate-700">
                  {r.explanation && <p><b>Açıklama: </b>{r.explanation}</p>}
                  {r.source_page && a.document_id && (
                    <Link href={`/panel/dosyalar/${a.document_id}/sayfa/${r.source_page}`} className="mt-1 inline-block text-xs font-semibold text-brand-700 hover:underline">Kaynak: sayfa {r.source_page}</Link>
                  )}
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
